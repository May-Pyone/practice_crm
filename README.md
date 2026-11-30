# Local CRM

An Odoo-inspired local CRM built with React, Express, Prisma, and PostgreSQL.

## Included CRM workflows

- Secure local sign-in and user roles: administrator, manager, and sales representative
- Team management and configurable pipeline stages
- Lead capture, ownership, qualification status, and conversion to an opportunity
- Opportunity Kanban board with stage movement and won/lost outcomes
- Company and contact records
- Scheduled calls, emails, meetings, and tasks with completion tracking
- Dashboard and reports for open pipeline, won revenue, lead conversion, and overdue activities

## Services

- `frontend`: React + TypeScript at <http://localhost:5173>
- `backend`: Express API at <http://localhost:3000/api>
- `db`: PostgreSQL on the internal Docker network

## Start

```bash
cp .env.example .env
docker compose up -d --build
docker compose exec backend npx prisma migrate dev --name init
```

Open <http://localhost:5173>.

## First administrator account

When the database has no users, the login screen shows a one-time setup form. Complete it to create the first administrator account; the form is then permanently replaced by the normal sign-in screen.

For a pre-populated local development account, run:

```bash
docker compose exec backend npm run db:seed
```

This creates:

```text
Email:    admin@local.crm
Password: admin123
```

This is a development-only starting account. Create a replacement administrator in **Settings** before using the application with real data.

To show local-only test credentials beneath the login form, set `VITE_SHOW_DEMO_CREDENTIALS=true`, `VITE_DEMO_EMAIL`, and `VITE_DEMO_PASSWORD` in your uncommitted `.env` file. Do not set these variables in Railway: Vite makes all `VITE_*` values public in the browser.

## Useful commands

```bash
docker compose ps
docker compose logs -f backend
docker compose down
```

`docker compose down` preserves CRM data. `docker compose down -v` deletes the PostgreSQL volume and all local CRM data.

## First implementation order

1. Authentication, users, and teams
2. Leads and lead conversion
3. Opportunities and pipeline stages
4. Activities and follow-up reminders
5. Contacts, companies, and reports
