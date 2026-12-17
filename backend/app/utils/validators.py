import re
from typing import Any


EMAIL_REGEX = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class ValidationError(Exception):
    """Raised when request input fails validation."""

    def __init__(self, message: str, status_code: int = 400, details: Any = None):
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.details = details


def require_fields(data: dict, fields: list[str]) -> None:
    if not isinstance(data, dict):
        raise ValidationError("Request body must be a JSON object.")
    missing = [f for f in fields if data.get(f) is None or (isinstance(data.get(f), str) and not data.get(f).strip())]
    if missing:
        raise ValidationError(f"Missing required field(s): {', '.join(missing)}")


def validate_email(email: str) -> str:
    if not isinstance(email, str) or not EMAIL_REGEX.match(email.strip()):
        raise ValidationError("Please enter a valid email address.")
    return email.strip().lower()


def validate_password(password: str) -> str:
    if not isinstance(password, str) or len(password) < 8:
        raise ValidationError("Password must be at least 8 characters long.")
    if not re.search(r"[A-Za-z]", password) or not re.search(r"\d", password):
        raise ValidationError("Password must contain at least one letter and one number.")
    return password


def validate_string(value: Any, field_name: str, min_len: int = 1, max_len: int = 200) -> str:
    if not isinstance(value, str):
        raise ValidationError(f"{field_name} must be a string.")
    cleaned = value.strip()
    if len(cleaned) < min_len:
        raise ValidationError(f"{field_name} must be at least {min_len} character(s).")
    if len(cleaned) > max_len:
        raise ValidationError(f"{field_name} must not exceed {max_len} characters.")
    return cleaned


def validate_int_range(value: Any, field_name: str, min_val: int, max_val: int) -> int:
    try:
        parsed = int(value)
    except (TypeError, ValueError):
        raise ValidationError(f"{field_name} must be an integer.")
    if parsed < min_val or parsed > max_val:
        raise ValidationError(f"{field_name} must be between {min_val} and {max_val}.")
    return parsed


def validate_choice(value: Any, field_name: str, choices: list[str]) -> str:
    if not isinstance(value, str) or value.strip().lower() not in [c.lower() for c in choices]:
        raise ValidationError(f"{field_name} must be one of: {', '.join(choices)}.")
    for c in choices:
        if c.lower() == value.strip().lower():
            return c
    return value.strip()
