# Khelaghor (খেলাঘর) — Production Deployment & Ground Operations Guide (v5)

This guide documents the production deployment architecture, environment configurations, and field testing checklist for launching Khelaghor (খেলাঘর) during Bangladesh's winter cricket tournament season.

---

## 1. Production Architecture Overview

| Service | Tier / Plan | Region | Purpose & Sizing |
|---|---|---|---|
| **Vercel** | Pro / Hobby | `sin1` (Singapore) | Next.js 16 (App Router + Turbopack + Cache Components). Lowest latency for Bangladesh (~35–45ms ping to Dhaka). |
| **Neon / Supabase** | Pooled Postgres | `ap-southeast-1` (Singapore) | Relational database with PgBouncer / Neon Pooling (`DATABASE_URL`) + Direct connection (`DIRECT_URL` for migrations). |
| **Cloudflare R2** | Standard | Auto / Asia | Zero-egress media storage for client-rendered WebP cards (`og/t/{tid}/...`) and player photos. |
| **Auth.js** | Free | Serverless | Built-in Google OAuth for organizers (`GoogleProvider`) with lightweight in-app browser WebView banner. Zero-login for captains & spectators. |
| **Sentry** | Free / Developer | Global | Real-time frontend and server error monitoring with release tagging. |

---

## 2. Production Environment Variables Checklist (`.env.production`)

Set these environment variables in your Vercel Project Settings (`Settings` -> `Environment Variables`):

```bash
# ---------------------------------------------------------------------------
# Database (Neon / Supabase Pooled PostgreSQL)
# ---------------------------------------------------------------------------
# Pooled connection string for serverless API routes (handles connection spikes):
DATABASE_URL="postgresql://khelaghor_owner:PASSWORD@ep-noisy-pond-xxxxxx-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require&pgbouncer=true"

# Direct unpooled connection string for Prisma migrations:
DIRECT_URL="postgresql://khelaghor_owner:PASSWORD@ep-noisy-pond-xxxxxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require"

# ---------------------------------------------------------------------------
# Privacy & Security HMAC Secret
# ---------------------------------------------------------------------------
# Cryptographic secret (minimum 32 bytes) for hashing Bangladeshi phone numbers:
PHONE_HMAC_SECRET="generate-with-openssl-rand-hex-32"

# Separate HMAC keys; do not reuse PHONE_HMAC_SECRET for these purposes:
CLAIM_CODE_SECRET="generate-a-separate-random-secret-with-openssl-rand-hex-32"
SCORER_PIN_SECRET="generate-a-separate-random-secret-with-openssl-rand-hex-32"

# Comma-separated allowlist for founder/admin privileges and canonical metadata URL:
FOUNDER_EMAILS="founder@example.com,admin@example.com"
NEXT_PUBLIC_APP_URL="https://khelaghor-zeta.vercel.app"

# ---------------------------------------------------------------------------
# Authentication (Auth.js v5 + Google OAuth)
# ---------------------------------------------------------------------------
# Random 32-byte secret for encrypting session cookies:
AUTH_SECRET="generate-with-openssl-rand-hex-32"

# Canonical production application URL:
AUTH_URL="https://khelaghor-zeta.vercel.app"
NEXTAUTH_URL="https://khelaghor-zeta.vercel.app"

# Google Cloud Console OAuth Credentials:
AUTH_GOOGLE_ID="your-google-oauth-client-id.apps.googleusercontent.com"
AUTH_GOOGLE_SECRET="GOCSPX-your-google-client-secret"

# Mobile Google sign-in verifies the native Google ID token against this Web/server client ID.
# Set this Vercel variable to the same OAuth Web client ID (AUTH_GOOGLE_ID is the fallback).
# The native client ID is public configuration; never put the Google client secret in Android.
# Android build: -PKHELAGHOR_GOOGLE_SERVER_CLIENT_ID=<web-client-id>.apps.googleusercontent.com
# Register Android OAuth clients for applicationId com.khelaghor.app with each signing SHA-1:
# debug: cd android && ./gradlew signingReport; release/Play: add upload-key AND Play App Signing fingerprints.
# Add the Web client ID to Android's authorized JavaScript origins / audiences as required by Google Auth Platform.


# ---------------------------------------------------------------------------
# Cloudflare R2 Object Storage (Zero Egress Bandwidth)
# ---------------------------------------------------------------------------
R2_ACCOUNT_ID="your-cloudflare-account-id"
R2_ACCESS_KEY_ID="your-r2-api-access-key-id"
R2_SECRET_ACCESS_KEY="your-r2-api-secret-access-key"
R2_BUCKET_NAME="khelaghor-media"
R2_PUBLIC_BASE_URL="https://media.khelaghor.com"

# ---------------------------------------------------------------------------
# Error Monitoring (Sentry)
# ---------------------------------------------------------------------------
NEXT_PUBLIC_SENTRY_DSN="https://your-dsn@o0000.ingest.sentry.io/0000000"
SENTRY_DSN="https://your-dsn@o0000.ingest.sentry.io/0000000"
SENTRY_ORG="khelaghor"
SENTRY_PROJECT="khelaghor-web"
# Build-time only: Sentry token with project:releases (and org:read) scopes.
# Store as a protected CI/Vercel build secret; never use a NEXT_PUBLIC_ prefix.
SENTRY_AUTH_TOKEN="your-sentry-auth-token"
# Optional outside Vercel/GitHub; auto-derived from VERCEL_GIT_COMMIT_SHA or GITHUB_SHA.
SENTRY_RELEASE="your-commit-sha"
```

