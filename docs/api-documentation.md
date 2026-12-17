# StudyAI REST API Documentation

Base URL: `/api`

All protected endpoints require `Authorization: Bearer <Firebase_ID_Token>`.

## System

- `GET /api/health` — Returns backend status, environment, and Firebase/Groq configuration status.

## Authentication (`/api/auth`)

- `POST /api/auth/register` — Initialize Firestore profile using Bearer token or create user with `{ name, email, password }`.
- `POST /api/auth/login` — Verify Firebase Bearer token and load user profile.
- `POST /api/auth/logout` — Revoke refresh tokens for the authenticated user.
- `GET /api/auth/me` (alias: `GET /api/auth/profile`) — Fetch current user profile and preferences.
- `PUT /api/auth/me` (alias: `PUT /api/auth/profile`) — Update `name` and `preferences` (`emailNotifications`, `studyReminders`, `dailyStudyGoalMinutes`, `targetExam`).
- `DELETE /api/auth/me` — Permanently delete all user Firestore records and Auth user.

## Materials (`/api/materials`)

- `POST /api/materials/upload` (`multipart/form-data`: `file`, `subject`) — Validates PDF/DOCX/TXT (<= 10 MB), extracts text via PyMuPDF/`python-docx`, stores metadata in Firestore.
- `POST /api/materials/paste` (`{ title, subject, content }`) — Validates and stores manually pasted study notes.
- `GET /api/materials?subject=&search=` — List user's uploaded materials.
- `GET /api/materials/:id` — Retrieve material metadata and full `extractedText`.
- `DELETE /api/materials/:id` — Delete a material owned by the current user.

## Summaries (`/api/summaries`)

- `POST /api/summaries/generate` (`{ materialId, summaryType }`) — Styles: `short`, `detailed`, `exam_notes`, `bullet_points`, `chapter_wise`.
- `POST /api/summaries/important-questions` (`{ materialId, summaryId, count }`) — Generates important exam Q&A from material and optionally attaches to a summary.
- `GET /api/summaries?materialId=` — List saved summaries.
- `GET /api/summaries/:id` — Get single summary.
- `PUT /api/summaries/:id` (`{ title, content }`) — Edit summary.
- `DELETE /api/summaries/:id` — Delete summary.

## Flashcards (`/api/flashcards`)

- `POST /api/flashcards/generate` (`{ materialId, count, subject, title }`) — Generate and save flashcard collection.
- `GET /api/flashcards?subject=` — List flashcard collections.
- `PUT /api/flashcards/:id` (`{ title, subject, cards }`) — Update card contents or statuses (`new`, `known`, `needs_revision`).
- `DELETE /api/flashcards/:id` — Delete flashcard collection.

## Quizzes (`/api/quizzes`)

- `POST /api/quizzes/generate` (`{ materialId, topic, difficulty, numQuestions, questionTypes }`) — Generate quiz without leaking answers.
- `GET /api/quizzes` — List quizzes.
- `GET /api/quizzes/:id` — Get quiz questions for taking.
- `POST /api/quizzes/:id/submit` (`{ answers, timeTakenSeconds, clientAttemptId }`) — Deterministic grading with duplicate-submission protection.
- `GET /api/quizzes/history` — List past quiz attempts.

## Study Planner (`/api/planner` & `/api/schedules`)

- `POST /api/planner/generate` (alias: `POST /api/schedules/generate`) (`{ subjects, examDate, dailyAvailableHours }`) — Generates adaptive schedule respecting daily study budget.
- `GET /api/planner` (alias: `GET /api/schedules`) — Get latest active study schedule.
- `PUT /api/planner/tasks/:id` (alias: `PUT /api/tasks/:id`) — Update task fields or toggle `completed` (logs `studySessions`).
- `DELETE /api/planner/tasks/:id` (alias: `DELETE /api/tasks/:id`) — Delete task from schedule.
- `POST /api/planner/reschedule-incomplete` — Shift overdue incomplete tasks forward.

## Analytics (`/api/analytics`)

- `GET /api/analytics/overview` (alias: `GET /api/analytics/dashboard`) — Real summary counters, upcoming tasks, recent activities.
- `GET /api/analytics/performance` — Quiz score trend, subject averages, flashcard mastery, study minutes by day.
- `GET /api/analytics/weak-topics` — Topics under 70% accuracy and revision-flagged flashcard topics.
- `POST /api/analytics/insights` — Personalized performance assessment and recommendations derived from quiz records.

## AI Study Assistant (`/api/assistant`)

- `POST /api/assistant/chat` (`{ message, materialId, conversationId }`) — Document-grounded or general AI tutoring with source attribution.
- `GET /api/assistant/history` — List saved chat conversations.
- `DELETE /api/assistant/history/:conversationId` — Delete a conversation.
