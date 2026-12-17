import io
import json
import uuid
import fitz
import pytest
from docx import Document
from app import create_app
from app.services.ai_service import ai_service
from app.services.firebase_service import firebase_service


class FakeDocSnap:
    def __init__(self, doc_id: str, data: dict | None):
        self.id = doc_id
        self._data = data

    @property
    def exists(self) -> bool:
        return self._data is not None

    def to_dict(self) -> dict | None:
        return dict(self._data) if self._data is not None else None


class FakeDocRef:
    def __init__(self, store: dict, collection_name: str, doc_id: str):
        self._store = store
        self._col = collection_name
        self.id = doc_id

    def get(self) -> FakeDocSnap:
        col = self._store.setdefault(self._col, {})
        return FakeDocSnap(self.id, col.get(self.id))

    def set(self, data: dict, merge: bool = False):
        col = self._store.setdefault(self._col, {})
        if merge and self.id in col:
            merged = dict(col[self.id])
            merged.update(data)
            col[self.id] = merged
        else:
            col[self.id] = dict(data)

    def update(self, data: dict):
        col = self._store.setdefault(self._col, {})
        if self.id not in col:
            raise KeyError("Document not found")
        merged = dict(col[self.id])
        merged.update(data)
        col[self.id] = merged

    def delete(self):
        col = self._store.setdefault(self._col, {})
        col.pop(self.id, None)


class FakeQuery:
    def __init__(self, store: dict, collection_name: str, filters=None, order_field=None, desc=False, limit_n=None):
        self._store = store
        self._col = collection_name
        self._filters = filters or []
        self._order_field = order_field
        self._desc = desc
        self._limit = limit_n

    def where(self, field: str, op: str, value):
        return FakeQuery(
            self._store,
            self._col,
            self._filters + [(field, op, value)],
            self._order_field,
            self._desc,
            self._limit,
        )

    def order_by(self, field: str, direction=None):
        is_desc = str(direction).upper().endswith("DESCENDING")
        return FakeQuery(self._store, self._col, self._filters, field, is_desc, self._limit)

    def limit(self, n: int):
        return FakeQuery(self._store, self._col, self._filters, self._order_field, self._desc, n)

    def stream(self):
        col = self._store.get(self._col, {})
        results = []
        for doc_id, data in col.items():
            matched = True
            for field, op, val in self._filters:
                if op == "==" and data.get(field) != val:
                    matched = False
                    break
            if matched:
                results.append(FakeDocSnap(doc_id, data))
        if self._order_field:
            results.sort(key=lambda s: str((s.to_dict() or {}).get(self._order_field, "")), reverse=self._desc)
        if self._limit is not None:
            results = results[: self._limit]
        return results


class FakeCollection:
    def __init__(self, store: dict, name: str):
        self._store = store
        self._name = name

    def document(self, doc_id: str) -> FakeDocRef:
        return FakeDocRef(self._store, self._name, doc_id)

    def add(self, data: dict):
        doc_id = str(uuid.uuid4())[:12]
        ref = FakeDocRef(self._store, self._name, doc_id)
        ref.set(data)
        return None, ref

    def where(self, field: str, op: str, value):
        return FakeQuery(self._store, self._name).where(field, op, value)


class FakeFirestore:
    def __init__(self):
        self.data: dict[str, dict[str, dict]] = {}

    def collection(self, name: str) -> FakeCollection:
        return FakeCollection(self.data, name)


class FakeAuth:
    def __init__(self):
        self.tokens = {
            "token-user-1": {"uid": "user-1", "email": "alice@studyai.test", "name": "Alice"},
            "token-user-2": {"uid": "user-2", "email": "bob@studyai.test", "name": "Bob"},
        }
        self.users = {}
        self.revoked = set()

    def verify_id_token(self, token: str) -> dict:
        if token not in self.tokens:
            raise ValueError("Invalid token")
        return self.tokens[token]

    def create_user(self, email: str, password: str, display_name: str):
        for u in self.users.values():
            if u.email == email:
                raise ValueError("EMAIL_EXISTS")
        uid = f"uid-{len(self.users) + 10}"
        user_obj = type("User", (), {"uid": uid, "email": email, "display_name": display_name})()
        self.users[uid] = user_obj
        return user_obj

    def delete_user(self, uid: str):
        self.users.pop(uid, None)

    def revoke_refresh_tokens(self, uid: str):
        self.revoked.add(uid)


