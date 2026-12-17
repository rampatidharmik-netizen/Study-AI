import json
import logging
import re
from typing import Any
from groq import APIConnectionError, APIStatusError, APITimeoutError, Groq, RateLimitError
from app.config import Config
from app.middleware.error_handler import ServiceUnavailableError

logger = logging.getLogger("studyai.ai")

MAX_PROMPT_CONTEXT_CHARS = 24_000


class AIService:
    """Reusable Groq AI service with structured JSON parsing and resilient error handling."""

    def __init__(self):
        self._client: Groq | None = None
        self._test_handler = None

    def set_test_handler(self, handler):
        self._test_handler = handler

    def clear_test_handler(self):
        self._test_handler = None

    def is_configured(self) -> bool:
        return bool(Config.GROQ_API_KEY) or self._test_handler is not None

    def _get_client(self) -> Groq:
        if not Config.GROQ_API_KEY:
            raise ServiceUnavailableError(
                "AI service is not configured. Missing GROQ_API_KEY on the server.", 503
            )
        if self._client is None:
            self._client = Groq(
                api_key=Config.GROQ_API_KEY,
                timeout=float(Config.GROQ_TIMEOUT_SECONDS),
                max_retries=1,
            )
        return self._client

    @staticmethod
    def _chunk_text(text: str, chunk_size: int = 12_000, overlap: int = 400, max_chunks: int = 5) -> list[str]:
        if len(text) <= chunk_size:
            return [text]
        chunks = []
        start = 0
        while start < len(text) and len(chunks) < max_chunks:
            end = min(len(text), start + chunk_size)
            chunks.append(text[start:end])
            if end >= len(text):
                break
            start = max(0, end - overlap)
        return chunks

    @staticmethod
    def _prepare_source_text(text: str, max_chars: int = MAX_PROMPT_CONTEXT_CHARS) -> str:
        if len(text) <= max_chars:
            return text
        half = max_chars // 2
        return (
            text[:half]
            + "\n\n[... middle section truncated for context window ...]\n\n"
            + text[-half:]
        )

    @staticmethod
    def _parse_json_response(raw_text: str) -> dict:
        cleaned = raw_text.strip()
        fence_match = re.search(r"```(?:json)?\s*([\s\S]*?)```", cleaned)
        if fence_match:
            cleaned = fence_match.group(1).strip()
        try:
            parsed = json.loads(cleaned)
            if isinstance(parsed, dict):
                return parsed
            raise ValueError("Expected JSON object from AI.")
        except json.JSONDecodeError as exc:
            start = cleaned.find("{")
            end = cleaned.rfind("}")
            if start != -1 and end > start:
                return json.loads(cleaned[start : end + 1])
            raise ValueError("AI returned malformed JSON output.") from exc

    def _chat_completion(
        self,
        system_prompt: str,
        user_prompt: str,
        json_mode: bool = True,
        temperature: float = 0.25,
        max_tokens: int = 2600,
    ) -> str:
        if self._test_handler is not None:
            return self._test_handler(system_prompt, user_prompt, json_mode)

        if not Config.GROQ_API_KEY and Config.FLASK_ENV != "production":
            return self._local_fallback_completion(user_prompt)

        client = self._get_client()
        kwargs: dict[str, Any] = {
            "model": Config.GROQ_MODEL,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            "temperature": temperature,
            "max_tokens": max_tokens,
        }
        if json_mode:
            kwargs["response_format"] = {"type": "json_object"}

        try:
            response = client.chat.completions.create(**kwargs)
            content = response.choices[0].message.content or ""
            if not content.strip():
                raise ServiceUnavailableError("AI returned an empty response. Please try again.", 502)
            return content
        except RateLimitError:
            logger.warning("Groq rate limit encountered.")
            raise ServiceUnavailableError(
                "AI service rate limit reached. Please wait a few seconds and try again.", 429
            )
        except APITimeoutError:
            logger.warning("Groq request timed out.")
            raise ServiceUnavailableError(
                "AI processing timed out. Try a shorter section or retry in a moment.", 504
            )
        except APIConnectionError:
            logger.error("Failed to connect to Groq API.")
            raise ServiceUnavailableError("Unable to reach the AI service right now.", 503)
        except APIStatusError as exc:
            status = getattr(exc, "status_code", 502)
            logger.error("Groq API status error %s", status)
            if status in (401, 403):
                raise ServiceUnavailableError("AI service authentication failed on server.", 503)
            if status == 404 or "model" in str(exc).lower():
                raise ServiceUnavailableError(
                    f"Configured AI model '{Config.GROQ_MODEL}' is currently unavailable.", 503
                )
            raise ServiceUnavailableError("AI service returned an error. Please try again.", 502)

    @staticmethod
    def _local_fallback_completion(user_prompt: str) -> str:
        """Deterministic offline fallback when GROQ_API_KEY is not set in local dev."""
        if '"importantQuestions"' in user_prompt:
            return json.dumps({
                "importantQuestions": [
                    {
                        "question": "What are the core concepts covered in this study material?",
                        "answer": "Review the main definitions, key mechanisms, and examples highlighted in your uploaded notes.",
                        "topic": "Core Concepts",
                        "importance": "high",
                    },
                    {
                        "question": "How do the key terms in this document relate to each other?",
                        "answer": "Each concept builds on the foundational definitions introduced at the start of the material.",
                        "topic": "Key Relationships",
                        "importance": "medium",
                    },
                ]
            })
        if '"priorityFocus"' in user_prompt:
            return json.dumps({
                "summary": "You are making steady progress. Keep practicing quizzes and reviewing your flashcards.",
                "strengths": ["Consistent Study"],
                "recommendations": [
                    "Review your uploaded summaries before taking your next quiz.",
                    "Focus on topics where your quiz accuracy is below 70%.",
                ],
                "priorityFocus": "Core Concepts",
            })
        if "keyConcepts" in user_prompt:
            return json.dumps({
                "title": "Study Material Summary",
                "content": (
                    "## Overview\n"
                    "This summary was generated in local development mode.\n\n"
                    "### Key Takeaways\n"
                    "- Review the main definitions and principles in your uploaded material.\n"
                    "- Practice active recall using flashcards and quizzes.\n"
                    "- Add a `GROQ_API_KEY` in `backend/.env` anytime for full LLM-powered summaries."
                ),
                "keyConcepts": ["Core Principles", "Key Definitions", "Active Recall"],
                "definitions": [
                    {"term": "Active Recall", "definition": "Testing yourself on material to strengthen memory retention."}
                ],
                "formulas": [],
                "uncertainties": [],
            })
        if '"cards"' in user_prompt:
            return json.dumps({
                "cards": [
                    {
                        "question": "What is the main topic of this study material?",
                        "answer": "Review the title and opening section of your uploaded notes.",
                        "topic": "Overview",
                    },
                    {
                        "question": "What is the most effective way to retain these concepts?",
                        "answer": "Use spaced repetition and test yourself with practice quizzes.",
                        "topic": "Study Strategy",
                    },
                    {
                        "question": "How can you identify weak areas in this subject?",
                        "answer": "Complete a timed quiz and review the missed-topic breakdown.",
                        "topic": "Assessment",
                    },
                ]
            })
        if '"questions"' in user_prompt:
            return json.dumps({
                "questions": [
                    {
                        "type": "mcq",
                        "topic": "Core Concepts",
                        "question": "Which study technique is most effective for long-term retention?",
                        "options": ["Active recall", "Passive re-reading", "Skipping breaks", "Cramming"],
                        "correctAnswer": "Active recall",
                        "explanation": "Active recall forces your brain to retrieve information, strengthening memory.",
                    },
                    {
                        "type": "true_false",
                        "topic": "Study Habits",
                        "question": "Spaced repetition helps improve long-term memory.",
                        "options": ["True", "False"],
                        "correctAnswer": "True",
                        "explanation": "Reviewing material over spaced intervals reinforces neural pathways.",
                    },
                    {
                        "type": "short_answer",
                        "topic": "Review",
                        "question": "Name one way to check your understanding of a topic.",
                        "options": [],
                        "correctAnswer": "Taking a practice quiz or teaching the concept in your own words.",
                        "keywords": ["quiz", "practice", "teach", "recall"],
                        "explanation": "Self-testing reveals gaps in understanding.",
                    },
                ]
            })
        if '"tasks"' in user_prompt:
            return json.dumps({
                "strategySummary": "Balanced daily study sessions with built-in breaks and active revision.",
                "tasks": [
                    {
                        "date": "2026-12-16",
                        "subject": "General",
                        "topic": "Core Concepts",
                        "taskType": "study",
                        "title": "Review uploaded study notes and key definitions",
                        "durationMinutes": 45,
                        "priority": "high",
                        "breakRecommendation": "Take a 10-minute break after this session",
                    },
                    {
                        "date": "2026-12-16",
                        "subject": "General",
                        "topic": "Practice",
                        "taskType": "practice_quiz",
                        "title": "Complete a practice quiz and review explanations",
                        "durationMinutes": 30,
                        "priority": "medium",
                        "breakRecommendation": "5-minute stretch",
                    },
                ],
            })
        return json.dumps({
            "answer": (
                "I'm running in local development mode (without a `GROQ_API_KEY`). "
                "Your uploaded materials, summaries, flashcards, quizzes, and study planner are all working locally. "
                "Add a `GROQ_API_KEY` to `backend/.env` whenever you want full AI-generated tutor responses."
            ),
            "sourceBasis": "general_knowledge",
            "documentEvidence": "",
            "followUpSuggestions": [
                "How do I generate flashcards from my notes?",
                "How do I create a study schedule?",
            ],
        })

    def generate_summary(self, source_text: str, title: str, summary_type: str) -> dict:
        style_instructions = {
            "short": "Produce a concise 2-3 paragraph executive summary focusing on the core thesis and main takeaways.",
            "detailed": "Produce a comprehensive, well-structured study summary covering all major ideas thoroughly.",
            "exam_notes": "Produce high-yield exam preparation notes with clear headings, must-know facts, and potential exam pitfalls.",
            "bullet_points": "Produce a clean, hierarchical bullet-point summary organized by topic.",
            "chapter_wise": "Organize the summary into logical sections/chapters corresponding to the structure of the material.",
        }
        style_guide = style_instructions.get(summary_type, style_instructions["detailed"])
        if len(source_text) > MAX_PROMPT_CONTEXT_CHARS:
            chunks = self._chunk_text(source_text)
            chunk_digests = []
            for idx, chunk in enumerate(chunks, start=1):
                digest_prompt = (
                    f'Extract the key facts, concepts, definitions, and formulas from section {idx}/{len(chunks)} '
                    f'of "{title}". Return JSON: {{"digest": "concise factual notes"}}\n\n"""{chunk}"""'
                )
                digest_raw = self._chat_completion(
                    "Extract accurate factual study notes from this document chunk. Respond strictly in JSON.",
                    digest_prompt,
                    json_mode=True,
                    max_tokens=900,
                )
                digest_data = self._parse_json_response(digest_raw)
                if digest_data.get("digest"):
                    chunk_digests.append(f"[Section {idx}]\n{digest_data['digest']}")
            prepared = "\n\n".join(chunk_digests) if chunk_digests else self._prepare_source_text(source_text)
        else:
            prepared = self._prepare_source_text(source_text)

        system_prompt = (
            "You are an expert academic study assistant. Base your output strictly on the provided source material. "
            "Preserve technical terms accurately, avoid inventing facts, and explicitly note if a section of the source is unclear or incomplete. "
            "Always respond with valid JSON matching the requested schema."
        )
        user_prompt = f"""
Analyze the study material titled "{title}" and generate a structured summary.
Summary style: {summary_type} ({style_guide})

Return a JSON object with this exact structure:
{{
  "title": "Concise descriptive title",
  "content": "Full formatted markdown summary content matching the requested style",
  "keyConcepts": ["Concept 1", "Concept 2"],
  "definitions": [{{"term": "Term", "definition": "Accurate definition from source"}}],
  "formulas": [{{"name": "Formula or Rule Name", "expression": "Formula expression", "explanation": "Brief meaning"}}],
  "uncertainties": ["Any unclear or missing areas noted in the source, empty array if none"]
}}

Source material:
\"\"\"{prepared}\"\"\"
"""
        raw = self._chat_completion(system_prompt, user_prompt, json_mode=True, max_tokens=2800)
        data = self._parse_json_response(raw)

        content = str(data.get("content", "")).strip()
        if not content:
            raise ServiceUnavailableError("AI generated an empty summary. Please retry.", 502)

        return {
            "title": str(data.get("title") or title).strip()[:180],
            "content": content,
            "keyConcepts": [str(c).strip() for c in data.get("keyConcepts", []) if str(c).strip()][:20],
            "definitions": [
                {"term": str(d.get("term", "")).strip(), "definition": str(d.get("definition", "")).strip()}
                for d in data.get("definitions", [])
                if isinstance(d, dict) and d.get("term") and d.get("definition")
            ][:20],
            "formulas": [
                {
                    "name": str(f.get("name", "")).strip(),
                    "expression": str(f.get("expression", "")).strip(),
                    "explanation": str(f.get("explanation", "")).strip(),
                }
                for f in data.get("formulas", [])
                if isinstance(f, dict) and f.get("name") and f.get("expression")
            ][:15],
            "uncertainties": [str(u).strip() for u in data.get("uncertainties", []) if str(u).strip()][:10],
        }

    def generate_flashcards(self, source_text: str, subject: str, count: int = 12) -> list[dict]:
        prepared = self._prepare_source_text(source_text)
        system_prompt = (
            "You are an expert educator creating high-retention active recall flashcards strictly from the provided material. "
            "Do not invent facts not grounded in the source. Respond strictly in JSON."
        )
        user_prompt = f"""
Generate {count} flashcards for the subject "{subject}" based on the study material below.

Return a JSON object with this exact schema:
{{
  "cards": [
    {{
      "question": "Clear, specific front-of-card question or prompt",
      "answer": "Concise, accurate back-of-card answer",
      "topic": "Short topic label"
    }}
  ]
}}

Study material:
\"\"\"{prepared}\"\"\"
"""
        raw = self._chat_completion(system_prompt, user_prompt, json_mode=True, max_tokens=2600)
        data = self._parse_json_response(raw)
        raw_cards = data.get("cards", [])
        if not isinstance(raw_cards, list) or not raw_cards:
            raise ServiceUnavailableError("AI could not generate flashcards from this material.", 502)

        cards = []
        for idx, card in enumerate(raw_cards[:count]):
            if not isinstance(card, dict):
                continue
            q = str(card.get("question", "")).strip()
            a = str(card.get("answer", "")).strip()
            if q and a:
                cards.append({
                    "id": f"card_{idx + 1}",
                    "question": q,
                    "answer": a,
                    "topic": str(card.get("topic") or subject).strip()[:80],
                    "status": "new",
                })
        if not cards:
            raise ServiceUnavailableError("AI returned invalid flashcard data. Please try again.", 502)
        return cards

    def generate_quiz(
        self,
        source_text: str,
        subject: str,
        topic: str,
        difficulty: str,
        num_questions: int,
        question_types: list[str],
    ) -> list[dict]:
        prepared = self._prepare_source_text(source_text)
        types_str = ", ".join(question_types)
        system_prompt = (
            "You are a rigorous university exam author. Create accurate, unambiguous quiz questions grounded strictly in the provided text. "
            "Every question must include a clear explanation referencing the concept. Respond strictly in JSON."
        )
        user_prompt = f"""
Create a {difficulty} difficulty quiz for subject "{subject}" (focus topic: "{topic or 'All key topics'}").
Generate exactly {num_questions} questions using these types: {types_str}.

Type rules:
- "mcq": 4 distinct options in "options", "correctAnswer" must exactly match one option string.
- "true_false": "options" must be ["True", "False"], "correctAnswer" must be "True" or "False".
- "short_answer": "options" is [], "correctAnswer" is a concise 1-2 sentence model answer, and include "keywords" (array of 2-5 key terms).

Return JSON:
{{
  "questions": [
    {{
      "type": "mcq" | "true_false" | "short_answer",
      "topic": "Specific topic name",
      "question": "Question text",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctAnswer": "Exact correct answer",
      "keywords": ["optional", "for", "short_answer"],
      "explanation": "Why this answer is correct"
    }}
  ]
}}

Study material:
\"\"\"{prepared}\"\"\"
"""
        raw = self._chat_completion(system_prompt, user_prompt, json_mode=True, max_tokens=3200)
        data = self._parse_json_response(raw)
        raw_questions = data.get("questions", [])
        if not isinstance(raw_questions, list) or not raw_questions:
            raise ServiceUnavailableError("AI failed to generate quiz questions. Please retry.", 502)

        validated = []
        for idx, q in enumerate(raw_questions[:num_questions]):
            if not isinstance(q, dict):
                continue
            q_type = str(q.get("type", "mcq")).strip().lower()
            if q_type not in ("mcq", "true_false", "short_answer"):
                q_type = "mcq"
            prompt = str(q.get("question", "")).strip()
            correct = str(q.get("correctAnswer", "")).strip()
            explanation = str(q.get("explanation", "")).strip() or "Review the corresponding section in your notes."
            topic_label = str(q.get("topic") or topic or subject).strip()[:80]
            options = q.get("options") if isinstance(q.get("options"), list) else []
            options = [str(o).strip() for o in options if str(o).strip()]

            if q_type == "true_false":
                options = ["True", "False"]
                correct = "True" if correct.lower().startswith("t") else "False"
            elif q_type == "mcq":
                if len(options) < 2:
                    continue
                if correct not in options:
                    correct = options[0]
            else:
                options = []

            if prompt and correct:
                validated.append({
                    "id": f"q_{idx + 1}",
                    "type": q_type,
                    "topic": topic_label,
                    "question": prompt,
                    "options": options,
                    "correctAnswer": correct,
                    "keywords": [str(k).strip().lower() for k in q.get("keywords", []) if str(k).strip()][:6],
                    "explanation": explanation,
                })

        if not validated:
            raise ServiceUnavailableError("AI generated malformed quiz items. Please retry.", 502)
        return validated

    def generate_important_questions(
        self, source_text: str, title: str, subject: str, count: int = 8
    ) -> list[dict]:
        prepared = self._prepare_source_text(source_text)
        system_prompt = (
            "You are an expert university examiner. Identify the most important exam questions and clear, accurate "
            "model answers grounded strictly in the provided study material. Respond strictly in JSON."
        )
        user_prompt = f"""
Generate {count} important exam-style questions and model answers from "{title}" (Subject: {subject}).

Return JSON:
{{
  "importantQuestions": [
    {{
      "question": "Clear exam-worthy question",
      "answer": "Complete, accurate model answer",
      "topic": "Short topic name",
      "importance": "high" | "medium"
    }}
  ]
}}

Study material:
\"\"\"{prepared}\"\"\"
"""
        raw = self._chat_completion(system_prompt, user_prompt, json_mode=True, max_tokens=2600)
        data = self._parse_json_response(raw)
        raw_items = data.get("importantQuestions", [])
        if not isinstance(raw_items, list) or not raw_items:
            raise ServiceUnavailableError("AI could not extract important questions from this material.", 502)

        questions = []
        for idx, item in enumerate(raw_items[:count]):
            if not isinstance(item, dict):
                continue
            q = str(item.get("question", "")).strip()
            a = str(item.get("answer", "")).strip()
            if q and a:
                imp = str(item.get("importance", "high")).strip().lower()
                if imp not in ("high", "medium"):
                    imp = "high"
                questions.append({
                    "id": f"iq_{idx + 1}",
                    "question": q,
                    "answer": a,
                    "topic": str(item.get("topic") or subject).strip()[:80],
                    "importance": imp,
                })
        if not questions:
            raise ServiceUnavailableError("AI returned invalid important questions data.", 502)
        return questions

    def generate_study_schedule(self, context_payload: dict) -> dict:
        return self.generate_study_plan(context_payload)

    def analyze_performance(self, performance_payload: dict) -> dict:
        system_prompt = (
            "You are an academic performance coach. Analyze the student's real quiz scores, subject averages, "
            "and weak topics to provide concrete, actionable study recommendations. Respond strictly in JSON."
        )
        user_prompt = f"""
Analyze this student's learning performance data:
{json.dumps(performance_payload, indent=2)}

Return JSON:
{{
  "summary": "2-3 sentence encouraging assessment of overall progress",
  "strengths": ["Strong subject or habit 1"],
  "recommendations": ["Specific actionable step 1", "Specific actionable step 2"],
  "priorityFocus": "Single highest-impact topic or subject to study next"
}}
"""
        raw = self._chat_completion(system_prompt, user_prompt, json_mode=True, max_tokens=1200)
        data = self._parse_json_response(raw)
        return {
            "summary": str(data.get("summary", "Keep practicing consistently across your subjects.")).strip(),
            "strengths": [str(s).strip() for s in data.get("strengths", []) if str(s).strip()][:5],
            "recommendations": [str(r).strip() for r in data.get("recommendations", []) if str(r).strip()][:6],
            "priorityFocus": str(data.get("priorityFocus", "")).strip(),
        }

    def generate_study_plan(self, context_payload: dict) -> dict:
        system_prompt = (
            "You are an adaptive academic study planner. Build realistic, high-impact schedules that strictly respect the student's daily available hours. "
            "Prioritize weak topics, high-difficulty topics, and nearest exam dates, and include short breaks and spaced revision sessions. "
            "Respond strictly in JSON."
        )
        user_prompt = f"""
Create an adaptive study schedule based on the student's input and performance context:
{json.dumps(context_payload, indent=2)}

Constraints:
- Do NOT schedule more minutes on any single day than `dailyAvailableMinutes`.
- Include `breakRecommendation` for longer sessions.
- Assign priority ("high", "medium", "low") based on weak topics, difficulty, and exam proximity.
- Spread tasks across dates starting from `{context_payload.get("startDate")}` up to `{context_payload.get("examDate")}` (or 7 days).

Return JSON:
{{
  "strategySummary": "Short explanation of how priorities were chosen",
  "tasks": [
    {{
      "date": "YYYY-MM-DD",
      "subject": "Subject name",
      "topic": "Topic name",
      "taskType": "study" | "revision" | "practice_quiz",
      "title": "Actionable study task title",
      "durationMinutes": 45,
      "priority": "high" | "medium" | "low",
      "breakRecommendation": "5-10 min stretch/water break after task"
    }}
  ]
}}
"""
        raw = self._chat_completion(system_prompt, user_prompt, json_mode=True, max_tokens=2800)
        data = self._parse_json_response(raw)
        tasks = data.get("tasks", [])
        if not isinstance(tasks, list) or not tasks:
            raise ServiceUnavailableError("AI could not build a study schedule. Please try again.", 502)
        return {
            "strategySummary": str(data.get("strategySummary", "Prioritized weak and upcoming topics.")).strip(),
            "tasks": tasks,
        }

    def answer_study_question(
        self,
        question: str,
        material_context: str | None,
        material_title: str | None,
        history: list[dict],
    ) -> dict:
        system_prompt = (
            "You are StudyAI, an honest, clear, encouraging AI study tutor. "
            "When student study material is provided, prioritize answering from that material first and explicitly distinguish "
            "between facts found in the student's uploaded material and general academic knowledge. "
            "Never fabricate citations or claim something is in the document if it is not. Respond strictly in JSON."
        )

        history_lines = []
        for msg in history[-6:]:
            role = msg.get("role", "user")
            content = str(msg.get("content", ""))[:600]
            history_lines.append(f"{role.upper()}: {content}")
        history_block = "\n".join(history_lines)

        doc_block = ""
        if material_context:
            prepared = self._prepare_source_text(material_context, max_chars=16_000)
            doc_block = f'\nStudent Document ("{material_title or "Selected Material"}"):\n"""{prepared}"""\n'

        user_prompt = f"""
Conversation history:
{history_block or "None"}
{doc_block}
Student question: "{question}"

Return JSON:
{{
  "answer": "Clear, helpful markdown explanation with examples if useful",
  "sourceBasis": "document" | "mixed" | "general_knowledge",
  "documentEvidence": "Brief quote or section note if grounded in the document, else empty string",
  "followUpSuggestions": ["Suggested follow-up question 1", "Suggested follow-up question 2"]
}}
"""
        raw = self._chat_completion(system_prompt, user_prompt, json_mode=True, max_tokens=2000)
        data = self._parse_json_response(raw)
        answer = str(data.get("answer", "")).strip()
        if not answer:
            raise ServiceUnavailableError("AI returned an empty answer. Please try again.", 502)
        basis = str(data.get("sourceBasis", "general_knowledge")).strip()
        if basis not in ("document", "mixed", "general_knowledge"):
            basis = "mixed" if material_context else "general_knowledge"
        return {
            "answer": answer,
            "sourceBasis": basis,
            "documentEvidence": str(data.get("documentEvidence", "")).strip(),
            "followUpSuggestions": [
                str(s).strip() for s in data.get("followUpSuggestions", []) if str(s).strip()
            ][:3],
        }


ai_service = AIService()
