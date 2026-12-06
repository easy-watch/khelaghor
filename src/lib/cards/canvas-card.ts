import { formatDigits } from "@/lib/i18n/config";
import { type Locale } from "@/lib/i18n/config";
import { saveBlobToAndroid } from "@/lib/android-bridge";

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

export interface FixtureCardData {
  tournamentName: string;
  roundName: string;
  matchNo: number;
  matchTime: string;
  groundName: string;
  teamAName: string;
  teamBName: string;
  teamASource?: string | null;
  teamBSource?: string | null;
  pitchInfo?: string | null;
}

export interface DayFixtureListItem {
  matchNo: number;
  roundName: string;
  matchTime: string;
  groundName?: string | null;
  teamAName: string;
  teamBName: string;
  isBye?: boolean;
  statusLabel?: string | null;
}

export interface DayFixtureListCardData {
  tournamentName: string;
  title?: string;
  dateLabel: string;
  venue?: string | null;
  matches: DayFixtureListItem[];
}

export interface PlayerCardInfo {
  name: string;
  khelaghorId?: string | null;
  photoUrl?: string | null;
  isMinor?: boolean;
  hidePhotoPublicly?: boolean;
  statsSummary?: string;
  strikeRateOrEco?: string;
  awardTitle?: string;
}

export interface ResultCardData {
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
  winnerTeamName?: string;
  momPlayer?: PlayerCardInfo | null;
}

export interface ChampionCardData {
  tournamentName: string;
  championTeamName: string;
  runnerUpTeamName?: string | null;
  venue?: string | null;
  district?: string | null;
  totalTeams?: number | null;
  finalMatchResult?: string | null;
  tournamentDate?: string | null;
  tournamentRulesSummary?: string | null;
  momOrMvpPlayer?: PlayerCardInfo | null;
}

export interface PointsTableCardStanding {
  rank: number;
  teamName: string;
  played: number;
  won: number;
  lost: number;
  points: number;
  nrr: string;
}

export interface PointsTableCardData {
  tournamentName: string;
  groupName?: string;
  standings: PointsTableCardStanding[];
}

export interface PlayerOfficialCardData {
  playerName: string;
  khelaghorId: string;
  photoUrl?: string | null;
  isMinor?: boolean;
  hidePhotoPublicly?: boolean;
  playingRole: string;
  battingStyle?: string | null;
  bowlingStyle?: string | null;
  jerseyNo?: number | string | null;
  teamName?: string | null;
  tournamentName?: string | null;
  area?: string | null;
  location?: string | null;
  district?: string | null;
  stats?: {
    matches?: number;
    runs?: number;
    wickets?: number;
    highScore?: number | string;
    momCount?: number;
  } | null;
  badgeText?: string | null;
}

export type OfficialPlayerCardData = PlayerOfficialCardData;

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
 * Helper to safely draw a rounded rectangle on Canvas context,
 * falling back to regular rect if ctx.roundRect is unsupported in runtime/mocks.
 */
function safeRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  if (typeof ctx.roundRect === "function") {
    ctx.roundRect(x, y, w, h, r);
  } else {
    ctx.rect(x, y, w, h);
  }
}

/**
 * Safely loads an external image with crossOrigin = "anonymous".
 * Guarded with a strict timeout to prevent hung canvas rendering.
 * Returns null on error/timeout to guarantee canvas toBlob() never fails from tainted canvas.
 */
export async function loadImageSafely(
  url: string,
  timeoutMs: number = 2500
): Promise<HTMLImageElement | null> {
  if (typeof window === "undefined" || typeof Image === "undefined" || !url) {
    return null;
  }

  return new Promise((resolve) => {
    let resolved = false;
    const img = new Image();
    img.crossOrigin = "anonymous";

    const timer = setTimeout(() => {
      if (!resolved) {
        resolved = true;
        resolve(null);
      }
    }, timeoutMs);

    img.onload = () => {
      if (!resolved) {
        resolved = true;
        clearTimeout(timer);
        resolve(img);
      }
    };

    img.onerror = () => {
      if (!resolved) {
        resolved = true;
        clearTimeout(timer);
        resolve(null);
      }
    };

    img.onabort = () => {
      if (!resolved) {
        resolved = true;
        clearTimeout(timer);
        resolve(null);
      }
    };

    try {
      img.src = url;
    } catch {
      if (!resolved) {
        resolved = true;
        clearTimeout(timer);
        resolve(null);
      }
    }
  });
}

export interface DrawAvatarBadgeOptions {
  ctx: CanvasRenderingContext2D;
  player: PlayerCardInfo | null | undefined;
  fallbackName: string;
  x: number;
  y: number;
  radius: number;
}

/**
 * Strict Canvas CORS & U18 Privacy Guard:
 * 1. NEVER attempts to load or draw a photo if isMinor is true or hidePhotoPublicly is true.
 * 2. When photo is suppressed or unavailable, draws a clean stylized vector shield + initials badge.
 * 3. When photo is allowed, loads via crossOrigin = 'anonymous' with fallback to badge on failure.
 */
