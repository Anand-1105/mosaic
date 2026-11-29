# Mosaic SmartCare — Architecture

## Overview

Mosaic SmartCare is a unified digital wellness companion for customers of **Man Matters**, **Be Bodywise**, and **Little Joys**.

## Monorepo Layout

- `mobile/`: Expo (SDK 58) + React Native + TypeScript (strict) + Expo Router mobile application.
- `backend/`: Python FastAPI REST API orchestrating authentication checks, Supabase queries, GroqCloud RAG AI, Tesseract OCR, Cloudinary signed uploads, and Expo Push Notifications.
- `supabase/`: PostgreSQL migrations, Row Level Security (RLS) policies, and verified product seed data.
- `docs/`: Architecture, API contracts, database schema, and environment setup guides.

## Mobile Architecture (`mobile/`)

- **Routing (`mobile/app/`)**: Expo Router file-based navigation with `(onboarding)`, `(auth)`, `(tabs)`, and stack/modal groups (`assistant`, `product`, `routine`, `gallery`, `settings`).
- **Theme Engine (`mobile/src/theme/`)**: Token-driven central `ThemeProvider` supporting four palettes (`warmth`, `monochrome`, `sage`, `midnight`), system light/dark fallback without overriding explicit user selection, AsyncStorage persistence, and backend sync hooks.
- **Onboarding Editorial Tokens**: Dedicated high-contrast black-and-white editorial tokens for the 9-screen onboarding flow, transitioning cleanly into the selected palette.
- **Mascot (`mobile/src/components/mosi/`)**: Reusable `<Mosi />` component supporting 10 expressive states (`idle`, `greeting`, `waving`, `thinking`, `listening`, `responding`, `celebrating`, `scanning`, `confused`, `encouraging`) with an explicit Rive asset adapter interface and an animated Reanimated + SVG fallback implementation.
- **Signature Liquid Transition (`mobile/src/animations/LiquidTransition.tsx`)**: Reusable Reanimated + SVG organic morphing bubble transition (700–1000 ms) with staggered text entry (300–450 ms) and full reduced-motion accessibility support.

## Security Boundaries

- Mobile client holds only public Supabase URL/Anon key (in Phase 2+) and communicates with FastAPI using user JWT tokens.
- GroqCloud API key, Supabase Service Role key, and Cloudinary API secret live strictly in `backend/.env` and are never bundled into `mobile/`.
