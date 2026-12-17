import logging
from flask import jsonify
from werkzeug.exceptions import HTTPException, RequestEntityTooLarge
from app.utils.validators import ValidationError

logger = logging.getLogger("studyai.errors")


class ServiceUnavailableError(Exception):
    def __init__(self, message: str, status_code: int = 503):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


class AppError(Exception):
    def __init__(self, message: str, status_code: int = 400):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


def register_error_handlers(app):
    @app.errorhandler(ValidationError)
    def handle_validation_error(err):
        payload = {"error": err.message}
        if err.details is not None:
            payload["details"] = err.details
        return jsonify(payload), err.status_code

    @app.errorhandler(AppError)
    def handle_app_error(err):
        return jsonify({"error": err.message}), err.status_code

    @app.errorhandler(ServiceUnavailableError)
    def handle_service_unavailable(err):
        return jsonify({"error": err.message}), err.status_code

    @app.errorhandler(RequestEntityTooLarge)
    def handle_file_too_large(_err):
        max_mb = app.config.get("MAX_CONTENT_LENGTH", 10485760) // (1024 * 1024)
        return jsonify({"error": f"File exceeds the maximum allowed size of {max_mb} MB."}), 413

    @app.errorhandler(HTTPException)
    def handle_http_exception(err):
        return jsonify({"error": err.description or "Request error"}), err.code or 400

    @app.errorhandler(Exception)
    def handle_unexpected_error(err):
        logger.exception("Unhandled server exception: %s", type(err).__name__)
        return jsonify({"error": "An unexpected server error occurred. Please try again later."}), 500
