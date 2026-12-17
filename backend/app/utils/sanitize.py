import re
from werkzeug.utils import secure_filename


CONTROL_CHARS_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")


def sanitize_text(text: str, max_length: int | None = None) -> str:
    """Remove null/control bytes and normalize whitespace safely."""
    if not isinstance(text, str):
        return ""
    cleaned = CONTROL_CHARS_RE.sub("", text).strip()
    if max_length is not None and len(cleaned) > max_length:
        cleaned = cleaned[:max_length]
    return cleaned


def sanitize_filename(filename: str) -> str:
    """Sanitize uploaded filename while preserving extension."""
    safe = secure_filename(filename or "document")
    return safe or "document"
