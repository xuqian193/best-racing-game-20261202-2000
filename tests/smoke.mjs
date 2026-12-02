// Live play test: loads the real game in headless Chrome, drives it with
// the keyboard, and checks the car moves, HUD updates, pause/resume/mute
// and restart work, with zero console errors.
// Run: node tests/smoke.mjs
import { launchBrowser } from '../shoot.mjs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const GAME_DIR = join(ROOT, '..', 'game');

let checks = 0;
let passed = 0;
function check(name, ok, extra) {
  checks++;
  if (ok) { passed++; console.log('  PASS ' + name); }
  else console.log('  FAIL ' + name + (extra ? ' — ' + extra : ''));
}

async function main() {
  const { browser, chrome } = await launchBrowser();
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await context.newPage();
    const errors = [];
    page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
    page.on('pageerror', (err) => errors.push(err.message));
    await page.goto('file://' + GAME_DIR + '/index.html', { waitUntil: 'load', timeout: 60000 });
    await page.waitForTimeout(800);

    const game = await page.evaluate(() => !!window.__game);
    check('game handle exposed', game);
    check('menu screen shown', await page.evaluate(() => window.__game.screen === 'menu'));
    check('race created with 8 cars', await page.evaluate(() => window.__game.race.cars.length === 8));

    // Start the race via the debug handle (same code path as the button).
    await page.evaluate(() => window.__game.startRace());
    await page.waitForTimeout(300);
    check('race starts in countdown', await page.evaluate(() => window.__game.race.phase === 'countdown'));

    // Hold the throttle through the countdown and the first seconds.
    await page.keyboard.down('ArrowUp');
    await page.waitForTimeout(3500);
    check('countdown finished, racing', await page.evaluate(() => window.__game.race.phase === 'racing'));
    const moved = await page.evaluate(() => {
      const p = window.__game.race.cars[0];
      return { u: p.u, speed: p.speed };
    });
    check('car moved off the grid', moved.u > 0, 'u=' + moved.u.toFixed(0));
    check('car is up to speed', moved.speed > 150, 'speed=' + moved.speed.toFixed(0));
    check('speed readout (kmh) is sane', await page.evaluate(() => window.__game.kmh(window.__game.race.cars[0].speed) > 80));
    await page.waitForTimeout(3000);
    check('race timer is running', await page.evaluate(() => window.__game.race.raceTime > 3));
    check('rivals are racing too', await page.evaluate(() => window.__game.race.cars.slice(1).every((c) => c.u > -100)));
    check('position is 1-8', await page.evaluate(() => { const p = window.__game.race.cars[0].pos; return p >= 1 && p <= 8; }));

    // Pause and resume.
    await page.keyboard.down('KeyP');
    await page.waitForTimeout(150);
    await page.keyboard.up('KeyP');
    await page.waitForTimeout(200);
    check('P pauses the game', await page.evaluate(() => window.__game.screen === 'paused'));
    const pausedU = await page.evaluate(() => window.__game.race.cars[0].u);
    await page.waitForTimeout(500);
    const pausedU2 = await page.evaluate(() => window.__game.race.cars[0].u);
    check('paused race does not advance', Math.abs(pausedU2 - pausedU) < 0.001, pausedU + ' -> ' + pausedU2);
    await page.keyboard.down('KeyP');
    await page.waitForTimeout(150);
    await page.keyboard.up('KeyP');
    await page.waitForTimeout(200);
    check('P resumes the game', await page.evaluate(() => window.__game.screen === 'racing'));

    // Mute toggle.
    await page.keyboard.down('KeyM');
    await page.waitForTimeout(150);
    await page.keyboard.up('KeyM');
    await page.waitForTimeout(150);
    check('M toggles mute on', await page.evaluate(() => window.__game.muted === true));
    await page.keyboard.down('KeyM');
    await page.waitForTimeout(150);
    await page.keyboard.up('KeyM');
    await page.waitForTimeout(150);
    check('M toggles mute off', await page.evaluate(() => window.__game.muted === false));

    // Restart with R.
    await page.keyboard.up('ArrowUp');
    await page.keyboard.down('KeyR');
    await page.waitForTimeout(150);
    await page.keyboard.up('KeyR');
    await page.waitForTimeout(200);
    check('R restarts to countdown', await page.evaluate(() => window.__game.race.phase === 'countdown'));
    check('R resets the player to the grid', await page.evaluate(() => window.__game.race.cars[0].u < 0));

    // Steering changes heading.
    await page.keyboard.down('ArrowUp');
    await page.waitForTimeout(3000);
    const h0 = await page.evaluate(() => window.__game.race.cars[0].angle);
    await page.keyboard.down('ArrowLeft');
    await page.waitForTimeout(600);
    await page.keyboard.up('ArrowLeft');
    const h1 = await page.evaluate(() => window.__game.race.cars[0].angle);
    check('steering changes heading', Math.abs(h1 - h0) > 0.1, h0.toFixed(2) + ' -> ' + h1.toFixed(2));
    await page.keyboard.up('ArrowUp');

    check('zero console/page errors', errors.length === 0, errors.join(' | '));
    await context.close();
  } finally {
    await browser.close();
    chrome.kill();
  }
  console.log(`smoke: ${passed}/${checks} checks passed`);
  if (passed !== checks) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
