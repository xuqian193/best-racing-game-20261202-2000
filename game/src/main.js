// COPPERLINE RIDGE GP — game loop, screens, camera, particles, shot mode.
// Wires sim + render + audio + input together. No game logic lives here
// that tests need: the race itself is in sim.js.
import { createRace, stepRace, resetRace, kmh } from './sim.js';
import { createRenderer } from './render.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { GAME_TITLE } from './config.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const renderer = createRenderer(canvas);
const audio = createAudio();
const input = createInput(canvas);

const params = new URLSearchParams(window.location.search);
const seed = parseInt(params.get('seed') || '20261202', 10) || 20261202;
const shotName = params.get('shot');

let race = createRace(seed);
let screen = 'menu'; // menu | help | racing | paused | finished
let showHelp = false;
let paused = false;
let muted = false;
let selectedColour = '#ff7a1a';
let prevCountdownStage = 3;
let lastBoostState = false;
let lastScrape = false;

const fx = { skids: [], dust: [], sparks: [], flames: [] };

const view = { cx: 0, cy: 0, zoom: 0.72 };

function menuButtons() {
  const cx = canvas.width / 2;
  return [
    { x: cx - 130, y: 280, w: 260, h: 56, label: 'START RACE', onClick: startRace },
    { x: cx - 130, y: 350, w: 260, h: 56, label: 'HOW TO PLAY', onClick: () => { screen = 'help'; } },
  ];
}

function startRace() {
  audio.unlock();
  resetRace(race);
  race.cars[0].driver.colour = selectedColour;
  screen = 'racing';
  paused = false;
  prevCountdownStage = 3;
  fx.skids.length = 0;
  fx.dust.length = 0;
  fx.sparks.length = 0;
  fx.flames.length = 0;
  snapCamera();
}

function snapCamera() {
  const p = race.cars[0];
  view.cx = p.x;
  view.cy = p.y;
}

function updateCamera(dt) {
  const p = race.cars[0];
  // Look ahead in the direction of travel so corners open up early.
  const look = Math.min(120, Math.abs(p.speed) * 0.22);
  const tx = p.x + Math.cos(p.angle) * look;
  const ty = p.y + Math.sin(p.angle) * look;
  const k = 1 - Math.exp(-4.5 * dt);
  view.cx += (tx - view.cx) * k;
  view.cy += (ty - view.cy) * k;
  const targetZoom = 0.72;
  view.zoom += (targetZoom - view.zoom) * k;
}

function updateParticles(dt) {
  const p = race.cars[0];
  // Skid marks from the player's rear wheels.
  if (p.skid && Math.abs(p.speed) > 60) {
    for (const side of [-1, 1]) {
      const bx = p.x - Math.cos(p.angle) * 14 + Math.cos(p.angle + Math.PI / 2) * side * 7;
      const by = p.y - Math.sin(p.angle) * 14 + Math.sin(p.angle + Math.PI / 2) * side * 7;
      const nx = bx + Math.cos(p.angle) * p.speed * dt;
      const ny = by + Math.sin(p.angle) * p.speed * dt;
      fx.skids.push({ x1: bx, y1: by, x2: nx, y2: ny, life: 0.85 });
    }
  }
  if (fx.skids.length > 420) fx.skids.splice(0, fx.skids.length - 420);
  for (const s of fx.skids) s.life -= dt * 0.12;
  fx.skids = fx.skids.filter((s) => s.life > 0);
  // Dust when off track, sparks on the wall, flames on boost.
  if (p.offTrack && Math.abs(p.speed) > 60 && Math.random() < 0.6) {
    fx.dust.push({ x: p.x + (Math.random() - 0.5) * 24, y: p.y + (Math.random() - 0.5) * 24, r: 6 + Math.random() * 8, life: 1 });
  }
  if (p.scrape && Math.random() < 0.8) {
    fx.sparks.push({ x: p.x + (Math.random() - 0.5) * 30, y: p.y + (Math.random() - 0.5) * 30, life: 0.5 });
  }
  if (p.boosting && Math.random() < 0.7) {
    fx.flames.push({ x: p.x - Math.cos(p.angle) * 26, y: p.y - Math.sin(p.angle) * 26, life: 0.6 });
  }
  for (const d of fx.dust) { d.life -= dt * 1.4; d.r += dt * 14; }
  for (const s of fx.sparks) s.life -= dt * 2.2;
  for (const f of fx.flames) f.life -= dt * 2.4;
  fx.dust = fx.dust.filter((d) => d.life > 0);
  fx.sparks = fx.sparks.filter((s) => s.life > 0);
  fx.flames = fx.flames.filter((f) => f.life > 0);
}

