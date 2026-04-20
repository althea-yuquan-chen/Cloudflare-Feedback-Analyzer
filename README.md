# 🧡 Cloudflare Feedback Analyzer

A full-stack AI-powered feedback aggregation tool built on **Cloudflare Workers**, **D1 Database**, and **Workers AI**. It collects user feedback from multiple sources, automatically classifies sentiment and category using LLaMA 3, and generates weekly insight reports — all running at the edge with zero servers.

---

## Features

- **Multi-source feedback ingestion** — manually enter or tag feedback from Discord, GitHub Issues, X/Twitter, and Customer Email
- **AI sentiment analysis** — classifies each submission as `POSITIVE`, `NEGATIVE`, or `NEUTRAL` using `@cf/meta/llama-3-8b-instruct`
- **AI category tagging** — automatically labels feedback as `Bug`, `Feature`, `UI/UX`, or `General`
- **Persistent storage** — all feedback stored in a Cloudflare D1 (SQLite) database
- **Weekly insight reports** — one-click AI summary of themes and top keywords from the past 7 days
- **Built-in frontend** — a clean, responsive UI served directly from the Worker (no separate hosting needed)

---

## Tech Stack

| Layer | Technology |
|---|---|
| Runtime | Cloudflare Workers (TypeScript) |
| Database | Cloudflare D1 (SQLite at the edge) |
| AI Model | Workers AI — `@cf/meta/llama-3-8b-instruct` |
| Bundler / CLI | Wrangler v4 |
| Testing | Vitest + `@cloudflare/vitest-pool-workers` |

---

## Project Structure

```
feedback-analyzer/
├── src/
│   └── index.ts          # Worker entry point — routing, AI calls, HTML frontend
├── test/
│   ├── index.spec.ts     # Unit tests
│   ├── env.d.ts          # Test environment types
│   └── tsconfig.json     # Test TypeScript config
├── schema.sql            # D1 database schema
├── wrangler.jsonc        # Cloudflare Workers + D1 + AI bindings config
├── package.json
├── tsconfig.json
└── vitest.config.mts
```

---

## API Endpoints

| Method | Path | Description |
|---|---|---|
| `GET` | `/` | Serves the frontend UI |
| `GET` | `/api/feedbacks` | Returns all stored feedback (newest first) |
| `POST` | `/api/feedbacks` | Submits new feedback; triggers AI analysis and saves to D1 |
| `GET` | `/api/insights` | Generates an AI summary + top keywords from the past 7 days |

### POST `/api/feedbacks` — Request Body

```json
{
  "content": "The new dashboard is much easier to navigate!",
  "source": "Discord"
}
```

---

## Database Schema

```sql
CREATE TABLE feedbacks (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  content     TEXT NOT NULL,
  sentiment   TEXT,                        -- POSITIVE | NEGATIVE | NEUTRAL
  source      TEXT DEFAULT 'Web-UI',       -- Discord | GitHub | Twitter | Email | Web-UI
  category    TEXT DEFAULT 'General',      -- Bug | Feature | UI/UX | General
  created_at  DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

---

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) v18+
- A [Cloudflare account](https://dash.cloudflare.com/sign-up)
- Wrangler CLI authenticated: `npx wrangler login`

### 1. Install dependencies

```bash
npm install
```

### 2. Create the D1 database

```bash
npx wrangler d1 create feedback-db
```

Copy the returned `database_id` into `wrangler.jsonc` under `d1_databases`.

### 3. Apply the database schema

```bash
# Local (dev)
npx wrangler d1 execute feedback-db --local --file=./schema.sql

# Remote (production)
npx wrangler d1 execute feedback-db --remote --file=./schema.sql
```

### 4. Run locally

```bash
npm run dev
# Open http://localhost:8787
```

### 5. Deploy to Cloudflare

```bash
npm run deploy
```

---

## Running Tests

```bash
npm test
```

---

## Regenerating Types

After modifying bindings in `wrangler.jsonc`, regenerate the TypeScript types:

```bash
npm run cf-typegen
```

---

## Author

Yuquan (Althea) Chen — built as a Cloudflare PM assignment.
