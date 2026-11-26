import { describe, it, expect, beforeEach } from "vitest";
import { db } from "@/lib/db";
import {
  MatchStatus,
  MatchResultType,
  TournamentStatus,
  TeamApprovalStatus,
} from "@prisma/client";
import { generateKhelaghorId } from "@/lib/security/khelaghor-id";
import {
  getPublicTournamentHub,
  getPublicMatchScorecard,
  getPublicOngoingTournaments,
} from "./public-hub-service";

describe("Task 3.1: Zero-Login Public Hub & Match Scorecard", () => {
  let organizerUserId: string;
  let draftTournamentSlug: string;
  let ongoingTournamentSlug: string;
  let ongoingTournamentId: string;
  let teamAId: string;
  let teamBId: string;
  let playerA1Id: string;
  let playerMinorId: string;
  let match1Id: string;
  let match2DeletedId: string;

  beforeEach(async () => {
    // 1. Create organizer
    const organizer = await db.user.create({
      data: {
        name: "আয়োজক করিম",
        email: `public-hub-${Date.now()}-${Math.random()}@khelaghor.test`,
      },
    });
    organizerUserId = organizer.id;

    // 2. Create DRAFT Tournament (Must return 404 / null on public routes)
    const draftT = await db.tournament.create({
      data: {
        name: "খসড়া টুর্নামেন্ট",
        slug: `draft-tourn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        organizerId: organizerUserId,
        status: TournamentStatus.DRAFT,
        rulesJson: { schemaVersion: 1, playersPerTeam: 9, oversPerInnings: 8, ballsPerOver: 6 },
      },
    });
    draftTournamentSlug = draftT.slug;

    // 3. Create ONGOING Tournament (Must be publicly accessible with 0 login)
    const ongoingT = await db.tournament.create({
      data: {
        name: "বিজয় গোল্ড কাপ ২০২৬",
        slug: `bijoy-gold-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        organizerId: organizerUserId,
        venue: "মিরপুর জাতীয় ক্রিকেট স্টেডিয়াম",
        district: "ঢাকা",
        upazila: "মিরপুর",
        startDate: new Date(),
        status: TournamentStatus.ONGOING,
        rulesJson: { schemaVersion: 1, playersPerTeam: 9, oversPerInnings: 8, ballsPerOver: 6 },
      },
    });
    ongoingTournamentSlug = ongoingT.slug;
    ongoingTournamentId = ongoingT.id;

    // 4. Create Teams: 2 Approved Teams and 1 Pending Team
    const teamA = await db.tournamentTeam.create({
      data: {
        tournamentId: ongoingTournamentId,
        name: "মিরপুর থান্ডার",
        shortName: "MPT",
        themeColor: "#16a34a",
        joinCode: `mpt-secret-code-${Date.now()}`,
        captainPhoneHmac: "secret-phone-hmac-12345",
        approvalStatus: TeamApprovalStatus.APPROVED,
        registrationOrder: 1,
      },
    });
    teamAId = teamA.id;

    const teamB = await db.tournamentTeam.create({
      data: {
        tournamentId: ongoingTournamentId,
        name: "গুলশান কিংস",
        shortName: "GLS",
        themeColor: "#2563eb",
        joinCode: `gls-secret-code-${Date.now()}`,
        captainPhoneHmac: "secret-phone-hmac-67890",
        approvalStatus: TeamApprovalStatus.APPROVED,
        registrationOrder: 2,
      },
    });
    teamBId = teamB.id;

    // PENDING team (Must NOT appear on public hub!)
    await db.tournamentTeam.create({
      data: {
        tournamentId: ongoingTournamentId,
        name: "অপেক্ষমাণ স্প্যাম দল",
        shortName: "SPM",
        joinCode: `spm-secret-code-${Date.now()}`,
        approvalStatus: TeamApprovalStatus.PENDING,
      },
    });

    // 5. Create Players: 1 Adult and 1 Under-18 (Minor)
    let seq = Date.now() % 100000000 + Math.floor(Math.random() * 50000);

    const adultPlayer = await db.player.create({
      data: {
        name: "তামিম ইকবাল",
        khelaghorId: generateKhelaghorId(seq++),
        photoUrl: "https://r2.khelaghor.test/photos/tamim.webp",
        isMinor: false,
        hidePhotoPublicly: false,
      },
    });
    playerA1Id = adultPlayer.id;

    const minorPlayer = await db.player.create({
      data: {
        name: "কিশোর সাকিব (অনূর্ধ্ব-১৮)",
        khelaghorId: generateKhelaghorId(seq++),
        photoUrl: "https://r2.khelaghor.test/photos/minor-secret.webp",
        isMinor: true,
        hidePhotoPublicly: true,
      },
    });
    playerMinorId = minorPlayer.id;

    await db.squadMember.create({
      data: { tournamentId: ongoingTournamentId, teamId: teamAId, playerId: playerA1Id },
    });
    await db.squadMember.create({
      data: { tournamentId: ongoingTournamentId, teamId: teamBId, playerId: playerMinorId },
    });

    // 6. Create Matches
    // Match 1: COMPLETED, Scheduled today, MoM is minorPlayer (photo masked!)
    const m1 = await db.match.create({
      data: {
        tournamentId: ongoingTournamentId,
        matchNo: 1,
        roundNumber: 1,
        roundName: "১ম রাউন্ড",
        teamAId,
        teamBId,
        status: MatchStatus.COMPLETED,
        winnerTeamId: teamAId,
        resultType: MatchResultType.BY_RUNS,
        marginRuns: 12,
        groundName: "মাঠ ১",
        scheduledAt: new Date(),
        momPlayerId: playerMinorId,
        completedAt: new Date(),
      },
    });
    match1Id = m1.id;

    // Innings 1 (Team A batted)
    await db.inningsSummary.create({
      data: {
        matchId: match1Id,
        inningsNo: 1,
        battingTeamId: teamAId,
        bowlingTeamId: teamBId,
        runs: 78,
        wickets: 3,
        legalBalls: 48,
        isCompleted: true,
      },
    });

    // Innings 2 (Team B batted)
    await db.inningsSummary.create({
      data: {
        matchId: match1Id,
        inningsNo: 2,
        battingTeamId: teamBId,
        bowlingTeamId: teamAId,
        runs: 66,
        wickets: 5,
        legalBalls: 48,
        isCompleted: true,
      },
    });

    // Stats
    await db.playerMatchStats.create({
      data: {
        matchId: match1Id,
        playerId: playerA1Id,
        teamId: teamAId,
        runs: 48,
        ballsFaced: 24,
        fours: 4,
        sixes: 3,
        isOut: false,
        ballsBowled: 12,
        runsConceded: 15,
        wickets: 2,
      },
    });

    await db.playerMatchStats.create({
      data: {
        matchId: match1Id,
        playerId: playerMinorId,
        teamId: teamBId,
        runs: 35,
        ballsFaced: 20,
        fours: 3,
        sixes: 1,
        isOut: true,
        ballsBowled: 12,
        runsConceded: 18,
        wickets: 1,
      },
    });

    // Match 2: Soft-deleted match (Must NOT appear on public hub!)
    const m2 = await db.match.create({
      data: {
        tournamentId: ongoingTournamentId,
        matchNo: 2,
        roundNumber: 1,
        roundName: "১ম রাউন্ড",
        teamAId,
        teamBId,
        status: MatchStatus.SCHEDULED,
        deletedAt: new Date(),
      },
    });
    match2DeletedId = m2.id;
  });

  describe("1. Visibility & 404 Guards", () => {
    it("returns null (404) for DRAFT tournament on public hub", async () => {
      const data = await getPublicTournamentHub(draftTournamentSlug);
      expect(data).toBeNull();
    });

    it("returns null (404) for soft-deleted tournament on public hub", async () => {
      // Soft-delete the ongoing tournament
      await db.tournament.update({
        where: { id: ongoingTournamentId },
        data: { deletedAt: new Date() },
      });

      const data = await getPublicTournamentHub(ongoingTournamentSlug);
      expect(data).toBeNull();
    });

    it("returns null (404) for scorecard of match belonging to DRAFT or soft-deleted tournament", async () => {
      // Create match in DRAFT tournament
      const draftMatch = await db.match.create({
        data: {
          tournamentId: (await db.tournament.findUnique({ where: { slug: draftTournamentSlug } }))!.id,
          matchNo: 1,
          roundName: "১ম রাউন্ড",
        },
      });

      const scorecard = await getPublicMatchScorecard(draftMatch.id);
      expect(scorecard).toBeNull();
    });

    it("returns null (404) for soft-deleted match scorecard", async () => {
      const scorecard = await getPublicMatchScorecard(match2DeletedId);
      expect(scorecard).toBeNull();
    });
  });

  describe("2. Public Hub Content & Privacy Guards", () => {
    it("renders published tournament hub with round-wise groups, today's matches, and leaderboards", async () => {
      const data = await getPublicTournamentHub(ongoingTournamentSlug);
      expect(data).not.toBeNull();

      expect(data!.tournament.name).toBe("বিজয় গোল্ড কাপ ২০২৬");
      expect(data!.tournament.venue).toBe("মিরপুর জাতীয় ক্রিকেট স্টেডিয়াম");
      expect(data!.tournament.status).toBe(TournamentStatus.ONGOING);

      // Verify Round-Wise Tabs
      expect(data!.rounds.length).toBeGreaterThanOrEqual(1);
      expect(data!.rounds[0].roundNumber).toBe(1);
      expect(data!.rounds[0].roundName).toBe("১ম রাউন্ড");

      // Verify Today's Matches highlight
      expect(data!.todayMatches.length).toBe(1);
      expect(data!.todayMatches[0].id).toBe(match1Id);
      expect(data!.todayMatches[0].isToday).toBe(true);
      expect(data!.todayMatches[0].resultText).toBe("মিরপুর থান্ডার ১২ রানে জয়ী");

      // Verify soft-deleted match is excluded
      const deletedFound = data!.rounds[0].matches.find((m) => m.id === match2DeletedId);
      expect(deletedFound).toBeUndefined();

      // Verify Leaderboards embedded
      expect(data!.leaderboards).toBeDefined();
      expect(data!.leaderboards.topRuns.length).toBeGreaterThanOrEqual(1);
    });

    it("strictly enforces privacy: excludes joinCode, captainPhoneHmac, and pending teams", async () => {
      const data = await getPublicTournamentHub(ongoingTournamentSlug);
      expect(data).not.toBeNull();

      // Stringify payload to ensure zero leaks
      const serialized = JSON.stringify(data);

      expect(serialized).not.toContain("secret-code");
      expect(serialized).not.toContain("secret-phone-hmac");
      expect(serialized).not.toContain("অপেক্ষমাণ স্প্যাম দল");

      // Verify only APPROVED teams appear
      expect(data!.teams.length).toBe(2);
      expect(data!.teams.map((t) => t.name)).toContain("মিরপুর থান্ডার");
      expect(data!.teams.map((t) => t.name)).toContain("গুলশান কিংস");
    });

    it("masks photo for Under-18 (minor) and hidden players", async () => {
      const data = await getPublicTournamentHub(ongoingTournamentSlug);
      expect(data).not.toBeNull();

      const m1 = data!.todayMatches.find((m) => m.id === match1Id);
      expect(m1).toBeDefined();
      expect(m1!.momPlayer).toBeDefined();
      expect(m1!.momPlayer!.name).toBe("কিশোর");
      // Photo MUST be masked to null!
      expect(m1!.momPlayer!.photoUrl).toBeNull();
    });

    it("returns privacy-safe squad members for approved teams with captain-first ordering and soft-delete exclusion", async () => {
      let seq = Date.now() % 100000000 + Math.floor(Math.random() * 80000);

      // Create a captain for Team A
      const captainPlayer = await db.player.create({
        data: {
          name: "মাশরাফি বিন মর্তুজা",
          khelaghorId: generateKhelaghorId(seq++),
          phoneHmac: "hmac-captain-phone-private-999",
          photoUrl: "https://r2.khelaghor.test/photos/captain.webp",
          isMinor: false,
          isPublic: true,
          hidePhotoPublicly: false,
        },
      });

      // Create a private player (isPublic = false)
      const privatePlayer = await db.player.create({
        data: {
          name: "গোপন খেলোয়াড়",
          khelaghorId: generateKhelaghorId(seq++),
          phoneHmac: "hmac-private-phone-888",
          photoUrl: "https://r2.khelaghor.test/photos/private.webp",
          isMinor: false,
          isPublic: false,
          hidePhotoPublicly: false,
        },
      });

      // Create a soft-deleted player
      const deletedPlayer = await db.player.create({
        data: {
          name: "মুছে ফেলা খেলোয়াড়",
          khelaghorId: generateKhelaghorId(seq++),
          phoneHmac: "hmac-deleted-phone-777",
          photoUrl: "https://r2.khelaghor.test/photos/deleted.webp",
          deletedAt: new Date(),
        },
      });

      // Enroll into Team A
      await db.squadMember.create({
        data: {
          tournamentId: ongoingTournamentId,
          teamId: teamAId,
          playerId: captainPlayer.id,
          isCaptain: true,
          jerseyNo: 2,
          isActive: true,
        },
      });
      await db.squadMember.create({
        data: {
          tournamentId: ongoingTournamentId,
          teamId: teamAId,
          playerId: privatePlayer.id,
          isCaptain: false,
          jerseyNo: 7,
          isActive: true,
        },
      });
      await db.squadMember.create({
        data: {
          tournamentId: ongoingTournamentId,
          teamId: teamAId,
          playerId: deletedPlayer.id,
          isCaptain: false,
          jerseyNo: 99,
          isActive: true,
        },
      });

      const data = await getPublicTournamentHub(ongoingTournamentSlug);
      expect(data).not.toBeNull();

      const teamA = data!.teams.find((t) => t.id === teamAId);
      expect(teamA).toBeDefined();
      expect(teamA!.squad).toBeDefined();

      // 1. Soft-deleted player MUST be excluded
      const names = teamA!.squad.map((s) => s.name);
      expect(names).not.toContain("মুছে ফেলা খেলোয়াড়");

      // 2. Captain MUST be ordered first
      expect(teamA!.squad[0].name).toBe("মাশরাফি বিন মর্তুজা");
      expect(teamA!.squad[0].isCaptain).toBe(true);
      expect(teamA!.squad[0].jerseyNo).toBe(2);
      expect(teamA!.squad[0].photoUrl).toBe("https://r2.khelaghor.test/photos/captain.webp");

      // 3. Private player photo must be masked to null
      const priv = teamA!.squad.find((s) => s.name === "গোপন খেলোয়াড়");
      expect(priv).toBeDefined();
      expect(priv!.isPublic).toBe(false);
      expect(priv!.photoUrl).toBeNull();

      // 4. Team B minor player photo must be masked to null and name masked to first name
      const teamB = data!.teams.find((t) => t.id === teamBId);
      expect(teamB).toBeDefined();
      const minor = teamB!.squad.find((s) => s.name === "কিশোর");
      expect(minor).toBeDefined();
      expect(minor!.photoUrl).toBeNull();
      expect(minor!.khelaghorId).toBeNull();
      expect(minor).not.toHaveProperty("isMinor");

      // 5. Zero leakage check
      const serialized = JSON.stringify(data!.teams);
      expect(serialized).not.toContain("hmac-captain-phone");
      expect(serialized).not.toContain("hmac-private-phone");
      expect(serialized).not.toContain("hmac-deleted-phone");
      expect(serialized).not.toContain("deletedAt");
      expect(serialized).not.toContain("userId");
      expect(serialized).not.toContain("joinCode");
    });
  });

  describe("3. Match Scorecard Accuracy", () => {
    it("returns structured scorecard with innings, batters, bowlers, and win margin", async () => {
      const scorecard = await getPublicMatchScorecard(match1Id);
      expect(scorecard).not.toBeNull();

      expect(scorecard!.tournament.name).toBe("বিজয় গোল্ড কাপ ২০২৬");
      expect(scorecard!.match.matchNo).toBe(1);
      expect(scorecard!.match.formattedMatchNo).toBe("১");
      expect(scorecard!.match.resultText).toBe("মিরপুর থান্ডার ১২ রানে জয়ী");

      // Innings 1 check
      expect(scorecard!.innings1).not.toBeNull();
      expect(scorecard!.innings1!.summary!.runs).toBe(78);
      expect(scorecard!.innings1!.summary!.wickets).toBe(3);
      expect(scorecard!.innings1!.summary!.formattedScore).toBe("৭৮/৩ (৮.০)");
      expect(scorecard!.innings1!.batters.length).toBe(1);
      expect(scorecard!.innings1!.batters[0].playerName).toBe("তামিম ইকবাল");
      expect(scorecard!.innings1!.batters[0].formattedRuns).toBe("৪৮");
      expect(scorecard!.innings1!.bowlers.length).toBe(1);
      expect(scorecard!.innings1!.bowlers[0].playerName).toBe("কিশোর");
      expect(scorecard!.innings1!.bowlers[0].khelaghorId).toBeNull();
      expect(scorecard!.innings1!.bowlers[0].formattedWickets).toBe("১");

      // Innings 2 check
      expect(scorecard!.innings2).not.toBeNull();
      expect(scorecard!.innings2!.summary!.runs).toBe(66);
      expect(scorecard!.innings2!.summary!.wickets).toBe(5);

      // MoM Minor Photo mask
      expect(scorecard!.match.momPlayer!.photoUrl).toBeNull();
    });
  });

  describe("4. Public Ongoing Tournaments Directory Query", () => {
    it("excludes DRAFT, ARCHIVED, and soft-deleted tournaments and sorts live-match tournaments first", async () => {
      const testTag = `dirtag-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

      // Create ARCHIVED tournament (must be excluded)
      const archivedT = await db.tournament.create({
        data: {
          name: `সংরক্ষিত টুর্নামেন্ট ${testTag}`,
          slug: `archived-dir-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          organizerId: organizerUserId,
          status: TournamentStatus.ARCHIVED,
          rulesJson: { schemaVersion: 1, playersPerTeam: 9, oversPerInnings: 8, ballsPerOver: 6 },
        },
      });

      // Create COMPLETED tournament (excluded by default ONGOING, included when status="COMPLETED")
      const completedT = await db.tournament.create({
        data: {
          name: `সমাপ্ত কাপ ২০২৬ ${testTag}`,
          slug: `completed-dir-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          organizerId: organizerUserId,
          district: "সিলেট",
          status: TournamentStatus.COMPLETED,
          rulesJson: { schemaVersion: 1, playersPerTeam: 9, oversPerInnings: 8, ballsPerOver: 6 },
        },
      });

      // Create soft-deleted ONGOING tournament (must be excluded)
      const deletedT = await db.tournament.create({
        data: {
          name: `মুছে ফেলা টুর্নামেন্ট ${testTag}`,
          slug: `deleted-dir-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          organizerId: organizerUserId,
          status: TournamentStatus.ONGOING,
          deletedAt: new Date(),
          rulesJson: { schemaVersion: 1, playersPerTeam: 9, oversPerInnings: 8, ballsPerOver: 6 },
        },
      });

      // Create another ONGOING tournament with newer startDate but 0 LIVE matches
      const newerNoLiveT = await db.tournament.create({
        data: {
          name: `চট্টগ্রাম নাইট কাপ ${testTag}`,
          slug: `ctg-night-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          organizerId: organizerUserId,
          district: "চট্টগ্রাম",
          upazila: "পাহাড়তলী",
          venue: "সাগরিকা মাঠ",
          startDate: new Date(Date.now() + 86400000),
          status: TournamentStatus.ONGOING,
          rulesJson: { schemaVersion: 1, playersPerTeam: 9, oversPerInnings: 8, ballsPerOver: 6 },
        },
      });

      // Create an ONGOING tournament with older startDate but 1 LIVE match (should sort FIRST!)
      const liveT = await db.tournament.create({
        data: {
          name: `রাজশাহী লাইভ কাপ ${testTag}`,
          slug: `raj-live-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          organizerId: organizerUserId,
          district: "রাজশাহী",
          startDate: new Date(Date.now() - 86400000 * 5),
          status: TournamentStatus.ONGOING,
          rulesJson: { schemaVersion: 1, playersPerTeam: 9, oversPerInnings: 8, ballsPerOver: 6 },
        },
      });

      await db.match.create({
        data: {
          tournamentId: liveT.id,
          matchNo: 1,
          roundNumber: 1,
          roundName: "১ম রাউন্ড",
          status: MatchStatus.LIVE,
        },
      });

      // Soft-deleted LIVE match must NOT count
      await db.match.create({
        data: {
          tournamentId: newerNoLiveT.id,
          matchNo: 1,
          roundNumber: 1,
          roundName: "১ম রাউন্ড",
          status: MatchStatus.LIVE,
          deletedAt: new Date(),
        },
      });

      const ongoingList = await getPublicOngoingTournaments({ query: testTag, limit: 50 });
      const ids = ongoingList.map((t) => t.id);

      expect(ids).not.toContain(archivedT.id);
      expect(ids).not.toContain(completedT.id);
      expect(ids).not.toContain(deletedT.id);
      expect(ids).toContain(liveT.id);
      expect(ids).toContain(newerNoLiveT.id);

      // Live tournament must appear before non-live newer tournament
      expect(ids.indexOf(liveT.id)).toBeLessThan(ids.indexOf(newerNoLiveT.id));

      const liveItem = ongoingList.find((t) => t.id === liveT.id)!;
      expect(liveItem.liveMatchCount).toBe(1);

      const noLiveItem = ongoingList.find((t) => t.id === newerNoLiveT.id)!;
      expect(noLiveItem.liveMatchCount).toBe(0);
      expect(noLiveItem.groundName).toBe("সাগরিকা মাঠ");

      // Ongoing tournament from beforeEach has 2 APPROVED teams and 1 PENDING team
      const ongoingHubList = await getPublicOngoingTournaments({ query: ongoingTournamentSlug, limit: 50 });
      const ongoingItem = ongoingHubList.find((t) => t.id === ongoingTournamentId);
      // Note: query matches name/district/upazila/venue, so search by name
      const byNameList = await getPublicOngoingTournaments({ query: "বিজয় গোল্ড কাপ ২০২৬", limit: 100 });
      const foundOngoing = byNameList.find((t) => t.id === ongoingTournamentId);
      expect(foundOngoing).toBeDefined();
      expect(foundOngoing!.teamCount).toBe(2);
      void ongoingItem;

      // Query filter works
      const ctgSearch = await getPublicOngoingTournaments({ query: `চট্টগ্রাম নাইট কাপ ${testTag}` });
      expect(ctgSearch.some((t) => t.id === newerNoLiveT.id)).toBe(true);
      expect(ctgSearch.some((t) => t.id === liveT.id)).toBe(false);

      // Completed tab returns completed tournament
      const completedList = await getPublicOngoingTournaments({ status: "COMPLETED", query: testTag });
      expect(completedList.some((t) => t.id === completedT.id)).toBe(true);
      expect(completedList.some((t) => t.id === liveT.id)).toBe(false);
    });
  });
});

