# Khelaghor (খেলাঘর) — Master Product Plan (v5 — Interview-Locked Final)

**Updated:** 24 November 2026 (Phase 0 Organizer Interview Completed)
**Target Market:** Bangladesh grassroots cricket tournaments (24–36 team local knockout cups, night short-pitch & full-pitch tournaments).
**Goal:** Build a real, scalable business — not a side project.

---

## 1. Ground-Truth Findings (Locked from Phase 0 Interviews)
Real interviews with local organizers eliminated guesswork and sharpened the Day-1 scope:
- **Dominant Format:** **Pure Knockout** (no points table or NRR). Typical size is **24–36 teams** (or fewer).
- **Team Size & Overs:** Standard **9 players per team** (occasionally 8 or 10) and **8 overs per innings** (varies slightly by ground/night schedule).
- **Non-Power-of-2 Progression:** 24 teams progress `24 -> 12 -> 6 -> 4 -> 2` (and 36 teams `36 -> 18 -> 9 -> 8 -> 4 -> 2`). Committees bridge awkward rounds (`6 -> 4` or `9 -> 8`) using **Bye** or **Lucky/Best Loser** — NOT rigid 32-team bracket trees.
- **Fixture Styles Vary by Area:** Some grounds play **"আগে এলে আগে খেলা" (Registration Order)** so matches start before all 36 teams arrive; others use **Lottery** (digital or paper). All 3 must be supported cleanly.
- **Squad Entry Reality:** Teams submit player names the **night before or at the ground on match day**. Asking 324 players to sign in individually fails; sending **36 Captains a zero-login WhatsApp squad link** + keeping **match-day inline player add** works seamlessly.

---

## 2. Core Insight & Positioning
- Local players do not care about "tournament management software." They care about **recognition, status, and prestige**.
- Seeing their name, team, Khelaghor ID, and match stats on a sharp, BPL-style Bangla card shared on Facebook/WhatsApp is the core viral loop.
- **Pitch:** We do not sell "an app." We sell **"Tomar tournament-ke boro dekhano"** (making your local tournament look like a major broadcast event).
- **Distribution Model:** **Organizer-first.** Organizers run the tournament; captains submit squads with zero login; players and spectators open public links with **zero login required**.

---

## 3. Beat-the-Winter-Clock Release Plan (Exact 14-Task Day-1 Cut-Line)

Today is **24 November 2026**, and the December–February winter tournament window is open. Removing Points Table/NRR from Day-1 frees space for the real high-impact ground tools (**Bulk 24–36 Team Add**, **Zero-Login Captain Squad Link**, **3-Mode Fixtures + Round-by-Round Bye/Lucky Loser**, and **Champion Card**) inside an exact **14-task Day-1 Cut-Line**:

1. **Pilot v1.0 — Day-1 Minimum Cut-Line (14 Tasks — Pure Knockout December Launch):**
   - **Phase 1 (5 tasks):** Bootstrap + Bangla utils -> Prisma schema (`npx prisma validate`) + `$extends` + split Zod rules -> Standard Auth.js `GoogleProvider` + Staff guard + lightweight WebView banner -> Staff-only versioned R2 + CDN cache -> Early Bangla Canvas conjunct spike.
   - **Phase 2A (6 atomic tasks):** Create Pure Knockout Tournament (default 9 players, 8 overs) -> **Bulk Team Add (24–36 teams in 10s) + Zero-Login Captain Squad Link (`/squad/[joinCode]`) + Public Registration Pending Approval Queue** -> **3-Mode Fixtures (Registration Order / Digital Lottery / Manual) + Schedule/Ground + Round-by-Round Progression (Bye & Lucky Loser)** -> Quick Result + Inline Match-Day Player Add + Auto-Suggest MoM -> Edit Saved Result & Next-Round Re-Advance/Block -> Tournament Leaderboards (Top Runs, Top Wickets, Most Sixes, Most MoM).
   - **Phase 3A (3 tasks):** Zero-Login Public Hub (Mobile **Round-Wise Tabs** for 24–36 teams + 1-tap Link Copy/WhatsApp Share) & Match Scorecard -> **3 Core Viral Bangla Cards** ("আজকের খেলা" Fixture Card, Match Result & MoM Card, Tournament Champion Card) with versioned R2 OG preview + static fallback -> Production Deploy & 24-Team Smoke Test.
