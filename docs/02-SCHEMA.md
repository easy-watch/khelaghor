# Khelaghor (খেলাঘর) — Database Schema & Data Model (v5 — Interview-Locked Final)

**Principle:** *Design First, Build Later.* Supports Day-1 Pure Knockout (24–36 teams, Bulk Add, Zero-Login Captain Squad Link, Pending Approval Queue, 3-Mode Fixtures, Round-by-Round Bye/Lucky Loser) while keeping League/NRR, Live Ball-by-Ball (`MatchEvent`), and Player Passport (`v1.2`) cleanly modeled with zero breaking rewrites.

**Database:** PostgreSQL (Neon / Supabase with Connection Pooling)
**ORM:** Prisma (with `$extends` top-level soft-delete + explicit nested/aggregate filters)

---

## 1. Key Schema Decisions & Invariants
1. **Captain Zero-Login Squad Link & Pending Approval Queue:**
   - `Tournament.publicRegistrationOpen` enables optional public team registration (for Facebook posts). Submissions land in `TournamentTeam.approvalStatus = PENDING` so fake teams cannot enter fixtures until approved by `TournamentStaff`.
   - `TournamentTeam.registrationOrder` tracks entry order for **"আগে এলে আগে খেলা" (Registration Order)** fixtures.
   - `TournamentTeam.squadLocked` (plus automatic lock once the team has a `LIVE`/`COMPLETED` match) prevents tampering after a Captain Squad Link (`/squad/[joinCode]`) is shared.
2. **Round-by-Round Progression (24–36 Teams + Bye & Lucky Loser):**
   - `Match.roundNumber` (`1, 2, 3...`) powers mobile **Round-Wise Tabs** (`Round 1 | Round 2 | Quarter | Semi | Final`) and Round-by-Round generation.
   - `TournamentTeam.luckyLoserRound Int?` records if an eliminated team was promoted back into a specific round as a **Lucky/Best Loser** (e.g., bridging `6 -> 4` or `9 -> 8`) without breaking match history.
3. **Strict Same-Tournament Player Uniqueness (Day-1 DB-Enforced):** `SquadMember` enforces `@@unique([tournamentId, playerId])`. If a future cup needs mid-tournament cross-team transfers, migrate to a raw SQL partial unique index `WHERE "isActive" = true`.
4. **Shortened-Match NRR Ready (`allottedBalls`):** `InningsSummary.allottedBalls` stays in schema from Day-1 (used when League/NRR ships in `P.4`).
5. **Partial Quick Result Stats & Career Matches Count:** `PlayerMatchStats.isPartial` flags Quick Result top-performer entries. Career **`matchesPlayed` is calculated from `MatchLineup`**, NOT from `PlayerMatchStats`.
6. **Versioned Staff-Only OG Keys (`ogVersion`):** `Match.ogVersion` and `Tournament.ogVersion` increment on every edit (`og/t/{tid}/m/{mid}-v{ogVersion}.webp`) to defeat aggressive WhatsApp/Facebook OG caching.
7. **Single Authority (`TournamentStaff`):** `Tournament.organizerId` is strictly a creator audit field. ALL authorization checks MUST query `TournamentStaff` (`OWNER` / `SCORER`).
8. **Soft Delete (`$extends` Caveat + Slug Reuse):**
   - NEVER cascade-delete `Tournament`, `Match`, or `PlayerMatchStats`.
   - Prisma `$extends` (`src/lib/db.ts`) auto-injects `deletedAt: null` on top-level `findUnique`, `findFirst`, `findMany`, and `count`.
   - **CRITICAL PRISMA LIMITATION:** `$extends` does **NOT** filter `deletedAt: null` inside **nested `include`/`select`**, **`aggregate`**, **`groupBy`**, **`update`**, or **`delete`**. Every Leaderboard `groupBy`/`aggregate` and nested relation include MUST manually pass `deletedAt: null` (and `match: { deletedAt: null }`).
   - Soft-deleting a `Tournament` mutates `slug = `${slug}-deleted-${Date.now()}`` to free the clean slug.
