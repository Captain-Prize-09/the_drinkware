# The Drinkware

Online store for a Nigerian student brand that sells water bottles and aesthetic cups. It has a storefront,
guest and account checkout with Paystack, campus and hostel delivery, and an admin dashboard for products,
stock, orders, marketing and delivery fees.

| Part | Stack |
|---|---|
| Frontend | React 19, TypeScript, Vite, React Router, Tailwind CSS 4, Lucide, Axios |
| Backend | Node.js, Express, TypeScript, Zod, REST, cookie sessions with CSRF protection |
| Database | PostgreSQL with Prisma (migrations, transactions, check constraints) |
| Payments | Paystack: server-side initialise and verify, signed webhooks, idempotent processing |
| Hosting | Your own Windows server: Nginx for Windows, PM2 (as a Windows service), win-acme for HTTPS, encrypted backups to a private GitHub repository (see `docs/DEPLOYMENT.md`) |

## Documentation

* `docs/ARCHITECTURE.md`: architecture, decisions, database design, milestones
* `docs/API.md`: every endpoint, roles and permissions
* `docs/DEPLOYMENT.md`: installing on your own server, backups and updates
* `docs/PROGRESS.md`: development log, what's done, what's missing and the credentials needed

## Running it locally

Requirements: Node.js 20.19 or newer, PostgreSQL 15 or newer.

```bash
npm install
cp backend/.env.example backend/.env           # then edit DATABASE_URL
```

Create the database and the `pg_trgm` extension (one time, as a PostgreSQL superuser):

```sql
CREATE USER drinkware WITH PASSWORD 'drinkware_dev' CREATEDB;
CREATE DATABASE drinkware OWNER drinkware;
\c drinkware
CREATE EXTENSION IF NOT EXISTS pg_trgm;
```

```bash
npm run db:migrate                               # apply migrations
SEED_ADMIN_PASSWORD='choose-one' npm run db:seed # sample catalogue, campuses, staff accounts
npm run dev:api                                  # API on http://localhost:4000
npm run dev:web                                  # storefront on http://localhost:5173 (proxies /api)
```

Admin: http://localhost:5173/admin. Sign in as `admin@thedrinkware.local` with the seed password.

Without Paystack keys, checkout still creates and reserves the order but cannot take payment. The order
page says so. Orders are never marked paid without real Paystack verification. Without SMTP settings,
emails are written to the API log instead of being sent.

## Tests

```bash
npm test                                         # backend (real PostgreSQL) + frontend unit tests
npm run e2e -w frontend                          # browser tests against the running app
```

Backend tests need a separate database whose name contains `test` (default
`postgresql://drinkware:drinkware_dev@localhost:5432/drinkware_test`, override with `TEST_DATABASE_URL`).
It needs the `pg_trgm` extension too. The suite applies migrations and truncates tables itself.
E2E tests use the development database. Set `E2E_ADMIN_PASSWORD` to include the admin test.
