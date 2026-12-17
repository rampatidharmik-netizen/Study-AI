from flask import Blueprint, g, jsonify, request
from app.middleware.authentication import require_auth
from app.middleware.rate_limiter import rate_limit
from app.services.ai_service import ai_service
from app.services.firebase_service import firebase_service, utc_now_iso
from app.utils.validators import ValidationError, require_fields, validate_int_range, validate_string

flashcards_bp = Blueprint("flashcards", __name__, url_prefix="/api/flashcards")


@flashcards_bp.route("/generate", methods=["POST"])
@require_auth
@rate_limit(max_requests=10, window_seconds=60, scope="ai_flashcards")
def generate_flashcards():
    data = request.get_json(silent=True) or {}
    require_fields(data, ["materialId"])

    material_id = validate_string(data["materialId"], "materialId", 1, 128)
    count = validate_int_range(data.get("count", 10), "count", 3, 25)

    material = firebase_service.get_doc("materials", material_id)
    if not material:
        return jsonify({"error": "Study material not found."}), 404
    if material.get("userId") != g.user_id:
        return jsonify({"error": "Access denied."}), 403

    subject = validate_string(data.get("subject") or material.get("subject") or "General", "subject", 1, 80)
    title = validate_string(
        data.get("title") or f"{material.get('fileName', 'Study')} Flashcards",
        "title",
        1,
        160,
    )

    cards = ai_service.generate_flashcards(
        source_text=material.get("extractedText", ""),
        subject=subject,
        count=count,
    )

    record = {
        "userId": g.user_id,
        "materialId": material_id,
        "materialName": material.get("fileName", "Untitled"),
        "subject": subject,
        "title": title,
        "cards": cards,
        "createdAt": utc_now_iso(),
        "updatedAt": utc_now_iso(),
    }
    stored = firebase_service.add_doc("flashcards", record)
    return jsonify({"flashcardSet": stored, "message": "Flashcards generated and saved."}), 201


@flashcards_bp.route("", methods=["GET"])
@require_auth
def list_flashcard_sets():
    subject = (request.args.get("subject") or "").strip()
    docs = firebase_service.query_by_user(
        "flashcards",
        g.user_id,
        order_by="createdAt",
        descending=True,
        extra_filters={"subject": subject} if subject else None,
    )
    return jsonify({"flashcardSets": docs}), 200


@flashcards_bp.route("/<set_id>", methods=["PUT"])
@require_auth
def update_flashcard_set(set_id: str):
    doc = firebase_service.get_doc("flashcards", set_id)
    if not doc:
        return jsonify({"error": "Flashcard collection not found."}), 404
    if doc.get("userId") != g.user_id:
        return jsonify({"error": "Access denied."}), 403

    data = request.get_json(silent=True) or {}
    updates = {"updatedAt": utc_now_iso()}

    if "title" in data:
        updates["title"] = validate_string(data["title"], "Title", 1, 160)
    if "subject" in data:
        updates["subject"] = validate_string(data["subject"], "Subject", 1, 80)

    if "cards" in data:
        if not isinstance(data["cards"], list):
            raise ValidationError("cards must be an array.")
        cleaned_cards = []
        for idx, card in enumerate(data["cards"]):
            if not isinstance(card, dict):
                continue
            q = validate_string(card.get("question", ""), f"Card {idx + 1} question", 1, 500)
            a = validate_string(card.get("answer", ""), f"Card {idx + 1} answer", 1, 1200)
            status = str(card.get("status", "new")).lower()
            if status not in ("new", "known", "needs_revision"):
                status = "new"
            cleaned_cards.append({
                "id": str(card.get("id") or f"card_{idx + 1}"),
                "question": q,
                "answer": a,
                "topic": str(card.get("topic") or doc.get("subject", "General"))[:80],
                "status": status,
            })
        updates["cards"] = cleaned_cards

    updated = firebase_service.update_doc("flashcards", set_id, updates)
    return jsonify({"flashcardSet": updated, "message": "Flashcards updated successfully."}), 200


@flashcards_bp.route("/<set_id>", methods=["DELETE"])
@require_auth
def delete_flashcard_set(set_id: str):
    doc = firebase_service.get_doc("flashcards", set_id)
    if not doc:
        return jsonify({"error": "Flashcard collection not found."}), 404
    if doc.get("userId") != g.user_id:
        return jsonify({"error": "Access denied."}), 403

    firebase_service.delete_doc("flashcards", set_id)
    return jsonify({"message": "Flashcard collection deleted successfully."}), 200
