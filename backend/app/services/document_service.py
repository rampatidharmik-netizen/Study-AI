import io
import logging
import math
import fitz
from docx import Document
from app.config import Config
from app.utils.sanitize import sanitize_filename, sanitize_text
from app.utils.validators import ValidationError

logger = logging.getLogger("studyai.documents")

MAX_EXTRACTED_CHARS = 150_000


def get_file_extension(filename: str) -> str:
    if not filename or "." not in filename:
        return ""
    return filename.rsplit(".", 1)[1].lower().strip()


def validate_uploaded_file(file_storage) -> tuple[str, str, bytes]:
    if not file_storage or not file_storage.filename:
        raise ValidationError("Please select a file to upload.")

    safe_name = sanitize_filename(file_storage.filename)
    ext = get_file_extension(safe_name)
    if ext not in Config.ALLOWED_EXTENSIONS:
        raise ValidationError(
            f"Unsupported file format '.{ext or 'unknown'}'. Allowed formats: PDF, DOCX, TXT."
        )

    raw_bytes = file_storage.read()
    if not raw_bytes:
        raise ValidationError("The uploaded file is empty.")

    if len(raw_bytes) > Config.MAX_CONTENT_LENGTH:
        max_mb = Config.MAX_CONTENT_LENGTH // (1024 * 1024)
        raise ValidationError(f"File exceeds the maximum allowed size of {max_mb} MB.", status_code=413)

    return safe_name, ext, raw_bytes


def extract_text_from_bytes(raw_bytes: bytes, file_type: str) -> dict:
    """Extract and validate readable text from PDF, DOCX, or TXT bytes."""
    text = ""
    page_count = 1

    try:
        if file_type == "pdf":
            with fitz.open(stream=raw_bytes, filetype="pdf") as doc:
                if doc.needs_pass and not doc.authenticate(""):
                    raise ValidationError("This PDF is password-protected and cannot be read.")
                page_count = doc.page_count
                pages_text = []
                for idx in range(page_count):
                    try:
                        page_txt = doc.load_page(idx).get_text("text") or ""
                        if page_txt.strip():
                            pages_text.append(page_txt.strip())
                    except Exception as exc:
                        logger.warning("Failed reading PDF page %s: %s", idx + 1, exc)
                text = "\n\n".join(pages_text)

        elif file_type == "docx":
            doc = Document(io.BytesIO(raw_bytes))
            paragraphs = [p.text.strip() for p in doc.paragraphs if p.text and p.text.strip()]
            for table in doc.tables:
                for row in table.rows:
                    row_cells = [cell.text.strip() for cell in row.cells if cell.text and cell.text.strip()]
                    if row_cells:
                        paragraphs.append(" | ".join(row_cells))
            text = "\n\n".join(paragraphs)
            page_count = max(1, math.ceil(len(text) / 2500))

        elif file_type == "txt":
            try:
                text = raw_bytes.decode("utf-8")
            except UnicodeDecodeError:
                text = raw_bytes.decode("latin-1", errors="replace")
            page_count = max(1, math.ceil(len(text) / 2500))

        else:
            raise ValidationError(f"Unsupported file type: {file_type}")

    except ValidationError:
        raise
    except Exception as exc:
        logger.warning("Document extraction error (%s): %s", file_type, type(exc).__name__)
        raise ValidationError(
            "Unable to process this document. The file appears corrupted or unreadable."
        )

    return _finalize_extracted_text(text, page_count=page_count)


def process_pasted_text(raw_text: str) -> dict:
    """Validate and compute metadata for manually pasted study notes."""
    if not isinstance(raw_text, str) or not raw_text.strip():
        raise ValidationError("Please paste some study material text before saving.")
    page_count = max(1, math.ceil(len(raw_text) / 2500))
    return _finalize_extracted_text(raw_text, page_count=page_count)


def _finalize_extracted_text(text: str, page_count: int = 1) -> dict:
    cleaned = sanitize_text(text, max_length=MAX_EXTRACTED_CHARS)
    if len(cleaned) < 20:
        raise ValidationError(
            "No readable text was found in this document. Please provide at least 20 characters of readable text."
        )

    words = cleaned.split()
    word_count = len(words)
    reading_minutes = max(1, math.ceil(word_count / 200))

    return {
        "extractedText": cleaned,
        "preview": cleaned[:600],
        "wordCount": word_count,
        "charCount": len(cleaned),
        "pageCount": page_count,
        "estimatedReadingMinutes": reading_minutes,
        "truncated": len(text) > MAX_EXTRACTED_CHARS,
    }
