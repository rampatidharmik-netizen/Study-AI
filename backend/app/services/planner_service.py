import uuid
from datetime import datetime, timedelta, timezone


def normalize_and_enforce_budget(
    raw_tasks: list[dict],
    daily_available_minutes: int,
    start_date_str: str,
    exam_date_str: str,
) -> list[dict]:
    """Ensure AI-generated tasks never exceed the student's daily study hour budget."""
    try:
        start_dt = datetime.strptime(start_date_str, "%Y-%m-%d").date()
    except ValueError:
        start_dt = datetime.now(timezone.utc).date()

    try:
        exam_dt = datetime.strptime(exam_date_str, "%Y-%m-%d").date()
    except ValueError:
        exam_dt = start_dt + timedelta(days=7)

    if exam_dt < start_dt:
        exam_dt = start_dt + timedelta(days=7)

    daily_used: dict[str, int] = {}
    normalized: list[dict] = []

    for task in raw_tasks:
        if not isinstance(task, dict):
            continue
        duration = max(15, min(int(task.get("durationMinutes", 45)), daily_available_minutes))
        requested_date = str(task.get("date", start_dt.isoformat()))[:10]
        try:
            task_date = datetime.strptime(requested_date, "%Y-%m-%d").date()
        except ValueError:
            task_date = start_dt

        if task_date < start_dt:
            task_date = start_dt

        # Find earliest day >= task_date that still has budget remaining
        assigned_date = None
        for offset in range(30):
            candidate = task_date + timedelta(days=offset)
            if candidate > exam_dt and offset > 0:
                break
            cand_str = candidate.isoformat()
            if daily_used.get(cand_str, 0) + duration <= daily_available_minutes:
                assigned_date = cand_str
                daily_used[cand_str] = daily_used.get(cand_str, 0) + duration
                break

        if assigned_date is None:
            # Cap remaining minutes on start_date..exam_dt if schedule is dense, or place after exam window
            fallback_date = exam_dt.isoformat()
            if daily_used.get(fallback_date, 0) + duration > daily_available_minutes:
                continue
            assigned_date = fallback_date
            daily_used[fallback_date] = daily_used.get(fallback_date, 0) + duration

        priority = str(task.get("priority", "medium")).lower()
        if priority not in ("high", "medium", "low"):
            priority = "medium"

        task_type = str(task.get("taskType", "study")).lower()
        if task_type not in ("study", "revision", "practice_quiz"):
            task_type = "study"

        normalized.append({
            "id": str(uuid.uuid4())[:12],
            "date": assigned_date,
            "subject": str(task.get("subject", "General")).strip()[:80],
            "topic": str(task.get("topic", "Core Topic")).strip()[:120],
            "taskType": task_type,
            "title": str(task.get("title", "Focused Study Session")).strip()[:160],
            "durationMinutes": duration,
            "priority": priority,
            "breakRecommendation": str(task.get("breakRecommendation", "Take a 5-10 minute break.")).strip()[:160],
            "completed": False,
            "completedAt": None,
        })

    normalized.sort(key=lambda t: (t["date"], {"high": 0, "medium": 1, "low": 2}.get(t["priority"], 1)))
    return normalized
