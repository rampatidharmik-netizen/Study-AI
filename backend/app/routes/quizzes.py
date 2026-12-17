from flask import Blueprint, g, jsonify, request
from app.middleware.authentication import require_auth
from app.middleware.rate_limiter import rate_limit
from app.services.ai_service import ai_service
from app.services.firebase_service import firebase_service, utc_now_iso
from app.services.quiz_service import evaluate_quiz_submission
from app.utils.validators import ValidationError, require_fields, validate_choice, validate_int_range, validate_string

quizzes_bp = Blueprint("quizzes", __name__, url_prefix="/api/quizzes")

DIFFICULTIES = ["easy", "medium", "hard"]
ALLOWED_Q_TYPES = {"mcq", "true_false", "short_answer"}


def _sanitize_quiz_for_taking(quiz: dict) -> dict:
    """Return quiz without leaking answer keys before submission if requested."""
    safe_questions = []
    for q in quiz.get("questions", []):
        safe_questions.append({
            "id": q["id"],
            "type": q["type"],
            "topic": q.get("topic", ""),
            "question": q["question"],
            "options": q.get("options", []),
        })
    return {
        "id": quiz["id"],
        "userId": quiz["userId"],
        "materialId": quiz.get("materialId"),
        "subject": quiz.get("subject", "General"),
        "topic": quiz.get("topic", ""),
        "title": quiz.get("title", "Practice Quiz"),
        "difficulty": quiz.get("difficulty", "medium"),
        "questionCount": len(safe_questions),
        "timeLimitMinutes": quiz.get("timeLimitMinutes", 10),
        "questions": safe_questions,
        "createdAt": quiz.get("createdAt"),
    }


@quizzes_bp.route("/generate", methods=["POST"])
@require_auth
@rate_limit(max_requests=10, window_seconds=60, scope="ai_quizzes")
def generate_quiz():
    data = request.get_json(silent=True) or {}
    require_fields(data, ["materialId"])

    material_id = validate_string(data["materialId"], "materialId", 1, 128)
    difficulty = validate_choice(data.get("difficulty", "medium"), "difficulty", DIFFICULTIES).lower()
    num_questions = validate_int_range(data.get("numQuestions", 5), "numQuestions", 2, 20)
    topic = str(data.get("topic", "")).strip()[:120]

    raw_types = data.get("questionTypes") or ["mcq", "true_false"]
    if not isinstance(raw_types, list) or not raw_types:
        raw_types = ["mcq"]
    q_types = [t.lower() for t in raw_types if isinstance(t, str) and t.lower() in ALLOWED_Q_TYPES]
    if not q_types:
        raise ValidationError("Select at least one valid question type: mcq, true_false, short_answer.")

    material = firebase_service.get_doc("materials", material_id)
    if not material:
        return jsonify({"error": "Study material not found."}), 404
    if material.get("userId") != g.user_id:
        return jsonify({"error": "Access denied."}), 403

    subject = validate_string(data.get("subject") or material.get("subject") or "General", "subject", 1, 80)
    questions = ai_service.generate_quiz(
        source_text=material.get("extractedText", ""),
        subject=subject,
        topic=topic,
        difficulty=difficulty,
        num_questions=num_questions,
        question_types=q_types,
    )

    quiz_record = {
        "userId": g.user_id,
        "materialId": material_id,
        "materialName": material.get("fileName", "Untitled"),
        "subject": subject,
        "topic": topic or "General Coverage",
        "title": f"{subject}: {topic or material.get('fileName', 'Quiz')}",
        "difficulty": difficulty,
        "timeLimitMinutes": max(5, len(questions) * 2),
        "questions": questions,
        "createdAt": utc_now_iso(),
    }
    stored = firebase_service.add_doc("quizzes", quiz_record)
    return jsonify({
        "quiz": _sanitize_quiz_for_taking(stored),
        "message": "Quiz generated successfully.",
    }), 201


@quizzes_bp.route("", methods=["GET"])
@require_auth
def list_quizzes():
    docs = firebase_service.query_by_user("quizzes", g.user_id, order_by="createdAt", descending=True)
    return jsonify({"quizzes": [_sanitize_quiz_for_taking(q) for q in docs]}), 200


@quizzes_bp.route("/history", methods=["GET"])
@require_auth
def quiz_history():
    attempts = firebase_service.query_by_user(
        "quizAttempts", g.user_id, order_by="completedAt", descending=True
    )
    return jsonify({"attempts": attempts}), 200


@quizzes_bp.route("/<quiz_id>", methods=["GET"])
@require_auth
def get_quiz(quiz_id: str):
    quiz = firebase_service.get_doc("quizzes", quiz_id)
    if not quiz:
        return jsonify({"error": "Quiz not found."}), 404
    if quiz.get("userId") != g.user_id:
        return jsonify({"error": "Access denied."}), 403
    return jsonify({"quiz": _sanitize_quiz_for_taking(quiz)}), 200


@quizzes_bp.route("/<quiz_id>/submit", methods=["POST"])
@require_auth
def submit_quiz(quiz_id: str):
    quiz = firebase_service.get_doc("quizzes", quiz_id)
    if not quiz:
        return jsonify({"error": "Quiz not found."}), 404
    if quiz.get("userId") != g.user_id:
        return jsonify({"error": "Access denied."}), 403

    data = request.get_json(silent=True) or {}
    answers = data.get("answers")
    if not isinstance(answers, dict):
        raise ValidationError("answers must be a map of questionId to selected answer.")

    client_attempt_id = str(data.get("clientAttemptId", "")).strip()[:64]
    if client_attempt_id:
        existing = firebase_service.query_by_user(
            "quizAttempts",
            g.user_id,
            order_by=None,
            extra_filters={"clientAttemptId": client_attempt_id},
        )
        if existing:
            return jsonify({
                "attempt": existing[0],
                "duplicatePrevented": True,
                "message": "Quiz submission already recorded.",
            }), 200

    time_taken = validate_int_range(data.get("timeTakenSeconds", 0), "timeTakenSeconds", 0, 86_400)
    graded = evaluate_quiz_submission(quiz, answers, time_taken)

    attempt_record = {
        "userId": g.user_id,
        "quizId": quiz_id,
        "quizTitle": quiz.get("title", "Practice Quiz"),
        "subject": quiz.get("subject", "General"),
        "difficulty": quiz.get("difficulty", "medium"),
        "clientAttemptId": client_attempt_id,
        "answers": answers,
        "score": graded["score"],
        "totalQuestions": graded["totalQuestions"],
        "correctAnswers": graded["correctAnswers"],
        "incorrectAnswers": graded["incorrectAnswers"],
        "timeTakenSeconds": graded["timeTakenSeconds"],
        "topicPerformance": graded["topicPerformance"],
        "suggestedRevisionTopics": graded["suggestedRevisionTopics"],
        "results": graded["results"],
        "completedAt": utc_now_iso(),
    }
    stored_attempt = firebase_service.add_doc("quizAttempts", attempt_record)
    return jsonify({"attempt": stored_attempt, "message": "Quiz submitted and graded."}), 201
