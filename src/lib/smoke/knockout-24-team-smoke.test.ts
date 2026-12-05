import { describe, it, expect, vi, beforeAll } from "vitest";
import { db } from "@/lib/db";
import { MatchStatus } from "@prisma/client";
import {
  bulkAddTeams,
  submitCaptainSquad,
  getTeamByJoinCode,
} from "@/lib/team/team-service";
import {
  generateFixtures,
  updateMatchSchedule,
  getEligibleTeamsForRound,
} from "@/lib/fixture/fixture-service";
import {
  saveQuickResult,
  editMatchResult,
  addInlinePlayer,
} from "@/lib/match/quick-result-service";
import {
  renderFixtureCardToCanvas,
  renderResultCardToCanvas,
  renderChampionCardToCanvas,
  FixtureCardData,
  ResultCardData,
  ChampionCardData,
} from "@/lib/cards/canvas-card";
import {
  handleTournamentOgPresign,
} from "@/lib/storage/og-presign";
import { getFallbackOgImageUrl } from "@/lib/storage/r2";
import {
  getPublicTournamentHub,
} from "@/lib/public/public-hub-service";
import { softDeleteTournament } from "@/lib/tournament/tournament-service";
import { parseKhelaghorId } from "@/lib/security/khelaghor-id";

// 24 Authentic Bengali Team Names for the mock cup
const BANGLA_24_TEAMS = [
  "মিরপুর টাইটান্স",
  "ধানমন্ডি ডায়নামাইটস",
  "গুলশান গ্ল্যাডিয়েটর্স",
  "উত্তরা ওয়ারিয়র্স",
  "মতিঝিল রাইডার্স",
  "মোহাম্মদপুর ফাইটার্স",
  "বাড্ডা ব্লাস্টার্স",
  "বনশ্রী কিংস",
  "লালবাগ লায়ন্স",
  "ওয়ারী উইজার্ডস",
  "খিলগাঁও কিংস",
  "যাত্রাবাড়ী জাগুয়ার্স",
  "মহাখালী মেটিওরস",
  "তেজগাঁও থান্ডার্স",
  "পল্টন পাইওনিয়ার্স",
  "রামপুরা রয়্যালস",
  "বাসাবো বুলস",
  "মালিবাগ মার্ভেলস",
  "কমলাপুর ক্রুসেডার্স",
  "ফার্মগেট ফ্যালকনস",
  "কাফরুল নাইটস",
  "শ্যামলী স্ট্রাইকার্স",
  "চকবাজার চ্যালেঞ্জার্স",
  "কেরানীগঞ্জ কিংস",
];

function createMockCanvas() {
  const drawnTexts: string[] = [];
  const mockCtx: Partial<CanvasRenderingContext2D> = {
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    font: "",
    textAlign: "left",
    textBaseline: "middle",
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    beginPath: vi.fn(),
    roundRect: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    arc: vi.fn(),
    clip: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    drawImage: vi.fn(),
    createLinearGradient: vi.fn(() => ({
      addColorStop: vi.fn(),
    })) as unknown as CanvasRenderingContext2D["createLinearGradient"],
    createRadialGradient: vi.fn(() => ({
      addColorStop: vi.fn(),
    })) as unknown as CanvasRenderingContext2D["createRadialGradient"],
    measureText: vi.fn((text: string) => ({
      width: text.length * 12,
    })) as unknown as CanvasRenderingContext2D["measureText"],
    fillText: vi.fn((text: string) => {
      drawnTexts.push(text);
    }),
  };

  const mockCanvas = {
    width: 0,
    height: 0,
    getContext: vi.fn((type: string) =>
      type === "2d" ? (mockCtx as CanvasRenderingContext2D) : null
    ),
  } as unknown as HTMLCanvasElement;

  return { mockCanvas, mockCtx, drawnTexts };
}

