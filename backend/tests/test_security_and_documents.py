import io

AUTH_U1 = {"Authorization": "Bearer token-user-1"}
AUTH_U2 = {"Authorization": "Bearer token-user-2"}


def test_unauthenticated_requests_rejected(app_client):
    client, _, _ = app_client
    for path in ["/api/materials", "/api/summaries", "/api/flashcards", "/api/quizzes", "/api/analytics/overview"]:
        resp = client.get(path)
        assert resp.status_code == 401


def test_cross_user_isolation(app_client):
    client, _, _ = app_client
    # User 1 uploads TXT material
    up = client.post(
        "/api/materials/upload",
        headers=AUTH_U1,
        data={"file": (io.BytesIO(b"Quantum mechanics studies wave functions and energy levels in atoms."), "physics.txt"), "subject": "Physics"},
        content_type="multipart/form-data",
    )
    assert up.status_code == 201
    mat_id = up.get_json()["material"]["id"]

    # User 2 cannot read, summarize, or delete User 1's material
    assert client.get(f"/api/materials/{mat_id}", headers=AUTH_U2).status_code == 403
    assert client.delete(f"/api/materials/{mat_id}", headers=AUTH_U2).status_code == 403
    assert client.post("/api/summaries/generate", headers=AUTH_U2, json={"materialId": mat_id}).status_code == 403


def test_invalid_file_uploads_rejected(app_client):
    client, _, _ = app_client

    # Unsupported extension
    bad_ext = client.post(
        "/api/materials/upload",
        headers=AUTH_U1,
        data={"file": (io.BytesIO(b"#!/bin/sh\necho hi"), "script.sh"), "subject": "CS"},
        content_type="multipart/form-data",
    )
    assert bad_ext.status_code == 400

    # Empty file
    empty = client.post(
        "/api/materials/upload",
        headers=AUTH_U1,
        data={"file": (io.BytesIO(b""), "empty.txt"), "subject": "CS"},
        content_type="multipart/form-data",
    )
    assert empty.status_code == 400

    # Corrupted PDF
    corrupt_pdf = client.post(
        "/api/materials/upload",
        headers=AUTH_U1,
        data={"file": (io.BytesIO(b"not a real pdf binary"), "broken.pdf"), "subject": "CS"},
        content_type="multipart/form-data",
    )
    assert corrupt_pdf.status_code == 400
