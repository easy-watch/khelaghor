# Khelaghor (খেলাঘর)

Khelaghor is a Bangla-first tournament management and cricket scoring app. It
supports tournament setup, team and squad registration, fixtures, result entry,
public scorecards, player profiles, and offline-capable ball-by-ball scoring.

## Requirements

- Node.js 24 (`.nvmrc`; `package.json` supports Node 24 only)
- npm
- PostgreSQL for local development and database-backed tests

## Local setup

```bash
nvm use
npm ci
cp .env.example .env
```

Set the database URLs and required application secrets in `.env`. Never commit
real credentials. For development, `DATABASE_URL` can use a pooled or local
PostgreSQL connection; `DIRECT_URL` must be a direct PostgreSQL connection for
Prisma migrations.

Create a separate, disposable test database and set `TEST_DATABASE_URL` in
`.env` to that database. Database-backed Vitest tests require this variable and
refuse to run if it is missing or points at the same database as the app's
`DATABASE_URL` or `DIRECT_URL`.

Apply migrations and start the development server:

```bash
npm run db:migrate:deploy
npm run dev
```

The app is available at `http://localhost:3000`. Google OAuth and external
services (Cloudflare R2, Sentry) require their own development credentials for
those specific flows.

## Database and sample data

- `npm run db:migrate:deploy` applies checked-in Prisma migrations. It requires
  a valid `DIRECT_URL`; do not point it at production unless following the
  release procedure below.
- `npm run db:seed` creates the sample 24-team tournament. It removes existing
  data for the sample tournament slug before recreating it; run it only against
  a disposable development or test database.
- `npm run seed:demo` runs the separate demo seeder.

## Quality checks

Run database-backed tests only with a dedicated test database configured:

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
```

The full test suite creates and mutates database records. Do not run it against
production. CI creates a dedicated PostgreSQL service, applies migrations, and
runs the checks above. Playwright E2E tests use the production build and require
a dedicated `TEST_DATABASE_URL` and a locally installed Chromium browser;
install it with `npx playwright install chromium` before running them locally.

The 24-team knockout smoke test is also a database integration test:

```bash
npm run smoke
```

Use a disposable local/staging database and the required test variables before
running it; it exercises tournament creation, fixtures, results, and public
flows.

## Production release

1. Configure production environment variables in the hosting platform using
   [.env.example](./.env.example) as the key checklist. Use separate production
   `DATABASE_URL` (pooled) and `DIRECT_URL` (direct) values and strong unique
   secrets. Never commit production credentials.
2. Verify database backups/PITR and rehearse restoring into a separate
   non-production database before the first live release.
3. Run `npm run db:migrate:deploy` from a controlled release environment with
   production `DIRECT_URL` set. The command checks that `DIRECT_URL` exists and
   is a PostgreSQL URL before Prisma runs.
4. Deploy the application, verify `/api/health`, run
   `npm run android:preflight` before Android sync/release, and complete the
   physical Android/WebView and scorer-flow checks in the
   [deployment guide](./docs/06-DEPLOYMENT-GUIDE.md).

Production hosting, environment variables, migrations, retention, and ground
checks are documented in the
[Production Deployment & Ground Operations Guide](./docs/06-DEPLOYMENT-GUIDE.md).

## Project documentation

- [Product plan](./docs/01-PLAN.md)
- [Database schema](./docs/02-SCHEMA.md)
- [Scoring rules](./docs/03-SCORING-RULES.md)
- [Stage tracker](./docs/04-STAGE-TRACKER.md)
- [Architecture and platform risks](./docs/05-ARCHITECTURE.md)
- [Production deployment guide](./docs/06-DEPLOYMENT-GUIDE.md)
