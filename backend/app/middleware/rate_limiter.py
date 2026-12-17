import time
from collections import defaultdict, deque
from functools import wraps
from threading import Lock
from flask import g, jsonify, request


class InMemoryRateLimiter:
    """Thread-safe sliding-window rate limiter keyed by user ID or client IP."""

    def __init__(self):
        self._buckets: dict[str, deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def is_allowed(self, key: str, max_requests: int, window_seconds: int) -> tuple[bool, int]:
        now = time.time()
        cutoff = now - window_seconds
        with self._lock:
            bucket = self._buckets[key]
            while bucket and bucket[0] < cutoff:
                bucket.popleft()
            if len(bucket) >= max_requests:
                retry_after = max(1, int(bucket[0] + window_seconds - now))
                return False, retry_after
            bucket.append(now)
            return True, 0

    def reset(self):
        with self._lock:
            self._buckets.clear()


rate_limiter = InMemoryRateLimiter()


def rate_limit(max_requests: int = 20, window_seconds: int = 60, scope: str = "default"):
    """Decorator to apply rate limiting per authenticated user or IP."""

    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            from flask import current_app
            if current_app.config.get("TESTING") and not current_app.config.get("ENABLE_RATE_LIMIT_IN_TESTS"):
                return fn(*args, **kwargs)
            uid = getattr(g, "user_id", None)
            identity = uid or request.remote_addr or "anonymous"
            key = f"{scope}:{identity}"
            allowed, retry_after = rate_limiter.is_allowed(key, max_requests, window_seconds)
            if not allowed:
                return jsonify({
                    "error": "Too many requests. Please wait before trying again.",
                    "retryAfter": retry_after,
                }), 429
            return fn(*args, **kwargs)

        return wrapper

    return decorator
