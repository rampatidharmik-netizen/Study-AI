import json
import os
import threading
import uuid
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer
from werkzeug.security import check_password_hash, generate_password_hash
from app.config import Config

DEMO_EMAIL = "demo@studyai.app"
DEMO_PASSWORD = "DemoPass123"
DEMO_NAME = "Demo Student"
DEMO_UID = "local-demo-user"


class _LocalDocSnap:
    def __init__(self, doc_id: str, data: dict | None):
        self.id = doc_id
        self._data = data

    @property
    def exists(self) -> bool:
        return self._data is not None

    def to_dict(self) -> dict | None:
        return dict(self._data) if self._data is not None else None


class _LocalDocRef:
    def __init__(self, store: "LocalStore", collection_name: str, doc_id: str):
        self._store = store
        self._col = collection_name
        self.id = doc_id

    def get(self) -> _LocalDocSnap:
        with self._store._lock:
            col = self._store._data["collections"].setdefault(self._col, {})
            return _LocalDocSnap(self.id, col.get(self.id))

    def set(self, data: dict, merge: bool = False):
        with self._store._lock:
            col = self._store._data["collections"].setdefault(self._col, {})
            if merge and self.id in col:
                merged = dict(col[self.id])
                merged.update(data)
                col[self.id] = merged
            else:
                col[self.id] = dict(data)
            self._store._save()

    def update(self, data: dict):
        with self._store._lock:
            col = self._store._data["collections"].setdefault(self._col, {})
            if self.id not in col:
                raise KeyError("Document not found")
            merged = dict(col[self.id])
            merged.update(data)
            col[self.id] = merged
            self._store._save()

    def delete(self):
        with self._store._lock:
            col = self._store._data["collections"].setdefault(self._col, {})
            col.pop(self.id, None)
            self._store._save()


class _LocalQuery:
    def __init__(self, store: "LocalStore", collection_name: str, filters=None, order_field=None, desc=False, limit_n=None):
        self._store = store
        self._col = collection_name
        self._filters = filters or []
        self._order_field = order_field
        self._desc = desc
        self._limit = limit_n

    def where(self, field: str, op: str, value):
        return _LocalQuery(
            self._store,
            self._col,
            self._filters + [(field, op, value)],
            self._order_field,
            self._desc,
            self._limit,
        )

    def order_by(self, field: str, direction=None):
        is_desc = str(direction).upper().endswith("DESCENDING")
        return _LocalQuery(self._store, self._col, self._filters, field, is_desc, self._limit)

    def limit(self, n: int):
        return _LocalQuery(self._store, self._col, self._filters, self._order_field, self._desc, n)

    def stream(self):
        with self._store._lock:
            col = self._store._data["collections"].get(self._col, {})
            results = []
            for doc_id, data in col.items():
                matched = True
                for field, op, val in self._filters:
                    if op == "==" and data.get(field) != val:
                        matched = False
                        break
                if matched:
                    results.append(_LocalDocSnap(doc_id, data))
            if self._order_field:
                results.sort(key=lambda s: str((s.to_dict() or {}).get(self._order_field, "")), reverse=self._desc)
            if self._limit is not None:
                results = results[: self._limit]
            return results


class _LocalCollection:
    def __init__(self, store: "LocalStore", name: str):
        self._store = store
        self._name = name

    def document(self, doc_id: str) -> _LocalDocRef:
        return _LocalDocRef(self._store, self._name, doc_id)

    def add(self, data: dict):
        doc_id = str(uuid.uuid4())[:12]
        ref = _LocalDocRef(self._store, self._name, doc_id)
        ref.set(data)
        return None, ref

    def where(self, field: str, op: str, value):
        return _LocalQuery(self._store, self._name).where(field, op, value)


class LocalStore:
    """Thread-safe JSON-backed Firestore & Auth fallback for local development."""

    def __init__(self, db_path: str | None = None):
        self._lock = threading.RLock()
        base_dir = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
        self._db_path = db_path or os.path.join(base_dir, ".local_db.json")
        self._data: dict = {"users": {}, "collections": {}}
        self._revoked_tokens: set[str] = set()
        self._load()
        self._ensure_demo_user()

    def _load(self):
        if os.path.exists(self._db_path):
            try:
                with open(self._db_path, "r", encoding="utf-8") as f:
                    loaded = json.load(f)
                if isinstance(loaded, dict):
                    self._data["users"] = loaded.get("users", {})
                    self._data["collections"] = loaded.get("collections", {})
            except Exception:
                pass

    def _save(self):
        try:
            with open(self._db_path, "w", encoding="utf-8") as f:
                json.dump(self._data, f, indent=2)
        except Exception:
            pass

    def _ensure_demo_user(self):
        with self._lock:
            if not any(u.get("email") == DEMO_EMAIL for u in self._data["users"].values()):
                self._data["users"][DEMO_UID] = {
                    "uid": DEMO_UID,
                    "email": DEMO_EMAIL,
                    "display_name": DEMO_NAME,
                    "password_hash": generate_password_hash(DEMO_PASSWORD),
                }
                self._save()

    def _serializer(self) -> URLSafeTimedSerializer:
        return URLSafeTimedSerializer(Config.SECRET_KEY, salt="studyai-local-auth")

    def collection(self, name: str) -> _LocalCollection:
        return _LocalCollection(self, name)

    def create_user(self, email: str, password: str, display_name: str) -> dict:
        normalized = email.strip().lower()
        with self._lock:
            for u in self._data["users"].values():
                if u.get("email", "").lower() == normalized:
                    raise ValueError("EMAIL_EXISTS")
            uid = f"local-{uuid.uuid4().hex[:12]}"
            self._data["users"][uid] = {
                "uid": uid,
                "email": normalized,
                "display_name": display_name,
                "password_hash": generate_password_hash(password),
            }
            self._save()
            return {"uid": uid, "email": normalized, "display_name": display_name}

    def authenticate_user(self, email: str, password: str) -> dict | None:
        normalized = email.strip().lower()
        with self._lock:
            for u in self._data["users"].values():
                if u.get("email", "").lower() == normalized:
                    if check_password_hash(u.get("password_hash", ""), password):
                        return {"uid": u["uid"], "email": u["email"], "display_name": u.get("display_name", "")}
                    return None
        return None

    def change_password(self, uid: str, current_password: str, new_password: str) -> bool:
        with self._lock:
            u = self._data["users"].get(uid)
            if not u or not check_password_hash(u.get("password_hash", ""), current_password):
                return False
            u["password_hash"] = generate_password_hash(new_password)
            self._save()
            return True

    def issue_token(self, user: dict) -> str:
        return self._serializer().dumps({
            "uid": user["uid"],
            "email": user.get("email", ""),
            "name": user.get("display_name", ""),
        })

    def verify_id_token(self, token: str) -> dict:
        if token in self._revoked_tokens:
            raise ValueError("Token revoked")
        try:
            payload = self._serializer().loads(token, max_age=7 * 24 * 3600)
            return {
                "uid": payload["uid"],
                "email": payload.get("email", ""),
                "name": payload.get("name", ""),
            }
        except (BadSignature, SignatureExpired) as exc:
            raise ValueError("Invalid or expired local token") from exc

    def delete_user(self, uid: str) -> None:
        with self._lock:
            self._data["users"].pop(uid, None)
            self._save()

    def revoke_refresh_tokens(self, uid: str) -> None:
        return None
