# Mosaic SmartCare — API Contracts

Base URL: `/api/v1`

## Phase 1 Endpoints (Active)

- `GET /health` & `GET /api/v1/health`: Service liveness and external integration readiness (`configured` vs `awaiting_credentials`).

## Planned Endpoints (Phases 2–4)

- `/api/v1/auth` — Session verification & account lifecycle
- `/api/v1/profiles` — Profile, theme sync, wellness preferences, child-profile safeguards
- `/api/v1/brands` & `/api/v1/products` — Verified catalogue & ingredient details
- `/api/v1/recommendations` — Brand & concern-filtered recommendations
- `/api/v1/routines` & `/api/v1/routine-logs` — Routine CRUD, completion & skip logs
- `/api/v1/reminders` — Push notification scheduling & quiet hours
- `/api/v1/scans` — Server-side Tesseract OCR & catalogue matching
- `/api/v1/ai/chat` — GroqCloud RAG wellness assistant (Mosi)
- `/api/v1/gallery` — Private Cloudinary signed upload & metadata management
- `/api/v1/streaks` & `/api/v1/achievements` — Timezone-aware streak tracking & milestones
