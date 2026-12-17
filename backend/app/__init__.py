import logging
from flask import Flask
from flask_cors import CORS
from app.config import Config
from app.middleware.error_handler import register_error_handlers
from app.routes.analytics import analytics_bp
from app.routes.assistant import assistant_bp
from app.routes.auth import auth_bp
from app.routes.flashcards import flashcards_bp
from app.routes.health import health_bp
from app.routes.materials import materials_bp
from app.routes.planner import planner_bp, schedules_bp, tasks_bp
from app.routes.quizzes import quizzes_bp
from app.routes.summaries import summaries_bp


def create_app(test_config: dict | None = None) -> Flask:
    app = Flask(__name__)
    app.config.from_object(Config)
    if test_config:
        app.config.update(test_config)

    logging.basicConfig(
        level=getattr(logging, Config.LOG_LEVEL, logging.INFO),
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    )

    Config.validate()

    allowed_origins = Config.get_allowed_origins()
    CORS(
        app,
        resources={r"/api/*": {"origins": allowed_origins}},
        supports_credentials=True,
        allow_headers=["Content-Type", "Authorization"],
        methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    )

    register_error_handlers(app)

    app.register_blueprint(health_bp)
    app.register_blueprint(auth_bp)
    app.register_blueprint(materials_bp)
    app.register_blueprint(summaries_bp)
    app.register_blueprint(flashcards_bp)
    app.register_blueprint(quizzes_bp)
    app.register_blueprint(planner_bp)
    app.register_blueprint(schedules_bp)
    app.register_blueprint(tasks_bp)
    app.register_blueprint(analytics_bp)
    app.register_blueprint(assistant_bp)

    return app
