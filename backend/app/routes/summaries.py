from flask import Blueprint, g, jsonify, request
from app.middleware.authentication import require_auth
from app.middleware.rate_limiter import rate_limit
from app.services.ai_service import ai_service
from app.services.firebase_service import firebase_service, utc_now_iso
from app.utils.validators import require_fields, validate_choice, validate_int_range, validate_string

summaries_bp = Blueprint("summaries", __name__, url_prefix="/api/summaries")

SUMMARY_TYPES = ["short", "detailed", "exam_notes", "bullet_points", "chapter_wise"]


@summaries_bp.route("/generate", methods=["POST"])
@require_auth
@rate_limit(max_requests=10, window_seconds=60, scope="ai_summaries")
def generate_summary():
    data = request.get_json(silent=True) or {}
    require_fields(data, ["materialId"])

    material_id = validate_string(data["materialId"], "materialId", 1, 128)
    summary_type = validate_choice(data.get("summaryType", "detailed"), "summaryType", SUMMARY_TYPES)

    material = firebase_service.get_doc("materials", material_id)
    if not material:
        return jsonify({"error": "Study material not found."}), 404
    if material.get("userId") != g.user_id:
        return jsonify({"error": "Access denied."}), 403

    generated = ai_service.generate_summary(
        source_text=material.get("extractedText", ""),
        title=material.get("fileName", "Study Material"),
        summary_type=summary_type,
    )

    record = {
        "userId": g.user_id,
        "materialId": material_id,
        "materialName": material.get("fileName", "Untitled"),
        "subject": material.get("subject", "General"),
        "title": generated["title"],
        "content": generated["content"],
        "summaryType": summary_type,
        "keyConcepts": generated["keyConcepts"],
        "definitions": generated["definitions"],
        "formulas": generated["formulas"],
        "uncertainties": generated["uncertainties"],
        "createdAt": utc_now_iso(),
        "updatedAt": utc_now_iso(),
    }
    stored = firebase_service.add_doc("summaries", record)
    return jsonify({"summary": stored, "message": "Summary generated and saved."}), 201


@summaries_bp.route("", methods=["GET"])
@require_auth
def list_summaries():
    material_id = (request.args.get("materialId") or "").strip()
    docs = firebase_service.query_by_user(
        "summaries",
        g.user_id,
        order_by="createdAt",
        descending=True,
        extra_filters={"materialId": material_id} if material_id else None,
    )
    return jsonify({"summaries": docs}), 200


@summaries_bp.route("/<summary_id>", methods=["GET"])
@require_auth
def get_summary(summary_id: str):
    doc = firebase_service.get_doc("summaries", summary_id)
    if not doc:
        return jsonify({"error": "Summary not found."}), 404
    if doc.get("userId") != g.user_id:
        return jsonify({"error": "Access denied."}), 403
    return jsonify({"summary": doc}), 200


@summaries_bp.route("/<summary_id>", methods=["PUT"])
@require_auth
def update_summary(summary_id: str):
    doc = firebase_service.get_doc("summaries", summary_id)
    if not doc:
        return jsonify({"error": "Summary not found."}), 404
    if doc.get("userId") != g.user_id:
        return jsonify({"error": "Access denied."}), 403

    data = request.get_json(silent=True) or {}
    updates = {"updatedAt": utc_now_iso()}
    if "title" in data:
        updates["title"] = validate_string(data["title"], "Title", 1, 200)
    if "content" in data:
        updates["content"] = validate_string(data["content"], "Content", 10, 80_000)

    updated = firebase_service.update_doc("summaries", summary_id, updates)
    return jsonify({"summary": updated, "message": "Summary updated successfully."}), 200


@summaries_bp.route("/<summary_id>", methods=["DELETE"])
@require_auth
def delete_summary(summary_id: str):
    doc = firebase_service.get_doc("summaries", summary_id)
    if not doc:
        return jsonify({"error": "Summary not found."}), 404
    if doc.get("userId") != g.user_id:
        return jsonify({"error": "Access denied."}), 403

    firebase_service.delete_doc("summaries", summary_id)
    return jsonify({"message": "Summary deleted successfully."}), 200


@summaries_bp.route("/important-questions", methods=["POST"])
@require_auth
@rate_limit(max_requests=10, window_seconds=60, scope="ai_important_questions")
def generate_important_questions():
    data = request.get_json(silent=True) or {}
    require_fields(data, ["materialId"])

    material_id = validate_string(data["materialId"], "materialId", 1, 128)
    count = validate_int_range(data.get("count", 6), "count", 3, 15)
    summary_id = str(data.get("summaryId") or "").strip()

    material = firebase_service.get_doc("materials", material_id)
    if not material:
        return jsonify({"error": "Study material not found."}), 404
    if material.get("userId") != g.user_id:
        return jsonify({"error": "Access denied."}), 403

    questions = ai_service.generate_important_questions(
        source_text=material.get("extractedText", ""),
        title=material.get("fileName", "Study Material"),
        subject=material.get("subject", "General"),
        count=count,
    )

    updated_summary = None
    if summary_id:
        summary_doc = firebase_service.get_doc("summaries", summary_id)
        if summary_doc and summary_doc.get("userId") == g.user_id:
            updated_summary = firebase_service.update_doc(
                "summaries",
                summary_id,
                {"importantQuestions": questions, "updatedAt": utc_now_iso()},
            )

    return jsonify({
        "importantQuestions": questions,
        "summary": updated_summary,
        "message": "Important questions and answers generated.",
    }), 201
