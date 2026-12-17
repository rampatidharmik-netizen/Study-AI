from collections import defaultdict


def evaluate_quiz_submission(quiz: dict, submitted_answers: dict, time_taken_seconds: int) -> dict:
    """Grade quiz answers deterministically on the backend and compute topic breakdowns."""
    questions = quiz.get("questions", [])
    total = len(questions)
    correct_count = 0
    topic_stats: dict[str, dict[str, int]] = defaultdict(lambda: {"total": 0, "correct": 0})
    results = []

    for q in questions:
        qid = q["id"]
        q_type = q.get("type", "mcq")
        topic = q.get("topic") or quiz.get("subject") or "General"
        correct_answer = str(q.get("correctAnswer", "")).strip()
        user_answer = str(submitted_answers.get(qid, "")).strip()

        is_correct = False
        if user_answer:
            if q_type in ("mcq", "true_false"):
                is_correct = user_answer.lower() == correct_answer.lower()
            else:
                keywords = q.get("keywords") or []
                user_lower = user_answer.lower()
                if user_lower == correct_answer.lower():
                    is_correct = True
                elif keywords:
                    matched = sum(1 for kw in keywords if kw.lower() in user_lower)
                    is_correct = matched >= max(1, (len(keywords) + 1) // 2)
                else:
                    # Fallback overlap ratio with model answer words
                    model_words = {w for w in correct_answer.lower().split() if len(w) > 3}
                    user_words = {w for w in user_lower.split() if len(w) > 3}
                    is_correct = bool(model_words) and (len(model_words & user_words) / len(model_words) >= 0.45)

        if is_correct:
            correct_count += 1
            topic_stats[topic]["correct"] += 1
        topic_stats[topic]["total"] += 1

        results.append({
            "questionId": qid,
            "question": q.get("question", ""),
            "type": q_type,
            "topic": topic,
            "userAnswer": user_answer,
            "correctAnswer": correct_answer,
            "isCorrect": is_correct,
            "explanation": q.get("explanation", ""),
        })

    incorrect_count = total - correct_count
    score_pct = round((correct_count / total) * 100, 1) if total > 0 else 0.0

    topic_performance = []
    suggested_revision_topics = []
    for topic, stats in topic_stats.items():
        acc = round((stats["correct"] / stats["total"]) * 100, 1) if stats["total"] else 0.0
        topic_performance.append({
            "topic": topic,
            "correct": stats["correct"],
            "total": stats["total"],
            "accuracy": acc,
        })
        if acc < 70.0:
            suggested_revision_topics.append(topic)

    return {
        "totalQuestions": total,
        "correctAnswers": correct_count,
        "incorrectAnswers": incorrect_count,
        "score": score_pct,
        "timeTakenSeconds": max(0, int(time_taken_seconds)),
        "topicPerformance": topic_performance,
        "suggestedRevisionTopics": suggested_revision_topics,
        "results": results,
    }