2. **Pilot v1.0 — Post-Day-1 Polish (4 Tasks — Right After First Live Cup):**
   - A4 Printable Paper Scoresheet (`P.1`), Admin Duplicate-Player Merge UI (`P.2`), Rate-Limited `AnalyticsEvent` (`P.3`), and League / `GROUP_KNOCKOUT` Engine with Points Table, Shortened-Match `allottedBalls` NRR, `manualRank`, and Points Table Card (`P.4`).
3. **v1.1 (Live Ball-by-Ball & True Offline Engine — 4 Tasks):**
   - Shared pure `scoring-reducer.ts` + 5 golden fixtures -> Service Worker + IndexedDB + `navigator.storage.persist()` + JSON backup export -> `scorerEpoch` handoff & `TournamentStaff.SCORER` PIN-link -> `?since=seq` incremental live polling.
4. **v1.2 (Player Self-Onboarding & Permanent Passport — 4 Tasks):**
   - Individual Player Join Links (`/join/[joinCode]` + full WebView fallback) -> Client photo crop/WebP upload -> Instant Official Bangla Player Card -> Public Player Passport (`/p/[khelaghorId]`) & Shadow Profile claiming.

---

## 4. Pilot Validation Metrics (How We Know It Works)
Do not trust polite verbal praise ("khub bhalo hoise") from friends or local elders. Measure real behavior:
- **Primary North Star:** After running the pilot tournament, does the organizer actively ask you to run their **next tournament** (or refer a neighboring club organizer)?
- **Key Usage Signals:** Teams onboarded via Captain Link, matches completed, Bangla cards downloaded, and WhatsApp/Facebook shares.
- **Day-1 Manual Tracking Rule:** Until `P.3` (`AnalyticsEvent`) ships post-Day-1, manually log organizer feedback, Captain Link adoption rate, match completions, and Facebook/WhatsApp card shares after each match day.

---

## 5. 100% Free Launch + Golden Rule of Monetization
- **Phase 1 (Growth & Habit):** Everything in v1.0–v1.2 is **100% FREE**.
- **The Golden Rule:** **Never lock a feature behind a paywall later if it was given for free today.**
- **Future Paid Upgrades (New Commercial & Prestige Layers Only):**
  1. **Local Sponsor Slots (Organizer-Aligned):** Digital sponsor slots on scoreboards & viral Facebook cards so organizers can charge local shops/coaching centers extra (BDT 2,000–3,000) and pay Khelaghor a flat fee or cut.
  2. **Pro Visual Themes & Print Certificates:** Gold/BPL themes, watermark-free print-ready HD MoM/Champion certificates, verified badges.
  3. **Featured Tournaments & Custom Branding.**
  4. **Player Hire / Local Auction Marketplace:** Verified career stats powering local "bhara player" hiring across upazilas/districts.

---

## 6. Permanent Player Passport, Privacy & Security Honesty
- **Typable Global Identity:** Every player (including Shadow Players created by captains or organizers) gets a permanent **Khelaghor ID** (`KG-1042K` — DB sequence + typo-catching check char). This ID is for human usability, NOT cryptographic secrecy.
- **Real Privacy Protection:**
  - `isPublic`, `isMinor` (Under-18 protection), and `hidePhotoPublicly` (default `true` for minors).
  - **No public player directory/list endpoint**, `noindex` on `/p/[khelaghorId]`, and strict **rate limiting** on profile lookups, phone search, public registration, and captain squad submissions.
  - Phone numbers are optional, normalized, hashed with **HMAC-SHA256** (server secret), and never returned publicly. Never collect street addresses (Village/Union/Upazila/District only).
