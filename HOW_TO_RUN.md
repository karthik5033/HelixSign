# How to Run HelixSign

Open **3 separate terminals** in the project root (`d:\coding_files\HelixSign`) and run one service in each.

---

## Terminal 1 — ML Service (Port `8000`)

```powershell
cd ml
.\.venv\Scripts\Activate.ps1
uvicorn api.serve:app --host 127.0.0.1 --port 8000 --reload
```

- Swagger Docs: http://127.0.0.1:8000/docs
- Health Check: http://127.0.0.1:8000/health

---

## Terminal 2 — Backend API (Port `3001`)

```powershell
cd backend
npm run dev
```

- Health Check: http://127.0.0.1:3001/api/health

> **Note:** `backend/.env` is already present. If `USE_STUBS=false`, make sure Terminal 1 (ML Service) is running. If `USE_STUBS=true`, the backend runs standalone using deterministic local stubs.

---

## Terminal 3 — Frontend App (Port `3000`)

```powershell
cd frontend
npm run dev
```

- App URL: http://localhost:3000

> If port `3000` gets stuck, run `npm run dev:restart` inside `frontend/`.

---

## First-Time Setup (Only if dependencies are missing)

### ML Python Environment
```powershell
cd ml
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
```

### Backend Dependencies
```powershell
cd backend
npm install
Copy-Item .env.example .env
```

### Frontend Dependencies
```powershell
cd frontend
npm install
```

---

## Tests & Benchmarks

### Backend Tests, Typecheck & Lint
```powershell
cd backend
npm test
npm run typecheck
npm run lint
```

### ML Tests
```powershell
cd ml
.\.venv\Scripts\Activate.ps1
pytest
```

### End-to-End 12 Benchmark Sequences (Requires Backend + ML running)
```powershell
ml\.venv\Scripts\python.exe scripts\test_all_12_benchmarks.py
```

---

## Deploying to Vercel

HelixSign consists of two Next.js apps (`backend/` and `frontend/`) and an optional Python ML microservice (`ml/`). Deploy `backend/` and `frontend/` as **two separate Vercel projects** from this repository:

### 1. Deploy Backend (`backend/`)
- **Root Directory:** `backend`
- **Node.js Version:** `22.x` (pinned via `engines.node` in `backend/package.json` for `node:sqlite`)
- **Environment Variables:**
  - `MASTER_KEY` — 64-character hex secret (e.g., `openssl rand -hex 32`)
  - `USE_STUBS` — `true` (default on Vercel when `ML_SERVICE_URL` is unset; runs deterministic local TypeScript stubs)
  - `ML_SERVICE_URL` *(optional)* — URL of a separately hosted `ml/` FastAPI service (e.g., Railway/Render/Fly) if not using stubs
  - `ALLOWED_ORIGINS` *(optional)* — comma-separated frontend URLs (defaults to `*` on Vercel)
- **Note on SQLite:** On Vercel, the backend automatically uses `/tmp/helixsign.db` (seeded from `data/helixsign.db` on cold start) with an in-memory fallback. Data in `/tmp` is ephemeral across serverless cold starts.

### 2. Deploy Frontend (`frontend/`)
- **Root Directory:** `frontend`
- **Node.js Version:** `22.x`
- **Environment Variables (set before building):**
  - `BACKEND_API_URL` — your deployed backend URL (e.g., `https://helixsign-backend.vercel.app`)
  - `ML_SERVICE_URL` *(optional)* — your deployed ML service URL if using one