export async function drawPlayerAvatarBadge(
  options: DrawAvatarBadgeOptions
): Promise<void> {
  const { ctx, player, fallbackName, x, y, radius } = options;
  const playerName = player?.name || fallbackName || "খেলোয়াড়";
  const isMinor = Boolean(player?.isMinor);
  const hidePhoto = Boolean(player?.hidePhotoPublicly);
  const photoUrl = player?.photoUrl;

  const shouldDrawPhoto = !isMinor && !hidePhoto && Boolean(photoUrl);
  let loadedImg: HTMLImageElement | null = null;

  if (shouldDrawPhoto && photoUrl) {
    loadedImg = await loadImageSafely(photoUrl);
  }

  ctx.save();

  if (loadedImg) {
    // Draw real player photo clipped in circular frame
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.clip();

    try {
      // Calculate aspect ratio cover
      const iw = loadedImg.naturalWidth || loadedImg.width || 1;
      const ih = loadedImg.naturalHeight || loadedImg.height || 1;
      const diameter = radius * 2;
      const scale = Math.max(diameter / iw, diameter / ih);
      const dw = iw * scale;
      const dh = ih * scale;
      const dx = x - dw / 2;
      const dy = y - dh / 2;

      ctx.drawImage(loadedImg, dx, dy, dw, dh);
    } catch {
      // If drawing image threw, restore and draw vector badge
    }
  } else {
    // Stylized vector badge (used for U18 minors, privacy hidden, or photo missing/failed)
    const badgeGrad = ctx.createLinearGradient(
      x - radius,
      y - radius,
      x + radius,
      y + radius
    );
    badgeGrad.addColorStop(0, isMinor ? "#047857" : "#065f46");
    badgeGrad.addColorStop(1, isMinor ? "#022c22" : "#022c22");

    ctx.fillStyle = badgeGrad;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();

    // Stylized Player Initials / Crest
    const initials = playerName.trim().slice(0, 2) || "কে";
    ctx.fillStyle = isMinor ? "#fbbf24" : "#ffffff";
    ctx.font = getCanvasFont(700, Math.round(radius * 0.75));
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(initials, x, y + 2);

    // Inner subtle ring
    ctx.strokeStyle = "rgba(255, 255, 255, 0.25)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, radius - 4, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Outer Gold/Emerald Border Ring
  ctx.strokeStyle = isMinor ? "#fbbf24" : "#f59e0b";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.stroke();

  // If Under-18, draw U18 safety badge tag
  if (isMinor) {
    const badgeW = 38;
    const badgeH = 16;
    const badgeX = x - badgeW / 2;
    const badgeY = y + radius - 10;

    ctx.fillStyle = "#f59e0b";
    ctx.beginPath();
    safeRoundRect(ctx, badgeX, badgeY, badgeW, badgeH, 8);
    ctx.fill();

    ctx.fillStyle = "#022c22";
    ctx.font = getCanvasFont(700, 10);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("U-18", x, badgeY + badgeH / 2);
  }

  ctx.restore();
}

/**
 * Draws the standard Khelaghor brand header on any 1200x630 card.
 */
function drawCardHeader(
  ctx: CanvasRenderingContext2D,
  tournamentName: string,
  badgeText?: string,
  locale: Locale = "bn"
) {
  // Mini Wickets Logo
  ctx.save();
  ctx.translate(65, 62);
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
  ctx.fillText(locale === "en" ? "Khelaghor" : "খেলাঘর", 100, 62);

  // Tournament Name (Centered)
  ctx.fillStyle = "#fef08a";
  ctx.font = getCanvasFont(600, 20);
  ctx.textAlign = "center";
  ctx.fillText(tournamentName, CARD_WIDTH / 2, 62, CARD_WIDTH - 560);

  // Right pill (if provided)
  if (badgeText) {
    ctx.font = getCanvasFont(600, 16);
    const pillWidth = ctx.measureText(badgeText).width + 32;
    const pillX = CARD_WIDTH - 60 - pillWidth;

    ctx.fillStyle = "rgba(6, 78, 59, 0.85)";
    ctx.strokeStyle = "#10b981";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    safeRoundRect(ctx, pillX, 46, pillWidth, 32, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#a7f3d0";
    ctx.textAlign = "center";
    ctx.fillText(badgeText, pillX + pillWidth / 2, 62);
  }
}

/**
 * Draws the standard gold outer decorative frame and background gradient.
 */
function drawCardBackground(ctx: CanvasRenderingContext2D) {
  // 1. Deep Cricket Green Gradient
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
  glow.addColorStop(0, "rgba(16, 185, 129, 0.22)");
  glow.addColorStop(1, "rgba(2, 44, 34, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  // 3. Gold Accent Border
  ctx.save();
  ctx.strokeStyle = "rgba(245, 158, 11, 0.45)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  safeRoundRect(ctx, 24, 24, CARD_WIDTH - 48, CARD_HEIGHT - 48, 20);
  ctx.stroke();

  ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  safeRoundRect(ctx, 34, 34, CARD_WIDTH - 68, CARD_HEIGHT - 68, 16);
  ctx.stroke();
  ctx.restore();
}

/**
 * Draws bottom watermark strip.
 */
function drawCardWatermark(ctx: CanvasRenderingContext2D, locale: Locale = "bn") {
  ctx.fillStyle = "rgba(110, 231, 183, 0.6)";
  ctx.font = getCanvasFont(400, 13);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(
    locale === "en" ? "khelaghor.app • Digital Platform for Grassroots Cricket" : "khelaghor.app • তৃণমূল ক্রিকেটের ডিজিটাল মঞ্চ",
    CARD_WIDTH / 2,
    596
  );
}

// ============================================================================
// 1. "আজকের খেলা" (MATCH FIXTURE CARD)
// ============================================================================

let cachedCricketBgImg: HTMLImageElement | null = null;

function loadCricketHeaderBgImage(): Promise<HTMLImageElement | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (cachedCricketBgImg) return Promise.resolve(cachedCricketBgImg);
  const images = [
    "/images/cricket-headers/01_cricket_cover_drive.jpg",
    "/images/cricket-headers/02_fast_bowler_release.jpg",
    "/images/cricket-headers/03_wicketkeeper_diving_catch.jpg",
    "/images/cricket-headers/04_bowled_stumps_flying.jpg",
    "/images/cricket-headers/05_cricket_pull_shot.jpg",
    "/images/cricket-headers/06_spin_bowling_close_fielders.jpg",
    "/images/cricket-headers/07_boundary_diving_save.jpg",
  ];
  const chosen = images[Math.floor(Math.random() * images.length)];
  return new Promise((resolve) => {
    const img = new window.Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      cachedCricketBgImg = img;
      resolve(img);
    };
    img.onerror = () => resolve(null);
    img.src = chosen;
  });
}

function drawTopCricketBg(ctx: CanvasRenderingContext2D, img: HTMLImageElement | null) {
  if (!img || typeof document === "undefined") return;
  const topHeight = Math.round(CARD_HEIGHT * 0.40);

  const offscreen = document.createElement("canvas");
  offscreen.width = CARD_WIDTH;
  offscreen.height = topHeight;
  const octx = offscreen.getContext("2d");
  if (!octx) return;

  octx.globalAlpha = 0.5;
  octx.drawImage(img, 0, 0, CARD_WIDTH, topHeight);
  octx.globalAlpha = 1;

  // Fade image alpha to 0 over the bottom ~25% of the 40% strip (i.e. 30% -> 40% of card)
  octx.globalCompositeOperation = "destination-out";
  const mask = octx.createLinearGradient(0, 0, 0, topHeight);
  mask.addColorStop(0, "rgba(0, 0, 0, 0.15)");
  mask.addColorStop(0.65, "rgba(0, 0, 0, 0.35)");
  mask.addColorStop(1, "rgba(0, 0, 0, 1)");
  octx.fillStyle = mask;
  octx.fillRect(0, 0, CARD_WIDTH, topHeight);

  ctx.drawImage(offscreen, 0, 0);
}

/**
 * Client-side renderer for the "আজকের খেলা" (Match Fixture Card) onto an HTML5 Canvas.
 */
export async function renderFixtureCardToCanvas(
  canvas: HTMLCanvasElement,
  data: FixtureCardData,
  locale: Locale = "bn"
): Promise<void> {
  const [, bgImg] = await Promise.all([
    waitForBanglaFonts(),
    loadCricketHeaderBgImage(),
  ]);

  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Unable to obtain 2D canvas context");
  }

  drawCardBackground(ctx);
  drawTopCricketBg(ctx, bgImg);

  const roundBadge = `${data.roundName} • ${locale === "en" ? "Match" : "ম্যাচ"} ${formatDigits(data.matchNo, locale)}`;
  drawCardHeader(ctx, data.tournamentName, roundBadge, locale);

  // Match Hero Announcement Banner
  ctx.fillStyle = "rgba(245, 158, 11, 0.18)";
  ctx.strokeStyle = "#f59e0b";
  ctx.lineWidth = 2;
  ctx.beginPath();
  safeRoundRect(ctx, CARD_WIDTH / 2 - 240, 105, 480, 44, 22);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#fef08a";
  ctx.font = getCanvasFont(700, 22);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(locale === "en" ? "🏏  Today's Match" : "🏏  আজকের খেলা", CARD_WIDTH / 2, 127);

  // Time & Ground Subtitle
  ctx.fillStyle = "#93c5fd";
  ctx.font = getCanvasFont(500, 18);
  ctx.fillText(`${data.matchTime} • ${data.groundName}`, CARD_WIDTH / 2, 172);

  // Teams Face-Off Arena (Left & Right Cards)
  const cardY = 205;
  const cardW = 460;
  const cardH = 220;

  // Team A Box (Left)
  ctx.fillStyle = "rgba(2, 44, 34, 0.85)";
  ctx.strokeStyle = "rgba(16, 185, 129, 0.4)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  safeRoundRect(ctx, 60, cardY, cardW, cardH, 18);
  ctx.fill();
  ctx.stroke();

  // Team A Name
  ctx.fillStyle = "#ffffff";
  ctx.font = getCanvasFont(700, 36);
  ctx.textAlign = "center";
  ctx.fillText(data.teamAName, 60 + cardW / 2, cardY + 95);

  if (data.teamASource) {
    ctx.fillStyle = "#6ee7b7";
    ctx.font = getCanvasFont(500, 18);
    ctx.fillText(data.teamASource, 60 + cardW / 2, cardY + 145);
  }

  // VS Badge (Center)
  ctx.save();
  ctx.translate(CARD_WIDTH / 2, cardY + cardH / 2);
  ctx.fillStyle = "rgba(245, 158, 11, 0.2)";
  ctx.strokeStyle = "#f59e0b";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, 0, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#fbbf24";
  ctx.font = getCanvasFont(700, 26);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(locale === "en" ? "VS" : "বনাম", 0, 2);
  ctx.restore();

  // Team B Box (Right)
  ctx.fillStyle = "rgba(2, 44, 34, 0.85)";
  ctx.strokeStyle = "rgba(16, 185, 129, 0.4)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  safeRoundRect(ctx, CARD_WIDTH - 60 - cardW, cardY, cardW, cardH, 18);
  ctx.fill();
  ctx.stroke();

  // Team B Name
  ctx.fillStyle = "#ffffff";
  ctx.font = getCanvasFont(700, 36);
  ctx.textAlign = "center";
  ctx.fillText(data.teamBName, CARD_WIDTH - 60 - cardW / 2, cardY + 95);

  if (data.teamBSource) {
    ctx.fillStyle = "#6ee7b7";
    ctx.font = getCanvasFont(500, 18);
    ctx.fillText(data.teamBSource, CARD_WIDTH - 60 - cardW / 2, cardY + 145);
  }

  // Venue & Pitch Details Strip
  ctx.fillStyle = "rgba(6, 78, 59, 0.85)";
  ctx.strokeStyle = "rgba(255, 255, 255, 0.15)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  safeRoundRect(ctx, 60, 455, CARD_WIDTH - 120, 52, 14);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#d1fae5";
  ctx.font = getCanvasFont(600, 18);
  ctx.textAlign = "center";
  ctx.fillText(
    `📍 ${locale === "en" ? "Venue" : "ভেন্যু"}: ${data.groundName}  •  ${data.pitchInfo || (locale === "en" ? "Short-Pitch Knockout Cricket" : "শর্ট-পিচ নকআউট ক্রিকেট")}`,
    CARD_WIDTH / 2,
    481
  );

  // Live Scorecard Promo Strip
  ctx.fillStyle = "#fef08a";
  ctx.font = getCanvasFont(600, 17);
  ctx.textAlign = "center";
  ctx.fillText(locale === "en" ? "Watch live score & ball-by-ball updates: khelaghor.app" : "লাইভ স্কোর ও বল-বাই-বল আপডেট দেখুন: khelaghor.app", CARD_WIDTH / 2, 545);

  drawCardWatermark(ctx, locale);
}

