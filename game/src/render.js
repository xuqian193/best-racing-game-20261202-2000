// All drawing: sunset terrain, the ridge circuit, cars, particles, HUD,
// menu and results. Procedural canvas vector art only — no image assets.
import { PALETTE, TRACK_HALF_WIDTH, TRACK_RUNOFF, TOTAL_LAPS, GAME_TITLE, TRACK_NAME } from './config.js';
import { kmh } from './sim.js';
import { pointAt } from './track.js';

const TAU = Math.PI * 2;

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;

  function fmtTime(t) {
    if (t === null || t === undefined || !isFinite(t)) return '--:--.---';
    const m = Math.floor(t / 60);
    const s = t - m * 60;
    return String(m).padStart(2, '0') + ':' + s.toFixed(3).padStart(6, '0');
  }

  function ordinal(n) {
    return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : n + 'th';
  }

  // ---- world drawing -------------------------------------------------
  function drawTerrain(view, track) {
    const { cx, cy, zoom } = view;
    const vw = W / zoom;
    const vh = H / zoom;
    const x0 = cx - vw / 2;
    const y0 = cy - vh / 2;
    // Grass base, filled over the whole visible world rect (world space),
    // with a warm sunset tint toward the north-west.
    const g = ctx.createLinearGradient(x0, y0, x0 + vw, y0 + vh);
    g.addColorStop(0, '#557f43');
    g.addColorStop(0.55, PALETTE.grassA);
    g.addColorStop(1, '#7a6a38');
    ctx.fillStyle = g;
    ctx.fillRect(x0, y0, vw, vh);

    // Soft terrain patches (world space, seeded by position hash).
    // The caller already applied the camera transform, so these are plain
    // world coordinates — no extra translate/scale here.
    for (let gx = Math.floor(x0 / 260); gx <= x0 / 260 + vw / 260 + 1; gx++) {
      for (let gy = Math.floor(y0 / 260); gy <= y0 / 260 + vh / 260 + 1; gy++) {
        const h = Math.abs(Math.sin(gx * 12.9898 + gy * 78.233) * 43758.5453) % 1;
        if (h < 0.45) continue;
        ctx.fillStyle = h > 0.75 ? 'rgba(122,106,56,0.35)' : 'rgba(46,90,40,0.30)';
        ctx.beginPath();
        ctx.ellipse(gx * 260 + 130, gy * 260 + 130, 150, 105, h * 3, 0, TAU);
        ctx.fill();
      }
    }
    // Distant mountain ridge along the north edge of the world.
    ctx.fillStyle = '#4a2d63';
    ctx.beginPath();
    ctx.moveTo(-160, -160);
    for (let x = -160; x <= 2200; x += 140) {
      const h = 60 + (Math.abs(Math.sin(x * 0.021) * 43758.5) % 1) * 130;
      ctx.lineTo(x, -160 + 190 - h);
    }
    ctx.lineTo(2200, -160);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,210,122,0.16)';
    ctx.beginPath();
    ctx.moveTo(-160, -160);
    for (let x = -160; x <= 2200; x += 140) {
      const h = 60 + (Math.abs(Math.sin(x * 0.021) * 43758.5) % 1) * 130;
      ctx.lineTo(x, -160 + 190 - h);
    }
    ctx.lineTo(2200, -160);
    ctx.closePath();
    ctx.fill();
  }

  function strokePath(pts, close) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    if (close) ctx.closePath();
  }

  function drawTrack(track) {
    const pts = track.pts;
    // Runoff ring (dirt) then asphalt.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = PALETTE.dirt;
    ctx.lineWidth = (TRACK_HALF_WIDTH + TRACK_RUNOFF) * 2;
    strokePath(pts, true);
    ctx.stroke();
    ctx.strokeStyle = PALETTE.asphaltEdge;
    ctx.lineWidth = TRACK_HALF_WIDTH * 2 + 6;
    strokePath(pts, true);
    ctx.stroke();
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.lineWidth = TRACK_HALF_WIDTH * 2;
    strokePath(pts, true);
    ctx.stroke();
    // Centre dashed line.
    ctx.strokeStyle = 'rgba(232,228,216,0.55)';
    ctx.lineWidth = 3;
    ctx.setLineDash([26, 34]);
    strokePath(pts, true);
    ctx.stroke();
    ctx.setLineDash([]);
    // Kerbs on the corners: red/white ticks on both edges.
    for (let i = 0; i < track.count; i += 2) {
      if (track.curvature[i] < 0.00045) continue;
      const p = pts[i];
      const q = pts[(i + 1) % track.count];
      const ang = Math.atan2(q[1] - p[1], q[0] - p[0]);
      const nx = Math.cos(ang + Math.PI / 2);
      const ny = Math.sin(ang + Math.PI / 2);
      const col = (i / 2) % 2 === 0 ? PALETTE.kerbRed : PALETTE.kerbWhite;
      ctx.fillStyle = col;
      for (const side of [-1, 1]) {
        const ex = p[0] + nx * TRACK_HALF_WIDTH * side;
        const ey = p[1] + ny * TRACK_HALF_WIDTH * side;
        ctx.save();
        ctx.translate(ex, ey);
        ctx.rotate(ang);
        ctx.fillRect(-7, -4, 14, 8);
        ctx.restore();
      }
    }
    // Boost pads: glowing chevrons across the asphalt.
    for (const b of track.boosts) {
      const p = pointAt(track, b.s + b.len / 2);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.ang);
      ctx.fillStyle = 'rgba(41,211,255,0.85)';
      for (let k = -1; k <= 1; k++) {
        ctx.beginPath();
        ctx.moveTo(k * 16 - 8, -34);
        ctx.lineTo(k * 16 + 8, 0);
        ctx.lineTo(k * 16 - 8, 34);
        ctx.lineTo(k * 16 - 22, 0);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,154,60,0.9)';
      ctx.font = 'bold 13px Arial, sans-serif';
      ctx.textAlign = 'center';
      // Keep the label upright even when the track runs west.
      ctx.save();
      if (Math.cos(p.ang) < 0) ctx.rotate(Math.PI);
      ctx.fillText('BOOST', 0, -42);
      ctx.restore();
      ctx.restore();
    }
    // Start/finish line: checkered band + gantry.
    const sp = pointAt(track, track.startS);
    ctx.save();
    ctx.translate(sp.x, sp.y);
    ctx.rotate(sp.ang);
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 8; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#f5f5f5';
        ctx.fillRect(-8 + r * 8, -TRACK_HALF_WIDTH + c * (TRACK_HALF_WIDTH * 2 / 8), 8, TRACK_HALF_WIDTH * 2 / 8);
      }
    }
    ctx.restore();
    // Grandstands beside the start straight.
    drawStands(track);
  }

  function drawStands(track) {
    const sp = pointAt(track, track.startS - 30);
    const nx = Math.cos(sp.ang + Math.PI / 2);
    const ny = Math.sin(sp.ang + Math.PI / 2);
    for (const side of [-1, 1]) {
      const bx = sp.x + nx * (TRACK_HALF_WIDTH + TRACK_RUNOFF + 42) * side;
      const by = sp.y + ny * (TRACK_HALF_WIDTH + TRACK_RUNOFF + 42) * side;
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(sp.ang);
      ctx.fillStyle = '#5a4632';
      ctx.fillRect(-110, -26, 220, 52);
      ctx.fillStyle = PALETTE.standRoof;
      ctx.fillRect(-116, -32, 232, 12);
      // Crowd dots.
      const cols = ['#ffd27a', '#e8384f', '#1971c2', '#2f9e44', '#f2ead8', '#9c36b5'];
      for (let i = 0; i < 46; i++) {
        const hx = Math.abs(Math.sin(i * 91.7 + side * 7) * 43758.5) % 1;
        const hy = Math.abs(Math.sin(i * 47.3 + side * 13) * 43758.5) % 1;
        ctx.fillStyle = cols[i % cols.length];
        ctx.beginPath();
        ctx.arc(-100 + hx * 200, -18 + hy * 36, 3.2, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawScenery(track) {
    for (const r of track.rocks) {
      ctx.save();
      ctx.translate(r.x, r.y);
      ctx.rotate(r.rot);
      ctx.fillStyle = PALETTE.rock;
      ctx.beginPath();
      ctx.moveTo(-r.r, 0);
      ctx.lineTo(-r.r * 0.4, -r.r * 0.8);
      ctx.lineTo(r.r * 0.7, -r.r * 0.5);
      ctx.lineTo(r.r, r.r * 0.4);
      ctx.lineTo(0, r.r * 0.8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.beginPath();
      ctx.moveTo(-r.r, 0);
      ctx.lineTo(-r.r * 0.4, -r.r * 0.8);
      ctx.lineTo(r.r * 0.7, -r.r * 0.5);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    for (const t of track.trees) {
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.beginPath();
      ctx.ellipse(t.x + 4, t.y + 5, t.r, t.r * 0.8, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = t.shade > 0.5 ? '#2f6b2a' : '#3c7d33';
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,220,140,0.20)';
      ctx.beginPath();
      ctx.arc(t.x - t.r * 0.3, t.y - t.r * 0.3, t.r * 0.45, 0, TAU);
      ctx.fill();
    }
  }

  function drawSkids(fx) {
    for (const s of fx.skids) {
      ctx.strokeStyle = `rgba(20,16,12,${Math.max(0, s.life)})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
    }
    for (const d of fx.dust) {
      ctx.fillStyle = `rgba(190,160,110,${Math.max(0, d.life * 0.55)})`;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, TAU);
      ctx.fill();
    }
    for (const s of fx.sparks) {
      ctx.fillStyle = `rgba(255,200,80,${Math.max(0, s.life)})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 2.4, 0, TAU);
      ctx.fill();
    }
    for (const f of fx.flames) {
      ctx.fillStyle = `rgba(255,${140 + Math.floor(f.life * 80)},40,${Math.max(0, f.life)})`;
      ctx.beginPath();
      ctx.arc(f.x, f.y, 5 + f.life * 4, 0, TAU);
      ctx.fill();
    }
  }

  function drawCar(car, isPlayer) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    // Headlight glow ahead of the car.
    const glow = ctx.createRadialGradient(20, 0, 2, 20, 0, 60);
    glow.addColorStop(0, 'rgba(255,240,180,0.35)');
    glow.addColorStop(1, 'rgba(255,240,180,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.ellipse(34, 0, 46, 26, 0, 0, TAU);
    ctx.fill();
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath();
    ctx.roundRect(-18, -8, 38, 20, 7);
    ctx.fill();
    // Body.
    ctx.fillStyle = car.driver.colour;
    ctx.beginPath();
    ctx.roundRect(-19, -10, 38, 20, 7);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.roundRect(-19, -10, 38, 7, 7);
    ctx.fill();
    // Nose + spoiler.
    ctx.fillStyle = car.driver.accent;
    ctx.beginPath();
    ctx.moveTo(19, -9);
    ctx.lineTo(24, 0);
    ctx.lineTo(19, 9);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#1c1c22';
    ctx.fillRect(-21, -11, 4, 22);
    // Cockpit + roof stripe.
    ctx.fillStyle = '#14141c';
    ctx.beginPath();
    ctx.roundRect(-4, -7, 11, 14, 4);
    ctx.fill();
    ctx.fillStyle = car.driver.accent;
    ctx.fillRect(-16, -2.5, 12, 5);
    // Headlights.
    ctx.fillStyle = '#fff6c0';
    ctx.fillRect(19, -8, 3, 4);
    ctx.fillRect(19, 4, 3, 4);
    // Player ring so the eye finds your car instantly.
    if (isPlayer) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, TAU);
      ctx.stroke();
      // Label kept upright in world space, not rotated with the car.
      ctx.save();
      ctx.rotate(-car.angle);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 11px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('YOU', 0, -30);
      ctx.restore();
    }
    ctx.restore();
    // Boost flame behind the car.
    if (car.boosting) {
      ctx.save();
      ctx.translate(car.x - Math.cos(car.angle) * 24, car.y - Math.sin(car.angle) * 24);
      ctx.fillStyle = 'rgba(41,211,255,0.8)';
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  }

  // ---- HUD -----------------------------------------------------------
  function panel(x, y, w, h) {
    ctx.fillStyle = PALETTE.hudBg;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,179,71,0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  function drawHUD(race, view) {
    const player = race.cars[0];
    // Once the race is finished, the background HUD freezes at the player's
    // finish values (total time + speed at the line) so the dimmed numbers
    // agree with the results overlay instead of running on while the rest
    // of the field finishes. Every other HUD element is untouched.
    const hudFrozen = race.phase === 'finished';
    const hudTime = hudFrozen ? (player.finishTime ?? race.raceTime) : race.raceTime;
    const hudSpeed = hudFrozen ? kmh(player.finishSpeed ?? 0) : kmh(player.speed);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    // Top-left: lap + position.
    panel(14, 12, 190, 96);
    ctx.fillStyle = PALETTE.hudAccent;
    ctx.font = 'bold 15px Arial, sans-serif';
    ctx.fillText('LAP', 28, 36);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 34px Arial, sans-serif';
    ctx.fillText(player.lap + ' / ' + TOTAL_LAPS, 28, 70);
    ctx.fillStyle = PALETTE.hudAccent;
    ctx.font = 'bold 15px Arial, sans-serif';
    ctx.fillText('POSITION', 118, 36);
    ctx.fillStyle = player.pos === 1 ? '#ffd27a' : PALETTE.hudText;
    ctx.font = 'bold 34px Arial, sans-serif';
    ctx.fillText(ordinal(player.pos), 118, 70);
    ctx.fillStyle = 'rgba(255,246,224,0.75)';
    ctx.font = '13px Arial, sans-serif';
    ctx.fillText('of 8  •  ' + TRACK_NAME, 28, 94);
    // Top-centre: race time + message.
    panel(W / 2 - 110, 12, 220, 52);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 26px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(fmtTime(hudTime), W / 2, 46);
    ctx.textAlign = 'left';
    // Bottom-left: lap times.
    panel(14, H - 92, 250, 80);
    ctx.fillStyle = PALETTE.hudAccent;
    ctx.font = 'bold 13px Arial, sans-serif';
    ctx.fillText('LAST LAP', 28, H - 66);
    ctx.fillText('BEST LAP', 28, H - 36);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 17px Arial, sans-serif';
    ctx.fillText(fmtTime(player.lastLap), 130, H - 64);
    ctx.fillText(fmtTime(player.bestLap), 130, H - 34);
    // Bottom-right: big speed.
    panel(W - 214, H - 108, 200, 96);
    ctx.fillStyle = PALETTE.hudAccent;
    ctx.font = 'bold 14px Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('SPEED', W - 28, H - 84);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 52px Arial, sans-serif';
    ctx.fillText(String(hudSpeed), W - 28, H - 34);
    ctx.font = 'bold 15px Arial, sans-serif';
    ctx.fillStyle = 'rgba(255,246,224,0.8)';
    ctx.fillText('km/h', W - 28, H - 16);
    ctx.textAlign = 'left';
    // Minimap top-right.
    drawMinimap(race, W - 224, 76, 210, 138);
    // Centre messages.
    if (race.message && race.messageT > 0) {
      ctx.textAlign = 'center';
      ctx.font = 'bold 44px Arial, sans-serif';
      ctx.fillStyle = 'rgba(12,10,24,0.55)';
      ctx.fillText(race.message, W / 2 + 3, 178);
      ctx.fillStyle = race.message === 'GO!' ? '#7CFC98' : '#ffd27a';
      ctx.fillText(race.message, W / 2, 175);
      ctx.textAlign = 'left';
    }
    if (player.wrongWay) {
      ctx.textAlign = 'center';
      ctx.font = 'bold 34px Arial, sans-serif';
      ctx.fillStyle = '#ff5a4e';
      ctx.fillText('⚠ WRONG WAY — TURN AROUND', W / 2, 230);
      ctx.textAlign = 'left';
    }
    // Countdown lights, high on screen so they never cover the grid.
    if (race.phase === 'countdown') {
      const lit = race.countdownStage;
      for (let i = 0; i < 3; i++) {
        const cxp = W / 2 - 70 + i * 70;
        const on = lit >= 3 - i;
        ctx.fillStyle = 'rgba(12,10,24,0.7)';
        ctx.beginPath();
        ctx.arc(cxp, 190, 30, 0, TAU);
        ctx.fill();
        ctx.fillStyle = on ? '#ff3b30' : '#4a2020';
        ctx.beginPath();
        ctx.arc(cxp, 190, 24, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = '#fff6e0';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.hudText;
      ctx.font = 'bold 26px Arial, sans-serif';
      ctx.fillText('GET READY…', W / 2, 250);
      ctx.textAlign = 'left';
    }
    // Off-track hint.
    if (player.offTrack && race.phase === 'racing') {
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255,246,224,0.9)';
      ctx.font = 'bold 18px Arial, sans-serif';
      ctx.fillText('OFF TRACK — SLOWING DOWN', W / 2, H - 130);
      ctx.textAlign = 'left';
    }
    // Speed lines at high speed.
    const spd = Math.abs(player.speed);
    if (spd > 420 && race.phase === 'racing') {
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU + race.time * 0.7;
        const r1 = 300 + (i % 3) * 30;
        const r2 = r1 + 26 + (spd - 420) * 0.12;
        ctx.beginPath();
        ctx.moveTo(W / 2 + Math.cos(a) * r1, H / 2 + Math.sin(a) * r1 * 0.7);
        ctx.lineTo(W / 2 + Math.cos(a) * r2, H / 2 + Math.sin(a) * r2 * 0.7);
        ctx.stroke();
      }
    }
  }

  function drawMinimap(race, x, y, w, h) {
    const track = race.track;
    panel(x, y, w, h);
    ctx.fillStyle = PALETTE.hudAccent;
    ctx.font = 'bold 12px Arial, sans-serif';
    ctx.fillText('COPPERLINE RIDGE', x + 10, y + 16);
    const b = track.bounds;
    const sx = (w - 20) / (b.maxX - b.minX);
    const sy = (h - 34) / (b.maxY - b.minY);
    const s = Math.min(sx, sy);
    const ox = x + 10 + ((w - 20) - (b.maxX - b.minX) * s) / 2;
    const oy = y + 26 + ((h - 34) - (b.maxY - b.minY) * s) / 2;
    const mx = (wx) => ox + (wx - b.minX) * s;
    const my = (wy) => oy + (wy - b.minY) * s;
    ctx.strokeStyle = '#c9c2b2';
    ctx.lineWidth = 3;
    ctx.beginPath();
    track.pts.forEach((p, i) => {
      if (i === 0) ctx.moveTo(mx(p[0]), my(p[1]));
      else ctx.lineTo(mx(p[0]), my(p[1]));
    });
    ctx.closePath();
    ctx.stroke();
    // Start line tick.
    const sp = pointAt(track, track.startS);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(mx(sp.x), my(sp.y), 3.5, 0, TAU);
    ctx.fill();
    for (const car of race.cars) {
      ctx.fillStyle = car.driver.colour;
      ctx.beginPath();
      ctx.arc(mx(car.x), my(car.y), car.index === 0 ? 5 : 3.5, 0, TAU);
      ctx.fill();
      if (car.index === 0) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
  }

  // ---- screens ---------------------------------------------------------
  function drawMenu(race, buttons, selectedColour) {
    // Sunset sky backdrop over the world.
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(43,26,78,0.88)');
    g.addColorStop(0.55, 'rgba(122,45,94,0.82)');
    g.addColorStop(1, 'rgba(232,99,60,0.85)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = PALETTE.sun;
    ctx.beginPath();
    ctx.arc(W - 120, 96, 48, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,210,122,0.35)';
    ctx.beginPath();
    ctx.arc(W - 120, 96, 76, 0, TAU);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff6e0';
    ctx.font = 'bold 64px Arial, sans-serif';
    ctx.fillText(GAME_TITLE, W / 2, 130);
    ctx.fillStyle = PALETTE.hudAccent;
    ctx.font = 'bold 22px Arial, sans-serif';
    ctx.fillText('A sunset mountain-ridge circuit  •  8 cars  •  3 laps  •  one winner', W / 2, 168);
    ctx.fillStyle = 'rgba(255,246,224,0.9)';
    ctx.font = '18px Arial, sans-serif';
    ctx.fillText('Out-brake the field into the hairpin, ride the boost pads,', W / 2, 210);
    ctx.fillText('and take the chequered flag on Copperline Ridge.', W / 2, 236);
    // Buttons.
    for (const b of buttons) {
      ctx.fillStyle = b.hover ? '#ffb347' : 'rgba(12,10,24,0.78)';
      ctx.beginPath();
      ctx.roundRect(b.x, b.y, b.w, b.h, 12);
      ctx.fill();
      ctx.strokeStyle = PALETTE.hudAccent;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = b.hover ? '#1c1420' : '#fff6e0';
      ctx.font = 'bold 22px Arial, sans-serif';
      ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 8);
    }
    // Colour picker.
    ctx.fillStyle = 'rgba(255,246,224,0.9)';
    ctx.font = 'bold 16px Arial, sans-serif';
    ctx.fillText('PICK YOUR CAR COLOUR', W / 2, 500);
    const colours = ['#ff7a1a', '#e8384f', '#2f9e44', '#1971c2', '#f08c00', '#9c36b5', '#12b886', '#868e96'];
    colours.forEach((c, i) => {
      const cxp = W / 2 - 175 + i * 50;
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(cxp, 530, c === selectedColour ? 20 : 16, 0, TAU);
      ctx.fill();
      if (c === selectedColour) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3;
        ctx.stroke();
      }
    });
    ctx.fillStyle = 'rgba(255,246,224,0.75)';
    ctx.font = '15px Arial, sans-serif';
    ctx.fillText('Arrows / WASD drive  •  Space handbrake  •  P pause  •  R restart  •  M mute', W / 2, 600);
    ctx.fillText('Click START RACE, or press Enter.', W / 2, 626);
    ctx.textAlign = 'left';
  }

  function drawHelp() {
    ctx.fillStyle = 'rgba(12,10,24,0.88)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff6e0';
    ctx.font = 'bold 40px Arial, sans-serif';
    ctx.fillText('HOW TO PLAY', W / 2, 110);
    const lines = [
      'GOAL — Finish 3 laps of Copperline Ridge ahead of 7 rivals.',
      '',
      'DRIVE — Up / W accelerate, Down / S brake and reverse,',
      'Left / Right (or A / D) steer. Space is the handbrake: tap it to',
      'drift the hairpin, but it bleeds speed.',
      '',
      'TRACK — Stay on the asphalt. The dirt runoff slows you hard and',
      'the rock wall scrubs your speed. Cyan chevrons are BOOST pads.',
      '',
      'RACE CRAFT — Brake early for the hairpin, carry speed through',
      'the S-bends, and slipstream the car ahead on the straight.',
      'Wrong-way driving flashes a warning. First across the line wins.',
      '',
      'KEYS — P pause, R restart, M mute, Enter start.',
    ];
    ctx.font = '19px Arial, sans-serif';
    ctx.fillStyle = 'rgba(255,246,224,0.92)';
    lines.forEach((ln, i) => ctx.fillText(ln, W / 2, 170 + i * 32));
    ctx.fillStyle = PALETTE.hudAccent;
    ctx.font = 'bold 20px Arial, sans-serif';
    ctx.fillText('Click anywhere to go back', W / 2, 640);
    ctx.textAlign = 'left';
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(10,8,20,0.62)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff6e0';
    ctx.font = 'bold 52px Arial, sans-serif';
    ctx.fillText('PAUSED', W / 2, 300);
    ctx.font = '20px Arial, sans-serif';
    ctx.fillStyle = 'rgba(255,246,224,0.85)';
    ctx.fillText('P / Esc resume  •  R restart  •  M mute', W / 2, 350);
    ctx.textAlign = 'left';
  }

  function drawResults(race) {
    const r = race.results;
    ctx.fillStyle = 'rgba(10,8,20,0.78)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd27a';
    ctx.font = 'bold 46px Arial, sans-serif';
    ctx.fillText('🏁  RACE COMPLETE  🏁', W / 2, 90);
    ctx.fillStyle = '#fff6e0';
    ctx.font = 'bold 30px Arial, sans-serif';
    ctx.fillText('You finished ' + ordinal(r.playerPos) + ' of 8', W / 2, 140);
    ctx.font = '20px Arial, sans-serif';
    ctx.fillStyle = 'rgba(255,246,224,0.9)';
    ctx.fillText('Total time ' + fmtTime(r.playerTime) + '   •   Best lap ' + fmtTime(r.playerBest), W / 2, 172);
    // Table.
    const tx = W / 2 - 330;
    const ty = 210;
    ctx.textAlign = 'left';
    ctx.font = 'bold 16px Arial, sans-serif';
    ctx.fillStyle = PALETTE.hudAccent;
    ctx.fillText('POS', tx, ty);
    ctx.fillText('DRIVER', tx + 70, ty);
    ctx.fillText('TOTAL', tx + 280, ty);
    ctx.fillText('BEST LAP', tx + 430, ty);
    ctx.fillText('LAP 1', tx + 540, ty);
    ctx.strokeStyle = 'rgba(255,179,71,0.5)';
    ctx.beginPath();
    ctx.moveTo(tx, ty + 10);
    ctx.lineTo(tx + 660, ty + 10);
    ctx.stroke();
    ctx.font = '18px Arial, sans-serif';
    r.order.forEach((row, i) => {
      const y = ty + 42 + i * 34;
      const you = row.name === 'YOU';
      if (you) {
        ctx.fillStyle = 'rgba(255,179,71,0.16)';
        ctx.fillRect(tx - 10, y - 22, 680, 30);
      }
      ctx.fillStyle = you ? '#ffd27a' : '#fff6e0';
      ctx.fillText(ordinal(row.pos), tx, y);
      ctx.fillStyle = row.colour;
      ctx.beginPath();
      ctx.arc(tx + 56, y - 6, 7, 0, TAU);
      ctx.fill();
      ctx.fillStyle = you ? '#ffd27a' : '#fff6e0';
      ctx.fillText(row.name, tx + 70, y);
      ctx.fillText(fmtTime(row.totalTime), tx + 280, y);
      ctx.fillText(fmtTime(row.bestLap), tx + 430, y);
      ctx.fillText(fmtTime(row.lapTimes[0]), tx + 540, y);
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.hudAccent;
    ctx.font = 'bold 20px Arial, sans-serif';
    ctx.fillText('Press R to race again  •  Click to return to the menu', W / 2, 560);
    ctx.textAlign = 'left';
  }

  // ---- main entry ------------------------------------------------------
  function draw(race, view, fx, screen, buttons, selectedColour) {
    ctx.save();
    // World-space drawing with the camera transform.
    ctx.translate(W / 2, H / 2);
    ctx.scale(view.zoom, view.zoom);
    ctx.translate(-view.cx, -view.cy);
    drawTerrain(view, race.track);
    drawTrack(race.track);
    drawScenery(race.track);
    drawSkids(fx);
    // Cars, furthest first so the player draws on top.
    const sorted = [...race.cars].sort((a, b) => (a.index === 0 ? 1 : 0) - (b.index === 0 ? 1 : 0));
    for (const car of sorted) drawCar(car, car.index === 0);
    ctx.restore();
    // Sunset glow, screen space.
    const glow = ctx.createRadialGradient(W - 180, 110, 10, W - 180, 110, 320);
    glow.addColorStop(0, 'rgba(255,190,90,0.20)');
    glow.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
    if (screen === 'menu') drawMenu(race, buttons, selectedColour);
    else if (screen === 'help') drawHelp();
    else {
      drawHUD(race, view);
      if (screen === 'paused') drawPaused();
      if (screen === 'finished') drawResults(race);
    }
  }

  return { draw, fmtTime, ordinal, W, H };
}
