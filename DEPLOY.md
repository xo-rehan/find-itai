# Google Cloud Run Deployment Guide — FINDIT AI

## 1. Prerequisites

1. Install [Google Cloud CLI (`gcloud`)](https://cloud.google.com/sdk/docs/install) and authenticate:
   ```bash
   gcloud auth login
   gcloud config set project YOUR_PROJECT_ID
   ```
2. Ensure billing is enabled on your Google Cloud project.
3. Enable required Google Cloud services:
   ```bash
   gcloud services enable \
     run.googleapis.com \
     cloudbuild.googleapis.com \
     artifactregistry.googleapis.com \
     secretmanager.googleapis.com \
     firestore.googleapis.com
   ```

## 2. Configure Secrets in Secret Manager

Never bake `GEMINI_API_KEY` or Firebase Admin private keys into your Docker image.

```bash
printf "%s" "YOUR_GEMINI_API_KEY" | gcloud secrets create GEMINI_API_KEY --data-file=-
```

(If using a Firebase project in another GCP project, also store `FIREBASE_PRIVATE_KEY` in Secret Manager or attach a service account with Firestore & Storage permissions.)

## 3. Build & Deploy to Cloud Run

Because Vite embeds public `VITE_FIREBASE_*` web config at build time, pass them via Cloud Build `--build-arg` (or a `cloudbuild.yaml`), then deploy the container:

```bash
gcloud builds submit --tag gcr.io/YOUR_PROJECT_ID/findit-ai .

gcloud run deploy findit-ai \
  --image gcr.io/YOUR_PROJECT_ID/findit-ai \
  --platform managed \
  --region us-central1 \
  --allow-unauthenticated \
  --port 8080 \
  --set-env-vars "NODE_ENV=production,GEMINI_MODEL=gemini-3.5-flash-lite,FIREBASE_PROJECT_ID=YOUR_FIREBASE_PROJECT_ID,FIREBASE_STORAGE_BUCKET=YOUR_FIREBASE_BUCKET,CLIENT_ORIGIN=*" \
  --set-secrets "GEMINI_API_KEY=GEMINI_API_KEY:latest"
```

## 4. Post-Deployment Verification

1. Visit `https://YOUR_CLOUD_RUN_URL/api/health` and confirm `"status": "ok"` and Firebase/Gemini readiness.
2. Add your Cloud Run domain to **Firebase Console → Authentication → Settings → Authorized domains**.
3. Test Registration, Login, Lost/Found Report submission, Photo Upload, AI Match generation, and Ownership Verification on the live URL.
