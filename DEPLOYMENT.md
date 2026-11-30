# Mosaic SmartCare — Production Deployment Guide

This guide covers environment configuration, database migrations, FastAPI deployment, Expo EAS mobile builds, and rollback procedures.

---

## 1. Architecture Overview

- **Mobile Client (`mobile/`)**: Expo SDK 58 + React Native + TypeScript + Expo Router. Communicates with Supabase Auth REST for user authentication (storing ES256 JWTs in `expo-secure-store`) and FastAPI for wellness intelligence, routines, gallery uploads, and recommendations.
- **API Backend (`backend/`)**: Python 3.11 + FastAPI with strict ES256 JWKS verification, sliding-window rate limiting, payload size caps, GroqCloud RAG + multi-key fallback, Tesseract OCR, and Cloudinary signed delivery.
- **Database (`supabase/`)**: Supabase PostgreSQL enforcing Row Level Security (`auth.uid() = user_id`) across all user-owned tables.

---

## 2. Environment Configuration

### Backend (`backend/.env`)
Copy `backend/.env.example` to `backend/.env` (or configure secrets in your hosting provider such as Render, Railway, Fly.io, or Cloud Run):

```env
APP_ENV=production
LOG_LEVEL=INFO
ALLOWED_ORIGINS=https://your-web-domain.example,https://admin.yourdomain.example

ALLOW_HS256_FALLBACK=false
ALLOW_DEV_AUTH_BYPASS=false
RATE_LIMIT_ENABLED=true

SUPABASE_URL=https://<PROJECT_REF>.supabase.co
SUPABASE_ANON_KEY=<SUPABASE_PUBLISHABLE_OR_ANON_KEY>
SUPABASE_SERVICE_ROLE_KEY=<SUPABASE_SERVICE_ROLE_KEY>

GROQ_API_KEY=<PRIMARY_GROQ_KEY>
GROQ_API_KEYS=<KEY_1>,<KEY_2>,<KEY_3>
GROQ_MODEL=qwen/qwen3.8-27b

CLOUDINARY_CLOUD_NAME=<YOUR_CLOUDINARY_CLOUD_NAME>
CLOUDINARY_API_KEY=<YOUR_CLOUDINARY_API_KEY>
CLOUDINARY_API_SECRET=<YOUR_CLOUDINARY_API_SECRET>

EXPO_ACCESS_TOKEN=<YOUR_EXPO_ACCESS_TOKEN>
```

### Mobile (`mobile/.env` & `mobile/eas.json`)
Only public configuration belongs in `mobile/`:

```env
EXPO_PUBLIC_API_BASE_URL=https://<YOUR_BACKEND_DOMAIN>/api/v1
EXPO_PUBLIC_SUPABASE_URL=https://<PROJECT_REF>.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=<SUPABASE_PUBLISHABLE_OR_ANON_KEY>
```

---

## 3. Supabase Migrations & Seed Instructions

Run the SQL scripts in **Supabase Dashboard -> SQL Editor** in strict chronological order:

1. `supabase/migrations/20261129_001_phase2_core_schema.sql` (Core catalogue, profiles, routines, logs, RLS)
2. `supabase/migrations/20261129_002_phase4_personalisation.sql` (Progress gallery, achievements, push devices, notification prefs)
3. `supabase/migrations/20261129_003_phase5_personalisation.sql` (Wellness assessments, answers, preferences, recommendation history)
4. `supabase/migrations/20261130_004_phase7_security_hardening.sql` (RLS `DELETE` policies, `set_updated_at` `search_path` hardening, unique assessment index, `anon` privilege revocation)
5. `supabase/migrations/20261130_005_phase8a_scan_history.sql` (Universal AI Product Scanner `scan_history` table and strict RLS)
6. `supabase/seed.sql` (Verified brands, products, ingredients, and clinical evidence sources)

> **Note**: Currently, live Supabase contains verified ingredient records for 3 core products (`Redensyl Hair Tonic`, `Niacinamide Serum`, `Kids Nutri-Mix`) and `0` ingredient rows for the other 3 seeded products (`Vitality Multivitamin`, `Biotin Hair Gummies`, `Kids Multivitamin`). Update `seed.sql` with verified formulation sheets before exposing detailed INCI panels for those 3 items.

---

## 4. FastAPI Backend Deployment

1. Ensure system binary `tesseract-ocr` is installed in the container image (`apt-get install -y tesseract-ocr`).
2. Install Python dependencies:
   ```bash
   pip install -r backend/requirements.txt
   ```
3. Run with a process manager (`uvicorn` / `gunicorn`):
   ```bash
   cd backend
   uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 2
   ```
4. Verify health endpoint:
   ```bash
   curl -i https://<YOUR_BACKEND_DOMAIN>/health
   ```
   Confirm `storage.mode == "supabase_postgres"`, `storage.is_live_database == true`, and `integrations.cloudinary == "configured"`.

---

## 5. Mobile & EAS Build Instructions

1. Authenticate with Expo CLI / EAS:
   ```bash
   cd mobile
   npx eas login
   npx eas init
   ```
   *(Commit the generated `extra.eas.projectId` in `mobile/app.json` after `eas init`.)*
2. Configure environment variables in `mobile/eas.json` (`preview` and `production` profiles: replace `STAGING_BACKEND_DOMAIN` / `PRODUCTION_BACKEND_DOMAIN` and add `EXPO_PUBLIC_SUPABASE_URL` & `EXPO_PUBLIC_SUPABASE_ANON_KEY`).
3. Build Android / iOS targets:
   ```bash
   # Development client
   npx eas build --profile development --platform android

   # Internal QA APK
   npx eas build --profile preview --platform android

   # Production Play Store App Bundle (AAB) & App Store Archive
   npx eas build --profile production --platform android
   npx eas build --profile production --platform ios
   ```
4. Export static Web bundle if hosting web preview:
   ```bash
   npx expo export --platform web --clear
   ```

---

## 6. Known Limitations

- **Cloudinary Credentials Pending**: Real `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` must be provisioned before production progress photo uploads will work (`APP_ENV=production` blocks simulated uploads).
- **Supabase Auth Email Redirects & Google OAuth**: Requires configuring Site URL & Google OAuth client IDs in Supabase Dashboard -> Authentication -> Providers.
- **Physical Device Push Token Verification**: Requires an EAS project ID (`eas init`) and real iOS/Android physical hardware (APNs / FCM credentials).
- **Live Authenticated End-to-End RLS Test**: User-scoped writes should be verified interactively with two real registered Supabase user accounts after Migration `004` is applied.

---

## 7. Rollback Instructions

1. **Application Code Rollback**:
   - Checkpoint tags created before modifications: `phase6-checkpoint` (Phase 6 baseline) and `phase7-checkpoint` (Phase 6.1 baseline).
   - Revert backend/mobile deploy artifact to `git checkout phase7-checkpoint` and redeploy.
2. **Database Migration Rollback**:
   - Migration `004` is strictly additive (`CREATE OR REPLACE FUNCTION`, `CREATE POLICY`, `CREATE UNIQUE INDEX`, `REVOKE ALL ... FROM anon`). If needed, policies added by `004` can be dropped individually via `DROP POLICY IF EXISTS ...` without affecting existing user data.
