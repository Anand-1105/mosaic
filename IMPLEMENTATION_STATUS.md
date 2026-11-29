# Mosaic SmartCare — Implementation Status

## Phase 1: Project Foundation (Completed & Verified)
- **Status**: Completed
- **Delivered**:
  - Expo SDK 58 mobile app with TypeScript strict mode, Expo Router file-based routing.
  - Token-driven central theme engine with 4 palettes (Warmth, Monochrome, Sage, Midnight) and dedicated editorial onboarding tokens.
  - Reusable `<Mosi />` mascot supporting 10 behavioral states (idle, greeting, waving, thinking, listening, responding, celebrating, scanning, confused, encouraging) with Rive contract and Reanimated + SVG vector implementation.
  - Signature Mosi Liquid Transition with organic Catmull-Rom cubic Bezier bubble expansion and staggered text entrance.
  - 9-screen onboarding flow with theme preview, brand selection (Man Matters, Be Bodywise, Little Joys), parent/guardian safeguard flow for Little Joys, and persistent storage.
  - FastAPI modular backend skeleton with health endpoints, CORS, config validation, and pytest test suite.
  - 20/20 Expo Doctor checks passed; Android & Web Metro bundling verified.

---

## Phase 2: Core Mobile Application & Supabase Persistence (In Progress)
- **Status**: In Progress
- **Scope**:
  1. Supabase database migrations (`supabase/migrations/20261129_001_phase2_core_schema.sql`):
     - Tables: `profiles`, `brands`, `products`, `product_ingredients`, `product_information_sources`, `user_brands`, `user_products` (saved products), `routines`, `routine_items`, `routine_logs`.
     - Constraints, UUIDs, foreign keys, cascade deletes, updated_at triggers, and performance indexes.
     - Row Level Security (RLS) on all user-owned tables (`profiles`, `user_brands`, `user_products`, `routines`, `routine_items`, `routine_logs`) strictly enforcing `auth.uid() = user_id`.
     - Read-only public RLS policies for verified `brands`, `products`, `product_ingredients`, `product_information_sources`.
  2. Verified Brand & Product Catalogue Seed:
     - Verified catalogue data for **Man Matters**, **Be Bodywise**, and **Little Joys** with exact ingredients, usage instructions, precautions, and verified source references (clinical studies/formulation sheets).
  3. FastAPI Backend Implementation:
     - Supabase JWT authentication dependency (`get_current_user`) verifying Supabase access tokens and extracting user UID.
     - `/api/v1/auth`: Profile session bootstrap, user status.
     - `/api/v1/profiles`: Profile fetch, update (display name, avatar, wellness preferences), theme sync.
     - `/api/v1/brands`: List active brands.
     - `/api/v1/products`: Filter by brand, concern, category, search queries, get single product details with ingredients and verified sources.
     - `/api/v1/products/{id}/save`: Save / unsave products per user.
     - `/api/v1/routines`: Routine CRUD (create, read, update, delete, toggle active) with associated products, scheduled times, and frequencies.
     - `/api/v1/routine-logs`: Mark complete, skip with optional reason, fetch routine execution history.
  4. Mobile Application Integration:
     - Supabase JS client and authenticated API client layer with automatic JWT token attachment.
     - Discover screen: Brand tabs (All, Man Matters, Be Bodywise, Little Joys), category filters, live debounced search, product cards, bookmark/save toggle.
     - Product Detail screen (`mobile/app/product/[id].tsx`): Verified ingredient breakdown, directions for use, precautions, verified source citations, save button, and add-to-routine action.
     - Routine Management screens:
       - Routine creation/edit modal (`mobile/app/routine/new.tsx`, `mobile/app/routine/[id].tsx`).
       - Routine item selection, frequency selector, reminder time picker, active toggle.
     - Home Dashboard integration:
       - Displays actual user routines, today's completion status, quick check-off / skip actions, streak counter, and brand recommendations.
     - Profile & Appearance:
       - Live theme switching with instant persistence to AsyncStorage and remote profile sync to Supabase/FastAPI.
- **Outstanding Credentials (documented in `.env.example`)**:
  - `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` / `SUPABASE_ANON_KEY`
  - In local development without remote Supabase credentials, backend includes mockable DB repository fallback that implements the exact same database contract for headless testing and zero-crash operation.

---

## Phase 3: AI Wellness Assistant & Tesseract OCR (Pending)
- Not started.

---

## Phase 4: Personalisation, Cloudinary Gallery, Streaks & Notifications (Pending)
- Not started.

---

## Phase 5: Polish & Release (Pending)
- Not started.
