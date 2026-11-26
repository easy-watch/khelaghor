import { describe, it, expect } from "vitest";
import { bn } from "@/lib/i18n/bn";

describe("Step 0: bn.ts Clean Sweep & Glossary Consistency", () => {
  it("includes common privacy and terms definitions", () => {
    expect(bn.common.privacy).toBe("গোপনীয়তা");
    expect(bn.common.terms).toBe("শর্তাবলী");
  });

  it("removes redundant English parentheticals from bn.ts", () => {
    // Tournament
    expect(bn.tournament.formatGroupKnockoutDesc).toContain("এনআরআর");
    expect(bn.tournament.formatGroupKnockoutDesc).not.toContain("(NRR)");
    expect(bn.tournament.lastManStandsLabel).toBe("লাস্ট ম্যান স্ট্যান্ডস");
    expect(bn.tournament.lastManStandsLabel).not.toContain("(Last Man Stands)");

    // Rounds
    expect(bn.rounds.byeBadge).toBe("বাই");
    expect(bn.rounds.byeBadge).not.toContain("(Bye)");
    expect(bn.rounds.luckyLoserBadge).toBe("লাকি লুজার");
    expect(bn.rounds.luckyLoserBadge).not.toContain("(Lucky Loser)");

    // Fixtures
    expect(bn.fixtures.modeRegOrder).toBe("আগে এলে আগে খেলা");
    expect(bn.fixtures.modeLottery).toBe("ডিজিটাল লটারি");
    expect(bn.fixtures.modeManual).toBe("ম্যানুয়াল ম্যাচ");
    expect(bn.fixtures.byeTitle).toBe("বাই নির্বাচন");
    expect(bn.fixtures.luckyLoserTitle).toBe("লাকি লুজার নির্বাচন");
    expect(bn.fixtures.pairTeamA).toBe("১ম দল");
    expect(bn.fixtures.pairTeamB).toBe("২য় দল");
    expect(bn.fixtures.targetSizeTitle).toBe("লক্ষ্য দল সংখ্যা");
    expect(bn.fixtures.drawSeedLabel).toBe("ড্র সিড");
    expect(bn.fixtures.rerollSeedBtn).toBe("নতুন সিড");

    // Squad
    expect(bn.squad.isCaptain).toBe("অধিনায়ক");
    expect(bn.squad.isMinor).toBe("অনূর্ধ্ব-১৮");
    expect(bn.squad.playerLookupFailed).toContain("খেলাঘর আইডি");

    // Teams
    expect(bn.teams.bulkAddTitle).toBe("একসাথে অনেক দল যোগ করুন");
    expect(bn.teams.tabPending).toBe("অপেক্ষমাণ তালিকা");

    // Scorer
    expect(bn.scorer.runsRanLabel).toBe("ব্যাটাররা দৌড়ে নিয়েছেন");
    expect(bn.scorer.crossedOnWicketLabel).toBe("আউট হওয়ার আগে ব্যাটাররা প্রান্ত বদল করেছেন");
    expect(bn.scorer.nextBatterOptionalLabel).toBe("পরবর্তী ব্যাটার");
    expect(bn.scorer.bowlerModalTitle).toBe("নতুন বোলার নির্বাচন");
    expect(bn.scorer.retiredModalTitle).toBe("ব্যাটার রিটায়ার্ড");
    expect(bn.scorer.batterInModalTitle).toBe("নতুন ব্যাটার নির্বাচন");
    expect(bn.scorer.extrasModalTitle).toBe("অতিরিক্ত রান");
    expect(bn.scorer.wideModalTitle).toBe("ওয়াইড বল");
    expect(bn.scorer.noBallModalTitle).toBe("নো-বল");
    expect(bn.scorer.extraTypeToggleBye).toBe("বাই");
    expect(bn.scorer.extraTypeToggleLegBye).toBe("লেগ-বাই");

    // Scorer PIN
    expect(bn.scorerPin.loginTitle).toBe("ফিল্ড স্কোরার প্রবেশ");

    // Photo Upload & Passport
    expect(bn.photoUpload.selectPhotoBtn).toBe("ছবি নির্বাচন করুন");
    expect(bn.photoUpload.zoomIn).toBe("জুম বাড়ান");
    expect(bn.photoUpload.zoomOut).toBe("জুম কমান");
    expect(bn.playerCard.downloadCardBtn).toBe("প্লেয়ার কার্ড ডাউনলোড");
    expect(bn.playerPassport.claimJoinCodeLabel).toBe("দলের জয়েন কোড *");
  });

  it("simplifies dual-action slash labels to single clean actions", () => {
    expect(bn.publicHub.copyLinkWhatsApp).toBe("শেয়ার করুন");
    expect(bn.founder.eventShareTapped).toBe("শেয়ার");
  });

  it("provides complete landing namespace for the streamlined tournament-first home page", () => {
    expect(bn.landing).toBeDefined();
    expect("heroTitle" in bn.landing).toBe(false);
    expect("heroSubtitle" in bn.landing).toBe(false);
    expect(bn.landing.ctaStartTournament).toBe("টুর্নামেন্ট শুরু করুন");
    expect(bn.landing.loginLink).toBe("লগইন");
    expect(bn.tournamentsDirectory.sectionTitle).toBe("চলমান টুর্নামেন্টসমূহ");
    expect(bn.tournamentsDirectory.viewAllLink).toBe("সব টুর্নামেন্ট দেখুন");
    expect(bn.tournamentsDirectory.navLink).toBe("টুর্নামেন্টসমূহ");
    expect(bn.tournament.createTournament).toBe("নতুন টুর্নামেন্ট");
    expect(bn.landing.features.scoringTitle).toBe("লাইভ স্কোরিং");
    expect(bn.landing.features.lotteryTitle).toBe("ডিজিটাল লটারি ও ফিক্সচার");
    expect(bn.landing.features.cardsTitle).toBe("শেয়ারযোগ্য ম্যাচ কার্ড");
    expect(bn.landing.aboutTitle).toBe("About Khelaghor");
    expect(bn.landing.aboutDescription).toContain("Google Sign-In is used solely");
  });
});
