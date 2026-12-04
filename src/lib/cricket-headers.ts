export const CRICKET_HEADER_IMAGES = [
  "/images/cricket-headers/01_cricket_cover_drive.jpg",
  "/images/cricket-headers/02_fast_bowler_release.jpg",
  "/images/cricket-headers/03_wicketkeeper_diving_catch.jpg",
  "/images/cricket-headers/04_bowled_stumps_flying.jpg",
  "/images/cricket-headers/05_cricket_pull_shot.jpg",
  "/images/cricket-headers/06_spin_bowling_close_fielders.jpg",
  "/images/cricket-headers/07_boundary_diving_save.jpg",
] as const;

/**
 * Deterministically picks a cricket header image based on the current pathname
 * so each page gets a distinct image without React hydration mismatches.
 */
export function getCricketHeaderForPath(pathname: string): string {
  let hash = 0;
  for (let i = 0; i < pathname.length; i++) {
    hash = (hash * 31 + pathname.charCodeAt(i)) >>> 0;
  }
  return CRICKET_HEADER_IMAGES[hash % CRICKET_HEADER_IMAGES.length];
}

/**
 * Picks a random cricket header image (for client-side canvas cards).
 */
export function getRandomCricketHeader(): string {
  const idx = Math.floor(Math.random() * CRICKET_HEADER_IMAGES.length);
  return CRICKET_HEADER_IMAGES[idx];
}
