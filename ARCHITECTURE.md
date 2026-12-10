# FINDIT AI — System Architecture & Technical Design

**Tagline:** Lost something? Let AI find it.  
**Hackathon:** PROMPTWARS × NIAT_KKH  

---

## 1. Phase 1 Discovery Summary

| Component | Status on Machine | Notes |
|---|---|---|
| Workspace | Clean target at `scratch/findit-ai` | Unrelated `scratch/lost-and-found-detective` left untouched |
| Antigravity Plugins | `firebase` plugin installed | Skills & `firestore-rules-author` subagent available; no plugin account sign-ins |
| Git | `git version 2.56.1.windows.2` | Available |
| Node.js / npm | **Missing** | Needs Node.js >= 20 LTS (`OpenJS.NodeJS.LTS`) to install deps, build, and run Vitest |
| Firebase CLI | **Unavailable until Node.js installed** | Uses `npx -y firebase-tools@latest` |
| Google Cloud CLI (`gcloud`) & Docker | **Missing** | Needed for Cloud Run build & deployment |
| Credentials (`FIREBASE_*`, `GEMINI_API_KEY`) | **Missing** | Must be provided via `.env` / Secret Manager; never invented or committed |

---

## 2. High-Level Architecture

FINDIT AI is structured as a single-container full-stack TypeScript/JavaScript monorepo designed for clean local development and single-service deployment on Google Cloud Run (`PORT`-bound Express server serving `/api/*` and the production React/Vite SPA).

```
┌─────────────────────────────────────────────────────────────────────────┐
│                          CLIENT (React + Vite)                          │
│  Tailwind CSS · Lucide Icons · Framer Motion · React Router · Firebase  │
│  Pages: Landing, Auth, Dashboard, Report Lost/Found, Matches,           │
│         Verification, Notifications, My Reports, Profile, Admin         │
└───────────────────────────────┬─────────────────────────────────────────┘
                                │ HTTPS + Firebase ID Token (Bearer)
                                ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                      BACKEND API (Node.js + Express)                    │
│  Helmet · CORS · Rate Limiting · Zod Validation · Auth/RBAC Middleware  │
│                                                                         │
│  ┌───────────────────────── AGENT ORCHESTRATOR ──────────────────────┐  │
│  │  1. DetectionAgent   (Gemini Multimodal Image + Feature Analysis) │  │
│  │  2. MatchingAgent    (Candidate Filter + Weighted Scoring Engine) │  │
│  │  3. VerificationAgent(Question Gen + Private Answer Assessment)   │  │
│  │  4. NotificationAgent(Deduplicated Multi-Event Notifications)     │  │
│  └───────────────────────────────────────────────────────────────────┘  │
└───────────────┬───────────────────────────────┬─────────────────────────┘
                │                               │
                ▼                               ▼
┌───────────────────────────────┐ ┌───────────────────────────────────────┐
│       Firebase Services       │ │         Google Gemini API             │
│  - Firebase Auth              │ │  - Official @google/genai SDK         │
│  - Cloud Firestore (7 colls)  │ │  - Multimodal analysis & JSON schema  │
│  - Firebase Storage (photos)  │ │  - Timeout/Retry + Deterministic      │
│  - Security Rules             │ │    structured fallback                │
└───────────────────────────────┘ └───────────────────────────────────────┘
```

---

## 3. Firestore Data Model (7 Collections)

1. **`users/{uid}`**: `uid`, `name`, `email`, `photoURL`, `institution`, `contactPreferences`, `role` (`"user" | "admin"`), `isSuspended`, `createdAt`, `updatedAt`. (Strict owner-only or admin read; users cannot modify `role`).
2. **`lost_items/{id}`**: `id`, `userId`, `reporterName`, `itemName`, `category`, `description`, `imageURL`, `storagePath`, `imageAnalysis`, `colour`, `brand`, `characteristics`, `lostAt`, `location`, `additionalNotes`, `contactPreferences`, `status` (`"open" | "matched" | "verifying" | "recovered" | "withdrawn" | "flagged"`), `createdAt`, `updatedAt`.
3. **`found_items/{id}`**: `id`, `userId`, `reporterName`, `itemName`, `category`, `description`, `imageURL`, `storagePath`, `imageAnalysis`, `colour`, `brand`, `characteristics`, `foundAt`, `location`, `safeHandoverLocation`, `additionalNotes`, `status` (`"open" | "matched" | "verifying" | "recovered" | "withdrawn" | "flagged"`), `createdAt`, `updatedAt`.
4. **`matches/{id}`**: `id`, `lostItemId`, `foundItemId`, `lostUserId`, `foundUserId`, `similarityScore` (0–100 AI estimate), `scoreBreakdown` (`characteristics`, `description`, `imageSimilarity`, `location`, `time`, `usedGeminiVisualComparison`), `matchingReasons` (string[]), `locationCompatibility`, `timeCompatibility`, `verificationStatus` (`"pending" | "questions_sent" | "submitted" | "needs_review" | "verified" | "rejected"`), `status` (`"potential" | "verifying" | "confirmed" | "handed_over" | "dismissed"`), `humanConfirmedBy`, `createdAt`, `updatedAt`.
5. **`verifications/{id}`**: `id`, `matchId`, `lostItemId`, `foundItemId`, `ownerUserId`, `finderUserId`, `questions` (array of `{ id, prompt, hint }`), `privateAnswers` (array of `{ questionId, answer }` — strictly restricted to `ownerUserId` and admins; NEVER exposed to finder), `assessment` (`confidence`, `summary`, `inconsistencies`, `recommendation`, `requiresHumanReview`, `aiEstimated`), `attempts` (array), `status` (`"awaiting_owner" | "submitted" | "needs_human_review" | "owner_verified" | "rejected" | "handover_confirmed"`), `reviewedBy`, `reviewedAt`, `createdAt`, `updatedAt`.
6. **`notifications/{id}`**: `id`, `userId`, `type`, `title`, `message`, `relatedItemId`, `relatedMatchId`, `dedupeKey`, `isRead`, `createdAt`.
7. **`activity_logs/{id}`**: `id`, `userId`, `action`, `relatedEntity`, `entityId`, `metadata`, `timestamp`.

---

## 4. AI Agent Pipeline & Weighted Scoring

Default configurable weights (sum = 100%):
- Item characteristics: **30%**
- Description similarity: **25%**
- Image similarity: **20%** (Uses Gemini multimodal comparison when available; explicitly records `usedGeminiVisualComparison: false` and falls back to image-analysis attribute overlap when unavailable — never mislabels text similarity as visual similarity)
- Location compatibility: **15%**
- Time compatibility: **10%** (Checks chronological plausibility & proximity between `lostAt` and `foundAt`)

Safeguards:
- Candidate pre-filtering by `category` (plus related category groups) and active `status` (`open` / `matched`) before scoring.
- All AI scores are explicitly labeled as **estimates**, never proof of ownership.
- AI never independently authorizes handover; human confirmation is mandatory.

---

## 5. Security & Privacy Controls

- Firebase ID token verification on every protected Express route (`Authorization: Bearer <token>`).
- Strict RBAC: Admin routes enforce server-side `role === 'admin'`; Firestore rules block client-side `role` escalation.
- Private verification answers are stripped from all finder-facing API responses and blocked by Firestore security rules.
- Zod schema validation on all API inputs; Multer/client checks enforce allowed MIME types (`image/jpeg`, `image/png`, `image/webp`) and max size (5 MB).
- Express rate limiting (`express-rate-limit`), `helmet` headers, sanitized error responses, and backend-only `GEMINI_API_KEY`.
