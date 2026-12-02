// Copperline Ridge circuit: a closed centerline spline, checkpoints,
// boost pads and seeded scenery. Pure geometry — no DOM, no drawing.
import { TRACK_HALF_WIDTH, TRACK_RUNOFF, SAMPLE_STEP, BOOST_FRACTIONS } from './config.js';
import { mulberry32, randRange } from './random.js';

// Hand-drawn control points for the ridge loop. The shape: a long start
// straight, a climbing right-hander, a tight hairpin at the north ridge,
// a sweeping descent, a fast S-bend, and a final corner back onto the
// straight. Coordinates are world units; the loop runs clockwise.
export const CONTROL_POINTS = [
  [300, 900], // start/finish straight, heading east
  [700, 880],
  [1080, 820],
  [1420, 700], // climb right-hander
  [1680, 520],
  [1820, 300], // ridge approach
  [1780, 120], // north hairpin (tight)
  [1520, 60],
  [1220, 140], // ridge crest sweep
  [980, 260],
  [820, 480], // descent left
  [900, 720],
  [1080, 900], // S-bend right
  [980, 1120],
  [700, 1240], // south sweeper
  [420, 1180],
  [190, 930], // tight final corner onto the straight
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Sample the closed spline into evenly spaced points.
export function buildCenterline(points, step) {
  const n = points.length;
  const raw = [];
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    const segs = 24;
    for (let k = 0; k < segs; k++) raw.push(catmullRom(p0, p1, p2, p3, k / segs));
  }
  // Resample to even spacing by walking the polyline.
  const out = [raw[0]];
  let acc = 0;
  for (let i = 1; i <= raw.length; i++) {
    const a = raw[i - 1];
    const b = raw[i % raw.length];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const d = Math.hypot(dx, dy);
    acc += d;
    while (acc >= step) {
      acc -= step;
      const t = 1 - acc / d;
      out.push([a[0] + dx * t, a[1] + dy * t]);
    }
  }
  return out;
}

export function buildTrack(seed) {
  const pts = buildCenterline(CONTROL_POINTS, SAMPLE_STEP);
  const count = pts.length;
  const cum = new Float64Array(count + 1);
  for (let i = 1; i <= count; i++) {
    const a = pts[i - 1];
    const b = pts[i % count];
    cum[i] = cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  const length = cum[count];

  // Curvature at each sample, for AI braking and corner markers.
  const curvature = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    const a = pts[(i - 3 + count) % count];
    const b = pts[(i + 3) % count];
    const angA = Math.atan2(pts[(i + 1) % count][1] - pts[(i - 1 + count) % count][1], pts[(i + 1) % count][0] - pts[(i - 1 + count) % count][0]);
    const angB = Math.atan2(b[1] - a[1], b[0] - a[0]);
    let d = angB - angA;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    curvature[i] = Math.abs(d) / (6 * SAMPLE_STEP);
  }

  // 8 checkpoints per lap (start line is checkpoint 0).
  const checkpoints = [];
  for (let k = 0; k < 8; k++) checkpoints.push((k * length) / 8);

  // The start/finish line sits 300 units along the lap, on the long
  // straight — NOT at the spline's first sample, which is still in the
  // final corner's exit. The grid forms up behind it on the straight, so
  // a driver holding the throttle reaches the first bend on the asphalt.
  const startS = 300;

  // Boost pads: a short stretch of track at each fraction of the lap,
  // measured from the start line.
  const boosts = BOOST_FRACTIONS.map((f) => ({
    s: (startS + f * length) % length,
    len: 46,
  }));

  // Scenery: trees and rocks scattered by seed, kept clear of the asphalt.
  const rng = mulberry32(seed ^ 0x5eed);
  const trees = [];
  const rocks = [];
  // Tight world bounds from the actual centerline, with a margin for runoff
  // and scenery. The minimap uses these too, so the track fills its box.
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    if (p[0] < minX) minX = p[0];
    if (p[0] > maxX) maxX = p[0];
    if (p[1] < minY) minY = p[1];
    if (p[1] > maxY) maxY = p[1];
  }
  const bounds = { minX: minX - 220, minY: minY - 220, maxX: maxX + 220, maxY: maxY + 220 };
  let guard = 0;
  while (trees.length < 240 && guard++ < 4000) {
    const x = randRange(rng, bounds.minX, bounds.maxX);
    const y = randRange(rng, bounds.minY, bounds.maxY);
    const near = nearestIndex(pts, cum, x, y, 0);
    const d = Math.hypot(x - pts[near][0], y - pts[near][1]);
    if (d < TRACK_HALF_WIDTH + TRACK_RUNOFF + 26) continue;
    trees.push({ x, y, r: randRange(rng, 9, 17), shade: rng() });
  }
  guard = 0;
  while (rocks.length < 90 && guard++ < 3000) {
    const x = randRange(rng, bounds.minX, bounds.maxX);
    const y = randRange(rng, bounds.minY, bounds.maxY);
    const near = nearestIndex(pts, cum, x, y, 0);
    const d = Math.hypot(x - pts[near][0], y - pts[near][1]);
    if (d < TRACK_HALF_WIDTH + TRACK_RUNOFF + 14) continue;
    rocks.push({ x, y, r: randRange(rng, 6, 15), rot: randRange(rng, 0, Math.PI) });
  }

  return { pts, cum, count, length, curvature, checkpoints, boosts, trees, rocks, bounds, startS };
}

// Brute-force nearest sample (used for scenery gen and as a fallback).
export function nearestIndex(pts, cum, x, y, hint) {
  const n = pts.length;
  // Local search around the hint first: cars move continuously.
  if (hint >= 0 && hint < n) {
    let best = hint;
    let bestD = Infinity;
    for (let k = -60; k <= 60; k++) {
      const i = (hint + k + n) % n;
      const dx = x - pts[i][0];
      const dy = y - pts[i][1];
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = i; }
    }
    // If the local window found something close, trust it.
    if (bestD < 120 * 120) return best;
  }
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < n; i += 2) {
    const dx = x - pts[i][0];
    const dy = y - pts[i][1];
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}

// Track distance (s) of sample index i.
export function sampleS(track, i) {
  return track.cum[((i % track.count) + track.count) % track.count];
}

// Position + tangent at distance s along the lap (s wraps).
export function pointAt(track, s) {
  const L = track.length;
  s = ((s % L) + L) % L;
  // Binary search the cumulative table.
  let lo = 0;
  let hi = track.count;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (track.cum[mid] < s) lo = mid + 1;
    else hi = mid;
  }
  const i = Math.max(1, lo);
  const s0 = track.cum[i - 1];
  const s1 = track.cum[i];
  const t = s1 > s0 ? (s - s0) / (s1 - s0) : 0;
  const a = track.pts[i - 1];
  const b = track.pts[i % track.count];
  const x = a[0] + (b[0] - a[0]) * t;
  const y = a[1] + (b[1] - a[1]) * t;
  const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
  return { x, y, ang };
}

// Distance from (x,y) to the centerline, plus the nearest sample index.
export function trackDistance(track, x, y, hint) {
  const i = nearestIndex(track.pts, track.cum, x, y, hint);
  const p = track.pts[i];
  return { dist: Math.hypot(x - p[0], y - p[1]), index: i, s: track.cum[i] };
}

export function isOffTrack(track, x, y, hint) {
  const d = trackDistance(track, x, y, hint);
  return { ...d, off: d.dist > TRACK_HALF_WIDTH, beyondWall: d.dist > TRACK_HALF_WIDTH + TRACK_RUNOFF };
}
