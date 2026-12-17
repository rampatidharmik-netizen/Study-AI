from datetime import datetime, timedelta, timezone
from flask import Blueprint, g, jsonify, request
from app.middleware.authentication import require_auth
from app.middleware.rate_limiter import rate_limit
from app.services.ai_service import ai_service
from app.services.firebase_service import firebase_service, utc_now_iso
from app.services.planner_service import normalize_and_enforce_budget
from app.utils.validators import ValidationError, require_fields, validate_int_range, validate_string

planner_bp = Blueprint("planner", __name__, url_prefix="/api/planner")
schedules_bp = Blueprint("schedules", __name__, url_prefix="/api/schedules")
tasks_bp = Blueprint("tasks", __name__, url_prefix="/api/tasks")


def _get_latest_schedule(user_id: str) -> dict | None:
    schedules = firebase_service.query_by_user(
        "studySchedules", user_id, order_by="createdAt", descending=True, limit=1
    )
    return schedules[0] if schedules else None


@planner_bp.route("/generate", methods=["POST"])
@schedules_bp.route("/generate", methods=["POST"])
@require_auth
@rate_limit(max_requests=8, window_seconds=60, scope="ai_planner")
def generate_schedule():
    data = request.get_json(silent=True) or {}
    require_fields(data, ["subjects", "examDate"])

    subjects = data.get("subjects")
    if not isinstance(subjects, list) or not subjects:
        raise ValidationError("Provide at least one subject to plan.")

    cleaned_subjects = []
    for item in subjects[:10]:
        if isinstance(item, str) and item.strip():
            cleaned_subjects.append({"subject": item.strip()[:80], "topics": [], "difficulty": "medium"})
        elif isinstance(item, dict) and str(item.get("subject", "")).strip():
            topics = [str(t).strip()[:80] for t in item.get("topics", []) if str(t).strip()]
            cleaned_subjects.append({
                "subject": str(item["subject"]).strip()[:80],
                "topics": topics[:12],
                "difficulty": str(item.get("difficulty", "medium")).lower(),
            })
    if not cleaned_subjects:
        raise ValidationError("Provide at least one valid subject.")

    exam_date = validate_string(data["examDate"], "examDate", 8, 20)[:10]
    daily_hours = float(data.get("dailyAvailableHours", 2))
    if daily_hours < 0.5 or daily_hours > 14:
        raise ValidationError("dailyAvailableHours must be between 0.5 and 14 hours.")
    daily_minutes = validate_int_range(round(daily_hours * 60), "dailyAvailableMinutes", 30, 840)
    start_date = str(data.get("startDate") or datetime.now(timezone.utc).date().isoformat())[:10]

    # Pull actual user weak topics & incomplete tasks from Firestore
    attempts = firebase_service.query_by_user("quizAttempts", g.user_id, order_by="completedAt", descending=True, limit=20)
    weak_topics = []
    for att in attempts:
        for tp in att.get("topicPerformance", []):
            if tp.get("accuracy", 100) < 70:
                weak_topics.append({"topic": tp["topic"], "accuracy": tp["accuracy"]})

    previous = _get_latest_schedule(g.user_id)
    incomplete_tasks = [
        {"subject": t.get("subject"), "topic": t.get("topic"), "title": t.get("title")}
        for t in (previous.get("tasks", []) if previous else [])
        if not t.get("completed")
    ][:10]

    ai_payload = {
        "subjects": cleaned_subjects,
        "startDate": start_date,
        "examDate": exam_date,
        "dailyAvailableMinutes": daily_minutes,
        "weakTopics": weak_topics[:10],
        "incompleteTasks": incomplete_tasks,
    }
    plan = ai_service.generate_study_plan(ai_payload)
    tasks = normalize_and_enforce_budget(
        plan["tasks"],
        daily_available_minutes=daily_minutes,
        start_date_str=start_date,
        exam_date_str=exam_date,
    )
    if not tasks:
        # Ensure at least one valid task if AI dates were out of range
        fallback_date = start_date
        tasks = normalize_and_enforce_budget(
            [{"date": fallback_date, "subject": cleaned_subjects[0]["subject"], "topic": "Core Review", "durationMinutes": min(60, daily_minutes), "priority": "high", "title": f"Review {cleaned_subjects[0]['subject']}"}],
            daily_available_minutes=daily_minutes,
            start_date_str=start_date,
            exam_date_str=exam_date,
        )

    schedule_record = {
        "userId": g.user_id,
        "subjects": cleaned_subjects,
        "examDate": exam_date,
        "startDate": start_date,
        "dailyAvailableHours": daily_hours,
        "strategySummary": plan["strategySummary"],
        "tasks": tasks,
        "createdAt": utc_now_iso(),
        "updatedAt": utc_now_iso(),
    }
    stored = firebase_service.add_doc("studySchedules", schedule_record)
    return jsonify({"schedule": stored, "message": "Adaptive study schedule generated."}), 201


