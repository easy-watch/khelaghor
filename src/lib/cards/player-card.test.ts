import { describe, it, expect, vi } from "vitest";
import {
  CARD_WIDTH,
  CARD_HEIGHT,
  renderPlayerCardToCanvas,
  drawPlayerAvatarBadge,
  formatPlayingRoleBn,
  formatBattingStyleBn,
  formatBowlingStyleBn,
  PlayerOfficialCardData,
} from "./canvas-card";
import { toBengaliDigits } from "@/lib/format/bangla";
import { PublicAnalyticsEventSchema } from "@/lib/analytics/analytics-schema";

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

describe("Task 5.3: Instant Official Bangla Player Card", () => {
  describe("1. Role and Style Bengali Formatters", () => {
    it("formats playing roles accurately in Bengali", () => {
      expect(formatPlayingRoleBn("BATTER")).toBe("ব্যাটার");
      expect(formatPlayingRoleBn("BOWLER")).toBe("বোলার");
      expect(formatPlayingRoleBn("ALL_ROUNDER")).toBe("অলরাউন্ডার");
      expect(formatPlayingRoleBn("WICKET_KEEPER")).toBe("উইকেট-কিপার");
      expect(formatPlayingRoleBn("CAPTAIN")).toBe("অধিনায়ক");
      expect(formatPlayingRoleBn("CUSTOM_ROLE")).toBe("CUSTOM_ROLE");
    });

    it("formats batting style accurately in Bengali", () => {
      expect(formatBattingStyleBn("RIGHT_HAND")).toBe("ডানহাতি ব্যাটিং");
      expect(formatBattingStyleBn("LEFT_HAND")).toBe("বাঁহাতি ব্যাটিং");
      expect(formatBattingStyleBn(null)).toBeNull();
      expect(formatBattingStyleBn(undefined)).toBeNull();
    });

    it("formats bowling style accurately in Bengali", () => {
      expect(formatBowlingStyleBn("RIGHT_ARM_FAST")).toBe("ডানহাতি পেসার");
      expect(formatBowlingStyleBn("LEFT_ARM_SPIN")).toBe("বাঁহাতি স্পিনার");
      expect(formatBowlingStyleBn("FAST")).toBe("পেস বোলিং");
      expect(formatBowlingStyleBn(null)).toBeNull();
      expect(formatBowlingStyleBn(undefined)).toBeNull();
    });
  });

  describe("2. Canvas Rendering & Dimensions", () => {
    it("renders official player card to 1200x630 canvas with crisp Bengali details", async () => {
      const { mockCanvas, drawnTexts } = createMockCanvas();

      const playerData: PlayerOfficialCardData = {
        playerName: "সাকিব আল হাসান",
        khelaghorId: "KG-MIR-7501",
        playingRole: "ALL_ROUNDER",
        battingStyle: "LEFT_HAND",
        bowlingStyle: "LEFT_ARM_SPIN",
        jerseyNo: 75,
        teamName: "মিরপুর টাইগার্স",
        tournamentName: "বিজয় দিবস কাপ ২০২৬",
        area: "মিরপুর-১০, ঢাকা",
        stats: {
          matches: 24,
          runs: 750,
          wickets: 32,
          highScore: "৮৫*",
          momCount: 4,
        },
      };

      await renderPlayerCardToCanvas(mockCanvas, playerData);

      expect(mockCanvas.width).toBe(CARD_WIDTH);
      expect(mockCanvas.height).toBe(CARD_HEIGHT);
      expect(mockCanvas.width).toBe(1200);
      expect(mockCanvas.height).toBe(630);

      // Verify crucial Bengali texts are drawn
      const combinedTexts = drawnTexts.join(" ");
      expect(combinedTexts).toContain("সাকিব আল হাসান");
      expect(combinedTexts).toContain("KG-MIR-7501");
      expect(combinedTexts).toContain("অলরাউন্ডার");
      expect(combinedTexts).toContain("মিরপুর টাইগার্স");
      expect(combinedTexts).toContain("বিজয় দিবস কাপ ২০২৬");
      expect(combinedTexts).toContain(toBengaliDigits(75)); // Jersey 75 -> ৭৫
      expect(combinedTexts).toContain("৭৫০"); // 750 runs in Bengali
      expect(combinedTexts).toContain("৩২"); // 32 wickets in Bengali
      expect(combinedTexts).toContain("২৪"); // 24 matches in Bengali
    });

    it("renders fallback readiness metrics gracefully when career stats are null", async () => {
      const { mockCanvas, drawnTexts } = createMockCanvas();

      const playerData: PlayerOfficialCardData = {
        playerName: "তামিম ইকবাল",
        khelaghorId: "KG-CTG-2801",
        playingRole: "BATTER",
        battingStyle: "LEFT_HAND",
        teamName: "চট্টগ্রাম চ্যালেঞ্জার্স",
        tournamentName: "স্বাধীনতা কাপ",
        stats: null,
      };

      await renderPlayerCardToCanvas(mockCanvas, playerData);

      const combinedTexts = drawnTexts.join(" ");
      expect(combinedTexts).toContain("তামিম ইকবাল");
      expect(combinedTexts).toContain("KG-CTG-2801");
      expect(combinedTexts).toContain("ব্যাটার");
      expect(combinedTexts).toContain("চট্টগ্রাম চ্যালেঞ্জার্স");
      expect(combinedTexts).toContain("নিশ্চিত নিবন্ধন");
      expect(combinedTexts).toContain("সক্রিয় পাসপোর্ট");
    });
  });

  describe("3. Child Protection Guard (isMinor & hidePhotoPublicly)", () => {
    it("strictly omits photo and renders U-18 badge when isMinor === true", async () => {
      const { mockCanvas, mockCtx, drawnImages, drawnTexts } = createMockCanvas();

      const minorPlayerData: PlayerOfficialCardData = {
        playerName: "রাকিব হাসান",
        khelaghorId: "KG-DHK-9901",
        playingRole: "BOWLER",
        photoUrl: "https://cdn.khelaghor.test/photos/rakib-minor.jpg",
        isMinor: true, // Child protection flag
        hidePhotoPublicly: false,
        teamName: "উত্তরা বয়েজ",
        tournamentName: "অনূর্ধ্ব-১৮ টুর্নামেন্ট",
      };

      await renderPlayerCardToCanvas(mockCanvas, minorPlayerData);

      // Zero images should be drawn onto canvas to protect minor privacy
      expect(drawnImages.length).toBe(0);
      expect(mockCtx.drawImage).not.toHaveBeenCalled();

      // U-18 protection badge must be rendered
      const combinedTexts = drawnTexts.join(" ");
      expect(combinedTexts).toContain("অনূর্ধ্ব-১৮");
      // Bengali initials fallback
      expect(combinedTexts).toContain("রা");
    });

    it("strictly omits photo when hidePhotoPublicly === true even if adult", async () => {
      const { mockCanvas, mockCtx, drawnImages, drawnTexts } = createMockCanvas();

      const privatePlayerData: PlayerOfficialCardData = {
        playerName: "মুশফিকুর রহিম",
        khelaghorId: "KG-BOG-1501",
        playingRole: "WICKET_KEEPER",
        photoUrl: "https://cdn.khelaghor.test/photos/mushi.jpg",
        isMinor: false,
        hidePhotoPublicly: true, // Privacy requested
        teamName: "বগুড়া ওয়ারিয়র্স",
      };

      await renderPlayerCardToCanvas(mockCanvas, privatePlayerData);

      expect(drawnImages.length).toBe(0);
      expect(mockCtx.drawImage).not.toHaveBeenCalled();

      const combinedTexts = drawnTexts.join(" ");
      expect(combinedTexts).toContain("মু"); // Initials
    });

    it("drawPlayerAvatarBadge directly respects isMinor and hidePhotoPublicly guards", async () => {
      const { mockCtx, drawnImages, drawnTexts } = createMockCanvas();

      // Test 1: Minor
      await drawPlayerAvatarBadge({
        ctx: mockCtx as CanvasRenderingContext2D,
        player: {
          name: "জাহিদ খান",
          isMinor: true,
          hidePhotoPublicly: false,
          photoUrl: "https://cdn.khelaghor.test/photos/any.jpg",
        },
        fallbackName: "জাহিদ খান",
        x: 100,
        y: 100,
        radius: 80,
      });
      expect(drawnImages.length).toBe(0);
      expect(drawnTexts).toContain("U-18");

      // Test 2: hidePhotoPublicly
      drawnTexts.length = 0;
      await drawPlayerAvatarBadge({
        ctx: mockCtx as CanvasRenderingContext2D,
        player: {
          name: "সাব্বির রহমান",
          isMinor: false,
          hidePhotoPublicly: true,
          photoUrl: "https://cdn.khelaghor.test/photos/any.jpg",
        },
        fallbackName: "সাব্বির রহমান",
        x: 100,
        y: 100,
        radius: 80,
      });
      expect(drawnImages.length).toBe(0);
      expect(drawnTexts).toContain("সা");
    });
  });

  describe("4. Analytics Schema & Event Tracking for Player Card", () => {
    it("validates card_downloaded event for PLAYER card type", () => {
      const parsed = PublicAnalyticsEventSchema.safeParse({
        eventName: "card_downloaded",
        cardType: "PLAYER",
        tournamentId: "t-mirpur-cup",
      });
      expect(parsed.success).toBe(true);
      if (parsed.success) {
        expect(parsed.data.cardType).toBe("PLAYER");
      }
    });

    it("validates share_tapped event for PLAYER card type on WhatsApp shareTarget", () => {
      const parsed = PublicAnalyticsEventSchema.safeParse({
        eventName: "share_tapped",
        cardType: "PLAYER",
        shareTarget: "whatsapp",
        tournamentId: "t-dhaka-premier-cup",
      });
      expect(parsed.success).toBe(true);
      if (parsed.success) {
        expect(parsed.data.cardType).toBe("PLAYER");
        expect(parsed.data.shareTarget).toBe("whatsapp");
      }
    });
  });
});