9. **Duplicate Player Merge Conflict Rule (Phase P.2):** Inside a single DB transaction, reassign `SquadMember`, `MatchLineup`, `PlayerMatchStats`, and `Match.momPlayerId` from secondary `B` to primary `A`. On unique-constraint collision (`(tournamentId)` / `(teamId)` / `(matchId)`), **keep primary `A`'s row** and delete/soft-delete secondary `B`'s conflicting row before updating remaining rows, then set `B.mergedIntoPlayerId = A.id` and `B.deletedAt = now()`.

---

## 2. Shared Zod Contract for `rulesJson` (`src/lib/cricket/rules-schema.ts`)

Split into `TournamentRulesBaseSchema` (pure `ZodObject` for `.pick()`/`.partial()` in multi-step forms) and `TournamentRulesSchema` (`.superRefine()` bowler-quota check for persistence). Defaults reflect Phase 0 interviews (**9 players, 8 overs**):

```ts
import { z } from "zod";

export const CURRENT_RULES_SCHEMA_VERSION = 1;

export const TiebreakCriterionEnum = z.enum([
  "POINTS",
  "NRR",
  "HEAD_TO_HEAD",
  "WINS",
  "LOTTERY",
]);

// Pure ZodObject — safe for .pick() / .partial() / .extend() in multi-step UI forms
export const TournamentRulesBaseSchema = z.object({
  schemaVersion: z.number().int().min(1).default(CURRENT_RULES_SCHEMA_VERSION),
  playersPerTeam: z.number().int().min(3).max(15).default(9),
  oversPerInnings: z.number().int().min(1).max(50).default(8),
  ballsPerOver: z.number().int().min(4).max(8).default(6),
  lastManStands: z.boolean().default(true),
  wideRuns: z.number().int().min(0).max(2).default(1),
  wideRebowl: z.boolean().default(true),
  noBallRuns: z.number().int().min(0).max(2).default(1),
  noBallRebowl: z.boolean().default(true),
  maxOversPerBowler: z.number().int().min(1).max(15).default(2),
  // League/Group rules kept in schema for Post-Day-1 Task P.4
  pointsWin: z.number().int().default(2),
  pointsTie: z.number().int().default(1),
  pointsAbandoned: z.number().int().default(1),
  pointsLoss: z.number().int().default(0),
  tiebreakOrder: z
    .array(TiebreakCriterionEnum)
    .default(["POINTS", "NRR", "HEAD_TO_HEAD", "LOTTERY"]),
});

// Full refined schema — use on final form submit & server persistence
export const TournamentRulesSchema = TournamentRulesBaseSchema.superRefine(
  (rules, ctx) => {
    if (rules.oversPerInnings > rules.maxOversPerBowler * rules.playersPerTeam) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["maxOversPerBowler"],
        message: "oversPerInnings cannot exceed maxOversPerBowler * playersPerTeam",
      });
    }
    if (rules.maxOversPerBowler > rules.oversPerInnings) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["maxOversPerBowler"],
        message: "maxOversPerBowler cannot exceed oversPerInnings",
      });
    }
  }
);

export type TournamentRules = z.infer<typeof TournamentRulesSchema>;

export function migrateTournamentRules(raw: unknown): TournamentRules {
  return TournamentRulesSchema.parse(raw);
}
```

---

## 3. Prisma Schema Blueprint (`prisma/schema.prisma`)

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider  = "postgresql"
  url       = env("DATABASE_URL")
  directUrl = env("DIRECT_URL")
}

enum PitchType {
  SHORT_PITCH
  FULL_PITCH
  CUSTOM
}

enum TournamentFormat {
  KNOCKOUT       // Primary Day-1 format (24-36 teams typical)
  GROUP_KNOCKOUT // UI enabled in Post-Day-1 Task P.4
  SINGLE_LEAGUE  // UI enabled in Post-Day-1 Task P.4
}

