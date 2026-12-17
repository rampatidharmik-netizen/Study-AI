from collections import defaultdict
from flask import Blueprint, g, jsonify
from app.middleware.authentication import require_auth
from app.middleware.rate_limiter import rate_limit
from app.services.ai_service import ai_service
from app.services.firebase_service import firebase_service

analytics_bp = Blueprint("analytics", __name__, url_prefix="/api/analytics")


@analytics_bp.route("/overview", methods=["GET"])
@analytics_bp.route("/dashboard", methods=["GET"])
@require_auth
def analytics_overview():
    materials = firebase_service.query_by_user("materials", g.user_id, order_by="createdAt", descending=True)
    summaries = firebase_service.query_by_user("summaries", g.user_id, order_by="createdAt", descending=True)
    flashcard_sets = firebase_service.query_by_user("flashcards", g.user_id, order_by="createdAt", descending=True)
    attempts = firebase_service.query_by_user("quizAttempts", g.user_id, order_by="completedAt", descending=True)
    sessions = firebase_service.query_by_user("studySessions", g.user_id, order_by="completedAt", descending=True)
    schedules = firebase_service.query_by_user("studySchedules", g.user_id, order_by="createdAt", descending=True, limit=1)

    total_cards = 0
    known_cards = 0
    revision_cards = 0
    for fs in flashcard_sets:
        for c in fs.get("cards", []):
            total_cards += 1
            if c.get("status") == "known":
                known_cards += 1
            elif c.get("status") == "needs_revision":
                revision_cards += 1

    scores = [float(a.get("score", 0)) for a in attempts]
    avg_score = round(sum(scores) / len(scores), 1) if scores else 0.0
    total_study_minutes = sum(int(s.get("duration", 0)) for s in sessions)

    tasks = schedules[0].get("tasks", []) if schedules else []
    completed_tasks = [t for t in tasks if t.get("completed")]
    upcoming_tasks = [t for t in tasks if not t.get("completed")][:5]

    activities = []
    for m in materials[:4]:
        activities.append({
            "type": "material",
            "title": f"Uploaded {m.get('fileName')}",
            "subject": m.get("subject", "General"),
            "timestamp": m.get("createdAt"),
        })
    for s in summaries[:4]:
        activities.append({
            "type": "summary",
            "title": f"Generated summary: {s.get('title')}",
            "subject": s.get("subject", "General"),
            "timestamp": s.get("createdAt"),
        })
    for a in attempts[:4]:
        activities.append({
            "type": "quiz",
            "title": f"Completed quiz ({a.get('score')}%)",
            "subject": a.get("subject", "General"),
            "timestamp": a.get("completedAt"),
        })
    activities.sort(key=lambda x: str(x.get("timestamp", "")), reverse=True)

    return jsonify({
        "overview": {
            "totalMaterials": len(materials),
            "totalSummaries": len(summaries),
            "totalFlashcardSets": len(flashcard_sets),
            "totalFlashcards": total_cards,
            "knownFlashcards": known_cards,
            "needsRevisionFlashcards": revision_cards,
            "quizzesCompleted": len(attempts),
            "averageQuizScore": avg_score,
            "totalStudyMinutes": total_study_minutes,
            "completedSessions": len(sessions),
            "totalScheduledTasks": len(tasks),
            "completedTasks": len(completed_tasks),
            "upcomingTasks": upcoming_tasks,
            "recentActivities": activities[:8],
        }
    }), 200


@analytics_bp.route("/performance", methods=["GET"])
@require_auth
def analytics_performance():
    attempts = firebase_service.query_by_user("quizAttempts", g.user_id, order_by="completedAt", descending=False)
    flashcard_sets = firebase_service.query_by_user("flashcards", g.user_id, order_by=None)
    sessions = firebase_service.query_by_user("studySessions", g.user_id, order_by="completedAt", descending=False)

    score_trend = [
        {
            "date": str(a.get("completedAt", ""))[:10],
            "score": float(a.get("score", 0)),
            "quizTitle": a.get("quizTitle", "Quiz"),
            "subject": a.get("subject", "General"),
        }
        for a in attempts
    ]

    subject_agg = defaultdict(lambda: {"totalScore": 0.0, "count": 0})
    for a in attempts:
        subj = a.get("subject", "General")
        subject_agg[subj]["totalScore"] += float(a.get("score", 0))
        subject_agg[subj]["count"] += 1

    subject_scores = [
        {
            "subject": subj,
            "averageScore": round(vals["totalScore"] / vals["count"], 1),
            "attempts": vals["count"],
        }
        for subj, vals in subject_agg.items()
    ]

    fc_agg = defaultdict(lambda: {"known": 0, "needs_revision": 0, "new": 0})
    for fs in flashcard_sets:
        subj = fs.get("subject", "General")
        for c in fs.get("cards", []):
            st = c.get("status", "new")
            if st not in ("known", "needs_revision", "new"):
                st = "new"
            fc_agg[subj][st] += 1

    flashcard_progress = [
        {"subject": subj, **counts} for subj, counts in fc_agg.items()
    ]

    study_by_day = defaultdict(int)
    for s in sessions:
        day = str(s.get("completedAt", ""))[:10]
        if day:
            study_by_day[day] += int(s.get("duration", 0))

    study_time_trend = [
        {"date": day, "minutes": mins} for day, mins in sorted(study_by_day.items())
    ]

    return jsonify({
        "scoreTrend": score_trend,
        "subjectScores": subject_scores,
        "flashcardProgress": flashcard_progress,
        "studyTimeTrend": study_time_trend,
    }), 200


