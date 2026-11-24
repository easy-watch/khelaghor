# Khelaghor (খেলাঘর) — Build Tracker & Acceptance Criteria (v5 — Interview-Locked)

**Rule for Antigravity:** Always read this file first. Execute **ONE unchecked `[ ]` task at a time** in order. Mark `[x]` ONLY when its **Done Criteria** passes completely.

> **DECEMBER TIMELINE CUT-LINE (EXACTLY 14 TASKS — PURE KNOCKOUT):** Phase 0 is **DONE**. Complete **Phase 1 (5) + Phase 2A (6) + Phase 3A (3) = 14 tasks** FIRST to run your live December 24–36 team knockout tournament! Do NOT touch Post-Day-1 Polish (`P.1`–`P.4`) or Phase 4 (v1.1 Live Scoring) until all 14 Day-1 tasks are live in production.

---

## Phase 0: Ground Validation (COMPLETED — 24 Nov 2026)
- [x] **0.1 Organizer Interviews:** Interviewed local organizer & validated Bangla system draft.
  - *Locked Truth:* Pure Knockout (no points table), 24–36 teams typical, 9 players/team (8/10 optional), 8 overs default, squads submitted night before or at ground, Registration Order + Lottery fixtures, non-power-of-2 rounds (`24 -> 12 -> 6 -> 4`).
- [x] **0.2 Lock Ground Truth:** Updated `docs/01-PLAN.md`, `docs/02-SCHEMA.md`, `docs/03-SCORING-RULES.md`, and re-scoped Day-1 Cut-Line for Pure Knockout + Captain Squad Link + Round-by-Round Progression.

---

## Phase 1: Day-1 Pilot Foundation & Early Spikes (5 Tasks)
- [x] **1.1 Project Bootstrap & Bangla Utilities:** Initialize Next.js (App Router) + TypeScript + Tailwind CSS + shadcn/ui + Sentry (free tier) + `manifest.json` + subsetted `Hind Siliguri` (`font-display: swap`) + `src/lib/i18n/bn.ts` + `src/lib/format/bangla.ts` (Bangla digits `০-৯`, `Asia/Dhaka` dates, structured win-margin formatter).
  - *Done Criteria:* `npm run build` passes; sample Bangla page renders digits, `Asia/Dhaka` date, and crisp font on 3G throttling with zero hardcoded JSX strings.
- [x] **1.2 Database, Prisma `$extends`, Split Zod Rules & Security Helpers:** Implement `prisma/schema.prisma` from `docs/02-SCHEMA.md`, run `npx prisma validate` first, build Prisma `$extends` soft-delete client (noting manual `deletedAt: null` required for nested/aggregate queries), export `TournamentRulesBaseSchema` (defaults: 9 players, 8 overs) + refined `TournamentRulesSchema` (`superRefine` + `migrateTournamentRules`), HMAC-SHA256 phone helper, typable `KG-1042K` check-char generator, and Bangla seed script (24-team Knockout sample).
  - *Done Criteria:* `npx prisma validate` and initial migration succeed; unit tests pass for `.partial()` on `TournamentRulesBaseSchema` and invalid bowler-quota rejection on `TournamentRulesSchema`; seed creates 1 Knockout tournament with sample teams, players, and matches.
- [x] **1.3 Auth (Standard Google OAuth), Staff Authority & Lightweight WebView Banner:** Configure Auth.js with built-in **GoogleProvider**, `TournamentStaff` (`OWNER`/`SCORER`) authorization middleware (never relying on `organizerId`), rate-limiting utility (for profile/phone lookup, captain squad submit, and public registration), and a **lightweight WebView detector banner** ("Chrome ব্রাউজারে খুলুন" + copy link; full fallback deferred to 5.1).
  - *Done Criteria:* Google login works in Android Chrome; non-staff users get `403` on organizer mutations; opening `/organizer` inside Facebook/WhatsApp WebView renders the detector banner cleanly without crashing.