def fake_groq_handler(system_prompt: str, user_prompt: str, json_mode: bool) -> str:
    if '"importantQuestions"' in user_prompt:
        return json.dumps({
            "importantQuestions": [
                {
                    "question": "What happens during glycolysis?",
                    "answer": "Glucose is broken down into pyruvate in the cytoplasm, producing ATP.",
                    "topic": "Glycolysis",
                    "importance": "high",
                },
                {
                    "question": "Why is ATP important to cells?",
                    "answer": "ATP serves as the primary energy carrier for cellular processes.",
                    "topic": "Bioenergetics",
                    "importance": "high",
                },
                {
                    "question": "Where does the Krebs cycle occur?",
                    "answer": "Inside the mitochondrial matrix.",
                    "topic": "Krebs Cycle",
                    "importance": "medium",
                },
            ]
        })
    if '"priorityFocus"' in user_prompt:
        return json.dumps({
            "summary": "You scored well on Glycolysis and should revise Mitochondria next.",
            "strengths": ["Biology"],
            "recommendations": ["Review Mitochondria notes and retake a medium quiz."],
            "priorityFocus": "Mitochondria",
        })
    if "keyConcepts" in user_prompt:
        return json.dumps({
            "title": "Cellular Respiration Summary",
            "content": "## Overview\nCellular respiration converts glucose into ATP through glycolysis, the Krebs cycle, and oxidative phosphorylation.",
            "keyConcepts": ["Glycolysis", "Krebs Cycle", "ATP Synthesis"],
            "definitions": [{"term": "ATP", "definition": "Adenosine triphosphate, the primary energy carrier in cells."}],
            "formulas": [{"name": "Aerobic Respiration", "expression": "C6H12O6 + 6O2 -> 6CO2 + 6H2O + ATP", "explanation": "Overall reaction"}],
            "uncertainties": [],
        })
    if '"cards"' in user_prompt:
        return json.dumps({
            "cards": [
                {"question": "Where does glycolysis occur?", "answer": "In the cytoplasm.", "topic": "Glycolysis"},
                {"question": "What is the main energy currency of the cell?", "answer": "ATP (Adenosine triphosphate).", "topic": "Bioenergetics"},
                {"question": "Which organelle hosts the Krebs cycle?", "answer": "The mitochondrion.", "topic": "Krebs Cycle"},
            ]
        })
    if '"questions"' in user_prompt:
        return json.dumps({
            "questions": [
                {
                    "type": "mcq",
                    "topic": "Glycolysis",
                    "question": "Where does glycolysis take place?",
                    "options": ["Cytoplasm", "Nucleus", "Ribosome", "Golgi apparatus"],
                    "correctAnswer": "Cytoplasm",
                    "explanation": "Glycolysis occurs in the cytoplasm without requiring oxygen.",
                },
                {
                    "type": "true_false",
                    "topic": "Mitochondria",
                    "question": "The Krebs cycle takes place inside the mitochondria.",
                    "options": ["True", "False"],
                    "correctAnswer": "True",
                    "explanation": "In eukaryotes, the Krebs cycle occurs in the mitochondrial matrix.",
                },
                {
                    "type": "short_answer",
                    "topic": "Bioenergetics",
                    "question": "Name the primary energy molecule produced by cellular respiration.",
                    "options": [],
                    "correctAnswer": "Adenosine triphosphate (ATP)",
                    "keywords": ["atp", "adenosine"],
                    "explanation": "ATP powers most cellular work.",
                },
            ]
        })
    if '"tasks"' in user_prompt:
        return json.dumps({
            "strategySummary": "Focused on weak topics first while respecting daily time limits.",
            "tasks": [
                {
                    "date": "2026-12-16",
                    "subject": "Biology",
                    "topic": "Glycolysis",
                    "taskType": "study",
                    "title": "Review Glycolysis pathway steps",
                    "durationMinutes": 60,
                    "priority": "high",
                    "breakRecommendation": "Take a 10-minute walk",
                },
                {
                    "date": "2026-12-16",
                    "subject": "Biology",
                    "topic": "Krebs Cycle",
                    "taskType": "revision",
                    "title": "Practice Krebs Cycle flashcards",
                    "durationMinutes": 90,
                    "priority": "medium",
                    "breakRecommendation": "5-minute stretch",
                },
            ],
        })
    return json.dumps({
        "answer": "Based on your uploaded document, glycolysis happens in the cytoplasm and produces pyruvate and ATP.",
        "sourceBasis": "document",
        "documentEvidence": "Glycolysis occurs in the cytoplasm.",
        "followUpSuggestions": ["How much ATP does glycolysis yield?"],
    })


def build_sample_docx_bytes(text: str) -> bytes:
    doc = Document()
    doc.add_paragraph(text)
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


def build_sample_pdf_bytes(text: str) -> bytes:
    doc = fitz.open()
    page = doc.new_page()
    page.insert_text((72, 72), text)
    pdf_bytes = doc.tobytes()
    doc.close()
    return pdf_bytes


@pytest.fixture
def app_client():
    fake_db = FakeFirestore()
    fake_auth = FakeAuth()
    firebase_service.set_test_backends(fake_db, fake_auth)
    ai_service.set_test_handler(fake_groq_handler)

    app = create_app({"TESTING": True})
    with app.test_client() as client:
        yield client, fake_db, fake_auth

    firebase_service.clear_test_backends()
    ai_service.clear_test_handler()