// ============================================================================
// 1B. "আজকের খেলার সূচি" (ONE-PAGE DAY FIXTURE-LIST CARD)
// ============================================================================

/**
 * Client-side renderer for the one-page "আজকের খেলার সূচি" (Day Fixture-List Card)
 * onto a 1200x630 HTML5 Canvas. Supports 1-column layout (<= 5 matches) and
 * 2-column compact grid (6-12 matches) so an entire day's schedule fits on one page.
 */
export async function renderDayFixtureListCardToCanvas(
  canvas: HTMLCanvasElement,
  data: DayFixtureListCardData,
  locale: Locale = "bn"
): Promise<void> {
  await waitForBanglaFonts();

  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Unable to obtain 2D canvas context");
  }

  drawCardBackground(ctx);

  const headerSubtitle = `${data.dateLabel}${data.venue ? ` • ${data.venue}` : ""}`;
  drawCardHeader(ctx, data.tournamentName, headerSubtitle);

  // Hero Banner
  ctx.fillStyle = "rgba(245, 158, 11, 0.18)";
  ctx.strokeStyle = "#f59e0b";
  ctx.lineWidth = 2;
  ctx.beginPath();
  safeRoundRect(ctx, CARD_WIDTH / 2 - 220, 96, 440, 38, 19);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#fef08a";
  ctx.font = getCanvasFont(700, 20);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(
    `📅  ${data.title || "আজকের খেলার সূচি"} (${formatDigits(data.matches.length, locale)}টি ম্যাচ)`,
    CARD_WIDTH / 2,
    115
  );

  const matches = data.matches;
  if (matches.length === 0) {
    ctx.fillStyle = "#a7f3d0";
    ctx.font = getCanvasFont(600, 24);
    ctx.textAlign = "center";
    ctx.fillText("কোনো ম্যাচ পাওয়া যায়নি", CARD_WIDTH / 2, 330);
    drawCardWatermark(ctx, locale);
    return;
  }

  const useTwoColumns = matches.length > 5;
  const visibleMatches = matches.slice(0, 12);
  const startY = 152;

  if (!useTwoColumns) {
    const rowX = 60;
    const rowW = CARD_WIDTH - 120;
    const rowH = 68;
    const gap = 10;

    visibleMatches.forEach((m, idx) => {
      const y = startY + idx * (rowH + gap);

      ctx.fillStyle = "rgba(2, 44, 34, 0.85)";
      ctx.strokeStyle = "rgba(16, 185, 129, 0.35)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      safeRoundRect(ctx, rowX, y, rowW, rowH, 12);
      ctx.fill();
      ctx.stroke();

      // Match No Badge
      ctx.fillStyle = "rgba(245, 158, 11, 0.2)";
      ctx.beginPath();
      safeRoundRect(ctx, rowX + 14, y + 14, 96, 40, 8);
      ctx.fill();

      ctx.fillStyle = "#fbbf24";
      ctx.font = getCanvasFont(700, 16);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`ম্যাচ ${formatDigits(m.matchNo, locale)}`, rowX + 62, y + 34);

      // Teams
      ctx.fillStyle = "#ffffff";
      ctx.font = getCanvasFont(700, 21);
      ctx.textAlign = "left";
      const matchupText = m.isBye
        ? `${m.teamAName} (বাই — সরাসরি পরবর্তী রাউন্ড)`
        : `${m.teamAName}  বনাম  ${m.teamBName}`;
      ctx.fillText(matchupText, rowX + 128, y + 26);

      // Meta line: round, time, ground
      ctx.fillStyle = "#6ee7b7";
      ctx.font = getCanvasFont(500, 14);
      const metaParts = [m.roundName, m.matchTime];
      if (m.groundName) metaParts.push(m.groundName);
      ctx.fillText(metaParts.join(" • "), rowX + 128, y + 50);

      // Status pill on right
      if (m.statusLabel) {
        ctx.fillStyle = "rgba(16, 185, 129, 0.2)";
        ctx.beginPath();
        safeRoundRect(ctx, rowX + rowW - 155, y + 18, 140, 32, 8);
        ctx.fill();

        ctx.fillStyle = "#d1fae5";
        ctx.font = getCanvasFont(600, 14);
        ctx.textAlign = "center";
        ctx.fillText(m.statusLabel, rowX + rowW - 85, y + 34);
      }
    });
  } else {
    const colGap = 20;
    const colW = (CARD_WIDTH - 120 - colGap) / 2;
    const rowH = 58;
    const rowGap = 9;

    visibleMatches.forEach((m, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = 60 + col * (colW + colGap);
      const y = startY + row * (rowH + rowGap);

      ctx.fillStyle = "rgba(2, 44, 34, 0.85)";
      ctx.strokeStyle = "rgba(16, 185, 129, 0.35)";
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      safeRoundRect(ctx, x, y, colW, rowH, 10);
      ctx.fill();
      ctx.stroke();

      // Match No Pill
      ctx.fillStyle = "rgba(245, 158, 11, 0.2)";
      ctx.beginPath();
      safeRoundRect(ctx, x + 10, y + 12, 74, 34, 7);
      ctx.fill();

      ctx.fillStyle = "#fbbf24";
      ctx.font = getCanvasFont(700, 14);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`ম্যাচ ${formatDigits(m.matchNo, locale)}`, x + 47, y + 29);

      // Matchup
      ctx.fillStyle = "#ffffff";
      ctx.font = getCanvasFont(700, 16);
      ctx.textAlign = "left";
      const matchupText = m.isBye
        ? `${m.teamAName} (বাই)`
        : `${m.teamAName} বনাম ${m.teamBName}`;
      ctx.fillText(matchupText, x + 96, y + 22);

      // Time & Ground
      ctx.fillStyle = "#6ee7b7";
      ctx.font = getCanvasFont(500, 13);
      const metaParts = [m.matchTime];
      if (m.groundName) metaParts.push(m.groundName);
      if (m.statusLabel) metaParts.push(m.statusLabel);
      ctx.fillText(metaParts.join(" • "), x + 96, y + 43);
    });
  }

  drawCardWatermark(ctx, locale);
}

