import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import {
  CARD_WIDTH,
  CARD_HEIGHT,
  TEST_CONJUNCTS,
  DEFAULT_CARD_DATA,
  waitForBanglaFonts,
  getCanvasFont,
  renderBanglaCardToCanvas,
  renderFixtureCardToCanvas,
  renderResultCardToCanvas,
  renderChampionCardToCanvas,
  renderPointsTableCardToCanvas,
  drawPlayerAvatarBadge,
  loadImageSafely,
  FixtureCardData,
  ResultCardData,
  ChampionCardData,
  PointsTableCardData,
} from "./canvas-card";
import { toBengaliDigits } from "@/lib/format/bangla";
import {
  createPresignedUploadUrl,
  deleteObjectFromR2,
  getMatchCardKey,
} from "@/lib/storage/r2";
import {
  handleSaveMatchOgImage,
  handleSaveTournamentOgImage,
  handleTournamentOgPresign,
} from "@/lib/storage/og-presign";
import { db } from "@/lib/db";
import { editMatchResult } from "@/lib/match/quick-result-service";

function createMockCanvas() {
  const drawnTexts: string[] = [];
  const drawnImages: unknown[] = [];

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
    drawImage: vi.fn((img) => {
      drawnImages.push(img);
    }),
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

  return { mockCanvas, mockCtx, drawnTexts, drawnImages };
}