- [x] **1.4 Staff-Only R2 Storage & CDN Cache Helper:** Build Cloudflare R2 presigned upload endpoint strictly gated to `TournamentStaff` (`OWNER`/`SCORER`) writing versioned keys (`og/t/{tid}/m/{mid}-v{v}.webp`), static fallback OG banner asset, and CDN `Cache-Control` + `ETag` helper.
  - *Done Criteria:* Unauthenticated/non-staff upload request returns `401/403`; authenticated `OWNER` uploads test WebP to R2; public route returns valid `ETag` and `304 Not Modified`.
- [x] **1.5 Early Spike — Bangla Canvas / Card Conjunct Test:** Prototype client-side Bangla card generator testing complex conjuncts (`ক্রিকেট`, `টুর্নামেন্ট`, `চ্যাম্পিয়ন`, `স্ট্রাইক রেট`) after `document.fonts.ready`, exporting WebP/PNG on real Android Chrome.
  - *Done Criteria:* Exported card renders zero broken conjuncts on a real Android phone and uploads cleanly to R2 (<200 KB).

---

## Phase 2A: Day-1 Pilot Core Engine — Pure Knockout (6 Atomic Tasks)
- [x] **2.1 Create Tournament & Pitch Presets (9 Players / 8 Overs Default):** Multi-step Bangla form (using `TournamentRulesBaseSchema.pick(...)` per step and `TournamentRulesSchema` on submit) with Pitch cards (`Short Pitch` default 9 players/8 overs, `Full Pitch`, `Custom`), quick player pills (`8, 9, 10, 11`), format locked to **`KNOCKOUT`** (`SINGLE_LEAGUE` & `GROUP_KNOCKOUT` badged "শীঘ্রই আসছে" until `P.4`), status toggle (`DRAFT` vs `ONGOING`), and `publicRegistrationOpen` toggle.
  - *Done Criteria:* Multi-step form validates step-wise without ZodEffects errors, rejects infeasible bowler quotas, creates unique slug, assigns creator as `TournamentStaff.OWNER`, and soft-delete mutates slug cleanly.
- [x] **2.2 Bulk Team Add (24–36 Teams), Zero-Login Captain Squad Link & Approval Queue:**
  - Organizer **Bulk Add textarea** (paste 24–36 team names line-by-line -> 1-click create with auto random-suffix `joinCode`, `registrationOrder`, and instant **"WhatsApp-এ লিঙ্ক পাঠান"** copy/share button per team).
  - **Zero-Login Captain Squad Page (`/squad/[joinCode]`):** Rate-limited, zero-OAuth Bangla form where a captain enters up to `playersPerTeam` (9) player names + optional role/area -> creates Shadow Players (`KG-XXXX`) + `SquadMember (joinedVia: "CAPTAIN_LINK")`. Automatically read-only when `squadLocked = true` or team's first match starts.
  - **Public Team Registration (`/register/[slug]`):** Optional Facebook-post signup form (when `publicRegistrationOpen = true`) submitting Team + Captain + 9 players into organizer's **"অপেক্ষমাণ / Pending"** tab (`approvalStatus: PENDING`) with 1-tap Approve/Reject.
  - Search-first quick-add & U18 (`isMinor`) toggle in organizer team drawer.
  - *Done Criteria:* Organizer adds 24 teams in <10 seconds via Bulk Add; Captain submits 9 players inside WhatsApp WebView with zero login; locked squad rejects edits; public registration stays hidden from fixtures until approved; DB `@@unique([tournamentId, playerId])` blocks duplicate enrollment.
