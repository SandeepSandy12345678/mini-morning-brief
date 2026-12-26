# Mini Morning Brief

A small, fact-only pre-market stock briefing app. Traders manage a watchlist of stocks, and the app calculates daily metrics and rule-based flags from end-of-day price data—without advisory language, targets, or predictions.

## Live Demo

- **Frontend (Vercel):** [https://mini-morning-brief-mu-seven.vercel.app](https://mini-morning-brief-mu-seven.vercel.app)
- **Watchlist page:** [https://mini-morning-brief-mu-seven.vercel.app/watchlist](https://mini-morning-brief-mu-seven.vercel.app/watchlist)
- **Backend API (Vercel Serverless):** [https://mini-morning-brief-api-chi.vercel.app](https://mini-morning-brief-api-chi.vercel.app) ([`/health`](https://mini-morning-brief-api-chi.vercel.app/health) · [`/brief`](https://mini-morning-brief-api-chi.vercel.app/brief) · [`/instruments`](https://mini-morning-brief-api-chi.vercel.app/instruments))

![Mini Morning Brief demo walkthrough](docs/demo.gif)

## Stack

- **Web app (`apps/web`)**: Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4
- **API & importer (`apps/api`)**: Node.js 22, Express, TypeScript, Zod, `pg`, `csv-parse`, Vitest
- **Database (`db/migrations`)**: PostgreSQL 16 (plain SQL migrations)
- **CI (`.github/workflows/ci.yml`)**: GitHub Actions running typecheck, tests, and builds

## Project Structure

```text
.
├── apps/
│   ├── api/
│   │   ├── api/index.ts              # Serverless entrypoint for Vercel deployment
│   │   ├── src/
│   │   │   ├── brief/                # Pure, deterministic brief engine + unit tests
│   │   │   ├── db/                   # pg pool, migration runner, PostgreSQL repository
│   │   │   ├── importer/             # Idempotent CSV validator, CLI importer + tests
│   │   │   ├── middleware/           # Typed AppError and Express error handler
│   │   │   ├── app.ts                # Express app factory & Zod route validation
│   │   │   └── server.ts             # Standalone HTTP server entrypoint
│   │   └── Dockerfile
│   └── web/
│       ├── src/
│       │   ├── app/                  # Brief (/) and Watchlist (/watchlist) routes
│       │   ├── components/           # Header, BriefView, BriefCard, RangeBar, SectorStrip, WatchlistView
│       │   └── lib/                  # API client, formatters, shared types
│       └── Dockerfile
├── data/
│   └── sample-data.csv               # Fictional sample dataset (21 Sep – 17 Dec 2026)
├── db/
│   └── migrations/
│       └── 001_initial_schema.sql    # instruments, daily_prices, watchlist schema
├── docker-compose.yml
└── .env.example
```

## Quick Start (One Command with Docker)

```bash
docker compose up --build
```

This starts PostgreSQL, runs the SQL migration, imports `data/sample-data.csv` idempotently (seeding the watchlist only if it is empty), starts the API on `http://localhost:4000`, and serves the Next.js app on `http://localhost:3000`.

## Manual Local Setup (Without Docker)

1. **Copy environment variables**
   ```bash
   cp .env.example .env
   ```
   Update `DATABASE_URL` in `.env` to point at your PostgreSQL database.

2. **Install dependencies**
   ```bash
   npm --prefix apps/api install
   npm --prefix apps/web install
   ```

3. **Run migrations and import sample data**
   ```bash
   npm run db:migrate
   npm run import:csv -- --csv data/sample-data.csv --seed-watchlist-if-empty
   ```
   To inspect validation without touching the database:
   ```bash
   npm run import:csv -- --dry-run
   ```

4. **Start the API and web app**
   ```bash
   npm run dev:api   # http://localhost:4000
   npm run dev:web   # http://localhost:3000
   ```

## Running Tests & Checks

```bash
npm run test:api     # Vitest: brief engine, CSV validator, and API route tests
npm run typecheck    # TypeScript checks for both API and web apps
npm run build        # Production builds for both API and web apps
```

## API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/health` | Service and database health check |
| `GET` | `/instruments` | Lists all instruments with latest close, trading day count, and watchlist state |
| `GET` | `/watchlist` | Lists stocks currently on the watchlist |
| `POST` | `/watchlist` | Body: `{ "symbol": "ALPHAENG" }`. Returns `201`, `400` on invalid input, `404` for unknown symbol, `409` if already tracked |
| `DELETE` | `/watchlist/:symbol` | Removes a symbol from the watchlist (`404` if not present) |
| `GET` | `/brief?date=YYYY-MM-DD` | Returns calculated facts, flags, sector summary, counts, and available trading dates (defaults to latest date; `400` invalid date, `404` no data for date) |

## Data Import & Handling Bad Rows

`apps/api/src/importer/validator.ts` validates every CSV row before writing to PostgreSQL:

- Required non-empty `date`, `symbol`, `name`, `sector`, `open`, `high`, `low`, `close`, and `volume`.
- Valid calendar date in `YYYY-MM-DD` format (catches impossible dates such as `2026-13-01` or `2026-02-30`).
- Finite, strictly positive prices (`open`, `high`, `low`, `close > 0`) and non-negative integer `volume`.
- OHLC consistency: `high >= low`, and both `open` and `close` within `[low, high]`.
- Duplicate `(symbol, trade_date)` protection both in-file and in PostgreSQL (`PRIMARY KEY (symbol, trade_date)` + `ON CONFLICT DO NOTHING`).
- Invalid rows are never inserted into the seen-key set, so a valid row for the same `(symbol, trade_date)` later in the file is still preserved.

Running `npm run import:csv -- --dry-run` on `data/sample-data.csv` skips these 4 rows out of 445 (loading **441 unique valid rows** across 8 instruments):

```text
[SKIP INVALID] line 145 (BHARATCHEM 2026-12-11): missing volume
[SKIP DUPLICATE] line 153 (ALPHAENG 2026-11-04): duplicate entry for (ALPHAENG, 2026-11-04)
[SKIP INVALID] line 322 (CORALBANK 2026-13-01): invalid date (2026-13-01)
[SKIP INVALID] line 395 (EVERGREENFMCG 2026-12-04): non-positive close (-5); high (2090) is below low (2110)
```

Running the importer twice inserts `0` new rows on the second run.

## Key Design Decisions & Trade-offs

- **Node.js / TypeScript for the CSV importer instead of Python**: The assignment permits Node.js when Python isn't the primary stack. Using TypeScript across the importer, API, and frontend keeps one runtime, one validation/type system, and one `pg` connection layer—easier to maintain and reason about.
- **Express instead of NestJS**: Express with a small layered structure (`brief/`, `db/`, `importer/`, `middleware/`, `app.ts`) keeps boilerplate minimal so every line of routing, validation, and calculation is straightforward to read, test, and modify.
- **Pure brief engine (`apps/api/src/brief/engine.ts`)**: Zero database or framework dependencies. Fetches only the latest 21 trading days per symbol up to the requested date via a SQL window function (`ROW_NUMBER()`), then runs deterministic rules using **closing prices** (not intraday high/low) for the 20-day range, exactly as specified.
- **Raw comparisons, rounded display**: Flag thresholds (`>= 5%`, `>= 2%`, `>= 2.0×`, strictly `>` 20d high / `<` 20d low) are evaluated against unrounded floating-point calculations; display values are formatted afterward with `en-IN` grouping and `tabular-nums`.
- **Database-level constraints**: PostgreSQL enforces `NUMERIC(12, 2)`, positive prices, `high >= low`, `open`/`close` range checks, composite primary keys, and foreign keys—backing up application validation.
- **Watchlist seeding**: `--seed-watchlist-if-empty` populates the initial watchlist only when it has 0 rows, so a fresh deployment shows a working brief immediately without re-adding stocks you later removed on re-import.
- **Clean, scannable UI**: Designed as a straightforward pre-market brief (neutral light-grey canvas, crisp native system UI font stack with true Regular/Semibold/Bold weights and `tabular-nums`, semantic colors only for flags and daily moves) with no decorative clutter.
- **Optional extras included**:
  1. Trading-day date switcher on the brief page (constrained to dates that exist in the database).
  2. Compact sector summary strip at the top of the brief (up / down / flat counts per sector).
  3. GitHub Actions CI workflow (`.github/workflows/ci.yml`).

## Deploying to Vercel

1. **PostgreSQL**: Create a free database on [Neon](https://neon.tech) or [Supabase](https://supabase.com) and copy its connection string.
2. **Migrate & seed**: Run locally against the hosted DB URL:
   ```bash
   DATABASE_URL="<hosted-url>" npm run db:migrate
   DATABASE_URL="<hosted-url>" npm run import:csv -- --csv data/sample-data.csv --seed-watchlist-if-empty
   ```
3. **API (`apps/api`)**: Deploy `apps/api` to Vercel (or Render/Railway). Set env vars:
   - `DATABASE_URL` = hosted PostgreSQL connection string
   - `CORS_ORIGIN` = your deployed frontend Vercel URL (comma-separated if multiple)
4. **Web app (`apps/web`)**: Deploy `apps/web` to Vercel with Root Directory set to `apps/web`. Set env var:
   - `NEXT_PUBLIC_API_URL` = your deployed API URL

## What I Would Improve With More Time

- **Real-time EOD ingestion & audit table**: Record each import run and its skipped rows in an `import_runs` table rather than only stdout/stderr logs.
- **Caching / ETag**: Add brief caching invalidated on watchlist mutations or new price imports.
- **PostgreSQL integration tests**: Run repository + migration tests against an ephemeral Testcontainers/CI Postgres instance alongside the existing unit and route tests.
- **Historical sparklines / drill-down**: Optional per-stock close history view showing the exact 20 sessions used for every calculation.
- **Accessibility polish & E2E tests**: Add a Playwright smoke test covering add/remove watchlist flow and date switching on desktop and mobile viewports.

## Time Spent

Roughly **5–6 hours** across schema design, CSV importer, deterministic brief engine + tests, Express API, Next.js UI, CI workflow, and documentation.
