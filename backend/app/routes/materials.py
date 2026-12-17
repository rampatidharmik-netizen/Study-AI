from flask import Blueprint, g, jsonify, request
from app.middleware.authentication import require_auth
from app.middleware.rate_limiter import rate_limit
from app.services.document_service import extract_text_from_bytes, process_pasted_text, validate_uploaded_file
from app.services.firebase_service import firebase_service, utc_now_iso
from app.utils.validators import validate_string

materials_bp = Blueprint("materials", __name__, url_prefix="/api/materials")


def _serialize_material(doc: dict, include_full_text: bool = False) -> dict:
    item = {
        "id": doc["id"],
        "userId": doc["userId"],
        "fileName": doc.get("fileName", "Untitled"),
        "fileType": doc.get("fileType", "txt"),
        "subject": doc.get("subject", "General"),
        "preview": doc.get("preview", ""),
        "wordCount": doc.get("wordCount", 0),
        "charCount": doc.get("charCount", 0),
        "pageCount": doc.get("pageCount", 1),
        "estimatedReadingMinutes": doc.get("estimatedReadingMinutes", 1),
        "fileSizeBytes": doc.get("fileSizeBytes", 0),
        "truncated": doc.get("truncated", False),
        "createdAt": doc.get("createdAt"),
    }
    if include_full_text:
        item["extractedText"] = doc.get("extractedText", "")
    return item


@materials_bp.route("/upload", methods=["POST"])
@require_auth
@rate_limit(max_requests=15, window_seconds=60, scope="materials_upload")
def upload_material():
    if request.is_json:
        return _save_pasted_material(request.get_json(silent=True) or {})

    file_storage = request.files.get("file")
    safe_name, file_type, raw_bytes = validate_uploaded_file(file_storage)

    subject_raw = request.form.get("subject") or "General"
    subject = validate_string(subject_raw, "Subject", 1, 80)

    extracted = extract_text_from_bytes(raw_bytes, file_type)
    record = {
        "userId": g.user_id,
        "fileName": safe_name,
        "fileType": file_type,
        "subject": subject,
        "fileSizeBytes": len(raw_bytes),
        "extractedText": extracted["extractedText"],
        "preview": extracted["preview"],
        "wordCount": extracted["wordCount"],
        "charCount": extracted["charCount"],
        "pageCount": extracted["pageCount"],
        "estimatedReadingMinutes": extracted["estimatedReadingMinutes"],
        "truncated": extracted["truncated"],
        "createdAt": utc_now_iso(),
    }
    stored = firebase_service.add_doc("materials", record)
    return jsonify({
        "material": _serialize_material(stored, include_full_text=False),
        "message": "Document uploaded and processed successfully.",
    }), 201


@materials_bp.route("/paste", methods=["POST"])
@require_auth
@rate_limit(max_requests=20, window_seconds=60, scope="materials_paste")
def paste_material():
    data = request.get_json(silent=True) or {}
    return _save_pasted_material(data)


def _save_pasted_material(data: dict):
    title = validate_string(data.get("title") or "Pasted Study Notes", "Title", 2, 120)
    subject = validate_string(data.get("subject") or "General", "Subject", 1, 80)
    raw_text = data.get("content") if "content" in data else data.get("text", "")
    extracted = process_pasted_text(raw_text)

    record = {
        "userId": g.user_id,
        "fileName": title,
        "fileType": "note",
        "subject": subject,
        "fileSizeBytes": len(extracted["extractedText"].encode("utf-8")),
        "extractedText": extracted["extractedText"],
        "preview": extracted["preview"],
        "wordCount": extracted["wordCount"],
        "charCount": extracted["charCount"],
        "pageCount": extracted["pageCount"],
        "estimatedReadingMinutes": extracted["estimatedReadingMinutes"],
        "truncated": extracted["truncated"],
        "createdAt": utc_now_iso(),
    }
    stored = firebase_service.add_doc("materials", record)
    return jsonify({
        "material": _serialize_material(stored, include_full_text=False),
        "message": "Study notes saved successfully.",
    }), 201


@materials_bp.route("", methods=["GET"])
@require_auth
def list_materials():
    subject = (request.args.get("subject") or "").strip()
    search = (request.args.get("search") or "").strip().lower()

    docs = firebase_service.query_by_user(
        "materials",
        g.user_id,
        order_by="createdAt",
        descending=True,
        extra_filters={"subject": subject} if subject else None,
    )
    if search:
        docs = [
            d for d in docs
            if search in str(d.get("fileName", "")).lower()
            or search in str(d.get("subject", "")).lower()
            or search in str(d.get("preview", "")).lower()
        ]
    return jsonify({"materials": [_serialize_material(d, include_full_text=False) for d in docs]}), 200


@materials_bp.route("/<material_id>", methods=["GET"])
@require_auth
def get_material(material_id: str):
    doc = firebase_service.get_doc("materials", material_id)
    if not doc:
        return jsonify({"error": "Study material not found."}), 404
    if doc.get("userId") != g.user_id:
        return jsonify({"error": "Access denied."}), 403
    return jsonify({"material": _serialize_material(doc, include_full_text=True)}), 200


@materials_bp.route("/<material_id>", methods=["DELETE"])
@require_auth
def delete_material(material_id: str):
    doc = firebase_service.get_doc("materials", material_id)
    if not doc:
        return jsonify({"error": "Study material not found."}), 404
    if doc.get("userId") != g.user_id:
        return jsonify({"error": "Access denied."}), 403

    firebase_service.delete_doc("materials", material_id)
    return jsonify({"message": "Study material deleted successfully."}), 200
