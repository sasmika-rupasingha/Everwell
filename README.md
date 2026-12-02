# Everwell

**A little care, every day.** Everwell is a calm, shared place for a family to look after an elderly parent: today's medication, upcoming appointments, and who in the care circle did what.

> Full stack: React frontend + FastAPI/PostgreSQL API with accounts, shared care circles and role checks. You can also open it with sample data and no server.

## What it does

- **Today's care.** Every dose for the day on a 6 AM–10 PM arc, grouped into morning, afternoon and evening. A dose only counts as taken when someone in the circle confirms it; reminders never mark it. One tap to confirm, one tap to undo.
- **Honest dose states.** Upcoming, overdue (up to two hours late), missed and taken, shown by **shape as well as colour** so they're readable for colour-blind users.
- **Medication care.** Schedules for every day, every other day, certain weekdays or as needed; several times per day; start and end dates; per-medicine reminders by app, email or SMS. Seven-day history with the adherence rate.
- **Visits & appointments.** Month calendar, appointment "tickets" with who is going along, preparation notes before the visit and the outcome after it.
- **Refill tracker.** Count what's in the box once; Everwell subtracts every confirmed dose, shows days left and warns before it runs out.
- **Care rota.** Who's on duty each morning, afternoon and evening of the week. The Today page shows who's on duty for each part of the day.
- **Missed-dose escalation.** If a dose is still unconfirmed 30 minutes after its time, a safety alert names who's on duty and asks the primary caregiver (or the next person) to check.
- **Doctor visit summary.** One printable page: conditions, allergies, current medicines, 30-day adherence per medicine, missed doses, recent visit outcomes and space for questions. Print or save as PDF.
- **Care circle.** Primary caregiver, secondary caregivers and family members with clear permissions; invitations; the parent's care profile (conditions, allergies, doctor, emergency contact), editable in the app.
- **Several parents.** Add and switch between the people the circle cares for (for example mother and father).
- **Activity history.** A shared journal of every confirmation and change, filterable by type and person. Useful at a doctor's visit.
- **Notification center.** Safety alerts, things that need action, and updates, including live alerts for overdue doses.
- **Settings.** Notification matrix per channel, quiet hours (safety alerts still come through), and a larger-text mode.
- **Accessible by default.** Keyboard navigation, focus trapping in panels, skip link, labelled controls, screen-reader text and reduced-motion support.

## Stack

| Part | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite |
| Styling | Plain CSS with design tokens, shared UI kit (`frontend/src/ui`) |
| Tests | Vitest |
| Backend | FastAPI, SQLAlchemy 2, PostgreSQL 16, Alembic, argon2 |
| Infra | Docker Compose, GitHub Actions CI, Dependabot |

## Run it (Windows, PowerShell)

Needs Node 22+, Python 3.12+ and Docker Desktop.

```powershell
cd D:\01_Projects\Web\Everwell
copy .env.example .env
docker compose up -d --build                      # PostgreSQL + API on http://localhost:8000
docker compose exec api python -m app.seed        # demo family

cd frontend
npm install
npm run dev                                        # http://localhost:5173 (proxies /api to :8000)
```

**Demo login:** `sarah@everwell.demo` / `everwell-demo-2026` (or press "Look around with sample data", which works without the API).

| Command | Where | What it does |
|---|---|---|
| `npm run dev` | `frontend` | Development server with hot reload |
| `npm test` | `frontend` | Unit tests (schedule rules, dose states, store) |
| `npm run typecheck` / `npm run build` | `frontend` | TypeScript check / production build |
| `pip install -e ".[dev]"` | `backend` | Install the API and test tools (in a virtual env) |
| `pytest -q` | `backend` | API tests: auth, CSRF, roles, other circles hidden, validation, invites, rate limit |
| `ruff check .` | `backend` | Lint |

API docs (development only): http://localhost:8000/api/docs

## Security

- Passwords hashed with argon2id; sessions are random tokens in **httpOnly, SameSite=Strict** cookies, stored only as SHA-256 on the server.
- **CSRF** double-submit token on every change; **rate limiting** on sign-in and sign-up.
- Every circle route checks membership and role (**primary / secondary / family**); rows are keyed by circle, so one family can never read or change another's data.
- Input validated with pydantic on the server; generic error messages to users, details only in server logs.
- Security headers (CSP, nosniff, frame-ancestors, HSTS over HTTPS); explicit CORS allowlist.
- Production refuses to start with the default secret, insecure cookies or a `*` CORS origin.

## Project layout

```
backend/
  app/           FastAPI app: routers (auth, care, circle), models, schemas, security, seed
  alembic/       Database migrations
  tests/         API tests (SQLite)
frontend/
  src/
    api/           API client and store-to-API sync
    ui/            Shared UI kit: shell, panels, dialogs, forms, toasts, icons (reused by other apps)
    ui/styles/     kit.css
    styles/        tokens.css (Everwell theme) and everwell.css (app-only styles)
    components/    Everwell pieces: dose rows, tickets, calendar, orbit, day arc, forms
    pages/         Overview, Medication, Appointments, Circle, Activity, Settings
    state/         Store (reducer + actions)
    lib/           Date and schedule rules (tested)
    data/          Sample family used until the API is connected
```

## Roadmap

1. **Reminders and escalation by email/SMS:** a background worker that sends dose reminders and escalations outside the app, respecting quiet hours (escalations and refill warnings already show in the app).
2. **Invitation emails:** today the inviter shares the join link themselves.
3. **Hosting:** Vercel (frontend), Render (API + worker), Neon (database).
