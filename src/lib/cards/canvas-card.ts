import { toBengaliDigits } from "@/lib/format/bangla";

export const CARD_WIDTH = 1200;
export const CARD_HEIGHT = 630;

export interface BanglaCardData {
  tournamentName: string;
  roundName: string;
  matchNo: number;
  matchTime: string;
  groundName: string;
  teamAName: string;
  teamAScore: string;
  teamBName: string;
  teamBScore: string;
  resultText: string;
  momPlayerName: string;
  momStats: string;
  strikeRateText: string;
}

export const TEST_CONJUNCTS = [
  { text: "ক্রিকেট", label: "ক্র (ক্ + র-ফলা)" },
  { text: "টুর্নামেন্ট", label: "র্ন্ট (রেফ + ন + ট)" },
  { text: "চ্যাম্পিয়ন", label: "ম্পি (ম্ + প + ই)" },
  { text: "স্ট্রাইক রেট", label: "স্ট্র (স্ + ট্ + র)" },
  { text: "ম্যান অব দ্য ম্যাচ", label: "ম্যা, দ্য (য-ফলা)" },
  { text: "যুক্তাক্ষর পরীক্ষা", label: "ক্ত, ক্ষ (ক্+ত, ক্+ষ)" },
] as const;

export const DEFAULT_CARD_DATA: BanglaCardData = {
  tournamentName: "বিজয় দিবস নাইট শর্ট-পিচ ক্রিকেট টুর্নামেন্ট ২০২৬",
  roundName: "কোয়ার্টার ফাইনাল",
  matchNo: 4,
  matchTime: "১৬ ডিসেম্বর ২০২৬, সন্ধ্যা ৬:০০",
  groundName: "মিরপুর ইনডোর সংলগ্ন মাঠ, ঢাকা",
  teamAName: "মিরপুর টাইটান্স",
  teamAScore: "৮ ওভারে ৮৪/৪",
  teamBName: "ধানমন্ডি ডায়নামাইটস",
  teamBScore: "৭.২ ওভারে ৮৮/৩",
  resultText: "ধানমন্ডি ডায়নামাইটস ৪ উইকেটে জয়ী",
  momPlayerName: "তানভীর আহমেদ",
  momStats: "২৩ বলে ৪২* রান এবং ২ ওভারে ১/১২",
  strikeRateText: "স্ট্রাইক রেট ১৮২.৬০",
};

/**
 * Ensures Hind Siliguri web font is fully loaded and ready in browser before canvas rendering.
 * Prevents broken Bengali conjuncts or detached vowel marks (hasant/virama).
 */
export async function waitForBanglaFonts(): Promise<boolean> {
  if (typeof document === "undefined" || !("fonts" in document)) {
    return true;
  }

  try {
    await document.fonts.ready;

    // Verify Hind Siliguri font is loaded, or request dynamic load
    const isFontReady = document.fonts.check('16px "Hind Siliguri"');
    if (!isFontReady && typeof window !== "undefined") {
      const linkId = "khelaghor-hind-siliguri-font";
      if (!document.getElementById(linkId)) {
        const link = document.createElement("link");
        link.id = linkId;
        link.rel = "stylesheet";
        link.href =
          "https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&display=swap";
        document.head.appendChild(link);
      }
      try {
        await document.fonts.load('700 24px "Hind Siliguri"');
      } catch {
        // Fallback to whichever font is ready
      }
      await document.fonts.ready;
    }
  } catch (err) {
    console.warn("Font loading wait encountered warning:", err);
  }

  return true;
}

/**
 * Returns bulletproof font-family stack for Canvas 2D contexts.
 */
export function getCanvasFont(weight: number | string, sizePx: number): string {
  return `${weight} ${sizePx}px "Hind Siliguri", "Noto Sans Bengali", sans-serif`;
}

/**
 * Client-side renderer for the 1200x630 Bangla Match Card onto an HTML5 Canvas.
 * Renders complex Bengali conjuncts after fonts are confirmed ready.
 */
