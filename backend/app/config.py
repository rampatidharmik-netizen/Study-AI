import os
import logging
from dotenv import load_dotenv

load_dotenv()

logger = logging.getLogger("studyai.config")


class Config:
    """Application configuration loaded from environment variables."""

    FLASK_ENV = os.getenv("FLASK_ENV", "development")
    DEBUG = FLASK_ENV == "development"
    TESTING = os.getenv("TESTING", "false").lower() == "true"
    SECRET_KEY = os.getenv("SECRET_KEY", "dev-insecure-secret-change-in-prod")
    PORT = int(os.getenv("PORT", 5000))

    # Groq AI settings
    GROQ_API_KEY = os.getenv("GROQ_API_KEY", "").strip()
    GROQ_MODEL = os.getenv("GROQ_MODEL", "llama-3.3-70b-versatile").strip()
    GROQ_TIMEOUT_SECONDS = int(os.getenv("GROQ_TIMEOUT_SECONDS", 45))

    # Firebase Admin settings
    FIREBASE_PROJECT_ID = os.getenv("FIREBASE_PROJECT_ID", "").strip()
    FIREBASE_CLIENT_EMAIL = os.getenv("FIREBASE_CLIENT_EMAIL", "").strip()
    FIREBASE_PRIVATE_KEY = os.getenv("FIREBASE_PRIVATE_KEY", "").replace("\\n", "\n").strip()
    FIREBASE_WEB_API_KEY = os.getenv("FIREBASE_WEB_API_KEY", "").strip()

    # CORS / Frontend
    FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:5173").strip()

    # Upload limits (10 MB default)
    MAX_CONTENT_LENGTH = int(os.getenv("MAX_CONTENT_LENGTH", 10 * 1024 * 1024))
    ALLOWED_EXTENSIONS = {"pdf", "docx", "txt"}

    LOG_LEVEL = os.getenv("LOG_LEVEL", "INFO").upper()

    @classmethod
    def get_allowed_origins(cls) -> list[str]:
        origins = [o.strip().rstrip("/") for o in cls.FRONTEND_URL.split(",") if o.strip()]
        if cls.FLASK_ENV == "development" and "http://localhost:5173" not in origins:
            origins.append("http://localhost:5173")
        return origins

    @classmethod
    def validate(cls) -> dict:
        """Validate required environment variables and return status summary."""
        missing = []
        if not cls.GROQ_API_KEY:
            missing.append("GROQ_API_KEY")
        if not cls.FIREBASE_PROJECT_ID:
            missing.append("FIREBASE_PROJECT_ID")
        if not cls.FIREBASE_CLIENT_EMAIL:
            missing.append("FIREBASE_CLIENT_EMAIL")
        if not cls.FIREBASE_PRIVATE_KEY:
            missing.append("FIREBASE_PRIVATE_KEY")

        if cls.FLASK_ENV == "production" and cls.SECRET_KEY == "dev-insecure-secret-change-in-prod":
            missing.append("SECRET_KEY")

        if missing and not cls.TESTING:
            logger.warning("Missing required environment variables: %s", ", ".join(missing))

        return {
            "valid": len(missing) == 0,
            "missing": missing,
            "groq_configured": bool(cls.GROQ_API_KEY),
            "firebase_configured": bool(
                cls.FIREBASE_PROJECT_ID and cls.FIREBASE_CLIENT_EMAIL and cls.FIREBASE_PRIVATE_KEY
            ),
        }
