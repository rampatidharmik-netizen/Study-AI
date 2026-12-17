import logging
from functools import wraps
from flask import g, jsonify, request
from app.services.firebase_service import firebase_service

logger = logging.getLogger("studyai.auth")


def _extract_bearer_token() -> str | None:
    auth_header = request.headers.get("Authorization", "")
    if not auth_header.startswith("Bearer "):
        return None
    token = auth_header[7:].strip()
    return token or None


def require_auth(fn):
    """Verify Firebase ID token and populate g.user_id, g.user_email, g.user_name."""

    @wraps(fn)
    def wrapper(*args, **kwargs):
        token = _extract_bearer_token()
        if not token:
            return jsonify({"error": "Authentication required. Missing Bearer token."}), 401

        try:
            decoded = firebase_service.verify_id_token(token)
        except ValueError as exc:
            logger.warning("Token verification failed: %s", exc)
            return jsonify({"error": "Invalid or expired authentication token."}), 401
        except RuntimeError as exc:
            logger.error("Auth service unavailable: %s", exc)
            return jsonify({"error": str(exc)}), 503

        g.user_id = decoded["uid"]
        g.user_email = decoded.get("email", "")
        g.user_name = decoded.get("name", "")
        return fn(*args, **kwargs)

    return wrapper
