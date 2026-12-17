# StudyAI Architecture

## Overview

StudyAI uses a clean three-tier architecture separating the client SPA, the REST/AI orchestration backend, and cloud persistence/identity services:

```
┌───────────────────────────┐      HTTPS + Bearer ID Token      ┌──────────────────────────────┐
│  React + Vite Frontend    │ ────────────────────────────────▶ │   Flask REST API (Render)    │
│  (Vercel)                 │ ◀──────────────────────────────── │   Gunicorn + Middleware      │
│  • Firebase Auth Web SDK  │                                   │   • Token verification       │
│  • Recharts Analytics     │                                   │   • Document extraction      │
└───────────────────────────┘                                   │   • Rate limiting            │
            │                                                   └──────────────┬───────────────┘
            │ Firebase Auth                                                    │
            ▼                                                    ┌─────────────┴──────────────┐
┌───────────────────────────┐                                    ▼                            ▼
│  Firebase Authentication  │                       ┌──────────────────────┐      ┌──────────────────────┐
└───────────────────────────┘                       │   Cloud Firestore    │      │      Groq API        │
                                                    │  (Firebase Admin)    │      │  (Llama 3.3 70B)     │
                                                    └──────────────────────┘      └──────────────────────┘
```

## Security & Data Isolation

- **Authentication**: Users authenticate directly with Firebase Authentication on the client. Every API request includes `Authorization: Bearer <Firebase_ID_Token>`, verified server-side via `firebase_admin.auth.verify_id_token`.
- **No Trusted Client IDs**: Backend routes always derive `userId` from the verified token (`g.user_id`) and enforce ownership checks (`doc["userId"] == g.user_id`) before reading, updating, or deleting any resource.
- **Secret Isolation**: `GROQ_API_KEY` and Firebase Admin service account credentials exist strictly on the Flask server and never enter Vite bundles.
- **Document Processing**: Uploaded PDF, DOCX, and TXT files (plus manually pasted study notes) are validated (extension, size limit, non-empty, readable text) and parsed in memory (`PyMuPDF` / `python-docx`), avoiding public file exposure. Extracted text (capped safely at 150,000 characters) is stored privately under the user's Firestore documents.
- **Large Document Chunking**: Documents exceeding the single-prompt context window are split into overlapping chunks (`AIService._chunk_text`), digested per section, and synthesized into a unified summary.

## Firestore Collections

- `users/{userId}` — Profile metadata (`name`, `email`, `preferences`, `createdAt`)
- `materials/{materialId}` — Uploaded document metadata & `extractedText`
- `summaries/{summaryId}` — AI-generated and user-edited summaries (`keyConcepts`, `definitions`, `formulas`)
- `flashcards/{flashcardId}` — Flashcard decks with per-card `status` (`new`, `known`, `needs_revision`)
- `quizzes/{quizId}` — Generated quiz questions, options, correct answers, and explanations
- `quizAttempts/{attemptId}` — Graded attempts, `topicPerformance`, `suggestedRevisionTopics`, and `clientAttemptId` deduplication
- `studySchedules/{scheduleId}` — Adaptive study plans with daily time-budget enforcement
- `studySessions/{sessionId}` — Completed study sessions logged when tasks are marked done
- `chatHistory/{conversationId}` — Persistent AI Study Assistant conversations
