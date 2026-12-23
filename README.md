# NeetiAi

NeetiAi is an AI-powered personal finance assistant that ingests transaction
data, automatically categorizes spending, and (eventually) helps with
budgeting, investment tracking, and conversational financial insights.

This repo is a work in progress, built incrementally and in public —
this README reflects the current state of the build, not the final vision.

[Development and deployment guide](docs/DEVELOPMENT.md) · [Product and engineering review](docs/REVIEW.md)

This branch supports CSV expense import, category corrections and Indian calendar summaries. It requires Supabase authentication. Start both the finance API and the private intent service for chat. Treat historical model metrics as unverified on real users.

---

## Vision

Most finance apps ask *you* to categorize your own spending. NeetiAi flips
that: it learns to read messy, real-world transaction data (inconsistent
merchant names, missing fields, noisy formatting — the way actual bank
statements look) and categorize it automatically, then layers budgeting,
investment tracking, and a chat assistant on top of that foundation.

---

## Tech stack

**Backend**
- FastAPI — API layer
- SQLModel — ORM + schema definitions
- SQLite for development and PostgreSQL for hosted deployments — database
- Alembic dependency installed, migration history pending
- Uvicorn — ASGI server

**Frontend**
- Next.js 16 (App Router) + TypeScript
- Tailwind CSS

**ML**
- Prototyped in Google Colab notebooks
- Trained models wrapped as FastAPI endpoints once validated
- Synthetic data generation used to simulate realistic, noisy bank
  transaction data for training

---

## Architecture

The project is built in layers, each depending on the one below it:

```
Database schema (tables)
        ↓
Synthetic / real transaction data
        ↓
ML models (categorization, and future modules)
        ↓
FastAPI endpoints wrapping those models
        ↓
Next.js frontend calling those endpoints
```

ML models are always prototyped in a notebook first, validated on metrics,
and only then wrapped into a FastAPI router — model code never gets written
directly inside the app.

---

## Current data model

| Table                  | Purpose                                         |
|-------------------------|--------------------------------------------------|
| `User`                  | App users                                         |
| `Transaction`            | Raw + categorized spending records                |
| `Budget`                 | Per-category monthly limits                       |
| `ChatLog`                | Legacy chat history, no new writes        |
| `InvestmentWatchlist`    | Tracked investment symbols                        |
| `ModelMetadata`          | Reserved for future model tracking   |

---

## Project structure

```
neetiai/
├── backend/
│   ├── app/
│   │   ├── models/       # SQLModel table definitions
│   │   ├── routers/      # API endpoints
│   │   ├── schemas/      # Pydantic request/response models
│   │   ├── intent_service.py # Private inference entrypoint
│   │   ├── database.py   # DB engine + session
│   │   └── main.py       # FastAPI entrypoint
│   └── venv/
├── frontend/
│   └── app/
│       └── page.tsx       # Landing page
└── README.md
```

---

## Proposed ML workflow

For every ML module (categorization, and future ones):

1. **Prototype in a Colab notebook first** — get the model working, check
   metrics, before any of it touches the app.
2. **Wrap as a FastAPI endpoint** — once validated, the model logic is
   wrapped in a router with a Pydantic request/response schema.
3. **Wire to frontend** — a simple fetch call + display component, no UI
   polish at this stage, just confirming data flows end to end.
4. **Commit** — one commit per working module, not one giant commit at
   the end.

Categorization specifically depends on the synthetic data generator first
producing *realistic, noisy* data (messy merchant names, inconsistent
categories, missing values). Clean synthetic data would let the model
cheat its way to artificially high accuracy and defeat the point of the
exercise.

---

## Current scope

The finance API owns account data, expenses, forecasting and budget calculations. Next.js renders student dashboards. A separate local DistilBERT service classifies chat intent. No chat rephrasing provider is required. The investment watchlist is educational. Synthetic peer comparisons are disabled.

## Running locally

See the [setup instructions](docs/DEVELOPMENT.md) for configuration, startup and tests.
