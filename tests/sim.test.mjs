// Headless tests for the pure race simulation (game/src/sim.js).
// Run: node --test tests/sim.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRace, stepRace, resetRace, kmh } from '../game/src/sim.js';
import { aiControl } from '../game/src/ai.js';
import { pointAt, trackDistance } from '../game/src/track.js';

const DT = 1 / 60;
const IDLE = { up: false, down: false, left: false, right: false, handbrake: false };
const FULL = { up: true, down: false, left: false, right: false, handbrake: false };

function racingRace(seed = 20261202) {
  const race = createRace(seed);
  race.phase = 'racing';
  race.countdownT = 2.4;
  race.countdownStage = 0;
  race.raceTime = 0;
  for (const c of race.cars) c.lapStart = 0;
  return race;
}

function stepN(race, input, n) {
  for (let i = 0; i < n; i++) stepRace(race, input, DT);
}

test('race starts with 8 cars on the grid behind the start line', () => {
  const race = createRace(20261202);
  assert.equal(race.cars.length, 8);
  assert.equal(race.phase, 'countdown');
  assert.equal(race.cars[0].lap, 1);
  assert.ok(race.cars.every((c) => c.u < 0), 'every car starts behind the line');
  assert.ok(race.track.length > 3000, 'track is a real circuit, got ' + race.track.length);
});

test('countdown runs 3-2-1 then GO and locks the cars until then', () => {
  const race = createRace(7);
  const x0 = race.cars[0].x;
  stepN(race, FULL, 60); // 1 second of countdown
  assert.equal(race.phase, 'countdown');
  assert.equal(race.cars[0].x, x0, 'cars must not move during the countdown');
  stepN(race, FULL, 100); // past 2.4s total
  assert.equal(race.phase, 'racing');
  assert.equal(race.message, 'GO!');
});

test('player accelerates from standstill and speed readout rises', () => {
  const race = racingRace();
  const u0 = race.cars[0].u; // player starts P8, at the back of the grid
  stepN(race, FULL, 40); // 0.67s — still on the start straight
  assert.ok(race.cars[0].speed > 200, 'speed after 0.67s full throttle: ' + race.cars[0].speed);
  assert.ok(kmh(race.cars[0].speed) > 100, 'kmh readout above 100');
  assert.ok(race.cars[0].u > u0 + 40, 'player advanced off the grid, u ' + u0.toFixed(0) + ' -> ' + race.cars[0].u.toFixed(0));
});

test('braking slows the car and reverse works from a stop', () => {
  const race = racingRace();
  stepN(race, FULL, 40);
  const fast = race.cars[0].speed;
  stepN(race, { ...IDLE, down: true }, 120);
  assert.ok(race.cars[0].speed < 0, 'car reverses after braking to a stop, speed ' + race.cars[0].speed);
  assert.ok(fast > 200);
});

test('lap counting: driving the full circuit increments the lap', () => {
  const race = racingRace();
  // Autopilot the player around the whole lap.
  for (let i = 0; i < 60 * 120; i++) {
    stepRace(race, aiControl(race.cars[0], race, DT), DT);
    if (race.cars[0].lap >= 2) break;
  }
  assert.equal(race.cars[0].lap, 2);
  assert.equal(race.cars[0].lapTimes.length, 1);
  assert.ok(race.cars[0].lapTimes[0] > 10 && race.cars[0].lapTimes[0] < 60, 'lap time plausible: ' + race.cars[0].lapTimes[0]);
  assert.ok(race.cars[0].bestLap !== null);
});

test('wrong-way detection fires when reversing through the checkpoints', () => {
  const race = racingRace();
  const p = race.cars[0];
  // Park the player on the long start straight, facing along the track,
  // then reverse back down it — a clean wrong-way run.
  const pt = pointAt(race.track, 400);
  p.x = pt.x; p.y = pt.y; p.angle = pt.ang; p.s = 400;
  p.u = 400; p.speed = 0; p.hint = Math.floor(400 / 8) % race.track.count;
  stepN(race, { ...IDLE, down: true }, 60 * 2);
  assert.ok(p.wrongWay, 'reversing along the track flags wrong way');
});

