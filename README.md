<div align="center">

# 🗄️ SchemaForge v2

**A Figma-style visual database designer for PostgreSQL — with an AI architect you can talk to.**

Design tables by dragging. Draw relationships with your mouse. Describe your idea in plain
English and let AI build the schema. Then push everything to your PostgreSQL server with
**one click**.

React 19 + TypeScript frontend · **Python FastAPI backend** · 53 backend tests · 10 Playwright E2E tests

[Features](#-features) · [Quick Start](#-quick-start) · [How It Works](#-how-it-works) · [Architecture](#-architecture) · [Testing](#-testing)

</div>

---

## ✨ Features

### 🖱️ Visual ERD Canvas
- **Drag & drop tables** on an infinite canvas (pan, zoom, minimap)
- **Draw relationships with your mouse** — grab a column's handle, drop it on another table's column, done
- **Smart relationship detection**:
  - Column → PK → creates a standard foreign key
  - PK → PK → automatically generates a **junction table** for many-to-many
- Click any edge to edit `ON DELETE` / `ON UPDATE` rules or delete it
- Deleting a line actually removes the FK from your schema — visuals never lie

### 🤖 SQLTRONE — Your AI Database Architect
- **Built for non-technical users**: just say *"build me an e-commerce database"* and get complete tables, foreign keys, indexes and junction tables
- Multi-provider: **Gemini, Claude, OpenAI, OpenRouter, NVIDIA NIM** — normalized into one streaming protocol by the Python backend
- Streams answers live (Server-Sent Events) with token usage & cost per message
- Attach PDF / DOCX / CSV / SQL files as context — parsed server-side by FastAPI
- The AI **never touches your database directly** — it emits reviewable action cards:
  - Apply actions one-by-one, all at once, or dismiss them
  - Nothing happens without your approval

### ⚡ One-Click Smart Deploy
- A floating **⚡ Build** button appears whenever the AI has pending actions — click it to apply everything
- **Apply Everything to Database** runs the full pipeline:

```
draft schema → generated DDL → transactional deploy → re-introspect → ERD synced
```

- **Idempotent DDL** — safe to re-run, never fails with "constraint already exists"
- **Transactional** — all statements succeed or nothing changes

### 🛠️ Full Toolbox
- **Query Editor** — Monaco-powered SQL editor with formatting and `Ctrl+Enter` to run
- **Code View** — live DDL preview of your draft schema
- **Import SQL** — paste any script, execute it, watch the ERD update itself
- **Version History** — every change snapshotted; compare any two versions side-by-side and revert
- **Two-way sync** — connect to an existing database and SchemaForge introspects it into a fully editable diagram
- **Offline mode** — design first, connect later
- Dark / light / system themes

---

## 🚀 Quick Start

**Requirements:** Node 18+, Python 3.12+, and optionally PostgreSQL.

```bash
git clone https://github.com/abdelrhmanHasaan/SchemaForge.v2.git
cd SchemaForge.v2

# 1. Frontend deps
npm install

# 2. Python backend (virtual environment)
python -m venv .venv
.venv\Scripts\python -m pip install -r backend\requirements.txt      # Windows
# source .venv/bin/activate && pip install -r backend/requirements.txt  # Linux/macOS
```

### Development (two processes, one command)

```bash
npm run dev
```

This starts both:
- **FastAPI backend** on `http://127.0.0.1:8000` (auto-reload)
- **Vite dev server** on `http://localhost:3000` — `/api/*` is proxied to the backend

Open **http://localhost:3000**, then:

1. **Connect your PostgreSQL** — use *Quick Start* for localhost, paste a connection string for cloud DBs (Neon, Supabase, Render…), or choose *Start offline* to just design.
2. **Pick an AI provider** in ⚙️ Settings and add your API key.
3. Start building — visually, conversationally, or both at once.

> 💡 No database handy? Hit **Start offline** — everything works except live queries & deploys.

### Production

```bash
npm run build        # builds the React SPA into dist/
npm start            # FastAPI serves dist/ + API on one port (:8000)
```

---

## 🧭 How It Works

```
   YOU ──► drag tables ──► draw connections ──┐
                                              ├──► Draft Schema (single source of truth)
   YOU ──► talk to SQLTRONE ──► review cards ─┘            │
                                                           ▼
                                             ⚡ Apply to Database
                                                           │
                                    generate idempotent DDL → BEGIN … COMMIT
                                                           │
                                    re-introspect live DB ◄┘
                                            │
                                   ERD reflects reality
```

The **AI action flow** keeps humans in control:

1. You describe what you want in plain language
2. SQLTRONE replies with an explanation + structured JSON **action cards** (`create_table`, `create_relationship`, `drop_table`, recommendations…)
3. You review — apply individually, apply all, or throw them away
4. One button applies the cards **and** pushes the result to PostgreSQL

---

## 🏗️ Architecture

```
┌──────────────────────────── Browser ────────────────────────────┐
│                                                                 │
│  Header / Sidebar              Views (stay mounted)             │
│   ├─ ERDCanvas (React Flow)    ├─ QueryEditor (Monaco)          │
│   ├─ AIPanel + Build FAB       └─ CodeView (DDL preview)        │
│   └─ Modals                                                     │
│                                                                 │
│  State (Zustand)               Pure logic (lib/)                │
│   ├─ appStore: tables,         ├─ actions/executor.ts           │
│   │  history, connection       ├─ sql/generateSql.ts            │
│   └─ aiAgentStore: chat,       ├─ api.ts (fetch + SSE reader)   │
│      providers, models         ├─ deploy.ts                     │
│                                └─ events.ts                     │
└──────────────────────────────┬──────────────────────────────────┘
                               │ /api/*
┌──────────────────────────────▼──────────────────────────────────┐
│  FastAPI (backend/app/main.py)                                  │
│                                                                 │
│  routes/schema_routes.py  connections/test · schema/introspect  │
│                           schema/deploy (single transaction)    │
│  routes/db_routes.py      db/query (multi-statement safe)       │
│  routes/ai_routes.py      ai/chat SSE · ai/test · ai/models     │
│                           ai/extract-file (PDF/DOCX/text)       │
│                                                                 │
│  db/postgres.py           psycopg3: conninfo builder,           │
│                           introspection, idempotent deploys     │
│  ai/providers.py          httpx adapters: Gemini · Anthropic ·  │
│                           OpenAI-compatible → one event stream  │
│  ai/prompts.py            SQLTRONE persona + live context       │
│  ai/protocol.py           message collapsing · SSE frames ·     │
│                           cost estimation                       │
└──────────────────────────────┬──────────────────────────────────┘
                               │
                        🐘 PostgreSQL
```

### Project Structure

```
├── backend/
│   ├── requirements.txt        # runtime deps
│   ├── requirements-dev.txt    # pytest, respx, playwright
│   ├── run_dev.py              # uvicorn --reload entrypoint
│   ├── run_prod.py             # serves dist/ + API on one port
│   ├── pytest.ini
│   ├── app/
│   │   ├── main.py             # app factory, CORS, SPA static serving
│   │   ├── config.py           # env settings
│   │   ├── schemas.py          # Pydantic request models
│   │   ├── db/postgres.py      # all PostgreSQL access
│   │   ├── ai/
│   │   │   ├── prompts.py      # system instruction builder
│   │   │   ├── protocol.py     # SSE frames, collapsing, cost math
│   │   │   └── providers.py    # per-provider streaming adapters
│   │   └── routes/             # thin HTTP layer
│   └── tests/
│       ├── conftest.py         # fake DB layer, mock transports
│       ├── test_conninfo.py    # libpq quoting / sslmode mapping
│       ├── test_protocol.py    # wire protocol units
│       ├── test_prompts.py
│       ├── test_providers.py   # respx-mocked provider streams
│       ├── test_routes_db.py   # API behavior with fakes
│       ├── test_routes_ai.py   # SSE frames, extraction, models
│       └── test_integration_pg.py  # auto-skips without local PG
├── e2e/
│   ├── conftest.py             # boots full stack on :8014
│   └── test_app.py             # 10 Playwright scenarios
└── src/                        # React frontend (unchanged contract)
```

---

## 🔧 Tech Stack

| Layer | Tech |
|---|---|
| Frontend | React 19, TypeScript, TailwindCSS v4, Zustand, Framer Motion |
| Canvas | [@xyflow/react](https://xyflow.com) (React Flow) |
| Editors | Monaco Editor, sql-formatter |
| Backend | **Python 3.12+, FastAPI, uvicorn, psycopg3** |
| AI providers | httpx streaming adapters — Google Gemini, Anthropic Claude, OpenAI-compatible (OpenRouter, NVIDIA NIM) |
| Testing | pytest (+ respx mocks), Playwright E2E (chromium) |
| Build | Vite |

## 📜 Commands

| Command | What it does |
|---|---|
| `npm run dev` | Vite (:3000) + FastAPI with reload (:8000), `/api` proxied |
| `npm run build` | Build the React SPA into `dist/` |
| `npm start` | Serve built SPA + API from one process (`:8000`) |
| `npm run lint` | TypeScript type-checking |
| `npm run test:api` | Backend pytest suite (unit + mocked API) |
| `pytest e2e -q` | Full-stack Playwright suite (needs `npm run build` first) |

Optional environment variables (`.env`) — API keys are normally configured in-app via Settings:

```
GEMINI_API_KEY=...      # fallback key for the Gemini provider
PORT=8000               # backend port
CORS_ORIGINS=*          # comma-separated allowlist
```

---

## 🧪 Testing

```bash
npm run test:api        # 53 unit/API tests — no network or DB required
pytest e2e -q           # 10 browser tests against the real stack
```

The integration module (`test_integration_pg.py`) auto-detects a local
PostgreSQL and runs a real deploy/introspect round-trip when available;
otherwise it skips cleanly. Provider adapters are tested through
respx-mocked HTTP, so the whole suite runs offline and deterministically.

---

## 🤝 Contributing

Issues and pull requests are welcome! Areas that would love attention:

- Undo/redo keyboard shortcuts on top of version history
- Composite foreign keys in the visual editor
- Migration ledger for destructive changes (drop column, type changes)
- Collaborative multi-cursor editing on shared schemas

## 📝 License

Open-source under the [MIT License](LICENSE).

---

<div align="center">
Made with ❤️ by <strong>Abdelrhman Hassan</strong>
</div>
