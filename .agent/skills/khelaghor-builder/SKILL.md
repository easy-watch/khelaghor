---
name: khelaghor-builder
description: Step-by-step execution SOP for building Khelaghor (খেলাঘর) across the 14-task Day-1 Pure Knockout Cut-Line, Post-Day-1 Polish, Live Scoring v1.1, and Player Passport v1.2. Use whenever implementing tasks, updating Prisma schema, generating viral Bangla cards, or building scoring logic.
---

# Khelaghor Builder Skill (Antigravity Execution SOP — v5 Final)

Follow this exact operating procedure for every development task in the Khelaghor repository. Phase 0 (Organizer Interviews) is COMPLETE — start directly from **Task 1.1**.

## Required Reference Docs (Read Only What Is Needed)
- `docs/04-STAGE-TRACKER.md` — **Always read first.** Single source of truth for active phase, 14-task Day-1 Cut-Line, next unchecked `[ ]` task, and exact **Done Criteria**.
- `docs/01-PLAN.md` — Product vision, interview-locked Knockout defaults (24–36 teams, 9 players, 8 overs), Captain Squad Link + Approval flow, and Pilot Validation Metrics.
- `docs/02-SCHEMA.md` — Prisma schema, split `TournamentRulesBaseSchema` + refined `TournamentRulesSchema`, `$extends` + manual nested/aggregate soft-delete rule, and merge conflict rules.
- `docs/03-SCORING-RULES.md` — 9-player/8-over pitch presets, 3-mode fixtures, Round-by-Round Progression (Bye & Lucky Loser for 24/36 teams), Quick Result + Inline Player Add + Edit/Re-Advance, and v1.1 reducer contract.
- `docs/05-ARCHITECTURE.md` — Stack, Auth.js `GoogleProvider` + WebView banner, Zero-Login Captain Link security, versioned staff-only R2 OG pipeline, rate limits, and multi-AI workflow.

---

## Standard Task Execution Protocol (5 Steps)

### Step 1: Context Sync
1. Open `docs/04-STAGE-TRACKER.md` and locate the **exact next single unchecked `[ ]` task** in the active phase.
2. Read its **Done Criteria** and only the relevant sections of `docs/02-SCHEMA.md`, `docs/03-SCORING-RULES.md`, or `docs/05-ARCHITECTURE.md`.
3. Verify all prerequisite tasks are `[x]`. Stop and inform the user if a prerequisite is missing.

### Step 2: Scope Lock
Before writing code, briefly announce:
- **Active Phase & Task:** Exact ID and title from `04-STAGE-TRACKER.md`.
- **Done Criteria:** Restate the exact completion condition.
- **Files to Create/Modify:** Concise file list.
- **Out-of-Scope Guard:** Confirm no later-phase tasks (e.g., Points Table/NRR or v1.1 Live Scoring) are leaking into this prompt.

### Step 3: Clean Implementation
- Follow every rule in `.agent/rules/khelaghor-guardrails.md`.
- Put all Bengali strings in `src/lib/i18n/bn.ts` and format digits/dates (`Asia/Dhaka`) via `src/lib/format/bangla.ts`.
- Enforce all organizer/scorer permissions via `TournamentStaff` (never solely via `Tournament.organizerId`).
- Remember `$extends` soft-delete limits: ALWAYS pass `deletedAt: null` explicitly in nested `include`/`select`, `aggregate`, and `groupBy` queries. Never expose `DRAFT` tournaments on public routes.

### Step 4: Automated Verification (2-Strike Rule)
1. Run `npx prisma validate` (whenever schema changes), `npx tsc --noEmit`, `npm run lint`, and unit tests when applicable.
2. Verify EVERY item in the task's **Done Criteria**.
3. **2-Strike Bug Rule:** If an error fails to resolve after **2 focused fix attempts**, STOP immediately. Output the exact stack trace, relevant file snippets, and a concise diagnostic bundle for Gemini Pro (Architect).

### Step 5: Tracker Update & Handover
Once verified:
1. Mark the task `[x]` in `docs/04-STAGE-TRACKER.md`.
2. Give a **3-Point Real Android Phone Test Checklist**.
3. Provide a ready-to-run `git add` + `git commit -m "..."` command.

---

## Specialist Handoff (Claude Free Polish)
Offer to pause for optional Claude Free polish on only 2 high-craft isolated components:
1. **Viral Bangla Cards (Task 3.2 & Task 5.3):** "আজকের খেলা" Fixture Card, Match Result & MoM Card, Tournament Champion Card, and Official Player Card.
2. **Pure Cricket Scoring Reducer + Golden Fixtures (Phase 4 / v1.1):** `src/lib/cricket/scoring-reducer.ts`.
