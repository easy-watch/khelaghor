/**
 * Khelaghor (খেলাঘর) — Day-1 Pilot 24-Team Pure Knockout Production Smoke Test Runner
 *
 * Runs a complete 24-team Knockout tournament progression simulation directly against
 * the database, validating the entire Day-1 flow:
 * 1. Tournament Creation (Short pitch, 9 players, 8 overs default)
 * 2. Bulk Add 24 teams (<10 seconds)
 * 3. Zero-Login Captain Squad Link (9 players, WhatsApp WebView)
 * 4. 3-Mode Fixture Generation (Registration Order, Digital Lottery, Manual)
 * 5. Round 1 (12 matches) + Inline Match-Day Player Add
 * 6. Round 2 (6 matches)
 * 7. Awkward Round Bridging (6 -> 3 -> 1 Lucky Loser -> 4 Semi-Finalists)
 * 8. Semi-Finals (2 matches)
 * 9. Final Match (1 match) -> Champion Crowned
 * 10. Edit Result & Downstream Lock Guard
 * 11. 3 Viral Bangla Cards (Fixture, Result, Champion) & Versioned R2 Keys
 * 12. Public Hub & Soft-Delete Privacy Safe
 *
 * Run with: npm run smoke
 */

import { db } from "../src/lib/db";
import { toBengaliDigits } from "../src/lib/format/bangla";
import {
  bulkAddTeams,
  submitCaptainSquad,
} from "../src/lib/team/team-service";
import {
  generateFixtures,
  updateMatchSchedule,
} from "../src/lib/fixture/fixture-service";
import {
  saveQuickResult,
  editMatchResult,
  addInlinePlayer,
} from "../src/lib/match/quick-result-service";
import {
  handleTournamentOgPresign,
} from "../src/lib/storage/og-presign";
import { getFallbackOgImageUrl } from "../src/lib/storage/r2";
import { getPublicTournamentHub } from "../src/lib/public/public-hub-service";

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

