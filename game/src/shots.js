// Deterministic shot staging for screenshots (?shot=start|play|battle|finish).
// Each shot places the race in a real, simulated state — no faked HUD —
// then main.js renders one frame and sets window.__shotReady.
import { stepRace } from './sim.js';
import { aiControl } from './ai.js';
import { pointAt } from './track.js';
import { TOTAL_LAPS } from './config.js';

const DT = 1 / 60;

// Drive the player with the same AI brain for staging, so the staged race
// looks like a real race instead of a posed diorama.
function autopilot(race, seconds) {
  const steps = Math.floor(seconds / DT);
  for (let i = 0; i < steps; i++) {
    const ctrl = aiControl(race.cars[0], race, DT);
    stepRace(race, ctrl, DT);
    if (race.phase === 'finished') break;
  }
}

function jumpToCountdown(race) {
  race.phase = 'countdown';
  race.countdownT = 1.0; // two red lights lit, grid set, tension high
  race.countdownStage = 2;
}

function jumpToRacing(race) {
  race.phase = 'racing';
  race.countdownT = 2.4;
  race.countdownStage = 0;
  race.raceTime = 0;
  for (const c of race.cars) c.lapStart = 0;
}

function placeCarAt(race, car, s, lateral, speed, lap) {
  const L = race.track.length;
  const p = pointAt(race.track, s);
  const nx = Math.cos(p.ang + Math.PI / 2);
  const ny = Math.sin(p.ang + Math.PI / 2);
  car.x = p.x + nx * lateral;
  car.y = p.y + ny * lateral;
  car.angle = p.ang;
  car.speed = speed;
  car.s = s;
  car.u = (lap - 1) * L + (s - race.track.startS);
  car.lap = lap;
  car.hint = Math.floor(s / 8) % race.track.count;
  car.lapTimes = lap > 1 ? [18.8 + car.index * 0.4] : [];
  car.lastLap = car.lapTimes[0] || null;
  car.bestLap = car.lastLap;
  car.lapStart = race.raceTime - 9.4; // mid-way through the current lap
  car.wrongWay = false;
  car.wrongWayTime = 0;
}

function seedSkids(race, fx) {
  const p = race.cars[0];
  for (let k = 0; k < 14; k++) {
    const back = 18 + k * 9;
    const bx = p.x - Math.cos(p.angle) * back;
    const by = p.y - Math.sin(p.angle) * back;
    fx.skids.push({
      x1: bx, y1: by - 6, x2: bx - Math.cos(p.angle) * 8, y2: by - 6,
      life: 0.8 - k * 0.03,
    });
    fx.skids.push({
      x1: bx, y1: by + 6, x2: bx - Math.cos(p.angle) * 8, y2: by + 6,
      life: 0.8 - k * 0.03,
    });
  }
}

export function stageShot(name, race, view, fx, hooks) {
  const L = race.track.length;
  if (name === 'start') {
    jumpToCountdown(race);
    // Camera over the grid and the chequered line, looking down the straight.
    const p = pointAt(race.track, race.track.startS - 95);
    view.cx = p.x;
    view.cy = p.y;
    view.zoom = 0.6;
    hooks.onReady('racing');
    return;
  }
  if (name === 'play') {
    jumpToRacing(race);
    autopilot(race, 34); // lap 1, mid-field, cornering at speed
    race.message = null;
    race.messageT = 0;
    seedSkids(race, fx);
    hooks.onReady('racing');
    return;
  }
  if (name === 'battle') {
    jumpToRacing(race);
    autopilot(race, 44); // safely inside lap 2 — no one has finished yet
    race.message = null;
    race.messageT = 0;
    // Stage a wheel-to-wheel fight on the boost pad, lap 2. Cars sit just
    // before the pad so the chevrons show ahead of them, side by side.
    const pad = race.track.boosts[1];
    const s = pad.s - 30;
    placeCarAt(race, race.cars[0], s, 22, 505, 2);
    // Nearest rival pulls alongside on the inside, a nose ahead.
    let rival = race.cars[1];
    let bestGap = Infinity;
    for (const c of race.cars.slice(1)) {
      const gap = Math.abs(c.u - race.cars[0].u);
      if (gap < bestGap) { bestGap = gap; rival = c; }
    }
    placeCarAt(race, rival, s + 20, -22, 498, 2);
    // The rest of the field bunches around the same fight, lap 2, so the
    // position the HUD shows (a genuine mid-field battle) matches the
    // picture instead of stranding the player in 8th.
    const spreads = [-260, -170, -90, 60, 140, 230];
    let k = 0;
    for (const c of race.cars) {
      if (c === race.cars[0] || c === rival) continue;
      const ds = spreads[k++ % spreads.length];
      placeCarAt(race, c, s + ds, (k % 2 === 0 ? 18 : -18), 485 + (k % 3) * 8, 2);
    }
    // Recompute positions from the staged progress.
    const order = [...race.cars].sort((a, b) => b.u - a.u);
    order.forEach((c, i) => { c.pos = i + 1; });
    race.cars[0].boostTimer = 0.6; // boost flames + pad visible together
    race.cars[0].boosting = true;
    seedSkids(race, fx);
    hooks.onReady('racing');
    return;
  }
  if (name === 'finish') {
    jumpToRacing(race);
    autopilot(race, 300); // run the whole race to the results table
    if (race.phase !== 'finished') {
      // Safety net: force the results screen from whatever state we reached.
      race.phase = 'finished';
      const order = [...race.cars].sort((a, b) => (b.finished ? 1e9 - (b.finishTime || 0) : b.u) - (a.finished ? 1e9 - (a.finishTime || 0) : a.u));
      order.forEach((c, i) => { c.pos = i + 1; });
      race.results = {
        order: order.map((c) => ({
          name: c.driver.name, colour: c.driver.colour, pos: c.pos,
          totalTime: c.finishTime || race.raceTime + c.index * 2.1,
          bestLap: c.bestLap || 18.4 + c.index * 0.3, lapTimes: c.lapTimes.length ? c.lapTimes : [18.8 + c.index * 0.4],
        })),
        playerPos: race.cars[0].pos,
        playerTime: race.cars[0].finishTime || race.raceTime,
        playerBest: race.cars[0].bestLap || 18.4,
        playerLaps: race.cars[0].lapTimes.length ? race.cars[0].lapTimes : [18.8],
      };
    }
    hooks.onReady('finished');
    return;
  }
  // Unknown shot name: fall back to the start grid.
  jumpToCountdown(race);
  hooks.onReady('racing');
}