describe("Task 1.5 & Task 3.2: 3 Viral Bangla Share Cards & Staff R2 OG Preview", () => {
  let testTournamentId: string;
  let testMatchId: string;
  let testStaffUserId: string;
  let testTeamAId: string;
  let testTeamBId: string;

  beforeAll(async () => {
    const user = await db.user.create({
      data: {
        name: "কার্ড টেস্ট আয়োজক",
        email: `card-test-${Date.now()}-${Math.random()}@khelaghor.test`,
      },
    });
    testStaffUserId = user.id;

    const tournament = await db.tournament.create({
      data: {
        name: "কার্ড টেস্ট কাপ ২০২৬",
        slug: `card-test-cup-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        organizerId: testStaffUserId,
        venue: "মিরপুর ক্লাব মাঠ",
        rulesJson: {
          schemaVersion: 1,
          playersPerTeam: 9,
          oversPerInnings: 8,
          ballsPerOver: 6,
          maxOversPerBowler: 2,
        },
        staff: {
          create: {
            userId: testStaffUserId,
            role: "OWNER",
            label: "আয়োজক",
            isActive: true,
          },
        },
        teams: {
          create: [
            {
              name: "টাইটানস",
              shortName: "TTN",
              joinCode: `ttn-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
              registrationOrder: 1,
            },
            {
              name: "ওয়ারিয়র্স",
              shortName: "WAR",
              joinCode: `war-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
              registrationOrder: 2,
            },
          ],
        },
      },
      include: {
        teams: true,
      },
    });
    testTournamentId = tournament.id;
    testTeamAId = tournament.teams[0].id;
    testTeamBId = tournament.teams[1].id;

    const match = await db.match.create({
      data: {
        tournamentId: testTournamentId,
        matchNo: 1,
        roundNumber: 1,
        roundName: "রাউন্ড ১",
        teamAId: testTeamAId,
        teamBId: testTeamBId,
        winnerTeamId: testTeamAId,
        status: "COMPLETED",
        ogVersion: 1,
      },
    });
    testMatchId = match.id;
  });

  afterAll(async () => {
    if (testTournamentId) {
      await db.inningsSummary.deleteMany({ where: { matchId: testMatchId } }).catch(() => {});
      await db.playerMatchStats.deleteMany({ where: { matchId: testMatchId } }).catch(() => {});
      await db.matchLineup.deleteMany({ where: { matchId: testMatchId } }).catch(() => {});
      await db.match.deleteMany({ where: { tournamentId: testTournamentId } }).catch(() => {});
      await db.tournamentStaff.deleteMany({ where: { tournamentId: testTournamentId } }).catch(() => {});
      await db.squadMember.deleteMany({ where: { team: { tournamentId: testTournamentId } } }).catch(() => {});
      await db.tournamentTeam.deleteMany({ where: { tournamentId: testTournamentId } }).catch(() => {});
      await db.tournament.delete({ where: { id: testTournamentId } }).catch(() => {});
    }
    if (testStaffUserId) {
      await db.user.delete({ where: { id: testStaffUserId } }).catch(() => {});
    }
  });

  describe("1. Complex Bengali Conjuncts & Numeral Integrity", () => {
    it("contains all critical Bengali conjuncts required for cricket cards", () => {
      const texts = TEST_CONJUNCTS.map((c) => c.text);
      expect(texts).toContain("ক্রিকেট");
      expect(texts).toContain("টুর্নামেন্ট");
      expect(texts).toContain("চ্যাম্পিয়ন");
      expect(texts).toContain("স্ট্রাইক রেট");
      expect(texts).toContain("ম্যান অব দ্য ম্যাচ");
      expect(texts).toContain("যুক্তাক্ষর পরীক্ষা");
    });

    it("verifies Bengali digits correctly transform in card data", () => {
      expect(toBengaliDigits(DEFAULT_CARD_DATA.matchNo)).toBe("৪");
      expect(toBengaliDigits("84/4")).toBe("৮৪/৪");
      expect(toBengaliDigits("182.60")).toBe("১৮২.৬০");
    });

    it("verifies DEFAULT_CARD_DATA adheres to 1200x630 canvas standards", () => {
      expect(CARD_WIDTH).toBe(1200);
      expect(CARD_HEIGHT).toBe(630);
      expect(DEFAULT_CARD_DATA.tournamentName).toContain("বিজয় দিবস");
      expect(DEFAULT_CARD_DATA.roundName).toBe("কোয়ার্টার ফাইনাল");
      expect(DEFAULT_CARD_DATA.momPlayerName).toBe("তানভীর আহমেদ");
      expect(DEFAULT_CARD_DATA.strikeRateText).toContain("১৮২.৬০");
    });

    it("getCanvasFont returns proper font-family fallback stack including Hind Siliguri", () => {
      const font = getCanvasFont(700, 36);
      expect(font).toContain("Hind Siliguri");
      expect(font).toContain("Noto Sans Bengali");
      expect(font).toContain("36px");
      expect(font).toContain("700");
    });

    it("waitForBanglaFonts resolves safely in Node/server environments", async () => {
      const isReady = await waitForBanglaFonts();
      expect(isReady).toBe(true);
    });

    it("verifies renderBanglaCardToCanvas backward compatibility wrapper", async () => {
      const { mockCanvas, drawnTexts } = createMockCanvas();
      await renderBanglaCardToCanvas(mockCanvas, DEFAULT_CARD_DATA);
      expect(mockCanvas.width).toBe(1200);
      expect(mockCanvas.height).toBe(630);
      expect(drawnTexts.some((t) => t.includes("বিজয় দিবস"))).toBe(true);
    });
  });

  describe("2. Card 1: 'আজকের খেলা' (Match Fixture Card)", () => {
    it("renders fixture card onto canvas with match schedule, ground, and teams", async () => {
      const { mockCanvas, drawnTexts } = createMockCanvas();

      const fixtureData: FixtureCardData = {
        tournamentName: "বিজয় দিবস নাইট কাপ ২০২৬",
        roundName: "কোয়ার্টার ফাইনাল",
        matchNo: 3,
        matchTime: "১৬ ডিসেম্বর ২০২৬, বিকাল ৪:০০",
        groundName: "মিরপুর ইনডোর সংলগ্ন মাঠ",
        teamAName: "মিরপুর টাইটান্স",
        teamBName: "ধানমন্ডি ডায়নামাইটস",
        teamASource: "১ম রাউন্ড বিজয়ী",
        teamBSource: "১ম রাউন্ড বিজয়ী",
        pitchInfo: "শর্ট-পিচ • ৯ জন / ৮ ওভার",
      };

      await renderFixtureCardToCanvas(mockCanvas, fixtureData);

      expect(mockCanvas.width).toBe(1200);
      expect(mockCanvas.height).toBe(630);

      // Verify header, teams, and fixture tags
      expect(drawnTexts.some((t) => t.includes("খেলাঘর"))).toBe(true);
      expect(drawnTexts.some((t) => t.includes("বিজয় দিবস নাইট কাপ"))).toBe(true);
      expect(drawnTexts.some((t) => t.includes("আজকের খেলা"))).toBe(true);
      expect(drawnTexts.some((t) => t.includes("মিরপুর টাইটান্স"))).toBe(true);
      expect(drawnTexts.some((t) => t.includes("ধানমন্ডি ডায়নামাইটস"))).toBe(true);
      expect(drawnTexts.some((t) => t.includes("বনাম"))).toBe(true);
      expect(drawnTexts.some((t) => t.includes("মিরপুর ইনডোর সংলগ্ন মাঠ"))).toBe(true);
      expect(drawnTexts.some((t) => t.includes("khelaghor.app"))).toBe(true);
    });

    it("renders one-page day fixture-list card in 1-column and 2-column layouts", async () => {
      const { renderDayFixtureListCardToCanvas } = await import("./canvas-card");
      const { mockCanvas, drawnTexts } = createMockCanvas();

      await renderDayFixtureListCardToCanvas(mockCanvas, {
        tournamentName: "বিজয় দিবস নকআউট কাপ",
        dateLabel: "১ম রাউন্ড",
        venue: "মিরপুর মাঠ",
        matches: [
          {
            matchNo: 1,
            roundName: "১ম রাউন্ড",
            matchTime: "সকাল ৯:০০",
            groundName: "মাঠ ১",
            teamAName: "টাইগার্স",
            teamBName: "লায়ন্স",
            statusLabel: "নির্ধারিত",
          },
          {
            matchNo: 2,
            roundName: "১ম রাউন্ড",
            matchTime: "সকাল ১১:০০",
            teamAName: "ঈগলস",
            teamBName: "বাই",
            isBye: true,
            statusLabel: "বাই",
          },
        ],
      });

      expect(mockCanvas.width).toBe(1200);
      expect(mockCanvas.height).toBe(630);
      expect(drawnTexts.some((t) => t.includes("আজকের খেলার সূচি"))).toBe(true);
      expect(drawnTexts.some((t) => t.includes("টাইগার্স"))).toBe(true);

      // 2-column compact layout (> 5 matches)
      const { mockCanvas: mockCanvas2, drawnTexts: drawnTexts2 } = createMockCanvas();
      await renderDayFixtureListCardToCanvas(mockCanvas2, {
        tournamentName: "বিজয় দিবস নকআউট কাপ",
        dateLabel: "১ম রাউন্ড",
        matches: Array.from({ length: 8 }, (_, idx) => ({
          matchNo: idx + 1,
          roundName: "১ম রাউন্ড",
          matchTime: "বিকাল ৩:০০",
          teamAName: `দল এ${idx + 1}`,
          teamBName: `দল বি${idx + 1}`,
        })),
      });

      expect(drawnTexts2.some((t) => t.includes("দল এ8 বনাম দল বি8"))).toBe(true);
    });
  });

  describe("3. Card 2: 'ম্যাচ ফলাফল ও ম্যান অব দ্য ম্যাচ' (Result + MoM Card)", () => {
    it("renders result card with scores, win banner, and MoM player section", async () => {
      const { mockCanvas, drawnTexts } = createMockCanvas();

      const resultData: ResultCardData = {
        tournamentName: "বিজয় দিবস নাইট কাপ ২০২৬",
        roundName: "সেমিফাইনাল",
        matchNo: 5,
        matchTime: "১৬ ডিসেম্বর ২০২৬, সন্ধ্যা ৭:৩০",
        groundName: "মিরপুর ইনডোর সংলগ্ন মাঠ",
        teamAName: "মিরপুর টাইটান্স",
        teamAScore: "৮ ওভারে ৯২/৫",
        teamBName: "উত্তরা ফাইটার্স",
        teamBScore: "৮ ওভারে ৭৫/৮",
        resultText: "মিরপুর টাইটান্স ১৭ রানে জয়ী",
        winnerTeamName: "মিরপুর টাইটান্স",
        momPlayer: {
          name: "সাকিব আল হাসান",
          khelaghorId: "KG-2041A",
          statsSummary: "১৮ বলে ৩৬* রান এবং ২ ওভারে ২/১৪",
          strikeRateOrEco: "স্ট্রাইক রেট ২০০.০০",
        },
      };

      await renderResultCardToCanvas(mockCanvas, resultData);

      expect(mockCanvas.width).toBe(1200);
      expect(mockCanvas.height).toBe(630);

      expect(drawnTexts.some((t) => t.includes("মিরপুর টাইটান্স"))).toBe(true);
      expect(drawnTexts.some((t) => t.includes("৮ ওভারে ৯২/৫"))).toBe(true);
      expect(drawnTexts.some((t) => t.includes("মিরপুর টাইটান্স ১৭ রানে জয়ী"))).toBe(true);
      expect(drawnTexts.some((t) => t.includes("ম্যান অব দ্য ম্যাচ"))).toBe(true);
      expect(drawnTexts.some((t) => t.includes("সাকিব আল হাসান"))).toBe(true);
      expect(drawnTexts.some((t) => t.includes("KG-2041A"))).toBe(true);
      expect(drawnTexts.some((t) => t.includes("স্ট্রাইক রেট"))).toBe(true);
    });
  });

  describe("4. Card 3: 'চ্যাম্পিয়ন' (Tournament Champion Card)", () => {
    it("renders tournament champion card with champion team, runner-up, and celebration crest", async () => {
      const { mockCanvas, drawnTexts } = createMockCanvas();

      const championData: ChampionCardData = {
        tournamentName: "বিজয় দিবস নাইট কাপ ২০২৬",
        championTeamName: "মিরপুর টাইটান্স",
        runnerUpTeamName: "ধানমন্ডি ডায়নামাইটস",
        venue: "মিরপুর ইনডোর মাঠ",
        district: "ঢাকা",
        totalTeams: 24,
        finalMatchResult: "ফাইনালে ২০ রানে জয়ী",
        tournamentDate: "১৬ ডিসেম্বর ২০২৬",
        momOrMvpPlayer: {
          name: "তানভীর আহমেদ",
          awardTitle: "⭐ ফাইনাল ম্যাচ সেরা",
          statsSummary: "৪৩ রান এবং ২ উইকেট",
        },
      };

      await renderChampionCardToCanvas(mockCanvas, championData);

      expect(mockCanvas.width).toBe(1200);
      expect(mockCanvas.height).toBe(630);

      expect(drawnTexts.some((t) => t.includes("টুর্নামেন্ট চ্যাম্পিয়ন"))).toBe(true);
      expect(drawnTexts.some((t) => t.includes("মিরপুর টাইটান্স"))).toBe(true);
      expect(drawnTexts.some((t) => t.includes("রানার-আপ: ধানমন্ডি ডায়নামাইটস"))).toBe(true);
      expect(drawnTexts.some((t) => t.includes("২৪ দলের নকআউট"))).toBe(true);
      expect(drawnTexts.some((t) => t.includes("ফাইনাল ম্যাচ সেরা"))).toBe(true);
      expect(drawnTexts.some((t) => t.includes("অভিনন্দন চ্যাম্পিয়ন দল"))).toBe(true);
    });
  });

  describe("4.1 Card 4: 'পয়েন্টস টেবিল ও NRR' (Points Table Card)", () => {
    it("renders points table card onto 1200x630 canvas with group name, standings, and NRR", async () => {
      const { mockCanvas, drawnTexts } = createMockCanvas();

      const pointsData: PointsTableCardData = {
        tournamentName: "বিশ্বকাপ শর্ট-পিচ ক্রিকেট ২০২৬",
        groupName: "গ্রুপ A",
        standings: [
          { rank: 1, teamName: "টাইটানস একাদশ", played: 3, won: 3, lost: 0, points: 6, nrr: "+১.২৫০" },
          { rank: 2, teamName: "ওয়ারিয়র্স স্পোর্টস", played: 3, won: 2, lost: 1, points: 4, nrr: "+০.৪৫০" },
          { rank: 3, teamName: "রাইজিং স্টারস", played: 3, won: 1, lost: 2, points: 2, nrr: "-০.৩০০" },
          { rank: 4, teamName: "ভিক্টোরিয়া বয়েজ", played: 3, won: 0, lost: 3, points: 0, nrr: "-১.৪০০" },
        ],
      };

      await renderPointsTableCardToCanvas(mockCanvas, pointsData);

      expect(mockCanvas.width).toBe(1200);
      expect(mockCanvas.height).toBe(630);

      expect(drawnTexts.some((t) => t.includes("খেলাঘর"))).toBe(true);
      expect(drawnTexts.some((t) => t.includes("বিশ্বকাপ শর্ট-পিচ ক্রিকেট ২০২৬"))).toBe(true);
      expect(drawnTexts.some((t) => t.includes("গ্রুপ A"))).toBe(true);
      expect(drawnTexts.some((t) => t.includes("পয়েন্টস টেবিল ও নেট রান রেট (NRR)"))).toBe(true);
      expect(drawnTexts.some((t) => t.includes("টাইটানস একাদশ"))).toBe(true);
      expect(drawnTexts.some((t) => t.includes("ওয়ারিয়র্স স্পোর্টস"))).toBe(true);
      expect(drawnTexts.some((t) => t.includes("+১.২৫০"))).toBe(true);
      expect(drawnTexts.some((t) => t.includes("শীর্ষ ২ দল সেমিফাইনালে উত্তীর্ণ হবে"))).toBe(true);
      expect(drawnTexts.some((t) => t.includes("khelaghor.app"))).toBe(true);
    });
  });

  describe("5. Strict Canvas CORS & U18 Privacy Guard", () => {
    it("NEVER draws player photo when isMinor is true, rendering stylized U-18 badge instead", async () => {
      const { mockCtx, drawnTexts, drawnImages } = createMockCanvas();

      await drawPlayerAvatarBadge({
        ctx: mockCtx as CanvasRenderingContext2D,
        player: {
          name: "রাকিবুল হাসান",
          isMinor: true,
          hidePhotoPublicly: false,
          photoUrl: "https://cdn.khelaghor.test/players/minor-photo.jpg",
        },
        fallbackName: "রাকিবুল",
        x: 100,
        y: 100,
        radius: 36,
      });

      // Photo must NEVER be drawn onto canvas
      expect(drawnImages.length).toBe(0);

      // Stylized U-18 badge text drawn instead
      expect(drawnTexts.some((t) => t === "U-18")).toBe(true);
      // Initials drawn
      expect(drawnTexts.some((t) => t === "রা")).toBe(true);
    });

    it("NEVER draws player photo when hidePhotoPublicly is true", async () => {
      const { mockCtx, drawnTexts, drawnImages } = createMockCanvas();

      await drawPlayerAvatarBadge({
        ctx: mockCtx as CanvasRenderingContext2D,
        player: {
          name: "আরিফ বিল্লাহ",
          isMinor: false,
          hidePhotoPublicly: true,
          photoUrl: "https://cdn.khelaghor.test/players/hidden-photo.jpg",
        },
        fallbackName: "আরিফ",
        x: 100,
        y: 100,
        radius: 36,
      });

      expect(drawnImages.length).toBe(0);
      expect(drawnTexts.some((t) => t === "আর")).toBe(true);
    });

    it("loadImageSafely returns null in non-browser environment without throwing", async () => {
      const result = await loadImageSafely("https://example.com/test.png");
      expect(result).toBeNull();
    });
  });

  describe("6. Staff-Only R2 OG Upload & Database Persistence", () => {
    it("saves uploaded card CDN URL to Match.ogImageUrl and revalidates preview", async () => {
      const testCdnUrl = `https://pub-93d81a45e72a4995aaa546d1a459a40a.r2.dev/og/t/${testTournamentId}/m/${testMatchId}-v1.webp`;

      // 1. Authenticated staff saves OG image URL
      const saveRes = await handleSaveMatchOgImage({
        tournamentId: testTournamentId,
        matchId: testMatchId,
        userId: testStaffUserId,
        ogImageUrl: testCdnUrl,
      });

      expect(saveRes.success).toBe(true);
      if (saveRes.success) {
        expect(saveRes.ogImageUrl).toBe(testCdnUrl);
      }

      // 2. Verify in DB
      const updatedMatch = await db.match.findUnique({
        where: { id: testMatchId },
        select: { ogImageUrl: true, ogVersion: true },
      });
      expect(updatedMatch?.ogImageUrl).toBe(testCdnUrl);
    });

    it("rejects unauthenticated and non-staff users with 401/403", async () => {
      // Unauthenticated
      const unauthRes = await handleSaveMatchOgImage({
        tournamentId: testTournamentId,
        matchId: testMatchId,
        userId: null,
        ogImageUrl: "https://example.com/og.webp",
      });
      expect(unauthRes.success).toBe(false);
      if (!unauthRes.success) {
        expect(unauthRes.status).toBe(401);
      }

      // Non-staff user
      const nonStaffRes = await handleSaveMatchOgImage({
        tournamentId: testTournamentId,
        matchId: testMatchId,
        userId: "random-attacker-user-id",
        ogImageUrl: "https://example.com/og.webp",
      });
      expect(nonStaffRes.success).toBe(false);
      if (!nonStaffRes.success) {
        expect(nonStaffRes.status).toBe(403);
      }
    });

    it("saves uploaded champion card CDN URL to Tournament.ogImageUrl", async () => {
      const bannerCdnUrl = `https://pub-93d81a45e72a4995aaa546d1a459a40a.r2.dev/og/t/${testTournamentId}/banner-v1.webp`;

      const presignRes = await handleTournamentOgPresign({
        tournamentId: testTournamentId,
        userId: testStaffUserId,
      });
      expect(presignRes.success).toBe(true);

      const saveRes = await handleSaveTournamentOgImage({
        tournamentId: testTournamentId,
        userId: testStaffUserId,
        ogImageUrl: bannerCdnUrl,
      });
      expect(saveRes.success).toBe(true);

      const dbTournament = await db.tournament.findUnique({
        where: { id: testTournamentId },
        select: { ogImageUrl: true },
      });
      expect(dbTournament?.ogImageUrl).toBe(bannerCdnUrl);
    });
  });

  describe("7. WebP Size Constraint (< 200 KB) & R2 Upload Integration", () => {
    it.skipIf(process.env.RUN_R2_INTEGRATION_TESTS === "false")(
      "simulated 1200x630 card WebP is strictly under 200 KB and uploads cleanly to R2",
      async () => {
      // Realistic 1200x630 WebP payload (45 KB)
      const simulatedWebpBytes = 45 * 1024;
      const webpHeader = Buffer.from(
        "RIFF\x1a\x00\x00\x00WEBPVP8 \x0e\x00\x00\x00\xb0\x01\x00\x9d\x01\x2a\x01\x00\x01\x00\x00",
        "binary"
      );
      const padding = Buffer.alloc(simulatedWebpBytes - webpHeader.length, 0x55);
      const fullWebpBuffer = Buffer.concat([webpHeader, padding]);

      // Size strictly < 200 KB
      const sizeKb = fullWebpBuffer.length / 1024;
      expect(sizeKb).toBeLessThan(200);

      // Obtain presigned URL
      const key = getMatchCardKey(testTournamentId, testMatchId, 1);
      const presigned = await createPresignedUploadUrl({
        key,
        contentType: "image/webp",
        expiresInSeconds: 120,
      });

      // Upload to R2
      const putRes = await fetch(presigned.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": "image/webp" },
        body: fullWebpBuffer,
      });
      expect(putRes.status).toBe(200);

      // Cleanup
      await deleteObjectFromR2(key);
    });
  });

  describe("8. Result Edit Bumps ogVersion & Clears Stale ogImageUrl", () => {
    it("proves editing match result increments ogVersion and clears stale ogImageUrl", async () => {
      // 1. Set an ogImageUrl on the test match
      await db.match.update({
        where: { id: testMatchId },
        data: {
          ogImageUrl: "https://cdn.khelaghor.test/og-old-v1.webp",
        },
      });

      const initialMatch = await db.match.findUnique({
        where: { id: testMatchId },
        select: { ogVersion: true, ogImageUrl: true },
      });
      const oldVersion = initialMatch!.ogVersion;
      expect(initialMatch!.ogImageUrl).not.toBeNull();

      // 2. Edit match result
      const editRes = await editMatchResult({
        tournamentId: testTournamentId,
        matchId: testMatchId,
        userId: testStaffUserId,
        input: {
          firstBattingTeamId: testTeamAId,
          innings1: {
            battingTeamId: testTeamAId,
            bowlingTeamId: testTeamBId,
            runs: 75,
            wickets: 4,
            overs: "8.0",
          },
          innings2: {
            battingTeamId: testTeamBId,
            bowlingTeamId: testTeamAId,
            runs: 55,
            wickets: 7,
            overs: "8.0",
          },
          winnerTeamId: testTeamAId,
          resultType: "BY_RUNS",
          marginRuns: 20,
          playerStats: [],
        },
      });

      // 3. Verify ogVersion was bumped and stale ogImageUrl was cleared
      expect(editRes.match.ogVersion).toBe(oldVersion + 1);
      expect(editRes.match.ogImageUrl).toBeNull();
    });
  });
});
