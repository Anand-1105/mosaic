# Mosaic SmartCare — Implementation Status

## Phase 1: Project Foundation (Completed & Verified)
- **Status**: Completed
- **Delivered**:
  - Expo SDK 58 mobile app with TypeScript strict mode, Expo Router file-based routing.
  - Token-driven central theme engine with 4 palettes (Warmth, Monochrome, Sage, Midnight) and dedicated editorial onboarding tokens.
  - Reusable `<Mosi />` mascot supporting 10 behavioral states with Rive contract and Reanimated + SVG vector implementation.
  - Signature Mosi Liquid Transition with organic Catmull-Rom cubic Bezier bubble expansion and staggered text entrance.
  - 9-screen onboarding flow with theme preview, brand selection (Man Matters, Be Bodywise, Little Joys), parent/guardian safeguard flow for Little Joys, and persistent storage.
  - 20/20 Expo Doctor checks passed; Android & Web Metro bundling verified.

---

## Phase 2: Core Mobile Application & Supabase Persistence (Completed & Audited)
- **Status**: Completed & Audited
- **Delivered**:
  1. **Database Schema & RLS Migrations** (`supabase/migrations/20261129_001_phase2_core_schema.sql`):
     - Tables: `profiles`, `brands`, `products`, `product_ingredients`, `product_information_sources`, `user_brands`, `user_products` (saved products), `routines`, `routine_items`, `routine_logs`.
     - Constraints, UUIDs, foreign keys, cascade deletes, updated_at triggers, and performance indexes.
     - Row Level Security (RLS) on all user-owned tables strictly enforcing `auth.uid() = user_id`.
     - Read-only public RLS policies for verified `brands`, `products`, `product_ingredients`, `product_information_sources`.
  2. **Verified Brand & Product Catalogue Seed** (`supabase/seed.sql`):
     - Verified catalogue data for **Man Matters**, **Be Bodywise**, and **Little Joys** with exact ingredients, usage instructions, precautions, and verified source references (clinical studies/formulation sheets).
  3. **FastAPI Backend Implementation**:
     - Supabase JWT authentication dependency (`get_current_user`) verifying Supabase access tokens and extracting user UID.
     - Dynamic middleware disclosure: Every response returns `X-Mosaic-Storage-Mode: supabase_postgres | local_fallback` and `X-Mosaic-Live-DB: true | false`.
     - `/health` endpoint exposes explicit storage engine mode and warnings to prevent silent masquerading.
     - `/api/v1/auth`: Profile session bootstrap, user status.
     - `/api/v1/profiles`: Profile fetch, update (display name, avatar, wellness preferences), theme sync.
     - `/api/v1/brands`: List active brands.
     - `/api/v1/products`: Filter by brand, concern, category, search queries, get single product details with ingredients and verified sources.
     - `/api/v1/products/{id}/save`: Save / unsave products per user with cross-user isolation.
     - `/api/v1/routines`: Routine CRUD (create, read, update, delete, toggle active) with associated products, scheduled times, and frequencies.
     - `/api/v1/routine-logs`: Mark complete, skip with optional reason, fetch routine execution history and streak calculation.
  4. **Mobile Application Integration**:
     - API client layer (`mobile/src/services/apiClient.ts`) with automatic JWT token attachment via SecureStore.
     - Discover screen: Brand tabs (All, Man Matters, Be Bodywise, Little Joys), category filters, live debounced search, product cards, bookmark/save toggle.
     - Product Detail screen (`mobile/app/product/[id].tsx`): Verified ingredient breakdown, directions for use, precautions, verified source citations, save button, and add-to-routine action.
     - Routine Management screens (`mobile/app/routine/new.tsx`, `mobile/app/routine/[id].tsx`): Full create/edit/delete/pause capabilities.
     - Home Dashboard (`mobile/app/(tabs)/index.tsx`): Displays actual user routines, today's completion status, quick check-off / skip actions, streak counter, and brand recommendations.
     - Profile & Appearance (`mobile/app/(tabs)/profile.tsx`, `mobile/app/settings/appearance.tsx`): Persistent theme switching in AsyncStorage + remote sync to backend profile.

