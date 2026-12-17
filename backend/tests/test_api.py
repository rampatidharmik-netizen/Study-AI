import io
from tests.conftest import build_sample_docx_bytes, build_sample_pdf_bytes

AUTH_U1 = {"Authorization": "Bearer token-user-1"}
AUTH_U2 = {"Authorization": "Bearer token-user-2"}


def test_health_endpoint(app_client):
    client, _, _ = app_client
    resp = client.get("/api/health")
    assert resp.status_code == 200
    data = resp.get_json()
    assert data["status"] == "ok"
    assert data["firebaseConfigured"] is True
    assert data["groqConfigured"] is True


def test_auth_flow_and_profile_update(app_client):
    client, _, _ = app_client

    # Register via Bearer token
    reg = client.post("/api/auth/register", headers=AUTH_U1, json={"name": "Alice Student"})
    assert reg.status_code == 201
    assert reg.get_json()["user"]["email"] == "alice@studyai.test"

    # Fetch profile
    me = client.get("/api/auth/me", headers=AUTH_U1)
    assert me.status_code == 200
    assert me.get_json()["user"]["name"] == "Alice Student"

    # Update profile & preferences
    upd = client.put(
        "/api/auth/me",
        headers=AUTH_U1,
        json={"name": "Alice Updated", "preferences": {"dailyStudyGoalMinutes": 180, "targetExam": "MCAT"}},
    )
    assert upd.status_code == 200
    assert upd.get_json()["user"]["name"] == "Alice Updated"
    assert upd.get_json()["user"]["preferences"]["dailyStudyGoalMinutes"] == 180