---

## 3. Step-by-Step Vercel Deployment

### Step A: Push Code to GitHub / GitLab
```bash
git push origin main
```

### Step B: Connect Project on Vercel
1. Import `khelaghor` Git repository in Vercel.
2. Framework Preset: **Next.js**.
3. Root Directory: `./`.
4. Ensure `vercel.json` designates `"regions": ["sin1"]`.
5. Under **Build & Development Settings**:
   - Build Command: `next build` (Prisma client generates automatically via `package.json#postinstall`).
   - Install Command: `npm ci` (Node.js 24; see `.nvmrc`).
   - Set `NEXT_PUBLIC_APP_URL`, `AUTH_URL`, and `NEXTAUTH_URL` to `https://khelaghor-zeta.vercel.app` in Vercel Project Settings for **Production**. `CAPACITOR_SERVER_URL` is an Android build-time override, not a Vercel runtime setting; leave it unset for the default production URL or set it to an intentional public HTTPS origin when building a staging app.
   - Set `SCORER_PIN_SECRET`, `CLAIM_CODE_SECRET`, and `PHONE_HMAC_SECRET` to independent random values (at least 32 bytes); set `FOUNDER_EMAILS` to the comma-separated founder/admin email allowlist.
   - Configure `NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_DSN`, `SENTRY_ORG`, and `SENTRY_PROJECT` to enable monitoring.
   - Configure `CRON_SECRET` for the scheduled database retention endpoint.
   - Configure Sentry source-map upload with `SENTRY_AUTH_TOKEN` as a protected build-time secret (Sentry `project:releases` and `org:read` scopes). Vercel automatically supplies `VERCEL_GIT_COMMIT_SHA` for release tagging; set `SENTRY_RELEASE` only for non-Vercel/non-GitHub builds. Never expose the auth token through a `NEXT_PUBLIC_` variable.
   - `CRON_SECRET` must be at least 32 random bytes. On production server startup, instrumentation validates required environment variables before serving requests; see `.env.example` for the complete template.


### Step C: Run Database Migrations on Neon / Supabase
Before routing live traffic, run production migrations using `DIRECT_URL`:
```bash
npm run db:migrate:deploy
```
The npm preflight rejects a missing or invalid `DIRECT_URL`; Prisma uses the direct URL from the datasource configuration for migrations.
The organizer access-request migration adds persistent pending requests to the Founder panel. Users who clicked “Request Access” before this migration was deployed should submit the request again; those earlier clicks were not stored.

