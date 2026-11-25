import { PrismaClient, StaffRole } from "@prisma/client";
import { generateKhelaghorId } from "../src/lib/security/khelaghor-id";
import { hashPhoneHmac } from "../src/lib/security/phone-hmac";
import { TournamentRulesSchema } from "../src/lib/cricket/rules-schema";
import { calculateImpactPoints } from "../src/lib/cricket/mom-suggest";
import { createScorerPinLink } from "../src/lib/auth/scorer-pin-service";
import { computeMatchState, type ScoringEvent } from "../src/lib/cricket/scoring-reducer";

const prisma = new PrismaClient();

const DEFAULT_SLUG = "demo-cup-2026";
const SEED_PHONE_SECRET =
  process.env.PHONE_HMAC_SECRET ||
  "59e94d704ba247b0464ac5f8ecc9c35035cc38432b55ca9b1c4ae1c9adf9ca18";

interface CliArgs {
  ownerEmail: string | null;
  slug: string;
  cleanup: boolean;
}

function parseCliArgs(argv: string[]): CliArgs {
  let ownerEmail: string | null = process.env.DEMO_OWNER_EMAIL?.trim().toLowerCase() || null;
  let slug = DEFAULT_SLUG;
  let cleanup = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--cleanup") {
      cleanup = true;
    } else if (arg.startsWith("--owner-email=")) {
      ownerEmail = arg.slice("--owner-email=".length).trim().toLowerCase() || null;
    } else if (arg === "--owner-email" && argv[i + 1]) {
      ownerEmail = argv[++i].trim().toLowerCase() || null;
    } else if (arg.startsWith("--slug=")) {
      slug = arg.slice("--slug=".length).trim() || DEFAULT_SLUG;
    } else if (arg === "--slug" && argv[i + 1]) {
      slug = argv[++i].trim() || DEFAULT_SLUG;
    }
  }

  return { ownerEmail, slug, cleanup };
}

const DEMO_TEAMS = [
  { name: "মিরপুর টাইটান্স", shortName: "MRT", groupName: "A", color: "#16a34a", captain: "তানভীর আহমেদ", phone: "01722000001" },
  { name: "ধানমন্ডি ডায়নামাইটস", shortName: "DMD", groupName: "A", color: "#0284c7", captain: "সাকিব হাসান", phone: "01722000002" },
  { name: "গুলশান গ্ল্যাডিয়েটর্স", shortName: "GLG", groupName: "A", color: "#9333ea", captain: "রাকিবুল ইসলাম", phone: "01722000003" },
  { name: "উত্তরা ওয়ারিয়র্স", shortName: "UTW", groupName: "A", color: "#ea580c", captain: "মেহেদী হাসান", phone: "01722000004" },
  { name: "মতিঝিল রাইডার্স", shortName: "MJR", groupName: "B", color: "#dc2626", captain: "মাহমুদুল হক", phone: "01722000005" },
  { name: "মোহাম্মদপুর ফাইটার্স", shortName: "MPF", groupName: "B", color: "#0d9488", captain: "আরিফুর রহমান", phone: "01722000006" },
  { name: "বাড্ডা ব্লাস্টার্স", shortName: "BDB", groupName: "B", color: "#4f46e5", captain: "তৌহিদ হৃদয়", phone: "01722000007" },
  { name: "বনশ্রী কিংস", shortName: "BNK", groupName: "B", color: "#ca8a04", captain: "এনামুল হক", phone: "01722000008" },
];

const FIRST_NAMES = [
  "তানভীর", "রাকিব", "তাসকিন", "সৌম্য", "আফিফ", "নুরুল", "মেহেদী", "মোস্তাফিজ", "শরিফুল",
  "সাকিব", "লিটন", "নাজমুল", "তাওহীদ", "মাহমুদ", "জাকের", "রিশাদ", "তানজিম", "হাসান",
  "ইমরান", "কামরুল", "জাকারিয়া", "শফিউল", "আসিফ", "শাহাদাত", "সাইফুল", "রেজওয়ান", "ফয়সাল",
  "তারেক", "হাবিবুর", "রুবেল", "সোহাগ", "আল-আমিন", "মোসাদ্দেক", "নাঈম", "ইয়াসির", "এবাদত",
];

const LAST_NAMES = [
  "আহমেদ", "হাসান", "ইসলাম", "সরকার", "হোসেন", "রহমান", "মিরাজ", "খান", "চৌধুরী",
  "মাহমুদ", "কবীর", "দাস", "তালুকদার", "সিকদার", "ভুঁইয়া", "পাটোয়ারী",
];