def test_end_to_end_study_workflow(app_client):
    client, _, _ = app_client

    # 1. Upload DOCX material
    docx_bytes = build_sample_docx_bytes(
        "Cellular respiration is the metabolic process where cells convert glucose into ATP. "
        "Glycolysis occurs in the cytoplasm and breaks glucose into pyruvate."
    )
    up = client.post(
        "/api/materials/upload",
        headers=AUTH_U1,
        data={"file": (io.BytesIO(docx_bytes), "biology_notes.docx"), "subject": "Biology"},
        content_type="multipart/form-data",
    )
    assert up.status_code == 201
    material_id = up.get_json()["material"]["id"]
    assert up.get_json()["material"]["wordCount"] >= 15

    # 2. Generate summary
    sum_resp = client.post(
        "/api/summaries/generate",
        headers=AUTH_U1,
        json={"materialId": material_id, "summaryType": "exam_notes"},
    )
    assert sum_resp.status_code == 201
    summary_id = sum_resp.get_json()["summary"]["id"]
    assert "ATP" in sum_resp.get_json()["summary"]["content"]

    # Edit summary
    edit_sum = client.put(
        f"/api/summaries/{summary_id}",
        headers=AUTH_U1,
        json={"title": "Edited Bio Notes"},
    )
    assert edit_sum.status_code == 200
    assert edit_sum.get_json()["summary"]["title"] == "Edited Bio Notes"

    # 3. Generate flashcards & mark revision status
    fc_resp = client.post(
        "/api/flashcards/generate",
        headers=AUTH_U1,
        json={"materialId": material_id, "count": 5},
    )
    assert fc_resp.status_code == 201
    fc_set = fc_resp.get_json()["flashcardSet"]
    cards = fc_set["cards"]
    cards[0]["status"] = "known"
    cards[1]["status"] = "needs_revision"
    fc_upd = client.put(f"/api/flashcards/{fc_set['id']}", headers=AUTH_U1, json={"cards": cards})
    assert fc_upd.status_code == 200

    # 4. Generate quiz, submit once, verify duplicate prevention
    quiz_resp = client.post(
        "/api/quizzes/generate",
        headers=AUTH_U1,
        json={"materialId": material_id, "difficulty": "medium", "numQuestions": 3},
    )
    assert quiz_resp.status_code == 201
    quiz = quiz_resp.get_json()["quiz"]
    assert "correctAnswer" not in quiz["questions"][0]

    answers = {
        quiz["questions"][0]["id"]: "Cytoplasm",
        quiz["questions"][1]["id"]: "False",  # wrong intentionally to test weak topics
        quiz["questions"][2]["id"]: "ATP molecule",
    }
    sub_payload = {"answers": answers, "timeTakenSeconds": 42, "clientAttemptId": "attempt-xyz-1"}
    sub1 = client.post(f"/api/quizzes/{quiz['id']}/submit", headers=AUTH_U1, json=sub_payload)
    assert sub1.status_code == 201
    attempt = sub1.get_json()["attempt"]
    assert attempt["correctAnswers"] == 2
    assert attempt["incorrectAnswers"] == 1
    assert "Mitochondria" in attempt["suggestedRevisionTopics"]

    # Duplicate submit with same clientAttemptId should not double-record
    sub2 = client.post(f"/api/quizzes/{quiz['id']}/submit", headers=AUTH_U1, json=sub_payload)
    assert sub2.status_code == 200
    assert sub2.get_json()["duplicatePrevented"] is True

    # 5. Generate adaptive study schedule (120 min daily budget -> 60+90=150 must split across days!)
    plan_resp = client.post(
        "/api/planner/generate",
        headers=AUTH_U1,
        json={
            "subjects": [{"subject": "Biology", "topics": ["Glycolysis", "Krebs Cycle"], "difficulty": "hard"}],
            "examDate": "2026-12-20",
            "startDate": "2026-12-16",
            "dailyAvailableHours": 2,
        },
    )
    assert plan_resp.status_code == 201
    tasks = plan_resp.get_json()["schedule"]["tasks"]
    assert len(tasks) == 2
    # Check daily budget invariant: no single day exceeds 120 minutes
    mins_by_day = {}
    for t in tasks:
        mins_by_day[t["date"]] = mins_by_day.get(t["date"], 0) + t["durationMinutes"]
    assert all(m <= 120 for m in mins_by_day.values())

    # Complete task -> creates studySession
    comp_resp = client.put(
        f"/api/planner/tasks/{tasks[0]['id']}",
        headers=AUTH_U1,
        json={"completed": True},
    )
    assert comp_resp.status_code == 200
    assert comp_resp.get_json()["task"]["completed"] is True

    # 6. Analytics reflects real Firestore records
    ov = client.get("/api/analytics/overview", headers=AUTH_U1).get_json()["overview"]
    assert ov["totalMaterials"] == 1
    assert ov["totalSummaries"] == 1
    assert ov["quizzesCompleted"] == 1
    assert ov["totalStudyMinutes"] == tasks[0]["durationMinutes"]

    weak = client.get("/api/analytics/weak-topics", headers=AUTH_U1).get_json()["weakTopics"]
    assert any(w["topic"] == "Mitochondria" for w in weak)

    # 7. AI Assistant chat
    chat_resp = client.post(
        "/api/assistant/chat",
        headers=AUTH_U1,
        json={"materialId": material_id, "message": "Where does glycolysis happen?"},
    )
    assert chat_resp.status_code == 200
    assert chat_resp.get_json()["reply"]["sourceBasis"] == "document"

    # 8. Important Q&A, PyMuPDF PDF upload, manual paste, insights & endpoint aliases
    iq_resp = client.post(
        "/api/summaries/important-questions",
        headers=AUTH_U1,
        json={"materialId": material_id, "summaryId": summary_id, "count": 3},
    )
    assert iq_resp.status_code == 201
    assert len(iq_resp.get_json()["importantQuestions"]) == 3

    pdf_bytes = build_sample_pdf_bytes("Photosynthesis converts light energy into chemical energy inside chloroplasts.")
    pdf_up = client.post(
        "/api/materials/upload",
        headers=AUTH_U1,
        data={"file": (io.BytesIO(pdf_bytes), "photosynthesis.pdf"), "subject": "Biology"},
        content_type="multipart/form-data",
    )
    assert pdf_up.status_code == 201
    assert "Photosynthesis" in pdf_up.get_json()["material"]["preview"]

    paste_up = client.post(
        "/api/materials/paste",
        headers=AUTH_U1,
        json={"title": "Quick Chemistry Notes", "subject": "Chemistry", "content": "Covalent bonds share electron pairs between atoms to achieve stability."},
    )
    assert paste_up.status_code == 201
    assert paste_up.get_json()["material"]["fileType"] == "note"

    assert client.get("/api/auth/profile", headers=AUTH_U1).status_code == 200
    assert client.get("/api/schedules", headers=AUTH_U1).status_code == 200
    assert client.get("/api/analytics/dashboard", headers=AUTH_U1).status_code == 200
    ins_resp = client.post("/api/analytics/insights", headers=AUTH_U1)
    assert ins_resp.status_code == 200
    assert ins_resp.get_json()["insights"]["priorityFocus"] == "Mitochondria"
