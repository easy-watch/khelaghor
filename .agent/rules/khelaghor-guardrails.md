# Khelaghor (খেলাঘর) — Always-On Engineering Guardrails (v5 — Interview-Locked Final)

These rules apply to EVERY prompt, file edit, and code generation task in this repository.

## 1. Product Identity & Tech Stack
- **Product:** Khelaghor (খেলাঘর) — Bangla-first grassroots cricket tournament management PWA for Bangladesh (24–36 team local knockout cups, night short-pitch & full-pitch tournaments).
- **Ground-Truth Defaults (Locked from Phase 0 Organizer Interviews):**
  - Primary Format on Day-1: **Pure Knockout** (typically 24–36 teams, supports any count; NO Points Table/NRR on Day-1).
  - Default Rules: **9 players/team** (quick pills: 8, 9, 10, 11) and **8 overs/innings** (editable).
  - Squad Reality: Players are often submitted the night before by captains or on match day at the ground. Fixtures MUST work with zero players entered; Quick Result MUST allow 2-second inline player add.
- **Stack:** Next.js (App Router), TypeScript (strict), Tailwind CSS, shadcn/ui, Prisma ORM + PostgreSQL (Neon/Supabase pooled), Cloudflare R2 (images & OG cards), Auth.js (built-in `GoogleProvider` for organizers + lightweight WebView banner), Sentry (error monitoring). Upstash Redis sits behind `src/lib/cache.ts` and is deferred until post-pilot scale (>1k concurrent viewers).
- **Localization & Typography:**
  - All UI copy MUST live in `src/lib/i18n/bn.ts` (never scatter hardcoded strings in JSX).
  - Use `src/lib/format/bangla.ts` for Bangla digits (`০-৯`), `Asia/Dhaka` timezone formatting, and structured match result rendering.
  - Use subsetted Bangla web fonts (`Hind Siliguri` / `Noto Sans Bengali`) with `font-display: swap` for slow 3G.

## 2. Non-Negotiable Architecture Rules
1. **Day-1 Minimum Cut-Line First (14 Tasks):** Ship **Phase 1 (5) + Phase 2A (6) + Phase 3A (3) = 14 tasks** FIRST (Pure Knockout + Bulk Team Add + Zero-Login Captain Squad Link + 3-Mode Fixtures & Round-by-Round Progression + Quick Result + Leaderboards + Public Hub + 3 Viral Knockout Cards) BEFORE Post-Day-1 Polish (`P.1`–`P.4`) and BEFORE v1.1 Live Ball-by-Ball Scoring.
2. **Zero-Login Frictionless Flows:**
   - Public tournament hubs, fixtures, scorecards, and cards require **zero login**.
   - **Captain Squad Entry (`/squad/[joinCode]`)** MUST require **zero login** so captains can fill 9 player names directly inside WhatsApp/Facebook in-app browsers without hitting Google OAuth WebView blocks. Protect via random-suffix `joinCode`, rate limiting, and auto-lock (`squadLocked = true` or once the team's first match starts).
   - Public Facebook Team Registration submissions MUST enter `approvalStatus = PENDING` and NEVER appear in fixtures until an organizer (`TournamentStaff`) approves them.
3. **Never Assume Power-of-2 Brackets:** Local cups run 24, 36, or odd team counts (`24 -> 12 -> 6 -> 4` or `36 -> 18 -> 9 -> 8 -> 4`). NEVER force a rigid 32-team tree. Use **Round-by-Round Progression** with explicit **Bye**, **Lucky Loser**, and **Manual Match** controls, and display mobile schedules via **Round-Wise Tabs** (`Round 1 | Round 2 | Quarter | Semi | Final`).
4. **No Hardcoded Cricket Rules:** Use `TournamentRulesBaseSchema` (`z.object`) for step-wise UI validation and `TournamentRulesSchema` (`.superRefine()` feasibility check) for full submission/persistence. Freeze `Match.rulesSnapshotJson` at match start and keep `InningsSummary.allottedBalls` ready for shortened night matches.
5. **Public Visibility & Under-18 Privacy:**
   - **NEVER expose `DRAFT`, `ARCHIVED`, or soft-deleted tournaments on public `/t/[slug]` or `/m/[id]` routes** (return `404`).
   - Respect `Player.isMinor`, `isPublic`, and `hidePhotoPublicly` flags — U18 profiles default to hiding photos publicly.
6. **Client-Rendered Cards + Versioned Staff-Only R2 OG Previews:**
   - Render all Bangla cards client-side (zero server CPU / zero Satori Bangla conjunct bugs).
   - Presigned R2 upload URLs for OG cards MUST be restricted to authenticated `TournamentStaff` (`OWNER`/`SCORER`) ONLY.
   - Use **versioned R2 keys** (`og/t/{tid}/m/{mid}-v{ogVersion}.webp`) and increment `ogVersion` on every result edit to defeat aggressive WhatsApp/Facebook OG caching. Always provide a static tournament-branded fallback OG image when `ogImageUrl` is null.
7. **Single Authority & Safe Soft Delete:**
   - **Authorization comes exclusively from `TournamentStaff` (`OWNER` / `SCORER`).** `Tournament.organizerId` is strictly a creator audit field.
   - NEVER cascade-delete `Tournament`, `Match`, or `PlayerMatchStats`.
   - Use a Prisma `$extends` client extension to auto-filter `deletedAt: null` on top-level reads, **AND ALWAYS pass explicit `deletedAt: null` manually inside nested `include`/`select`, `aggregate`, `groupBy`, `update`, and `delete` queries** (`$extends` does NOT cover those automatically). Free soft-deleted tournament slugs via `slug + "-deleted-" + timestamp`.
8. **Event-Sourced Scoring Only (v1.1):** NEVER mutate totals directly (`runs += 4`) during ball-by-ball scoring. Append immutable `MatchEvent` rows (`BALL`, `BATTER_IN`, `BOWLER_CHANGE`, `RETIRED`, `UNDO`) with `clientUuid` and incrementing `scorerEpoch`. Undo is ALWAYS an append-only `UNDO` event targeting a prior `clientUuid`. Client and server MUST share `src/lib/cricket/scoring-reducer.ts`.
9. **Security, Privacy & Rate-Limiting Hygiene:**
   - NEVER hash Bangladeshi phone numbers with plain SHA-256. Always use `HMAC-SHA256(normalizedPhone, process.env.PHONE_HMAC_SECRET)`.
   - `KG-1042K` is a typable ID with a typo-catching check char — NOT security. Enforce real privacy via `isPublic`/`isMinor`, **no public player-list endpoint**, `noindex` on `/p/[khelaghorId]`, and **rate limiting** on profile lookups, phone search (prevents registration oracle), captain squad submissions, public team registration, and analytics endpoints.
10. **Strict 1-Task Scope:** Execute ONLY ONE unchecked task from `docs/04-STAGE-TRACKER.md` per prompt and verify its exact Done Criteria before marking `[x]`.
