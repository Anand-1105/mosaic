# Mosaic SmartCare — Controlled Production Release Checklist

Complete every manual and automated item below before releasing to internal QA or external stores.

---

## A. Pre-Deployment Infrastructure Checks
- [ ] Apply `supabase/migrations/20261130_004_phase7_security_hardening.sql` in Supabase Dashboard SQL Editor.
- [ ] Verify Supabase Authentication -> Site URL, Redirect URLs (`mosaicsmartcare://`), and email templates.
- [ ] Provision real **Cloudinary** account credentials (`CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`) in backend production environment (`backend/.env` / secret manager).
- [ ] Set `APP_ENV=production`, `ALLOW_DEV_AUTH_BYPASS=false`, `ALLOW_HS256_FALLBACK=false`, and explicit `ALLOWED_ORIGINS` on backend host.
- [ ] Verify `tesseract-ocr` binary is installed on backend host (`tesseract --version`).
- [ ] Verify `/health` returns `"mode": "supabase_postgres"`, `"is_live_database": true`, and `"cloudinary": "configured"`.

## B. Security & Privacy Verification
- [ ] Confirm backend `.env` and mobile `.env` are ignored by Git (`git status` clean, no tracked secrets).
- [ ] Confirm `mobile/dist/` bundle contains zero `gsk_`, `sb_secret_`, `SERVICE_ROLE`, or `CLOUDINARY_API_SECRET` strings.
- [ ] Register two real test users via mobile Auth screen -> verify ES256 Supabase JWT acceptance on `/api/v1/profiles/me` and 401 rejection for unauthenticated / expired / forged tokens.
- [ ] Verify cross-user isolation with both real authenticated users (User B cannot access User A's routines, progress photos, or wellness assessment).
- [ ] Confirm Cloudinary progress photos return time-limited signed `authenticated` URLs (not public `upload` URLs).

## C. Mobile Functionality & Edge-Case Verification
- [ ] Complete onboarding end-to-end on physical Android & iOS device, including **Little Joys** parent/guardian age-group safeguard.
- [ ] Verify Home dashboard refreshes automatically after creating/editing a routine (`useFocusEffect`).
- [ ] Test offline mode on airplane mode: verify cached catalogue/routines clearly show the `"Offline mode"` disclosure banner and routine completions queue cleanly without duplicate entries upon reconnect.
- [ ] Verify Discover (`Best suited for you` vs `Explore other products`) search, brand filters, category tabs, and assessment CTA navigation (`/(onboarding)/personalisation`).
- [ ] Verify Product Detail screen (`Why Mosi picked this for you`, verified concentrations, PubMed links, and graceful empty-ingredient state on unindexed formulations).
- [ ] Verify Scan tab camera/gallery permissions and error preservation of manual text.
- [ ] Verify My Journey progress photo upload, deletion, streak calculation, and 10-day Mosi celebration modal.
- [ ] Verify Smart Notifications permission prompt, quiet-hours persistence, and local/remote scheduling on physical device.

## D. EAS Build & Signing Readiness
- [ ] Run `npx eas init` inside `mobile/` to bind `extra.eas.projectId` in `mobile/app.json`.
- [ ] Replace `STAGING_BACKEND_DOMAIN` / `PRODUCTION_BACKEND_DOMAIN` in `mobile/eas.json` with live HTTPS backend URL.
- [ ] Configure Android Keystore & Google Service Account / Apple Developer signing credentials via `eas credentials`.
- [ ] Run `npx eas build --profile preview --platform android` and validate QA APK on physical device prior to `production` build.
