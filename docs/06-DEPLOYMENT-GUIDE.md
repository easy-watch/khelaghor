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

# ---------------------------------------------------------------------------
# Authentication (Auth.js v5 + Google OAuth)
# ---------------------------------------------------------------------------
# Random 32-byte secret for encrypting session cookies:
AUTH_SECRET="generate-with-openssl-rand-hex-32"

# Canonical production application URL:
AUTH_URL="https://khelaghor.com"
NEXTAUTH_URL="https://khelaghor.com"

# Google Cloud Console OAuth Credentials:
AUTH_GOOGLE_ID="your-google-oauth-client-id.apps.googleusercontent.com"
AUTH_GOOGLE_SECRET="GOCSPX-your-google-client-secret"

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
   - Install Command: `npm install`.

### Step C: Run Database Migrations on Neon / Supabase
Before routing live traffic, run production migrations using `DIRECT_URL`:
```bash
DATABASE_URL="$DIRECT_URL" npx prisma migrate deploy
```

### Step D: Cloudflare R2 CORS Policy
In your Cloudflare R2 Dashboard -> Bucket (`khelaghor-media`) -> Settings -> **CORS Policy**, configure:
```json
[
  {
    "AllowedOrigins": [
      "https://khelaghor.com",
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

## 4. Automated 24-Team Pure Knockout Smoke Test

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

## 5. 3-Point Real Android Phone Ground Checklist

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
