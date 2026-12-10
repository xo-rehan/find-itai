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

- Node.js `>= 20.0.0` (Node 22 recommended) and `npm`
- A Firebase project (Authentication & Cloud Firestore Enterprise database `find-itai`; Firebase Storage optional)
- A Google Gemini API key from Google AI Studio

### 1. Clone & Install Dependencies

```bash
git clone https://github.com/xo-rehan/find-itai.git
cd find-itai
npm install
npm run install:all
```

### 2. Firebase Configuration

1. Select or create your Firebase project (`find-it-ai-8d510`) in the Firebase Console.
2. Enable **Authentication -> Email/Password**.
3. Ensure your Cloud Firestore Enterprise database (`find-itai` in `asia-south2`) exists and deploy rules, indexes, and auth configuration:
   ```bash
   npx -y firebase-tools@latest login
   npx -y firebase-tools@latest use find-it-ai-8d510
   npx -y firebase-tools@latest deploy --only firestore,auth --project find-it-ai-8d510
   ```
4. *(Optional - Item Photograph Hosting)* If you enable **Firebase Storage** (`find-it-ai-8d510.firebasestorage.app`) in the Firebase Console, also deploy Storage rules:
   ```bash
   npx -y firebase-tools@latest deploy --only storage --project find-it-ai-8d510
   ```
   If Firebase Storage is not provisioned yet, FINDIT AI handles unavailability gracefully: `/api/health?checkStorage=true` reports `storage.ready: false`, uploaded images are still inspected in memory by `DetectionAgent`, and reports save with a non-blocking `storageWarning` instead of failing.
5. Copy `.env.example` to `.env` (for the backend, including `FIREBASE_DATABASE_ID=find-itai`) and configure `client/.env` with your Firebase Web SDK keys (`VITE_FIREBASE_*`, including `VITE_FIREBASE_DATABASE_ID=find-itai`).

### 3. Gemini Configuration

Set `GEMINI_API_KEY` and `GEMINI_MODEL` (`gemini-3.5-flash-lite`) in `.env` on the backend.
Gemini calls run exclusively on the backend using `@google/genai` (`interactions.create` API).
Never expose `GEMINI_API_KEY` in `client/` or commit `.env` files.

### 4. Run Locally

```bash
npm run dev
```

- Frontend Vite dev server: `http://localhost:5173`
- Backend Express API: `http://localhost:8080`
- Health endpoint: `http://localhost:8080/api/health`

---

## API Endpoints Reference

All protected routes require an `Authorization: Bearer <Firebase_ID_Token>` header verified server-side via Firebase Admin SDK.

| Endpoint | Access | Description |
| :--- | :--- | :--- |
| `GET /api/health` | Public | Reports service, Firebase Auth/Firestore (`find-itai`), optional live `?checkStorage=true` Storage readiness, and optional `?checkGemini=true` Gemini model readiness. |
| `GET /api/stats` | Public | Live aggregate platform counts from Firestore (`lost_items`, `found_items`, `matches`, recovered items). |
| `POST /api/items/lost` | Authenticated | Create a lost-item report (JSON or multipart `image` <= 5 MB JPEG/PNG/WebP), run `DetectionAgent` + matching pipeline, and gracefully degrade if Storage is unprovisioned. |
| `POST /api/items/found` | Authenticated | Create a found-item report with optional safe handover location, run AI analysis/matching, and return any `storageWarning` if Storage upload is skipped. |
| `GET /api/items/lost`, `GET /api/items/found` | Authenticated | List lost or found reports with pagination and search/category filters. |
| `GET/PATCH/DELETE /api/items/:type/:id` | Owner / Admin | View, update permitted fields/status (e.g., `recovered`, `withdrawn`), or delete owner reports (plus cleanup of uploaded image). |
| `GET /api/matches` | Authenticated | List AI-suggested matches involving the user (or all for admin), including `explanation`, `matchingReasons`, `potentialDifferences`, and `recommendedNextAction`. |
| `POST /api/matches/analyze` | Owner / Admin | Re-run `AgentOrchestrator` matching for a report (with in-flight deduplication guard). |
| `GET /api/matches/:id` | Participant / Admin | View single match details. |
| `PATCH /api/matches/:id/status` | Participant / Admin | Update match status (e.g., reject/dismiss a false-positive match with `{ status: "dismissed" }`). |
| `POST /api/verifications` | Lost Item Owner | Submit private ownership verification answers (stored separately and never exposed to finders). |
| `GET /api/verifications/:id` | Participant / Admin | View verification assessment; `privateAnswers` are stripped for non-owners/finders. |
| `POST /api/verifications/:id/confirm-handover` | Participant / Admin | Record explicit human confirmation before completing recovery handover. |
| `GET /api/notifications`, `PATCH /api/notifications/read-all`, `PATCH /api/notifications/:id/read` | Owner | List and mark user notifications read. |
| `GET /api/users/profile`, `PATCH /api/users/profile` | Owner | Read and update permitted profile settings without allowing role or suspension self-escalation. |
| `GET /api/admin/dashboard`, `PATCH /api/admin/reports/:type/:id`, `PATCH /api/admin/users/:uid`, `PATCH /api/admin/verifications/:id/review` | Admin Only | Admin analytics, suspicious report moderation, user suspension/role management, and manual verification review. |

---

## Environment Variables

Refer to [.env.example](./.env.example) for the full list of backend and frontend environment variables (`PORT`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `FIREBASE_PROJECT_ID`, `FIREBASE_DATABASE_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, `FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_*`, and configurable `MATCH_WEIGHT_*` parameters).

---

## Testing

```bash
# Run both backend and frontend Vitest suites
npm test

# Run individually
npm run test:server
npm run test:client

# Production builds
npm run build:client
npm run build:server
```

Tests cover registration, login, and session persistence validation (`AuthProvider`), Bearer ID token forwarding, route/admin authorization, lost/found submissions (including Storage fallback `storageWarning`), image MIME/size validation, weighted matching calculations and explainability fields (`explanation`, `potentialDifferences`, `recommendedNextAction`), concurrent orchestrator deduplication, match rejection permissions, verification privacy redaction, notification deduplication, and full API workflow integration.

---

## Google Cloud Run Deployment

See [DEPLOY.md](./DEPLOY.md) for step-by-step instructions covering Cloud Build, Secret Manager, `PORT` (`8080`) binding, Firebase Admin Application Default Credentials (ADC) targeting database `find-itai`, Firebase Authorized Domains, and live `/api/health` endpoint verification.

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