enum TournamentStatus {
  DRAFT
  REGISTRATION_OPEN
  ONGOING
  COMPLETED
  ARCHIVED
}

enum TeamApprovalStatus {
  PENDING
  APPROVED
  REJECTED
}

enum StaffRole {
  OWNER
  SCORER
}

enum PlayingRole {
  BATTER
  BOWLER
  ALL_ROUNDER
  WICKET_KEEPER
}

enum ScoringMode {
  QUICK_RESULT
  BALL_BY_BALL
}

enum MatchStatus {
  SCHEDULED
  LIVE
  COMPLETED
  ABANDONED
  WALKOVER
}

enum MatchResultType {
  BY_RUNS
  BY_WICKETS
  TIE
  SUPER_OVER
  WALKOVER
  ABANDONED
  BYE
}

enum MatchEventKind {
  BALL
  BATTER_IN
  BOWLER_CHANGE
  RETIRED
  UNDO
}

enum RetiredReason {
  HURT
  OUT
}

enum ExtraType {
  NONE
  WIDE
  NO_BALL
  BYE
  LEG_BYE
  PENALTY
}

enum WicketType {
  BOWLED
  CAUGHT
  RUN_OUT
  STUMPED
  LBW
  HIT_WICKET
  OTHER
}

model User {
  id              String            @id @default(cuid())
  email           String?           @unique
  googleId        String?           @unique
  phoneHmac       String?           @unique // HMAC-SHA256 with server secret
  name            String
  avatarUrl       String?
  createdAt       DateTime          @default(now())
  updatedAt       DateTime          @updatedAt

  playerProfile   Player?
  tournaments     Tournament[]      @relation("CreatedTournaments")
  staffRoles      TournamentStaff[]
  analyticsEvents AnalyticsEvent[]
}

model Player {
  id                 String             @id @default(cuid())
  seqNo              Int                @unique @default(autoincrement())
  khelaghorId        String             @unique // Typable ID with check char, e.g., "KG-1042K" (NOT security)
  userId             String?            @unique // Null for Shadow Profiles until claimed
  user               User?              @relation(fields: [userId], references: [id])

  name               String
  username           String?            @unique
  photoUrl           String?            // Cloudflare R2 URL (client-compressed WebP)
  phoneHmac          String?            // HMAC-SHA256(normalizedPhone, PHONE_HMAC_SECRET)

  // Privacy-safe location (NEVER store street address)
  district           String?
  upazila            String?
  area               String?            // Village / Union / College name

  playingRole        PlayingRole        @default(ALL_ROUNDER)
  battingStyle       String?            // "RIGHT_HAND" | "LEFT_HAND"
  bowlingStyle       String?            // "FAST" | "SPIN" | "MEDIUM" | "UNDERARM"

  // Privacy & Under-18 protection
  isMinor            Boolean            @default(false)
  isPublic           Boolean            @default(true)
  hidePhotoPublicly  Boolean            @default(false) // Default true when isMinor = true

  // Player Passport, Merge & Future Hire/Auction readiness
  isClaimed          Boolean            @default(false)
  isAvailableForHire Boolean            @default(false)
  mergedIntoPlayerId String?            // Set when duplicate shadow profile is merged
  careerStatsJson    Json?              // Merge-time cached career summary; refresh/recompute policy must be maintained by player merge workflows.

  deletedAt          DateTime?
  createdAt          DateTime           @default(now())
  updatedAt          DateTime           @updatedAt

  squadMemberships   SquadMember[]
  matchLineups       MatchLineup[]
  matchStats         PlayerMatchStats[]
  momMatches         Match[]            @relation("ManOfTheMatch")

  @@index([district, upazila])
  @@index([phoneHmac])
  @@index([name, area])
  @@index([deletedAt])
}

model Club {
  id          String           @id @default(cuid())
  name        String
  shortName   String           // Max 4-6 chars for scoreboard/cards
  logoUrl     String?
  area        String?
  createdById String?
  deletedAt   DateTime?
  createdAt   DateTime         @default(now())

  teams       TournamentTeam[]
}