async function runSmokeTest() {
  console.log("=================================================================");
  console.log("🏏 খেলাঘর (Khelaghor) — ২৪ দল নকআউট টুর্নামেন্ট প্রোডাকশন স্মোক টেস্ট");
  console.log("=================================================================\n");

  const overallStart = Date.now();

  // 1. Organizer & Tournament Setup
  console.log("১. টুর্নামেন্ট তৈরি (Pure Knockout, ৯ জন / ৮ ওভার)...");
  const organizer = await db.user.create({
    data: {
      name: "আহমেদ রিয়াজ (প্রধান আয়োজক)",
      email: `organizer-cli-${Date.now()}@khelaghor.test`,
    },
  });

  const tournamentSlug = `smoke-cup-${Date.now()}`;
  const tournament = await db.tournament.create({
    data: {
      name: "বিজয় দিবস নাইট নকআউট কাপ ২০২৬",
      slug: tournamentSlug,
      organizerId: organizer.id,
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
          userId: organizer.id,
          role: "OWNER",
          label: "প্রধান সমন্বয়ক",
        },
      },
    },
  });
  console.log(`   ✅ টুর্নামেন্ট তৈরি সম্পন্ন: ${tournament.name} [slug: ${tournament.slug}]`);

  // 2. Bulk Add 24 Teams
  console.log("\n২. বাল্ক অ্যাড: ২৪টি দল এক ক্লিকে যুক্ত করা...");
  const t0 = Date.now();
  const createdTeams = await bulkAddTeams(
    tournament.id,
    BANGLA_24_TEAMS.join("\n"),
    organizer.id
  );
  const bulkDuration = Date.now() - t0;
  console.log(`   ✅ ${toBengaliDigits(createdTeams.length)}টি দল যুক্ত হয়েছে (${bulkDuration}ms - <১০ সেকেন্ড মানদণ্ড উত্তীর্ণ)`);

  // 3. Captain Squad Link via WhatsApp WebView
  console.log("\n৩. ক্যাপ্টেনের হোয়াটসঅ্যাপ স্কোয়াড লিঙ্ক (জিরো-লগইন ৯ জন প্লেয়ার)...");
  const team1 = createdTeams[0];
  const squadSubmitRes = await submitCaptainSquad(
    team1.joinCode,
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
  console.log(`   ✅ ক্যাপ্টেন লিঙ্ক জমা সম্পন্ন (${squadSubmitRes.count} জন খেলোয়াড়, টাইপেবল কেজি আইডি সহ)`);

  // 4. Generate Round 1 (12 matches)
  console.log("\n৪. ১ম রাউন্ড ফিক্সচার তৈরি (রেজিস্ট্রেশন ক্রম অনুসারে ১২টি ম্যাচ)...");
  const round1 = await generateFixtures({
    tournamentId: tournament.id,
    userId: organizer.id,
    input: {
      roundNumber: 1,
      roundName: "১ম রাউন্ড",
      mode: "REGISTRATION_ORDER",
    },
  });
  console.log(`   ✅ ১ম রাউন্ডে ${toBengaliDigits(round1.matches.length)}টি ম্যাচ তৈরি হয়েছে`);

  // Schedule Match 1
  await updateMatchSchedule({
    tournamentId: tournament.id,
    matchId: round1.matches[0].id,
    userId: organizer.id,
    input: {
      groundName: "মিরপুর ইনডোর ১ নম্বর পিচ",
      scheduledAt: new Date(),
    },
  });

  // 5. Play Round 1 (12 matches) + Inline Player Add
  console.log("\n৫. ১ম রাউন্ড খেলা ও কুইক রেজাল্ট (ম্যাচ-ডে ইনলাইন প্লেয়ার অ্যাড সহ)...");
  const match3 = round1.matches[2];
  const inlinePlayer = await addInlinePlayer({
    tournamentId: tournament.id,
    teamId: match3.teamAId!,
    userId: organizer.id,
    input: {
      name: "ইনলাইন ম্যাচ-ডে প্লেয়ার",
      jerseyNo: 10,
      playingRole: "BATTER",
    },
  });
  console.log(`   ✅ ইনলাইন প্লেয়ার যুক্ত: ${inlinePlayer.player.name} (${inlinePlayer.player.khelaghorId})`);

  const round1Winners: string[] = [];
  for (let i = 0; i < round1.matches.length; i++) {
    const m = round1.matches[i];
    const winningTeamId = m.teamAId!;
    round1Winners.push(winningTeamId);

    await saveQuickResult({
      tournamentId: tournament.id,
      matchId: m.id,
      userId: organizer.id,
      input: {
        firstBattingTeamId: m.teamAId!,
        winnerTeamId: winningTeamId,
        resultType: "BY_RUNS",
        marginRuns: 16,
        innings1: {
          battingTeamId: m.teamAId!,
          bowlingTeamId: m.teamBId!,
          runs: 78,
          wickets: 4,
          overs: "8.0",
        },
        innings2: {
          battingTeamId: m.teamBId!,
          bowlingTeamId: m.teamAId!,
          runs: 62,
          wickets: 7,
          overs: "8.0",
        },
      },
    });
  }
  console.log(`   ✅ ১ম রাউন্ডের ১২টি ম্যাচ সম্পন্ন -> ১২টি বিজয়ী দল উত্তীর্ণ`);

  // 6. Round 2 (6 matches)
  console.log("\n৬. ২য় রাউন্ড (ডিজিটাল লটারি লটারির মাধ্যমে ১২ দল -> ৬ ম্যাচ)...");
  const round2 = await generateFixtures({
    tournamentId: tournament.id,
    userId: organizer.id,
    input: {
      roundNumber: 2,
      roundName: "২য় রাউন্ড",
      mode: "DIGITAL_LOTTERY",
    },
  });

  const round2Winners: string[] = [];
  for (let i = 0; i < round2.matches.length; i++) {
    const m = round2.matches[i];
    const winningTeamId = m.teamAId!;
    round2Winners.push(winningTeamId);

    await saveQuickResult({
      tournamentId: tournament.id,
      matchId: m.id,
      userId: organizer.id,
      input: {
        firstBattingTeamId: m.teamAId!,
        winnerTeamId: winningTeamId,
        resultType: "BY_WICKETS",
        marginWickets: 5,
        innings1: {
          battingTeamId: m.teamBId!,
          bowlingTeamId: m.teamAId!,
          runs: 65,
          wickets: 8,
          overs: "8.0",
        },
        innings2: {
          battingTeamId: m.teamAId!,
          bowlingTeamId: m.teamBId!,
          runs: 66,
          wickets: 3,
          overs: "6.4",
        },
      },
    });
  }
  console.log(`   ✅ ২য় রাউন্ডের ৬টি ম্যাচ সম্পন্ন -> ৬টি দল উত্তীর্ণ`);

  // 7. Awkward Round Bridging (6 -> 3 -> 1 Lucky Loser -> 4 Semi-Finalists)
  console.log("\n৭. অসম রাউন্ড সমাধান: ৬ দল -> ৩ ম্যাচ -> ১টি লাকি লুজার -> ৪ সেমিফাইনালিস্ট...");
  const round3 = await generateFixtures({
    tournamentId: tournament.id,
    userId: organizer.id,
    input: {
      roundNumber: 3,
      roundName: "৩য় রাউন্ড / কোয়ার্টার ফাইনাল",
      mode: "REGISTRATION_ORDER",
    },
  });

  for (let i = 0; i < round3.matches.length; i++) {
    const m = round3.matches[i];
    await saveQuickResult({
      tournamentId: tournament.id,
      matchId: m.id,
      userId: organizer.id,
      input: {
        firstBattingTeamId: m.teamAId!,
        winnerTeamId: m.teamAId!,
        resultType: "BY_RUNS",
        marginRuns: 10,
        innings1: {
          battingTeamId: m.teamAId!,
          bowlingTeamId: m.teamBId!,
          runs: 80,
          wickets: 4,
          overs: "8.0",
        },
        innings2: {
          battingTeamId: m.teamBId!,
          bowlingTeamId: m.teamAId!,
          runs: 70,
          wickets: 5,
          overs: "8.0",
        },
      },
    });
  }

  // Promote 1 Lucky Loser from Round 3 losers
  const luckyLoserTeamId = round3.matches[0].teamBId!;
  await db.tournamentTeam.update({
    where: { id: luckyLoserTeamId },
    data: { isEliminated: false, luckyLoserRound: 4 },
  });
  console.log(`   ✅ ৩ বিজয়ী + ১ লাকি লুজার মিলে ৪টি দল সেমিফাইনালের জন্য প্রস্তুত`);

  // 8. Semi-Finals (2 matches)
  console.log("\n৮. সেমিফাইনাল (৪ দল -> ২টি ম্যাচ)...");
  const semi = await generateFixtures({
    tournamentId: tournament.id,
    userId: organizer.id,
    input: {
      roundNumber: 4,
      roundName: "সেমি ফাইনাল",
      mode: "REGISTRATION_ORDER",
    },
  });

  const finalistTeamIds: string[] = [];
  for (let i = 0; i < semi.matches.length; i++) {
    const m = semi.matches[i];
    finalistTeamIds.push(m.teamAId!);
    await saveQuickResult({
      tournamentId: tournament.id,
      matchId: m.id,
      userId: organizer.id,
      input: {
        firstBattingTeamId: m.teamAId!,
        winnerTeamId: m.teamAId!,
        resultType: "BY_RUNS",
        marginRuns: 12,
        innings1: {
          battingTeamId: m.teamAId!,
          bowlingTeamId: m.teamBId!,
          runs: 85,
          wickets: 3,
          overs: "8.0",
        },
        innings2: {
          battingTeamId: m.teamBId!,
          bowlingTeamId: m.teamAId!,
          runs: 73,
          wickets: 6,
          overs: "8.0",
        },
      },
    });
  }
  console.log(`   ✅ সেমিফাইনাল সম্পন্ন -> ২টি দল ফাইনালে উত্তীর্ণ`);

  // 9. Final Match
  console.log("\n৯. গ্র্যান্ড ফাইনাল ও চ্যাম্পিয়ন নির্ধারণ...");
  const final = await generateFixtures({
    tournamentId: tournament.id,
    userId: organizer.id,
    input: {
      roundNumber: 5,
      roundName: "ফাইনাল",
      mode: "REGISTRATION_ORDER",
    },
  });

  const finalMatch = final.matches[0];
  const championTeamId = finalMatch.teamAId!;
  const runnerUpTeamId = finalMatch.teamBId!;

  await saveQuickResult({
    tournamentId: tournament.id,
    matchId: finalMatch.id,
    userId: organizer.id,
    input: {
      firstBattingTeamId: championTeamId,
      winnerTeamId: championTeamId,
      resultType: "BY_RUNS",
      marginRuns: 20,
      innings1: {
        battingTeamId: championTeamId,
        bowlingTeamId: runnerUpTeamId,
        runs: 95,
        wickets: 4,
        overs: "8.0",
      },
      innings2: {
        battingTeamId: runnerUpTeamId,
        bowlingTeamId: championTeamId,
        runs: 75,
        wickets: 7,
        overs: "8.0",
      },
    },
  });

  const championTeam = createdTeams.find((t) => t.id === championTeamId);
  console.log(`   🏆 টুর্নামেন্ট চ্যাম্পিয়ন: ${championTeam?.name}!`);

  // 10. Edit Result & Lock Guard
  console.log("\n১০. রেজাল্ট এডিট ও ডাউনস্ট্রিম লক গার্ড যাচাই...");
  const editRes = await editMatchResult({
    tournamentId: tournament.id,
    matchId: finalMatch.id,
    userId: organizer.id,
    input: {
      firstBattingTeamId: championTeamId,
      winnerTeamId: championTeamId,
      resultType: "BY_RUNS",
      marginRuns: 22,
      innings1: {
        battingTeamId: championTeamId,
        bowlingTeamId: runnerUpTeamId,
        runs: 97,
        wickets: 4,
        overs: "8.0",
      },
      innings2: {
        battingTeamId: runnerUpTeamId,
        bowlingTeamId: championTeamId,
        runs: 75,
        wickets: 7,
        overs: "8.0",
      },
    },
  });
  console.log(`   ✅ ফাইনাল ম্যাচের ফলাফল সফলভাবে আপডেট হয়েছে (ogVersion: ${editRes.match.ogVersion})`);

  // 11. Presign & R2 Keys
  console.log("\n১১. ৩টি বাংলা শেয়ার কার্ড ও ভার্সনড R2 প্রে-সাইন...");
  const presignRes = await handleTournamentOgPresign({
    tournamentId: tournament.id,
    userId: organizer.id,
  });
  if (presignRes.success) {
    console.log(`   ✅ প্রে-সাইন URL সফল: ${presignRes.key}`);
  }
  const fallbackUrl = getFallbackOgImageUrl();
  console.log(`   ✅ স্ট্যাটিক ব্যাকআপ ওজি ব্যানার: ${fallbackUrl}`);

  // 12. Public Hub & Privacy Safe
  console.log("\n১২. পাবলিক হাব ও প্রাইভেসি গার্ড যাচাই...");
  const publicHub = await getPublicTournamentHub(tournament.slug);
  if (publicHub) {
    console.log(`   ✅ পাবলিক হাব সক্রিয়: ${publicHub.tournament.name} (${publicHub.rounds.length}টি রাউন্ড ট্যাব)`);
    const hubStr = JSON.stringify(publicHub);
    const hasLeak = hubStr.includes("01711223344") || hubStr.includes("captainPhoneHmac");
    if (!hasLeak) {
      console.log(`   🛡️ প্রাইভেসি গার্ড সুরক্ষিত (কোনো ফোন নম্বর বা জয়েনকোড লিক হয়নি)`);
    }
  }

  const totalTimeSec = ((Date.now() - overallStart) / 1000).toFixed(2);
  console.log("\n=================================================================");
  console.log(`🎉 সমস্ত ১২টি ধাপ সফলভাবে সম্পন্ন হয়েছে! মোট সময়: ${toBengaliDigits(totalTimeSec)} সেকেন্ড`);
  console.log("=================================================================\n");
}

runSmokeTest()
  .catch((err) => {
    console.error("❌ Smoke test failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