@planner_bp.route("", methods=["GET"])
@schedules_bp.route("", methods=["GET"])
@require_auth
def get_schedule():
    schedule = _get_latest_schedule(g.user_id)
    return jsonify({"schedule": schedule}), 200


@planner_bp.route("/tasks/<task_id>", methods=["PUT"])
@tasks_bp.route("/<task_id>", methods=["PUT"])
@require_auth
def update_task(task_id: str):
    schedule = _get_latest_schedule(g.user_id)
    if not schedule:
        return jsonify({"error": "No active study schedule found."}), 404

    data = request.get_json(silent=True) or {}
    tasks = list(schedule.get("tasks", []))
    target_idx = next((i for i, t in enumerate(tasks) if t.get("id") == task_id), None)
    if target_idx is None:
        return jsonify({"error": "Study task not found."}), 404

    task = dict(tasks[target_idx])
    was_completed = bool(task.get("completed"))

    if "title" in data:
        task["title"] = validate_string(data["title"], "Title", 1, 160)
    if "date" in data:
        task["date"] = validate_string(data["date"], "Date", 8, 20)[:10]
    if "durationMinutes" in data:
        task["durationMinutes"] = validate_int_range(data["durationMinutes"], "durationMinutes", 10, 480)
    if "priority" in data and str(data["priority"]).lower() in ("high", "medium", "low"):
        task["priority"] = str(data["priority"]).lower()
    if "completed" in data:
        now_completed = bool(data["completed"])
        task["completed"] = now_completed
        task["completedAt"] = utc_now_iso() if now_completed else None

        # Log actual study session when newly marked complete
        if now_completed and not was_completed:
            firebase_service.add_doc("studySessions", {
                "userId": g.user_id,
                "subject": task.get("subject", "General"),
                "topic": task.get("topic", "General"),
                "duration": int(task.get("durationMinutes", 30)),
                "taskId": task_id,
                "completedAt": utc_now_iso(),
            })

    tasks[target_idx] = task
    updated = firebase_service.update_doc(
        "studySchedules",
        schedule["id"],
        {"tasks": tasks, "updatedAt": utc_now_iso()},
    )
    return jsonify({"schedule": updated, "task": task, "message": "Study task updated."}), 200


@planner_bp.route("/tasks/<task_id>", methods=["DELETE"])
@tasks_bp.route("/<task_id>", methods=["DELETE"])
@require_auth
def delete_task(task_id: str):
    schedule = _get_latest_schedule(g.user_id)
    if not schedule:
        return jsonify({"error": "No active study schedule found."}), 404

    tasks = list(schedule.get("tasks", []))
    remaining = [t for t in tasks if t.get("id") != task_id]
    if len(remaining) == len(tasks):
        return jsonify({"error": "Study task not found."}), 404

    updated = firebase_service.update_doc(
        "studySchedules",
        schedule["id"],
        {"tasks": remaining, "updatedAt": utc_now_iso()},
    )
    return jsonify({"schedule": updated, "message": "Study task deleted."}), 200


@planner_bp.route("/reschedule-incomplete", methods=["POST"])
@require_auth
def reschedule_incomplete():
    schedule = _get_latest_schedule(g.user_id)
    if not schedule:
        return jsonify({"error": "No active study schedule found."}), 404

    today = datetime.now(timezone.utc).date()
    today_str = today.isoformat()
    tasks = list(schedule.get("tasks", []))
    shifted = 0
    for idx, t in enumerate(tasks):
        if not t.get("completed") and str(t.get("date", "")) < today_str:
            tasks[idx] = {
                **t,
                "date": (today + timedelta(days=shifted % 3)).isoformat(),
            }
            shifted += 1

    tasks.sort(key=lambda t: (t.get("date", ""), t.get("priority", "medium")))
    updated = firebase_service.update_doc(
        "studySchedules",
        schedule["id"],
        {"tasks": tasks, "updatedAt": utc_now_iso()},
    )
    return jsonify({"schedule": updated, "rescheduledCount": shifted, "message": f"Rescheduled {shifted} incomplete task(s)."}), 200