model Tournament {
  id                     String            @id @default(cuid())
  slug                   String            @unique // On soft-delete, append "-deleted-{ts}" to free slug
  organizerId            String            // Creator audit field ONLY; authority checked via TournamentStaff
  organizer              User              @relation("CreatedTournaments", fields: [organizerId], references: [id])

  name                   String
  venue                  String?
  district               String?
  upazila                String?
  startDate              DateTime?
  pitchType              PitchType         @default(SHORT_PITCH)
  format                 TournamentFormat  @default(KNOCKOUT)
  status                 TournamentStatus  @default(DRAFT) // Public hub MUST return 404 for DRAFT/ARCHIVED
  publicRegistrationOpen Boolean           @default(false) // Enables public Facebook team signup -> PENDING queue

  rulesSchemaVersion     Int               @default(1)
  rulesJson              Json              // Validated via TournamentRulesSchema
  sponsorsJson           Json?             // Organizer digital sponsor slots
  ogImageUrl             String?           // Versioned client-rendered R2 URL (fallback static banner if null)
  ogVersion              Int               @default(1)

  archivedAt             DateTime?
  deletedAt              DateTime?
  createdAt              DateTime          @default(now())
  updatedAt              DateTime          @updatedAt

  staff                  TournamentStaff[]
  teams                  TournamentTeam[]
  squadMembers           SquadMember[]
  matches                Match[]

  @@index([organizerId])
  @@index([status, deletedAt])
}

model TournamentStaff {
  id            String     @id @default(cuid())
  tournamentId  String
  tournament    Tournament @relation(fields: [tournamentId], references: [id])
  userId        String?    // Linked user account (optional if using PIN-link scorer)
  user          User?      @relation(fields: [userId], references: [id])
  label         String     // e.g., "Main Organizer", "Field Scorer 1"
  role          StaffRole  @default(SCORER)
  scorerPinHash String?    // Optional hashed PIN for dedicated field scorer link (v1.1)
  isActive      Boolean    @default(true)
  createdAt     DateTime   @default(now())

  @@unique([tournamentId, userId])
  @@index([tournamentId])
}

model TournamentTeam {
  id                String             @id @default(cuid())
  tournamentId      String
  tournament        Tournament         @relation(fields: [tournamentId], references: [id])

  clubId            String?
  club              Club?              @relation(fields: [clubId], references: [id])

  name              String
  shortName         String             // Max 4-6 chars (e.g., "TGR")
  themeColor        String?            @default("#16a34a")
  joinCode          String             @unique // Random suffix: e.g., "tiger-xi-7k2m" (Captain Squad Link)

  // Public Facebook registration & Captain Squad Link controls
  approvalStatus    TeamApprovalStatus @default(APPROVED) // PENDING for public FB signups until committee approves
  registrationOrder Int?               // Sequence for "আগে এলে আগে খেলা" (Registration Order) fixtures
  captainName       String?
  captainPhoneHmac  String?            // HMAC-SHA256 for organizer contact/dedupe (never exposed publicly)
  registrationOpen  Boolean            @default(true)
  requireApproval   Boolean            @default(false)
  squadLocked       Boolean            @default(false) // Auto-locked once first match starts or organizer locks

  // Knockout progression & League fields
  groupName         String?            // "A", "B", "C", "D" (Post-Day-1 Task P.4)
  pointsAdjustment  Int                @default(0)
  manualRank        Int?               // Committee rank override (Post-Day-1 Task P.4)
  isEliminated      Boolean            @default(false)
  luckyLoserRound   Int?               // Set to roundNumber when promoted as Lucky/Best Loser (e.g., 6 -> 4)

  deletedAt         DateTime?
  createdAt         DateTime           @default(now())

  squad             SquadMember[]
  lineups           MatchLineup[]
  matchesAsTeamA    Match[]            @relation("TeamAMatches")
  matchesAsTeamB    Match[]            @relation("TeamBMatches")
  wonMatches        Match[]            @relation("WonMatches")

  @@index([tournamentId, approvalStatus])
}

