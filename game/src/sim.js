// Pure race simulation: physics, laps, checkpoints, positions, boost.
// No DOM, no canvas, no audio — node can run this headlessly for tests.
import { CAR, TOTAL_LAPS, DRIVERS, NUM_CARS, TRACK_HALF_WIDTH, TRACK_RUNOFF, KMH_PER_UNIT } from './config.js';
import { buildTrack, pointAt, trackDistance } from './track.js';
import { mulberry32, randRange } from './random.js';
import { aiControl } from './ai.js';

export function kmh(speed) {
  return Math.round(Math.abs(speed) * KMH_PER_UNIT);
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function wrapAngle(a) {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

export function createRace(seed) {
  const track = buildTrack(seed);
  const rng = mulberry32(seed ^ 0x9ac3);
  const cars = [];
  const L = track.length;
  for (let i = 0; i < NUM_CARS; i++) {
    const driver = DRIVERS[i];
    // Grid: two columns behind the start line, player at the back (P8)
    // so the race is a fight forward. Rows spaced 46 units back.
    const row = 3 - Math.floor(i / 2);
    const col = i % 2 === 0 ? -1 : 1;
    // Stagger the grid: the left column sits 2 units further back, so the
    // player (left column, back row) is cleanly P8, not tied with MARA.
    // Grid forms up behind the start line (track.startS), on the straight.
    const s = track.startS - 40 - row * 46 - (col < 0 ? 2 : 0);
    const p = pointAt(track, s);
    const lat = col * 24;
    const x = p.x + Math.cos(p.ang + Math.PI / 2) * lat;
    const y = p.y + Math.sin(p.ang + Math.PI / 2) * lat;
    cars.push({
      index: i,
      driver: { ...driver, lineBias: randRange(rng, -22, 22), wobblePhase: randRange(rng, 0, Math.PI * 2) },
      x, y, angle: p.ang, speed: 0, slide: 0,
      s, u: s - track.startS, // unwrapped progress; start line is u = 0
      hint: Math.floor(s / 8) % track.count,
      lap: 1, lapTimes: [], lapStart: 0, bestLap: null, lastLap: null,
      finished: false, finishTime: null, finishSpeed: null, pos: i + 1,
      wrongWay: false, wrongWayTime: 0,
      offTrack: false, beyondWall: false, scrape: false, skid: false,
      boostTimer: 0, boostCooldown: 0, boosting: false,
      drift: false, ai: i !== 0,
    });
  }
  // Grid positions: furthest forward on the grid is P1, player starts P8.
  const gridOrder = [...cars].sort((a, b) => b.u - a.u);
  gridOrder.forEach((c, i) => { c.pos = i + 1; });
  // Player starts last; rivals ahead of them on the grid.
  return {
    seed, track, cars, time: 0, raceTime: 0,
    phase: 'countdown', countdownT: 0, countdownStage: 3,
    results: null, finishedCount: 0,
    message: null, messageT: 0,
    finalLapAnnounced: false,
  };
}

export function showMessage(race, text, dur) {
  race.message = text;
  race.messageT = dur || 2.2;
}

function stepCar(race, car, ctrl, dt) {
  const track = race.track;
  const L = track.length;
  const steerIn = ctrl.steer !== undefined ? ctrl.steer : (ctrl.right ? 1 : 0) - (ctrl.left ? 1 : 0);

  // Steering authority grows with speed, then fades at very high speed.
  const spd = Math.abs(car.speed);
  const authority = clamp(spd / 130, 0, 1) * (1 / (1 + spd / 760));
  let steerRate = CAR.steerRate * authority;
  if (ctrl.handbrake) steerRate *= 1.55;
  car.angle = wrapAngle(car.angle + steerIn * steerRate * dt * Math.sign(car.speed || 1));

  // Longitudinal forces.
  let maxFwd = CAR.maxSpeed;
  if (car.boostTimer > 0) maxFwd = CAR.boostMax;
  if (ctrl.up && car.speed < maxFwd) {
    car.speed += CAR.accel * dt * (car.boostTimer > 0 ? 1.5 : 1);
  }
  if (ctrl.down) {
    if (car.speed > 8) car.speed -= CAR.brake * dt;
    else car.speed -= CAR.reverseAccel * dt; // reverse
  }
  if (!ctrl.up && !ctrl.down) car.speed -= car.speed * 0.12 * dt;
  // Drag and runoff drag.
  car.speed -= car.speed * CAR.drag * dt;
  if (car.offTrack) {
    car.speed -= car.speed * CAR.offTrackDrag * dt;
    if (car.speed > CAR.offTrackMax) car.speed -= (car.speed - CAR.offTrackMax) * 4 * dt;
  }
  car.speed = clamp(car.speed, -CAR.maxReverse, CAR.boostMax);

  // Handbrake drift: bleed speed, keep sliding.
  car.drift = false;
  if (ctrl.handbrake && spd > 120) {
    car.speed -= car.speed * 0.55 * dt;
    car.drift = true;
    car.slide += steerIn * 260 * dt;
  }

  // Velocity: forward speed plus a lateral slide that grip kills off.
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  const px = -fy;
  const py = fx;
  car.slide *= Math.exp(-CAR.grip * dt * (car.drift ? 0.35 : 1));
  car.slide = clamp(car.slide, -260, 260);
  car.x += (fx * car.speed + px * car.slide) * dt;
  car.y += (fy * car.speed + py * car.slide) * dt;

  // Track position, runoff, wall.
  const td = trackDistance(track, car.x, car.y, car.hint);
  car.hint = td.index;
  car.offTrack = td.dist > TRACK_HALF_WIDTH;
  car.beyondWall = td.dist > TRACK_HALF_WIDTH + TRACK_RUNOFF;
  car.scrape = false;
  if (car.beyondWall) {
    // Clamp back to the wall ring, then nudge the heading toward the track
    // direction so the car slides along the wall instead of grinding to a
    // stop pinned against it. Speed scrub is gentle and per-second, not
    // per-frame, so a wall scrape costs time without ending the race.
    const p = track.pts[td.index];
    const dx = car.x - p[0];
    const dy = car.y - p[1];
    const d = Math.hypot(dx, dy) || 1;
    const limit = TRACK_HALF_WIDTH + TRACK_RUNOFF;
    car.x = p[0] + (dx / d) * limit;
    car.y = p[1] + (dy / d) * limit;
    const q = track.pts[(td.index + 1) % track.count];
    const tang = Math.atan2(q[1] - p[1], q[0] - p[0]);
    car.angle = wrapAngle(car.angle + wrapAngle(tang - car.angle) * 0.12);
    car.speed *= (1 - 0.6 * dt);
    car.slide *= 0.6;
    car.scrape = true;
  }

  // Skid: hard steering at speed, or drifting, or braking hard.
  car.skid = (Math.abs(steerIn) > 0.7 && spd > 300) || car.drift || (ctrl.down && spd > 320);

  // Boost pads.
  car.boostCooldown = Math.max(0, car.boostCooldown - dt);
  car.boosting = car.boostTimer > 0;
  if (car.boostTimer > 0) car.boostTimer -= dt;
  if (car.boostCooldown <= 0) {
    for (const b of track.boosts) {
      let ds = car.s - b.s;
      if (ds < -L / 2) ds += L;
      if (ds > L / 2) ds -= L;
      if (ds >= 0 && ds <= b.len && Math.abs(td.dist) < TRACK_HALF_WIDTH) {
        car.boostTimer = 0.9;
        car.boostCooldown = 2.0;
        break;
      }
    }
  }

  // Progress along the lap.
  let ds = td.s - car.s;
  if (ds > L / 2) ds -= L;
  if (ds < -L / 2) ds += L;
  // Guard: a teleport-sized jump means the nearest-sample search flipped
  // across the loop; ignore it.
  if (Math.abs(ds) < 200) {
    car.u += ds;
    car.s = td.s;
  }
  // Wrong way: sustained backwards progress.
  if (ds < -0.5 && car.speed < -20) car.wrongWayTime += dt;
  else if (ds > 0.5) car.wrongWayTime = 0;
  car.wrongWay = car.wrongWayTime > 0.6;

  // Lap bookkeeping.
  const lapNow = Math.min(TOTAL_LAPS, Math.floor(car.u / L) + 1);
  if (lapNow > car.lap && !car.finished) {
    const lapTime = race.raceTime - car.lapStart;
    car.lapTimes.push(lapTime);
    car.lastLap = lapTime;
    if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
    car.lapStart = race.raceTime;
    car.lap = lapNow;
    if (car.index === 0) {
      if (lapNow === TOTAL_LAPS) showMessage(race, 'FINAL LAP', 2.4);
      else showMessage(race, 'LAP ' + lapNow, 1.6);
    }
  }
  if (!car.finished && car.u >= L * TOTAL_LAPS) {
    car.finished = true;
    car.finishTime = race.raceTime;
    // Freeze the speed at the line: the background HUD keeps showing it
    // after the race ends (see drawHUD), so it must be captured here.
    car.finishSpeed = car.speed;
    // Record the final lap time (the lap counter is already at TOTAL_LAPS,
    // so the lap-increment block above never fires for it).
    const finalLap = race.raceTime - car.lapStart;
    car.lapTimes.push(finalLap);
    car.lastLap = finalLap;
    if (car.bestLap === null || finalLap < car.bestLap) car.bestLap = finalLap;
    race.finishedCount++;
    if (car.index === 0) showMessage(race, 'FINISH!', 3);
  }
}

function updatePositions(race) {
  const order = [...race.cars].sort((a, b) => {
    const ka = a.finished ? 1e9 - a.finishTime : a.u;
    const kb = b.finished ? 1e9 - b.finishTime : b.u;
    return kb - ka;
  });
  order.forEach((c, i) => { c.pos = i + 1; });
  return order;
}

export function stepRace(race, playerInput, dt) {
  dt = Math.min(dt, 1 / 20);
  if (race.phase === 'countdown') {
    race.countdownT += dt;
    const stage = 3 - Math.floor(race.countdownT / 0.8);
    race.countdownStage = stage <= 0 ? 0 : stage;
    if (race.countdownT >= 2.4) {
      race.phase = 'racing';
      race.raceTime = 0;
      race.cars.forEach((c) => { c.lapStart = 0; });
      showMessage(race, 'GO!', 1.2);
    }
    return;
  }
  if (race.phase !== 'racing') return;
  race.time += dt;
  race.raceTime += dt;
  if (race.messageT > 0) race.messageT -= dt;
  if (race.messageT <= 0) race.message = null;

  for (const car of race.cars) {
    const ctrl = car.ai ? aiControl(car, race, dt) : playerInput;
    stepCar(race, car, ctrl, dt);
  }
  updatePositions(race);

  if (race.cars[0].finished && race.finishedCount >= NUM_CARS) {
    finishRace(race);
  } else if (race.cars[0].finished && race.finishedCount >= 1 && race.raceTime - race.cars[0].finishTime > 8) {
    finishRace(race);
  }
}

function finishRace(race) {
  const order = updatePositions(race);
  race.phase = 'finished';
  race.results = {
    order: order.map((c) => ({
      name: c.driver.name, colour: c.driver.colour, pos: c.pos,
      totalTime: c.finishTime, bestLap: c.bestLap, lapTimes: c.lapTimes.slice(),
    })),
    playerPos: race.cars[0].pos,
    playerTime: race.cars[0].finishTime,
    playerBest: race.cars[0].bestLap,
    playerLaps: race.cars[0].lapTimes.slice(),
  };
}

// Reset the race to the grid (R key).
export function resetRace(race) {
  const fresh = createRace(race.seed);
  // Keep the same object identity so render/main keep their reference.
  Object.keys(race).forEach((k) => delete race[k]);
  Object.assign(race, fresh);
}
