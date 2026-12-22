# SchemaForge

**Design a PostgreSQL database visually, describe changes in plain English, and push the result to your server in one click.** It is for people who need a real schema — not a diagram of one — without hand-writing DDL and remembering constraint syntax.

![SchemaForge ERD canvas connected to a live PostgreSQL 16 database](assets/screenshot-erd.png)

A React 19 + TypeScript front end on a Python FastAPI backend, with a live ERD canvas, a Monaco SQL editor, version history, and an AI assistant that proposes schema changes as reviewable action cards. Nothing the AI suggests touches your database until you apply it.

## What it actually does

- **Visual ERD.** Drag tables on an infinite canvas, draw a relationship by dragging a column handle onto another column, edit `ON DELETE` / `ON UPDATE`, and delete an edge to delete the foreign key. Deleting the line changes the schema, it does not just hide the line.
- **Introspection.** Connect to an existing database and it reads `public` back into an editable diagram: columns, types, primary keys, uniques, indexes, foreign keys.
- **One-click deploy.** The draft schema is compiled to idempotent DDL (`CREATE TABLE IF NOT EXISTS`, guarded `ALTER TABLE ... ADD CONSTRAINT`) and applied inside a single transaction. Re-running it is safe. After a successful deploy the ERD is re-read from the database, so what you see is what is stored.
- **AI architect (SQLTRONE).** Works with Gemini, Claude, OpenAI, OpenRouter or NVIDIA NIM using your own key. It streams an answer and appends a JSON array of actions (`create_table`, `create_relationship`, `drop_table`, `recommendation`, …) which the UI renders as cards you apply one at a time or all at once.
- **Query editor.** Monaco with `Ctrl+Enter`, SQL formatting, multi-statement execution, and typed result tables.
- **Version history.** Every schema change is snapshotted; any two versions can be compared as generated DDL and reverted.
- **Offline mode.** Design without a database and connect later.

## Verified state

Run on a clean clone, 2026-12-22, against a real PostgreSQL 16.2 instance:

| Check | Command | Result |
| --- | --- | --- |
| Type check | `npx tsc --noEmit` | clean |
| Production build | `npm run build` | succeeds, 1.75 MB JS (555 kB gzip) |
| Backend suite | `npm run test:api` | **53 passed, 3 skipped** (integration tests skip when no local PostgreSQL is found) |
| Browser suite | `pytest e2e -q` | **10 passed** (Playwright, Chromium) |

The backend tests are unit and API-level: connection-string building, the SSE protocol, provider adapters against mocked HTTP, and the routes against a fake database layer. The browser suite drives the real UI against the real backend in offline mode.

I also drove the full connected flow by hand in Chromium against PostgreSQL 16.2: connect by URI → introspect 2 tables → build a third table with a foreign key in the wizard → review the generated DDL → deploy → re-introspect 3 tables → run `select email from users` and get rows back. Deploying twice in a row is a no-op, and a bad statement rolls the whole script back.

## Run it

Requires Node 18+, Python 3.10+, and optionally PostgreSQL 13+.

```bash
git clone https://github.com/abdelrhmanHasaan/SchemaForge.v2.git && cd SchemaForge.v2
npm install && python -m venv .venv && .venv/bin/pip install -r backend/requirements.txt
npm run dev
```

Open <http://localhost:3000>. `npm run dev` starts Vite on :3000 and the FastAPI backend on :8000 with `/api` proxied, in one terminal.

On Windows, use `.venv\Scripts\pip install -r backend\requirements.txt`. For the browser tests, install the backend test dependencies and a browser first:

```bash
.venv/bin/pip install -r backend/requirements-dev.txt
.venv/bin/playwright install chromium
```

Then `pytest e2e -q` (build the frontend once with `npm run build` first). For production, `npm run build && npm start` serves the built SPA and the API from a single process on :8000.

## How the pieces fit

```
React (Vite) ──► /api/* ──► FastAPI ──► psycopg 3 ──► PostgreSQL
   │                          │
   ├─ Zustand stores          ├─ schema/introspect · schema/deploy (one transaction)
   ├─ ERD canvas (React Flow) ├─ db/query (multi-statement)
   ├─ Monaco (query + DDL)    ├─ ai/chat (SSE) · ai/test · ai/models · ai/extract-file
   └─ AI action cards         └─ provider adapters: Gemini · Anthropic · OpenAI-compatible
```

The draft schema in the Zustand store is the single source of truth. The canvas, the DDL preview, the history entries and the deploy step are all derived from it, so the diagram cannot drift from the SQL.

## Trade-offs and limits

Worth knowing before you deploy it anywhere real:

- **It is a single-user local tool.** There is no authentication, no multi-tenancy and no permission model. The API executes whatever SQL it is given. Do not expose it to a network you do not control.
- **Database credentials live in `localStorage`** in the browser and are sent to the local backend per request. They are not encrypted at rest and the password is sent as plaintext over HTTP to `127.0.0.1`. Fine for a laptop, not fine for a shared host.
- **Deploys only add.** Generated DDL creates tables, indexes and constraints. It does not drop, rename or retype existing columns, so removing a column from the diagram will not remove it from the database. Destructive migrations need a migration tool.
- **Foreign keys are single-column.** Composite keys are not modelled in the canvas or the wizard. When you pick a foreign-key target in the wizard, the source column's type is now synced to the referenced column's type, because PostgreSQL rejects mismatched key types.
- **`public` schema only.** Tables in other schemas are not introspected.
- **The AI needs your own API key** and is only as good as the model behind it. Action cards are parsed from a fenced JSON block in the reply, so a model that ignores the format produces prose without cards.
- **The front end ships as one 1.75 MB bundle** (555 kB gzip), mostly Monaco and the syntax highlighter. It is not code-split.
- **History is in memory.** Reload the page and the version list is gone.
- **Coverage is honest but thin in places.** There is no automated test of a real deploy against a real PostgreSQL in CI; the integration module runs only when a local server happens to exist.

## Project layout

```
backend/            FastAPI app
  app/db/postgres.py      conninfo, introspection, deploy, query
  app/ai/                 prompts, SSE protocol, provider adapters
  app/routes/             thin HTTP layer
  tests/                  pytest (unit + API, mocked network)
e2e/                Playwright suite that boots the real stack
src/                React front end
  components/             canvas, panels, modals, views
  lib/                    api client, DDL generator, action executor
  store/                  Zustand stores
```

## License

MIT.