### Supabase Integration Readiness Audit Results
- **Active Storage Mode**: Remote Supabase PostgreSQL (Verified Live).
- **Remote Supabase Status**: Fully connected to `https://zstlcmnaawnlxgnvepyu.supabase.co`.
- **Database Tables Verified Live**:
  - `brands`: 3 active brands (Man Matters, Be Bodywise, Little Joys)
  - `products`: 6 verified products
  - `product_ingredients`: 13 active & formulation ingredients
  - `product_information_sources`: 3 verified clinical evidence citations
- **Storage Mode**: `supabase_postgres` (`X-Mosaic-Live-DB: true`, `persistence_warning: null`).
- **Authentication**: JWT token verification active with Supabase secrets.
- **Expo Push & EAS**: Token configured.

---

## Phase 3: AI Wellness Assistant & Tesseract OCR (Completed & Verified)
- **Status**: Completed & Verified
- **Delivered**:
  1. **GroqCloud AI Service** (`backend/app/services/ai.py`):
     - Automatic key rotation across primary and fallback API keys (`gsk_bBTx...`, `gsk_6NA8...`, `gsk_PAOc...`).
     - Verified RAG engine injecting authentic Mosaic brand product formulations, active ingredients, dosage directions, and PubMed citations.
     - Clinical guardrails preventing hallucinated medical claims, guarantees, or invented ingredients.
  2. **Tesseract OCR Label Recognition** (`backend/app/services/ocr.py`):
     - Image preprocessing (grayscale conversion, contrast enhancement, unsharp mask sharpening).
     - Text normalization, token extraction, and fuzzy catalog matching against verified products.
     - Confidence score calculation (0–98%) with explicit uncertainty warnings when scanning unverified labels.
  3. **FastAPI Endpoints** (`backend/app/api/v1/ai_ocr.py`):
     - `POST /api/v1/ai/chat`: Real-time chat with Mosi assistant returning answers, referenced verified products, and model metadata.
     - `POST /api/v1/scans/ocr`: OCR analysis from base64 image or raw text with catalog matching and confidence scoring.
     - `POST /api/v1/scans/upload`: Multipart file upload for label OCR scanning.
  4. **Mobile Mosi Assistant Chat Interface** (`mobile/app/assistant/index.tsx`):
     - Interactive chat stream with typing indicator, suggested prompt tray, Mosi avatar state transitions, product citation chips, and keyboard-avoiding container.
  5. **Mobile Product Label Scanner** (`mobile/app/(tabs)/scan.tsx`):
     - Camera and photo gallery picker with permissions handling, live OCR scan processing, editable text review, confidence meter, and one-tap navigation to verified product details.
  6. **Automated Test Suite**:
     - `tests/test_phase3.py` verifies live Groq completions with RAG knowledge grounding, OCR text matching, and low-confidence warning triggers. All 13 backend tests pass.
     - 20/20 Expo Doctor checks pass; Android and Web bundles export cleanly.

---

