import { PrismaClient } from "@prisma/client";
import { generateKhelaghorId } from "../src/lib/security/khelaghor-id";
import { hashPhoneHmac } from "../src/lib/security/phone-hmac";
import { TournamentRulesSchema } from "../src/lib/cricket/rules-schema";

const prisma = new PrismaClient();

const TOURNAMENT_SLUG = "bijoy-dibosh-night-cup-2026";
const SEED_PHONE_SECRET =
  process.env.PHONE_HMAC_SECRET ||
  "59e94d704ba247b0464ac5f8ecc9c35035cc38432b55ca9b1c4ae1c9adf9ca18";

const BANGLA_TEAMS = [
  { name: "মিরপুর টাইটান্স", shortName: "MRT", color: "#16a34a", captain: "তানভীর আহমেদ", phone: "01711000001" },
  { name: "ধানমন্ডি ডায়নামাইটস", shortName: "DMD", color: "#0284c7", captain: "সাকিব হাসান", phone: "01711000002" },
  { name: "গুলশান গ্ল্যাডিয়েটর্স", shortName: "GLG", color: "#9333ea", captain: "রাকিবুল ইসলাম", phone: "01711000003" },
  { name: "উত্তরা ওয়ারিয়র্স", shortName: "UTW", color: "#ea580c", captain: "মেহেদী হাসান", phone: "01711000004" },
  { name: "মতিঝিল রাইডার্স", shortName: "MJR", color: "#dc2626", captain: "মাহমুদুল হক", phone: "01711000005" },
  { name: "মোহাম্মদপুর ফাইটার্স", shortName: "MPF", color: "#0d9488", captain: "আরিফুর রহমান", phone: "01711000006" },
  { name: "বাড্ডা ব্লাস্টার্স", shortName: "BDB", color: "#4f46e5", captain: "তৌহিদ হৃদয়", phone: "01711000007" },
  { name: "বনশ্রী কিংস", shortName: "BNK", color: "#ca8a04", captain: "এনামুল হক", phone: "01711000008" },
  { name: "লালবাগ লায়ন্স", shortName: "LBL", color: "#b91c1c", captain: "ইমরান নাজির", phone: "01711000009" },
  { name: "ওয়ারী উইজার্ডস", shortName: "WRW", color: "#059669", captain: "কামরুল ইসলাম", phone: "01711000010" },
  { name: "খিলগাঁও কিংস", shortName: "KGK", color: "#7c3aed", captain: "জাকারিয়া মাসুদ", phone: "01711000011" },
  { name: "যাত্রাবাড়ী জাগুয়ার্স", shortName: "JBJ", color: "#c026d3", captain: "শফিউল আলম", phone: "01711000012" },
  { name: "মহাখালী মেটিওরস", shortName: "MKM", color: "#2563eb", captain: "আসিফ ইকবাল", phone: "01711000013" },
  { name: "তেজগাঁও থান্ডার্স", shortName: "TGT", color: "#0891b2", captain: "শাহাদাত হোসেন", phone: "01711000014" },
  { name: "পল্টন পাইওনিয়ার্স", shortName: "PTP", color: "#65a30d", captain: "সাইফুল ইসলাম", phone: "01711000015" },
  { name: "রামপুরা রয়্যালস", shortName: "RPR", color: "#d97706", captain: "নাজমুল হোসেন", phone: "01711000016" },
  { name: "বাসাবো বুলস", shortName: "BSB", color: "#e11d48", captain: "রেজওয়ান কবীর", phone: "01711000017" },
  { name: "মালিবাগ মার্ভেলস", shortName: "MBM", color: "#475569", captain: "ফয়সাল আহমেদ", phone: "01711000018" },
  { name: "কমলাপুর ক্রুসেডার্স", shortName: "KPC", color: "#15803d", captain: "তারেক মাহমুদ", phone: "01711000019" },
  { name: "ফার্মগেট ফ্যালকনস", shortName: "FGF", color: "#0369a1", captain: "হাবিবুর রহমান", phone: "01711000020" },
  { name: "কাফরুল নাইটস", shortName: "KFN", color: "#6d28d9", captain: "রুবেল হোসেন", phone: "01711000021" },
  { name: "শ্যামলী স্ট্রাইকার্স", shortName: "SMS", color: "#c2410c", captain: "সোহাগ গাজী", phone: "01711000022" },
  { name: "চকবাজার চ্যালেঞ্জার্স", shortName: "CBC", color: "#be123c", captain: "আল-আমিন", phone: "01711000023" },
  { name: "কেরানীগঞ্জ কিংস", shortName: "KGC", color: "#047857", captain: "মোসাদ্দেক হোসেন", phone: "01711000024" },
];

