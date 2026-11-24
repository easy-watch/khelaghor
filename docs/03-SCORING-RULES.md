# Khelaghor (খেলাঘর) — Grassroots Cricket Scoring & Knockout Logic (v5 — Interview-Locked)

Single source of truth for local knockout fixtures (24–36 teams), Round-by-Round Progression, Quick Result + Inline Player Add + Edit/Re-Advance (Day-1), Leaderboards, and v1.1 Event-Sourced Live Scoring.

---

## 1. Pitch Presets (`Tournament.rulesJson` — Locked from Phase 0)

Step 1 of Create Tournament shows 3 cards: **Short Pitch (Default)**, **Full Pitch**, and **Custom**, with quick-select pills for players (`8, 9, 10, 11`) and overs (`6, 8, 10, 12`). Starting a match copies `rulesJson` into `Match.rulesSnapshotJson` so later edits never alter past matches.

```json
// Preset A: SHORT_PITCH (Phase 0 Ground-Truth Default: 9 players, 8 overs)
{
  "schemaVersion": 1,
  "playersPerTeam": 9,
  "oversPerInnings": 8,
  "ballsPerOver": 6,
  "lastManStands": true,
  "wideRuns": 1,
  "wideRebowl": true,
  "noBallRuns": 1,
  "noBallRebowl": true,
  "maxOversPerBowler": 2,
  "pointsWin": 2,
  "pointsTie": 1,
  "pointsAbandoned": 1,
  "pointsLoss": 0,
  "tiebreakOrder": ["POINTS", "NRR", "HEAD_TO_HEAD", "LOTTERY"]
}

// Preset B: FULL_PITCH
{
  "schemaVersion": 1,
  "playersPerTeam": 11,
  "oversPerInnings": 12,
  "ballsPerOver": 6,
  "lastManStands": false,
  "wideRuns": 1,
  "wideRebowl": true,
  "noBallRuns": 1,
  "noBallRebowl": true,
  "maxOversPerBowler": 3,
  "pointsWin": 2,
  "pointsTie": 1,
  "pointsAbandoned": 1,
  "pointsLoss": 0,
  "tiebreakOrder": ["POINTS", "NRR", "HEAD_TO_HEAD", "LOTTERY"]
}
```

---

## 2. 3-Mode Fixtures & Round-by-Round Progression (24–36 Teams)

Local knockout tournaments commonly run **24 or 36 teams** (neither is a power of 2: `24 -> 12 -> 6 -> 4 -> 2` or `36 -> 18 -> 9 -> 8 -> 4 -> 2`). Therefore, Khelaghor uses **Round-by-Round Progression** instead of forcing a rigid 32-team tree.

### 3 Fixture Generation Modes (Available in Any Round)
1. **আগে এলে আগে খেলা (Registration Order / Rolling Match):** Pairs approved teams sequentially by `registrationOrder` (`Team 1 vs Team 2`, `Team 3 vs Team 4`) so Match 1 can start immediately before all 36 teams arrive.
2. **ডিজিটাল লটারি (Transparent In-App Shuffle):** Shuffles all eligible teams in the current round with a clean visual draw in front of captains and pairs them randomly.
3. **মাঠের লটারি / ম্যানুয়াল (Manual Pick):** Committee draws paper chits on the ground and picks `Team A vs Team B` in 5 seconds.

### Handling Non-Power-of-2 Rounds (e.g., 6 teams -> 4, or 9 teams -> 8)
When organizer clicks **"পরের রাউন্ড সাজান"** with `N` advancing teams:
- If `N` is an even power of 2 (`16, 8, 4, 2`): directly generate `N/2` pairings via any of the 3 modes.
- If `N` is awkward (`24, 18, 12, 9, 6, 3` or any odd count): show 3 explicit organizer choices:
  1. **বাই (Bye) দিন:** Select `K` teams (manually or via lottery) to receive a `Match(isBye: true, status: COMPLETED, winnerTeamId: teamId, resultType: BYE)` advancing directly to the next round (e.g., from 6 teams: 2 Byes + 4 play 2 matches -> 4 Semi-Finalists).
  2. **লাকি / বেস্ট লুজার (Lucky Loser) যোগ করুন:** Select 1 (or more) eliminated team from the completed round (sorting candidates by closest loss margin or committee choice), set `TournamentTeam.luckyLoserRound = nextRoundNumber` and `isEliminated = false`, and include them in the next round draw (e.g., from 6 teams: 3 matches -> 3 winners + 1 Lucky Loser = 4 Semi-Finalists).
  3. **ম্যানুয়াল ম্যাচ বানান:** Let the committee freely create any custom pairings.

### Zero-Squad Fixture Rule
Fixtures and **"আজকের খেলা"** cards MUST work even when a team currently has **0 players** entered (since captains often submit names the night before or at the ground).

---

## 3. Pilot v1.0 Mode: Quick Result, Inline Player Add & Edit/Re-Advance

### Saving a Quick Result (Task 2.4)
1. Organizer enters:
   - Team A & Team B `runs / wickets / overs` + optional shortened-match `allottedOvers` (`InningsSummary.allottedBalls`).
   - Top 2–4 Batter & Bowler lines (`PlayerMatchStats.isPartial = true` when full XI is not entered). **Inline 2-Second Player Add:** If a team's squad is empty or missing a player on match day, organizer can type the player's name right inside the Quick Result dropdown to create a Shadow Player (`KG-XXXX`) + `SquadMember (joinedVia: "INLINE_MATCH")` immediately without leaving the screen.
   - Structured Result (`BY_RUNS`, `BY_WICKETS`, `TIE`, `SUPER_OVER`, `WALKOVER`, `ABANDONED`).
