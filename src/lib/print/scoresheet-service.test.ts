import { describe, it, expect, beforeEach } from "vitest";
import { db } from "@/lib/db";
import {
  MatchStatus,
  TournamentStatus,
  TeamApprovalStatus,
  StaffRole,
} from "@prisma/client";
import { generateKhelaghorId } from "@/lib/security/khelaghor-id";
import { hashPhoneHmac } from "@/lib/security/phone-hmac";
import {
  getScoresheetData,
  ScoresheetServiceError,
} from "./scoresheet-service";

describe("Task P.1: Printable A4 Paper Scoresheet Service", () => {
  let organizerUserId: string;
  let scorerUserId: string;
  let strangerUserId: string;
  let tournamentId: string;
  let match1Id: string;
  let teamAId: string;
  let teamBId: string;
  let teamAJoinCode: string;
  let teamBJoinCode: string;

  beforeEach(async () => {
    // 1. Create Organizer user
    const organizer = await db.user.create({
      data: {
        name: "আয়োজক কবির",
        email: `scoresheet-org-${Date.now()}-${Math.random()}@khelaghor.test`,
      },
    });
    organizerUserId = organizer.id;

    // 2. Create Scorer user
    const scorer = await db.user.create({
      data: {
        name: "স্কোরার মিলন",
        email: `scoresheet-scorer-${Date.now()}-${Math.random()}@khelaghor.test`,
      },
    });
    scorerUserId = scorer.id;

    // 3. Create Stranger user
    const stranger = await db.user.create({
      data: {
        name: "অপরিচিত দর্শক",
        email: `scoresheet-stranger-${Date.now()}-${Math.random()}@khelaghor.test`,
      },
    });
    strangerUserId = stranger.id;

    // 4. Create Tournament with dynamic cricket rules
    const tournament = await db.tournament.create({
      data: {
        name: "ধানমন্ডি ক্রিকেট কার্নিভাল ২০২৬",
        slug: `dhanmondi-carnival-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        organizerId: organizerUserId,
        venue: "ধানমন্ডি ৪নং মাঠ",
        district: "ঢাকা",
        upazila: "ধানমন্ডি",
        status: TournamentStatus.ONGOING,
        rulesJson: {
          playersPerTeam: 9,
          oversPerMatch: 8,
          ballsPerOver: 6,
          maxBowlerOvers: 2,
        },
      },
    });
    tournamentId = tournament.id;

    // Assign Owner staff role to organizer
    await db.tournamentStaff.create({
      data: {
        tournamentId,
        userId: organizerUserId,
        role: StaffRole.OWNER,
        label: "প্রধান আয়োজক",
      },
    });

    // Assign Scorer staff role
    await db.tournamentStaff.create({
      data: {
        tournamentId,
        userId: scorerUserId,
        role: StaffRole.SCORER,
        label: "অফিসিয়াল স্কোরার",
      },
    });

    teamAJoinCode = `DW${Date.now().toString(36).slice(-4)}${Math.random().toString(36).slice(2, 4)}`.toUpperCase();
    teamBJoinCode = `MK${Date.now().toString(36).slice(-4)}${Math.random().toString(36).slice(2, 4)}`.toUpperCase();

    // 5. Create Team A (with approved squad)
    const teamA = await db.tournamentTeam.create({
      data: {
        tournamentId,
        name: "ধানমন্ডি ওয়ারিয়র্স",
        shortName: "DW",
        themeColor: "#059669",
        captainPhoneHmac: hashPhoneHmac("01711111111", "test-secret-salt-1234567890"),
        joinCode: teamAJoinCode,
        approvalStatus: TeamApprovalStatus.APPROVED,
      },
    });
    teamAId = teamA.id;

    // Create player for Team A
    const playerA1 = await db.player.create({
      data: {
        name: "সাকিব হাসান",
        khelaghorId: generateKhelaghorId(Math.floor(Math.random() * 50000) + 1),
        playingRole: "ALL_ROUNDER",
        photoUrl: "https://r2.khelaghor.test/photos/sakib.jpg",
      },
    });

    await db.squadMember.create({
      data: {
        tournamentId,
        teamId: teamAId,
        playerId: playerA1.id,
        isCaptain: true,
        jerseyNo: 75,
        isActive: true,
      },
    });

    // 6. Create Team B (Zero-Squad Ground Reality: 0 players)
    const teamB = await db.tournamentTeam.create({
      data: {
        tournamentId,
        name: "মোহাম্মদপুর কিংস",
        shortName: "MK",
        themeColor: "#2563eb",
        captainPhoneHmac: hashPhoneHmac("01822222222", "test-secret-salt-1234567890"),
        joinCode: teamBJoinCode,
        approvalStatus: TeamApprovalStatus.APPROVED,
      },
    });
    teamBId = teamB.id;

    // 7. Create Match 1
    const match1 = await db.match.create({
      data: {
        tournamentId,
        matchNo: 1,
        roundNumber: 1,
        roundName: "রাউন্ড ১",
        teamAId,
        teamBId,
        status: MatchStatus.SCHEDULED,
        groundName: "মাঠ ১",
        scheduledAt: new Date("2026-11-30T10:00:00Z"),
      },
    });
    match1Id = match1.id;
  });

  it("allows tournament organizer and staff scorer to access scoresheet data", async () => {
    const orgData = await getScoresheetData(tournamentId, match1Id, organizerUserId);
    expect(orgData).toBeDefined();
    expect(orgData.tournament.name).toBe("ধানমন্ডি ক্রিকেট কার্নিভাল ২০২৬");

    const scorerData = await getScoresheetData(tournamentId, match1Id, scorerUserId);
    expect(scorerData).toBeDefined();
    expect(scorerData.tournament.name).toBe("ধানমন্ডি ক্রিকেট কার্নিভাল ২০২৬");
  });

  it("rejects unauthorized users with 403 error", async () => {
    await expect(
      getScoresheetData(tournamentId, match1Id, strangerUserId)
    ).rejects.toThrow(ScoresheetServiceError);

    try {
      await getScoresheetData(tournamentId, match1Id, strangerUserId);
    } catch (e: unknown) {
      const err = e as ScoresheetServiceError;
      expect(err.status).toBe(403);
    }
  });

  it("rejects unauthenticated requests (null userId) with 401 error", async () => {
    await expect(
      getScoresheetData(tournamentId, match1Id, null)
    ).rejects.toThrow(ScoresheetServiceError);

    try {
      await getScoresheetData(tournamentId, match1Id, null);
    } catch (e: unknown) {
      const err = e as ScoresheetServiceError;
      expect(err.status).toBe(401);
    }
  });

  it("correctly parses dynamic cricket rules from rulesJson", async () => {
    const data = await getScoresheetData(tournamentId, match1Id, organizerUserId);
    expect(data.tournament.rules.playersPerTeam).toBe(9);
    expect(data.tournament.rules.oversPerMatch).toBe(8);
    expect(data.tournament.rules.ballsPerOver).toBe(6);
    expect(data.tournament.rules.maxBowlerOvers).toBe(2);
  });

  it("populates availableMatches list and accurately formats match number in Bengali", async () => {
    const data = await getScoresheetData(tournamentId, null, organizerUserId);
    expect(data.availableMatches.length).toBeGreaterThanOrEqual(1);
    const m = data.availableMatches.find((x) => x.id === match1Id);
    expect(m).toBeDefined();
    expect(m?.formattedMatchNo).toBe("১");
    expect(m?.teamAName).toBe("ধানমন্ডি ওয়ারিয়র্স");
    expect(m?.teamBName).toBe("মোহাম্মদপুর কিংস");
    // selectedMatch is null in template mode
    expect(data.selectedMatch).toBeNull();
  });

  it("handles pre-filled squads vs zero-squad teams cleanly", async () => {
    const data = await getScoresheetData(tournamentId, match1Id, organizerUserId);
    expect(data.selectedMatch).not.toBeNull();
    const sel = data.selectedMatch!;

    // Team A has 1 approved player (Sakib Hasan, captain)
    expect(sel.teamA?.players.length).toBe(1);
    expect(sel.teamA?.players[0].name).toBe("সাকিব হাসান");
    expect(sel.teamA?.players[0].isCaptain).toBe(true);
    expect(sel.teamA?.players[0].jerseyNo).toBe(75);

    // Team B has 0 players (Zero-Squad Ground Reality)
    expect(sel.teamB?.players.length).toBe(0);
  });

  it("enforces strict privacy: zero leaks of phones, captainPhoneHmac, joinCode, or photos", async () => {
    const data = await getScoresheetData(tournamentId, match1Id, organizerUserId);
    const jsonString = JSON.stringify(data);

    // Verify sensitive fields are completely absent
    expect(jsonString).not.toContain("01711111111");
    expect(jsonString).not.toContain("01822222222");
    expect(jsonString).not.toContain(teamAJoinCode);
    expect(jsonString).not.toContain(teamBJoinCode);
    expect(jsonString).not.toContain("captainPhoneHmac");
    expect(jsonString).not.toContain("https://r2.khelaghor.test/photos/sakib.jpg");
  });

  it("excludes soft-deleted tournaments and matches (deletedAt: null guard)", async () => {
    // 1. Soft-deleted match should not appear in availableMatches
    await db.match.create({
      data: {
        tournamentId,
        matchNo: 2,
        roundNumber: 1,
        roundName: "রাউন্ড ১",
        status: MatchStatus.ABANDONED,
        deletedAt: new Date(),
      },
    });

    const data = await getScoresheetData(tournamentId, null, organizerUserId);
    expect(data.availableMatches.some((m) => m.matchNo === 2)).toBe(false);

    // 2. Soft-deleted tournament throws 404
    const deletedTourn = await db.tournament.create({
      data: {
        name: "বাতিল টুর্নামেন্ট",
        slug: `deleted-tourn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        organizerId: organizerUserId,
        rulesJson: { schemaVersion: 1 },
        deletedAt: new Date(),
      },
    });

    await expect(
      getScoresheetData(deletedTourn.id, null, organizerUserId)
    ).rejects.toThrow(ScoresheetServiceError);
  });
});
