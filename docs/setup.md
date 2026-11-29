# Mosaic SmartCare — Setup Guide

## Prerequisites

- Node.js 22+ & npm 11+
- Python 3.13+ & pip / uv
- Expo Go or Android/iOS development build
- Tesseract OCR binary (required in Phase 3 for backend OCR)

## 1. Backend Setup (`backend/`)

```bash
cd backend
python -m venv .venv
# Windows PowerShell:
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

Run backend tests:

```bash
cd backend
pytest
```

## 2. Mobile Setup (`mobile/`)

```bash
cd mobile
npm install
npx expo start
```

Typecheck and run mobile unit tests:

```bash
cd mobile
npx tsc --noEmit
npm test
```

## 3. Environment Variables (Phase 2+)

See `backend/.env.example` for required keys (`SUPABASE_*`, `GROQ_API_KEY`, `CLOUDINARY_*`).