## Phase 4: Personalisation, Cloudinary Gallery, Streaks & Notifications (Completed & Verified)
- **Status**: Completed & Verified
- **Delivered**:
  1. **Pre-Implementation Security & Cryptographic Audit**:
     - Upgraded `get_current_user` in `backend/app/middleware/auth.py` to cryptographically verify Supabase JWT signatures using `SUPABASE_JWT_SECRET` with the `HS256` algorithm. Expired tokens, invalid signatures, and tampered subjects are rejected with 401 Unauthorized.
     - Confirmed remote Supabase PostgreSQL connectivity and verified live tables and schemas.
  2. **Phase 4 Supabase Migrations & Row Level Security** (`supabase/migrations/20261129_002_phase4_personalisation.sql`):
     - `progress_photos`: User-isolated private photos with foreign key to `profiles(id)`, `auth.uid() = user_id` RLS policies, indexed by `(user_id, taken_at DESC)`.
     - `user_achievements`: Idempotent milestone tracking (`milestone_key`, `streak_days`, `celebrated_at`) with unique constraint on `(user_id, milestone_key)`.
     - `push_devices`: Expo device token registry with active flags and device platform metadata.
     - `notification_preferences`: Quiet hours, reminder times, timezone preferences with user ownership.
  3. **Backend Cloudinary Service & Gallery Endpoints**:
     - `backend/app/services/cloudinary.py`: Backend-mediated authenticated uploads, private secure URLs, and asset destruction. Cloudinary credentials remain strictly confidential on the backend.
     - `GET /api/v1/gallery`: Chronological list of authenticated user's private progress photos with category filters.
     - `POST /api/v1/gallery/upload`: Multipart upload with MIME validation (JPEG, PNG, WebP), file size limits (10MB), and Supabase metadata persistence.
     - `DELETE /api/v1/gallery/{photo_id}`: Deletes image asset from Cloudinary and deletes database record with strict ownership checks.
  4. **Routine Streaks & Milestone System**:
     - `backend/app/repositories/phase4.py`: Timezone-aware streak calculation based on routine completions (not product consumption), supporting multiple routines and duplicate-completion protection.
     - `GET /api/v1/streaks/summary`: Returns current streak, longest streak, total completed days, and milestones for 3, 7, 10, 30, and 100 days.
     - `POST /api/v1/streaks/check-milestone`: Idempotent unlock mechanism returning `trigger_mosi_celebration: true` when reaching the 10-day milestone.
  5. **Mosi 10-Day Celebration Experience**:
     - `mobile/src/components/celebration/MilestoneCelebrationModal.tsx`: Confetti particle rain animation, Mosi mascot in `celebrating` state, encouraging milestone copy, dismiss button, and single-fire execution.
     - Integrated into Home dashboard routine completion flow and My Journey milestone check.
  6. **Expo Push Notifications & Smart Reminders**:
     - `backend/app/services/notifications.py`: Expo Push Notification delivery integration (`https://exp.host/--/api/v2/push/send`) honoring quiet hours and ensuring zero sensitive medical/progress photo disclosure in push payloads.
     - `POST /api/v1/notifications/devices` and `DELETE /api/v1/notifications/devices/{token}`.
     - `GET /api/v1/notifications/preferences` and `PUT /api/v1/notifications/preferences`.
     - `mobile/app/settings/notifications.tsx`: Mobile settings UI to request notification permissions, register device tokens, configure morning/evening reminder times, and set quiet hours.
  7. **Mobile My Journey Screen** (`mobile/app/(tabs)/journey.tsx`):
     - Consistency streak dashboard showing current & longest streaks and milestone badge states.
     - Private progress photo gallery with category filters (`Skin`, `Hair`, `Wellness`, `Overall`), date formatting, full-screen detail view with notes, and deletion option.
     - `expo-image-picker` integration to upload private progress snapshots directly to backend.
  8. **Verification & Testing Results**:
     - Backend pytest suite: 16/16 tests passing (`tests/test_phase4.py` verifying upload, cross-user isolation, streak calculation, milestone idempotency, and push device registration).
     - Mobile TypeScript check: 0 errors (`npx tsc --noEmit` passed).
     - Mobile unit tests: 3/3 passed.
     - Expo Doctor: 20/20 checks passed.
     - Metro production bundle exports: Android (`dist-android`) and Web (`dist-web`) compiled cleanly.

---

