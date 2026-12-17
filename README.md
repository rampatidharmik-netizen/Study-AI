# StudyAI — AI-Powered Smart Study Companion

StudyAI is a full-stack educational SaaS web application that transforms student lecture notes, PDFs, Word documents, and text files into structured summaries, interactive flashcards, timed AI quizzes, adaptive study schedules, performance analytics, and a document-grounded AI tutor.

## Problem Statement

Students spend hours reading dense textbooks and manually preparing summaries, flashcards, practice tests, and revision plans. StudyAI centralizes these workflows into one private, AI-assisted workspace backed by real progress analytics.

## Key Features

1. **Authentication & Security** — Firebase Authentication (register, login, logout, persistent sessions, password reset, password update, account deletion) and per-user data isolation.
2. **Study Material Upload & Paste** — Drag-and-drop PDF, DOCX, and TXT uploads or paste study notes manually with validation, server-side text extraction (`PyMuPDF`, `python-docx`), search, subject filtering, and full-text preview.
3. **AI Summaries & Important Q&A** — Generate short, detailed, exam-prep, bullet-point, or chapter-wise summaries (with chunked processing for long documents), extracted concepts, definitions, formulas, important exam questions & answers, inline editing, and Markdown export.
4. **AI Flashcards** — Generate decks, flip cards, shuffle, edit cards, filter by "Needs Revision", and track mastery.
5. **AI Quizzes & Assessment** — Generate Easy/Medium/Hard quizzes (MCQ, True/False, Short Answer) displayed one question at a time with a timer, duplicate-submission protection, automatic grading, explanations, weak-topic detection, and a dedicated Quiz Assessment dashboard.
6. **Adaptive Study Planner** — Build realistic daily schedules respecting available study hours, prioritizing weak topics and upcoming exams, with completion logging and task rescheduling.
7. **Performance Analytics** — Recharts visualizations driven strictly by real Firestore data (score trends, subject averages, flashcard progress, study time, weak topics).
8. **AI Study Assistant** — Context-aware tutor distinguishing document-grounded evidence from general academic knowledge.

## Technology Stack

- **Frontend**: React, Vite, Tailwind CSS, React Router, Axios, Lucide React, Recharts, Firebase JS SDK
- **Backend**: Python, Flask, Flask-CORS, Gunicorn, PyMuPDF, python-docx, Groq SDK
- **Database & Auth**: Firebase Cloud Firestore, Firebase Authentication, Firebase Admin SDK
- **AI**: Groq API (`GROQ_MODEL` configurable, default `llama-3.3-70b-versatile`)

## Project Structure

```
study ai/
  frontend/       # React + Vite + Tailwind SPA + Vitest tests + vercel.json
  backend/        # Flask REST API + services + Pytest suite + render.yaml
  firebase/       # firestore.rules + firestore.indexes.json + firebase.json
  docs/           # architecture.md, installation.md, deployment.md, api-documentation.md
  README.md
  .gitignore
```

## Quick Start

See [docs/installation.md](docs/installation.md) for local setup, [docs/api-documentation.md](docs/api-documentation.md) for API endpoints, and [docs/deployment.md](docs/deployment.md) for step-by-step cloud deployment on Firebase, Render, and Vercel.

## Running Automated Tests

**Backend (Pytest):**
```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -v
```

**Frontend (Vitest & Production Build):**
```powershell
cd frontend
npm test
npm run build
```

## Live Application URLs

- **Frontend (Vercel)**: *Pending external deployment authorization*
- **Backend API (Render)**: *Pending external deployment authorization*
- **Health Endpoint**: `<backend-url>/api/health`
