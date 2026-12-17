# StudyAI Deployment Guide (Step-by-Step)

This guide walks you through deploying **StudyAI** online using free-tier services on **Firebase**, **Groq**, **Render**, and **Vercel**.

---

## Step 1: Set Up Firebase (Database & Authentication)

1. Go to [Firebase Console](https://console.firebase.google.com) and click **Add project**.
2. Enable **Authentication**:
   - Open **Build → Authentication → Get started**.
   - Under **Sign-in method**, enable **Email/Password** and save.
3. Enable **Cloud Firestore**:
   - Open **Build → Firestore Database → Create database**.
   - Choose **Start in production mode** and pick your nearest region.
4. Apply Firestore Rules & Indexes:
   - Copy the contents of `firebase/firestore.rules` into the **Firestore → Rules** tab and publish.
   - Or deploy with Firebase CLI: `firebase deploy --only firestore` from the `firebase/` folder.
5. Get **Frontend Web Config**:
   - Go to **Project Settings → General → Your apps → Web (`</>`)**.
   - Register an app and copy `apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, and `appId`.
6. Get **Backend Service Account Credentials**:
   - Go to **Project Settings → Service accounts → Generate new private key**.
   - Open the downloaded JSON file and save `project_id`, `client_email`, and `private_key`.

---

## Step 2: Get a Groq API Key

1. Sign in at [console.groq.com](https://console.groq.com).
2. Open **API Keys → Create API Key** and copy the key (`gsk_...`).
3. Confirm the active model ID (default: `llama-3.3-70b-versatile`).

---

## Step 3: Push Code to GitHub

1. Create a new repository on GitHub (e.g., `studyai`).
2. Ensure `.env` files are **not** committed (already ignored in `.gitignore`).
3. Push the repository (`frontend/`, `backend/`, `firebase/`, `docs/`, `README.md`).

---

## Step 4: Deploy Backend on Render

1. Sign in at [render.com](https://render.com) → **New + → Web Service**.
2. Connect your GitHub repository.
3. Configure:
   - **Root Directory**: `backend`
   - **Runtime**: `Python 3`
   - **Build Command**: `pip install -r requirements.txt`
   - **Start Command**: `gunicorn run:app --bind 0.0.0.0:$PORT --workers 2 --threads 4 --timeout 120`
   - **Health Check Path**: `/api/health`
4. Add **Environment Variables**:
   - `FLASK_ENV` = `production`
   - `SECRET_KEY` = (generate a strong random value)
   - `GROQ_API_KEY` = your Groq key
   - `GROQ_MODEL` = `llama-3.3-70b-versatile`
   - `FIREBASE_PROJECT_ID` = from service account JSON
   - `FIREBASE_CLIENT_EMAIL` = from service account JSON
   - `FIREBASE_PRIVATE_KEY` = full private key from JSON (keep `\n` or paste multiline)
   - `FRONTEND_URL` = your Vercel URL (update right after Step 5)
   - `MAX_CONTENT_LENGTH` = `10485760`
5. Deploy and verify `https://<your-render-service>.onrender.com/api/health` returns `{"status": "ok"}`.

> Note on Render Free Tier: Free web services spin down after 15 minutes of inactivity, so the first request after idle may take ~30–50 seconds to wake up.

---

## Step 5: Deploy Frontend on Vercel

1. Sign in at [vercel.com](https://vercel.com) → **Add New → Project**.
2. Import your GitHub repository.
3. Configure:
   - **Root Directory**: `frontend`
   - **Framework Preset**: `Vite`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
4. Add **Environment Variables**:
   - `VITE_API_BASE_URL` = `https://<your-render-service>.onrender.com/api`
   - `VITE_FIREBASE_API_KEY`
   - `VITE_FIREBASE_AUTH_DOMAIN`
   - `VITE_FIREBASE_PROJECT_ID`
   - `VITE_FIREBASE_STORAGE_BUCKET`
   - `VITE_FIREBASE_MESSAGING_SENDER_ID`
   - `VITE_FIREBASE_APP_ID`
5. Click **Deploy**.
6. Copy your live Vercel URL (e.g., `https://studyai.vercel.app`) and:
   - Paste it into Render's `FRONTEND_URL` environment variable and redeploy Render.
   - Add the Vercel domain to **Firebase Console → Authentication → Settings → Authorized domains**.