test('off-track runoff slows the car hard', () => {
  const race = racingRace();
  const p = race.cars[0];
  // Find a genuine runoff spot: 60-80 units from the centerline (off the
  // asphalt at 52, inside the wall at 86).
  let spot = null;
  for (let x = 200; x < 2000 && !spot; x += 40) {
    for (let y = 0; y < 1400 && !spot; y += 40) {
      const td = trackDistance(race.track, x, y, 0);
      if (td.dist > 60 && td.dist < 80) spot = { x, y, s: td.s };
    }
  }
  assert.ok(spot, 'found a runoff spot');
  const pt = pointAt(race.track, spot.s);
  p.x = spot.x; p.y = spot.y; p.angle = pt.ang; p.s = spot.s;
  p.u = spot.s; p.speed = 500; p.hint = Math.floor(spot.s / 8) % race.track.count;
  stepN(race, FULL, 90);
  assert.ok(p.offTrack, 'player is off the asphalt');
  assert.ok(p.speed < 300, 'runoff drag caps speed, got ' + p.speed);
});

test('wall collision clamps the car and scrubs speed instead of stopping dead', () => {
  const race = racingRace();
  const p = race.cars[0];
  p.x += 900;
  p.y += 900;
  p.speed = 500;
  const before = p.speed;
  stepN(race, FULL, 30);
  assert.ok(p.speed < before, 'wall scrubbed speed');
  assert.ok(p.speed > 40, 'car keeps rolling after a wall hit, got ' + p.speed);
});

test('boost pad fires a boost when driven over', () => {
  const race = racingRace();
  const p = race.cars[0];
  const pad = race.track.boosts[0];
  // Place the player just before the pad, on the asphalt, at speed.
  const pt = pointAt(race.track, pad.s - 10);
  p.x = pt.x; p.y = pt.y; p.angle = pt.ang; p.s = pad.s - 10;
  p.u = pad.s - 10; p.speed = 400; p.hint = Math.floor((pad.s - 10) / 8) % race.track.count;
  stepN(race, FULL, 30);
  assert.ok(p.boostTimer > 0 || p.boosting, 'boost pad triggered');
  assert.ok(p.speed > 400, 'boost raised speed, got ' + p.speed);
});

test('AI rivals make progress around the track on their own', () => {
  const race = racingRace();
  const startU = race.cars.map((c) => c.u);
  stepN(race, IDLE, 60 * 20);
  for (let i = 1; i < 8; i++) {
    assert.ok(race.cars[i].u > startU[i] + 500, 'rival ' + i + ' advanced ' + (race.cars[i].u - startU[i]));
  }
});

test('positions rank the leader first and update as cars pass', () => {
  const race = racingRace();
  stepN(race, IDLE, 60 * 10);
  const order = [...race.cars].sort((a, b) => b.u - a.u);
  assert.equal(order[0].pos, 1);
  assert.equal(order[7].pos, 8);
  assert.ok(new Set(race.cars.map((c) => c.pos)).size === 8, 'positions are unique 1-8');
});

test('finish detection: completing 3 laps ends the race with results', () => {
  const race = racingRace();
  for (let i = 0; i < 60 * 400 && race.phase !== 'finished'; i++) {
    stepRace(race, aiControl(race.cars[0], race, DT), DT);
  }
  assert.equal(race.phase, 'finished');
  assert.ok(race.results, 'results exist');
  assert.equal(race.results.order.length, 8);
  assert.ok(race.results.playerPos >= 1 && race.results.playerPos <= 8);
  assert.ok(race.results.playerLaps.length >= 3, 'player has 3 lap times');
});

test('resetRace restores the grid and countdown', () => {
  const race = racingRace();
  stepN(race, FULL, 300);
  assert.ok(race.cars[0].u > 0);
  resetRace(race);
  assert.equal(race.phase, 'countdown');
  assert.equal(race.cars[0].lap, 1);
  assert.ok(race.cars.every((c) => c.u < 0));
  assert.equal(race.finishedCount, 0);
});

test('same seed gives the same race (deterministic staging)', () => {
  const a = racingRace(42);
  const b = racingRace(42);
  stepN(a, FULL, 120);
  stepN(b, FULL, 120);
  for (let i = 0; i < 8; i++) {
    assert.ok(Math.abs(a.cars[i].x - b.cars[i].x) < 0.001, 'car ' + i + ' x differs');
    assert.ok(Math.abs(a.cars[i].u - b.cars[i].u) < 0.001, 'car ' + i + ' u differs');
  }
});