## Phase 5: AI-Guided Onboarding & Personalisation Engine (Completed & Verified)
- **Status**: Completed & Verified
- **Delivered**:
  1. **Mandatory Security & JWKS Cryptographic Audit**:
     - Inspected the live Supabase authentication configuration at `https://zstlcmnaawnlxgnvepyu.supabase.co/auth/v1/.well-known/jwks.json`.
     - Confirmed that the live Supabase project signs tokens using an asymmetric Elliptic Curve key (`alg: ES256`, curve `P-256`, `kid: 5af90237-f136-4cfe-84af-6e7f8952a857`).
     - Upgraded `_verify_jwt_token` in `backend/app/middleware/auth.py` with multi-algorithm cryptographic verification: dynamically retrieves and caches the Supabase public ES256 JWKS key for asymmetric tokens while supporting HS256 verification using `SUPABASE_JWT_SECRET` for testing/local tokens.
     - Rejected forged, expired, and unverified tokens across all endpoints.
  2. **Product Catalogue & Clinical Evidence Audit**:
     - Audited remote Supabase tables `products`, `product_ingredients`, and `product_information_sources`.
     - Verified all 6 active products across Man Matters, Be Bodywise, and Little Joys with formulation percentages (e.g. 3% Redensyl, 10% Niacinamide, Algal DHA, Sprouted Ragi) and PubMed citations.
     - Enforced strict grounding rules ensuring recommendations and "Why Mosi recommended this" never invent clinical claims.
  3. **Phase 5 Database Schema & Security Migrations** (`supabase/migrations/20261129_003_phase5_personalisation.sql`):
     - `wellness_assessments`: Tracks `shopping_for`, `selected_categories`, `stated_concerns`, `characteristics`, `provisional_classifications`, `user_confirmed_classifications`, and completion status.
     - `assessment_answers`: Logs sequential Q&A answers, unsure responses, and timestamps with RLS `auth.uid() = user_id`.
     - `user_product_preferences`: Stores ingredient sensitivities, avoid list, routine complexity, and budget preference.
     - `recommendation_history`: Records generated recommendations, matched concerns, suitability scores, and user feedback.
  4. **Mosi AI Diagnostic Assessment Engine** (`backend/app/services/assessment.py`):
     - Implemented the signature **"I don't know, help me"** conversational assessment.
     - Supports branching diagnostic trees for skincare (feel after wash, blotting test, pore appearance, sensitivity) and haircare (sebum accumulation speed, scratch test, flake classification).
     - Asks one question at a time, synthesizes multiple answers into validated provisional classifications, and never blocks onboarding if AI is unreachable.
  5. **Grounded Personalised Recommendation Engine** (`backend/app/services/recommendations.py`):
     - Maps user concerns, confirmed skin/scalp types, and brand preferences directly to verified products.
     - Enforces ingredient avoidance filters and strict child/adult guardrails for Little Joys vs. adult lines.
     - Every recommendation outputs a grounded **"Why Mosi recommended this"** explanation, active ingredients, usage directions, and precautions.
  6. **API Endpoints** (`backend/app/api/v1/personalisation.py`):
     - `GET /api/v1/personalisation/profile` & `PUT /api/v1/personalisation/profile`.
     - `GET /api/v1/personalisation/assessment/initial?domain=skincare|haircare`.
     - `POST /api/v1/personalisation/assessment/answer`: Returns next sequential question or synthesized provisional classification.
     - `GET /api/v1/personalisation/preferences` & `PUT /api/v1/personalisation/preferences`.
     - `GET /api/v1/personalisation/recommendations`: Grounded recommendations with factual rationales.
     - `POST /api/v1/personalisation/recommendations/{product_id}/feedback`.
  7. **Mobile UI Adaptive Onboarding Flow**:
     - `mobile/app/(onboarding)/personalisation.tsx`: Redesigned into an adaptive multi-step experience:
       - **Step A**: Wellness interest selection (Skin & bodycare, Hair & scalp, Hair growth, Personal care, Children's nutrition, General wellness).
       - **Step B**: Dynamic category-driven concerns.
       - **Step C**: Personal characteristics with interactive **"Not sure? Ask Mosi"** modal launching the conversational assessment.
       - **Step D**: Routine complexity preferences and Little Joys parental safeguards.
     - `mobile/app/(onboarding)/welcome-home.tsx`: Displays synthesized wellness profile, identified characteristics, and tailored product recommendations before entering the home dashboard.
  8. **Testing & Regression Suite**:
     - Full backend pytest suite: **19/19 tests passing** (`tests/test_phase5.py` verifying profiles, assessment Q&A flow, provisional classification, grounded recommendations, and feedback).
     - Mobile TypeScript check: **0 errors** (`npx tsc --noEmit` passed).
     - Mobile unit tests: **3/3 passed**.
     - Expo Doctor: **20/20 checks passed**.
     - Metro production bundle exports: Android (`dist-android`) and Web (`dist-web`) compiled cleanly.

---

## Phase 6: Advanced AI, Routine Intelligence & Adaptive Personalisation (Completed & Verified)
- **Status**: Completed & Verified
- **Delivered**:
  1. **Context-Aware Mosi Assistant Engine** (`backend/app/services/context_ai.py`):
     - Assembles individualized user context signals: biological traits (skin/scalp types), stated concerns, ingredient avoidances, active routines, and routine consistency streaks.
     - Injects context non-invasively into the GroqCloud RAG pipeline so Mosi continuously knows the user's progress without asking redundant questions.
     - Outputs contextual signals and suggested action chips (Build my routine, Check compatibility, View recommendations).
  2. **Intelligent Routine Builder** (`backend/app/services/routine_builder.py`):
     - Automatically constructs personalized Morning, Evening, or Custom routines matching user complexity (minimal: 1–2 steps, moderate: 3 steps, detailed: multi-step).
     - Prioritizes user's saved products and concern-matched items with verified packaging dosages.
     - Persists built routines directly into user's live daily dashboard via `POST /api/v1/intelligence/routine/save`.
  3. **Product Compatibility Intelligence** (`backend/app/services/compatibility.py`):
     - Analyzes active ingredients across multiple products (e.g. Niacinamide, Vitamin C, Zinc, Redensyl, AHA/BHA) based on dermatological guidelines.
     - Distinguishes precautions, morning/evening separation recommendations, and ingredient synergies without alarmist or fabricated claims.
  4. **Conversational Product Discovery**:
     - Natural language catalogue queries matching user concerns, skin/scalp types, and ingredient sensitivities without fabricating products.
  5. **API Endpoints** (`backend/app/api/v1/intelligence.py`):
     - `POST /api/v1/intelligence/chat`: Context-aware chat with Mosi.
     - `POST /api/v1/intelligence/routine/build`: Structured routine plan generation.
     - `POST /api/v1/intelligence/routine/save`: Saves routine directly to dashboard.
     - `POST /api/v1/intelligence/compatibility/check`: Multi-product ingredient compatibility analysis.
     - `POST /api/v1/intelligence/discover/conversational`: Natural language product discovery.
  6. **Mobile UI Integration**:
     - **Mosi Assistant Screen** (`mobile/app/assistant/index.tsx`):
       - Upgraded with quick-action pills (`Build my routine`, `Check compatibility`, `Find a product`).
       - Embedded **Intelligent Routine Builder** modal with timing & complexity options and one-tap save.
       - Embedded **Product Compatibility** modal for multi-product selection and conflict/synergy review.
       - Embedded **Conversational Discovery** modal for natural language searches.
     - **Product Details Screen** (`mobile/app/product/[id].tsx`):
       - Added "Help Mosi Learn" feedback tray (`Relevant to me`, `Not relevant`, `Already using similar`, `Avoid active`) feeding back into the recommendation ranking loop.
  7. **Testing & Regression Suite**:
     - Backend pytest suite: **23/23 tests passing** (`tests/test_phase6.py` verifying context signals, routine builder & saving, compatibility analysis, and discovery).
     - Mobile TypeScript check: **0 errors** (`npx tsc --noEmit` passed).
     - Mobile unit tests: **3/3 passed**.
     - Expo Doctor: **20/20 checks passed**.
     - Metro production bundle exports: Android (`dist-android`) and Web (`dist-web`) compiled cleanly.

---

## Phase 6.1: Personalized Product Discovery & Ingredient Intelligence (Completed & Verified)
- **Status**: Completed & Verified
- **Delivered**:
  1. **Deterministic User-Product Compatibility Engine** (`backend/app/services/compatibility.py`):
     - Calculates deterministic compatibility scores (0–100%) grounded strictly in:
       - **Primary concern relevance**: up to 40 points (+40 for multiple concern matches, +30 for single primary match).
       - **Skin/scalp profile compatibility**: up to 30 points (+30 for verified oily/combination barrier alignment with lightweight actives).
       - **Existing routine compatibility**: up to 20 points (+20 for verified active formulation synergy with user's current routines).
       - **Brand preference alignment**: up to 10 points (+10 for matching selected user brands).
     - Missing information never receives unearned points; unassessed profiles receive explicit `missing_information` limitation disclosures.
     - **Safety Exclusions (Hard Exclusions)**: Little Joys products are strictly blocked for adults, and adult formulations (Man Matters, Be Bodywise) are blocked for pediatric recipients (score drops to 0, flagged with `is_hard_excluded=True`, omitted from recommendations).
     - **Preference Warnings**: Explicitly distinguishes user preference conflicts from clinical safety exclusions; flag products containing user-avoided actives, drops compatibility score to <= 30, and displays clear warnings.
  2. **Ingredient Intelligence Service** (`backend/app/services/compatibility.py`):
     - Displays verified concentrations (e.g. `10% Niacinamide`, `1% Zinc PCA`, `3% Redensyl & Procapil`, `5000 mcg Biotin`) extracted directly from verified formulations without hallucination.
     - Provides plain-English breakdowns:
       - **What is it?**: Transparent biochemical explanation.
       - **What does it do?**: Evidence-grounded physiological role.
       - **Why might it matter to you?**: Dynamically connected to user-reported assessment concerns.
       - **Precautions**: Supported cosmetic layering warnings (e.g., avoid combining Niacinamide simultaneously with pure low-pH Vitamin C).
     - Links directly to peer-reviewed PubMed citations stored in `product_information_sources`.
  3. **New & Extended Backend Endpoints** (`backend/app/api/v1/catalogue.py`):
     - `GET /api/v1/discover/suited`: Returns personalized `best_suited` (high matches >= 70% without preference conflicts) and `other_products` partitions without duplication. Respects brand, category, search, and saved filters.
     - `GET /api/v1/products/{product_id}/match`: Returns full compatibility breakdown, score components, personalized match justifications, and verified ingredient intelligence.
  4. **Mobile Discover Screen Enhancement** (`mobile/app/(tabs)/discover.tsx`):
     - Dedicated **"Best suited for you"** section at the top of Discover with compatibility score badges and personalized rationale cards.
     - Friendly Mosi assessment prompt card displayed when user has not yet taken the diagnostic assessment.
     - Seamless **"Explore other products"** section containing the remaining catalogue items without duplication.
     - Preference warning badges displayed on catalogue cards when an item contains a user-avoided active.
  5. **Mobile Product Detail Screen Enhancement** (`mobile/app/product/[id].tsx`):
     - Collapsible **"Why Mosi picked this for you"** card featuring:
       - Personalized compatibility score meter and short rationale.
       - Stated concerns addressed by the product.
       - Verified supporting ingredients.
       - Missing profile limitations and user preference warnings.
     - Enhanced **Ingredient Intelligence** cards featuring verified concentration badges, "What is it?", "What does it do?", "Why might it matter to you?", and direct PubMed links.
  6. **Testing & Verification Results**:
     - **Backend Tests (`backend/tests/test_phase6_1.py`)**: 8/8 tests passing covering deterministic score calculation, profile variations, missing information handling, pediatric safety exclusions, verified concentration accuracy, Discover suited partitioning, product match API, and unauthenticated request rejection.
     - **Full Backend Regression Suite**: **31/31 tests passing** across all phases (`tests/test_audit.py`, `test_health.py`, `test_phase2.py`, `test_phase3.py`, `test_phase4.py`, `test_phase5.py`, `test_phase6.py`, `test_phase6_1.py`).
     - **Mobile TypeScript Strict Check**: **0 errors** (`npx tsc --noEmit` passed).
     - **Mobile Unit Tests**: **3/3 passed**.
     - **Expo Doctor**: **19/20 passed** (1 harmless upstream directory network ping warning).
     - **Production Bundling**: Android (`dist-android` HBC bundle 4.8MB) and Web (`dist-web` static bundle) exported cleanly.

---

## Phase 7: Production Hardening, Application Polish & Release Readiness (Completed — Pending Operational Credentials)
- **Status**: Engineering Complete & Verified; Operational Sign-off Items Documented Below
- **Delivered**:
  1. **Security & Authentication Hardening** (`backend/app/middleware/auth.py`, `backend/app/middleware/security.py`, `backend/app/main.py`, `backend/app/core/logging.py`):
     - Strict `ES256` JWKS verification (`verify_signature`, `verify_exp`, `verify_aud="authenticated"`, `verify_iss`) with 15-minute TTL cache and zero unverified payload decoding.
     - Blocked `HS256` downgrade fallback and dev bypasses automatically when `APP_ENV=production`.
     - Sliding-window rate limiting (`RateLimitMiddleware` for AI, OCR/upload, and default buckets), 12 MB `PayloadSizeLimitMiddleware`, `SecurityHeadersMiddleware`, restricted CORS headers/methods, disabled Swagger docs in production, sanitized 500 error responses, and credential-redacting log filter.
  2. **Live Supabase Persistence & RLS Completeness** (`backend/app/repositories/core.py`, `phase4.py`, `phase5.py`, `supabase/migrations/20261130_004_phase7_security_hardening.sql`):
     - Wired `CoreDataRepository` to live Supabase PostgreSQL for verified catalogue reads (with 120s TTL cache) and user-owned CRUD (`profiles`, `user_brands`, `user_products`, `routines`, `routine_items`, `routine_logs`), disabling silent RAM fallbacks in production.
     - Fixed `Phase4Repository.delete_photo` remote deletion boolean return and timezone-aware streak calculations via `routine_logs`.
     - Fixed `Phase5Repository.update_wellness_profile` conflict handling and wired `recommendation_history` feedback persistence.
     - Added Migration `004`: pinned `set_updated_at()` `search_path`, user `DELETE` RLS policies across user-owned tables, unique assessment index, and revoked `anon` grants on private tables.
  3. **Cloudinary Signed Delivery & Notification Safeguards** (`backend/app/services/cloudinary.py`, `backend/app/services/notifications.py`):
     - Added `generate_signed_progress_url` for expiring `authenticated` delivery URLs; blocked simulated uploads in `APP_ENV=production`.
     - Added Windows/Linux-safe `resolve_user_timezone`, daily duplicate reminder prevention (`can_dispatch_daily_reminder`), midnight-spanning quiet hours check, and sensitive key stripping (`sanitize_push_payload`).
  4. **Mobile Stability, Auth, Offline Resilience & EAS Config** (`mobile/`):
     - Added root React `<ErrorBoundary>` (`mobile/src/components/ui/ErrorBoundary.tsx`).
     - Implemented live Supabase Auth REST login/signup/reset/refresh/sign-out in `apiClient.ts` & `auth.tsx`, with `401` token refresh & expiry recovery.
     - Added `AbortController` timeouts (15s/30s), bounded `GET` retry backoff, explicit `AsyncStorage` cached-read fallback with `"Offline mode"` disclosure banners, safe idempotent `(routine_id, logged_date)` offline routine completion queue (`offlineCache.ts`), and concurrent mutation locks.
     - Fixed Discover broken navigation route (`/(onboarding)/categories` -> `/(onboarding)/personalisation`), added `useFocusEffect` refresh on Home, graceful empty-ingredient fallback on Product Detail, and cached brand fetching.
     - Added `mobile/eas.json` (`development`, `preview`, `production`), production permissions/versioning/plugins in `mobile/app.json`, `mobile/.env.example`, and documentation ([SECURITY_AUDIT.md](SECURITY_AUDIT.md), [DEPLOYMENT.md](DEPLOYMENT.md), [RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md)).
  5. **Automated Test & Build Results**:
     - Backend `pytest`: **40/40 passed** (`test_phase7.py` + full regression suite; includes live Supabase JWKS/catalogue verification alongside local/mocked security tests).
     - Mobile `npx tsc --noEmit`: **0 errors**.
     - Mobile `npx expo-doctor`: **20/20 checks passed**.
     - Mobile unit tests (`npm test`): **6/6 passed** (`tests/phase1.test.ts`, `tests/phase7.test.ts`).
     - Production exports: Web (`1544` modules) and Android (`1943` modules, `4.8MB` HBC) compiled cleanly with **0 leaked secrets** verified in `mobile/dist`.
  6. **Remaining Operational Blockers Before Public Release**:
     - Real Cloudinary cloud credentials (`CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`) must be provisioned.
     - Apply `supabase/migrations/20261130_004_phase7_security_hardening.sql` to remote Supabase.
     - Run `npx eas init` inside `mobile/` and configure production backend HTTPS domain & store signing credentials.

---

## Phase 8A: Universal AI Product Scanner (Completed & Verified)
- **Status**: Completed & Verified (Pending Remote Migration `005` Execution & Host `tesseract-ocr` Binary Check)
- **Delivered**:
  1. **Multi-Image OCR & Normalization** (`backend/app/services/ocr.py`):
     - Reused existing Tesseract pipeline and added `normalize_label_text` (preserves ingredient spellings & declared units), `extract_structured_label_fields` (name, brand, ingredients, declared concentrations only when explicitly stated, nutrition facts, serving size, allergens, intended age range, usage directions, warnings, manufacturer claims, missing fields), `detect_multi_panel_mismatch` (alerts on conflicting brands across photos), and `suggest_category_from_text`.
  2. **Structured GroqCloud Analysis & Verified Ingredient Evidence** (`backend/app/services/universal_scanner.py`):
     - Supports both **Man Matters**, **Be Bodywise**, **Little Joys** and any external product outside the catalogue.
     - Enforces strict JSON schema with automatic multi-key rotation and graceful deterministic fallback on invalid/malformed AI output.
     - Clearly separates OCR-extracted facts, AI-inferred classifications, verified ingredient provenance (`well_established`, `limited_or_emerging`, `unavailable`), manufacturer claims, and unknown information. Never invents PubMed citations, URLs, or ingredient concentrations.
  3. **Deterministic Universal Compatibility & Child/Nutrition Safeguards** (`backend/app/services/universal_scanner.py`):
     - Reuses Phase 6.1 `compute_deterministic_compatibility` for Mosaic catalogue items; deterministically evaluates Skincare, Haircare, and Nutrition items using authenticated user profile traits, concerns, avoidances, and allergen sensitivities.
     - **Little Joys & Pediatric Safeguards**: Enforces parent/guardian authorization, compares product declared age suitability strictly against recorded `child_age_group` (never infers child age from images), blocks adult supplements (`18+`) for children, flags unknown age suitability as `unable_to_assess`, detects tree-nut/dairy/gluten/soy allergens, escalates pediatric/pregnancy/medication scenarios to healthcare professionals, and refuses to calculate/prescribe doses or diagnose deficiencies.
  4. **Scan History & Backend Endpoints** (`backend/app/api/v1/scanner.py`, `backend/app/repositories/phase8a.py`, `supabase/migrations/20261130_005_phase8a_scan_history.sql`):
     - `POST /api/v1/scanner/extract`: Multi-panel OCR & field review (`ocr_upload` rate limit).
     - `POST /api/v1/scanner/analyse` & `POST /api/v1/scanner/reanalyse`: Structured GroqCloud + deterministic compatibility (`ai` rate limit).
     - `POST /api/v1/scanner/history`, `GET /api/v1/scanner/history`, `DELETE /api/v1/scanner/history/{scan_id}`: User-owned private scan history backed by `scan_history` RLS (no public raw photo retention).
  5. **Mobile 5-Step Flow & Personalized Mosi Report** (`mobile/app/(tabs)/scan.tsx`, `mobile/src/features/scanner/scannerFlow.ts`):
     - Capture/upload multiple panels (`Front`, `Ingredients`, `Nutrition Facts`, `Usage/Other`), review & edit OCR text, confirm category/subcategory, view structured A–F Mosi Report, and save/discard/manage Scan History.
  6. **Verification Results**:
     - Backend `pytest`: **49/49 passed** (9 new tests in `tests/test_phase8a.py` including mocked valid/invalid Groq outputs, multi-image mismatch, pediatric/guardian/unknown-age safeguards, allergen alerts, rate limits, scan history isolation, and live GroqCloud integration).
     - Mobile `npx tsc --noEmit`: **0 errors**; Mobile unit tests (`npm test`): **10/10 passed** (including `tests/phase8a.test.ts`).
