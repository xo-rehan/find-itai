# FINDIT AI — The Lost & Found Detective

**Tagline:** *Lost something? Let AI find it.*  
**Event:** PROMPTWARS × NIAT_KKH Hackathon

FINDIT AI is a full-stack, AI-powered Lost & Found platform built for universities, campuses, public venues, and large events. It connects lost-item reports with found-item submissions using **Google Gemini multimodal image understanding**, **explainable weighted similarity matching**, **privacy-preserving ownership verification**, **deduplicated notifications**, and **human-confirmed item handover**.

---

## Problem Statement

Campus and event lost-and-found workflows rely on fragmented spreadsheets, bulletin boards, or manual searches. Vague text descriptions fail keyword matching, while publicly posting sensitive details of found items risks fraudulent claims.

## Project Overview

FINDIT AI introduces a coordinated **4-Agent + Central Orchestrator** pipeline backed by **Firebase** (Authentication, Cloud Firestore, Cloud Storage), **Node.js / Express**, **Google Gemini (`@google/genai`)**, and **React + TypeScript + Tailwind CSS**, packaged for **Google Cloud Run**.

---

## Key Features

- **Landing Page & Real Platform Metrics:** Problem/solution overview, live database counts (`/api/stats`), recovery workflow, clearly labeled illustrative sample scenarios, and FAQ.
- **Firebase Authentication & RBAC:** Email/password registration, login, password reset, persistent sessions, protected routes, and strict role-based admin access.
- **Multimodal Lost & Found Reporting:** Image upload with client & server MIME/size validation (JPEG/PNG/WebP up to 5 MB), preview, Cloud Storage persistence, and instant AI pipeline execution.
- **Explainable AI Matches Dashboard:** Weighted similarity breakdown, location & time compatibility, category/location/status filters, and explicit labels reminding users that AI scores are **estimates, never proof of ownership**.
- **Privacy-Preserving Ownership Verification:** Item-specific questions generated for the claimant; private answers are strictly hidden from the finder in both Firestore rules and API responses, with mandatory human confirmation before handover.
- **Notifications & My Reports:** Deduplicated in-app notifications with read/unread tracking, plus report editing, withdrawal, and permanent deletion (including Cloud Storage cleanup).
- **Admin Console:** Total/pending/suspicious report metrics, report moderation, manual verification review, user suspension controls, and platform activity audit logs.

---

## Architecture & AI-Agent Workflow

```
NEW REPORT (Lost or Found + Optional Photo)
    │
    ▼
[1] DETECTION AGENT (server/src/agents/detectionAgent.ts)
    │  Analyzes photo via Gemini Vision (@google/genai) without fabricating unobservable traits.
    │  Produces structured JSON + improved description (with deterministic fallback).
    ▼
[2] MATCHING AGENT (server/src/agents/matchingAgent.ts)
    │  Pre-filters active candidates by compatible category (avoids O(N*M) brute force).
    │  Weighted score (configurable via env):
    │    - Item characteristics: 30%
    │    - Description similarity: 25%
    │    - Image / visual cues: 20% (explicitly notes Gemini vs attribute fallback)
    │    - Location compatibility: 15%
    │    - Time compatibility: 10%
    ▼
[3] VERIFICATION AGENT (server/src/agents/verificationAgent.ts)
    │  Generates item-specific ownership questions without leaking private finder notes.
    │  Assesses claimant answers, flags inconsistencies, requires human review/confirmation.
    ▼
[4] NOTIFICATION AGENT (server/src/agents/notificationAgent.ts)
    │  Dispatches deduplicated notifications for matches, verification events, and recoveries.
    ▼
HUMAN-CONFIRMED RECOVERY WORKFLOW
```

See [ARCHITECTURE.md](./ARCHITECTURE.md) for detailed Firestore collection schemas and security design.

---

## Technology Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, Lucide Icons, Framer Motion, React Router, Firebase Web SDK
- **Backend:** Node.js 20+, Express, TypeScript, Zod, Helmet, Express Rate Limit, Multer, Firebase Admin SDK
- **AI / ML:** Google Gemini API via official `@google/genai` SDK
- **Database & Storage:** Cloud Firestore (7 collections + composite indexes), Firebase Storage, Firebase Auth
- **Testing:** Vitest, Supertest, React Testing Library, JSDOM
- **Deployment:** Docker (multi-stage build), Google Cloud Run, Secret Manager

---

## Installation & Local Development

### Prerequisites

- Node.js `>= 20.0.0` and `npm`
- A Firebase project (Auth, Firestore, Storage enabled)
- A Google Gemini API key from Google AI Studio

### 1. Clone & Install Dependencies

```bash
git clone <YOUR_REPO_URL>.git
cd findit-ai
npm install
npm run install:all
```

### 2. Firebase Configuration

1. Create or select a Firebase project in the Firebase Console.
2. Enable **Authentication → Email/Password**.
3. Create a **Cloud Firestore** database and deploy rules/indexes:
   ```bash
   npx -y firebase-tools@latest login
   npx -y firebase-tools@latest use <YOUR_PROJECT_ID>
   npx -y firebase-tools@latest deploy --only firestore,storage
   ```
4. Copy `.env.example` to `.env` (for the backend) and configure `client/.env` with your Firebase Web SDK keys (`VITE_FIREBASE_*`).

### 3. Gemini Configuration

Set `GEMINI_API_KEY` and `GEMINI_MODEL` (e.g., `gemini-3.5-flash-lite`) in `.env` on the backend.  
Never expose `GEMINI_API_KEY` in `client/` or commit `.env` files.

### 4. Run Locally

```bash
npm run dev
```

- Frontend Vite dev server: `http://localhost:5173`
- Backend Express API: `http://localhost:8080`
- Health endpoint: `http://localhost:8080/api/health`

---

## Environment Variables

Refer to [.env.example](./.env.example) for the full list of backend and frontend environment variables (`PORT`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, `FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_*`, and configurable `MATCH_WEIGHT_*` parameters).

---

## Testing

```bash
# Run both backend and frontend Vitest suites
npm test

# Run individually
npm run test:server
npm run test:client
```

Tests cover registration & login validation, route/admin authorization, lost/found submissions, image MIME/size validation, weighted matching calculations, verification privacy redaction, notification deduplication, and full API workflow integration.

---

## Google Cloud Run Deployment

See [DEPLOY.md](./DEPLOY.md) for step-by-step instructions covering Cloud Build, Secret Manager, `PORT` binding, Firebase Authorized Domains, and live endpoint verification.

---

## Security Considerations

- **Server-side token verification:** Every protected `/api/*` endpoint verifies Firebase ID tokens via Firebase Admin SDK.
- **No self-escalation:** Profile updates ignore `role` and `isSuspended`; `firestore.rules` blocks users from modifying privileged roles.
- **Private verification isolation:** `privateAnswers` are stripped from finder API responses and restricted in `firestore.rules`.
- **Rate limiting & sanitization:** `express-rate-limit`, `helmet`, `zod` payload validation, and sanitized error responses prevent abuse and stack leaks.
- **Human-in-the-loop safety:** AI estimates never automatically authorize item transfer.

---

## Future Improvements

- Direct multimodal image-to-image embedding similarity in Vector Search alongside Gemini Vision analysis.
- Campus SSO (SAML/OIDC) integration and QR-code drop-off desk check-ins.
- Automated email/SMS dispatch via Cloud Functions triggers on notification creation.
