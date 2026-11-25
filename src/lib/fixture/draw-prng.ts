/**
 * Deterministic PRNG generator (Mulberry32) initialized by string seed.
 * Produces deterministic pseudo-random floats in [0, 1) for reproducible lottery draws.
 */
export function createPrng(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return function () {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

/**
 * In-place Fisher-Yates shuffle with optional deterministic PRNG.
 */
export function shuffleArray<T>(array: T[], rng?: () => number): T[] {
  const getRandom = rng || Math.random;
  const result = [...array];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(getRandom() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Generates an auditable, human-readable lottery draw seed.
 */
export function generateDrawSeed(roundNumber: number): string {
  const ts = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `DRAW-R${roundNumber}-${ts}-${rand}`;
}