@analytics_bp.route("/weak-topics", methods=["GET"])
@require_auth
def analytics_weak_topics():
    attempts = firebase_service.query_by_user("quizAttempts", g.user_id, order_by="completedAt", descending=True)
    flashcard_sets = firebase_service.query_by_user("flashcards", g.user_id, order_by=None)

    topic_totals = defaultdict(lambda: {"correct": 0, "total": 0, "subject": "General"})
    for a in attempts:
        subj = a.get("subject", "General")
        for tp in a.get("topicPerformance", []):
            topic_name = tp.get("topic", "General")
            topic_totals[topic_name]["correct"] += int(tp.get("correct", 0))
            topic_totals[topic_name]["total"] += int(tp.get("total", 0))
            topic_totals[topic_name]["subject"] = subj

    topic_accuracy = []
    weak_topics = []
    for topic, vals in topic_totals.items():
        acc = round((vals["correct"] / vals["total"]) * 100, 1) if vals["total"] else 0.0
        entry = {
            "topic": topic,
            "subject": vals["subject"],
            "correct": vals["correct"],
            "total": vals["total"],
            "accuracy": acc,
        }
        topic_accuracy.append(entry)
        if acc < 70.0:
            weak_topics.append({
                **entry,
                "recommendation": f"Review {topic} notes and generate a targeted Easy/Medium practice quiz.",
            })

    # Include flashcards marked needs_revision
    revision_topics = defaultdict(int)
    for fs in flashcard_sets:
        for c in fs.get("cards", []):
            if c.get("status") == "needs_revision":
                revision_topics[c.get("topic") or fs.get("subject", "General")] += 1

    for topic, count in revision_topics.items():
        if not any(w["topic"] == topic for w in weak_topics):
            weak_topics.append({
                "topic": topic,
                "subject": topic,
                "correct": 0,
                "total": count,
                "accuracy": 0.0,
                "needsRevisionCards": count,
                "recommendation": f"You marked {count} flashcard(s) in {topic} for revision.",
            })

    weak_topics.sort(key=lambda x: x["accuracy"])
    topic_accuracy.sort(key=lambda x: x["accuracy"])

    return jsonify({
        "topicAccuracy": topic_accuracy,
        "weakTopics": weak_topics,
    }), 200


@analytics_bp.route("/insights", methods=["POST"])
@require_auth
@rate_limit(max_requests=10, window_seconds=60, scope="ai_insights")
def analytics_insights():
    attempts = firebase_service.query_by_user("quizAttempts", g.user_id, order_by="completedAt", descending=True, limit=25)
    if not attempts:
        return jsonify({
            "insights": {
                "summary": "Complete at least one quiz so StudyAI can analyze your strengths and weak topics.",
                "strengths": [],
                "recommendations": ["Upload a study document and take a 5-question practice quiz to establish your baseline."],
                "priorityFocus": "First Practice Quiz",
            }
        }), 200

    subject_agg = defaultdict(lambda: {"total": 0.0, "count": 0})
    topic_agg = defaultdict(lambda: {"correct": 0, "total": 0})
    for a in attempts:
        subj = a.get("subject", "General")
        subject_agg[subj]["total"] += float(a.get("score", 0))
        subject_agg[subj]["count"] += 1
        for tp in a.get("topicPerformance", []):
            t_name = tp.get("topic", "General")
            topic_agg[t_name]["correct"] += int(tp.get("correct", 0))
            topic_agg[t_name]["total"] += int(tp.get("total", 0))

    subject_averages = [
        {"subject": s, "averageScore": round(v["total"] / v["count"], 1), "attempts": v["count"]}
        for s, v in subject_agg.items()
    ]
    weak_topics = [
        {
            "topic": t,
            "accuracy": round((v["correct"] / v["total"]) * 100, 1) if v["total"] else 0.0,
        }
        for t, v in topic_agg.items()
        if v["total"] and (v["correct"] / v["total"]) * 100 < 75.0
    ]

    payload = {
        "totalAttempts": len(attempts),
        "averageScore": round(sum(float(a.get("score", 0)) for a in attempts) / len(attempts), 1),
        "subjectAverages": subject_averages,
        "weakTopics": weak_topics[:10],
    }

    if ai_service.is_configured():
        try:
            insights = ai_service.analyze_performance(payload)
            return jsonify({"insights": insights}), 200
        except Exception:
            pass

    # Deterministic fallback derived strictly from user's real records
    strong = [s["subject"] for s in subject_averages if s["averageScore"] >= 75]
    focus = weak_topics[0]["topic"] if weak_topics else (subject_averages[0]["subject"] if subject_averages else "Core Review")
    recs = [
        f"Review notes and flashcards for {w['topic']} (current accuracy: {w['accuracy']}%)."
        for w in weak_topics[:3]
    ] or ["Maintain consistency by scheduling spaced revision sessions in the Study Planner."]
    return jsonify({
        "insights": {
            "summary": f"Across {len(attempts)} completed quiz(zes), your average score is {payload['averageScore']}%.",
            "strengths": strong,
            "recommendations": recs,
            "priorityFocus": focus,
        }
    }), 200
