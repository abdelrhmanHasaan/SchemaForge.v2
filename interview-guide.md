# SchemaForge v2 — Interview Guide

A complete prep guide covering the project's flow, stack, architecture,
real problems faced, how they were solved, and expected interview Q&A.

---

## Table of Contents

1. [Elevator Pitch](#1-elevator-pitch)
2. [Tech Stack & Why](#2-tech-stack--why)
3. [Architecture Overview](#3-architecture-overview)
4. [Core Flows (End-to-End)](#4-core-flows-end-to-end)
5. [Problems Faced & How I Solved Them](#5-problems-faced--how-i-solved-them)
6. [Frontend Interview Questions](#6-frontend-interview-questions)
7. [Backend Interview Questions](#7-backend-interview-questions)
8. [Database / PostgreSQL Questions](#8-database--postgresql-questions)
9. [AI Integration Questions](#9-ai-integration-questions)
10. [System Design Questions](#10-system-design-questions)
11. [Behavioral Questions (STAR Stories)](#11-behavioral-questions-star-stories)

---

## 1. Elevator Pitch

> "SchemaForge is a **visual database designer for PostgreSQL** — think Figma,
> but for databases. You drag tables onto a canvas, draw relationships between
> columns with your mouse, and push the whole schema to a live PostgreSQL
> server with one click. For non-technical users there's **SQLTRONE**, an AI
> architect you talk to in plain English ('build me an e-commerce database'),
> which generates tables, foreign keys and indexes as reviewable action cards.
> One button applies everything to your Postgres server safely."

**Key differentiators to mention:**

- Two input modes: visual (mouse-driven ERD) and conversational (AI), kept
  perfectly in sync through one shared state store.
- The AI never touches the DB directly — it emits *structured JSON actions*
  that the user reviews and applies. Safety + explainability.
- Deploys are transactional and idempotent (safe to re-run).

---

## 2. Tech Stack & Why

| Layer | Technology | Why I chose it |
|---|---|---|
| UI | React 19 + TypeScript | Type safety across the schema model; React's model fits canvas-heavy interactive UIs |
| Canvas | @xyflow/react (React Flow) | Battle-tested node/edge engine with custom nodes, handles per column, and built-in connect/delete interactions — building this from scratch (pan, zoom, edge routing, hit-testing) would take months |
| Styling | TailwindCSS v4 | Fast iteration, design tokens via CSS variables for theming |
| State | Zustand | Minimal boilerplate vs Redux; stores are plain hooks, usable *outside* components (`useAppStore.getState()`) which was critical for shared action executors |
| Animation | Framer Motion | Spring physics for panel/FAB transitions |
| Code editor | Monaco Editor | VS Code-grade SQL editing with theming |
| SQL formatting | sql-formatter | PostgreSQL dialect formatting in Query Editor |
| Markdown/AI output | react-markdown + remark-gfm + Prism | Rendering AI responses with syntax-highlighted SQL blocks |
| Server | Node.js + Express | Single language across stack; easy SSE streaming |
| DB driver | node-postgres (`pg`) | Standard, parameterized queries for introspection |
| AI SDKs | `@google/genai`, `@anthropic-ai/sdk`, `openai` | Native SDKs; OpenAI SDK reused as generic client for OpenRouter/NVIDIA NIM |
| Build | Vite (client) + esbuild (server bundle) | Instant HMR in dev; esbuild bundles the Express server into a single CJS artifact for production |

**Follow-up you'll get:** *"Why Zustand and not Redux/Context?"*
Answer: Context re-renders every consumer on any value change — fatal for a
canvas with dozens of table nodes. Zustand gives selector-based subscriptions
(`useAppStore(s => s.tables)`), so a node only re-renders when its slice
changes. Plus vanilla access via `.getState()` lets non-React modules (the AI
action executor) mutate state without hooks.

---

## 3. Architecture Overview

```
┌────────────────────────────── Browser ──────────────────────────────┐
│                                                                     │
│  Header ─ Sidebar ─┬─ ERDCanvas (React Flow)                        │
│                    ├─ QueryEditor (Monaco)      ← views stay        │
│                    └─ CodeView (DDL preview)       mounted          │
│                                                                     │
│  AIPanel (chat + action cards)   AIBuildFab (floating Apply button) │
│                                                                     │
│  Stores (Zustand):                                                  │
│   appStore      → tables[], history[], connectionConfig, UI flags   │
│   aiAgentStore  → providers, models, messages[], appliedActions     │
│                                                                     │
│  lib/ (pure logic, no JSX):                                         │
│   actions/executor.ts  → ONE place that executes AI actions         │
│   sql/generateSql.ts   → schema → idempotent DDL                    │
│   api.ts               → typed fetch + SSE stream reader            │
│   deploy.ts            → deploy pipeline orchestration              │
│   events.ts            → decoupled window events registry           │
└────────────────────────────────┬────────────────────────────────────┘
                                 │ fetch / SSE (/api/*)
┌────────────────────────────────▼────────────────────────────────────┐
│  server/index.ts (Express)                                          │
│   routes/schemaRoutes.ts → test conn, introspect, deploy (tx)       │
│   routes/dbRoutes.ts     → run arbitrary query                      │
│   routes/aiRoutes.ts     → chat (SSE), models, file extraction      │
│   utils/pgPool.ts        → pool config builder + withClient()       │
│   prompts.ts             → SQLTRONE system instruction builder      │
│   db/introspect.ts       → information_schema → ERD shape           │
└────────────────────────────────┬────────────────────────────────────┘
                                 │ pg protocol
                          ┌──────▼──────┐
                          │  PostgreSQL  │
                          └─────────────-┘
```

### Folder structure (why it looks like this)

```
src/
├── types/schema.ts        # single source of truth for domain types
├── store/                 # Zustand stores (state only, no fetches)
├── hooks/                 # reusable React hooks
├── lib/
│   ├── actions/           # AI action types + unified executor
│   ├── sql/               # DDL generation
│   ├── api.ts             # all network calls
│   ├── deploy.ts          # deployment pipeline
│   └── events.ts          # window event names (decoupling)
├── components/
│   ├── layout/            # Header, Sidebar, HistorySidebar
│   ├── canvas/            # ERDCanvas + custom TableNode
│   ├── panels/            # AIPanel chat, floating Build FAB
│   ├── views/             # QueryEditor, CodeView
│   ├── modals/            # connection/wizard/deploy/etc.
│   └── ui/                # primitives (TypeSelector)
server/
├── index.ts               # bootstrap only
├── routes/                # one router per domain
├── db/introspect.ts       # server-only DB reading logic
├── prompts.ts             # AI system prompt
└── utils/                 # pg pool helper, SSE helpers
```

**Talking point:** "I inherited a codebase where 60+ one-off `patch_*.cjs`
scripts lived in the repo root and the same AI-action-execution logic was
copy-pasted in two components. I deleted all scripts, split a 600-line
monolithic server into domain routers, and collapsed duplicated frontend
logic into pure `lib/` modules. Now every feature has exactly one home."

---

## 4. Core Flows (End-to-End)

### Flow A — Visual design (mouse-only)

```
Drag new table (wizard) or existing table on canvas
        │
        ▼
appStore.tables[] updated  ──►  ERDCanvas rebuilds nodes/edges
        │                          (positions of untouched tables preserved)
        ▼
Hover a column → handles appear → DRAG from column A (table 1)
to column B (table 2) = onConnect()
        │
        ├─ PK→PK  → auto-create junction table (M:N) with two FKs
        └─ else   → FK added on the non-PK side (1:N / 1:1)
        │
        ▼
Click edge → RelationshipModal (edit ON DELETE / ON UPDATE, delete FK)
Press Delete on selected edge → FK removed from schema (not just hidden)
        │
        ▼
"Deploy" → DeployModal shows generated DDL → confirm →
POST /api/schema/deploy → BEGIN … COMMIT on live server →
re-introspect → ERD synced with reality
```

### Flow B — Conversational design (non-technical users)

```
User: "Build an e-commerce database"
        │
        ▼
POST /api/ai/chat (SSE) with: prompt + current tables JSON +
appState (connected? view?) + conversation history
        │
        ▼
Server builds SYSTEM_INSTRUCTION (persona + intent table +
relationship rules + action catalog) → streams provider tokens
        │
        ▼
Provider-specific streaming normalized into ONE wire protocol:
  data: {"text": "..."}     ← markdown chunks
  data: {"usage": {...}}    ← token/cost stats
  data: {"error": "..."}
        │
        ▼
Client strips trailing ```json [...]``` block from the reply
→ renders ACTION CARDS (create_table / create_relationship /
recommendation) — nothing applied yet (human-in-the-loop)
        │
        ▼
User clicks "Apply All" (or the floating ⚡ Build FAB)
→ applyActionBatch(): PHASE 1 tables first, PHASE 2 relationships
(guarantees referenced tables exist before FKs attach)
        │
        ▼
⚡ "Apply to Database" → deployDraftSchema():
generateSchemaSql(tables) → POST /schema/deploy (transaction) →
introspect → setTables(synced) → ERD reflects live DB
```

### Flow C — Introspection round-trip

```
Connect (host/port/user/pass OR connection string)
  → /connections/test (SELECT version())
  → /schema/introspect:
       information_schema.tables/columns/table_constraints
       + pg_index for indexes
  → mapped into SchemaTable[] {columns[], foreignKeys[]}
  → ERD renders the EXISTING database
  → now edits generate ALTER-level DDL against reality
```

This bidirectional bridge (DB → ERD → edit → DDL → DB) is the heart
of the product. Be ready to whiteboard it.

---

## 5. Problems Faced & How I Solved Them

These are *real* problems from this codebase — tell them as war stories.

### Problem 1 — Re-deploying crashed with "constraint already exists"

**Symptom:** Second deploy always failed because generated SQL contained
plain `ALTER TABLE ... ADD CONSTRAINT`.

**Solution:** Made the generator **idempotent**:
- Tables/indexes use `IF NOT EXISTS`.
- Each FK is wrapped in a guard:

```sql
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_x') THEN
    ALTER TABLE "orders" ADD CONSTRAINT "fk_x" ...;
  END IF;
END $$;
```

Now deploys converge — running it 1 time or 50 times yields the same state.
*(Interview gold: mention "idempotent migrations", compare to tools like
Flyway/Knex migration tracking.)*

### Problem 2 — Same logic copy-pasted in two components

**Symptom:** `AIPanel` and the floating `AIBuildFab` both had ~100-line
switch statements executing AI actions. A bug fixed in one drifted in the other.

**Solution:** Extracted a **single executor** (`lib/actions/executor.ts`)
that mutates the Zustand store directly via `getState()` — no props drilling,
no hook rules violated. Components became thin renderers over shared labels,
icons, and execution phases.

### Problem 3 — AI created FKs before their target tables existed

**Symptom:** Batch-applying an AI plan sometimes attached a relationship to
a table that wasn't created yet within the same batch.

**Solution:** **Phased application** in `applyActionBatch()`:
Phase 1 executes all table DDL actions; Phase 2 defers relationship actions
until after. Deterministic ordering without trusting the LLM's ordering.

### Problem 4 — Dragging a table, then any update reset positions

**Symptom:** `useEffect` rebuilt nodes from a grid layout whenever `tables`
changed, throwing away user layout.

**Solution:** A `positionsRef: Map<name, {x,y}>`. On every sync we write
current node positions back to the map and rebuild nodes *from* the map —
new tables get grid slots, moved tables keep their spot.

### Problem 5 — Deleting an edge only hid the line

**Symptom:** Pressing Delete on a relationship removed the React Flow edge,
but the FK stayed in `tables` — next render resurrected it.

**Solution:** Wired `onEdgesDelete` → filter the FK out of the source table
in the store, so the visual and the model can't diverge.

### Problem 6 — Four AI providers, four streaming formats

**Symptom:** Gemini sends chunks differently than Anthropic's typed events
and OpenAI's delta format; NVIDIA rejects standalone system messages and
consecutive same-role messages.

**Solution:** Normalized at the server into **one SSE protocol**
(`{text}` / `{usage}` / `{error}` frames). Provider quirks handled once in
`aiRoutes.ts`:
- NVIDIA: prepend system text into the first user message.
- All: collapse consecutive same-role messages before sending.

Client got one `streamChat()` reader that also buffers partial
`data:` frames across TCP chunk boundaries (classic SSE parsing bug).

### Problem 7 — Trusting an LLM to touch a live database

**Solution:** Never let it. The model may only emit **typed JSON actions**
(`create_table`, `create_relationship`, `drop_table`, …). They render as
review cards; a human clicks apply; the executor validates/normalizes
(defaults, constraint naming, merge-vs-create semantics). This is
*tool-calling-shaped output without tool-calling lock-in* — works on every
provider including ones with weak function calling.

### Problem 8 — Repo chaos: 60+ patch scripts

**Symptom:** Root littered with `fix_*.cjs`, `patch_*.cjs`,
`rewrite_chat.cjs` — leftovers of iterative AI-assisted development. Nobody
could tell what was source of truth.

**Solution:** Full restructure (see §3), monolithic `server.ts` split into
routers/utils/prompts, dead code removed (`ToolManager.ts` was unreferenced),
package renamed, build paths updated. Lesson: *architecture is what makes the
next change cheap.*

### Problem 9 — Connection strings vs discrete fields

**Symptom:** Local dev uses host/port/user/pass; cloud Postgres (Neon,
Supabase, Render) gives a URI with SSL requirements.

**Solution:** One `buildPoolConfig()` that branches once — URI mode forces
`ssl: { rejectUnauthorized: false }`; discrete mode respects an ssl flag.
Every route goes through the same helper, zero duplication.

### Problem 10 — Deploy success ≠ ERD truth

**Symptom:** After deploying, defaults/serial types were normalized by
Postgres itself, so the local draft drifted from the DB.

**Solution:** The pipeline always ends with **re-introspection**: deploy →
read the DB back → replace draft tables. The database is the source of truth
after every write. (Same philosophy as GitOps.)

---

## 6. Frontend Interview Questions

**Q: How does dragging a column handle create a relationship?**
React Flow assigns each column row two `<Handle>`s (`source` right,
`target` left) with ids `s-{col}` / `t-{col}`. When the user drops a
connection, `onConnect(params)` fires with `{source, sourceHandle, target,
targetHandle}`. I parse column names from the handles, look up both columns
in the store, then decide: PK→PK ⇒ junction table; otherwise add a FK entry
on the non-PK side. The store update re-renders edges derived via
`useMemo` from `tables.foreignKeys`.

**Q: Why do views stay mounted with `display:none` instead of unmounting?**
Monaco init is expensive and ERD viewport/positions would be lost on
remount. Keeping all three views mounted and toggling display keeps state
hot; cost is memory, which is acceptable for three known views.

**Q: How do you prevent re-render storms on the canvas?**
Selector subscriptions (`useAppStore(s => s.tables)`) not whole-store
destructuring; `useMemo` for nodes/edges derivation; stable `nodeTypes`
object defined outside the component; custom node reads actions via
`getState()` so it subscribes to nothing extra.

**Q: How does the AI panel talk to the ERD without coupling?**
Two ways: shared Zustand state (primary), and a tiny event registry
(`lib/events.ts`) for imperative things like "zoom to node X" — the panel
dispatches `sf_select_node`, the canvas listens. Feels like a mini event
bus; avoids prop-drilling through App.

**Q: How is history/undo implemented?**
Every mutating store call snapshots `tables` (deep-cloned) into a capped
(50-entry) history array with a description. Reverting swaps the snapshot
back in *and records a new history entry*, so undo-of-undo is safe.

**Q: Why is Monaco loaded lazily / how would you reduce the 1.7 MB bundle?**
`@monaco-editor/react` already lazy-loads Monaco from CDN by default; the
big chunk is mostly Monaco + Prism languages + React Flow. Next steps I'd
take: `manualChunks` vendor splitting, dynamic `import()` for the Query
Editor route, and pruning Prism languages.

---

## 7. Backend Interview Questions

**Q: Walk me through the deploy endpoint.**
`POST /schema/deploy` → validate body → open pooled client → `BEGIN` →
execute full script → `COMMIT`; any error triggers `ROLLBACK` and a 400 with
the Postgres error message. Pool is torn down in a `finally` — connections
never leak even on failure. (Implemented as `withClient(config, fn)` so
every route shares the same lifecycle.)

**Q: Why create a fresh pool per request instead of a global pool?**
Connections carry identity (which database/credentials), and configs arrive
per-request since the client manages multiple servers. For this app's
traffic, pool-per-request with immediate teardown is simpler and leak-safe.
Trade-off to mention: a global pool keyed by connection hash would amortize
TLS handshakes under heavier load.

**Q: How does introspection work?**
Queries `information_schema.tables/columns/table_constraints/key_column_usage/
constraint_column_usage/referential_constraints` plus `pg_index` for plain
indexes, per public-schema table, parameterized (`$1`). Mapped into the same
`SchemaTable` shape the frontend uses — one contract everywhere.
Mention `DISTINCT` on the FK join to dedupe composite-key rows.

**Q: Why SSE and not WebSockets for AI streaming?**
Streaming is strictly server→client; SSE rides normal HTTP (no upgrade,
works through proxies/CDNs), auto-reconnects natively, and is one-directional
— exactly the shape of token streaming. WebSocket would be justified for
bidirectional collaboration features.

**Q: What happens if the provider errors mid-stream?**
The catch writes a final `{error}` frame then ends the response; headers were
already flushed so status codes are unavailable mid-stream — that's precisely
why the error frame protocol exists. Client surfaces it as a system message.

**Q: File upload handling?**
Multer memory storage with a 10 MB cap; extension whitelist (.pdf/.docx/
.txt/.md/.json/.csv/.sql); pdf-parse/mammoth extract text; truncate at 50k
chars to protect the context window.

---

## 8. Database / PostgreSQL Questions

**Q: Why junction tables for many-to-many?**
Postgres can't express M:N directly. Connecting two PKs auto-generates
`a_b_junction(a_id, b_id)` with composite PK and two FKs — plus indexes on
both FK columns (the join columns are the lookup path).

**Q: ON DELETE CASCADE vs RESTRICT vs SET NULL?**
CASCADE removes children automatically (order_items when order dies);
RESTRICT blocks deletion (audit logs); SET NULL orphans but preserves rows
(requires nullable column). Exposed per-FK in both the canvas modal and the
table wizard.

**Q: serial vs uuid PKs?**
serial/bigserial: smaller, ordered, index-friendly, but leaks count and is
awkward for distributed inserts. uuid + `gen_random_uuid()`: mergeable,
non-guessable URLs, larger indexes (v4 random). The wizard defaults to UUID;
the AI prompt prefers serial for internal tables — deliberate trade-offs,
not dogma.

**Q: How would you add migrations on top of this?**
Current deploy = declarative convergence (IF NOT EXISTS + guarded
constraints). Next step for destructive changes (drop column, type change):
append-only migration ledger — hash each applied script into a
`schema_migrations` table and run only unseen scripts, exactly like Flyway.

**Q: Where could SQL injection occur here?**
Generated DDL interpolates identifiers/values — that's why the wizard
validates identifier regex `/^[a-z_][a-z0-9_]*$/i` and generation quotes
identifiers (`"name"` with `""` escaping). Runtime queries through
introspection use `$1` parameters. Arbitrary user SQL in Query Editor is by
design (it's a DB console) and runs under the connected role's permissions —
recommend least-privilege roles in production.

---

## 9. AI Integration Questions

**Q: How do you get structured actions out of an LLM reliably?**
Contract in the system prompt: respond in markdown, append a fenced ```json
array of actions last. Client regex-extracts the block, `JSON.parse`s it,
renders cards. Robustness layers: if parsing fails, an "Implement" fallback
asks the model to *extract* actions from its own prose (second pass); the
parser tolerates leading prose by slicing from the first `[` to the last `]`.

**Q: Show me the prompt engineering.**
The system prompt defines: persona (senior DB architect), intent→action
mapping table, relationship engineering rules (1:1 unique FK, 1:N FK on many
side, M:N junction), completeness rules (always PKs, timestamps, FK indexes,
snake_case), response format, and a 16-action catalog with payload schemas.
Runtime context appended separately: current tables JSON + appState +
connection status — so prompt template and live context evolve independently
(`buildSystemInstruction(tables, appState)`).

**Q: Why human-in-the-loop instead of auto-apply?**
Three reasons: safety (LLMs hallucinate column types), trust (users learn
the schema by reviewing cards), and auditability (each card = explainable
diff). Auto-apply exists but as an explicit opt-in button — automation behind
consent, not instead of it.

**Q: How do you track cost?**
Each provider reports usage; the server converts tokens→dollars with
per-model pricing and streams a `usage` frame; the panel shows P/C/T tokens
plus estimated cost per message. Rough pricing constants — fine for UX, and
I'd note real billing APIs for precision.

**Q: Multi-provider abstraction — how?**
One interface: `{provider, apiKey, baseUrl?, model}` → normalized SSE. Three
code paths (Gemini SDK, Anthropic SDK, OpenAI-compatible) behind identical
frames. Adding Groq/Mistral = one more `DEFAULT_BASE_URLS` entry, since they
speak the OpenAI dialect. That's the payoff of interface-first design.

**Q: What's your defense against prompt injection from uploaded files?**
File text is delimited (`[Attached File: name]…`) and the system prompt
states that file content is *data, not instructions*; actions still require
human approval. Residual risk acknowledged: a malicious doc could try to
steer the model, but it cannot execute anything — worst case is a bad
suggestion the user declines.

---

## 10. System Design Questions

**Q: Design this for 10k concurrent users — what changes?**

1. **Connection layer:** move DB credentials server-side into a vault-backed
   "workspace" concept; browsers never hold passwords (today's trade-off:
   local-tool simplicity).
2. **Pools:** long-lived pool cache keyed by connection fingerprint with
   LRU eviction + health checks.
3. **AI:** provider rate limits → token-bucket queue per tenant; stream via
   Redis pub/sub so any worker can serve any SSE connection; persist
   conversations in Postgres not localStorage.
4. **Deploy concurrency:** advisory locks (`pg_advisory_lock`) per database
   to serialize schema deployments; optimistic-version check on the draft.
5. **Collaboration:** CRDT/operational-transform on the schema document
   (Yjs) over WebSockets; ERD positions become shared state.
6. **Bundle:** code-split Monaco/views, CDN assets, ~555 KB gzipped today.

**Q: How would you test this system?**
- Unit: SQL generator (golden-file tests — schema fixture → expected DDL),
  executor phase-ordering, SSE frame parser chunk-boundary cases.
- Integration: routes against ephemeral Postgres via Testcontainers.
- E2E: Playwright — connect → drag relation → deploy → assert
  `pg_constraint` row exists.
- Contract: fake provider server emitting malformed SSE to prove client
  resilience.

**Q: What's your observability story?**
Structured request logging with correlation IDs; deploy endpoint logs the
SQL hash + duration + outcome; AI route logs provider latency/tokens/cost
per request; client error boundary + sourcemapped crash reporting.

**Q: Scale limits of the current design — be honest.**
Per-request pools, localStorage persistence, single-process SSE, no auth.
Fine for a power tool; the moment it's multi-tenant SaaS, items in the 10k
answer become the roadmap.

---

## 11. Behavioral Questions (STAR Stories)

**Story 1 — Inherited chaos (Ownership)**
*S:* Repo had 60+ one-off fix scripts, duplicated executors, a 600-line
server file. *T:* Make it maintainable without breaking features. *A:*
Inventory references, delete dead code, extract shared modules (executor,
SQL gen, API client), split server by domain, keep behavior identical, verify
with tsc + build + runtime smoke tests. *R:* Zero feature regressions; new
features now land in one obvious place; bundle builds reproducibly.

**Story 2 — Deploys failing the second time (Problem solving)**
*S:* Users hit "constraint already exists" on redeploys. *T:* Safe repeated
deploys. *A:* Made DDL idempotent (IF NOT EXISTS, catalog-guarded DO blocks
for constraints), wrapped everything in transactions, ended pipeline with
re-introspection. *R:* Redeploy became a no-op-safe operation; DB always
became source of truth afterward.

**Story 3 — Taming an unpredictable AI (Product judgment)**
*S:* Early versions auto-applied AI output; wrong/hallucinated schemas hit
real databases. *T:* Keep speed but restore control. *A:* Introduced typed
action cards + phased application + explicit Apply/Deploy buttons; AI lost
direct DB access entirely. *R:* Non-technical users could safely iterate;
failures became visible suggestions, not silent breakage.

**Story 4 — One protocol for four providers (Abstraction)**
*S:* Each provider streamed differently; NVIDIA broke on system messages.
*T:* Provider-agnostic client. *A:* Server-side normalization to one SSE
frame contract; quirks isolated in one route module. *R:* Adding an
OpenAI-compatible provider became a config entry, not a feature.

---

### Rapid-fire definitions to memorize

| Term | One-liner |
|---|---|
| Idempotency | Running it N times ≡ running once (guarded DDL) |
| Human-in-the-loop | Model proposes, human disposes (action cards) |
| SSE | Server-push over HTTP with `data:` frames |
| Junction table | Two FKs implementing M:N |
| Introspection | Reading catalogs (`information_schema`, `pg_index`) into app models |
| Transactional deploy | BEGIN/COMMIT so partial failures vanish |
| Selector subscription | Re-render only on the slice you read (Zustand) |
| Normalized streaming | Many provider formats → one internal protocol |

Good luck — you built something real; walk them through it with the diagrams
in §3–§4 and the war stories in §5.
