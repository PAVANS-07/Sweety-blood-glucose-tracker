# Sweety — Blood Glucose Tracker

A full-stack blood glucose tracking application built with React (Vite), Node.js / Express, and PostgreSQL.

## Features

- **Authentication**: Email/password signup and login with `bcrypt` (cost 10) and JWT bearer tokens. Minimum password length is 8 characters. Each user sees only their own readings.
- **Daily Log & 4 Slots**: Log, edit, and delete readings across four daily slots:
  - `morning` — Morning (fasting)
  - `after_breakfast` — After breakfast
  - `after_lunch` — After lunch
  - `after_dinner` — After dinner
- **Validation**: Enforces missing value, integer range (`40–600 mg/dl`), no future dates (server local calendar date), no duplicate slot per date, and max 4 readings per day.
- **Paginated Readings List**: Browse all readings (`GET /api/readings?page=1&limit=20`), edit inline via modal, or delete.
- **Reports & Monthly Chart**: Daily, month-to-date, and previous-month summaries (`from`, `to`, `highest`, `lowest`, `average` rounded to 1 decimal place via SQL `ROUND(AVG(value)::numeric, 1)`, and `count`), slot-ordered daily readings, and a Recharts line chart for the selected month.

## Project Structure

```text
.
├── client/                 # Vite + React frontend + Vitest / Testing Library tests
├── server/                 # Express CommonJS API + PostgreSQL schema, seed, Jest / Supertest
├── docker-compose.yml      # PostgreSQL 16 container (user/db/password: sweety)
├── .env.example            # Root reference of server and client env variables
└── package.json            # Root scripts to run/test both apps
```

## Setup & Installation

### 1. Install dependencies

```bash
npm run install:all
```

### 2. Configure environment variables

Copy the example env files:

```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```

On Windows PowerShell:

```powershell
Copy-Item server/.env.example server/.env
Copy-Item client/.env.example client/.env
```

Edit `server/.env` if your local PostgreSQL instance uses a different username or password, and set a strong `JWT_SECRET`.

### 3. Create the PostgreSQL databases

**Option A — Using Docker Compose (Postgres 16):**

```bash
docker compose up -d
```

Then create the separate test database if running the API test suite:

```bash
docker exec -it sweety-postgres psql -U sweety -d sweety -c "CREATE DATABASE sweety_test OWNER sweety;"
```

**Option B — Using local PostgreSQL (e.g. PostgreSQL 18):**

Connect with `psql` as a superuser (for example `postgres`) and run:

```sql
CREATE USER sweety WITH PASSWORD 'sweety';
CREATE DATABASE sweety OWNER sweety;
CREATE DATABASE sweety_test OWNER sweety;
```

The schema in `server/src/db/schema.sql` (`CREATE TABLE IF NOT EXISTS ...`) is applied automatically when the server or seed script starts.

## Running the App

### Seed demo data

Creates `demo@sweety.app` / `password123` ("Demo Patient") and sample readings across the previous month and current month (safe to re-run):

```bash
npm run seed
```

### Start API and React dev servers

```bash
npm run dev
```

- React client: `http://localhost:5173`
- Express API: `http://localhost:4000`

### Run tests

Run all server (Jest + Supertest) and client (Vitest + React Testing Library) tests:

```bash
npm test
```

Or run them individually:

```bash
npm run test:server
npm run test:client
```

## API & Validation Reference

- `POST /api/auth/register` — `{ name, email, password }` (min 8 chars)
- `POST /api/auth/login` — `{ email, password }` (failure returns `"Invalid email or password."`)
- `GET /api/auth/me` — returns current authenticated user (never includes password hash)
- `GET /api/readings?page=1&limit=20` — paginated readings for the logged-in user (default limit 20, max 100; supports optional `date=YYYY-MM-DD` and `month=YYYY-MM`)
- `POST /api/readings` — `{ date, slot, value }`
- `PUT /api/readings/:id` — `{ date, slot, value }`
- `DELETE /api/readings/:id`
- `GET /api/reports?date=YYYY-MM-DD` — `daily` (with slot-ordered `readings`), `monthToDate`, and `previousMonth`

Validation responses return HTTP `400` with `{ "message": "..." }`:

| Rule | Message |
| --- | --- |
| Value is missing | `Please enter a glucose value.` |
| Not a whole number, or outside 40–600 | `Value must be between 40 and 600 mg/dl.` |
| Slot already used that day | `You already have an After lunch reading for this date.` (slot label filled in) |
| Day already has 4 other readings | `You can add only 4 readings per day.` |
| Date is after server's local calendar date | `Date cannot be in the future.` |

## Notes

- **Local date assumption**: "Today" is evaluated using the server's local calendar date (`YYYY-MM-DD`) rather than UTC, and `reading_date` is formatted via SQL `TO_CHAR(reading_date, 'YYYY-MM-DD')` to prevent timezone-offset date shifts.
- **Validation order**: Checking the 4-readings-per-day cap before the duplicate-slot check ensures all five validation messages are reachable via the API; in typical single-slot entry with fewer than 4 readings on a day, users see the duplicate-slot message.
- **Password policy**: Passwords must be at least 8 characters and are hashed with `bcrypt` (cost 10).
- **Later improvements (not in this build)**:
  - Redis caching for computed report summaries
  - BullMQ scheduled daily logging reminders
  - Doctor / clinician read-only role to review patient logs