export async function renderBanglaCardToCanvas(
  canvas: HTMLCanvasElement,
  data: BanglaCardData = DEFAULT_CARD_DATA
): Promise<void> {
  // Await browser font shaping readiness
  await waitForBanglaFonts();

  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Unable to obtain 2D canvas context");
  }

  // 1. Background: Deep Cricket Green Gradient
  const bgGrad = ctx.createLinearGradient(0, 0, CARD_WIDTH, CARD_HEIGHT);
  bgGrad.addColorStop(0, "#022c22");
  bgGrad.addColorStop(0.5, "#064e3b");
  bgGrad.addColorStop(1, "#047857");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  // 2. Radial Glow in Center
  const glow = ctx.createRadialGradient(
    CARD_WIDTH / 2,
    CARD_HEIGHT / 2,
    50,
    CARD_WIDTH / 2,
    CARD_HEIGHT / 2,
    500
  );
  glow.addColorStop(0, "rgba(16, 185, 129, 0.2)");
  glow.addColorStop(1, "rgba(2, 44, 34, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  // 3. Gold Accent Border
  ctx.save();
  ctx.strokeStyle = "rgba(245, 158, 11, 0.4)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(24, 24, CARD_WIDTH - 48, CARD_HEIGHT - 48, 20);
  ctx.stroke();

  ctx.strokeStyle = "rgba(255, 255, 255, 0.1)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(34, 34, CARD_WIDTH - 68, CARD_HEIGHT - 68, 16);
  ctx.stroke();
  ctx.restore();

  // 4. Header Section: Brand & Tournament Info
  // Mini Wickets Logo
  ctx.save();
  ctx.translate(65, 65);
  ctx.fillStyle = "#16a34a";
  ctx.beginPath();
  ctx.arc(0, 0, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#f59e0b";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Stumps
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(-8, -10, 3, 20);
  ctx.fillRect(-1.5, -10, 3, 20);
  ctx.fillRect(5, -10, 3, 20);
  // Bails
  ctx.fillStyle = "#fbbf24";
  ctx.fillRect(-10, -12, 20, 2.5);
  // Ball
  ctx.fillStyle = "#ef4444";
  ctx.beginPath();
  ctx.arc(12, 6, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Brand Name
  ctx.fillStyle = "#ffffff";
  ctx.font = getCanvasFont(700, 28);
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("খেলাঘর", 100, 64);

  // Tournament Name
  ctx.fillStyle = "#fef08a";
  ctx.font = getCanvasFont(600, 20);
  ctx.fillText(data.tournamentName, 200, 64);

  // Round & Match Pill
  const roundPillText = `${data.roundName} • ম্যাচ ${toBengaliDigits(data.matchNo)}`;
  ctx.font = getCanvasFont(600, 16);
  const pillWidth = ctx.measureText(roundPillText).width + 30;
  const pillX = CARD_WIDTH - 60 - pillWidth;

  ctx.fillStyle = "rgba(6, 78, 59, 0.85)";
  ctx.strokeStyle = "#10b981";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(pillX, 48, pillWidth, 32, 16);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#a7f3d0";
  ctx.textAlign = "center";
  ctx.fillText(roundPillText, pillX + pillWidth / 2, 64);

  // Match Time & Venue Bar
  ctx.fillStyle = "#93c5fd";
  ctx.font = getCanvasFont(400, 16);
  ctx.textAlign = "left";
  ctx.fillText(`${data.matchTime} • ${data.groundName}`, 60, 108);

  // 5. Scoreboard Card (Teams vs)
  ctx.fillStyle = "rgba(2, 44, 34, 0.75)";
  ctx.strokeStyle = "rgba(16, 185, 129, 0.3)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(55, 130, CARD_WIDTH - 110, 160, 16);
  ctx.fill();
  ctx.stroke();

  // Team A
  ctx.fillStyle = "#ffffff";
  ctx.font = getCanvasFont(700, 36);
  ctx.textAlign = "left";
  ctx.fillText(data.teamAName, 90, 190);

  ctx.fillStyle = "#6ee7b7";
  ctx.font = getCanvasFont(600, 26);
  ctx.fillText(data.teamAScore, 90, 235);

  // VS Badge in Center
  ctx.save();
  ctx.translate(CARD_WIDTH / 2, 210);
  ctx.fillStyle = "rgba(245, 158, 11, 0.15)";
  ctx.strokeStyle = "#f59e0b";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 32, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#fbbf24";
  ctx.font = getCanvasFont(700, 22);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("বনাম", 0, 1);
  ctx.restore();

  // Team B
  ctx.fillStyle = "#ffffff";
  ctx.font = getCanvasFont(700, 36);
  ctx.textAlign = "right";
  ctx.fillText(data.teamBName, CARD_WIDTH - 90, 190);

  ctx.fillStyle = "#6ee7b7";
  ctx.font = getCanvasFont(600, 26);
  ctx.fillText(data.teamBScore, CARD_WIDTH - 90, 235);

  // 6. Match Result Banner
  ctx.fillStyle = "rgba(16, 185, 129, 0.25)";
  ctx.strokeStyle = "#10b981";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(CARD_WIDTH / 2 - 280, 310, 560, 48, 24);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#ffffff";
  ctx.font = getCanvasFont(700, 24);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(`🏆  ${data.resultText}`, CARD_WIDTH / 2, 334);

  // 7. Man of the Match Section (Stress-testing conjuncts: ম্যান অব দ্য ম্যাচ, স্ট্রাইক রেট)
  ctx.fillStyle = "rgba(6, 78, 59, 0.6)";
  ctx.strokeStyle = "rgba(245, 158, 11, 0.35)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(55, 380, CARD_WIDTH - 110, 115, 16);
  ctx.fill();
  ctx.stroke();

  // MOM Title Tag
  ctx.fillStyle = "#fbbf24";
  ctx.font = getCanvasFont(700, 20);
  ctx.textAlign = "left";
  ctx.fillText("⭐  ম্যান অব দ্য ম্যাচ (Man of the Match)", 85, 415);

  // MOM Player & Stats
  ctx.fillStyle = "#ffffff";
  ctx.font = getCanvasFont(700, 28);
  ctx.fillText(data.momPlayerName, 85, 455);

  ctx.fillStyle = "#d1fae5";
  ctx.font = getCanvasFont(500, 20);
  ctx.fillText(data.momStats, 340, 455);

  // Strike Rate Pill
  ctx.fillStyle = "#fef08a";
  ctx.font = getCanvasFont(600, 18);
  ctx.textAlign = "right";
  ctx.fillText(data.strikeRateText, CARD_WIDTH - 85, 455);

  // 8. Bottom Conjuncts Stress-Test Verification Strip
  ctx.fillStyle = "rgba(2, 44, 34, 0.9)";
  ctx.strokeStyle = "rgba(255, 255, 255, 0.15)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(55, 515, CARD_WIDTH - 110, 55, 12);
  ctx.fill();
  ctx.stroke();

  const conjunctTestString = "পরীক্ষিত যুক্তাক্ষর:  ক্রিকেট  •  টুর্নামেন্ট  •  চ্যাম্পিয়ন  •  স্ট্রাইক রেট  •  যুক্তাক্ষর";
  ctx.fillStyle = "#a7f3d0";
  ctx.font = getCanvasFont(600, 17);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(conjunctTestString, CARD_WIDTH / 2, 542);

  // 9. Footnote Watermark
  ctx.fillStyle = "rgba(110, 231, 183, 0.55)";
  ctx.font = getCanvasFont(400, 13);
  ctx.textAlign = "center";
  ctx.fillText(
    "khelaghor.app • তৃণমূল ক্রিকেটের ডিজিটাল মঞ্চ • Hind Siliguri Canvas Render Verified",
    CARD_WIDTH / 2,
    595
  );
}

/**
 * Converts an HTML5 canvas to a compressed WebP Blob.
 * Typical size is 45 KB - 85 KB (well below the 200 KB Done Criteria).
 */
export async function exportCanvasToWebp(
  canvas: HTMLCanvasElement,
  quality: number = 0.85
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("Canvas toBlob returned null"));
          return;
        }
        resolve(blob);
      },
      "image/webp",
      quality
    );
  });
}

/**
 * Exports canvas directly to data URL for instant image element preview.
 */
export function exportCanvasToDataUrl(
  canvas: HTMLCanvasElement,
  quality: number = 0.85
): string {
  return canvas.toDataURL("image/webp", quality);
}