### Step D: Cloudflare R2 CORS Policy
In your Cloudflare R2 Dashboard -> Bucket (`khelaghor-media`) -> Settings -> **CORS Policy**, configure:
```json
[
  {
    "AllowedOrigins": [
      "https://khelaghor-zeta.vercel.app",
      "https://*.vercel.app"
    ],
    "AllowedMethods": [
      "GET",
      "PUT",
      "HEAD"
    ],
    "AllowedHeaders": [
      "Content-Type",
      "Cache-Control"
    ],
    "MaxAgeSeconds": 3600
  }
]
```

---

## 4. Production safety and scheduled retention

- Run `npm run db:migrate:deploy` against the production `DIRECT_URL` **before** routing traffic after each schema release. Do not run migrations against a production database from pull-request CI or preview builds.
- The daily `/api/cron/cleanup` Vercel Cron job requires `CRON_SECRET`; it deletes expired rate-limit buckets and analytics rows older than 180 days. It does not delete tournament, match, or player records.
- Rate limiting uses the trusted Vercel proxy headers. If self-hosting or placing another CDN in front, configure a trusted proxy that overwrites `x-vercel-forwarded-for`, `x-real-ip`, and `x-forwarded-for`; clients must not be allowed to choose the IP header used for rate limiting.

### Database backup, restore, and migration rehearsal

Backups contain player profile data and tournament records. Treat them as
sensitive production data: use the database provider's encrypted backup/PITR
feature, restrict access, and never store backup files in the repository or
public object storage. Confirm the provider's retention window and backup
coverage in its dashboard; do not assume that enabling this application
automatically enables provider backups.

Before launch, assign and record an owner for each of these operational values:

- **RPO:** the maximum acceptable amount of recent data loss.
- **RTO:** the maximum acceptable time to restore service.
- Provider backup/PITR retention, restore permissions, and where restore points
  are selected.
- A separate, access-controlled restore target in a non-production project or
  database. Never use the production database as a restore target.

Rehearse a logical backup and restore with a PostgreSQL client compatible with
the server version. Supply connection URLs from a trusted secret manager or
protected shell environment; do not paste credentials into shared logs or
commit them. The destination database must already exist and be empty.

```bash
# Run from a protected operations environment. Keep the archive outside the repo.
umask 077
pg_dump --format=custom --no-owner --file=/secure-backups/khelaghor-test.dump "$DIRECT_URL"

# RESTORE_TEST_URL must identify a newly created, empty, non-production database.
pg_restore --no-owner --dbname="$RESTORE_TEST_URL" /secure-backups/khelaghor-test.dump
```

After restore:

1. Confirm `pg_dump` completed successfully and the archive is non-empty; record
   the backup timestamp and source database identifier without recording its
   credentials.
2. Confirm `pg_restore` completed without errors. Inspect the restored schema
   and representative tournament, team, match, player, scoring-event, and
   rate-limit data. Do not publish any player data from the restore target.
3. Point a staging deployment at the restored database and run its health check
   and a non-destructive public tournament/scorecard check. Do not run seed,
   cleanup, or destructive integration tests against the restore target.
4. Record restore duration, validation results, and the achieved recovery point;
   compare them with the agreed RTO/RPO and fix gaps before launch.
5. Remove the temporary restore database and archive according to the
   organization's retention policy after verification.

For each schema release, restore the latest backup to a separate disposable
database, rehearse `npm run db:migrate:deploy` against that clone, then verify
the upgraded schema and critical reads before applying the same migration to
production. Keep provider snapshots/PITR as the primary recovery mechanism;
the logical archive above is an additional portability and restore-test path.
Back up Cloudflare R2 objects separately using the bucket's versioning or
backup policy; restoring PostgreSQL alone does not restore deleted media.

### Android remote-web release checks

The Android app intentionally loads the server-rendered Next.js application
from `https://khelaghor-zeta.vercel.app`; `public` is only a local fallback,
not a compiled Next.js application. This means Android availability depends on
the selected HTTPS origin, its DNS/TLS, Vercel, and the application's database.
If the origin is unavailable, the Android app cannot provide the web
application; native packaging does not make the server-rendered app offline.


### Native Android organizer login

The Android WebView shell uses Credential Manager Google sign-in on `/organizer/login`. After native Google verification, the app exchanges its mobile access token for an Auth.js-compatible, `HttpOnly` WebView cookie. The cookie is bound to the active mobile session and becomes unauthorized when that session is revoked; it is not shared with Chrome or another browser. Before deploying/releasing:

