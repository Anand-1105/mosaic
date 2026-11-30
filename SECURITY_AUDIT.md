# Mosaic SmartCare — Phase 7 Security Audit Report

**Audit Scope**: Mobile application (`mobile/`), FastAPI backend (`backend/`), Supabase PostgreSQL schema & RLS (`supabase/`), environment configuration, and generated production bundles (`mobile/dist/`).

---

## 1. Security Findings & Remediation Matrix

| ID | Layer | Severity | Finding Description | Remediation Status | Verification Method |
|---|---|---|---|---|---|
| SEC-01 | Backend Auth | **Critical** | `_verify_jwt_token` disabled audience (`verify_aud=False`) & omitted issuer checks, and included an unverified base64 payload fallback in dev mode. | **Resolved** | Enforce `ES256` JWKS verification (`verify_signature`, `verify_exp`, `verify_aud="authenticated"`, `verify_iss`), remove unverified decode completely, and block `HS256` tokens in `APP_ENV=production` (`tests/test_phase7.py`). |
| SEC-02 | Backend Auth | **High** | `ES256` JWKS lookup failure could fall through to `HS256`, creating an algorithm-confusion vector if `SUPABASE_JWT_SECRET` was misconfigured. | **Resolved** | Separated `alg == "ES256"` and `alg == "HS256"` paths; failed ES256 JWKS lookup immediately returns `401`. `HS256` disallowed when `APP_ENV=production`. |
| SEC-03 | Backend DB | **Critical** | `CoreDataRepository` stored `profiles`, `routines`, `routine_logs`, and `user_products` solely in RAM despite `X-Mosaic-Live-DB: true`. | **Resolved** | Wired `CoreDataRepository` to live Supabase PostgreSQL for all catalogue and user-owned tables, with silent RAM fallback disabled when `APP_ENV=production`. |
| SEC-04 | Backend Repo | **High** | `Phase4Repository.delete_photo` returned `False` (HTTP 500) on remote Supabase deletions because it only checked in-memory list length. | **Resolved** | Check remote Supabase delete result directly (`res.data`) and return `True` when removed remotely. |
| SEC-05 | Backend API | **High** | Rate limiting (`RATE_LIMIT_*`) and payload caps were configured in `Settings` but not enforced in `main.py`. | **Resolved** | Added `RateLimitMiddleware` (sliding window per bucket: `ai`, `ocr_upload`, `default`), `PayloadSizeLimitMiddleware` (12 MB max), and `SecurityHeadersMiddleware`. |
| SEC-06 | Backend API | **Medium** | `/api/v1/ai/chat` returned raw `str(exc)` in HTTP 500 errors, and Swagger `/docs` + wildcard CORS methods/headers were active globally. | **Resolved** | Added global sanitized exception handler, sanitized `ai_ocr.py`/`intelligence.py` errors, disabled `/docs` & `/redoc` in production, restricted CORS methods/headers, and added regex log redaction filter in `logging.py`. |
| SEC-07 | Mobile Auth | **High** | Onboarding Auth screen set authenticated state locally without exchanging credentials via Supabase Auth REST or storing a real JWT. | **Resolved** | Wired `api.signUpWithEmail`, `api.signInWithEmail`, `api.sendPasswordReset`, refresh-token recovery on HTTP 401, and explicit `Sign Out` with `SecureStore` cleanup. |
| SEC-08 | Mobile Bundles | **Critical Check** | Verify zero backend secrets (`SERVICE_ROLE`, `JWT_SECRET`, `GROQ_API_KEY`, `CLOUDINARY_API_SECRET`) ship in `mobile/dist`. | **Verified Clean** | Static inspection & `mobile/tests/phase7.test.ts` + post-export `dist/` grep confirm only `EXPO_PUBLIC_API_BASE_URL`, `EXPO_PUBLIC_SUPABASE_URL`, and `EXPO_PUBLIC_SUPABASE_ANON_KEY` are bundled. |
| SEC-09 | Supabase RLS | **Medium** | Missing explicit `DELETE` policies on several user-owned Phase 4/5 tables, non-pinned `search_path` on `set_updated_at()`, and `anon` role default table grants. | **Resolved (Migration Pending Apply)** | Created `supabase/migrations/20261130_004_phase7_security_hardening.sql` adding `SET search_path = public`, `DELETE` policies for user-owned tables, `UNIQUE(user_id)` index on `wellness_assessments`, and `REVOKE ALL ... FROM anon`. |
| SEC-10 | Cloudinary | **Medium (Blocker)** | `CLOUDINARY_CLOUD_NAME` is unset in `backend/.env`, and `CLOUDINARY_API_KEY`/`SECRET` hold placeholder UUID values; real private uploads cannot execute until configured. | **Open Operational Blocker** | Added `generate_signed_progress_url` and enforced `RuntimeError` in `APP_ENV=production` when Cloudinary credentials are missing. User must supply real Cloudinary credentials before enabling production gallery uploads. |

---

## 2. Supabase Table & RLS Verification Summary

| Table | RLS Enabled | User `SELECT/INSERT/UPDATE` | User `DELETE` Policy | `service_role` Policy | Live Remote Status |
|---|---|---|---|---|---|
| `brands`, `products`, `product_ingredients`, `product_information_sources` | Yes | Public Read (`true` / `is_active`) | None (Admin only) | Full access | Verified live (3 brands, 6 products, 13 ingredients, 3 sources) |
| `profiles` | Yes | `auth.uid() = id` | Added in Migration `004` | Full access | Schema live; Migration `004` ready to apply |
| `user_brands`, `user_products` | Yes | `auth.uid() = user_id` | Yes | Full access | Verified live |
| `routines`, `routine_items`, `routine_logs` | Yes | `auth.uid() = user_id` (or parent routine owner) | Yes | Full access | Verified live |
| `progress_photos`, `push_devices` | Yes | `auth.uid() = user_id` | Yes | Full access | Verified live |
| `user_achievements`, `notification_preferences`, `wellness_assessments`, `assessment_answers`, `user_product_preferences`, `recommendation_history` | Yes | `auth.uid() = user_id` | Added in Migration `004` | Full access | Schema live; Migration `004` ready to apply |

> **Important Note on Verification Scope**: Cross-user isolation on FastAPI endpoints (`routines`, `progress_photos`, `wellness_assessments`) is verified via `TestClient` with separate user identities. Because synthetic test UUIDs (`11111111-...`) do not exist in remote `auth.users`, user-owned FK writes in `pytest` exercise the repository fallback path rather than mutating live Supabase rows. Live Supabase read connectivity and JWKS `ES256` verification were tested directly against `https://zstlcmnaawnlxgnvepyu.supabase.co`.

---

## 3. Secrets Inventory & Placement

- **Backend-Only Secrets (`backend/.env` / Cloud Secret Manager — NEVER put in `mobile/`)**:
  - `SUPABASE_SERVICE_ROLE_KEY`
  - `SUPABASE_JWT_SECRET` (non-production local tests only)
  - `GROQ_API_KEY`, `GROQ_API_KEYS`
  - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
  - `EXPO_ACCESS_TOKEN`
- **Public Client Configuration (`mobile/.env` / `eas.json` env — Safe for Client Bundles)**:
  - `EXPO_PUBLIC_API_BASE_URL`
  - `EXPO_PUBLIC_SUPABASE_URL`
  - `EXPO_PUBLIC_SUPABASE_ANON_KEY` (publishable key only)