// ============================================================================
// 2. "ম্যাচ ফলাফল ও ম্যান অব দ্য ম্যাচ" (RESULT + MOM CARD)
// ============================================================================

/**
 * Client-side renderer for the "ম্যাচ ফলাফল ও ম্যান অব দ্য ম্যাচ" (Result + MoM Card) onto an HTML5 Canvas.
 * Strict Canvas CORS & U18 Privacy: Never draws player photo if isMinor or hidePhotoPublicly is true.
 */
export async function renderResultCardToCanvas(
  canvas: HTMLCanvasElement,
  data: ResultCardData,
  locale: Locale = "bn"
): Promise<void> {
  await waitForBanglaFonts();

  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Unable to obtain 2D canvas context");
  }

  drawCardBackground(ctx);

  const roundBadge = `${data.roundName} • ম্যাচ ${formatDigits(data.matchNo, locale)}`;
  drawCardHeader(ctx, data.tournamentName, roundBadge, locale);

  // Match Time & Venue Bar
  ctx.fillStyle = "#93c5fd";
  ctx.font = getCanvasFont(400, 16);
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(`${data.matchTime} • ${data.groundName}`, 60, 106);

  // Scoreboard Card (Teams vs)
  ctx.fillStyle = "rgba(2, 44, 34, 0.78)";
  ctx.strokeStyle = "rgba(16, 185, 129, 0.35)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  safeRoundRect(ctx, 55, 126, CARD_WIDTH - 110, 155, 16);
  ctx.fill();
  ctx.stroke();

  // Team A
  ctx.fillStyle = "#ffffff";
  ctx.font = getCanvasFont(700, 36);
  ctx.textAlign = "left";
  ctx.fillText(data.teamAName, 90, 182);

  ctx.fillStyle = "#6ee7b7";
  ctx.font = getCanvasFont(600, 26);
  ctx.fillText(data.teamAScore, 90, 228);

  // VS Badge in Center
  ctx.save();
  ctx.translate(CARD_WIDTH / 2, 203);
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
  ctx.fillText(locale === "en" ? "VS" : "বনাম", 0, 1);
  ctx.restore();

  // Team B
  ctx.fillStyle = "#ffffff";
  ctx.font = getCanvasFont(700, 36);
  ctx.textAlign = "right";
  ctx.fillText(data.teamBName, CARD_WIDTH - 90, 182);

  ctx.fillStyle = "#6ee7b7";
  ctx.font = getCanvasFont(600, 26);
  ctx.fillText(data.teamBScore, CARD_WIDTH - 90, 228);

  // Match Result Banner
  ctx.fillStyle = "rgba(16, 185, 129, 0.25)";
  ctx.strokeStyle = "#10b981";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  safeRoundRect(ctx, CARD_WIDTH / 2 - 280, 298, 560, 48, 24);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#ffffff";
  ctx.font = getCanvasFont(700, 24);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(`🏆  ${data.resultText}`, CARD_WIDTH / 2, 322);

  // Man of the Match Section
  const momBoxY = 362;
  const momBoxH = 130;
  ctx.fillStyle = "rgba(6, 78, 59, 0.65)";
  ctx.strokeStyle = "rgba(245, 158, 11, 0.4)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  safeRoundRect(ctx, 55, momBoxY, CARD_WIDTH - 110, momBoxH, 16);
  ctx.fill();
  ctx.stroke();

  // MOM Title Tag
  ctx.fillStyle = "#fbbf24";
  ctx.font = getCanvasFont(700, 20);
  ctx.textAlign = "left";
  ctx.fillText(locale === "en" ? "⭐  Man of the Match" : "⭐  ম্যান অব দ্য ম্যাচ", 85, momBoxY + 30);

  // Avatar Badge (U18 and CORS safe)
  const avatarCenterX = 130;
  const avatarCenterY = momBoxY + 78;
  const avatarRadius = 36;

  await drawPlayerAvatarBadge({
    ctx,
    player: data.momPlayer,
    fallbackName: data.momPlayer?.name || "ম্যান অব দ্য ম্যাচ",
    x: avatarCenterX,
    y: avatarCenterY,
    radius: avatarRadius,
  });

  // MOM Player Details
  const momName = data.momPlayer?.name || "সেরা পারফর্মার";
  ctx.fillStyle = "#ffffff";
  ctx.font = getCanvasFont(700, 28);
  ctx.textAlign = "left";
  ctx.fillText(momName, 185, momBoxY + 70);

  // Khelaghor ID pill
  if (data.momPlayer?.khelaghorId) {
    ctx.font = getCanvasFont(600, 14);
    const idText = data.momPlayer.khelaghorId;
    const idW = ctx.measureText(idText).width + 16;
    const nameW = ctx.measureText(momName).width;

    ctx.fillStyle = "rgba(245, 158, 11, 0.2)";
    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 1;
    ctx.beginPath();
    safeRoundRect(ctx, 195 + nameW, momBoxY + 56, idW, 22, 11);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#fef08a";
    ctx.fillText(idText, 203 + nameW, momBoxY + 68);
  }

  // Performance Stats
  const momStats = data.momPlayer?.statsSummary || "ম্যাচজয়ী অলরাউন্ড পারফরম্যান্স";
  ctx.fillStyle = "#d1fae5";
  ctx.font = getCanvasFont(500, 19);
  ctx.fillText(momStats, 185, momBoxY + 102);

  // Strike Rate / Economy Tag (Right Aligned)
  if (data.momPlayer?.strikeRateOrEco) {
    ctx.fillStyle = "#fef08a";
    ctx.font = getCanvasFont(600, 18);
    ctx.textAlign = "right";
    ctx.fillText(data.momPlayer.strikeRateOrEco, CARD_WIDTH - 85, momBoxY + 78);
  }

  // Bottom Conjuncts Strip / Live Verification
  ctx.fillStyle = "rgba(2, 44, 34, 0.9)";
  ctx.strokeStyle = "rgba(255, 255, 255, 0.15)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  safeRoundRect(ctx, 55, 510, CARD_WIDTH - 110, 52, 12);
  ctx.fill();
  ctx.stroke();

  const conjunctTestString =
    "পরীক্ষিত যুক্তাক্ষর:  ক্রিকেট  •  টুর্নামেন্ট  •  চ্যাম্পিয়ন  •  স্ট্রাইক রেট  •  যুক্তাক্ষর";
  ctx.fillStyle = "#a7f3d0";
  ctx.font = getCanvasFont(600, 17);
  ctx.textAlign = "center";
  ctx.fillText(conjunctTestString, CARD_WIDTH / 2, 536);

  drawCardWatermark(ctx, locale);
}

