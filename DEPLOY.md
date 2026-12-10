# Google Cloud Run Deployment Guide — FINDIT AI

- **Firebase / GCP Project ID:** `find-it-ai-8d510`
- **Firestore Enterprise Database ID:** `find-itai`
- **Cloud Run & Firestore Region:** `asia-south2`

---

## 1. Prerequisites

1. Install [Google Cloud CLI (`gcloud`)](https://cloud.google.com/sdk/docs/install) and authenticate:
   ```bash
   gcloud auth login
   gcloud config set project find-it-ai-8d510
   ```
2. Ensure billing is enabled on project `find-it-ai-8d510`.
3. Enable required Google Cloud APIs:
   ```bash
   gcloud services enable \
     run.googleapis.com \
     cloudbuild.googleapis.com \
     artifactregistry.googleapis.com \
     secretmanager.googleapis.com \
     firestore.googleapis.com \
     iam.googleapis.com
   ```

---

## 2. Dedicated Least-Privilege Cloud Run Service Account (No Private Key Files)

Avoid running Cloud Run with the broad Compute Engine default service account (`80255991638-compute@developer.gserviceaccount.com`) and never bake service-account JSON keys into Docker images. Create a dedicated runtime service account and rely on **Application Default Credentials (ADC)**:

```bash
gcloud iam service-accounts create findit-ai-runner \
  --project=find-it-ai-8d510 \
  --display-name="FINDIT AI Cloud Run Runtime"
```

Grant minimum required IAM roles on `find-it-ai-8d510`:

| Capability | IAM Role | Notes |
|---|---|---|
| Cloud Firestore (`find-itai`) read/write | `roles/datastore.user` | Grants Admin SDK read/write access to Enterprise DB `find-itai` |
| Firebase Auth token verification | `roles/firebaseauth.viewer` | Optional for user lookups; `verifyIdToken()` uses Google JWKS |
| Firebase Storage (once provisioned) | `roles/storage.objectAdmin` | Required for uploading/deleting item photos in `find-it-ai-8d510.firebasestorage.app` |
| Secret Manager (`GEMINI_API_KEY`) | `roles/secretmanager.secretAccessor` | Allows Cloud Run to inject `GEMINI_API_KEY` at runtime |

```bash
SA="serviceAccount:findit-ai-runner@find-it-ai-8d510.iam.gserviceaccount.com"

gcloud projects add-iam-policy-binding find-it-ai-8d510 --member="$SA" --role="roles/datastore.user"
gcloud projects add-iam-policy-binding find-it-ai-8d510 --member="$SA" --role="roles/firebaseauth.viewer"
gcloud projects add-iam-policy-binding find-it-ai-8d510 --member="$SA" --role="roles/storage.objectAdmin"
```

---

## 3. Store Gemini API Key in Secret Manager

```bash
printf "%s" "YOUR_GEMINI_API_KEY" | gcloud secrets create GEMINI_API_KEY --project=find-it-ai-8d510 --data-file=-

gcloud secrets add-iam-policy-binding GEMINI_API_KEY \
  --project=find-it-ai-8d510 \
  --member="serviceAccount:findit-ai-runner@find-it-ai-8d510.iam.gserviceaccount.com" \
  --role="roles/secretmanager.secretAccessor"
```

---

## 4. Build & Deploy to Cloud Run (`asia-south2`)

Public `VITE_FIREBASE_*` web config values are injected at container build time (never `GEMINI_API_KEY` or private keys):

```bash
gcloud builds submit \
  --project=find-it-ai-8d510 \
  --tag asia-south2-docker.pkg.dev/find-it-ai-8d510/cloud-run-source-deploy/findit-ai:latest \
  .

gcloud run deploy findit-ai \
  --project=find-it-ai-8d510 \
  --image asia-south2-docker.pkg.dev/find-it-ai-8d510/cloud-run-source-deploy/findit-ai:latest \
  --platform managed \
  --region asia-south2 \
  --service-account="findit-ai-runner@find-it-ai-8d510.iam.gserviceaccount.com" \
  --allow-unauthenticated \
  --port 8080 \
  --set-env-vars "NODE_ENV=production,GEMINI_MODEL=gemini-3.5-flash-lite,FIREBASE_PROJECT_ID=find-it-ai-8d510,FIREBASE_DATABASE_ID=find-itai,FIREBASE_STORAGE_BUCKET=find-it-ai-8d510.firebasestorage.app,CLIENT_ORIGIN=*" \
  --set-secrets "GEMINI_API_KEY=GEMINI_API_KEY:latest"
```

*(Or use a Cloud Build YAML passing `--build-arg VITE_FIREBASE_*` values from your Firebase Web App config so the built SPA initializes Firebase Auth in production.)*

---

## 5. Post-Deployment Verification

1. Visit `https://YOUR_CLOUD_RUN_URL/api/health` and confirm:
   - `"status": "ok"`
   - `"firebase": { "ready": true, "authMode": "cloud_run_adc", "projectId": "find-it-ai-8d510", "databaseId": "find-itai" }`
2. Add your Cloud Run domain to **Firebase Console → Authentication → Settings → Authorized domains**.
3. Test Registration, Login, Lost/Found Report submission, Photo Upload (after enabling Storage), AI Match generation, and Ownership Verification on the live URL.
