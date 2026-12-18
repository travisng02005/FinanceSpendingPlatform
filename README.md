# Spendwise: Finance Spending Platform

Track expenses, analyze spending habits, forecast future expenses, and get budgeting recommendations.

```
client/  React + TypeScript (Vite, Recharts)   :5173   dashboard UI
server/  Express + Node (TypeScript)           :4000   REST API, JWT auth, Postgres
ml/      Python (FastAPI, NumPy, PyTorch, TF)  :8000   categorization, patterns, forecasts, anomalies, recommendations
db/      schema.sql                                    PostgreSQL schema
```

Request flow: **client → `/api/*` (Vite proxy) → Express → Postgres**. For analytics, Express loads the user's
transactions and POSTs them to the ML service.

## Quick start

Requirements: Node 20+ and Python 3.11+. Docker is optional (only needed for a real Postgres).

```bash
# 1. JS deps
npm run install:all

# 2. Python deps
cd ml && python3 -m venv .venv && .venv/bin/pip install -r requirements.txt && cd ..
#   (tensorflow is only needed for training/compare_forecasters.py: drop it from requirements if install is slow)

# 3. Run each in its own terminal
npm run dev:ml       # http://localhost:8000/docs  (interactive API docs)
npm run dev:server   # http://localhost:4000/api/health
npm run dev:client   # http://localhost:5173
```

Sign in with the prefilled demo account **demo@example.com / demo1234**.

### Database modes

- **No `DATABASE_URL` (default):** the server runs [pg-mem](https://github.com/oguimbal/pg-mem), an in-memory
  Postgres emulator, loads `db/schema.sql`, and seeds 9 months of demo data. Data resets on restart. No setup needed.
- **Real Postgres:** `docker compose up -d`, then `cp .env.example server/.env` (it sets `DATABASE_URL`). The schema
  is applied automatically on first boot. You'll need to register a user, because seeding only runs in pg-mem mode.

## Feature map

| Feature | Where |
|---|---|
| Auth (register/login, JWT) | `server/src/routes/auth.ts`, `server/src/middleware/auth.ts`, `client/src/context/AuthContext.tsx` |
| Transactions & budgets CRUD | `server/src/routes/transactions.ts`, `server/src/routes/budgets.ts` |
| ML expense categorization (PyTorch) | `ml/app/models/classifier.py`, trained by `ml/training/train_classifier.py` |
| Spending pattern recognition (NumPy) | `ml/app/analysis/patterns.py` |
| Monthly forecasting (NumPy baseline) | `ml/app/models/forecaster.py` |
| Forecast model comparison (TensorFlow) | `ml/app/models/forecaster_tf.py`, `ml/training/compare_forecasters.py` |
| Anomaly detection | `ml/app/analysis/anomaly.py` (robust median/MAD z-score per category) |
| Budget recommendations | `ml/app/analysis/recommendations.py` (rule-based for now) |
| Dashboard & charts | `client/src/pages/Dashboard.tsx`, `client/src/components/` |

## API

| Method | Path | Notes |
|---|---|---|
| POST | `/api/auth/register` | `{ name, email, password }` |
| POST | `/api/auth/login` | `{ email, password }` → `{ token, user }` |
| GET | `/api/auth/me` | |
| GET/POST | `/api/transactions` | GET takes the scope params below. POST without `category` → ML classifier picks one |
| GET | `/api/transactions/summary` | Total, count, average per month and per-category totals for a scope |
| GET | `/api/transactions/facets` | Accounts, categories and date span across all of the user's data (filter options) |
| POST | `/api/transactions/import?filename=` | Body: a Chase or Capital One CSV export (`Content-Type: text/csv`). Keeps spending only, skips duplicates, labels rows with their account (e.g. "Chase checking ••3298", digits from the file name). Checking rows use the purchase date from the description; Zelle, Venmo and Fidelity contributions go to `Transfers` |
| DELETE | `/api/transactions/:id` | |
| GET/PUT | `/api/budgets` | |
| GET | `/api/insights/patterns` \| `forecast?months=3` \| `anomalies` \| `recommendations` | proxied to ML service; take the scope params (forecast ignores `from`/`to` to keep full history) |

All routes except register/login need `Authorization: Bearer <token>`.

**Scope params** (`server/src/services/transactions.ts`): `from=YYYY-MM-DD`, `to=YYYY-MM-DD`, `account=` and `category=`,
each repeatable. Missing means no limit, except categories: without a `category` param, insights and summaries leave out
`Transfers` (listings include it). An empty `category=` matches nothing.

## Tests & checks

```bash
cd ml && .venv/bin/python -m pytest          # ML service tests
cd server && npm run typecheck
cd client && npm run typecheck
```

## Suggested next steps / work split

**Person A: product & full stack (server + client)**
- [ ] Transactions page with filters, editing, and category correction (store corrections as labelled training data)
- [x] CSV / bank-export import endpoint (Chase and Capital One: `server/src/services/bankCsv.ts`)
- [ ] Budget editor UI (the `PUT /api/budgets` endpoint already exists)
- [ ] Migrations tool (e.g. node-pg-migrate) instead of a single `schema.sql`
- [ ] Refresh tokens / httpOnly cookies, rate limiting on auth
- [ ] Server tests (supertest + pg-mem)

**Person B: data & ML (ml/)**
- [ ] Train the classifier on real labelled data (export user corrections → `train_classifier.py --csv`)
- [ ] Per-category and seasonal forecasts; run `compare_forecasters.py` on real series and pick a winner
- [ ] Persist anomaly flags back to `transactions.is_anomaly`; add user feedback ("this is fine")
- [ ] Upgrade recommendations: feed the computed stats to an LLM to write personalised advice
- [ ] Model versioning in `ml/artifacts/`, plus an evaluation script with accuracy/MAE reported over time

**Shared contract:** the JSON shapes in `ml/app/schemas.py` ⇄ `server/src/services/mlClient.ts` ⇄ `client/src/api/client.ts`.
Change all three together.
