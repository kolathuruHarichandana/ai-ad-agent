# AdCraft AI

Writes ad copy, makes image and video ads, reviews them with AI and waits for your approval.
FastAPI backend, React frontend, Supabase for login, data and files.

## Set up
1. Copy `.env.example` to `.env` and fill it in. The frontend's settings are at the bottom of that file and go in `adcraft-frontend/.env`.
2. Follow [supabase/README.md](supabase/README.md).
3. Backend (Python 3.12): `python -m venv venv`, then `venv/Scripts/python -m pip install -r requirements-dev.txt`
4. Frontend: `cd adcraft-frontend`, then `npm install`

## Run
- Backend: `venv/Scripts/python -m uvicorn api:app --port 8000`
- Frontend: `cd adcraft-frontend`, then `npm run dev`

Run one backend process: video jobs are kept in its memory.

## Test
- Backend: `venv/Scripts/python -m pytest`
- Frontend and database: `cd adcraft-frontend`, then `npm test`

The tests need no keys and never touch your Supabase project or the AI services.