1. Apply the additive Prisma migration with `npm run db:migrate:deploy` after reviewing the target database. It creates the mobile session and one-time nonce tables; do not seed or reset production data.
2. Confirm Vercel has `AUTH_SECRET` (32+ random characters), `AUTH_GOOGLE_ID`, and `MOBILE_GOOGLE_SERVER_CLIENT_ID` set (the latter must be the same Web OAuth client ID). Mobile Google ID tokens are verified server-side against this audience; email-only account linking is rejected.
3. Configure a Google OAuth **Web application** client ID and Android OAuth clients for package `com.khelaghor`. Register the debug SHA-1 from `cd android && ./gradlew signingReport`, the release upload-key SHA-1, and the Play App Signing SHA-1. The Android sign-in property must use the Web/server client ID, never its client secret.
4. Build with `ANDROID_HOME="$HOME/Android/Sdk" ANDROID_SDK_ROOT="$HOME/Android/Sdk" android/gradlew -p android :app:assembleDebug -PKHELAGHOR_GOOGLE_SERVER_CLIENT_ID=<web-client-id>.apps.googleusercontent.com`.
5. Test sign-in from the WebView organizer login page on a physical device, confirm the organizer dashboard opens without leaving the app, verify protected-page access and session expiry/revocation, then sign out. Chrome/browser sessions remain independent.

Mobile refresh tokens are random, stored only as hashes on the server, rotated on refresh, and revocable on replay/logout. Android encrypts tokens using an AES-GCM key in Android Keystore.

The Android app handles `/join/{code}`, `/squad/{code}`, and `/register/{slug}` as verified HTTPS App Links. Set the optional Vercel variable `ANDROID_APP_LINK_SHA256_CERTS` to a comma-separated list of SHA-256 certificate fingerprints for the debug, release/upload, and Play App Signing certificates. Obtain local fingerprints with `cd android && ./gradlew signingReport`; the association is served at `/.well-known/assetlinks.json`. Without matching fingerprints, links continue to open in a browser and Android domain verification will not succeed.

The native WebView bridge routes `window.print()` to Android Print Manager, opens the system file picker for web uploads, sends HTTP(S) downloads to Android Downloads, saves WebP cards and offline JSON backups under `Downloads/Khelaghor` on Android 10+ (older releases use app-specific Downloads storage), and provides Android's text/image share sheet. File bridge payloads are limited to supported image/JSON/text data URLs up to 12 MiB. The scorer uses the website's IndexedDB and service worker; open scorer pages online once before relying on offline cache, then verify event persistence and reconnect sync in airplane mode on a physical device.

Before each Android sync or release build:

1. Leave `CAPACITOR_SERVER_URL` unset for the production origin, or set it at
   Android build time to the intended public HTTPS origin. It must not include
   credentials, a path, query, or fragment; HTTP and localhost URLs are
   rejected.
2. Run `npm run android:preflight`. It requests `/api/health` and fails unless
   the app responds successfully and confirms database connectivity.
   `npm run android:sync` runs this check automatically before syncing.
3. Confirm `android/app/src/main/assets/capacitor.config.json` contains the
   intended HTTPS origin and `cleartext` is `false`; do not commit a staging
   override or secrets.
4. On a physical Android device, verify cold start, Google sign-in return,
   scorer navigation, network loss/recovery, and a fresh launch after the
   remote site is restored. Test on a mobile network as well as Wi-Fi.
5. Monitor the production `/api/health` endpoint with an external uptime
   monitor and alert on non-200 responses. This endpoint checks database
   connectivity as well as app availability; it does not replace Sentry
   application-error monitoring.

Do not run the live health preflight in pull-request CI: CI should remain
independent of production uptime. `npm run android:preflight` is a
release-operator gate.

- Before launch, remove any local `client_secret_*.json` OAuth files and rotate the associated OAuth client secret in Google Cloud Console. Keep OAuth secrets only in Vercel environment variables; deleting a local ignored file does not rotate a credential.