model SquadMember {
  id           String         @id @default(cuid())
  tournamentId String         // Denormalized to enforce single-team enrollment per tournament
  tournament   Tournament     @relation(fields: [tournamentId], references: [id])
  teamId       String
  team         TournamentTeam @relation(fields: [teamId], references: [id])
  playerId     String
  player       Player         @relation(fields: [playerId], references: [id])

  jerseyNo     Int?
  isCaptain    Boolean        @default(false)
  isApproved   Boolean        @default(true)
  isActive     Boolean        @default(true)
  joinedVia    String         @default("ORGANIZER") // "ORGANIZER" | "CAPTAIN_LINK" | "INLINE_MATCH" | "INVITE_LINK" | "SEARCH"
  createdAt    DateTime       @default(now())

  @@unique([teamId, playerId])
  @@unique([tournamentId, playerId])
  @@index([teamId])
  @@index([playerId])
}

model Match {
  id                   String           @id @default(cuid())
  tournamentId         String
  tournament           Tournament       @relation(fields: [tournamentId], references: [id])

  matchNo              Int
  roundNumber          Int              @default(1) // 1, 2, 3... powers Round-Wise Tabs & Round-by-Round Progression
  roundName            String           // "১ম রাউন্ড", "২য় রাউন্ড", "কোয়ার্টার ফাইনাল", "সেমিফাইনাল", "ফাইনাল"
  bracketPosition      Int?
  isBye                Boolean          @default(false)
  groundName           String?          // Per-match ground/field for "আজকের খেলা" cards

  // Nullable so later-round slots can be pre-created before winners are known
  teamAId              String?
  teamA                TournamentTeam?  @relation("TeamAMatches", fields: [teamAId], references: [id])
  teamASource          String?          // e.g., "Winner M1" or "লাকি লুজার"

  teamBId              String?
  teamB                TournamentTeam?  @relation("TeamBMatches", fields: [teamBId], references: [id])
  teamBSource          String?          // e.g., "Winner M2" or "বাই"

  // Optional bracket progression pointer (used when rounds are linked)
  nextMatchId          String?
  nextMatch            Match?           @relation("BracketProgression", fields: [nextMatchId], references: [id])
  previousMatches      Match[]          @relation("BracketProgression")
  nextMatchSlot        String?          // "A" | "B"

  scoringMode          ScoringMode      @default(QUICK_RESULT)
  status               MatchStatus      @default(SCHEDULED)

  // Frozen snapshot of Tournament.rulesJson copied at match start
  rulesSchemaVersion   Int              @default(1)
  rulesSnapshotJson    Json?

  tossJson             Json?            // { wonByTeamId, decision: "BAT" | "BOWL" }

  // Structured result (Bangla text rendered at display time via i18n util)
  winnerTeamId         String?
  winnerTeam           TournamentTeam?  @relation("WonMatches", fields: [winnerTeamId], references: [id])
  resultType           MatchResultType?
  marginRuns           Int?
  marginWickets        Int?
  marginBallsRemaining Int?
  tieBreakerType       String?          // "SUPER_OVER" | "TOSS" | "COMMITTEE"

  momPlayerId          String?
  momPlayer            Player?          @relation("ManOfTheMatch", fields: [momPlayerId], references: [id])

  // Versioned client-rendered Result Card uploaded to Cloudflare R2 (staff-only upload)
  ogImageUrl           String?
  ogVersion            Int              @default(1)

  // Incrementing scorer handoff epoch (rejects stale offline phone events after takeover)
  scorerEpoch          Int              @default(1)

  scheduledAt          DateTime?
  completedAt          DateTime?
  deletedAt            DateTime?
  createdAt            DateTime         @default(now())
  updatedAt            DateTime         @updatedAt

  lineups              MatchLineup[]
  innings              InningsSummary[]
  playerStats          PlayerMatchStats[]

  @@index([tournamentId, roundNumber])
  @@index([tournamentId, status])
  @@index([status])
  @@index([deletedAt])
}