// ============================================================================
// 3. "চ্যাম্পিয়ন" (TOURNAMENT CHAMPION CARD)
// ============================================================================

/**
 * Client-side renderer for the "চ্যাম্পিয়ন" (Tournament Champion Card) onto an HTML5 Canvas.
 */
export async function renderChampionCardToCanvas(
  canvas: HTMLCanvasElement,
  data: ChampionCardData,
  locale: Locale = "bn"
): Promise<void> {
  await waitForBanglaFonts();

  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Unable to obtain 2D canvas context");
  }

  // Festive Royal Gold & Cricket Emerald Background
  const bgGrad = ctx.createLinearGradient(0, 0, CARD_WIDTH, CARD_HEIGHT);
  bgGrad.addColorStop(0, "#022c22");
  bgGrad.addColorStop(0.35, "#064e3b");
  bgGrad.addColorStop(0.7, "#047857");
  bgGrad.addColorStop(1, "#022c22");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  // Radial Gold Celebration Burst
  const glow = ctx.createRadialGradient(
    CARD_WIDTH / 2,
    180,
    30,
    CARD_WIDTH / 2,
    180,
    550
  );
  glow.addColorStop(0, "rgba(245, 158, 11, 0.35)");
  glow.addColorStop(1, "rgba(2, 44, 34, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  // Double Gold Border
  ctx.save();
  ctx.strokeStyle = "rgba(245, 158, 11, 0.75)";
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  safeRoundRect(ctx, 22, 22, CARD_WIDTH - 44, CARD_HEIGHT - 44, 22);
  ctx.stroke();

  ctx.strokeStyle = "rgba(251, 191, 36, 0.3)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  safeRoundRect(ctx, 32, 32, CARD_WIDTH - 64, CARD_HEIGHT - 64, 18);
  ctx.stroke();
  ctx.restore();

  drawCardHeader(ctx, data.tournamentName, "গ্র্যান্ড ফাইনাল সম্পন্ন");

  // Trophy & Champion Banner
  ctx.fillStyle = "rgba(245, 158, 11, 0.22)";
  ctx.strokeStyle = "#f59e0b";
  ctx.lineWidth = 2;
  ctx.beginPath();
  safeRoundRect(ctx, CARD_WIDTH / 2 - 260, 104, 520, 48, 24);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#fbbf24";
  ctx.font = getCanvasFont(700, 24);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("🏆  টুর্নামেন্ট চ্যাম্পিয়ন  🏆", CARD_WIDTH / 2, 128);

  // Commanding Champion Team Name
  ctx.fillStyle = "#ffffff";
  ctx.font = getCanvasFont(700, 48);
  ctx.textAlign = "center";
  ctx.fillText(data.championTeamName, CARD_WIDTH / 2, 195);

  // Tournament Summary & Runner-up Box
  const summaryBoxY = 245;
  const summaryBoxH = 125;
  ctx.fillStyle = "rgba(2, 44, 34, 0.85)";
  ctx.strokeStyle = "rgba(245, 158, 11, 0.4)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  safeRoundRect(ctx, 55, summaryBoxY, CARD_WIDTH - 110, summaryBoxH, 16);
  ctx.fill();
  ctx.stroke();

  // Left: Runner-up & Final Result
  const runnerUpText = data.runnerUpTeamName
    ? `🥈 রানার-আপ: ${data.runnerUpTeamName}`
    : "সেরা প্রতিদ্বন্দ্বী দলসমূহ";
  ctx.fillStyle = "#fef08a";
  ctx.font = getCanvasFont(700, 24);
  ctx.textAlign = "left";
  ctx.fillText(runnerUpText, 85, summaryBoxY + 45);

  if (data.finalMatchResult) {
    ctx.fillStyle = "#6ee7b7";
    ctx.font = getCanvasFont(600, 20);
    ctx.fillText(`ফাইনাল স্কোর: ${data.finalMatchResult}`, 85, summaryBoxY + 85);
  }

  // Right: Venue, District & Total Teams
  ctx.textAlign = "right";
  const venueText = `📍 ${data.venue || "ভেন্যু"}${data.district ? `, ${data.district}` : ""}`;
  ctx.fillStyle = "#93c5fd";
  ctx.font = getCanvasFont(600, 20);
  ctx.fillText(venueText, CARD_WIDTH - 85, summaryBoxY + 45);

  const teamCountText = `${formatDigits(data.totalTeams || 24, locale)} দলের নকআউট ক্রিকেট টুর্নামেন্ট`;
  ctx.fillStyle = "#a7f3d0";
  ctx.font = getCanvasFont(500, 18);
  ctx.fillText(teamCountText, CARD_WIDTH - 85, summaryBoxY + 85);

  // MVP / Final MoM Spotlight Section (if provided)
  const mvpBoxY = 388;
  const mvpBoxH = 115;
  ctx.fillStyle = "rgba(6, 78, 59, 0.7)";
  ctx.strokeStyle = "rgba(245, 158, 11, 0.4)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  safeRoundRect(ctx, 55, mvpBoxY, CARD_WIDTH - 110, mvpBoxH, 16);
  ctx.fill();
  ctx.stroke();

  if (data.momOrMvpPlayer) {
    const avatarCenterX = 120;
    const avatarCenterY = mvpBoxY + mvpBoxH / 2;
    const avatarRadius = 38;

    await drawPlayerAvatarBadge({
      ctx,
      player: data.momOrMvpPlayer,
      fallbackName: data.momOrMvpPlayer.name,
      x: avatarCenterX,
      y: avatarCenterY,
      radius: avatarRadius,
    });

    const title = data.momOrMvpPlayer.awardTitle || "⭐ ফাইনাল ম্যাচ সেরা";
    ctx.fillStyle = "#fbbf24";
    ctx.font = getCanvasFont(700, 20);
    ctx.textAlign = "left";
    ctx.fillText(title, 180, mvpBoxY + 38);

    ctx.fillStyle = "#ffffff";
    ctx.font = getCanvasFont(700, 26);
    ctx.fillText(data.momOrMvpPlayer.name, 180, mvpBoxY + 74);

    if (data.momOrMvpPlayer.statsSummary) {
      ctx.fillStyle = "#d1fae5";
      ctx.font = getCanvasFont(500, 18);
      ctx.fillText(data.momOrMvpPlayer.statsSummary, 450, mvpBoxY + 74);
    }
  } else {
    // Celebration greeting when individual MVP is not selected
    ctx.fillStyle = "#fbbf24";
    ctx.font = getCanvasFont(700, 22);
    ctx.textAlign = "center";
    ctx.fillText("🌟 তৃণমূল ক্রিকেটের গৌরব ও উৎসব 🌟", CARD_WIDTH / 2, mvpBoxY + 45);

    ctx.fillStyle = "#ffffff";
    ctx.font = getCanvasFont(500, 18);
    ctx.fillText(
      "খেলাঘর ডিজিটাল মঞ্চে চ্যাম্পিয়ন দল ও সকল খেলোয়াড়কে প্রাণঢালা অভিনন্দন!",
      CARD_WIDTH / 2,
      mvpBoxY + 80
    );
  }

  // Bottom Celebration Banner
  ctx.fillStyle = "rgba(2, 44, 34, 0.9)";
  ctx.strokeStyle = "rgba(255, 255, 255, 0.15)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  safeRoundRect(ctx, 55, 518, CARD_WIDTH - 110, 48, 12);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#a7f3d0";
  ctx.font = getCanvasFont(600, 17);
  ctx.textAlign = "center";
  ctx.fillText(
    "🎉 অভিনন্দন চ্যাম্পিয়ন দল!  •  সম্পূর্ণ টুর্নামেন্ট লাইভ আর্কাইভ: khelaghor.app",
    CARD_WIDTH / 2,
    542
  );

  drawCardWatermark(ctx, locale);
}

