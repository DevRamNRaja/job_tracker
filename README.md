# Job Tracker

[![Backend CI](https://github.com/DevRamNRaja/job_tracker/actions/workflows/backend.yml/badge.svg)](https://github.com/DevRamNRaja/job_tracker/actions/workflows/backend.yml)
[![Frontend CI](https://github.com/DevRamNRaja/job_tracker/actions/workflows/frontend.yml/badge.svg)](https://github.com/DevRamNRaja/job_tracker/actions/workflows/frontend.yml)

A web app for tracking job applications: save postings, move them through a status pipeline,
keep a history of every status change, get follow-up reminders, and store the CVs you sent.

**Status:** in progress. The REST API is complete. The React frontend covers accounts and
applications; changing the status, follow-ups and CVs are only available through the API so far.
There are 97 backend and 120 frontend tests, and CI runs them on pull requests.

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
| Frontend | React 19, TypeScript, Vite, React Router, TanStack Query, React Hook Form, Zod, Bootstrap |
| API client | openapi-fetch, with types generated from the OpenAPI schema |
| Quality | pytest, httpx, ruff, Vitest, Testing Library, ESLint, Prettier, GitHub Actions, Dependabot |
| Tooling | uv, npm |

## Architecture

A React single-page app talks to one FastAPI application with strict layers. Each layer only talks to the one below it.

```mermaid
flowchart TD
    Client[React app / browser] -->|HTTPS + Bearer token| Routers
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
- **The frontend can't drift from the API unnoticed.** Its types are generated from the OpenAPI
  schema, and CI fails if the schema or the types are out of date.
- **Frontend tests run in a time zone west of UTC**, because that is where date bugs show up
  (a date displayed one day early).

## Run it locally

Requirements: Python 3.13, [uv](https://docs.astral.sh/uv/), PostgreSQL 18, Node.js 24.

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

**3. Install, migrate, run the backend:**

```bash
uv sync
uv run alembic upgrade head
uv run uvicorn app.main:app --reload
```

The interactive API docs are at <http://127.0.0.1:8000/docs>.

**4. Run the frontend** (in a second terminal, from the repository root):

```bash
cd frontend
npm ci
npm run dev
```

Open <http://localhost:5173>. Vite forwards `/api` requests to the backend.

## Tests and checks

**Backend:**

```bash
cd backend
uv run pytest                  # unit + integration tests (uses the jobtracker_test database)
uv run ruff format --check app tests scripts
uv run ruff check app tests scripts
uv run alembic check           # models and migrations match
```

**Frontend:**

```bash
cd frontend
npm test
npm run lint
npm run format:check
npm run build                  # type check and production build
```

GitHub Actions runs these checks on pull requests that change the backend or the frontend. Backend
tests run against a PostgreSQL 18 service container.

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
├── scripts/           # OpenAPI schema export
└── tests/
    ├── unit/
    └── integration/
frontend/
├── openapi.json       # schema exported from the backend
└── src/
    ├── api/           # typed API client, generated types, error handling
    ├── applications/  # list, detail page, create and edit forms
    ├── auth/          # login state, protected routes, validation
    ├── components/    # shared UI components
    ├── forms/         # maps server errors to form fields
    └── pages/         # login, register, not found
```

## Roadmap

- [x] REST API: auth, applications, status history, follow-ups, CVs
- [x] Tests and CI
- [x] Frontend: accounts, applications list, detail page, create and edit
- [ ] Frontend: status changes, follow-ups, CVs
- [ ] Docker setup
- [ ] Live deployment
