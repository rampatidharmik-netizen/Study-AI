import logging
from datetime import datetime, timezone
from typing import Any
import firebase_admin
from firebase_admin import auth as fb_auth, credentials, firestore
from google.api_core.exceptions import FailedPrecondition
from app.config import Config

logger = logging.getLogger("studyai.firebase")


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class FirebaseService:
    """Wrapper around Firebase Admin Auth and Cloud Firestore."""

    def __init__(self):
        self._initialized = False
        self._db = None
        self._auth = None
        self._test_mode = False
        self._local_mode = False
        self._local_store = None

    def set_test_backends(self, db_client: Any, auth_client: Any):
        """Inject in-memory test doubles during automated testing."""
        self._db = db_client
        self._auth = auth_client
        self._initialized = True
        self._test_mode = True
        self._local_mode = False

    def clear_test_backends(self):
        self._db = None
        self._auth = None
        self._initialized = False
        self._test_mode = False
        self._local_mode = False

    def is_local_mode(self) -> bool:
        if self._test_mode:
            return False
        return (
            not (
                Config.FIREBASE_PROJECT_ID
                and Config.FIREBASE_CLIENT_EMAIL
                and Config.FIREBASE_PRIVATE_KEY
            )
            and Config.FLASK_ENV != "production"
        )

    def is_configured(self) -> bool:
        if self._test_mode:
            return True
        return bool(
            Config.FIREBASE_PROJECT_ID
            and Config.FIREBASE_CLIENT_EMAIL
            and Config.FIREBASE_PRIVATE_KEY
        )

    def _ensure_initialized(self):
        if self._initialized and self._db is not None:
            return
        if not self.is_configured():
            if self.is_local_mode():
                from app.services.local_store import LocalStore

                self._local_store = LocalStore()
                self._db = self._local_store
                self._auth = self._local_store
                self._local_mode = True
                self._initialized = True
                logger.info("Using local JSON store & auth fallback (development mode).")
                return
            raise RuntimeError(
                "Firebase Admin SDK is not configured. Set FIREBASE_PROJECT_ID, "
                "FIREBASE_CLIENT_EMAIL, and FIREBASE_PRIVATE_KEY."
            )

        if not firebase_admin._apps:
            cred = credentials.Certificate({
                "type": "service_account",
                "project_id": Config.FIREBASE_PROJECT_ID,
                "private_key": Config.FIREBASE_PRIVATE_KEY,
                "client_email": Config.FIREBASE_CLIENT_EMAIL,
                "token_uri": "https://oauth2.googleapis.com/token",
            })
            firebase_admin.initialize_app(cred)

        self._db = firestore.client()
        self._auth = fb_auth
        self._initialized = True

    @property
    def db(self):
        self._ensure_initialized()
        return self._db

    @property
    def auth_client(self):
        self._ensure_initialized()
        return self._auth

    def verify_id_token(self, token: str) -> dict:
        self._ensure_initialized()
        try:
            decoded = self._auth.verify_id_token(token)
            return decoded
        except Exception as exc:
            raise ValueError(f"Token verification failed: {type(exc).__name__}") from exc

    def create_auth_user(self, email: str, password: str, display_name: str) -> dict:
        self._ensure_initialized()
        user = self._auth.create_user(email=email, password=password, display_name=display_name)
        return {"uid": user.uid, "email": user.email, "display_name": user.display_name}

    def delete_auth_user(self, uid: str) -> None:
        self._ensure_initialized()
        self._auth.delete_user(uid)

    def revoke_refresh_tokens(self, uid: str) -> None:
        self._ensure_initialized()
        self._auth.revoke_refresh_tokens(uid)

    def get_doc(self, collection: str, doc_id: str) -> dict | None:
        snap = self.db.collection(collection).document(doc_id).get()
        if not snap.exists:
            return None
        data = snap.to_dict() or {}
        data["id"] = snap.id
        return data

    def set_doc(self, collection: str, doc_id: str, data: dict, merge: bool = False) -> dict:
        ref = self.db.collection(collection).document(doc_id)
        ref.set(data, merge=merge)
        stored = ref.get().to_dict() or dict(data)
        stored["id"] = doc_id
        return stored

    def add_doc(self, collection: str, data: dict) -> dict:
        _, ref = self.db.collection(collection).add(data)
        result = dict(data)
        result["id"] = ref.id
        return result

    def update_doc(self, collection: str, doc_id: str, data: dict) -> dict | None:
        ref = self.db.collection(collection).document(doc_id)
        snap = ref.get()
        if not snap.exists:
            return None
        ref.update(data)
        updated = ref.get().to_dict() or {}
        updated["id"] = doc_id
        return updated

    def delete_doc(self, collection: str, doc_id: str) -> bool:
        ref = self.db.collection(collection).document(doc_id)
        snap = ref.get()
        if not snap.exists:
            return False
        ref.delete()
        return True

    def query_by_user(
        self,
        collection: str,
        user_id: str,
        order_by: str | None = "createdAt",
        descending: bool = True,
        limit: int | None = None,
        extra_filters: dict[str, Any] | None = None,
    ) -> list[dict]:
        query = self.db.collection(collection).where("userId", "==", user_id)
        if extra_filters:
            for field, val in extra_filters.items():
                if val is not None and val != "":
                    query = query.where(field, "==", val)

        items: list[dict] = []
        try:
            ordered = query
            if order_by:
                direction = firestore.Query.DESCENDING if descending else firestore.Query.ASCENDING
                ordered = query.order_by(order_by, direction=direction)
            if limit:
                ordered = ordered.limit(limit)
            for snap in ordered.stream():
                d = snap.to_dict() or {}
                d["id"] = snap.id
                items.append(d)
            return items
        except FailedPrecondition:
            # Fallback if composite index is still provisioning in Firestore
            logger.warning("Composite index unavailable for %s; falling back to in-memory sort.", collection)
            for snap in query.stream():
                d = snap.to_dict() or {}
                d["id"] = snap.id
                items.append(d)
            if order_by:
                items.sort(key=lambda x: str(x.get(order_by, "")), reverse=descending)
            if limit:
                items = items[:limit]
            return items

    def delete_user_all_data(self, user_id: str) -> int:
        collections = [
            "materials",
            "summaries",
            "flashcards",
            "quizzes",
            "quizAttempts",
            "studySchedules",
            "studySessions",
            "chatHistory",
        ]
        deleted_count = 0
        for col in collections:
            docs = self.query_by_user(col, user_id, order_by=None)
            for doc in docs:
                if self.delete_doc(col, doc["id"]):
                    deleted_count += 1
        if self.delete_doc("users", user_id):
            deleted_count += 1
        return deleted_count


firebase_service = FirebaseService()
