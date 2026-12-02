// Seeded RNG (mulberry32) so staged screenshots and AI are reproducible.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Small helpers that take an rng explicitly, so call order stays deterministic.
export function randRange(rng, lo, hi) {
  return lo + rng() * (hi - lo);
}
export function randPick(rng, arr) {
  return arr[Math.floor(rng() * arr.length) % arr.length];
}
