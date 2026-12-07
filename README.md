# Sweety — Blood Glucose Tracker

A full-stack blood glucose tracking application built with React (Vite), Node.js / Express, PostgreSQL, Redis, and BullMQ.

## Features

### Core Features
- **Authentication**: Email/password signup and login with `bcrypt` (cost 10) and JWT bearer tokens. Minimum password length is 8 characters. Each patient sees only their own readings.
- **Daily Log & 4 Slots**: Log, edit, and delete readings across four daily slots:
  - `morning` — Morning (fasting)
  - `after_breakfast` — After breakfast
  - `after_lunch` — After lunch
  - `after_dinner` — After dinner
- **Validation**: Enforces missing value, integer range (`40–600 mg/dl`), no future dates (server local calendar date), no duplicate slot per date, and max 4 readings per day.
- **Reports**: Daily, month-to-date, and previous-month summaries (`from`, `to`, `highest`, `lowest`, `average` rounded to 1 decimal place via SQL `ROUND(AVG(value)::numeric, 1)`, and `count`), slot-ordered daily readings, and friendly empty states.

### Bonus Features Implemented
- **Pagination**: `GET /api/readings?page=1&limit=20` (default limit 20, max 100) with pagination controls in the UI.
- **Monthly Trend Chart**: Recharts multi-slot line chart for the selected month on the Reports page and Doctor Portal.
- **Full-Stack Docker Setup**: [docker-compose.yml](docker-compose.yml) starts PostgreSQL 16, Redis 7, the Express API ([server/Dockerfile](server/Dockerfile)), and the React + Nginx frontend ([client/Dockerfile](client/Dockerfile)).
- **Frontend Component Tests**: Vitest + React Testing Library tests for `ReadingForm` (`client/src/components/ReadingForm.test.jsx`).
- **Redis Report Caching**: Reports are cached in Redis (`reports:<userId>:<date>`, TTL 300s, exposed via `X-Cache: HIT/MISS`) and invalidated automatically whenever that user creates, updates, or deletes a reading. Gracefully falls back to PostgreSQL when Redis is unavailable locally.
- **BullMQ Daily Reminder Job**: Repeatable BullMQ job (`daily-reminders`, default `REMINDER_CRON=0 20 * * *`) checks patient accounts with fewer than 4 readings logged for the day and logs reminder entries (`server/src/jobs/reminderQueue.js`).
- **Doctor Role**: Users can register or sign in as a `doctor` to view assigned patients (`GET/POST/DELETE /api/doctor/patients`) and inspect their daily, month-to-date, previous-month reports and monthly charts (`GET /api/doctor/patients/:patientId/reports`).

## Project Structure

```text
.
├── client/                 # Vite + React frontend + Vitest / Testing Library + Dockerfile
├── server/                 # Express CommonJS API, Postgres schema, Redis cache, BullMQ, Jest
├── docs/                   # Verification screenshots
├── docker-compose.yml      # PostgreSQL 16, Redis 7, Express server, Nginx React client
├── .env.example            # Root reference of server and client env variables
└── package.json            # Root scripts to run/test both apps
```

## Setup & Installation

### Option 1 — Run everything with Docker Compose

```bash
docker compose up --build -d
```

- Frontend: `http://localhost:5173`
- API: `http://localhost:4000`
- PostgreSQL: `localhost:5432` (`sweety` / `sweety`)
- Redis: `localhost:6379`

Seed demo accounts (`demo@sweety.app` and `doctor@sweety.app`) inside the running API container:

```bash
docker exec -it sweety-server node src/seed.js
```

### Option 2 — Local Node.js + PostgreSQL setup

1. **Install dependencies**

```bash
npm run install:all
```

2. **Configure environment variables**

```powershell
Copy-Item server/.env.example server/.env
Copy-Item client/.env.example client/.env
```

Edit `server/.env` if your local PostgreSQL credentials differ, and set a strong `JWT_SECRET`. `REDIS_URL` is optional locally; if Redis is not running, report caching and the BullMQ worker skip gracefully while all API routes continue using PostgreSQL.

3. **Create the PostgreSQL databases**

```sql
CREATE USER sweety WITH PASSWORD 'sweety';
CREATE DATABASE sweety OWNER sweety;
CREATE DATABASE sweety_test OWNER sweety;
```

The schema in `server/src/db/schema.sql` (`CREATE TABLE IF NOT EXISTS ...`) is applied automatically when the server or seed script starts.

4. **Seed demo data**

Creates:
- Patient: `demo@sweety.app` / `password123` ("Demo Patient") with sample readings across the previous and current month
- Doctor: `doctor@sweety.app` / `password123` ("Dr. Maya Lin") with `demo@sweety.app` assigned

```bash
npm run seed
```

5. **Start API and React dev servers**

```bash
npm run dev
```

- React client: `http://localhost:5173`
- Express API: `http://localhost:4000`

6. **Run tests**

```bash
npm test
```

Individual suites:

```bash
npm run test:server
npm run test:client
```

## API & Validation Reference

- `POST /api/auth/register` — `{ name, email, password, role? }` (`role`: `'patient'` | `'doctor'`, min 8 chars)
- `POST /api/auth/login` — `{ email, password }` (failure returns `"Invalid email or password."`)
- `GET /api/auth/me` — returns current authenticated user (never includes password hash)
- `GET /api/readings?page=1&limit=20` — paginated readings for the logged-in user (default limit 20, max 100; optional `date=YYYY-MM-DD`, `month=YYYY-MM`)
- `POST /api/readings` — `{ date, slot, value }` (invalidates user's Redis report cache)
- `PUT /api/readings/:id` — `{ date, slot, value }` (invalidates user's Redis report cache)
- `DELETE /api/readings/:id` — deletes reading (invalidates user's Redis report cache)
- `GET /api/reports?date=YYYY-MM-DD` — `daily` (slot-ordered `readings`), `monthToDate`, `previousMonth` (cached in Redis when `REDIS_URL` is active)
- `GET /api/doctor/patients` — list patients assigned to the authenticated doctor
- `POST /api/doctor/patients` — `{ email }` assign a patient to the doctor
- `DELETE /api/doctor/patients/:patientId` — unassign a patient
- `GET /api/doctor/patients/:patientId/reports?date=YYYY-MM-DD` — assigned patient's report
- `GET /api/doctor/patients/:patientId/readings?month=YYYY-MM&limit=100` — assigned patient's readings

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
- **Graceful Redis/BullMQ degradation**: In environments without a running Redis server (such as local Windows without Docker), the server logs once and bypasses Redis caching/BullMQ scheduling instead of crashing, while Docker Compose (`docker compose up -d`) runs the full PostgreSQL + Redis + BullMQ + API + React stack.
- **What I'd improve with more time**:
  - Real email/SMS/push delivery inside the BullMQ daily reminder worker instead of console logging
  - Patient consent / invite workflow before linking to a doctor account
  - Refresh tokens + rate limiting on auth endpoints, and CSV/PDF report exports for doctor visits
