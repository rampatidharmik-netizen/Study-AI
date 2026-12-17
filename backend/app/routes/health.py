from flask import Blueprint, jsonify
from app.config import Config
from app.services.ai_service import ai_service
from app.services.firebase_service import firebase_service, utc_now_iso

health_bp = Blueprint("health", __name__)


@health_bp.route("/api/health", methods=["GET"])
def health_check():
    env_status = Config.validate()
    return jsonify({
        "status": "ok",
        "service": "StudyAI Backend",
        "timestamp": utc_now_iso(),
        "environment": Config.FLASK_ENV,
        "firebaseConfigured": firebase_service.is_configured(),
        "groqConfigured": ai_service.is_configured(),
        "groqModel": Config.GROQ_MODEL,
        "missingConfig": env_status["missing"] if Config.FLASK_ENV != "production" else [],
    }), 200
