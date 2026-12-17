from flask import Blueprint, g, jsonify, request
from app.middleware.authentication import require_auth
from app.middleware.rate_limiter import rate_limit
from app.services.ai_service import ai_service
from app.services.firebase_service import firebase_service, utc_now_iso
from app.utils.validators import require_fields, validate_string

assistant_bp = Blueprint("assistant", __name__, url_prefix="/api/assistant")


@assistant_bp.route("/chat", methods=["POST"])
@require_auth
@rate_limit(max_requests=20, window_seconds=60, scope="ai_assistant")
def chat():
    data = request.get_json(silent=True) or {}
    require_fields(data, ["message"])
    message = validate_string(data["message"], "Message", 1, 2000)

    material_id = (data.get("materialId") or "").strip()
    conversation_id = (data.get("conversationId") or "").strip()

    material_context = None
    material_title = None
    if material_id:
        material = firebase_service.get_doc("materials", material_id)
        if not material:
            return jsonify({"error": "Selected study material not found."}), 404
        if material.get("userId") != g.user_id:
            return jsonify({"error": "Access denied."}), 403
        material_context = material.get("extractedText", "")
        material_title = material.get("fileName", "Study Material")

    conversation = None
    history = []
    if conversation_id:
        conversation = firebase_service.get_doc("chatHistory", conversation_id)
        if conversation and conversation.get("userId") != g.user_id:
            return jsonify({"error": "Access denied."}), 403
        if conversation:
            history = list(conversation.get("messages", []))

    reply = ai_service.answer_study_question(
        question=message,
        material_context=material_context,
        material_title=material_title,
        history=history,
    )

    now = utc_now_iso()
    user_msg = {"role": "user", "content": message, "timestamp": now}
    assistant_msg = {
        "role": "assistant",
        "content": reply["answer"],
        "sourceBasis": reply["sourceBasis"],
        "documentEvidence": reply["documentEvidence"],
        "followUpSuggestions": reply["followUpSuggestions"],
        "timestamp": now,
    }
    updated_messages = history + [user_msg, assistant_msg]

    if conversation:
        saved = firebase_service.update_doc(
            "chatHistory",
            conversation_id,
            {
                "messages": updated_messages[-40:],
                "materialId": material_id or conversation.get("materialId", ""),
                "materialName": material_title or conversation.get("materialName", ""),
                "updatedAt": now,
            },
        )
    else:
        saved = firebase_service.add_doc(
            "chatHistory",
            {
                "userId": g.user_id,
                "title": message[:60],
                "materialId": material_id,
                "materialName": material_title or "",
                "messages": updated_messages,
                "createdAt": now,
                "updatedAt": now,
            },
        )

    return jsonify({
        "conversation": saved,
        "reply": assistant_msg,
    }), 200


@assistant_bp.route("/history", methods=["GET"])
@require_auth
def list_conversations():
    docs = firebase_service.query_by_user("chatHistory", g.user_id, order_by="updatedAt", descending=True, limit=20)
    return jsonify({"conversations": docs}), 200


@assistant_bp.route("/history/<conversation_id>", methods=["DELETE"])
@require_auth
def delete_conversation(conversation_id: str):
    doc = firebase_service.get_doc("chatHistory", conversation_id)
    if not doc:
        return jsonify({"error": "Conversation not found."}), 404
    if doc.get("userId") != g.user_id:
        return jsonify({"error": "Access denied."}), 403
    firebase_service.delete_doc("chatHistory", conversation_id)
    return jsonify({"message": "Conversation deleted."}), 200
