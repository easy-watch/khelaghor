# Khelaghor (খেলাঘর) — Tech Stack, Platform Risks & Multi-AI Workflow (v5 — Final)

---

## 1. Pragmatic Tech Stack (Fast Day-1 Knockout Pilot, Ready for 10k+ Scale)

| Layer | Pilot v1.0 Choice | Scale Upgrade (Post-Pilot) | Rationale |
|---|---|---|---|
| **App & UI** | Next.js (App Router) + TypeScript + Tailwind CSS + shadcn/ui | Same | Highest AI code accuracy; crisp mobile-first PWA. |
| **Database & ORM** | PostgreSQL (Neon or Supabase pooled) + Prisma (`$extends` + explicit nested/aggregate soft-delete) + Zod | Read replicas if needed | Relational integrity for brackets, squads, and Player Passport; pooled connections prevent exhaustion. |
| **Public Caching** | **Vercel/Cloudflare CDN (`s-maxage=5`) + `ETag`/`304`** | Introduce an explicit cache adapter (not yet implemented) and evaluate Upstash Redis if >1k concurrent viewers | Avoids premature Redis ops during Pilot while staying 100% cache-ready for 10k+ tournaments. |
| **Photos & OG Cards** | **Cloudflare R2** (Zero Egress Fees, Staff-only presigned upload) | Same | Millions of card/photo views cost $0 bandwidth. |
| **Auth** | Auth.js (**Built-in `GoogleProvider`** for organizers) + **Zero-Login Captain Squad Link** | Full WebView fallback (5.1) + Facebook Login later | Organizers log in on Chrome; captains submit squads directly in WhatsApp/FB WebView with zero OAuth friction. |
| **Offline PWA (v1.1)** | **Serwist / Workbox Service Worker** + IndexedDB (`idb`) + `navigator.storage.persist()` | Same | Guarantees offline app-shell load + ball persistence during rural 3G dropouts. |
| **Monitoring & Metrics** | **Sentry** (free tier) + Manual Pilot Log (Day-1) -> `AnalyticsEvent` (`P.3`) | PostHog / Plausible if needed | Catches field bugs immediately and tracks organizer retention via `actorUserId`. |

---

## 2. Bangladesh Platform Risks & Concrete Mitigations

| Real-World Risk | Built-In Architectural Mitigation |
|---|---|
| **FB/Messenger/WhatsApp WebView blocks Google OAuth** | 1. **Captain Squad Link (`/squad/[joinCode]`)** uses **ZERO OAuth** — captains submit 9 player names right inside WhatsApp/FB WebView seamlessly.<br>2. Organizer routes detect embedded WebView (`FBAN`, `FBAV`, `Instagram`, `WhatsApp`) and show a lightweight Bangla banner ("Chrome ব্রাউজারে খুলুন" + copy link). Full player fallback ships in `5.1`. |
| **Fake Teams Spamming Public Facebook Registration Link** | Public `/register/[slug]` submissions are strictly rate-limited and land in `approvalStatus = PENDING` ("অপেক্ষমাণ") — they NEVER appear in public hub or fixtures until approved by `TournamentStaff`. |
| **Shared Captain Link Tampering** | Captain links use random-suffix `joinCode`, rate limiting, and **auto-lock** (`squadLocked = true` or once the team's first match starts). |
| **WhatsApp/FB Stale OG Cache & Missing Card Previews** | 1. Static tournament-branded fallback OG image whenever `ogImageUrl` is null.<br>2. Client renders card -> uploads to **staff-only** presigned R2 URL using **versioned key** (`og/t/{tid}/m/{mid}-v{ogVersion}.webp`).<br>3. Every result edit increments `ogVersion`, forcing WhatsApp/FB to fetch the fresh card URL. |
| **Bangla Conjuncts Breaking in Canvas / `html-to-image`** | Dedicated **Task 1.5 Early Spike** verifies complex Bangla conjuncts (`ক্রিকেট`, `টুর্নামেন্ট`, `চ্যাম্পিয়ন`, `যুক্তাক্ষর`) after `document.fonts.ready` on real Android Chrome before building full cards. |
| **Prisma `$extends` Soft-Delete Leaks in Aggregates** | `$extends` auto-filters top-level reads only; ALL nested `include`/`select`, `aggregate`, and `groupBy` queries (Leaderboards in `2.6`, NRR in `P.4`) MUST explicitly pass `deletedAt: null` and be covered by a deleted-match exclusion test. |
| **BD Phone Brute-Force & Enumeration Oracle** | Normalize phone to `+8801XXXXXXXXX` and hash with `HMAC-SHA256(phone, PHONE_HMAC_SECRET)`. Strictly **rate-limit** phone-search endpoints so attackers cannot probe whether a number is registered. |
| **Player ID Enumeration & Under-18 Privacy** | `KG-1042K` is a typable ID (check char catches typos, NOT security). Enforce real privacy via `isPublic`, `isMinor` (`hidePhotoPublicly: true` by default), **no public player-list endpoint**, `<meta name="robots" content="noindex">` on `/p/[khelaghorId]`, and IP rate limits. |
| **Accidental `DRAFT` Leak or Slug Lockout** | Public `/t/[slug]` & `/m/[id]` explicitly return `404` for `DRAFT`/`ARCHIVED` tournaments; soft-deleting a tournament frees its slug via `-deleted-{ts}`. |
| **True Offline Reload Fails Without Service Worker (v1.1)** | Install Serwist/Workbox Service Worker precaching `/scorer/[matchId]` + `MatchLineup`, call `navigator.storage.persist()`, guard writes with incrementing `scorerEpoch`, and provide 1-tap JSON backup export. |

---

## 3. Clean Multi-AI Execution Workflow (3 Tools Only)

| AI Tool | Role | Exact Responsibility |
|---|---|---|
| **Gemini Pro** | **Architect** | Architecture reviews, slicing tricky tasks, and root-cause debugging (after Antigravity hits Strike 2). |
| **Antigravity** | **Builder (90% of work)** | Multi-file coding, Prisma migrations, UI assembly, and automated checks via `.agent/skills/khelaghor-builder/SKILL.md`. |
| **Claude Free** | **Specialist (Surgical)** | Only 2 isolated high-craft tasks: (1) BPL-style Viral Bangla Cards (`3.2` / `5.3`), (2) Pure TypeScript Scoring Reducer + Golden Tests (`4.1` / v1.1). |

### Daily Build Loop
1. **Pick 1 Task:** Next unchecked `[ ]` item in `docs/04-STAGE-TRACKER.md` (strictly inside the **14-task Day-1 Cut-Line** first).
2. **Execute in Antigravity:** Follows `.agent/rules/` and `SKILL.md`, verifies Done Criteria.
3. **Real Android Test:** Check Bangla rendering, 3G load speed, and WhatsApp WebView Captain Link on an actual phone.
4. **Git Commit:** Commit working code immediately before starting the next task.

> **Current implementation note:** There is no `src/lib/cache.ts` yet. Public endpoints currently rely on their response cache headers and CDN behavior; do not import or depend on an Upstash cache adapter until it is implemented and documented.
5. **2-Strike Rule:** Stop after 2 failed fix attempts on the same bug; send the diagnostic bundle to Gemini Pro.
