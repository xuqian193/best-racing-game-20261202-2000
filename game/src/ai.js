// AI rivals: follow a per-driver racing line, brake for curvature ahead,
// overtake by picking the open side, and rubber-band gently to the player.
import { pointAt } from './track.js';
import { CAR } from './config.js';

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

// Lateral offset of a driver's racing line at track distance s.
// Each driver hugs a slightly different line and wobbles a little, so the
// field never looks like a train on rails.
function lineOffset(driver, s, t) {
  const base = driver.lineBias || 0;
  const wob = Math.sin(s * 0.004 + driver.wobblePhase) * 9;
  return base + wob;
}

// Speed the driver is willing to carry through curvature k (1/units).
function cornerSpeed(k) {
  if (k < 0.00012) return CAR.maxSpeed;
  const v = Math.sqrt(2.6 / k);
  return Math.max(150, Math.min(CAR.maxSpeed, v));
}

export function aiControl(car, race, dt) {
  const track = race.track;
  const L = track.length;
  const driver = car.driver;
  const lookAhead = 26 + Math.abs(car.speed) * 0.55;

  // Target point: ahead on the line, with the driver's lateral offset.
  const ahead = pointAt(track, car.s + lookAhead);
  const off = lineOffset(driver, car.s + lookAhead, race.time);
  const tx = ahead.x + Math.cos(ahead.ang + Math.PI / 2) * off;
  const ty = ahead.y + Math.sin(ahead.ang + Math.PI / 2) * off;
  const desired = Math.atan2(ty - car.y, tx - car.x);
  let steer = angleDiff(desired, car.angle) * 1.9;

  // Overtaking: if a slower car is close ahead, swing to the open side.
  const rival = nearestAheadCar(car, race);
  if (rival && rival.gap < 70 && rival.speed < car.speed + 20) {
    const side = rival.lateral > 0 ? -1 : 1;
    steer += side * 0.55;
  }

  steer = Math.max(-1, Math.min(1, steer));

  // Target speed from the worst curvature in the look-ahead window.
  let worstK = 0;
  for (let d = 20; d < lookAhead + 60; d += 30) {
    const idx = Math.floor(((car.s + d) % L) / 8) % track.count;
    worstK = Math.max(worstK, track.curvature[idx]);
  }
  let target = cornerSpeed(worstK) * driver.skill;

  // Rubber band: keep the field close, but gently and fairly.
  const player = race.cars[0];
  if (player && car !== player) {
    const gap = player.u - car.u; // positive: player ahead
    if (gap > 260) target *= 1.045;
    else if (gap < -260) target *= 0.965;
  }

  // Handbrake for the hairpin when arriving far too fast.
  const handbrake = worstK > 0.0016 && car.speed > target * 1.35;

  const up = car.speed < target;
  const down = car.speed > target * 1.06;
  return { up, down, left: steer < -0.08, right: steer > 0.08, steer, handbrake };
}

// Find the closest car ahead of `car` on the same stretch of track.
function nearestAheadCar(car, race) {
  let best = null;
  let bestGap = Infinity;
  for (const other of race.cars) {
    if (other === car || other.finished) continue;
    let gap = other.u - car.u;
    if (gap <= 0 || gap > 220) continue;
    if (gap < bestGap) {
      bestGap = gap;
      best = other;
    }
  }
  if (!best) return null;
  // Lateral position of the rival relative to the centerline, seen from car.
  const p = pointAt(race.track, best.s);
  const dx = best.x - p.x;
  const dy = best.y - p.y;
  const lateral = dx * Math.cos(p.ang + Math.PI / 2) + dy * Math.sin(p.ang + Math.PI / 2);
  return { gap: bestGap, speed: best.speed, lateral };
}
