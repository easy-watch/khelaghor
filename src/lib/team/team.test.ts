import { describe, it, expect, beforeAll } from "vitest";
import { db } from "@/lib/db";
import { StaffRole, MatchStatus } from "@prisma/client";
import {
  bulkAddTeams,
  getTeamByJoinCode,
  submitCaptainSquad,
  registerPublicTeam,
  approveOrRejectTeam,
  toggleSquadLock,
  generateTeamShortName,
  generateJoinCode,
} from "./team-service";
import { generateKhelaghorId, parseKhelaghorId } from "@/lib/security/khelaghor-id";
import { rateLimiter } from "@/lib/rate-limit";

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

describe("Task 2.2: Bulk Team Add, Zero-Login Captain Squad Link & Approval Queue", () => {
  let organizerUserId: string;
  let tournamentId: string;
  let tournamentSlug: string;

  beforeAll(async () => {
    // 1. Setup Organizer User
    const user = await db.user.upsert({
      where: { email: "team-organizer@khelaghor.test" },
      update: { name: "জামাল হোসেন" },
      create: {
        email: "team-organizer@khelaghor.test",
        name: "জামাল হোসেন",
      },
    });
    organizerUserId = user.id;

    // 2. Setup Test Tournament
    tournamentSlug = `test-cup-2026-${Date.now()}`;
    const tournament = await db.tournament.create({
      data: {
        slug: tournamentSlug,
        organizerId: organizerUserId,
        name: "টেস্ট নকআউট কাপ ২০২৬",
        pitchType: "SHORT_PITCH",
        format: "KNOCKOUT",
        status: "ONGOING",
        publicRegistrationOpen: false,
        rulesSchemaVersion: 1,
        rulesJson: {
          schemaVersion: 1,
          pitchType: "SHORT_PITCH",
          playersPerTeam: 9,
          oversPerInnings: 8,
          ballsPerOver: 6,
          maxOversPerBowler: 2,
          lastManStands: true,
          wideRuns: 1,
          noBallRuns: 1,
        },
        staff: {
          create: {
            userId: organizerUserId,
            role: StaffRole.OWNER,
            label: "প্রধান সমন্বয়ক",
          },
        },
      },
    });
    tournamentId = tournament.id;
  });

  describe("1. Identifiers & Short Name Helpers", () => {
    it("generates clean short names from Bengali cricket team names", () => {
      const short1 = generateTeamShortName("মিরপুর টাইটান্স");
      expect(short1.length).toBeGreaterThanOrEqual(2);
      expect(short1.length).toBeLessThanOrEqual(6);

      const shortEnglish = generateTeamShortName("Mirpur Titans");
      expect(shortEnglish).toBe("MT");

      const shortSingle = generateTeamShortName("টাইটান্স");
      expect(shortSingle).toBe("TTN");
    });

    it("generates URL-safe joinCode with strong random suffix and safe Bangla-only handling", () => {
      const code1 = generateJoinCode("মিরপুর টাইটান্স");
      const code2 = generateJoinCode("মিরপুর টাইটান্স");
      expect(code1).toMatch(/^[a-z0-9-]+-[a-f0-9]{8}$/);
      expect(code1).not.toBe(code2); // Random suffix ensures distinctness

      const banglaOnly = generateJoinCode("অজানা বাংলা দল");
      expect(banglaOnly).not.toContain("tournament-");
      expect(banglaOnly).toMatch(/^[a-z0-9-]+-[a-f0-9]{8}$/);
    });
  });

  describe("2. Bulk Team Add (24 Teams in <10 seconds)", () => {
    it("adds 24 teams in batch with sequential registrationOrder and unique joinCodes in <10 seconds", async () => {
      const rawText = BANGLA_24_TEAMS.join("\n");

      const startTime = Date.now();
      const createdTeams = await bulkAddTeams(
        tournamentId,
        rawText,
        organizerUserId
      );
      const durationMs = Date.now() - startTime;

      // Done Criteria: <10 seconds
      expect(durationMs).toBeLessThan(10_000);
      expect(createdTeams).toHaveLength(24);

      // Verify sequential registrationOrder 1 to 24
      const orders = createdTeams.map((t) => t.registrationOrder);
      expect(orders).toEqual(Array.from({ length: 24 }, (_, i) => i + 1));

      // Verify each joinCode is unique
      const joinCodes = new Set(createdTeams.map((t) => t.joinCode));
      expect(joinCodes.size).toBe(24);

      // Verify default status is APPROVED
      for (const team of createdTeams) {
        expect(team.approvalStatus).toBe("APPROVED");
        expect(team.squadLocked).toBe(false);
      }
    });
  });

  describe("3. Zero-Login Captain Squad Page & Submission", () => {
    it("retrieves team and squad data with zero login at /squad/[joinCode]", async () => {
      const firstTeam = await db.tournamentTeam.findFirstOrThrow({
        where: { tournamentId, registrationOrder: 1 },
      });

      const data = await getTeamByJoinCode(firstTeam.joinCode);
      expect(data.team.name).toBe(firstTeam.name);
      expect(data.tournament.name).toBe("টেস্ট নকআউট কাপ ২০২৬");
      expect(data.isLocked).toBe(false);
      expect(data.squad).toEqual([]);
    });

    it("submits 9 players inside WhatsApp WebView with zero login and generates valid Khelaghor IDs", async () => {
      const team = await db.tournamentTeam.findFirstOrThrow({
        where: { tournamentId, registrationOrder: 1 },
      });

      const playerNames = [
        "তানভীর আহমেদ",
        "রাকিবুল হাসান",
        "মেহেদী হাসান",
        "আরিফুর রহমান",
        "মাহমুদুল হক",
        "এনামুল হক",
        "তৌহিদ হৃদয়",
        "তাসকিন আহমেদ",
        "মোস্তাফিজুর রহমান",
      ];

      const payload = {
        players: playerNames.map((name, i) => ({
          name,
          playingRole: i === 0 ? "ALL_ROUNDER" : i < 5 ? "BATTER" : "BOWLER",
          jerseyNo: i + 1,
          isCaptain: i === 0,
          area: "মিরপুর",
        })),
      };

      const result = await submitCaptainSquad(
        team.joinCode,
        payload,
        "192.168.1.101"
      );

      expect(result.success).toBe(true);
      expect(result.count).toBe(9);

      // Verify squad members in DB
      const updatedSquad = await db.squadMember.findMany({
        where: { teamId: team.id },
        include: { player: true },
        orderBy: { jerseyNo: "asc" },
      });

      expect(updatedSquad).toHaveLength(9);
      expect(updatedSquad[0].isCaptain).toBe(true);
      expect(updatedSquad[0].joinedVia).toBe("CAPTAIN_LINK");
      expect(updatedSquad[0].isApproved).toBe(true);

      // Verify captainName updated on team
      const updatedTeam = await db.tournamentTeam.findUniqueOrThrow({
        where: { id: team.id },
      });
      expect(updatedTeam.captainName).toBe("তানভীর আহমেদ");

      // Verify generated Khelaghor IDs have valid check characters
      for (const member of updatedSquad) {
        const parsed = parseKhelaghorId(member.player.khelaghorId);
        expect(parsed).not.toBeNull();
        expect(member.player.khelaghorId).toBe(
          generateKhelaghorId(parsed!.seqNo)
        );
      }
    });

    it("allows linking an existing player via their Khelaghor ID without creating duplicate player rows", async () => {
      // Find an existing player created in previous test for this tournament
      const existingPlayer = await db.player.findFirstOrThrow({
        where: {
          name: "তানভীর আহমেদ",
          squadMemberships: { some: { tournamentId } },
        },
        orderBy: { createdAt: "desc" },
      });

      // Submit squad for Team 1 including this existing player's khelaghorId
      const team1 = await db.tournamentTeam.findFirstOrThrow({
        where: { tournamentId, registrationOrder: 1 },
      });

      const payload = {
        players: [
          {
            name: "তানভীর আহমেদ",
            khelaghorId: existingPlayer.khelaghorId,
            isCaptain: true,
            playingRole: "ALL_ROUNDER",
          },
          {
            name: "নতুন খেলোয়াড় ২",
            playingRole: "BATTER",
          },
        ],
      };

      const result = await submitCaptainSquad(
        team1.joinCode,
        payload,
        "192.168.1.102"
      );
      expect(result.success).toBe(true);

      const team1Squad = await db.squadMember.findMany({
        where: { teamId: team1.id },
      });
      expect(team1Squad.map((s) => s.playerId)).toContain(existingPlayer.id);
    });
  });

  describe("4. Locked Squad Rejection", () => {
    it("rejects edits when squadLocked is set to true", async () => {
      const team = await db.tournamentTeam.findFirstOrThrow({
        where: { tournamentId, registrationOrder: 2 },
      });

      // Organizer locks squad
      await toggleSquadLock(tournamentId, team.id, true, organizerUserId);

      // Captain attempts to submit
      await expect(
        submitCaptainSquad(
          team.joinCode,
          {
            players: [{ name: "প্লেয়ার ১" }],
          },
          "192.168.1.103"
        )
      ).rejects.toThrow();

      // Unlock for future tests
      await toggleSquadLock(tournamentId, team.id, false, organizerUserId);
    });

    it("rejects edits once the team's first match starts (status: LIVE or COMPLETED)", async () => {
      const teamA = await db.tournamentTeam.findFirstOrThrow({
        where: { tournamentId, registrationOrder: 2 },
      });
      const teamB = await db.tournamentTeam.findFirstOrThrow({
        where: { tournamentId, registrationOrder: 3 },
      });

      // Create a LIVE match involving teamA
      await db.match.create({
        data: {
          tournamentId,
          matchNo: 99,
          roundNumber: 1,
          roundName: "১ম রাউন্ড",
          teamAId: teamA.id,
          teamBId: teamB.id,
          status: MatchStatus.LIVE,
          rulesSnapshotJson: {},
        },
      });

      // Captain squad submission for teamA must now be rejected
      await expect(
        submitCaptainSquad(
          teamA.joinCode,
          {
            players: [{ name: "প্লেয়ার এক্স" }],
          },
          "192.168.1.104"
        )
      ).rejects.toThrow();
    });
  });

  describe("5. Public Team Registration & Pending Approval Queue", () => {
    it("rejects public registration when publicRegistrationOpen is false", async () => {
      await expect(
        registerPublicTeam(
          tournamentSlug,
          {
            teamName: "পাবলিক রাইডার্স",
            captainName: "সাকিব",
            captainPhone: "01712345678",
            players: [{ name: "খেলোয়াড় ১" }],
          },
          "192.168.1.105"
        )
      ).rejects.toThrow();
    });

    it("submits team into approvalStatus: PENDING when publicRegistrationOpen is true", async () => {
      // Enable public registration
      await db.tournament.update({
        where: { id: tournamentId },
        data: { publicRegistrationOpen: true },
      });

      const res = await registerPublicTeam(
        tournamentSlug,
        {
          teamName: "পাবলিক টাইগার্স",
          captainName: "মুশফিকুর রহিম",
          captainPhone: "01711223344",
          players: [
            { name: "মুশফিকুর রহিম" },
            { name: "মাহমুদ আলী" },
            { name: "সাব্বির রহমান" },
          ],
        },
        "192.168.1.106"
      );

      expect(res.success).toBe(true);
      expect(res.approvalStatus).toBe("PENDING");

      // Verify in DB
      const pendingTeam = await db.tournamentTeam.findUniqueOrThrow({
        where: { id: res.teamId },
        include: { squad: true },
      });

      expect(pendingTeam.approvalStatus).toBe("PENDING");
      expect(pendingTeam.registrationOrder).toBeNull(); // Stays hidden from numbered fixtures
      expect(pendingTeam.squad).toHaveLength(3);
      expect(pendingTeam.squad[0].isApproved).toBe(false); // Hidden until approved
      expect(pendingTeam.captainPhoneHmac).toBeDefined(); // Phone hashed
      expect(pendingTeam.captainPhoneHmac).not.toContain("01711223344"); // Never in plain text
    });

    it("organizer approves pending team: assigns next sequential registrationOrder and approves squad", async () => {
      const pendingTeam = await db.tournamentTeam.findFirstOrThrow({
        where: { tournamentId, approvalStatus: "PENDING" },
      });

      const approved = await approveOrRejectTeam(
        tournamentId,
        pendingTeam.id,
        "APPROVE",
        organizerUserId
      );

      expect(approved.approvalStatus).toBe("APPROVED");
      expect(approved.registrationOrder).toBe(25); // Next after the bulk 24 teams

      // Verify squad members are now approved
      const squad = await db.squadMember.findMany({
        where: { teamId: pendingTeam.id },
      });
      for (const member of squad) {
        expect(member.isApproved).toBe(true);
      }
    });

    it("organizer rejects pending team cleanly", async () => {
      // Register another pending team
      const res = await registerPublicTeam(
        tournamentSlug,
        {
          teamName: "বাতিল যোগ্য টিম",
          captainName: "টেস্ট ক্যাপ্টেন",
          captainPhone: "01811223344",
          players: [{ name: "খেলোয়াড় এক" }],
        },
        "192.168.1.107"
      );

      const rejected = await approveOrRejectTeam(
        tournamentId,
        res.teamId,
        "REJECT",
        organizerUserId
      );

      expect(rejected.approvalStatus).toBe("REJECTED");

      const squad = await db.squadMember.findMany({
        where: { teamId: res.teamId },
      });
      for (const member of squad) {
        expect(member.isApproved).toBe(false);
      }
    });
  });

  describe("6. DB Constraint @@unique([tournamentId, playerId]) Blocks Duplicate Enrollment", () => {
    it("blocks a player from being enrolled in multiple teams within the same tournament", async () => {
      // Player A is in Team 1
      const team1 = await db.tournamentTeam.findFirstOrThrow({
        where: { tournamentId, registrationOrder: 1 },
        include: { squad: { include: { player: true } } },
      });

      const playerInTeam1 = team1.squad[0].player;

      // Try to submit Player A's Khelaghor ID into Team 4
      const team4 = await db.tournamentTeam.findFirstOrThrow({
        where: { tournamentId, registrationOrder: 4 },
      });

      await expect(
        submitCaptainSquad(
          team4.joinCode,
          {
            players: [
              {
                name: playerInTeam1.name,
                khelaghorId: playerInTeam1.khelaghorId,
                playingRole: "BATTER",
              },
            ],
          },
          "192.168.1.108"
        )
      ).rejects.toThrow("এই খেলোয়াড় ইতিমধ্যেই টুর্নামেন্টের অন্য দলে নিবন্ধিত আছেন।");
    });
  });

  describe("7. Rate Limiting", () => {
    it("enforces CAPTAIN_SQUAD_SUBMIT rate limit (10 per 15 minutes) per team without blocking other captains on shared Wi-Fi", async () => {
      const testIp = "10.0.0.99";

      const team5 = await db.tournamentTeam.findFirstOrThrow({
        where: { tournamentId, registrationOrder: 5 },
      });
      const team6 = await db.tournamentTeam.findFirstOrThrow({
        where: { tournamentId, registrationOrder: 6 },
      });

      const scopedKey5 = `squad-submit:${team5.joinCode}:${testIp}`;
      const scopedKey6 = `squad-submit:${team6.joinCode}:${testIp}`;
      rateLimiter.reset(scopedKey5);
      rateLimiter.reset(scopedKey6);

      const payload = {
        players: [{ name: "রেট লিমিট টেস্ট খেলোয়াড়" }],
      };

      // 1st request succeeds
      const firstRes = await submitCaptainSquad(team5.joinCode, payload, testIp);
      expect(firstRes.success).toBe(true);

      // Saturate remaining 9 slots for team5 on testIp
      for (let i = 0; i < 9; i++) {
        rateLimiter.check(scopedKey5, { limit: 10, windowMs: 15 * 60 * 1000 });
      }

      // 11th request for team5 on testIp must be blocked by rate limiter
      await expect(
        submitCaptainSquad(team5.joinCode, payload, testIp)
      ).rejects.toThrow("খুব বেশি অনুরোধ পাঠানো হয়েছে");

      // Another captain (team6) on the exact same shared ground Wi-Fi / CGNAT IP MUST still succeed
      const team6Res = await submitCaptainSquad(team6.joinCode, payload, testIp);
      expect(team6Res.success).toBe(true);
    });
  });

  describe("8. Batch 1: Diff Sync, ID Preservation, Approved Team Check & Minor Privacy", () => {
    it("rejects captain squad submission if team is not APPROVED", async () => {
      // Register a pending public team
      const res = await registerPublicTeam(
        tournamentSlug,
        {
          teamName: "অননুমোদিত টিম",
          captainName: "টেস্ট ক্যাপ্টেন",
          captainPhone: "01700112233",
          players: [{ name: "খেলোয়াড় এক" }],
        },
        "192.168.1.199"
      );

      const pendingTeam = await db.tournamentTeam.findUniqueOrThrow({
        where: { id: res.teamId },
      });

      // Attempt submitCaptainSquad on pending team
      await expect(
        submitCaptainSquad(
          pendingTeam.joinCode,
          { players: [{ name: "অননুমোদিত নতুন খেলোয়াড়" }] },
          "192.168.1.199"
        )
      ).rejects.toThrow("টিমটি এখনও অনুমোদিত হয়নি");

      // Attempt getTeamByJoinCode on pending team
      await expect(
        getTeamByJoinCode(pendingTeam.joinCode)
      ).rejects.toThrow("টিমটি এখনও অনুমোদিত হয়নি");
    });

    it("preserves existing player IDs on re-submit without creating duplicate shadow players", async () => {
      const team7 = await db.tournamentTeam.findFirstOrThrow({
        where: { tournamentId, registrationOrder: 7 },
      });

      const sakibName = `সাকিব টেস্ট-${Date.now()}`;
      const tamimName = `তামিম টেস্ট-${Date.now()}`;
      const riyadName = `মাহমুদুল্লাহ টেস্ট-${Date.now()}`;

      // 1st submission: Add 2 players
      const sub1 = await submitCaptainSquad(
        team7.joinCode,
        {
          players: [
            { name: sakibName, jerseyNo: 75, playingRole: "ALL_ROUNDER" },
            { name: tamimName, jerseyNo: 28, playingRole: "BATTER" },
          ],
        },
        "192.168.2.1"
      );
      expect(sub1.success).toBe(true);

      const squadBefore = await db.squadMember.findMany({
        where: { teamId: team7.id },
        include: { player: true },
        orderBy: { jerseyNo: "asc" },
      });
      expect(squadBefore).toHaveLength(2);
      const tamimBefore = squadBefore.find((s) => s.player.name === tamimName)!;
      const sakibBefore = squadBefore.find((s) => s.player.name === sakibName)!;

      // 2nd submission: Keep Sakib (update jersey to 76), keep Tamim, add Mahmudullah
      const sub2 = await submitCaptainSquad(
        team7.joinCode,
        {
          players: [
            {
              id: sakibBefore.player.id,
              name: sakibName,
              jerseyNo: 76,
              playingRole: "ALL_ROUNDER",
            },
            {
              khelaghorId: tamimBefore.player.khelaghorId,
              name: tamimName,
              jerseyNo: 28,
              playingRole: "BATTER",
            },
            {
              name: riyadName,
              jerseyNo: 30,
              playingRole: "ALL_ROUNDER",
            },
          ],
        },
        "192.168.2.2"
      );
      expect(sub2.success).toBe(true);

      const squadAfter = await db.squadMember.findMany({
        where: { teamId: team7.id },
        include: { player: true },
        orderBy: { jerseyNo: "asc" },
      });
      expect(squadAfter).toHaveLength(3);

      const sakibAfter = squadAfter.find((s) => s.player.name === sakibName)!;
      expect(sakibAfter.playerId).toBe(sakibBefore.playerId);
      expect(sakibAfter.player.khelaghorId).toBe(sakibBefore.player.khelaghorId);
      expect(sakibAfter.jerseyNo).toBe(76);

      const tamimAfter = squadAfter.find((s) => s.player.name === tamimName)!;
      expect(tamimAfter.playerId).toBe(tamimBefore.playerId);
      expect(tamimAfter.player.khelaghorId).toBe(tamimBefore.player.khelaghorId);

      // Verify no duplicate shadow players were created with the unique test name
      const totalSakibs = await db.player.count({
        where: { name: sakibName },
      });
      expect(totalSakibs).toBe(1);
    });

    it("preserves squad members who joined via INVITE_LINK when captain edits squad", async () => {
      const team8 = await db.tournamentTeam.findFirstOrThrow({
        where: { tournamentId, registrationOrder: 8 },
      });

      // Create an invite-link self-onboarded player
      const invitePlayer = await db.player.create({
        data: {
          khelaghorId: generateKhelaghorId(900000 + Math.floor(Math.random() * 99999)),
          name: "সেলফ অনবোর্ড খেলোয়াড়",
          playingRole: "BOWLER",
          isClaimed: false,
        },
      });
      await db.squadMember.create({
        data: {
          tournamentId,
          teamId: team8.id,
          playerId: invitePlayer.id,
          jerseyNo: 99,
          joinedVia: "INVITE_LINK",
          isApproved: true,
        },
      });

      // Captain submits squad with their own player via CAPTAIN_LINK
      await submitCaptainSquad(
        team8.joinCode,
        {
          players: [
            { name: "ক্যাপ্টেনের খেলোয়াড়", jerseyNo: 11, playingRole: "BATTER" },
          ],
        },
        "192.168.2.3"
      );

      const team8Squad = await db.squadMember.findMany({
        where: { teamId: team8.id },
        include: { player: true },
      });

      // Both captain's player and self-joined invite-link player must exist
      expect(team8Squad).toHaveLength(2);
      const inviteMember = team8Squad.find((s) => s.playerId === invitePlayer.id);
      expect(inviteMember).toBeDefined();
      expect(inviteMember?.joinedVia).toBe("INVITE_LINK");
    });

    it("scopes isMinor update safely and enforces hidePhotoPublicly: true", async () => {
      const team9 = await db.tournamentTeam.findFirstOrThrow({
        where: { tournamentId, registrationOrder: 9 },
      });

      await submitCaptainSquad(
        team9.joinCode,
        {
          players: [
            {
              name: "অনূর্ধ্ব ১৮ কিশোর খেলোয়াড়",
              jerseyNo: 17,
              isMinor: true,
              playingRole: "BATTER",
            },
          ],
        },
        "192.168.2.4"
      );

      const squad = await db.squadMember.findMany({
        where: { teamId: team9.id },
        include: { player: true },
      });

      const minorMember = squad[0];
      expect(minorMember.player.isMinor).toBe(true);
      expect(minorMember.player.hidePhotoPublicly).toBe(true);
    });
  });
});