- [x] **2.3 3-Mode Fixtures, Schedule/Ground & Round-by-Round Progression (Bye & Lucky Loser):**
  - Support **3 fixture modes** in any round: (1) **আগে এলে আগে খেলা** (`registrationOrder` rolling pairs), (2) **ডিজিটাল লটারি** (transparent in-app random shuffle draw), (3) **ম্যানুয়াল ম্যাচ** (`Team A vs Team B`).
  - **Round-by-Round Progression ("পরের রাউন্ড সাজান"):** Handles 24 (`24->12->6->4->2`) and 36 (`36->18->9->8->4->2`) teams cleanly with explicit **বাই (Bye)** assignment, **লাকি লুজার (Lucky Loser)** selection (`luckyLoserRound`), or manual pairings. Cleanly handles 3 remaining teams (`24 -> 12 -> 6 -> 3 -> Final`) where 1 team selected via lottery or manual pick receives a Bye directly to the Final while the other 2 play the Semi-Final.
  - Schedule & Ground editor (`scheduledAt` in `Asia/Dhaka`, `groundName`) + 1-tap `Walkover`. Fixtures work cleanly even with 0 players entered.
  - *Done Criteria:* 24-team mock flow runs `24 -> 12 -> 6` and bridges `6 -> 4` cleanly via both Bye and Lucky Loser options; all 3 fixture modes work; organizer sets match time & ground name.
- [x] **2.4 Quick Result Entry, Inline Match-Day Player Add & Auto-Suggest MoM:** 60-second Bangla Quick Result form copying `rulesSnapshotJson` on start, entering Team A/B scores + optional shortened-match `allottedBalls`, optional `MatchLineup`, top 2–4 batter/bowler lines (`PlayerMatchStats.isPartial`) with **2-second Inline Player Add** (creates Shadow Player + `SquadMember` right inside the picker for teams that skipped pre-registration), structured result (`BY_RUNS`/`BY_WICKETS`/`TIE`/`SUPER_OVER`), top-3 Auto-Suggest MoM chips, auto-locking the teams' Captain Squad Links, and marking loser `isEliminated = true`.
  - *Done Criteria:* Saving a Quick Result works for teams with 0 pre-registered players via Inline Add, writes `InningsSummary` + `PlayerMatchStats`, highlights accurate top-3 MoM suggestions, and locks both teams' Captain Squad Links.