/**
 * 4. POINTS TABLE & NRR SHARE CARD (TASK P.4)
 * Generates an ink-deep emerald & gold 1200x630 social card for tournament group standings.
 */
export async function renderPointsTableCardToCanvas(
  canvas: HTMLCanvasElement,
  data: PointsTableCardData,
  locale: Locale = "bn"
): Promise<void> {
  await waitForBanglaFonts();

  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Unable to obtain 2D canvas context");
  }

  // 1. Background & Outer Border
  drawCardBackground(ctx);

  // 2. Header
  drawCardHeader(ctx, data.tournamentName, data.groupName || (locale === "en" ? "Points Table" : "পয়েন্টস টেবিল"), locale);

  // 3. Subtitle / Group Badge Banner
  ctx.save();
  ctx.fillStyle = "rgba(16, 185, 129, 0.18)";
  ctx.strokeStyle = "rgba(16, 185, 129, 0.5)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  safeRoundRect(ctx, 55, 96, CARD_WIDTH - 110, 42, 10);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#fbbf24";
  ctx.font = getCanvasFont(700, 20);
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const titleText = data.groupName
    ? `${data.groupName} — পয়েন্টস টেবিল ও নেট রান রেট (NRR)`
    : "পয়েন্টস টেবিল ও নেট রান রেট (NRR)";
  ctx.fillText(titleText, 75, 117);

  ctx.fillStyle = "#a7f3d0";
  ctx.font = getCanvasFont(600, 14);
  ctx.textAlign = "right";
  ctx.fillText("আইসিসি মানদণ্ড", CARD_WIDTH - 75, 117);
  ctx.restore();

  // 4. Table Header
  const tableY = 150;
  const rowHeight = 52;
  const colX = {
    pos: 90,
    team: 160,
    played: 610,
    won: 710,
    lost: 810,
    points: 920,
    nrr: 1080,
  };

  ctx.save();
  ctx.fillStyle = "rgba(2, 44, 34, 0.85)";
  ctx.strokeStyle = "rgba(255, 255, 255, 0.1)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  safeRoundRect(ctx, 55, tableY, CARD_WIDTH - 110, 36, 8);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#94a3b8";
  ctx.font = getCanvasFont(700, 14);
  ctx.textBaseline = "middle";

  ctx.textAlign = "center";
  ctx.fillText("নং", colX.pos, tableY + 18);

  ctx.textAlign = "left";
  ctx.fillText("দল", colX.team, tableY + 18);

  ctx.textAlign = "center";
  ctx.fillText("ম্যাচ", colX.played, tableY + 18);
  ctx.fillText("জয়", colX.won, tableY + 18);
  ctx.fillText("হার", colX.lost, tableY + 18);
  ctx.fillText("পয়েন্ট", colX.points, tableY + 18);

  ctx.textAlign = "right";
  ctx.fillText("NRR", colX.nrr, tableY + 18);
  ctx.restore();

  // 5. Standings Rows (up to 6 teams)
  const displayStandings = data.standings.slice(0, 6);
  displayStandings.forEach((s, idx) => {
    const y = tableY + 44 + idx * rowHeight;
    const isTopTwo = idx < 2;

    ctx.save();
    // Row background
    if (isTopTwo) {
      ctx.fillStyle = "rgba(16, 185, 129, 0.12)";
      ctx.strokeStyle = "rgba(16, 185, 129, 0.4)";
      ctx.lineWidth = 1.5;
    } else {
      ctx.fillStyle = idx % 2 === 0 ? "rgba(255, 255, 255, 0.04)" : "rgba(255, 255, 255, 0.02)";
      ctx.strokeStyle = "rgba(255, 255, 255, 0.06)";
      ctx.lineWidth = 1;
    }

    ctx.beginPath();
    safeRoundRect(ctx, 55, y, CARD_WIDTH - 110, rowHeight - 6, 8);
    ctx.fill();
    ctx.stroke();

    ctx.textBaseline = "middle";
    const rowMidY = y + (rowHeight - 6) / 2;

    // Position / Rank
    ctx.textAlign = "center";
    if (isTopTwo) {
      ctx.fillStyle = "#34d399";
      ctx.font = getCanvasFont(800, 18);
      // Small qualifier dot
      ctx.beginPath();
      ctx.arc(colX.pos - 16, rowMidY, 4, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = "#94a3b8";
      ctx.font = getCanvasFont(700, 16);
    }
    ctx.fillText(formatDigits(s.rank, locale), colX.pos, rowMidY);

    // Team Name
    ctx.textAlign = "left";
    ctx.fillStyle = "#ffffff";
    ctx.font = getCanvasFont(700, 18);
    const maxTeamW = 420;
    let displayName = s.teamName;
    if (ctx.measureText(displayName).width > maxTeamW) {
      while (ctx.measureText(displayName + "…").width > maxTeamW && displayName.length > 0) {
        displayName = displayName.slice(0, -1);
      }
      displayName += "…";
    }
    ctx.fillText(displayName, colX.team, rowMidY);

    // Played, Won, Lost
    ctx.textAlign = "center";
    ctx.font = getCanvasFont(600, 16);

    ctx.fillStyle = "#cbd5e1";
    ctx.fillText(formatDigits(s.played, locale), colX.played, rowMidY);

    ctx.fillStyle = "#34d399";
    ctx.fillText(formatDigits(s.won, locale), colX.won, rowMidY);

    ctx.fillStyle = "#f87171";
    ctx.fillText(formatDigits(s.lost, locale), colX.lost, rowMidY);

    // Points
    ctx.fillStyle = "#fbbf24";
    ctx.font = getCanvasFont(800, 20);
    ctx.fillText(formatDigits(s.points, locale), colX.points, rowMidY);

    // NRR
    ctx.textAlign = "right";
    ctx.font = getCanvasFont(700, 16);
    const isPositive = s.nrr.startsWith("+");
    const isNegative = s.nrr.startsWith("-");
    ctx.fillStyle = isPositive ? "#34d399" : isNegative ? "#f87171" : "#cbd5e1";
    ctx.fillText(s.nrr, colX.nrr, rowMidY);

    ctx.restore();
  });

  // 6. Qualification Bottom Note
  const footerNoteY = 525;
  ctx.save();
  ctx.fillStyle = "rgba(2, 44, 34, 0.75)";
  ctx.strokeStyle = "rgba(255, 255, 255, 0.1)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  safeRoundRect(ctx, 55, footerNoteY, CARD_WIDTH - 110, 42, 10);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#a7f3d0";
  ctx.font = getCanvasFont(600, 15);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(
    "★ সবুজ চিহ্নিত শীর্ষ ২ দল সেমিফাইনালে উত্তীর্ণ হবে  •  সম্পূর্ণ লাইভ আপডেট: khelaghor.app",
    CARD_WIDTH / 2,
    footerNoteY + 21
  );
  ctx.restore();

  drawCardWatermark(ctx, locale);
}

// ============================================================================
// 5. "অফিসিয়াল প্লেয়ার কার্ড" (OFFICIAL BANGLA PLAYER CARD - TASK 5.3)
// ============================================================================