const AREAS = ["মিরপুর", "ধানমন্ডি", "গুলশান", "উত্তরা", "মতিঝিল", "মোহাম্মদপুর", "বাড্ডা", "বনশ্রী"];

async function createUniquePlayer(params: {
  name: string;
  area: string;
  playingRole: "BATTER" | "BOWLER" | "ALL_ROUNDER" | "WICKET_KEEPER";
  isMinor: boolean;
}) {
  const tempId = `TEMP-DEMO-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const created = await prisma.player.create({
    data: {
      name: params.name,
      khelaghorId: tempId,
      district: "ঢাকা",
      upazila: params.area,
      area: params.area,
      playingRole: params.playingRole,
      isMinor: params.isMinor,
      hidePhotoPublicly: params.isMinor,
      isPublic: !params.isMinor,
    },
  });

  let seq = created.seqNo;
  let khelaghorId = generateKhelaghorId(seq);
  let attempts = 0;
  while (attempts < 50) {
    const collision = await prisma.player.findUnique({
      where: { khelaghorId },
      select: { id: true },
    });
    if (!collision || collision.id === created.id) {
      break;
    }
    const nextSeqRes = await prisma.$queryRaw<Array<{ nextval: bigint }>>`
      SELECT nextval('"Player_seqNo_seq"')
    `;
    seq = Number(nextSeqRes[0].nextval);
    khelaghorId = generateKhelaghorId(seq);
    attempts++;
  }

  return prisma.player.update({
    where: { id: created.id },
    data: { khelaghorId },
  });
}

async function cleanupDemoTournament(slug: string) {
  const existing = await prisma.tournament.findUnique({
    where: { slug },
    select: { id: true, slug: true, deletedAt: true },
  });

  if (!existing || existing.deletedAt !== null) {
    console.log(`ℹ️ No active demo tournament found for slug "${slug}". Nothing to clean up.`);
    return;
  }

  const now = new Date();
  const mutatedSlug = `${existing.slug}-deleted-${Date.now()}`;

  const squadMembers = await prisma.squadMember.findMany({
    where: { tournamentId: existing.id },
    select: { playerId: true },
  });
  const candidatePlayerIds = Array.from(new Set(squadMembers.map((s) => s.playerId)));

  await prisma.$transaction(
    async (tx) => {
      await tx.playerMatchStats.updateMany({
        where: { match: { tournamentId: existing.id }, deletedAt: null },
        data: { deletedAt: now },
      });

      await tx.match.updateMany({
        where: { tournamentId: existing.id, deletedAt: null },
        data: { deletedAt: now },
      });

      await tx.tournamentTeam.updateMany({
        where: { tournamentId: existing.id, deletedAt: null },
        data: { deletedAt: now },
      });

      await tx.tournamentStaff.updateMany({
        where: { tournamentId: existing.id },
        data: { isActive: false },
      });

      await tx.tournament.update({
        where: { id: existing.id },
        data: { deletedAt: now, slug: mutatedSlug },
      });

      // Soft-delete demo players that are not enrolled in any other tournament (batched)
      if (candidatePlayerIds.length > 0) {
        const enrolledElsewhere = await tx.squadMember.findMany({
          where: {
            playerId: { in: candidatePlayerIds },
            tournamentId: { not: existing.id },
          },
          select: { playerId: true },
        });
        const keepIds = new Set(enrolledElsewhere.map((s) => s.playerId));
        const softDeleteIds = candidatePlayerIds.filter((id) => !keepIds.has(id));
        if (softDeleteIds.length > 0) {
          await tx.player.updateMany({
            where: {
              id: { in: softDeleteIds },
              isClaimed: false,
              deletedAt: null,
            },
            data: { deletedAt: now },
          });
        }
      }
    },
    { timeout: 30000, maxWait: 10000 }
  );

  console.log(`🧹 Soft-deleted demo tournament "${slug}" -> "${mutatedSlug}" without touching any unrelated records.`);
}

async function printExistingSummary(tournamentId: string, slug: string) {
  const liveMatch = await prisma.match.findFirst({
    where: { tournamentId, status: "LIVE", deletedAt: null },
    select: { id: true },
  });
  const anyAdult = await prisma.squadMember.findFirst({
    where: {
      tournamentId,
      isActive: true,
      player: { isMinor: false, isPublic: true, deletedAt: null },
    },
    select: { player: { select: { khelaghorId: true } } },
  });
  const anyMinor = await prisma.squadMember.findFirst({
    where: {
      tournamentId,
      isActive: true,
      player: { isMinor: true, deletedAt: null },
    },
    select: { player: { select: { khelaghorId: true } } },
  });

  console.log(`\nℹ️ Demo tournament "${slug}" already exists (idempotent skip).`);
  console.log("------------------------------------------------------------");
  console.log(`Public Hub:          /t/${slug}`);
  console.log(`Organizer Dashboard: /organizer/tournaments/${tournamentId}`);
  if (liveMatch) {
    console.log(`Live Match Center:   /m/${liveMatch.id}`);
    console.log(`Live Scorer PWA:     /scorer/${liveMatch.id} (use previously generated PIN or create a new one in dashboard)`);
  }
  if (anyAdult?.player) {
    console.log(`Adult Passport:      /p/${anyAdult.player.khelaghorId}`);
  }
  if (anyMinor?.player) {
    console.log(`Minor Passport (404):/p/${anyMinor.player.khelaghorId}`);
  }
  console.log("------------------------------------------------------------\n");
}

async function main() {
  const { ownerEmail, slug, cleanup } = parseCliArgs(process.argv.slice(2));

  if (cleanup) {
    await cleanupDemoTournament(slug);
    return;
  }

  if (!ownerEmail) {
    console.error("❌ Missing owner email. Provide --owner-email=<email> or set DEMO_OWNER_EMAIL.");
    console.error("   Example: npm run seed:demo -- --owner-email=you@example.com");
    process.exit(1);
  }

  // Idempotency check
  const existing = await prisma.tournament.findUnique({
    where: { slug },
    select: { id: true, deletedAt: true },
  });
  if (existing && existing.deletedAt === null) {
    await printExistingSummary(existing.id, slug);
    return;
  }

  // 1. Lookup or create owner User
  let owner = await prisma.user.findUnique({
    where: { email: ownerEmail },
  });
  if (!owner) {
    owner = await prisma.user.create({
      data: {
        email: ownerEmail,
        name: "ডেমো আয়োজক",
      },
    });
    console.log(`👤 Created owner user: ${owner.email} (${owner.id})`);
  } else {
    console.log(`👤 Found existing owner user: ${owner.email} (${owner.id})`);
  }

  // 2. Create GROUP_KNOCKOUT ONGOING tournament
  const rules = TournamentRulesSchema.parse({
    playersPerTeam: 9,
    oversPerInnings: 8,
    ballsPerOver: 6,
    maxOversPerBowler: 2,
    lastManStands: true,
    wideRuns: 1,
    wideRebowl: true,
    noBallRuns: 1,
    noBallRebowl: true,
  });

  const tournament = await prisma.tournament.create({
    data: {
      slug,
      name: "খেলাঘর ডেমো গোল্ড কাপ ২০২৬",
      venue: "মিরপুর কেন্দ্রীয় ক্রিকেট মাঠ, ঢাকা",
      district: "ঢাকা",
      upazila: "মিরপুর",
      startDate: new Date("2026-12-01T15:00:00+06:00"),
      pitchType: "SHORT_PITCH",
      format: "GROUP_KNOCKOUT",
      status: "ONGOING",
      publicRegistrationOpen: true,
      rulesSchemaVersion: 1,
      rulesJson: rules,
      ogVersion: 1,
      organizerId: owner.id,
      staff: {
        create: {
          userId: owner.id,
          label: "প্রধান আয়োজক",
          role: StaffRole.OWNER,
          isActive: true,
        },
      },
    },
  });

  // 3. Create 8 teams (4 in Group A, 4 in Group B) with 9 players each (incl. 2 U18 minors)
  type CreatedTeamWithSquad = {
    team: Awaited<ReturnType<typeof prisma.tournamentTeam.create>>;
    players: Array<Awaited<ReturnType<typeof createUniquePlayer>>>;
  };

  const teamsWithSquad: CreatedTeamWithSquad[] = [];
  let adultSampleKhelaghorId = "";
  let minorSampleKhelaghorId = "";

  for (let tIdx = 0; tIdx < DEMO_TEAMS.length; tIdx++) {
    const t = DEMO_TEAMS[tIdx];
    const team = await prisma.tournamentTeam.create({
      data: {
        tournamentId: tournament.id,
        name: t.name,
        shortName: t.shortName,
        groupName: t.groupName,
        themeColor: t.color,
        joinCode: `${t.shortName.toLowerCase()}-demo-${Math.random().toString(36).slice(2, 6)}`,
        registrationOrder: tIdx + 1,
        approvalStatus: "APPROVED",
        captainName: t.captain,
        captainPhoneHmac: hashPhoneHmac(t.phone, SEED_PHONE_SECRET),
        registrationOpen: false,
        squadLocked: true,
      },
    });

    const players: Array<Awaited<ReturnType<typeof createUniquePlayer>>> = [];
    for (let pIdx = 0; pIdx < 9; pIdx++) {
      // 2 U18 minor players: team 0 player 8, and team 4 player 8
      const isMinor = (tIdx === 0 || tIdx === 4) && pIdx === 8;
      const firstName = pIdx === 0 ? t.captain.split(" ")[0] : FIRST_NAMES[(tIdx * 9 + pIdx) % FIRST_NAMES.length];
      const lastName = pIdx === 0 ? (t.captain.split(" ")[1] || "আহমেদ") : LAST_NAMES[(tIdx * 5 + pIdx) % LAST_NAMES.length];
      const playerName = isMinor ? `${firstName} ${lastName} (অনূর্ধ্ব-১৮)` : `${firstName} ${lastName}`;
      const playingRole =
        pIdx === 0
          ? "ALL_ROUNDER"
          : pIdx <= 3
            ? "BATTER"
            : pIdx === 4
              ? "WICKET_KEEPER"
              : "BOWLER";

      const player = await createUniquePlayer({
        name: playerName,
        area: AREAS[tIdx % AREAS.length],
        playingRole,
        isMinor,
      });

      await prisma.squadMember.create({
        data: {
          tournamentId: tournament.id,
          teamId: team.id,
          playerId: player.id,
          jerseyNo: pIdx + 1,
          isCaptain: pIdx === 0,
          joinedVia: "ORGANIZER",
          isApproved: true,
          isActive: true,
        },
      });

      if (!isMinor && !adultSampleKhelaghorId) {
        adultSampleKhelaghorId = player.khelaghorId;
      }
      if (isMinor && !minorSampleKhelaghorId) {
        minorSampleKhelaghorId = player.khelaghorId;
      }

      players.push(player);
    }

    teamsWithSquad.push({ team, players });
  }

  // Helper to seed a COMPLETED match with Lineup, Innings, Stats & MoM
  async function createCompletedMatch(params: {
    matchNo: number;
    teamAIdx: number;
    teamBIdx: number;
    inn1Runs: number;
    inn1Wickets: number;
    inn1Balls: number;
    inn2Runs: number;
    inn2Wickets: number;
    inn2Balls: number;
    resultType: "BY_RUNS" | "BY_WICKETS";
    winnerIdx: number;
    marginRuns?: number;
    marginWickets?: number;
  }) {
    const a = teamsWithSquad[params.teamAIdx];
    const b = teamsWithSquad[params.teamBIdx];
    const winner = teamsWithSquad[params.winnerIdx];
    const momPlayer = winner.players[0];

    const match = await prisma.match.create({
      data: {
        tournamentId: tournament.id,
        matchNo: params.matchNo,
        roundNumber: 1,
        roundName: `গ্রুপ ${a.team.groupName}`,
        teamAId: a.team.id,
        teamBId: b.team.id,
        status: "COMPLETED",
        groundName: params.matchNo % 2 === 1 ? "পিচ ১ (পূর্ব)" : "পিচ ২ (পশ্চিম)",
        scheduledAt: new Date(Date.now() - (6 - params.matchNo) * 3600 * 1000),
        completedAt: new Date(Date.now() - (5 - params.matchNo) * 3600 * 1000),
        tossJson: { wonByTeamId: a.team.id, decision: "BAT" },
        rulesSnapshotJson: rules,
        winnerTeamId: winner.team.id,
        resultType: params.resultType,
        marginRuns: params.marginRuns ?? null,
        marginWickets: params.marginWickets ?? null,
        momPlayerId: momPlayer.id,
        scoringMode: "QUICK_RESULT",
        ogVersion: 1,
      },
    });

    for (let i = 0; i < a.players.length; i++) {
      await prisma.matchLineup.create({
        data: {
          matchId: match.id,
          teamId: a.team.id,
          playerId: a.players[i].id,
          battingOrder: i + 1,
          isPlayingXI: true,
        },
      });
    }
    for (let i = 0; i < b.players.length; i++) {
      await prisma.matchLineup.create({
        data: {
          matchId: match.id,
          teamId: b.team.id,
          playerId: b.players[i].id,
          battingOrder: i + 1,
          isPlayingXI: true,
        },
      });
    }

    await prisma.inningsSummary.create({
      data: {
        matchId: match.id,
        inningsNo: 1,
        battingTeamId: a.team.id,
        bowlingTeamId: b.team.id,
        runs: params.inn1Runs,
        wickets: params.inn1Wickets,
        legalBalls: params.inn1Balls,
        allottedBalls: 48,
        isCompleted: true,
        extrasJson: { wide: 3, noBall: 1, bye: 0, legBye: 1, penalty: 0 },
      },
    });

    await prisma.inningsSummary.create({
      data: {
        matchId: match.id,
        inningsNo: 2,
        battingTeamId: b.team.id,
        bowlingTeamId: a.team.id,
        runs: params.inn2Runs,
        wickets: params.inn2Wickets,
        legalBalls: params.inn2Balls,
        allottedBalls: 48,
        isCompleted: true,
        extrasJson: { wide: 2, noBall: 0, bye: 1, legBye: 0, penalty: 0 },
      },
    });

    // Create batting & bowling PlayerMatchStats for top performers on both teams
    const statEntries = [
      {
        teamId: a.team.id,
        playerId: a.players[0].id,
        runs: Math.floor(params.inn1Runs * 0.42),
        ballsFaced: 18,
        fours: 3,
        sixes: 2,
        isOut: false,
        ballsBowled: 12,
        runsConceded: Math.floor(params.inn2Runs * 0.25),
        wickets: 2,
        maidens: 0,
        catches: 1,
      },
      {
        teamId: a.team.id,
        playerId: a.players[1].id,
        runs: Math.floor(params.inn1Runs * 0.28),
        ballsFaced: 14,
        fours: 2,
        sixes: 1,
        isOut: true,
        ballsBowled: 0,
        runsConceded: 0,
        wickets: 0,
        maidens: 0,
        catches: 0,
      },
      {
        teamId: a.team.id,
        playerId: a.players[5].id,
        runs: 4,
        ballsFaced: 5,
        fours: 0,
        sixes: 0,
        isOut: true,
        ballsBowled: 12,
        runsConceded: 14,
        wickets: Math.max(1, params.inn2Wickets - 2),
        maidens: 0,
        catches: 0,
      },
      {
        teamId: b.team.id,
        playerId: b.players[0].id,
        runs: Math.floor(params.inn2Runs * 0.4),
        ballsFaced: 17,
        fours: 3,
        sixes: 2,
        isOut: params.winnerIdx !== params.teamBIdx,
        ballsBowled: 12,
        runsConceded: Math.floor(params.inn1Runs * 0.24),
        wickets: 2,
        maidens: 0,
        catches: 1,
      },
      {
        teamId: b.team.id,
        playerId: b.players[2].id,
        runs: Math.floor(params.inn2Runs * 0.26),
        ballsFaced: 13,
        fours: 2,
        sixes: 0,
        isOut: true,
        ballsBowled: 0,
        runsConceded: 0,
        wickets: 0,
        maidens: 0,
        catches: 0,
      },
      {
        teamId: b.team.id,
        playerId: b.players[6].id,
        runs: 6,
        ballsFaced: 6,
        fours: 1,
        sixes: 0,
        isOut: true,
        ballsBowled: 12,
        runsConceded: 16,
        wickets: Math.max(1, params.inn1Wickets - 2),
        maidens: 0,
        catches: 0,
      },
    ];

    for (const s of statEntries) {
      const impactPoints = calculateImpactPoints(
        {
          runs: s.runs,
          fours: s.fours,
          sixes: s.sixes,
          wickets: s.wickets,
          catches: s.catches,
          runOuts: 0,
          stumpings: 0,
        },
        s.teamId === winner.team.id
      );

      await prisma.playerMatchStats.create({
        data: {
          matchId: match.id,
          teamId: s.teamId,
          playerId: s.playerId,
          runs: s.runs,
          ballsFaced: s.ballsFaced,
          fours: s.fours,
          sixes: s.sixes,
          isOut: s.isOut,
          ballsBowled: s.ballsBowled,
          runsConceded: s.runsConceded,
          wickets: s.wickets,
          maidens: s.maidens,
          catches: s.catches,
          isPartial: false,
          impactPoints,
        },
      });
    }

    return match;
  }

  // 4. Create 4 COMPLETED Group Stage Matches (2 Group A, 2 Group B)
  await createCompletedMatch({
    matchNo: 1,
    teamAIdx: 0,
    teamBIdx: 1,
    inn1Runs: 84,
    inn1Wickets: 4,
    inn1Balls: 48,
    inn2Runs: 66,
    inn2Wickets: 7,
    inn2Balls: 48,
    resultType: "BY_RUNS",
    winnerIdx: 0,
    marginRuns: 18,
  });

  await createCompletedMatch({
    matchNo: 2,
    teamAIdx: 2,
    teamBIdx: 3,
    inn1Runs: 71,
    inn1Wickets: 6,
    inn1Balls: 48,
    inn2Runs: 72,
    inn2Wickets: 3,
    inn2Balls: 43,
    resultType: "BY_WICKETS",
    winnerIdx: 3,
    marginWickets: 5,
  });

  await createCompletedMatch({
    matchNo: 3,
    teamAIdx: 4,
    teamBIdx: 5,
    inn1Runs: 79,
    inn1Wickets: 5,
    inn1Balls: 48,
    inn2Runs: 67,
    inn2Wickets: 6,
    inn2Balls: 48,
    resultType: "BY_RUNS",
    winnerIdx: 4,
    marginRuns: 12,
  });

  await createCompletedMatch({
    matchNo: 4,
    teamAIdx: 6,
    teamBIdx: 7,
    inn1Runs: 63,
    inn1Wickets: 7,
    inn1Balls: 48,
    inn2Runs: 65,
    inn2Wickets: 4,
    inn2Balls: 41,
    resultType: "BY_WICKETS",
    winnerIdx: 7,
    marginWickets: 4,
  });

  // 5. Create 1 LIVE Match (Group A: Team 0 vs Team 2) with active ball-by-ball events & 6-digit Scorer PIN
  const liveTeamA = teamsWithSquad[0];
  const liveTeamB = teamsWithSquad[2];

  const liveMatch = await prisma.match.create({
    data: {
      tournamentId: tournament.id,
      matchNo: 5,
      roundNumber: 1,
      roundName: "গ্রুপ A",
      teamAId: liveTeamA.team.id,
      teamBId: liveTeamB.team.id,
      status: "LIVE",
      groundName: "পিচ ১ (পূর্ব)",
      scheduledAt: new Date(),
      tossJson: { wonByTeamId: liveTeamA.team.id, decision: "BAT" },
      rulesSnapshotJson: rules,
      scoringMode: "BALL_BY_BALL",
      scorerEpoch: 1,
      ogVersion: 1,
    },
  });

  for (let i = 0; i < liveTeamA.players.length; i++) {
    await prisma.matchLineup.create({
      data: {
        matchId: liveMatch.id,
        teamId: liveTeamA.team.id,
        playerId: liveTeamA.players[i].id,
        battingOrder: i + 1,
        isPlayingXI: true,
      },
    });
  }
  for (let i = 0; i < liveTeamB.players.length; i++) {
    await prisma.matchLineup.create({
      data: {
        matchId: liveMatch.id,
        teamId: liveTeamB.team.id,
        playerId: liveTeamB.players[i].id,
        battingOrder: i + 1,
        isPlayingXI: true,
      },
    });
  }

  const liveEvents: ScoringEvent[] = [
    {
      clientUuid: `demo-${liveMatch.id}-ms`,
      eventKind: "MATCH_START",
      sequenceNo: 1,
      scorerEpoch: 1,
      teamAId: liveTeamA.team.id,
      teamBId: liveTeamB.team.id,
      tossWonByTeamId: liveTeamA.team.id,
      tossDecision: "BAT",
    },
    {
      clientUuid: `demo-${liveMatch.id}-i1`,
      eventKind: "INNINGS_START",
      sequenceNo: 2,
      scorerEpoch: 1,
      inningsNo: 1,
      battingTeamId: liveTeamA.team.id,
      bowlingTeamId: liveTeamB.team.id,
      strikerId: liveTeamA.players[0].id,
      nonStrikerId: liveTeamA.players[1].id,
      bowlerId: liveTeamB.players[5].id,
    },
    { clientUuid: `demo-${liveMatch.id}-b1`, eventKind: "BALL", sequenceNo: 3, scorerEpoch: 1, inningsNo: 1, runsOffBat: 4, runsRan: 0 },
    { clientUuid: `demo-${liveMatch.id}-b2`, eventKind: "BALL", sequenceNo: 4, scorerEpoch: 1, inningsNo: 1, runsOffBat: 1, runsRan: 1 },
    { clientUuid: `demo-${liveMatch.id}-b3`, eventKind: "BALL", sequenceNo: 5, scorerEpoch: 1, inningsNo: 1, runsOffBat: 6, runsRan: 0 },
    { clientUuid: `demo-${liveMatch.id}-b4`, eventKind: "BALL", sequenceNo: 6, scorerEpoch: 1, inningsNo: 1, runsOffBat: 0, runsRan: 0 },
    { clientUuid: `demo-${liveMatch.id}-b5`, eventKind: "BALL", sequenceNo: 7, scorerEpoch: 1, inningsNo: 1, runsOffBat: 2, runsRan: 2 },
    { clientUuid: `demo-${liveMatch.id}-b6`, eventKind: "BALL", sequenceNo: 8, scorerEpoch: 1, inningsNo: 1, runsOffBat: 1, runsRan: 1 },
    { clientUuid: `demo-${liveMatch.id}-chg`, eventKind: "BOWLER_CHANGE", sequenceNo: 9, scorerEpoch: 1, inningsNo: 1, incomingPlayerId: liveTeamB.players[6].id },
    { clientUuid: `demo-${liveMatch.id}-b7`, eventKind: "BALL", sequenceNo: 10, scorerEpoch: 1, inningsNo: 1, runsOffBat: 4, runsRan: 0 },
    // After Over 1 (with 2 singles swapping strike + over end swapping strike), liveTeamA.players[1] is on strike
    { clientUuid: `demo-${liveMatch.id}-b8`, eventKind: "BALL", sequenceNo: 11, scorerEpoch: 1, inningsNo: 1, isWicket: true, wicketType: "BOWLED", outPlayerId: liveTeamA.players[1].id },
    { clientUuid: `demo-${liveMatch.id}-in3`, eventKind: "BATTER_IN", sequenceNo: 12, scorerEpoch: 1, inningsNo: 1, incomingPlayerId: liveTeamA.players[2].id },
  ];

  const liveLineup = [
    ...liveTeamA.players.map((p, i) => ({ playerId: p.id, teamId: liveTeamA.team.id, playerName: p.name, battingOrder: i + 1, isPlayingXI: true })),
    ...liveTeamB.players.map((p, i) => ({ playerId: p.id, teamId: liveTeamB.team.id, playerName: p.name, battingOrder: i + 1, isPlayingXI: true })),
  ];
  const liveState = computeMatchState(liveEvents, rules, liveLineup, {
    teamAId: liveTeamA.team.id,
    teamBId: liveTeamB.team.id,
    tossWonByTeamId: liveTeamA.team.id,
    tossDecision: "BAT",
  });

  if (liveState.validationErrors.length > 0) {
    throw new Error(
      `Seed demo live match invariant error: ${liveState.validationErrors.map((e) => e.message).join(", ")}`
    );
  }

  const inn1State = liveState.innings[1];

  const liveInnings = await prisma.inningsSummary.create({
    data: {
      matchId: liveMatch.id,
      inningsNo: 1,
      battingTeamId: liveTeamA.team.id,
      bowlingTeamId: liveTeamB.team.id,
      runs: inn1State.runs,
      wickets: inn1State.wickets,
      legalBalls: inn1State.legalBalls,
      allottedBalls: inn1State.allottedBalls,
      currentStrikerId: inn1State.currentStrikerId,
      currentNonStrikerId: inn1State.currentNonStrikerId,
      currentBowlerId: inn1State.currentBowlerId,
      lastEventSeq: inn1State.lastEventSeq,
      isCompleted: false,
      extrasJson: {
        wide: inn1State.extras.wide,
        noBall: inn1State.extras.noBall,
        bye: inn1State.extras.bye,
        legBye: inn1State.extras.legBye,
        penalty: inn1State.extras.penalty,
      },
    },
  });

  // Build ball summary map from reducer to populate accurate overNo, ballInOver, and crease IDs
  const ballSummaryMap = new Map<
    string,
    {
      overNo: number;
      ballInOver: number;
      strikerId: string;
      nonStrikerId: string | null;
      bowlerId: string;
      isLegalDelivery: boolean;
    }
  >();
  for (const b of inn1State.recentBalls) {
    ballSummaryMap.set(b.clientUuid, {
      overNo: b.overNo,
      ballInOver: b.ballInOver,
      strikerId: b.strikerId,
      nonStrikerId: b.nonStrikerId,
      bowlerId: b.bowlerId,
      isLegalDelivery: b.isLegalDelivery,
    });
  }
  for (const b of inn1State.currentOverEvents) {
    ballSummaryMap.set(b.clientUuid, {
      overNo: b.overNo,
      ballInOver: b.ballInOver,
      strikerId: b.strikerId,
      nonStrikerId: b.nonStrikerId,
      bowlerId: b.bowlerId,
      isLegalDelivery: b.isLegalDelivery,
    });
  }

  for (const ev of liveEvents) {
    const resolvedBall = ballSummaryMap.get(ev.clientUuid);
    await prisma.matchEvent.create({
      data: {
        matchId: liveMatch.id,
        inningsId: ev.eventKind === "MATCH_START" ? null : liveInnings.id,
        clientUuid: ev.clientUuid,
        eventKind: ev.eventKind,
        sequenceNo: ev.sequenceNo,
        scorerEpoch: ev.scorerEpoch ?? 1,
        inningsNo: ev.inningsNo ?? (ev.eventKind === "MATCH_START" ? null : 1),
        incomingPlayerId: ev.incomingPlayerId ?? null,
        overNo: ev.overNo ?? resolvedBall?.overNo ?? null,
        ballInOver: ev.ballInOver ?? resolvedBall?.ballInOver ?? null,
        strikerId: ev.strikerId ?? resolvedBall?.strikerId ?? null,
        nonStrikerId: ev.nonStrikerId ?? resolvedBall?.nonStrikerId ?? null,
        bowlerId: ev.bowlerId ?? resolvedBall?.bowlerId ?? null,
        runsOffBat: ev.runsOffBat ?? 0,
        runsRan: ev.runsRan ?? 0,
        extraType: ev.extraType ?? "NONE",
        extraRuns: ev.extraRuns ?? 0,
        isLegalDelivery: ev.isLegalDelivery ?? resolvedBall?.isLegalDelivery ?? true,
        isWicket: ev.isWicket ?? false,
        wicketType: ev.wicketType ?? null,
        outPlayerId: ev.outPlayerId ?? null,
        payloadJson:
          ev.eventKind === "MATCH_START"
            ? {
                teamAId: ev.teamAId,
                teamBId: ev.teamBId,
                tossWonByTeamId: ev.tossWonByTeamId,
                tossDecision: ev.tossDecision,
              }
            : ev.eventKind === "INNINGS_START"
              ? {
                  battingTeamId: ev.battingTeamId,
                  bowlingTeamId: ev.bowlingTeamId,
                }
              : undefined,
      },
    });
  }

  // Create active 6-digit Scorer PIN for the LIVE match
  const scorerPinResult = await createScorerPinLink({
    tournamentId: tournament.id,
    actorUserId: owner.id,
    label: "ডেমো লাইভ স্কোরার",
    scopedMatchId: liveMatch.id,
    expiresInHours: 72,
  });

  // 6. Remaining SCHEDULED Group Stage Matches
  const scheduledPairings: Array<[number, number, string]> = [
    [1, 3, "গ্রুপ A"],
    [0, 3, "গ্রুপ A"],
    [1, 2, "গ্রুপ A"],
    [4, 6, "গ্রুপ B"],
    [5, 7, "গ্রুপ B"],
    [4, 7, "গ্রুপ B"],
    [5, 6, "গ্রুপ B"],
  ];

  for (let i = 0; i < scheduledPairings.length; i++) {
    const [idxA, idxB, roundName] = scheduledPairings[i];
    await prisma.match.create({
      data: {
        tournamentId: tournament.id,
        matchNo: 6 + i,
        roundNumber: 1,
        roundName,
        teamAId: teamsWithSquad[idxA].team.id,
        teamBId: teamsWithSquad[idxB].team.id,
        status: "SCHEDULED",
        groundName: i % 2 === 0 ? "পিচ ১ (পূর্ব)" : "পিচ ২ (পশ্চিম)",
        scheduledAt: new Date(Date.now() + (i + 1) * 3600 * 1000),
        rulesSnapshotJson: rules,
        scoringMode: "BALL_BY_BALL",
        ogVersion: 1,
      },
    });
  }

  console.log("\n✅ Demo tournament seeded successfully!");
  console.log("------------------------------------------------------------");
  console.log(`Owner Email:         ${owner.email} (OWNER in TournamentStaff)`);
  console.log(`Public Hub:          /t/${tournament.slug}`);
  console.log(`Organizer Dashboard: /organizer/tournaments/${tournament.id}`);
  console.log(`Live Match Center:   /m/${liveMatch.id}`);
  console.log(`Live Scorer PWA:     /scorer/${liveMatch.id}`);
  console.log(`6-Digit Scorer PIN:  ${scorerPinResult.pin}  (valid 72h for Match #5)`);
  console.log(`Adult Passport:      /p/${adultSampleKhelaghorId}`);
  console.log(`Minor Passport (404):/p/${minorSampleKhelaghorId}`);
  console.log("------------------------------------------------------------\n");
}

main()
  .catch((e) => {
    console.error("❌ Demo seed failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