## 5. Automated 24-Team Pure Knockout Smoke Test

To verify complete end-to-end functionality on staging or production:

```bash
# Runs full 24-team knockout progression in <50s:
npm run smoke
```

What the smoke test executes and validates:
1. **Tournament Setup:** Creates Pure Knockout Cup (9 players, 8 overs default) with Organizer as `OWNER`.
2. **Bulk Team Registration:** Adds 24 Bengali teams in <1s with sequential `registrationOrder` (1–24) and distinct `joinCode`s.
3. **Captain Squad Link:** Submits 9 player names via WhatsApp in-app browser simulation with zero login; verifies `KG-XXXX` ID generation and Under-18 privacy.
4. **Round 1 Fixtures:** Pairs 24 teams into 12 matches using `REGISTRATION_ORDER` and sets ground name/time.
5. **Round 1 Match Play:** Records quick results for all 12 matches; tests 2-second **Inline Player Add** on match day; locks captain squad links.
6. **Round 2 Fixtures & Play:** Digital Lottery pairings for 12 advancing teams -> 6 completed matches.
7. **Awkward Round Bridging (6 -> 4):** Resolves non-power-of-2 round via 3 matches + 1 **Lucky Loser** (`luckyLoserRound = 4`) into 4 Semi-Finalists.
8. **Semi-Finals:** 4 teams -> 2 matches -> 2 winners advance to Final.
9. **Grand Final:** Final match completed, winner crowned as Tournament Champion.
10. **Edit Result & Downstream Lock Guard:** Typo fixes update stats and bump `ogVersion`; changing winner after next round is completed is strictly blocked.
11. **3 Bangla Share Cards:** Generates Fixture Card, Match Result & MoM Card, and Tournament Champion Card; validates versioned R2 presigned upload key (`og/t/.../banner-v1.webp`) and static fallback banner (`/og-fallback.webp`).
12. **Public Hub & Privacy:** Validates zero-login `/t/[slug]` round-wise tabs; verifies raw phone numbers and join codes never leak publicly; validates that soft-deleted tournaments return `404` and release the slug.

---

## 6. 3-Point Real Android Phone Ground Checklist

Perform these tests on a physical Android smartphone on local mobile networks (Grameenphone / Robi / Banglalink):

1. **Android Chrome Browser (Organizer Flow):**
   - Log in with Google Account at `/organizer`.
   - Create a tournament with pitch preset **Short Pitch (৯ জন / ৮ ওভার)**.
   - Bulk paste 24 team names -> Confirm all 24 appear in under 5 seconds with "WhatsApp-এ লিঙ্ক পাঠান" button.
   - Click "পরের রাউন্ড সাজান" -> Generate fixtures via "আগে এলে আগে খেলা" -> Confirm 12 matches render with Bangla numbers.

2. **WhatsApp / Facebook In-App Browser (Captain Zero-Login Flow):**
   - Share a team's Captain Squad Link (`/squad/[joinCode]`) via WhatsApp chat.
   - Tap the link directly inside WhatsApp (opens embedded WebView).
   - Confirm **zero login prompt appears** and the page loads in <2 seconds on 3G.
   - Enter 9 player names -> Tap "স্কোয়াড জমা দিন" -> Verify instant confirmation.
   - Start the team's first match -> Refresh Captain Link -> Confirm form is permanently locked.

3. **Viral Bangla Cards & Facebook / WhatsApp OG Preview (Spectator Flow):**
   - Open `/t/[slug]` or `/m/[id]` on 3G mobile network -> Confirm Round-Wise Tabs (`১ম রাউন্ড`, `২য় রাউন্ড`, `কোয়ার্টার`, `সেমি`, `ফাইনাল`) switch instantly without full page reload.
   - Tap "ম্যাচ কার্ড" or "চ্যাম্পিয়ন কার্ড" -> Confirm crisp Bangla typography (`ক্রিকেট`, `টুর্নামেন্ট`, `চ্যাম্পিয়ন`) with zero broken conjuncts.
   - Share the URL to a WhatsApp group or Facebook post -> Confirm versioned card preview or tournament-branded fallback OG image renders cleanly without stale cache.