export function formatPlayingRoleBn(role?: string | null): string {
  if (!role) return "অলরাউন্ডার";
  const map: Record<string, string> = {
    ALL_ROUNDER: "অলরাউন্ডার",
    BATTER: "ব্যাটার",
    BOWLER: "বোলার",
    WICKET_KEEPER: "উইকেট-কিপার",
    CAPTAIN: "অধিনায়ক",
  };
  return map[role] || role;
}

export function formatBattingStyleBn(style?: string | null): string | null {
  if (!style) return null;
  const map: Record<string, string> = {
    RIGHT_HAND: "ডানহাতি ব্যাটিং",
    LEFT_HAND: "বাঁহাতি ব্যাটিং",
  };
  return map[style] || style;
}

export function formatBowlingStyleBn(style?: string | null): string | null {
  if (!style) return null;
  const map: Record<string, string> = {
    FAST: "পেস বোলিং",
    MEDIUM: "মিডিয়াম পেস",
    SPIN: "স্পিন বোলিং",
    UNDERARM: "আন্ডারআর্ম বোলিং",
    RIGHT_ARM_FAST: "ডানহাতি পেসার",
    LEFT_ARM_SPIN: "বাঁহাতি স্পিনার",
  };
  return map[style] || style;
}

/**
 * Client-side renderer for the "অফিসিয়াল প্লেয়ার কার্ড" (Official Bangla Player Card) onto an HTML5 Canvas.
 * Crisp, social-ready 1200x630 format using Hind Siliguri and toBengaliDigits.
 * Child Protection Guard: Strictly suppresses/masks photo if isMinor === true or hidePhotoPublicly === true,
 * rendering a stylized emerald & gold vector shield + initials fallback instead.
 */
