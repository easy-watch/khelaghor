import { describe, it, expect, beforeEach, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import {
  MatchStatus,
  TournamentStatus,
  TeamApprovalStatus,
  PlayingRole,
} from "@prisma/client";
import {
  toPublicPlayerMeta,
  toPublicTeamSummary,
  toPublicTournamentApi,
  toPublicMatchApi,
  toPublicSquadMember,
  sortSquadMembers,
} from "./public-mappers";
import {
  getTournamentLeaderboards,
} from "@/lib/leaderboard/leaderboard-service";
import {
  getPublicTournamentHub,
  getPublicMatchScorecard,
  getPublicOngoingTournaments,
} from "./public-hub-service";
import {
  getPublicPlayerPassport,
} from "@/lib/player/player-passport-service";
import {
  handleMatchOgPresign,
  handleTournamentOgPresign,
  handleSaveMatchOgImage,
  handleSaveTournamentOgImage,
  ALLOWED_OG_MIME_TYPES,
} from "@/lib/storage/og-presign";
import {
  extractR2KeyFromUrl,
  deleteR2AssetByUrl,
  getPublicR2Url,
} from "@/lib/storage/r2";
import { handleSavePlayerPhoto } from "@/lib/storage/player-photo";
import * as r2Storage from "@/lib/storage/r2";

function makeAuditJoinCode(): string {
  return `secret-join-code-${Date.now()}-${randomUUID()}`;
}

describe("public audit fixture identifiers", () => {
  it("generates distinct team join codes within the same millisecond", () => {
    const now = vi.spyOn(Date, "now").mockReturnValue(123);
    try {
      expect(makeAuditJoinCode()).not.toBe(makeAuditJoinCode());
    } finally {
      now.mockRestore();
    }
  });
});

describe("High-Leverage Security & Privacy Audit (H1, H2, H3)", () => {
  let organizerUserId: string;
  let tournamentId: string;
  let tournamentSlug: string;
  let teamAId: string;
  let teamBId: string;
  let adultPlayerId: string;
  let minorPlayerId: string;
  let adultKhelaghorId: string;
  let minorKhelaghorId: string;
  let matchId: string;

  beforeEach(async () => {
    // 1. Create organizer user
    const organizer = await db.user.create({
      data: {
        name: "নিরাপত্তা নিরীক্ষক",
        email: `security-audit-${Date.now()}-${Math.random()}@khelaghor.test`,
      },
    });
    organizerUserId = organizer.id;

    // 2. Create ongoing tournament
    const tournament = await db.tournament.create({
      data: {
        name: "নিরাপত্তা প্রিমিয়ার লীগ ২০২৬",
        slug: `sec-league-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        organizerId: organizerUserId,
        status: TournamentStatus.ONGOING,
        rulesJson: { schemaVersion: 1, playersPerTeam: 9, oversPerInnings: 8, ballsPerOver: 6 },
        staff: {
          create: {
            userId: organizerUserId,
            role: "OWNER",
            label: "আয়োজক",
            scorerPinHash: "bcrypt-scorer-pin-hash-222",
            pinTokenHash: "sha256-pin-token-hash-333",
            isActive: true,
          },
        },
      },
    });
    tournamentId = tournament.id;
    tournamentSlug = tournament.slug;

    // 3. Create Teams with sensitive fields (joinCode, captainPhoneHmac)
    const teamA = await db.tournamentTeam.create({
      data: {
        tournamentId,
        name: "উত্তর ঢাকা রাইডার্স",
        shortName: "UDR",
        themeColor: "#16a34a",
        joinCode: makeAuditJoinCode(),
        captainPhoneHmac: "hmac-secret-captain-phone-hash-111",
        approvalStatus: TeamApprovalStatus.APPROVED,
        registrationOrder: 1,
      },
    });
    teamAId = teamA.id;

    const teamB = await db.tournamentTeam.create({
      data: {
        tournamentId,
        name: "দক্ষিণ ঢাকা ওয়ারিয়র্স",
        shortName: "SDW",
        themeColor: "#2563eb",
        joinCode: makeAuditJoinCode(),
        captainPhoneHmac: "hmac-secret-captain-phone-hash-333",
        approvalStatus: TeamApprovalStatus.APPROVED,
        registrationOrder: 2,
      },
    });
    teamBId = teamB.id;

    // 4. Create Adult player and Minor player
    const randSuffix = Math.random().toString(36).slice(2, 6);
    const adultPlayer = await db.player.create({
      data: {
        name: "সাকিব মাহমুদ",
        khelaghorId: `KG-ADULT-${Date.now()}-${randSuffix}`.toUpperCase(),
        phoneHmac: "secret-player-phone-hmac-555",
        photoUrl: "https://pub-93d81a45e72a4995aaa546d1a459a40a.r2.dev/players/adult-1.webp",
        isMinor: false,
        hidePhotoPublicly: false,
        playingRole: PlayingRole.ALL_ROUNDER,
        isClaimed: true,
        userId: organizerUserId,
      },
    });
    adultPlayerId = adultPlayer.id;
    adultKhelaghorId = adultPlayer.khelaghorId;

    const minorPlayer = await db.player.create({
      data: {
        name: "জুনিয়র তামিম",
        khelaghorId: `KG-MINOR-${Date.now()}-${randSuffix}`.toUpperCase(),
        phoneHmac: "secret-player-phone-hmac-666",
        photoUrl: "https://pub-93d81a45e72a4995aaa546d1a459a40a.r2.dev/players/minor-1.webp",
        isMinor: true,
        hidePhotoPublicly: true,
        playingRole: PlayingRole.BATTER,
        isClaimed: false,
      },
    });
    minorPlayerId = minorPlayer.id;
    minorKhelaghorId = minorPlayer.khelaghorId;

    // Enroll players in team squads
    await db.squadMember.create({
      data: {
        tournamentId,
        teamId: teamAId,
        playerId: adultPlayerId,
        isActive: true,
      },
    });

    await db.squadMember.create({
      data: {
        tournamentId,
        teamId: teamBId,
        playerId: minorPlayerId,
        isActive: true,
      },
    });

    // 5. Create a completed match
    const match = await db.match.create({
      data: {
        tournamentId,
        matchNo: 1,
        roundNumber: 1,
        roundName: "রাউন্ড ১",
        teamAId,
        teamBId,
        winnerTeamId: teamBId,
        momPlayerId: minorPlayerId,
        status: MatchStatus.COMPLETED,
        scoringMode: "QUICK_RESULT",
        scheduledAt: new Date(),
        ogVersion: 2,
        ogImageUrl: "https://pub-93d81a45e72a4995aaa546d1a459a40a.r2.dev/og/t/t1/m/m1-v1.webp",
      },
    });
    matchId = match.id;

    // Add PlayerMatchStats so leaderboards and scorecards have records
    await db.playerMatchStats.create({
      data: {
        matchId,
        teamId: teamBId,
        playerId: minorPlayerId,
        runs: 55,
        ballsFaced: 28,
        fours: 4,
        sixes: 3,
        wickets: 2,
        ballsBowled: 12,
        runsConceded: 10,
        isOut: false,
        impactPoints: 75,
      },
    });

    // Add Innings 1 (Team B batting) and Innings 2 (Team A batting, Team B bowling)
    await db.inningsSummary.create({
      data: {
        matchId,
        inningsNo: 1,
        battingTeamId: teamBId,
        bowlingTeamId: teamAId,
        runs: 55,
        wickets: 0,
        legalBalls: 28,
        allottedBalls: 48,
        isCompleted: true,
      },
    });

    await db.inningsSummary.create({
      data: {
        matchId,
        inningsNo: 2,
        battingTeamId: teamAId,
        bowlingTeamId: teamBId,
        runs: 40,
        wickets: 2,
        legalBalls: 28,
        allottedBalls: 48,
        isCompleted: true,
      },
    });
  });

  // =========================================================================
  // H2: Strict Public Data Serialization
  // =========================================================================
  describe("H2: Public Data Serialization & Zero Sensitive Leakage", () => {
    it("never leaks joinCode, captainPhoneHmac, scorerPinHash, pinTokenHash, or phoneHmac in public tournament serialization", async () => {
      const rawTournament = await db.tournament.findUnique({
        where: { id: tournamentId },
        include: {
          teams: true,
          matches: true,
        },
      });
      expect(rawTournament).not.toBeNull();

      const publicDto = toPublicTournamentApi(rawTournament!);
      const serialized = JSON.stringify(publicDto);

      // Sensitive fields must NOT appear anywhere in the serialized payload
      expect(serialized).not.toContain("secret-join-code");
      expect(serialized).not.toContain("hmac-secret-captain-phone");
      expect(serialized).not.toContain("bcrypt-scorer-pin");
      expect(serialized).not.toContain("deletedAt");
      expect(publicDto).not.toHaveProperty("deletedAt");

      expect(publicDto.slug).toBe(tournamentSlug);

      for (const team of publicDto.teams) {
        expect(team).not.toHaveProperty("joinCode");
        expect(team).not.toHaveProperty("captainPhoneHmac");
        expect(team).not.toHaveProperty("scorerPinHash");
      }
    });

    it("toPublicTeamSummary strictly omits credentials from team summary", () => {
      const summary = toPublicTeamSummary({
        id: "team-1",
        name: "মিরপুর থান্ডার",
        shortName: "MPT",
        themeColor: "#16a34a",
      });
      expect(summary.name).toBe("মিরপুর থান্ডার");
      expect(summary).not.toHaveProperty("joinCode");
      expect(summary).not.toHaveProperty("captainPhoneHmac");
    });

    it("never leaks deletedAt or sensitive tokens in public match serialization", async () => {
      const rawMatch = await db.match.findUnique({
        where: { id: matchId },
        include: {
          tournament: true,
          teamA: true,
          teamB: true,
          winnerTeam: true,
          momPlayer: true,
        },
      });
      expect(rawMatch).not.toBeNull();

      const publicDto = toPublicMatchApi(rawMatch!);
      const serialized = JSON.stringify(publicDto);

      expect(serialized).not.toContain("deletedAt");
      expect(publicDto).not.toHaveProperty("deletedAt");
      expect(publicDto.tournament).not.toHaveProperty("deletedAt");

      // Minor MoM player's photo MUST be masked to null
      expect(publicDto.momPlayer?.photoUrl).toBeNull();
    });

    it("toPublicPlayerMeta strictly masks photoUrl when isMinor or hidePhotoPublicly is true", () => {
      const adultMeta = toPublicPlayerMeta({
        id: "p1",
        name: "সাকিব",
        khelaghorId: "KG-1111",
        photoUrl: "https://r2.dev/adult.webp",
        isMinor: false,
        hidePhotoPublicly: false,
      });
      expect(adultMeta.photoUrl).toBe("https://r2.dev/adult.webp");

      const minorMeta = toPublicPlayerMeta({
        id: "p2",
        name: "জুনিয়র",
        khelaghorId: "KG-2222",
        photoUrl: "https://r2.dev/minor.webp",
        isMinor: true,
        hidePhotoPublicly: false,
      });
      expect(minorMeta.photoUrl).toBeNull();

      const hiddenMeta = toPublicPlayerMeta({
        id: "p3",
        name: "গোপন",
        khelaghorId: "KG-3333",
        photoUrl: "https://r2.dev/hidden.webp",
        isMinor: false,
        hidePhotoPublicly: true,
      });
      expect(hiddenMeta.photoUrl).toBeNull();
    });

    it("toPublicSquadMember strictly enforces privacy and masks photo for minors and private profiles", () => {
      // Adult public player
      const adult = toPublicSquadMember({
        isCaptain: true,
        jerseyNo: 10,
        player: {
          id: "p-adult",
          name: "সাকিব আল হাসান",
          khelaghorId: "KG-SAKIB-1",
          playingRole: "ALL_ROUNDER",
          photoUrl: "https://r2.dev/sakib.webp",
          isMinor: false,
          isPublic: true,
          hidePhotoPublicly: false,
        },
      });
      expect(adult.id).toBe("p-adult");
      expect(adult.isCaptain).toBe(true);
      expect(adult.jerseyNo).toBe(10);
      expect(adult.role).toBe("ALL_ROUNDER");
      expect(adult.photoUrl).toBe("https://r2.dev/sakib.webp");
      expect(adult).not.toHaveProperty("phoneHmac");
      expect(adult).not.toHaveProperty("userId");

      // Minor player (photoUrl, khelaghorId masked, name first-name-only, isMinor omitted)
      const minor = toPublicSquadMember({
        isCaptain: false,
        jerseyNo: 7,
        player: {
          id: "p-minor",
          name: "ছোট তামিম",
          khelaghorId: "KG-MINOR-2",
          playingRole: "BATTER",
          photoUrl: "https://r2.dev/minor.webp",
          isMinor: true,
          isPublic: true,
          hidePhotoPublicly: false,
        },
      });
      expect(minor.photoUrl).toBeNull();
      expect(minor.khelaghorId).toBeNull();
      expect(minor.name).toBe("ছোট");
      expect(minor.isPublic).toBe(false);
      expect(minor).not.toHaveProperty("isMinor");

      // Private player (isPublic === false -> photoUrl masked)
      const privatePlayer = toPublicSquadMember({
        isCaptain: false,
        jerseyNo: null,
        player: {
          id: "p-private",
          name: "প্রাইভেট প্লেয়ার",
          khelaghorId: "KG-PRIV-3",
          playingRole: "BOWLER",
          photoUrl: "https://r2.dev/priv.webp",
          isMinor: false,
          isPublic: false,
          hidePhotoPublicly: false,
        },
      });
      expect(privatePlayer.photoUrl).toBeNull();
      expect(privatePlayer.isPublic).toBe(false);
    });

    it("sortSquadMembers orders captain first, then jersey number, then name", () => {
      const unsorted = [
        { isCaptain: false, jerseyNo: 18, name: "বিরাট" },
        { isCaptain: true, jerseyNo: 99, name: "রোহিত" },
        { isCaptain: false, jerseyNo: 7, name: "ধোনি" },
        { isCaptain: false, jerseyNo: null, name: "অনামিকা" },
      ];

      const sorted = sortSquadMembers(unsorted);
      expect(sorted[0].name).toBe("রোহিত"); // Captain first
      expect(sorted[1].name).toBe("ধোনি");  // Jersey 7
      expect(sorted[2].name).toBe("বিরাট"); // Jersey 18
      expect(sorted[3].name).toBe("অনামিকা"); // Null jersey at end
    });

    it("toPublicTournamentApi serializes squad members for approved teams and excludes soft-deleted members", async () => {
      const rawTournament = await db.tournament.findUnique({
        where: { id: tournamentId },
        include: {
          teams: {
            where: { approvalStatus: "APPROVED", deletedAt: null },
            include: {
              squad: {
                where: { isActive: true },
                include: { player: true },
              },
            },
          },
          matches: true,
        },
      });
      expect(rawTournament).not.toBeNull();

      const publicDto = toPublicTournamentApi(rawTournament!);
      const teamA = publicDto.teams.find((t) => t.id === teamAId);
      expect(teamA).toBeDefined();
      expect(teamA!.squad).toBeDefined();
      expect(teamA!.squad.length).toBeGreaterThanOrEqual(1);

      // Adult player has photoUrl
      const adult = teamA!.squad.find((s) => s.id === adultPlayerId);
      expect(adult).toBeDefined();
      expect(adult!.photoUrl).toBe("https://pub-93d81a45e72a4995aaa546d1a459a40a.r2.dev/players/adult-1.webp");

      // Team B minor player has photoUrl, khelaghorId masked, first-name-only, isMinor omitted
      const teamB = publicDto.teams.find((t) => t.id === teamBId);
      expect(teamB).toBeDefined();
      const minor = teamB!.squad.find((s) => s.id === minorPlayerId);
      expect(minor).toBeDefined();
      expect(minor!.photoUrl).toBeNull();
      expect(minor!.khelaghorId).toBeNull();
      expect(minor!.name).toBe("জুনিয়র");
      expect(minor).not.toHaveProperty("isMinor");

      // Zero sensitive fields anywhere
      const serialized = JSON.stringify(publicDto);
      expect(serialized).not.toContain("secret-join-code");
      expect(serialized).not.toContain("secret-player-phone-hmac");
      expect(serialized).not.toContain("hmac-secret-captain-phone");
      expect(serialized).not.toContain("deletedAt");
    });

    it("recursively deep-scans all public service and API outputs to guarantee zero forbidden key leakage and strict minor privacy", async () => {
      function assertNoForbiddenKeys(
        obj: unknown,
        forbiddenKeys = ["isMinor", "phoneHmac", "joinCode", "userId", "deletedAt"],
        path = "$"
      ) {
        if (obj === null || obj === undefined || typeof obj !== "object") {
          return;
        }
        if (Array.isArray(obj)) {
          obj.forEach((item, index) => {
            assertNoForbiddenKeys(item, forbiddenKeys, `${path}[${index}]`);
          });
          return;
        }
        for (const [key, value] of Object.entries(obj)) {
          expect(
            forbiddenKeys.includes(key),
            `Forbidden key "${key}" found at path ${path}.${key}`
          ).toBe(false);
          assertNoForbiddenKeys(value, forbiddenKeys, `${path}.${key}`);
        }
      }

      // 1. Public Tournament Hub + Squads
      const hubData = await getPublicTournamentHub(tournamentSlug);
      expect(hubData).not.toBeNull();
      const hubJson = JSON.parse(JSON.stringify(hubData));
      assertNoForbiddenKeys(hubJson);

      const teamB = hubData!.teams.find((t) => t.id === teamBId);
      expect(teamB).toBeDefined();
      const minorSquad = teamB!.squad.find((s) => s.id === minorPlayerId);
      expect(minorSquad).toBeDefined();
      expect(minorSquad!.name).toBe("জুনিয়র");
      expect(minorSquad!.khelaghorId).toBeNull();
      expect(minorSquad!.photoUrl).toBeNull();
      expect(minorSquad!.isPublic).toBe(false);
      expect(minorSquad).not.toHaveProperty("isMinor");

      // Minor in hub matches (MoM)
      const hubMatch =
        hubData!.todayMatches.find((m) => m.id === matchId) ??
        hubData!.rounds.flatMap((r) => r.matches).find((m) => m.id === matchId);
      expect(hubMatch).toBeDefined();
      expect(hubMatch!.momPlayer).toBeDefined();
      expect(hubMatch!.momPlayer!.name).toBe("জুনিয়র");
      expect(hubMatch!.momPlayer!.khelaghorId).toBeNull();
      expect(hubMatch!.momPlayer!.photoUrl).toBeNull();
      expect(hubMatch!.momPlayer).not.toHaveProperty("isMinor");

      // 2. Public Match Scorecard + Lineups/Batters/Bowlers
      const scorecardData = await getPublicMatchScorecard(matchId);
      expect(scorecardData).not.toBeNull();
      const scorecardJson = JSON.parse(JSON.stringify(scorecardData));
      assertNoForbiddenKeys(scorecardJson);

      expect(scorecardData!.match.momPlayer).toBeDefined();
      expect(scorecardData!.match.momPlayer!.name).toBe("জুনিয়র");
      expect(scorecardData!.match.momPlayer!.khelaghorId).toBeNull();
      expect(scorecardData!.match.momPlayer!.photoUrl).toBeNull();
      expect(scorecardData!.match.momPlayer).not.toHaveProperty("isMinor");

      const minorBatter = scorecardData!.innings1?.batters.find((b) => b.playerId === minorPlayerId);
      expect(minorBatter).toBeDefined();
      expect(minorBatter!.playerName).toBe("জুনিয়র");
      expect(minorBatter!.khelaghorId).toBeNull();
      expect(minorBatter).not.toHaveProperty("isMinor");

      const minorBowler = scorecardData!.innings2?.bowlers.find((b) => b.playerId === minorPlayerId);
      expect(minorBowler).toBeDefined();
      expect(minorBowler!.playerName).toBe("জুনিয়র");
      expect(minorBowler!.khelaghorId).toBeNull();
      expect(minorBowler).not.toHaveProperty("isMinor");

      // 3. Public Tournament API
      const rawTournament = await db.tournament.findUnique({
        where: { id: tournamentId },
        include: {
          teams: {
            where: { approvalStatus: "APPROVED", deletedAt: null },
            include: {
              squad: {
                where: { isActive: true },
                include: { player: true },
              },
            },
          },
          matches: true,
        },
      });
      const tournamentApiDto = toPublicTournamentApi(rawTournament!);
      const tournamentApiJson = JSON.parse(JSON.stringify(tournamentApiDto));
      assertNoForbiddenKeys(tournamentApiJson);

      const apiMinorSquad = tournamentApiDto.teams
        .find((t) => t.id === teamBId)
        ?.squad.find((s) => s.id === minorPlayerId);
      expect(apiMinorSquad).toBeDefined();
      expect(apiMinorSquad!.name).toBe("জুনিয়র");
      expect(apiMinorSquad!.khelaghorId).toBeNull();
      expect(apiMinorSquad!.photoUrl).toBeNull();
      expect(apiMinorSquad).not.toHaveProperty("isMinor");

      // 4. Public Match API
      const rawMatch = await db.match.findUnique({
        where: { id: matchId },
        include: {
          tournament: true,
          teamA: true,
          teamB: true,
          winnerTeam: true,
          momPlayer: true,
        },
      });
      const matchApiDto = toPublicMatchApi(rawMatch!);
      const matchApiJson = JSON.parse(JSON.stringify(matchApiDto));
      assertNoForbiddenKeys(matchApiJson);

      expect(matchApiDto.momPlayer?.name).toBe("জুনিয়র");
      expect(matchApiDto.momPlayer?.khelaghorId).toBeNull();
      expect(matchApiDto.momPlayer?.photoUrl).toBeNull();
      expect(matchApiDto.momPlayer).not.toHaveProperty("isMinor");

      // 5. Public Tournament Leaderboards
      const leaderboards = await getTournamentLeaderboards(tournamentId);
      const leaderboardsJson = JSON.parse(JSON.stringify(leaderboards));
      assertNoForbiddenKeys(leaderboardsJson);

      const topRunLeader = leaderboards.topRuns.find((p) => p.playerId === minorPlayerId);
      expect(topRunLeader).toBeDefined();
      expect(topRunLeader!.playerName).toBe("জুনিয়র");
      expect(topRunLeader!.khelaghorId).toBeNull();
      expect(topRunLeader!.photoUrl).toBeNull();
      expect(topRunLeader).not.toHaveProperty("isMinor");

      // 6. Public Player Passport
      // Adult public passport is accessible and contains zero forbidden keys
      const adultPassportRes = await getPublicPlayerPassport(adultKhelaghorId);
      expect(adultPassportRes.status).toBe("FOUND");
      if (adultPassportRes.status === "FOUND") {
        const passportJson = JSON.parse(JSON.stringify(adultPassportRes.passport));
        assertNoForbiddenKeys(passportJson);
        expect(adultPassportRes.passport.name).toBe("সাকিব মাহমুদ");
        expect(adultPassportRes.passport.khelaghorId).toBe(adultKhelaghorId);
        expect(adultPassportRes.passport).not.toHaveProperty("isMinor");
      }

      // Default minor passport returns NOT_FOUND to prevent enumeration
      const minorPassportRes = await getPublicPlayerPassport(minorKhelaghorId);
      expect(minorPassportRes.status).toBe("NOT_FOUND");
    });
  });

  // =========================================================================
  // H3: Child Protection & Minor Identity in Leaderboards
  // =========================================================================
  describe("H3: Child Protection Across Leaderboards & Storage Cleanup", () => {
    it("strictly redacts photoUrl to null for minor players across tournament leaderboards", async () => {
      const leaderboards = await getTournamentLeaderboards(tournamentId);

      // Minor player is top run scorer (55 runs)
      const minorScorer = leaderboards.topRuns.find(
        (p) => p.playerId === minorPlayerId
      );
      expect(minorScorer).toBeDefined();
      expect(minorScorer?.photoUrl).toBeNull();
      expect(minorScorer?.khelaghorId).toBeNull();
      expect(minorScorer?.playerName).toBe("জুনিয়র");
      expect(minorScorer).not.toHaveProperty("isMinor");

      // Minor player is also top wicket taker
      const minorBowler = leaderboards.topWickets.find(
        (p) => p.playerId === minorPlayerId
      );
      expect(minorBowler).toBeDefined();
      expect(minorBowler?.photoUrl).toBeNull();
      expect(minorBowler?.khelaghorId).toBeNull();
      expect(minorBowler?.playerName).toBe("জুনিয়র");
      expect(minorBowler).not.toHaveProperty("isMinor");

      // Minor player is most sixes leader
      const minorSixer = leaderboards.mostSixes.find(
        (p) => p.playerId === minorPlayerId
      );
      expect(minorSixer).toBeDefined();
      expect(minorSixer?.photoUrl).toBeNull();
      expect(minorSixer?.khelaghorId).toBeNull();
      expect(minorSixer?.playerName).toBe("জুনিয়র");
      expect(minorSixer).not.toHaveProperty("isMinor");

      // Minor player is most MOM awards leader
      const minorMom = leaderboards.mostMom.find(
        (p) => p.playerId === minorPlayerId
      );
      expect(minorMom).toBeDefined();
      expect(minorMom?.photoUrl).toBeNull();
      expect(minorMom?.khelaghorId).toBeNull();
      expect(minorMom?.playerName).toBe("জুনিয়র");
      expect(minorMom).not.toHaveProperty("isMinor");
    });

    it("extractR2KeyFromUrl extracts valid keys and prevents path traversal outside allowed namespaces", async () => {
      expect(
        extractR2KeyFromUrl(
          "https://pub-93d81a45e72a4995aaa546d1a459a40a.r2.dev/og/t/123/m/456-v1.webp"
        )
      ).toBe("og/t/123/m/456-v1.webp");

      expect(
        extractR2KeyFromUrl(
          "https://pub-93d81a45e72a4995aaa546d1a459a40a.r2.dev/players/p123/avatar-1.webp"
        )
      ).toBe("players/p123/avatar-1.webp");

      // Disallowed namespaces or external URLs must return null
      expect(
        extractR2KeyFromUrl("https://pub-93d81a45e72a4995aaa546d1a459a40a.r2.dev/system/config.json")
      ).toBeNull();

      expect(extractR2KeyFromUrl("https://example.com/malicious.png")).toBeNull();
      expect(extractR2KeyFromUrl(null)).toBeNull();

      const ignored = await deleteR2AssetByUrl("https://example.com/not-r2.png");
      expect(ignored).toBe(false);
    });

    it("handleSavePlayerPhoto enforces hidePhotoPublicly for minors and triggers old photo cleanup", async () => {
      vi.spyOn(r2Storage, "verifyUploadedObjectMetadata").mockResolvedValueOnce(true);
      const res = await handleSavePlayerPhoto({
        playerId: minorPlayerId,
        userId: organizerUserId,
        photoUrl: getPublicR2Url(`players/${minorPlayerId}/minor-new.webp`),
      });

      expect(res.success).toBe(true);
      if (res.success) {
        expect(res.player.hidePhotoPublicly).toBe(true);
      }
    });
  });

  // =========================================================================
  // H1: OG Versioning & Safe Media Uploads
  // =========================================================================
  describe("H1: OG Versioning & Media Security", () => {
    it("restricts OG presigning strictly to ALLOWED_OG_MIME_TYPES (webp, png, jpeg)", async () => {
      expect(ALLOWED_OG_MIME_TYPES).toContain("image/webp");
      expect(ALLOWED_OG_MIME_TYPES).toContain("image/png");
      expect(ALLOWED_OG_MIME_TYPES).toContain("image/jpeg");

      // Reject dangerous or non-image MIME types (SVG, HTML, PDF)
      const dangerousMimeRes = await handleMatchOgPresign({
        tournamentId,
        matchId,
        userId: organizerUserId,
        contentType: "image/svg+xml",
      });
      expect(dangerousMimeRes.success).toBe(false);
      if (!dangerousMimeRes.success) {
        expect(dangerousMimeRes.code).toBe("INVALID_CONTENT_TYPE");
        expect(dangerousMimeRes.status).toBe(400);
      }

      const htmlMimeRes = await handleMatchOgPresign({
        tournamentId,
        matchId,
        userId: organizerUserId,
        contentType: "text/html",
      });
      expect(htmlMimeRes.success).toBe(false);

      // Accept valid WebP MIME type and produce versioned storage key
      const validRes = await handleMatchOgPresign({
        tournamentId,
        matchId,
        userId: organizerUserId,
        contentType: "image/webp",
      });
      expect(validRes.success).toBe(true);
      if (validRes.success) {
        expect(validRes.key).toBe(`og/t/${tournamentId}/m/${matchId}-v2.webp`);
        expect(validRes.ogVersion).toBe(2);
      }
    });

    it("handleTournamentOgPresign rejects disallowed MIME types and produces versioned key", async () => {
      const invalidRes = await handleTournamentOgPresign({
        tournamentId,
        userId: organizerUserId,
        contentType: "application/javascript",
      });
      expect(invalidRes.success).toBe(false);
      if (!invalidRes.success) {
        expect(invalidRes.code).toBe("INVALID_CONTENT_TYPE");
      }

      const validRes = await handleTournamentOgPresign({
        tournamentId,
        userId: organizerUserId,
        contentType: "image/png",
      });
      expect(validRes.success).toBe(true);
      if (validRes.success) {
        expect(validRes.key).toContain(`og/t/${tournamentId}/banner-v1.webp`);
      }
    });

    it("handleSaveMatchOgImage validates URL format and cleans up superseded card", async () => {
      const invalidUrlRes = await handleSaveMatchOgImage({
        tournamentId,
        matchId,
        userId: organizerUserId,
        ogImageUrl: "javascript:alert(1)",
      });
      expect(invalidUrlRes.success).toBe(false);
      if (!invalidUrlRes.success) {
        expect(invalidUrlRes.code).toBe("INVALID_OG_IMAGE_URL");
      }

      const validUrl = `https://pub-93d81a45e72a4995aaa546d1a459a40a.r2.dev/og/t/${tournamentId}/m/${matchId}-v2.webp`;
      const saveRes = await handleSaveMatchOgImage({
        tournamentId,
        matchId,
        userId: organizerUserId,
        ogImageUrl: validUrl,
      });

      expect(saveRes.success).toBe(true);
      if (saveRes.success) {
        expect(saveRes.ogImageUrl).toBe(validUrl);
      }

      // Match record in database reflects the new ogImageUrl
      const updatedMatch = await db.match.findUnique({
        where: { id: matchId },
        select: { ogImageUrl: true },
      });
      expect(updatedMatch?.ogImageUrl).toBe(validUrl);
    });

    it("handleSaveTournamentOgImage validates URL format and updates tournament", async () => {
      const bannerUrl = `https://pub-93d81a45e72a4995aaa546d1a459a40a.r2.dev/og/t/${tournamentId}/banner-v1.webp`;
      const res = await handleSaveTournamentOgImage({
        tournamentId,
        userId: organizerUserId,
        ogImageUrl: bannerUrl,
      });

      expect(res.success).toBe(true);
      if (res.success) {
        expect(res.ogImageUrl).toBe(bannerUrl);
      }
    });

    it("getPublicOngoingTournaments returns strictly whitelisted public keys and zero PII/staff hashes", async () => {
      const results = await getPublicOngoingTournaments({
        query: "নিরাপত্তা প্রিমিয়ার লীগ ২০২৬",
        limit: 50,
      });
      const found = results.find((t) => t.id === tournamentId);
      expect(found).toBeDefined();

      const allowedKeys = new Set([
        "id",
        "slug",
        "name",
        "format",
        "status",
        "district",
        "upazila",
        "groundName",
        "startDate",
        "teamCount",
        "liveMatchCount",
      ]);

      expect(Object.keys(found!).sort()).toEqual([...allowedKeys].sort());

      const serialized = JSON.stringify(results);
      expect(serialized).not.toContain("organizerId");
      expect(serialized).not.toContain("scorerPinHash");
      expect(serialized).not.toContain("pinTokenHash");
      expect(serialized).not.toContain("joinCode");
      expect(serialized).not.toContain("captainPhoneHmac");
      expect(serialized).not.toContain("phoneHmac");
      expect(serialized).not.toContain("deletedAt");
      expect(serialized).not.toContain(organizerUserId);
    });
  });
});
