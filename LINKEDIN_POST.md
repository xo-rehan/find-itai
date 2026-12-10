# LinkedIn Post Draft — FINDIT AI (For Review Before Publishing)

🚀 Excited to share **FINDIT AI — The Lost & Found Detective**, built for the **PROMPTWARS × NIAT_KKH Hackathon**!

**The Problem:**  
Across universities, campuses, and large events, losing a laptop, ID card, or personal item often means scrolling through disconnected chat groups or visiting crowded lost-and-found desks where vague descriptions fail and public posts risk false claims.

**Our Solution — FINDIT AI ("Lost something? Let AI find it."):**  
We designed a production-style, privacy-first Lost & Found platform driven by a **coordinated multi-agent AI workflow**:
1️⃣ **Detection Agent** — Uses **Google Gemini multimodal vision (`@google/genai`)** to inspect uploaded item photos, extract visible brand/colour/wear cues without fabricating unseen traits, and generate structured summaries.  
2️⃣ **Matching Agent** — Pre-filters candidates by category and computes an explainable weighted similarity estimate across item characteristics (30%), description (25%), visual cues (20%), location (15%), and time (10%)—with a transparent deterministic fallback if Gemini is rate-limited or offline.  
3️⃣ **Verification Agent** — Generates item-specific ownership questions and evaluates private answers while strictly hiding the claimant's private responses from the finder.  
4️⃣ **Notification Agent** — Dispatches deduplicated alerts across potential matches, verification checks, and recovery milestones.

**Tech Stack & Cloud Architecture:**  
- **Frontend:** React, TypeScript, Tailwind CSS, Lucide Icons, Framer Motion  
- **Backend:** Node.js, Express, Zod validation, rate limiting, Firebase Admin SDK  
- **Firebase:** Email/Password Auth, Cloud Firestore (7 collections with role-based security rules), Cloud Storage  
- **Deployment:** Containerized with Docker for **Google Cloud Run** + Secret Manager  

**Key Engineering Challenges Solved:**  
- Ensuring AI never independently authorizes item transfer—human confirmation is mandatory before handover.  
- Keeping private verification answers completely isolated from finders in both Firestore Security Rules and Express API responses.  
- Designing graceful fallbacks and retry handling so the platform stays reliable under Gemini API rate limits.

Would love your feedback! Check out the repository and architecture details below. 👇

#FindItAI #GoogleGemini #Firebase #GoogleCloudRun #AI #FullStackDevelopment #Hackathon #PROMPTWARS #NIAT_KKH