const SAMPLE_PLAYER_NAMES_TEAM_A = [
  "তানভীর আহমেদ",
  "রাকিব হাসান",
  "তাসকিন আহমেদ",
  "সৌম্য সরকার",
  "আফিফ হোসেন",
  "নুরুল হাসান",
  "মেহেদী মিরাজ",
  "মোস্তাফিজুর রহমান",
  "শরিফুল ইসলাম",
];

const SAMPLE_PLAYER_NAMES_TEAM_B = [
  "সাকিব হাসান",
  "লিটন দাস",
  "নাজমুল শান্ত",
  "তাওহীদ হৃদয়",
  "মাহমুদুল্লাহ রিয়াদ",
  "জাকের আলী",
  "রিশাদ হোসেন",
  "তানজিম সাকিব",
  "হাসান মাহমুদ",
];

async function main() {
  console.log("🌱 Starting Khelaghor 24-Team Pure Knockout Bangla Seed...");

  // 1. Clean previous seed data for idempotent runs
  const existingTournament = await prisma.tournament.findUnique({
    where: { slug: TOURNAMENT_SLUG },
    include: {
      matches: {
        include: {
          innings: { include: { events: true } },
          lineups: true,
          playerStats: true,
        },
      },
      teams: {
        include: {
          squad: true,
          lineups: true,
        },
      },
      staff: true,
    },
  });

  if (existingTournament) {
    console.log("🧹 Cleaning up existing tournament data for slug:", TOURNAMENT_SLUG);
    const tournamentId = existingTournament.id;

    // Remove events, player stats, lineups, innings, matches
    await prisma.matchEvent.deleteMany({
      where: { innings: { match: { tournamentId } } },
    });
    await prisma.playerMatchStats.deleteMany({
      where: { match: { tournamentId } },
    });
    await prisma.matchLineup.deleteMany({
      where: { match: { tournamentId } },
    });
    await prisma.inningsSummary.deleteMany({
      where: { match: { tournamentId } },
    });
    await prisma.match.deleteMany({
      where: { tournamentId },
    });
    await prisma.squadMember.deleteMany({
      where: { tournamentId },
    });
    await prisma.tournamentTeam.deleteMany({
      where: { tournamentId },
    });
    await prisma.tournamentStaff.deleteMany({
      where: { tournamentId },
    });
    await prisma.tournament.delete({
      where: { id: tournamentId },
    });
  }

  // 2. Create Organizer User
  const organizer = await prisma.user.upsert({
    where: { email: "organizer@khelaghor.test" },
    update: {
      name: "আরিফুল ইসলাম",
      phoneHmac: hashPhoneHmac("01711000000", SEED_PHONE_SECRET),
    },
    create: {
      email: "organizer@khelaghor.test",
      name: "আরিফুল ইসলাম",
      googleId: "seed-google-organizer-01",
      phoneHmac: hashPhoneHmac("01711000000", SEED_PHONE_SECRET),
    },
  });

  console.log(`👤 Organizer initialized: ${organizer.name} (${organizer.id})`);

  // 3. Create Tournament with validated 9-player / 8-over rules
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
      slug: TOURNAMENT_SLUG,
      name: "বিজয় দিবস নাইট শর্ট-পিচ নকআউট টুর্নামেন্ট ২০২৬",
      venue: "মিরপুর ইনডোর সংলগ্ন মাঠ, ঢাকা",
      district: "ঢাকা",
      upazila: "মিরপুর",
      startDate: new Date("2026-12-16T18:00:00+06:00"),
      pitchType: "SHORT_PITCH",
      format: "KNOCKOUT",
      status: "ONGOING",
      publicRegistrationOpen: false,
      rulesSchemaVersion: 1,
      rulesJson: rules,
      ogVersion: 1,
      organizerId: organizer.id,
      staff: {
        create: {
          userId: organizer.id,
          label: "প্রধান আয়োজক ও সমন্বয়ক",
          role: "OWNER",
          isActive: true,
        },
      },
    },
  });

  console.log(`🏆 Tournament created: ${tournament.name} [slug: ${tournament.slug}]`);

  // 4. Create 24 Knockout Teams
  const createdTeams = [];
  for (let i = 0; i < BANGLA_TEAMS.length; i++) {
    const t = BANGLA_TEAMS[i];
    const team = await prisma.tournamentTeam.create({
      data: {
        tournamentId: tournament.id,
        name: t.name,
        shortName: t.shortName,
        themeColor: t.color,
        joinCode: `${t.shortName.toLowerCase()}-xi-${(i + 101).toString(36)}`,
        registrationOrder: i + 1,
        approvalStatus: "APPROVED",
        captainName: t.captain,
        captainPhoneHmac: hashPhoneHmac(t.phone, SEED_PHONE_SECRET),
        registrationOpen: false,
        squadLocked: i < 2, // Teams in completed/live match are locked
      },
    });
    createdTeams.push(team);
  }

  console.log(`🏏 24 Teams registered with registrationOrder 1–24`);

  // 5. Create 9 Players for Team 1 and 9 Players for Team 2 with typable Khelaghor IDs
  const team1 = createdTeams[0];
  const team2 = createdTeams[1];

  const team1Squad = [];
  for (let i = 0; i < SAMPLE_PLAYER_NAMES_TEAM_A.length; i++) {
    const playerName = SAMPLE_PLAYER_NAMES_TEAM_A[i];
    const player = await prisma.player.create({
      data: {
        name: playerName,
        khelaghorId: `TEMP-${Date.now()}-${i}`, // Will update with seqNo check-char
        district: "ঢাকা",
        upazila: "মিরপুর",
        playingRole: i === 0 ? "ALL_ROUNDER" : i < 5 ? "BATTER" : "BOWLER",
        isMinor: false,
        isPublic: true,
      },
    });

    const khelaghorId = generateKhelaghorId(player.seqNo);
    const updatedPlayer = await prisma.player.update({
      where: { id: player.id },
      data: { khelaghorId },
    });

    const squadMember = await prisma.squadMember.create({
      data: {
        tournamentId: tournament.id,
        teamId: team1.id,
        playerId: updatedPlayer.id,
        jerseyNo: i + 1,
        isCaptain: i === 0,
        joinedVia: "ORGANIZER",
        isApproved: true,
      },
    });
    team1Squad.push({ player: updatedPlayer, squadMember });
  }

  const team2Squad = [];
  for (let i = 0; i < SAMPLE_PLAYER_NAMES_TEAM_B.length; i++) {
    const playerName = SAMPLE_PLAYER_NAMES_TEAM_B[i];
    const player = await prisma.player.create({
      data: {
        name: playerName,
        khelaghorId: `TEMP-${Date.now()}-${i + 100}`,
        district: "ঢাকা",
        upazila: "ধানমন্ডি",
        playingRole: i === 0 ? "ALL_ROUNDER" : i < 5 ? "BATTER" : "BOWLER",
        isMinor: false,
        isPublic: true,
      },
    });

    const khelaghorId = generateKhelaghorId(player.seqNo);
    const updatedPlayer = await prisma.player.update({
      where: { id: player.id },
      data: { khelaghorId },
    });

    const squadMember = await prisma.squadMember.create({
      data: {
        tournamentId: tournament.id,
        teamId: team2.id,
        playerId: updatedPlayer.id,
        jerseyNo: i + 1,
        isCaptain: i === 0,
        joinedVia: "ORGANIZER",
        isApproved: true,
      },
    });
    team2Squad.push({ player: updatedPlayer, squadMember });
  }

  console.log(`👥 Created 18 players with valid Khelaghor IDs (e.g. ${team1Squad[0].player.khelaghorId})`);

  // 6. Generate Round 1 Fixtures (12 Matches for 24 teams)
  // Match 1: COMPLETED (Team 1 vs Team 2)
  const momPlayer = team1Squad[0].player; // Team 1 Captain

  const match1 = await prisma.match.create({
    data: {
      tournamentId: tournament.id,
      matchNo: 1,
      roundNumber: 1,
      roundName: "১ম রাউন্ড",
      teamAId: team1.id,
      teamBId: team2.id,
      status: "COMPLETED",
      groundName: "মিরপুর ইনডোর ১ নম্বর পিচ",
      scheduledAt: new Date("2026-12-16T18:30:00+06:00"),
      completedAt: new Date("2026-12-16T19:45:00+06:00"),
      tossJson: { wonByTeamId: team1.id, decision: "BAT" },
      rulesSnapshotJson: rules,
      winnerTeamId: team1.id,
      resultType: "BY_RUNS",
      marginRuns: 16,
      momPlayerId: momPlayer.id,
      scoringMode: "QUICK_RESULT",
      ogVersion: 1,
    },
  });

  // Mark loser as eliminated
  await prisma.tournamentTeam.update({
    where: { id: team2.id },
    data: { isEliminated: true },
  });

  // Create Lineups for Match 1
  for (let i = 0; i < team1Squad.length; i++) {
    await prisma.matchLineup.create({
      data: {
        matchId: match1.id,
        teamId: team1.id,
        playerId: team1Squad[i].player.id,
        battingOrder: i + 1,
        isPlayingXI: true,
      },
    });
  }
  for (let i = 0; i < team2Squad.length; i++) {
    await prisma.matchLineup.create({
      data: {
        matchId: match1.id,
        teamId: team2.id,
        playerId: team2Squad[i].player.id,
        battingOrder: i + 1,
        isPlayingXI: true,
      },
    });
  }

  // Match 1 Innings 1 (Team 1 batting: 78/4 in 8 overs)
  await prisma.inningsSummary.create({
    data: {
      matchId: match1.id,
      inningsNo: 1,
      battingTeamId: team1.id,
      bowlingTeamId: team2.id,
      runs: 78,
      wickets: 4,
      legalBalls: 48,
      allottedBalls: 48,
      isCompleted: true,
      extrasJson: { wide: 3, noBall: 1, bye: 0, legBye: 0, penalty: 0 },
    },
  });

  // Match 1 Innings 2 (Team 2 batting: 62/7 in 8 overs)
  await prisma.inningsSummary.create({
    data: {
      matchId: match1.id,
      inningsNo: 2,
      battingTeamId: team2.id,
      bowlingTeamId: team1.id,
      runs: 62,
      wickets: 7,
      legalBalls: 48,
      allottedBalls: 48,
      isCompleted: true,
      extrasJson: { wide: 2, noBall: 0, bye: 1, legBye: 0, penalty: 0 },
    },
  });

  // Player Match Stats for Match 1
  // Top Batter & Bowler (MoM)
  await prisma.playerMatchStats.create({
    data: {
      matchId: match1.id,
      teamId: team1.id,
      playerId: momPlayer.id,
      runs: 38,
      ballsFaced: 16,
      fours: 3,
      sixes: 3,
      isOut: false,
      ballsBowled: 12,
      runsConceded: 11,
      wickets: 2,
      isPartial: false,
      impactPoints: 72.5,
    },
  });

  // Second top performer for Team 1
  await prisma.playerMatchStats.create({
    data: {
      matchId: match1.id,
      teamId: team1.id,
      playerId: team1Squad[1].player.id,
      runs: 22,
      ballsFaced: 14,
      fours: 2,
      sixes: 1,
      isOut: true,
      dismissalText: "b সাকিব",
      isPartial: false,
    },
  });

  // Team 2 top performer
  await prisma.playerMatchStats.create({
    data: {
      matchId: match1.id,
      teamId: team2.id,
      playerId: team2Squad[0].player.id,
      runs: 28,
      ballsFaced: 18,
      fours: 4,
      sixes: 0,
      isOut: true,
      ballsBowled: 12,
      runsConceded: 15,
      wickets: 2,
      isPartial: false,
    },
  });

  // Match 2: LIVE (Team 3 vs Team 4)
  const team3 = createdTeams[2];
  const team4 = createdTeams[3];
  const match2 = await prisma.match.create({
    data: {
      tournamentId: tournament.id,
      matchNo: 2,
      roundNumber: 1,
      roundName: "১ম রাউন্ড",
      teamAId: team3.id,
      teamBId: team4.id,
      status: "LIVE",
      groundName: "মিরপুর ইনডোর ১ নম্বর পিচ",
      scheduledAt: new Date("2026-12-16T20:00:00+06:00"),
      tossJson: { wonByTeamId: team3.id, decision: "BAT" },
      rulesSnapshotJson: rules,
      scoringMode: "QUICK_RESULT",
      ogVersion: 1,
    },
  });

  // Innings 1 in progress (45/2 in 4.2 overs)
  await prisma.inningsSummary.create({
    data: {
      matchId: match2.id,
      inningsNo: 1,
      battingTeamId: team3.id,
      bowlingTeamId: team4.id,
      runs: 45,
      wickets: 2,
      legalBalls: 26,
      allottedBalls: 48,
      isCompleted: false,
      extrasJson: { wide: 2, noBall: 1, bye: 0, legBye: 0, penalty: 0 },
    },
  });

  // Matches 3 to 12: SCHEDULED
  for (let m = 3; m <= 12; m++) {
    const idxA = (m - 1) * 2;
    const idxB = idxA + 1;
    const scheduledHour = 20 + Math.floor(m / 3);
    const scheduledMin = ((m % 3) * 25) % 60;

    await prisma.match.create({
      data: {
        tournamentId: tournament.id,
        matchNo: m,
        roundNumber: 1,
        roundName: "১ম রাউন্ড",
        teamAId: createdTeams[idxA].id,
        teamBId: createdTeams[idxB].id,
        status: "SCHEDULED",
        groundName: m % 2 === 1 ? "মিরপুর ইনডোর ১ নম্বর পিচ" : "মিরপুর ইনডোর ২ নম্বর পিচ",
        scheduledAt: new Date(`2026-12-16T${scheduledHour.toString().padStart(2, "0")}:${scheduledMin.toString().padStart(2, "0")}:00+06:00`),
        rulesSnapshotJson: rules,
        scoringMode: "QUICK_RESULT",
        ogVersion: 1,
      },
    });
  }

  console.log(`⚡ 12 Round 1 Fixtures created (1 COMPLETED, 1 LIVE, 10 SCHEDULED)`);
  console.log("✅ Seed completed successfully!");
}

main()
  .catch((e) => {
    console.error("❌ Seed failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