function pollKeys() {
  if (input.pressed('Enter')) {
    if (screen === 'menu') startRace();
    else if (screen === 'finished') { screen = 'menu'; }
  }
  if (input.pressed('KeyM')) {
    muted = audio.toggleMute();
  }
  if (input.pressed('KeyR')) {
    if (screen === 'racing' || screen === 'paused' || screen === 'finished') startRace();
  }
  if (input.pressed('KeyP') || input.pressed('Escape')) {
    if (screen === 'racing') { paused = true; screen = 'paused'; }
    else if (screen === 'paused') { paused = false; screen = 'racing'; }
  }
  if (screen === 'help' && input.pressed('Escape')) screen = 'menu';
}

let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  pollKeys();
  input.pollClicks();

  if (screen === 'menu') {
    const buttons = menuButtons();
    const m = input.mousePos();
    for (const b of buttons) b.hover = m.x >= b.x && m.x <= b.x + b.w && m.y >= b.y && m.y <= b.y + b.h;
    input.registerButtons(buttons);
    // Colour picker: click a swatch to repaint the player's car.
    if (lastClick) {
      const colours = ['#ff7a1a', '#e8384f', '#2f9e44', '#1971c2', '#f08c00', '#9c36b5', '#12b886', '#868e96'];
      colours.forEach((c, i) => {
        const cxp = canvas.width / 2 - 175 + i * 50;
        if (Math.hypot(lastClick.x - cxp, lastClick.y - 530) < 22) selectedColour = c;
      });
      lastClick = null;
    }
    // Menu camera: slow orbit over the start straight.
    const sp = race.track.pts[0];
    view.cx = sp[0] + Math.sin(now / 9000) * 260;
    view.cy = sp[1] + Math.cos(now / 12000) * 160;
    view.zoom = 0.62;
  } else if (screen === 'help') {
    input.registerButtons([{ x: 0, y: 0, w: canvas.width, h: canvas.height, label: '', onClick: () => { screen = 'menu'; } }]);
  } else if (screen === 'racing' && !paused) {
    const driving = input.driving();
    stepRace(race, driving, dt);
    updateCamera(dt);
    updateParticles(dt);
    // Audio cues.
    const p = race.cars[0];
    audio.update(p.speed, p.skid, race.phase === 'racing');
    if (race.countdownStage !== prevCountdownStage && race.phase === 'countdown') {
      audio.countdownBeep(race.countdownStage === 0);
      prevCountdownStage = race.countdownStage;
    }
    if (p.boosting && !lastBoostState) audio.boost();
    lastBoostState = p.boosting;
    if (p.scrape && !lastScrape) audio.scrape();
    lastScrape = p.scrape;
    if (race.phase === 'finished') {
      screen = 'finished';
      audio.fanfare();
    }
  } else if (screen === 'paused') {
    audio.update(0, false, false);
  } else if (screen === 'finished') {
    updateCamera(dt);
    input.registerButtons([{ x: 0, y: 0, w: canvas.width, h: canvas.height, label: '', onClick: () => { screen = 'menu'; } }]);
  }

  // Colour picker: direct click test (menu only) — see the menu branch above.
  const buttons = screen === 'menu' ? menuButtons() : [];
  renderer.draw(race, view, fx, screen, buttons, selectedColour);
  requestAnimationFrame(frame);
}

// Colour swatch clicks: the input module reports the last click position;
// check it here once per frame while on the menu.
let lastClick = null;
canvas.addEventListener('click', (e) => {
  const r = canvas.getBoundingClientRect();
  lastClick = {
    x: (e.clientX - r.left) * (canvas.width / r.width),
    y: (e.clientY - r.top) * (canvas.height / r.height),
  };
});

// Expose a tiny debug handle for the smoke test (no secrets, no network).
window.__game = {
  get race() { return race; },
  get screen() { return screen; },
  get muted() { return muted; },
  startRace,
  kmh,
};

// Shot staging: deterministic frames for screenshots.
if (shotName) {
  stageShot(shotName, race, view, fx, {
    onReady(screenName) {
      screen = screenName;
      snapCamera();
    },
  });
  requestAnimationFrame(function shotFrame(now) {
    lastTime = now;
    const dt = 1 / 60;
    if (screen === 'racing') {
      // Advance the staged race a touch so motion reads in the frame.
      stepRace(race, { up: true, down: false, left: false, right: false, handbrake: false }, dt);
      updateCamera(1);
      updateParticles(dt);
    }
    renderer.draw(race, view, fx, screen, [], selectedColour);
    window.__shotReady = true;
  });
} else {
  document.title = GAME_TITLE;
  requestAnimationFrame(frame);
}