- [x] **2.5 Edit Saved Quick Result & Next-Round Re-Advance / Block:** Build "Edit Result" flow for completed matches inside a DB transaction: update scores/MoM/winner; if next linked match (or old winner's next-round match) is `SCHEDULED` or not yet created, cleanly reverse `isEliminated` / `nextMatchSlot` and re-advance the new winner; if next-round match is already `LIVE`/`COMPLETED`, **block winner change** with Bangla warning (still allowing stat/MoM typo fixes); increment `Match.ogVersion += 1`, clear stale `ogImageUrl`, and revalidate public routes.
  - *Done Criteria:* Integration tests pass for (a) editing winner before next round starts (updates winner/elimination cleanly), (b) blocking winner change once next-round match is `LIVE`/`COMPLETED`, and (c) bumping `ogVersion`.
- [x] **2.6 Tournament Leaderboards (Soft-Delete Safe):** Build pure Tournament Leaderboard queries & UI for **সর্বোচ্চ রান (Top Runs)**, **সর্বোচ্চ উইকেট (Top Wickets)**, **সর্বোচ্চ ছক্কা (Most Sixes)**, and **সর্বোচ্চ ম্যান অব দ্য ম্যাচ (Most MoM)** with **explicit `deletedAt: null`** filters on all `aggregate`/`groupBy`/nested queries (never relying on `$extends` alone). *(Points Table & NRR deferred to Post-Day-1 Task `P.4`.)*
  - *Done Criteria:* Unit/integration tests verify accurate leaderboard rankings AND prove that a soft-deleted match is completely excluded from all 4 leaderboards.

---

## Phase 3A: Day-1 Pilot Public Hub, 3 Viral Knockout Cards & Deploy (3 Tasks — **GO-LIVE CUT-LINE**)
- [x] **3.1 Zero-Login Public Hub (`/t/[slug]` — Round-Wise Tabs) & Match Scorecard (`/m/[id]`):** Fast CDN-cached mobile Bangla views (returning `404` for `DRAFT`/deleted tournaments), displaying **Round-Wise Tabs** (`১ম রাউন্ড | ২য় রাউন্ড | কোয়ার্টার | সেমি | ফাইনাল` — crisp for 24–36 teams on mobile), Today's Matches (with time & ground), Lucky Loser / Bye badges, Leaderboards, Match Scorecard (enforcing U18 privacy flags), and a prominent 1-tap **"লিঙ্ক কপি / WhatsApp-এ শেয়ার করুন"** button on both hub and match pages.
  - *Done Criteria:* `DRAFT` tournament returns `404`; 24-team published tournament renders smoothly on mobile via Round-Wise Tabs under 2s on simulated 3G with zero login wall and working copy/WhatsApp share button.
- [x] **3.2 3 Core Viral Knockout Bangla Cards + Versioned R2 OG Preview:** *(Optional Claude Polish)* Client-side generators for the 3 essential Knockout share cards: (1) **"আজকের খেলা" Fixture Card** (match time & ground), (2) **Match Result & Man of the Match Card**, (3) **Tournament Champion Card**. Staff-only upload to versioned R2 key (`-v{ogVersion}.webp`) + static tournament-branded fallback OG image when ungenerated.
  - *Done Criteria:* All 3 cards render crisp Bangla conjuncts on real Android Chrome; sharing `/m/[id]` or `/t/[slug]` on WhatsApp/Facebook displays the uploaded card as `og:image`; editing a match result bumps `ogVersion` and refreshes the preview without stale cache.
- [x] **3.3 Day-1 Pilot Production Deploy & 24-Team Smoke Test:** Deploy to Vercel + Neon/Supabase + Cloudflare R2 + Sentry; run 1 complete mock 24-team Knockout progression smoke test on real Android phones.
  - *Done Criteria:* Full flow (Bulk 24 teams -> Captain Squad Link inside WhatsApp WebView -> Rolling/Lottery fixtures -> `24->12->6->4` Bye/Lucky Loser -> Quick Result + Inline Player Add -> Edit Result -> 3 Bangla Cards -> WhatsApp OG preview) passes in production with zero Sentry errors.

---

## Phase 2B & 3B: Post-Day-1 Pilot Polish (4 Tasks — Ship Right After First Tournament)
- [x] **P.1 Printable A4 Paper Scoresheet:** Build clean A4 printable paper scoresheet (`/organizer/tournaments/[id]/print-sheet`) tailored to 9-player / 8-over matches for Quick Result backup on the ground.
  - *Done Criteria:* Prints cleanly on 1 A4 page from desktop or mobile browser.
- [x] **P.2 Admin Duplicate-Player Merge Tool:** Build UI + transactional merge handler following `docs/02-SCHEMA.md` Conflict Rule (keep primary row on team/match unique conflicts, drop secondary conflicting row, set `mergedIntoPlayerId`).
  - *Done Criteria:* Merging two duplicate players who appeared in the same team or match succeeds with zero unique-constraint errors and preserves primary stats.
- [x] **P.3 Rate-Limited Pilot Analytics (`AnalyticsEvent`):** Wire `tournament_created` and `match_completed` (with `actorUserId` for repeat-organizer tracking) plus rate-limited public `card_downloaded` / `share_tapped` events and a simple founder stats page.
  - *Done Criteria:* Rapid public spam taps are rate-limited (`429`); founder view shows tournaments per organizer and card download counts.
- [x] **P.4 League & `GROUP_KNOCKOUT` Engine (Points Table, NRR & Points Card):** Re-enable `SINGLE_LEAGUE` and `GROUP_KNOCKOUT` in 2.1 form; implement Group Draw, pure Points Table & Shortened-Match NRR calculator (`allottedBalls`, Super Over/Walkover/Bye excluded, `manualRank`, explicit `deletedAt: null`), `A1 vs B2` / `B1 vs A2` slot fill + group-edit reversal/block, and **Points Table Bangla Card**.
  - *Done Criteria:* Unit tests pass for shortened-match (`4-over` all-out) NRR, Super Over exclusion, `manualRank`, deleted-match exclusion, and 8-team `GROUP_KNOCKOUT` semi-final slot fill/block.

---

## Phase 4 (v1.1): Live Ball-by-Ball Scoring & True Offline PWA (4 Tasks)
- [x] **4.1 Pure Scoring Reducer + 5 Golden Fixtures (`src/lib/cricket/scoring-reducer.ts`):** *(Optional Claude Polish)* Shared client/server pure reducer handling `BALL`, `BATTER_IN`, `BOWLER_CHANGE`, `RETIRED`, append-only `UNDO`, `runsRan`, Wide/No-Ball wicket matrix, and Last Man Stands.
  - *Done Criteria:* All 5 golden fixtures in `src/lib/cricket/__fixtures__/` pass 100%.
- [x] **4.2 Service Worker, IndexedDB Queue & Epoch Sync API:** Configure Serwist/Workbox Service Worker caching `/scorer/[matchId]` + `MatchLineup`, request `navigator.storage.persist()`, build `POST /api/matches/[id]/events/batch` checking `scorerEpoch` (`409 STALE_SCORER_EPOCH`), and add JSON backup export/copy button.
  - *Done Criteria:* Airplane Mode mid-over allows scoring 6 balls + Undo, offline reload without losing state, and clean sync on reconnect; stale-epoch phone is rejected.
- [x] **4.3 Scorer Staff PIN-Link & Sunlight-Readable Keypad UI:** Allow `OWNER` to issue `TournamentStaff.SCORER` PIN-links + "Take Over Scoring" (`scorerEpoch++`) + thumb-friendly (`>= 48px`) one-handed keypad + mid-match switch to Quick Result fallback.
  - *Done Criteria:* Non-organizer scorer runs a match outdoors via PIN-link; organizer takeover locks out previous phone cleanly.
- [x] **4.4 Incremental Live Spectator Polling:** Update `/m/[id]` to poll `GET /api/public/matches/[id]/live?since=seq` every 10–15s with `ETag`/`304` and Page Visibility pause when backgrounded.
  - *Done Criteria:* Idle polls return `304 Not Modified`; zero requests fire when tab is hidden.

---

## Phase 5 (v1.2): Individual Player Self-Onboarding & Permanent Passport Layer (4 Tasks)
- [ ] **5.1 Individual Player Invite Flow (`/join/[joinCode]`) + Full WebView Fallback:** Mobile Bangla join page with full WebView fallback (`intent://` Android Chrome redirect + magic-link/organizer-assisted fallback), 1-Tap Join for returning logged-in players, and 30-second signup for new players.
  - *Done Criteria:* Returning player joins in 1 tap with zero re-entry; opening `/join/[joinCode]` inside Facebook/WhatsApp WebView guides player into Chrome or completes fallback join.
- [ ] **5.2 Client-Side Photo Crop & R2 Upload:** Browser 1:1 square cropper + WebP compression (`80–120 KB`) uploading directly to Cloudflare R2 via authenticated presigned URL, with shield fallback avatar when skipped or U18-hidden.
  - *Done Criteria:* 5 MB phone photo compresses to <=120 KB WebP in browser and uploads cleanly on 3G.
- [ ] **5.3 Instant Official Bangla Player Card:** *(Optional Claude Polish)* Auto-generated BPL-style Player Card right after registration with 1-tap Download & Share.
  - *Done Criteria:* Player downloads crisp Bangla Player Card within 2 seconds of submitting join form.
- [ ] **5.4 Public Player Passport (`/p/[khelaghorId]`) & Shadow Claiming:** `noindex`, rate-limited public career profile (computing `matchesPlayed` from `MatchLineup`, enforcing `isPublic`/U18 flags) + Google-backed "Claim My Profile" flow merging Captain/Organizer-entered Shadow Profiles into permanent player accounts.
  - *Done Criteria:* Claiming a Shadow Profile merges past history without duplicate rows; no public player-list endpoint exists.

---

## Phase 6: Post-Pilot Scale & Monetization Backlog (DO NOT BUILD YET)
- [ ] Plug Upstash Redis into `src/lib/cache.ts` when concurrent live viewers exceed 1,000
- [ ] Organizer Digital Sponsor Slot Manager
- [ ] Pro Card Themes & Watermark-Free Print-Ready HD Certificates (bKash/Nagad)
- [ ] Player Hire / Local Auction Marketplace
- [ ] Permanent Club Profiles, Facebook Login & Android TWA Wrapper
