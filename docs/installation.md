# StudyAI Installation Guide

## Prerequisites

- **Python 3.12+**
- **Node.js 20+ (LTS)** and **npm**
- A **Firebase** project (with Email/Password Authentication and Cloud Firestore enabled)
- A **Groq** API key ([console.groq.com](https://console.groq.com))

## 1. Backend Setup

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
```

Edit `backend/.env`:
- `SECRET_KEY`: Random secure string
- `GROQ_API_KEY`: Your Groq API key
- `GROQ_MODEL`: `llama-3.3-70b-versatile` (or another supported Groq model)
- `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`: From Firebase Console → Project Settings → Service Accounts → Generate new private key
- `FRONTEND_URL`: `http://localhost:5173`

Run backend locally:
```powershell
python run.py
```

## 2. Frontend Setup

```powershell
cd frontend
npm install
copy .env.example .env
```

Edit `frontend/.env` with your public Firebase Web App config (`VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`) and `VITE_API_BASE_URL=http://localhost:5000/api`.

Run frontend locally:
```powershell
npm run dev
```

Visit `http://localhost:5173`.
