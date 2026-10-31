# Job Tracker

[![Backend CI](https://github.com/ramnraja/job_tracker/actions/workflows/backend.yml/badge.svg)](https://github.com/ramnraja/job_tracker/actions/workflows/backend.yml)

A web app for tracking job applications: save postings, move them through a status pipeline,
keep a history of every status change, get follow-up reminders, and store the CVs you sent.

**Status:** backend complete (REST API, 89 tests, CI). Frontend in progress.

![API documentation](docs/images/api-docs.png)

## Features

- **Accounts** – register, log in, log out (JWT with server-side revocation)
- **Applications** – create, edit, delete; search by company or job title; filter by status;
  sort and paginate
- **Status pipeline** – `SAVED → APPLIED → INTERVIEW → OFFER / REJECTED / WITHDRAWN`, with a full
  history of every change
- **Follow-ups** – list of applications whose follow-up date is due
- **CVs** – upload PDF or DOCX (max 5 MB, max 15 per user), link a CV to an application, download
  it again

## Tech stack

| Area | Tools |
|---|---|
| API | Python 3.13, FastAPI, Pydantic v2 |
| Database | PostgreSQL 18, SQLAlchemy 2 (async, asyncpg), Alembic |
| Auth | JWT (PyJWT), bcrypt |
| Background jobs | APScheduler |
| Quality | pytest, httpx, ruff, GitHub Actions, Dependabot |
| Tooling | uv |
| Frontend (planned) | React, TypeScript, Vite, TanStack Query |

## Architecture

One FastAPI application with strict layers. Each layer only talks to the one below it.

```mermaid
flowchart TD
    Client[Client / browser] -->|HTTPS + Bearer token| Routers
    subgraph app [FastAPI app]
        Routers[Routers<br/>HTTP only: parse request, return response]
        Services[Services<br/>business rules, own the transaction]
        Repos[Repositories<br/>SQL queries, always filtered by user]
        Jobs[Scheduler<br/>hourly token cleanup]
        Routers --> Services --> Repos
        Jobs --> Services
    end
    Repos --> DB[(PostgreSQL)]
```

- **Routers** know about HTTP, nothing else.
- **Services** hold the rules (for example "a status change always writes a history row") and
  decide when to commit. They raise domain errors; one central handler maps them to status codes.
- **Repositories** run the queries. Every query is filtered by the user from the token, so one
  user can never read or change another user's data.

## Design decisions

- **The user always comes from the token**, never from the URL or the request body. A record that
  belongs to someone else returns `404`, so the API doesn't reveal that it exists.
- **Status changes have their own endpoint.** The new status and its history row are saved in one
  transaction, and the row is locked, so two changes at the same moment can't corrupt the history.
- **File types are checked from the file content**, not from the file name. A PDF must start with
  `%PDF-`; a DOCX must be a ZIP containing `word/document.xml`. Only the ZIP's table of contents is
  read, so a "zip bomb" can't use up memory.
- **Logout works before the token expires.** Each token has an ID; logout stores it as revoked.
  A background job deletes revoked IDs once their token has expired anyway.
- **Login takes the same time for unknown emails and wrong passwords**, so response times don't
  reveal which emails are registered. Errors never echo submitted passwords back.
- **Follow-ups use the user's date**, sent by the client, because the server's date (UTC) and the
  user's date differ around midnight.
- **Limits are defined once.** Column lengths live on the database model, and the API validation
  imports them, so a too-long value is a `422`, never a database error.

## Run it locally

Requirements: Python 3.13, [uv](https://docs.astral.sh/uv/), PostgreSQL 18.

**1. Create the database user and databases** (in `psql` as the `postgres` user):

```sql
CREATE USER jobtracker WITH PASSWORD 'choose-a-password';
CREATE DATABASE jobtracker OWNER jobtracker;
CREATE DATABASE jobtracker_test OWNER jobtracker;
```

**2. Configure the backend:**

```bash
cd backend
cp .env.example .env
```

In `.env`, put your password into both database URLs, and set `JWT_SECRET` to a random value
(the app refuses to start with the placeholder):

```bash
uv run python -c "import secrets; print(secrets.token_urlsafe(48))"
```

**3. Install, migrate, run:**

```bash
uv sync
uv run alembic upgrade head
uv run uvicorn app.main:app --reload
```

The interactive API docs are at <http://127.0.0.1:8000/docs>.

## Tests and checks

```bash
cd backend
uv run pytest                  # unit + integration tests (uses the jobtracker_test database)
uv run ruff format --check app tests
uv run ruff check app tests
uv run alembic check           # models and migrations match
```

The same checks run on every pull request in GitHub Actions, against a PostgreSQL 18 service
container.

## Project structure

```
backend/
├── app/
│   ├── core/          # config, database, security, dependencies, error handling
│   ├── models/        # SQLAlchemy models
│   ├── schemas/       # Pydantic request/response models
│   ├── repositories/  # database queries
│   ├── services/      # business rules
│   ├── routers/       # HTTP endpoints
│   ├── jobs/          # background jobs (scheduler)
│   └── main.py
├── alembic/           # migrations
└── tests/
    ├── unit/
    └── integration/
```

## Roadmap

- [x] REST API: auth, applications, status history, follow-ups, CVs
- [x] Tests and CI
- [ ] Frontend (React + TypeScript)
- [ ] Docker setup
- [ ] Live deployment