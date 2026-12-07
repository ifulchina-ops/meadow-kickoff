// Meadow Kickoff — the seeded random source every AI decision and shot error draws from.
// A match built from the same seed always unfolds the same way, which is what lets the
// screenshot scenes and the headless tests replay a game frame for frame.

/** Build a mulberry32 generator from a 32-bit seed. */
export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  return {
    /** Next float in [0, 1). */
    next() {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    /** Next float in [min, max). */
    range(min, max) {
      return min + this.next() * (max - min);
    },
    /** Next integer in [min, max], both ends included. */
    int(min, max) {
      return min + Math.floor(this.next() * (max - min + 1));
    },
    /** True with the given probability. */
    chance(probability) {
      return this.next() < probability;
    },
    /** A random element of a non-empty list. */
    pick(list) {
      return list[Math.floor(this.next() * list.length)];
    },
    /** A signed error in [-spread, spread], triangular so big errors stay rare. */
    error(spread) {
      return (this.next() + this.next() - 1) * spread;
    },
  };
}

/** Read an integer seed from a query string value, falling back when it is absent or junk. */
export function seedFromQuery(value, fallback) {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}
