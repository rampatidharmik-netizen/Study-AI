import logging
import requests
from flask import Blueprint, g, jsonify, request
from app.config import Config
from app.middleware.authentication import require_auth
from app.middleware.rate_limiter import rate_limit
from app.services.firebase_service import firebase_service, utc_now_iso
from app.utils.validators import ValidationError, require_fields, validate_email, validate_password, validate_string

logger = logging.getLogger("studyai.routes.auth")
auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")

DEFAULT_PREFERENCES = {
    "emailNotifications": True,
    "studyReminders": True,
    "dailyStudyGoalMinutes": 120,
    "targetExam": "",
}


def _ensure_user_profile(uid: str, email: str, name: str) -> dict:
    existing = firebase_service.get_doc("users", uid)
    if existing:
        return existing
    profile = {
        "name": name or (email.split("@")[0] if email else "Student"),
        "email": email,
        "createdAt": utc_now_iso(),
        "updatedAt": utc_now_iso(),
        "preferences": dict(DEFAULT_PREFERENCES),
    }
    return firebase_service.set_doc("users", uid, profile)


@auth_bp.route("/register", methods=["POST"])
@rate_limit(max_requests=15, window_seconds=60, scope="auth_register")
def register():
    data = request.get_json(silent=True) or {}
    auth_header = request.headers.get("Authorization", "")

    # Mode 1: Client already created user with Firebase Auth SDK and sends ID token to create Firestore profile
    if auth_header.startswith("Bearer "):
        token = auth_header[7:].strip()
        try:
            decoded = firebase_service.verify_id_token(token)
        except ValueError:
            return jsonify({"error": "Invalid or expired authentication token."}), 401
        except RuntimeError as exc:
            return jsonify({"error": str(exc)}), 503

        name = validate_string(data.get("name") or decoded.get("name") or "Student", "Name", 1, 100)
        email = decoded.get("email") or data.get("email", "")
        profile = _ensure_user_profile(decoded["uid"], email, name)
        return jsonify({"user": profile, "message": "Account profile initialized."}), 201

    # Mode 2: Direct REST API registration
    require_fields(data, ["name", "email", "password"])
    name = validate_string(data["name"], "Name", 2, 100)
    email = validate_email(data["email"])
    password = validate_password(data["password"])

    try:
        created = firebase_service.create_auth_user(email=email, password=password, display_name=name)
    except RuntimeError as exc:
        return jsonify({"error": str(exc)}), 503
    except Exception as exc:
        msg = str(exc)
        if "EMAIL_EXISTS" in msg or "already exists" in msg.lower():
            return jsonify({"error": "An account with this email already exists."}), 409
        logger.warning("User creation failed: %s", type(exc).__name__)
        return jsonify({"error": "Unable to create user account."}), 400

    profile = _ensure_user_profile(created["uid"], email, name)
    resp_body = {"user": profile, "message": "Registration successful."}
    if firebase_service.is_local_mode():
        resp_body["idToken"] = firebase_service.auth_client.issue_token(created)
    return jsonify(resp_body), 201


@auth_bp.route("/login", methods=["POST"])
@rate_limit(max_requests=20, window_seconds=60, scope="auth_login")
def login():
    data = request.get_json(silent=True) or {}
    auth_header = request.headers.get("Authorization", "")

    if auth_header.startswith("Bearer "):
        token = auth_header[7:].strip()
        try:
            decoded = firebase_service.verify_id_token(token)
        except ValueError:
            return jsonify({"error": "Invalid or expired authentication token."}), 401
        except RuntimeError as exc:
            return jsonify({"error": str(exc)}), 503

        profile = _ensure_user_profile(
            decoded["uid"],
            decoded.get("email", ""),
            decoded.get("name") or data.get("name", ""),
        )
        return jsonify({"user": profile, "message": "Login verified."}), 200

    # Optional REST fallback using Firebase Identity Toolkit if FIREBASE_WEB_API_KEY is set
    require_fields(data, ["email", "password"])
    email = validate_email(data["email"])
    password = data["password"]
    if not isinstance(password, str) or not password:
        raise ValidationError("Password is required.")

    if firebase_service.is_local_mode():
        user = firebase_service.auth_client.authenticate_user(email, password)
        if not user:
            return jsonify({"error": "Invalid email or password."}), 401
        profile = _ensure_user_profile(user["uid"], user["email"], user.get("display_name", ""))
        token = firebase_service.auth_client.issue_token(user)
        return jsonify({"user": profile, "idToken": token, "message": "Login successful."}), 200

    if not Config.FIREBASE_WEB_API_KEY:
        return jsonify({
            "error": "Please sign in with Firebase Authentication and provide a Bearer ID token."
        }), 400

    resp = requests.post(
        f"https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key={Config.FIREBASE_WEB_API_KEY}",
        json={"email": email, "password": password, "returnSecureToken": True},
        timeout=15,
    )
    if resp.status_code != 200:
        return jsonify({"error": "Invalid email or password."}), 401

    auth_payload = resp.json()
    uid = auth_payload["localId"]
    profile = _ensure_user_profile(uid, email, auth_payload.get("displayName", ""))
    return jsonify({
        "user": profile,
        "idToken": auth_payload["idToken"],
        "refreshToken": auth_payload.get("refreshToken"),
    }), 200