describe("Task 3.3: Day-1 Pilot 24-Team Pure Knockout End-to-End Progression Smoke Test", () => {
  let organizerUserId: string;
  let tournamentId: string;
  let tournamentSlug: string;
  const createdTeamIds: string[] = [];
  const joinCodes: string[] = [];

  beforeAll(async () => {
    // Mock fonts.ready and R2 S3 operations for serverless/test environment
    if (typeof document !== "undefined") {
      (document as unknown as { fonts: { ready: Promise<void> } }).fonts = {
        ready: Promise.resolve(),
      };
    }
  });

  it("Step 1: Bootstrap Pure Knockout Tournament with 9 players, 8 overs default", async () => {
    // 1. Create organizer user (OWNER)
    const organizer = await db.user.create({
      data: {
        name: "আহমেদ রিয়াজ (প্রধান আয়োজক)",
        email: `organizer-smoke-${Date.now()}@khelaghor.test`,
      },
    });
    organizerUserId = organizer.id;

    // 2. Create Tournament
    tournamentSlug = `bijoy-cup-smoke-${Date.now()}`;
    const tournament = await db.tournament.create({
      data: {
        name: "বিজয় দিবস নাইট নকআউট কাপ ২০২৬",
        slug: tournamentSlug,
        organizerId: organizerUserId,
        venue: "মিরপুর ইনডোর সংলগ্ন মাঠ, ঢাকা",
        district: "ঢাকা",
        upazila: "মিরপুর",
        pitchType: "SHORT_PITCH",
        format: "KNOCKOUT",
        status: "ONGOING",
        publicRegistrationOpen: false,
        rulesJson: {
          schemaVersion: 1,
          playersPerTeam: 9,
          oversPerInnings: 8,
          ballsPerOver: 6,
          maxOversPerBowler: 2,
          lastManStands: true,
          wideRuns: 1,
          wideRebowl: true,
          noBallRuns: 1,
          noBallRebowl: true,
        },
        staff: {
          create: {
            userId: organizerUserId,
            role: "OWNER",
            label: "প্রধান সমন্বয়ক",
          },
        },
      },
    });

    tournamentId = tournament.id;
    expect(tournament.id).toBeDefined();
    expect(tournament.format).toBe("KNOCKOUT");
  });

  it("Step 2: Bulk Add 24 Teams in a single 10-second action", async () => {
    const teamNamesText = BANGLA_24_TEAMS.join("\n");
    const createdTeams = await bulkAddTeams(
      tournamentId,
      teamNamesText,
      organizerUserId
    );

    expect(createdTeams).toHaveLength(24);

    // Verify sequential registration order 1 to 24 and unique join codes
    for (let i = 0; i < createdTeams.length; i++) {
      const t = createdTeams[i];
      expect(t.registrationOrder).toBe(i + 1);
      expect(t.joinCode).toBeDefined();
      expect(t.approvalStatus).toBe("APPROVED");
      createdTeamIds.push(t.id);
      joinCodes.push(t.joinCode);
    }
  });

  it("Step 3: Zero-Login Captain Squad Link via WhatsApp WebView (Submits 9 Players)", async () => {
    // Simulate Team 1 Captain clicking the link inside WhatsApp
    const team1JoinCode = joinCodes[0];
    const initialTeamData = await getTeamByJoinCode(team1JoinCode);
    expect(initialTeamData.team.name).toBe("মিরপুর টাইটান্স");
    expect(initialTeamData.isLocked).toBe(false);

    // Captain enters 9 players directly inside WhatsApp in-app browser with zero OAuth
    const captainSubmission = await submitCaptainSquad(
      team1JoinCode,
      {
        players: [
          { name: "তানভীর আহমেদ", jerseyNo: 1, isCaptain: true, playingRole: "ALL_ROUNDER" },
          { name: "সৌম্য সরকার", jerseyNo: 2, playingRole: "BATTER" },
          { name: "তাসকিন আহমেদ", jerseyNo: 3, playingRole: "BOWLER" },
          { name: "আফিফ হোসেন", jerseyNo: 4, playingRole: "ALL_ROUNDER" },
          { name: "নুরুল হাসান", jerseyNo: 5, playingRole: "BATTER" },
          { name: "মেহেদী মিরাজ", jerseyNo: 6, playingRole: "ALL_ROUNDER" },
          { name: "মোস্তাফিজুর রহমান", jerseyNo: 7, playingRole: "BOWLER" },
          { name: "শরিফুল ইসলাম", jerseyNo: 8, playingRole: "BOWLER" },
          { name: "রাকিব হাসান (কিশোর)", jerseyNo: 9, playingRole: "BATTER", isMinor: true },
        ],
      },
      "103.114.98.15"
    );

    expect(captainSubmission.success).toBe(true);

    const team1Squad = await db.squadMember.findMany({
      where: { teamId: createdTeamIds[0] },
      include: { player: true },
    });
    expect(team1Squad).toHaveLength(9);

    // Verify shadow players created with valid Khelaghor IDs
    for (const member of team1Squad) {
      expect(member.player.khelaghorId).toMatch(/^KG-[1-9]\d*[A-HJ-NPR-Z]$/);
      expect(parseKhelaghorId(member.player.khelaghorId)).not.toBeNull();
    }

    // Verify U18 Minor privacy guard
    const minorPlayer = team1Squad.find((s) => s.player.name.includes("কিশোর"));
    expect(minorPlayer?.player.isMinor).toBe(true);
  });

  let round1Matches: { id: string; matchNo: number; teamAId: string | null; teamBId: string | null }[] = [];
  const round1Winners: string[] = [];

  it("Step 4: Generate Round 1 (12 Matches for 24 Teams) via REGISTRATION_ORDER", async () => {
    // 3-Mode Fixture Generation: Registration order pairs 1-2, 3-4, ... 23-24
    const fixturesRes = await generateFixtures({
      tournamentId,
      userId: organizerUserId,
      input: {
        roundNumber: 1,
        roundName: "১ম রাউন্ড",
        mode: "REGISTRATION_ORDER",
      },
    });

    expect(fixturesRes.matches).toHaveLength(12);
    round1Matches = fixturesRes.matches;

    // Verify pairing 1-2, 3-4
    expect(round1Matches[0].teamAId).toBe(createdTeamIds[0]);
    expect(round1Matches[0].teamBId).toBe(createdTeamIds[1]);

    // Schedule ground name & time for Match 1
    const scheduleRes = await updateMatchSchedule({
      tournamentId,
      matchId: round1Matches[0].id,
      userId: organizerUserId,
      input: {
        groundName: "মিরপুর ইনডোর ১ নম্বর পিচ",
        scheduledAt: new Date("2026-12-16T18:00:00+06:00"),
      },
    });
    expect(scheduleRes.groundName).toBe("মিরপুর ইনডোর ১ নম্বর পিচ");
  });

  it(
    "Step 5: Play Round 1 (12 Matches) with Inline Match-Day Player Add on Match 3",
    async () => {
      // On Match 3 (Team 5 vs Team 6), teams had zero pre-registered players.
      // Organizer uses 2-second Inline Player Add on match day!
      const match3 = round1Matches[2];
      const inlinePlayerRes = await addInlinePlayer({
        tournamentId,
        teamId: match3.teamAId!,
        userId: organizerUserId,
        input: {
          name: "ইনলাইন ম্যাচ-ডে প্লেয়ার",
          jerseyNo: 10,
          playingRole: "BATTER",
        },
      });
      expect(inlinePlayerRes.player.khelaghorId).toMatch(/^KG-[1-9]\d*[A-HJ-NPR-Z]$/);

      // Play all 12 Round 1 matches
      for (let i = 0; i < round1Matches.length; i++) {
        const match = round1Matches[i];
        const teamAId = match.teamAId!;
        const teamBId = match.teamBId!;

        // Winner is Team A
        const winningTeamId = teamAId;
        round1Winners.push(winningTeamId);

        const resultRes = await saveQuickResult({
          tournamentId,
          matchId: match.id,
          userId: organizerUserId,
          input: {
            firstBattingTeamId: teamAId,
            winnerTeamId: winningTeamId,
            resultType: "BY_RUNS",
            marginRuns: 15,
            innings1: {
              battingTeamId: teamAId,
              bowlingTeamId: teamBId,
              runs: 75 + i,
              wickets: 4,
              overs: "8.0",
              extrasJson: { wide: 2, noBall: 1 },
            },
            innings2: {
              battingTeamId: teamBId,
              bowlingTeamId: teamAId,
              runs: 60 + i,
              wickets: 6,
              overs: "8.0",
              extrasJson: { wide: 1, noBall: 0 },
            },
          },
        });

        expect(resultRes.match.status).toBe(MatchStatus.COMPLETED);
        expect(resultRes.match.winnerTeamId).toBe(winningTeamId);

        // Verify Captain Squad Link is automatically locked after match completes
        const teamBCheck = await db.tournamentTeam.findUnique({
          where: { id: teamBId },
          select: { isEliminated: true, squadLocked: true },
        });
        expect(teamBCheck?.isEliminated).toBe(true);
        expect(teamBCheck?.squadLocked).toBe(true);
      }

      expect(round1Winners).toHaveLength(12);
    },
    30_000
  );

  let round2Matches: { id: string; matchNo: number; teamAId: string | null; teamBId: string | null }[] = [];
  const round2Winners: string[] = [];

  it(
    "Step 6: Round 2 (12 Advancing Teams -> 6 Matches) via DIGITAL_LOTTERY",
    async () => {
      // Check advancing teams from Round 1
      const { eligibleTeams } = await getEligibleTeamsForRound(tournamentId, 2);
      expect(eligibleTeams).toHaveLength(12);

      // Generate Round 2 fixtures
      const round2Res = await generateFixtures({
        tournamentId,
        userId: organizerUserId,
        input: {
          roundNumber: 2,
          roundName: "২য় রাউন্ড",
          mode: "DIGITAL_LOTTERY",
        },
      });

      expect(round2Res.matches).toHaveLength(6);
      round2Matches = round2Res.matches;

      // Play all 6 Round 2 matches
      for (let i = 0; i < round2Matches.length; i++) {
        const match = round2Matches[i];
        const winningTeamId = match.teamAId!;
        round2Winners.push(winningTeamId);

        await saveQuickResult({
          tournamentId,
          matchId: match.id,
          userId: organizerUserId,
          input: {
            firstBattingTeamId: match.teamBId!,
            winnerTeamId: winningTeamId,
            resultType: "BY_WICKETS",
            marginWickets: 5,
            innings1: {
              battingTeamId: match.teamBId!,
              bowlingTeamId: match.teamAId!,
              runs: 55 + i,
              wickets: 7,
              overs: "8.0",
            },
            innings2: {
              battingTeamId: match.teamAId!,
              bowlingTeamId: match.teamBId!,
              runs: 56 + i,
              wickets: 2,
              overs: "6.2",
            },
          },
        });
      }

      expect(round2Winners).toHaveLength(6);
    },
    20_000
  );

  let round3Matches: { id: string; matchNo: number; teamAId: string | null; teamBId: string | null }[] = [];
  const round3Winners: string[] = [];
  let luckyLoserTeamId: string;

  it(
    "Step 7: Bridge Awkward Round (6 Teams -> 3 Matches -> 1 Lucky Loser -> 4 Semi-Finalists)",
    async () => {
      // In a 24-team cup: 24 -> 12 -> 6 teams left.
      // Round 3 has 6 teams playing 3 matches.
      const round3Res = await generateFixtures({
        tournamentId,
        userId: organizerUserId,
        input: {
          roundNumber: 3,
          roundName: "৩য় রাউন্ড / কোয়ার্টার ফাইনাল",
          mode: "REGISTRATION_ORDER",
        },
      });

      expect(round3Res.matches).toHaveLength(3);
      round3Matches = round3Res.matches;

      // Play the 3 matches
      for (let i = 0; i < round3Matches.length; i++) {
        const match = round3Matches[i];
        const winningTeamId = match.teamAId!;
        round3Winners.push(winningTeamId);

        await saveQuickResult({
          tournamentId,
          matchId: match.id,
          userId: organizerUserId,
          input: {
            firstBattingTeamId: match.teamAId!,
            winnerTeamId: winningTeamId,
            resultType: "BY_RUNS",
            marginRuns: 20,
            innings1: {
              battingTeamId: match.teamAId!,
              bowlingTeamId: match.teamBId!,
              runs: 80,
              wickets: 3,
              overs: "8.0",
            },
            innings2: {
              battingTeamId: match.teamBId!,
              bowlingTeamId: match.teamAId!,
              runs: 60,
              wickets: 5,
              overs: "8.0",
            },
          },
        });
      }

      expect(round3Winners).toHaveLength(3);

      // From the 3 losers of Round 3, select 1 Lucky Loser to create 4 Semi-Finalists!
      const round3LoserId = round3Matches[0].teamBId!;
      luckyLoserTeamId = round3LoserId;

      // Mark lucky loser with luckyLoserRound = 4
      await db.tournamentTeam.update({
        where: { id: luckyLoserTeamId },
        data: {
          isEliminated: false,
          luckyLoserRound: 4,
        },
      });

      const eligibleForSemi = await getEligibleTeamsForRound(tournamentId, 4);
      // 3 winners + 1 Lucky Loser = 4 teams
      expect(eligibleForSemi.eligibleTeams).toHaveLength(4);
    },
    15_000
  );

  let semiMatches: { id: string; matchNo: number; teamAId: string | null; teamBId: string | null }[] = [];
  const finalistTeamIds: string[] = [];

  it(
    "Step 8: Semi-Finals (4 Teams -> 2 Matches) and Advance to Final",
    async () => {
      const semiRes = await generateFixtures({
        tournamentId,
        userId: organizerUserId,
        input: {
          roundNumber: 4,
          roundName: "সেমি ফাইনাল",
          mode: "REGISTRATION_ORDER",
        },
      });

      expect(semiRes.matches).toHaveLength(2);
      semiMatches = semiRes.matches;

      // Play Semi-Final 1 and Semi-Final 2
      for (let i = 0; i < semiMatches.length; i++) {
        const match = semiMatches[i];
        const winningTeamId = match.teamAId!;
        finalistTeamIds.push(winningTeamId);

        await saveQuickResult({
          tournamentId,
          matchId: match.id,
          userId: organizerUserId,
          input: {
            firstBattingTeamId: match.teamAId!,
            winnerTeamId: winningTeamId,
            resultType: "BY_RUNS",
            marginRuns: 10,
            innings1: {
              battingTeamId: match.teamAId!,
              bowlingTeamId: match.teamBId!,
              runs: 85,
              wickets: 2,
              overs: "8.0",
            },
            innings2: {
              battingTeamId: match.teamBId!,
              bowlingTeamId: match.teamAId!,
              runs: 75,
              wickets: 6,
              overs: "8.0",
            },
          },
        });
      }

      expect(finalistTeamIds).toHaveLength(2);
    },
    15_000
  );

  let finalMatchId: string;
  let championTeamId: string;

  it("Step 9: Final Match (2 Teams -> 1 Match) & Crown Tournament Champion", async () => {
    const finalRes = await generateFixtures({
      tournamentId,
      userId: organizerUserId,
      input: {
        roundNumber: 5,
        roundName: "ফাইনাল",
        mode: "REGISTRATION_ORDER",
      },
    });

    expect(finalRes.matches).toHaveLength(1);
    const finalMatch = finalRes.matches[0];
    finalMatchId = finalMatch.id;
    championTeamId = finalMatch.teamAId!;

    const resultRes = await saveQuickResult({
      tournamentId,
      matchId: finalMatch.id,
      userId: organizerUserId,
      input: {
        firstBattingTeamId: finalMatch.teamAId!,
        winnerTeamId: championTeamId,
        resultType: "BY_RUNS",
        marginRuns: 24,
        innings1: {
          battingTeamId: finalMatch.teamAId!,
          bowlingTeamId: finalMatch.teamBId!,
          runs: 98,
          wickets: 3,
          overs: "8.0",
        },
        innings2: {
          battingTeamId: finalMatch.teamBId!,
          bowlingTeamId: finalMatch.teamAId!,
          runs: 74,
          wickets: 7,
          overs: "8.0",
        },
      },
    });

    expect(resultRes.match.status).toBe(MatchStatus.COMPLETED);
    expect(resultRes.match.winnerTeamId).toBe(championTeamId);
  });

  it("Step 10: Edit Saved Quick Result & Downstream Lock Guard Integration", async () => {
    // 1. Correct a score typo in the Final match
    const runnerUpTeamId = finalistTeamIds.find((id) => id !== championTeamId)!;
    const editRes = await editMatchResult({
      tournamentId,
      matchId: finalMatchId,
      userId: organizerUserId,
      input: {
        firstBattingTeamId: championTeamId,
        winnerTeamId: championTeamId,
        resultType: "BY_RUNS",
        marginRuns: 25,
        innings1: {
          battingTeamId: championTeamId,
          bowlingTeamId: runnerUpTeamId,
          runs: 99,
          wickets: 3,
          overs: "8.0",
        },
        innings2: {
          battingTeamId: runnerUpTeamId,
          bowlingTeamId: championTeamId,
          runs: 74,
          wickets: 7,
          overs: "8.0",
        },
      },
    });
    expect(editRes.match.marginRuns).toBe(25);
    expect(editRes.match.ogVersion).toBeGreaterThanOrEqual(2);
    expect(editRes.match.ogImageUrl).toBeNull();

    // 2. Downstream Lock Guard: Attempting to change the winner of Semi-Final 1
    // when the Final match is already COMPLETED must be strictly blocked with Bangla error!
    const semiMatch1 = semiMatches[0];
    const newWinnerCandidate = semiMatch1.teamBId!;

    await expect(
      editMatchResult({
        tournamentId,
        matchId: semiMatch1.id,
        userId: organizerUserId,
        input: {
          firstBattingTeamId: newWinnerCandidate,
          winnerTeamId: newWinnerCandidate,
          resultType: "BY_RUNS",
          marginRuns: 10,
          innings1: {
            battingTeamId: newWinnerCandidate,
            bowlingTeamId: semiMatch1.teamAId!,
            runs: 85,
            wickets: 2,
            overs: "8.0",
          },
          innings2: {
            battingTeamId: semiMatch1.teamAId!,
            bowlingTeamId: newWinnerCandidate,
            runs: 75,
            wickets: 6,
            overs: "8.0",
          },
        },
      })
    ).rejects.toThrow("পরবর্তী রাউন্ডের ম্যাচ ইতিমধ্যে শুরু");
  });

  it("Step 11: 3 Core Viral Bangla Cards & Staff-Only Versioned R2 Upload Pipeline", async () => {
    const { mockCanvas, drawnTexts } = createMockCanvas();

    // 1. "আজকের খেলা" Fixture Card
    const fixtureData: FixtureCardData = {
      tournamentName: "বিজয় দিবস নাইট নকআউট কাপ ২০২৬",
      matchNo: 1,
      roundName: "১ম রাউন্ড",
      matchTime: "রাত ০৮:০০",
      groundName: "মিরপুর ইনডোর ১ নম্বর পিচ",
      teamAName: "মিরপুর টাইটান্স",
      teamBName: "ধানমন্ডি ডায়নামাইটস",
    };
    await renderFixtureCardToCanvas(mockCanvas, fixtureData);
    expect(drawnTexts.some((t) => t.includes("মিরপুর টাইটান্স"))).toBe(true);

    // 2. Match Result & MoM Card
    const resultData: ResultCardData = {
      tournamentName: "বিজয় দিবস নাইট নকআউট কাপ ২০২৬",
      matchNo: 1,
      roundName: "১ম রাউন্ড",
      matchTime: "রাত ০৮:০০",
      groundName: "মিরপুর ইনডোর ১ নম্বর পিচ",
      teamAName: "মিরপুর টাইটান্স",
      teamBName: "ধানমন্ডি ডায়নামাইটস",
      teamAScore: "৭৮/৪ (৮.০)",
      teamBScore: "৬২/৭ (৮.০)",
      winnerTeamName: "মিরপুর টাইটান্স",
      resultText: "মিরপুর টাইটান্স ১৬ রানে জয়ী",
      momPlayer: {
        name: "তানভীর আহমেদ",
        khelaghorId: "KG-1042K",
        statsSummary: "১৬ বলে ৩৮* রান ও ২/১১",
      },
    };
    await renderResultCardToCanvas(mockCanvas, resultData);
    expect(drawnTexts.some((t) => t.includes("মিরপুর টাইটান্স ১৬ রানে জয়ী"))).toBe(true);

    // 3. Tournament Champion Card
    const championData: ChampionCardData = {
      tournamentName: "বিজয় দিবস নাইট নকআউট কাপ ২০২৬",
      championTeamName: "মিরপুর টাইটান্স",
      runnerUpTeamName: "ধানমন্ডি ডায়নামাইটস",
      finalMatchResult: "মিরপুর টাইটান্স ২৫ রানে জয়ী",
    };
    await renderChampionCardToCanvas(mockCanvas, championData);
    expect(drawnTexts.some((t) => t.includes("চ্যাম্পিয়ন") || t.includes("মিরপুর টাইটান্স"))).toBe(true);

    // 4. Staff-only presign with versioned key
    const presignRes = await handleTournamentOgPresign({
      tournamentId,
      userId: organizerUserId,
    });
    expect(presignRes.success).toBe(true);
    if (presignRes.success) {
      expect(presignRes.key).toMatch(/^og\/t\/[^/]+\/banner-v\d+\.webp$/);
      expect(presignRes.uploadUrl).toBeDefined();
    }

    // 5. Fallback OG Banner URL
    const fallbackUrl = getFallbackOgImageUrl();
    expect(fallbackUrl).toBe("/og-fallback.webp");
  });

  it("Step 12: Public Hub & Privacy Verification (No Leaks, Soft-Delete Safe)", async () => {
    // 1. Fetch public hub data
    const publicHub = await getPublicTournamentHub(tournamentSlug);
    expect(publicHub).not.toBeNull();
    expect(publicHub?.tournament.name).toBe("বিজয় দিবস নাইট নকআউট কাপ ২০২৬");

    // Verify Round-Wise Tabs include tournament rounds
    const roundNames = publicHub?.rounds.map((r) => r.roundName);
    expect(roundNames).toContain("১ম রাউন্ড");
    expect(roundNames).toContain("২য় রাউন্ড");
    expect(roundNames).toContain("সেমি ফাইনাল");
    expect(roundNames).toContain("ফাইনাল");

    // 2. Strict Privacy Verification: Zero leakage of raw phone numbers or joinCode
    const rawPublicJson = JSON.stringify(publicHub);
    expect(rawPublicJson).not.toContain("01711223344"); // captain phone must never leak
    expect(rawPublicJson).not.toContain("captainPhoneHmac");
    expect(rawPublicJson).not.toContain(joinCodes[0]); // captain squad joinCode must never leak publicly

    // 3. Soft-delete safety
    await softDeleteTournament(tournamentId, organizerUserId);

    // Querying public hub for soft-deleted tournament must return null (404)
    const deletedHub = await getPublicTournamentHub(tournamentSlug);
    expect(deletedHub).toBeNull();

    // Verify tournament slug is released with -deleted- timestamp via direct query (bypassing $extends)
    const rawTournament = await db.$queryRaw<Array<{ slug: string; deletedAt: Date | null }>>`
      SELECT slug, "deletedAt" FROM "Tournament" WHERE id = ${tournamentId}
    `;
    expect(rawTournament[0]?.deletedAt).not.toBeNull();
    expect(rawTournament[0]?.slug).toContain("-deleted-");
  });
});