export async function renderPlayerCardToCanvas(
  canvas: HTMLCanvasElement,
  data: PlayerOfficialCardData,
  locale: Locale = "bn"
): Promise<void> {
  await waitForBanglaFonts();

  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Unable to obtain 2D canvas context");
  }

  // 1. Royal Gold & Deep Cricket Emerald Background
  const bgGrad = ctx.createLinearGradient(0, 0, CARD_WIDTH, CARD_HEIGHT);
  bgGrad.addColorStop(0, "#022c22");
  bgGrad.addColorStop(0.35, "#064e3b");
  bgGrad.addColorStop(0.75, "#047857");
  bgGrad.addColorStop(1, "#022c22");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  // 2. Radial Golden Aura behind Avatar
  const avatarGlow = ctx.createRadialGradient(220, 265, 30, 220, 265, 320);
  avatarGlow.addColorStop(0, "rgba(245, 158, 11, 0.28)");
  avatarGlow.addColorStop(1, "rgba(2, 44, 34, 0)");
  ctx.fillStyle = avatarGlow;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  // 3. Subtle Emerald Glow in Right Content Area
  const infoGlow = ctx.createRadialGradient(900, 160, 40, 900, 160, 420);
  infoGlow.addColorStop(0, "rgba(16, 185, 129, 0.18)");
  infoGlow.addColorStop(1, "rgba(2, 44, 34, 0)");
  ctx.fillStyle = infoGlow;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  // 4. Double Gold Border
  ctx.save();
  ctx.strokeStyle = "rgba(245, 158, 11, 0.65)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  safeRoundRect(ctx, 22, 22, CARD_WIDTH - 44, CARD_HEIGHT - 44, 22);
  ctx.stroke();

  ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  safeRoundRect(ctx, 32, 32, CARD_WIDTH - 64, CARD_HEIGHT - 64, 18);
  ctx.stroke();
  ctx.restore();

  // 5. Header
  const headerTournament = data.tournamentName || "খেলাঘর ডিজিটাল টুর্নামেন্ট";
  const headerBadge = data.badgeText || "অফিসিয়াল প্লেয়ার কার্ড";
  drawCardHeader(ctx, headerTournament, headerBadge);

  // 6. Left Column: Avatar, Khelaghor ID & Jersey / Location
  const avatarCenterX = 220;
  const avatarCenterY = 265;
  const avatarRadius = 85;

  await drawPlayerAvatarBadge({
    ctx,
    player: {
      name: data.playerName,
      khelaghorId: data.khelaghorId,
      photoUrl: data.photoUrl,
      isMinor: data.isMinor,
      hidePhotoPublicly: data.hidePhotoPublicly,
    },
    fallbackName: data.playerName,
    x: avatarCenterX,
    y: avatarCenterY,
    radius: avatarRadius,
  });

  // Khelaghor ID Badge (Permanent Typable ID, e.g. "KG-1042K")
  const idBoxW = 260;
  const idBoxH = 44;
  const idBoxX = avatarCenterX - idBoxW / 2;
  const idBoxY = 380;

  ctx.fillStyle = "rgba(2, 44, 34, 0.95)";
  ctx.strokeStyle = "#f59e0b";
  ctx.lineWidth = 2;
  ctx.beginPath();
  safeRoundRect(ctx, idBoxX, idBoxY, idBoxW, idBoxH, 22);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#fef08a";
  ctx.font = getCanvasFont(800, 20);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(`🆔 ${data.khelaghorId}`, avatarCenterX, idBoxY + idBoxH / 2);

  // Jersey Number or Verified Player Tag
  const jerseyY = 436;
  const jerseyW = 240;
  const jerseyX = avatarCenterX - jerseyW / 2;
  const jerseyH = 34;

  ctx.fillStyle = "rgba(16, 185, 129, 0.2)";
  ctx.strokeStyle = "#10b981";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  safeRoundRect(ctx, jerseyX, jerseyY, jerseyW, jerseyH, 17);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#a7f3d0";
  ctx.font = getCanvasFont(700, 16);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  if (data.jerseyNo !== null && data.jerseyNo !== undefined && String(data.jerseyNo).trim() !== "") {
    ctx.fillText(`জার্সি #${formatDigits(data.jerseyNo, locale)}`, avatarCenterX, jerseyY + jerseyH / 2);
  } else {
    ctx.fillText("ভেরিফাইড প্লেয়ার পাসপোর্ট", avatarCenterX, jerseyY + jerseyH / 2);
  }

  // Location / Area (if available)
  const locationText = data.area || data.district;
  if (locationText) {
    const locY = 482;
    const locW = 260;
    const locX = avatarCenterX - locW / 2;
    const locH = 30;

    ctx.fillStyle = "rgba(6, 78, 59, 0.6)";
    ctx.strokeStyle = "rgba(255, 255, 255, 0.15)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    safeRoundRect(ctx, locX, locY, locW, locH, 15);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#93c5fd";
    ctx.font = getCanvasFont(600, 14);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`📍 ${locationText}`, avatarCenterX, locY + locH / 2);
  }

  // 7. Right Column: Player Name, Team, Role, Styles, and Stats Grid
  const contentLeftX = 390;
  const maxContentW = 750;

  // Player Name (Bold, 42px)
  ctx.fillStyle = "#ffffff";
  ctx.font = getCanvasFont(800, 42);
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";

  let displayName = data.playerName.trim();
  if (ctx.measureText(displayName).width > maxContentW) {
    while (ctx.measureText(displayName + "…").width > maxContentW && displayName.length > 0) {
      displayName = displayName.slice(0, -1);
    }
    displayName += "…";
  }
  ctx.fillText(displayName, contentLeftX, 145);

  // Team & Tournament Sub-Headline
  ctx.fillStyle = "#6ee7b7";
  ctx.font = getCanvasFont(600, 22);
  const teamSub = data.teamName
    ? `🏏 ${data.teamName}${data.tournamentName ? ` • ${data.tournamentName}` : ""}`
    : `🏏 স্বতন্ত্র খেলোয়াড় • ${headerTournament}`;

  let displayTeam = teamSub;
  if (ctx.measureText(displayTeam).width > maxContentW) {
    while (ctx.measureText(displayTeam + "…").width > maxContentW && displayTeam.length > 0) {
      displayTeam = displayTeam.slice(0, -1);
    }
    displayTeam += "…";
  }
  ctx.fillText(displayTeam, contentLeftX, 190);

  // Playing Role & Style Box
  const roleBoxY = 220;
  const roleBoxH = 105;
  ctx.fillStyle = "rgba(2, 44, 34, 0.85)";
  ctx.strokeStyle = "rgba(16, 185, 129, 0.45)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  safeRoundRect(ctx, contentLeftX, roleBoxY, maxContentW, roleBoxH, 16);
  ctx.fill();
  ctx.stroke();

  // Role Pill
  const roleBn = formatPlayingRoleBn(data.playingRole);
  ctx.font = getCanvasFont(700, 18);
  const rolePillW = ctx.measureText(`⭐ ${roleBn}`).width + 32;

  ctx.fillStyle = "rgba(245, 158, 11, 0.22)";
  ctx.strokeStyle = "#f59e0b";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  safeRoundRect(ctx, contentLeftX + 20, roleBoxY + 16, rolePillW, 36, 18);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#fbbf24";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(`⭐ ${roleBn}`, contentLeftX + 20 + rolePillW / 2, roleBoxY + 34);

  // Batting & Bowling Style
  const battingBn = formatBattingStyleBn(data.battingStyle);
  const bowlingBn = formatBowlingStyleBn(data.bowlingStyle);
  const stylesText =
    battingBn && bowlingBn
      ? `🏏 ${battingBn}    •    ⚡ ${bowlingBn}`
      : battingBn
      ? `🏏 ${battingBn}`
      : bowlingBn
      ? `⚡ ${bowlingBn}`
      : "🏏 তৃণমূল ক্রিকেটের গর্বিত খেলোয়াড়";

  ctx.fillStyle = "#d1fae5";
  ctx.font = getCanvasFont(600, 17);
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(stylesText, contentLeftX + 20, roleBoxY + 76);

  // 8. Stats / Career Showcase Section
  const statsBoxY = 340;
  const statsBoxH = 175;

  ctx.fillStyle = "rgba(6, 78, 59, 0.65)";
  ctx.strokeStyle = "rgba(245, 158, 11, 0.35)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  safeRoundRect(ctx, contentLeftX, statsBoxY, maxContentW, statsBoxH, 16);
  ctx.fill();
  ctx.stroke();

  // Stats Box Title
  ctx.fillStyle = "#fef08a";
  ctx.font = getCanvasFont(700, 18);
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("📊 ক্যারিয়ার ও টুর্নামেন্ট রেকর্ড (Player Stats)", contentLeftX + 25, statsBoxY + 30);

  if (data.stats) {
    // 5 Columns: Matches, Runs, Wickets, High Score, MoM
    const statCols = [
      { label: "ম্যাচ", value: formatDigits(data.stats.matches ?? 0, locale) },
      { label: "মোট রান", value: formatDigits(data.stats.runs ?? 0, locale) },
      { label: "উইকেট", value: formatDigits(data.stats.wickets ?? 0, locale) },
      {
        label: "সেরা স্কোর",
        value:
          data.stats.highScore !== undefined && data.stats.highScore !== null
            ? formatDigits(data.stats.highScore, locale)
            : "-",
      },
      {
        label: "ম্যাচ সেরা",
        value: formatDigits(data.stats.momCount ?? 0, locale),
        highlight: true,
      },
    ];

    const colWidth = maxContentW / statCols.length;
    statCols.forEach((col, i) => {
      const colCenterX = contentLeftX + colWidth * i + colWidth / 2;

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      // Big numeral
      ctx.fillStyle = col.highlight ? "#fbbf24" : "#ffffff";
      ctx.font = getCanvasFont(800, 28);
      ctx.fillText(col.value, colCenterX, statsBoxY + 84);

      // Label
      ctx.fillStyle = col.highlight ? "#fde68a" : "#94a3b8";
      ctx.font = getCanvasFont(600, 14);
      ctx.fillText(col.label, colCenterX, statsBoxY + 124);
    });
  } else {
    // Fresh Registration / Onboarding Welcome State
    const onboardingCols = [
      { label: "নিবন্ধন", value: "নিশ্চিত" },
      { label: "স্কোয়াড", value: "অন্তর্ভুক্ত" },
      { label: "প্লেয়ার রোল", value: roleBn },
      { label: "পাসপোর্ট", value: "সক্রিয়", highlight: true },
    ];

    const colWidth = maxContentW / onboardingCols.length;
    onboardingCols.forEach((col, i) => {
      const colCenterX = contentLeftX + colWidth * i + colWidth / 2;

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      ctx.fillStyle = col.highlight ? "#fbbf24" : "#34d399";
      ctx.font = getCanvasFont(800, 22);
      ctx.fillText(col.value, colCenterX, statsBoxY + 82);

      ctx.fillStyle = "#94a3b8";
      ctx.font = getCanvasFont(600, 14);
      ctx.fillText(col.label, colCenterX, statsBoxY + 116);
    });

    ctx.fillStyle = "#a7f3d0";
    ctx.font = getCanvasFont(500, 14);
    ctx.textAlign = "center";
    ctx.fillText(
      "✨ ম্যাচ খেলার সাথে সাথে মোট রান, উইকেট ও ম্যাচ সেরা রেকর্ড কার্ডে স্বয়ংক্রিয়ভাবে যুক্ত হবে।",
      contentLeftX + maxContentW / 2,
      statsBoxY + 148
    );
  }

  // 9. Bottom Watermark Strip
  drawCardWatermark(ctx, locale);
}

// ============================================================================
// BACKWARD COMPATIBLE WRAPPER (TASK 1.5)
// ============================================================================

/**
 * Backward-compatible renderer mapping legacy BanglaCardData to renderResultCardToCanvas.
 */
export async function renderBanglaCardToCanvas(
  canvas: HTMLCanvasElement,
  data: BanglaCardData = DEFAULT_CARD_DATA
): Promise<void> {
  const resultData: ResultCardData = {
    tournamentName: data.tournamentName,
    roundName: data.roundName,
    matchNo: data.matchNo,
    matchTime: data.matchTime,
    groundName: data.groundName,
    teamAName: data.teamAName,
    teamAScore: data.teamAScore,
    teamBName: data.teamBName,
    teamBScore: data.teamBScore,
    resultText: data.resultText,
    momPlayer: {
      name: data.momPlayerName,
      statsSummary: data.momStats,
      strikeRateOrEco: data.strikeRateText,
    },
  };

  await renderResultCardToCanvas(canvas, resultData);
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

/**
 * Client-side 1-tap download trigger for WebP blob.
 */
export function downloadWebpBlob(blob: Blob, filename: string): void {
  if (typeof window === "undefined") return;
  const safeFilename = filename.endsWith(".webp") ? filename : `${filename}.webp`;
  if (window.KhelaghorAndroid) {
    void saveBlobToAndroid(blob, safeFilename).then((saved) => {
      if (!saved) downloadWebpInBrowser(blob, safeFilename);
    }).catch(() => downloadWebpInBrowser(blob, safeFilename));
    return;
  }
  downloadWebpInBrowser(blob, safeFilename);
}

function downloadWebpInBrowser(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