model MatchLineup {
  id           String         @id @default(cuid())
  matchId      String
  match        Match          @relation(fields: [matchId], references: [id])
  teamId       String
  team         TournamentTeam @relation(fields: [teamId], references: [id])
  playerId     String
  player       Player         @relation(fields: [playerId], references: [id])

  battingOrder Int?
  isPlayingXI  Boolean        @default(true)
  isSubstitute Boolean        @default(false)

  @@unique([matchId, playerId])
  @@index([matchId, teamId])
}

model InningsSummary {
  id                  String       @id @default(cuid())
  matchId             String
  match               Match        @relation(fields: [matchId], references: [id])

  inningsNo           Int          // 1, 2 (3, 4 for Super Over)
  isSuperOver         Boolean      @default(false) // Excluded from NRR calculation
  battingTeamId       String
  bowlingTeamId       String

  runs                Int          @default(0)
  wickets             Int          @default(0)
  legalBalls          Int          @default(0)
  allottedBalls       Int?         // Actual ball quota (handles shortened night/rain matches)
  extrasJson          Json?        // { wide, noBall, bye, legBye, penalty }

  currentStrikerId    String?
  currentNonStrikerId String?      // Nullable in Last Man Stands mode
  currentBowlerId     String?

  lastEventSeq        Int          @default(0)
  isCompleted         Boolean      @default(false)
  updatedAt           DateTime     @updatedAt

  events              MatchEvent[]

  @@unique([matchId, inningsNo])
  @@index([matchId])
}

model MatchEvent {
  id               String         @id @default(cuid())
  clientUuid       String         @unique
  inningsId        String
  innings          InningsSummary @relation(fields: [inningsId], references: [id])

  eventKind        MatchEventKind @default(BALL)
  sequenceNo       Int
  scorerEpoch      Int            @default(1)

  targetClientUuid String?

  incomingPlayerId String?
  outgoingPlayerId String?
  retiredReason    RetiredReason?

  overNo           Int?
  ballInOver       Int?
  strikerId        String?
  nonStrikerId     String?
  bowlerId         String?

  runsOffBat       Int            @default(0)
  runsRan          Int            @default(0)
  extraType        ExtraType      @default(NONE)
  extraRuns        Int            @default(0)
  isLegalDelivery  Boolean        @default(true)

  isWicket         Boolean        @default(false)
  wicketType       WicketType?
  outPlayerId      String?
  fielderId        String?

  createdAt        DateTime       @default(now())

  @@index([inningsId, sequenceNo])
  @@index([targetClientUuid])
}

model PlayerMatchStats {
  id            String    @id @default(cuid())
  matchId       String
  match         Match     @relation(fields: [matchId], references: [id])
  playerId      String
  player        Player    @relation(fields: [playerId], references: [id])
  teamId        String

  runs          Int       @default(0)
  ballsFaced    Int       @default(0)
  fours         Int       @default(0)
  sixes         Int       @default(0)
  isOut         Boolean   @default(false)
  dismissalText String?

  ballsBowled   Int       @default(0)
  runsConceded  Int       @default(0)
  wickets       Int       @default(0)
  maidens       Int       @default(0)

  catches       Int       @default(0)
  runOuts       Int       @default(0)
  stumpings     Int       @default(0)

  isPartial     Boolean   @default(false)
  impactPoints  Float     @default(0)

  deletedAt     DateTime?

  @@unique([matchId, playerId])
  @@index([matchId])
  @@index([playerId])
}

model AnalyticsEvent {
  id           String   @id @default(cuid())
  eventName    String   // "tournament_created" | "match_completed" | "card_downloaded" | "share_tapped"
  actorUserId  String?
  actorUser    User?    @relation(fields: [actorUserId], references: [id])
  tournamentId String?
  matchId      String?
  metaJson     Json?
  createdAt    DateTime @default(now())

  @@index([eventName, createdAt])
  @@index([actorUserId, eventName])
  @@index([tournamentId])
}
```
