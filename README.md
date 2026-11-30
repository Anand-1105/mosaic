# Mosaic SmartCare

Unified digital wellness companion for **Man Matters**, **Be Bodywise**, and **Little Joys**, featuring the **Mosi** AI mascot, adaptive personalisation, routine streak tracking, private progress gallery, and evidence-grounded product intelligence.

## Repository Structure

- `mobile/` — Expo (SDK 58) + React Native + TypeScript + Expo Router mobile app (`eas.json` configured for `development`, `preview`, and `production`)
- `backend/` — Python 3.11 + FastAPI modular REST API (ES256 JWKS auth, rate limiting, GroqCloud RAG, Tesseract OCR, Cloudinary signed media)
- `supabase/` — PostgreSQL migrations (`001`–`004`), strict RLS policies, and verified brand/product seed data
- `docs/` — Architecture, API contracts, database schema, and setup documentation

## Documentation Index

- **Setup & Deployment**: [DEPLOYMENT.md](DEPLOYMENT.md) & [docs/setup.md](docs/setup.md)
- **Implementation Tracker**: [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md)
- **Security Audit Report**: [SECURITY_AUDIT.md](SECURITY_AUDIT.md)
- **Production Release Checklist**: [RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md)
- **Architecture & Contracts**: [docs/architecture.md](docs/architecture.md), [docs/api-contracts.md](docs/api-contracts.md), [docs/database-schema.md](docs/database-schema.md)

## Quick Start (Local Development)

### Backend
```bash
cd backend
cp .env.example .env   # populate your local credentials
.venv\Scripts\python -m uvicorn app.main:app --reload --port 8000
```

### Mobile
```bash
cd mobile
cp .env.example .env   # set EXPO_PUBLIC_API_BASE_URL, EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_ANON_KEY
npx expo start
```

### Automated Checks
```bash
# Backend regression suite
cd backend && ..\.venv\Scripts\pytest tests -v

# Mobile strict types, unit tests & doctor
cd mobile && npx tsc --noEmit && npm test && npx expo-doctor
```