2. **Auto-Lock Captain Link:** Once a team's first match becomes `LIVE` or `COMPLETED`, its Captain Squad Link (`/squad/[joinCode]`) automatically becomes read-only.
3. **Career Matches Count Rule:** Career `matchesPlayed` is computed ONLY from `MatchLineup` (not `PlayerMatchStats`).
4. **Auto-Suggest Man of the Match (`src/lib/cricket/mom-suggest.ts`):**
   - `impactPoints = (runs * 1) + (fours * 1) + (sixes * 2) + (wickets * 20) + ((catches + runOuts + stumpings) * 10) + (winningTeamBonus ? 5 : 0)`
   - Top 3 players appear as 1-tap chips; organizer confirms or overrides.

### Editing / Correcting a Saved Quick Result (Task 2.5)
1. **If `nextMatchId` is null OR `nextMatch.status === SCHEDULED`:**
   - Update `InningsSummary`, `PlayerMatchStats`, `Match`, and team `isEliminated` flags inside a DB transaction.
   - If `winnerTeamId` changed and `nextMatch` exists, **reverse the previous `nextMatchSlot` and re-advance the new winner**.
   - If no linked `nextMatchId` exists (Round-by-Round mode), check if the old winner already has a `LIVE`/`COMPLETED` match in `roundNumber + 1`; if so, block winner change with warning!
2. **If `nextMatch` (or next-round match for old winner) is `LIVE` or `COMPLETED`:**
   - **BLOCK** winner change with Bangla warning: *"পরবর্তী রাউন্ডের ম্যাচ ইতিমধ্যে শুরু হয়ে গেছে — বিজয়ী পরিবর্তন করতে হলে পরবর্তী ম্যাচটি আগে সংশোধন করুন।"* (Still allow fixing batter runs/MoM typos.)
3. **Cache & OG Invalidation:** Every result edit MUST increment `Match.ogVersion += 1`, clear stale `ogImageUrl`, and revalidate public hub/match routes.

---

## 4. Leaderboards (Day-1 Task 2.6) & Deferred Points Table/NRR (Post-Day-1 Task P.4)

### Day-1 Leaderboards (Task 2.6)
- Pure Knockout tournaments highlight **Top Runs**, **Top Wickets**, **Most Sixes**, and **Most Man of the Match** awards across the tournament.
- **Mandatory Soft-Delete Rule:** All `groupBy`/`aggregate` and nested queries MUST manually specify `deletedAt: null` on `PlayerMatchStats` AND `match: { deletedAt: null, status: "COMPLETED" }` (Prisma `$extends` does NOT auto-filter aggregates).

### Post-Day-1 Points Table & Shortened-Match NRR (Task P.4)
- Read `pointsWin`, `pointsTie`, `pointsAbandoned`, `pointsLoss`, and `tiebreakOrder` from `Tournament.rulesJson` + `TournamentTeam.pointsAdjustment` + `TournamentTeam.manualRank`.
- Include ONLY `isSuperOver === false` regular innings from `COMPLETED` (`deletedAt: null`) matches; exclude `Super Over`, `WALKOVER`, `ABANDONED`, `BYE`.
- When bowled all-out before finishing overs, count **`innings.allottedBalls`** (handles shortened night matches accurately).

---

## 5. v1.1 Pure Event-Sourced Scoring Reducer (`src/lib/cricket/scoring-reducer.ts`)

**Shared Module Rule:** Both scorer PWA client and server batch-sync API MUST import the exact same pure TypeScript module:
`computeInningsState(events: MatchEvent[], rules: TournamentRules, lineup: MatchLineup[]) -> InningsState`

*(Deferred to Phase 4 / v1.1.)*

### Event Kinds (`MatchEvent.eventKind`)
1. **`BALL`**: `runsOffBat`, `runsRan`, `extraType`, `extraRuns`, `isLegalDelivery`, optional wicket fields.
2. **`BATTER_IN`**: Incoming batter (`incomingPlayerId`).
3. **`BOWLER_CHANGE`**: New bowler (`incomingPlayerId`).
4. **`RETIRED`**: Non-ball retirement (`outgoingPlayerId`, `incomingPlayerId`, `retiredReason: HURT | OUT`).
5. **`UNDO`**: Append-only reversal pointing to `targetClientUuid` (supporting chained undos).

### Strike Rotation & Wicket Matrix on Extras
- Swap strike mid-over when `runsRan % 2 === 1` (and at legal over-end), unless Last Man Stands (`nonStrikerId === null`).
- **Legal Ball:** All `WicketType` valid (bowler credited except `RUN_OUT`, `OTHER`).
- **WIDE:** `STUMPED`, `RUN_OUT`, `HIT_WICKET`, `OTHER` valid (bowler credited for `STUMPED`, `HIT_WICKET`).
- **NO_BALL / BYE / LEG_BYE:** `RUN_OUT`, `OTHER` only (bowler NOT credited).

### Required Golden Test Fixtures (`src/lib/cricket/__fixtures__/`)
1. `short-pitch-last-man-stands.json` (9-player, 8-over innings down to last batter standing)
2. `wide-and-noball-wickets.json`
3. `append-only-undo-over-boundary.json`
4. `retired-hurt-and-return.json`
5. `super-over-and-shortened-nrr.json`

### v1.1 Offline Sync & Epoch Contract
- Serwist/Workbox Service Worker precaches `/scorer/[matchId]` + `MatchLineup` + `rulesSnapshotJson`; requests `navigator.storage.persist()`.
- Local IndexedDB write first -> batch sync with `scorerEpoch` (`409 STALE_SCORER_EPOCH` rejects stale devices after organizer takeover) + 1-tap JSON backup export.
