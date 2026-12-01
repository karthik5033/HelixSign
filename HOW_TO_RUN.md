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