@auth_bp.route("/logout", methods=["POST"])
@require_auth
def logout():
    try:
        firebase_service.revoke_refresh_tokens(g.user_id)
    except Exception:
        # Token revocation failure should not block client logout
        logger.info("Refresh token revocation skipped or unavailable for user %s", g.user_id)
    return jsonify({"message": "Logged out successfully."}), 200


@auth_bp.route("/me", methods=["GET"])
@auth_bp.route("/profile", methods=["GET"])
@require_auth
def get_me():
    profile = _ensure_user_profile(g.user_id, g.user_email, g.user_name)
    return jsonify({"user": profile}), 200


@auth_bp.route("/me", methods=["PUT"])
@auth_bp.route("/profile", methods=["PUT"])
@require_auth
def update_me():
    data = request.get_json(silent=True) or {}
    profile = _ensure_user_profile(g.user_id, g.user_email, g.user_name)

    updates = {"updatedAt": utc_now_iso()}
    if "name" in data:
        updates["name"] = validate_string(data["name"], "Name", 2, 100)

    if "preferences" in data and isinstance(data["preferences"], dict):
        current_prefs = dict(profile.get("preferences") or DEFAULT_PREFERENCES)
        incoming = data["preferences"]
        if "emailNotifications" in incoming:
            current_prefs["emailNotifications"] = bool(incoming["emailNotifications"])
        if "studyReminders" in incoming:
            current_prefs["studyReminders"] = bool(incoming["studyReminders"])
        if "dailyStudyGoalMinutes" in incoming:
            try:
                mins = int(incoming["dailyStudyGoalMinutes"])
                current_prefs["dailyStudyGoalMinutes"] = max(15, min(720, mins))
            except (TypeError, ValueError):
                raise ValidationError("Daily study goal must be a number of minutes between 15 and 720.")
        if "targetExam" in incoming:
            current_prefs["targetExam"] = str(incoming["targetExam"]).strip()[:120]
        updates["preferences"] = current_prefs

    updated = firebase_service.update_doc("users", g.user_id, updates)
    return jsonify({"user": updated, "message": "Profile updated successfully."}), 200


@auth_bp.route("/change-password", methods=["POST"])
@require_auth
def change_password():
    if not firebase_service.is_local_mode():
        return jsonify({"error": "Password changes are managed by Firebase Authentication."}), 400
    data = request.get_json(silent=True) or {}
    require_fields(data, ["currentPassword", "newPassword"])
    new_password = validate_password(data["newPassword"])
    ok = firebase_service.auth_client.change_password(g.user_id, str(data["currentPassword"]), new_password)
    if not ok:
        return jsonify({"error": "Current password is incorrect."}), 400
    return jsonify({"message": "Password updated successfully."}), 200


@auth_bp.route("/me", methods=["DELETE"])
@require_auth
def delete_account():
    deleted_docs = firebase_service.delete_user_all_data(g.user_id)
    try:
        firebase_service.delete_auth_user(g.user_id)
    except Exception as exc:
        logger.warning("Could not delete Firebase Auth user %s: %s", g.user_id, type(exc).__name__)
    return jsonify({
        "message": "Your account and study data have been permanently deleted.",
        "deletedRecords": deleted_docs,
    }), 200
