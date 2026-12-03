// Everything drawn: the circuit, the cars, the skid marks and sparks, the HUD with lap,
// speed, position and timers, the minimap, the countdown lights, and the title, pause
// and results screens. The canvas is a fixed 1280x720 logical area scaled to the window;
// the camera follows the player car with a little look-ahead.

import { CAR, FONT, LAPS, PALETTE, TRACK_HALF_WIDTH, WORLD } from './config.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const VIEW_W = 1280;
const VIEW_H = 720;
const KMH = 0.55;

export function kmh(speed) {
  return Math.round(speed * KMH);
}

export function formatMs(ms) {
  if (!ms || ms <= 0) return '--:--.---';
  const total = Math.floor(ms);
  const m = Math.floor(total / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const mm = total % 1000;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(mm).padStart(3, '0')}`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let dpr = 1;
  let grassPattern = null;

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = VIEW_W * dpr;
    canvas.height = VIEW_H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener('resize', resize);

  // A pre-rendered grass tile: mow stripes and a little speckle, so the big fill is cheap.
  // The speckle uses a fixed seed, so every load paints the same grass.
  function makeGrass() {
    const random = createRandom(1234);
    const tile = document.createElement('canvas');
    tile.width = 256;
    tile.height = 256;
    const g = tile.getContext('2d');
    g.fillStyle = PALETTE.grass;
    g.fillRect(0, 0, 256, 256);
    g.fillStyle = PALETTE.grassLight;
    g.fillRect(0, 0, 128, 256);
    g.fillStyle = PALETTE.grassDark;
    for (let i = 0; i < 260; i += 1) {
      g.globalAlpha = 0.16;
      g.fillRect(Math.floor(random() * 256), Math.floor(random() * 256), 3, 3);
    }
    g.globalAlpha = 1;
    return ctx.createPattern(tile, 'repeat');
  }
  grassPattern = makeGrass();

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawTrackPath(track, width) {
    ctx.beginPath();
    const s = track.samples;
    ctx.moveTo(s[0].x, s[0].y);
    for (let i = 1; i < s.length; i += 1) ctx.lineTo(s[i].x, s[i].y);
    ctx.closePath();
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
  }

  function drawKerbs(track) {
    // Red/white kerb dashes on the edge where the track bends hardest.
    ctx.save();
    ctx.lineWidth = 10;
    const s = track.samples;
    for (let i = 0; i < s.length; i += 8) {
      const a = s[i];
      const b = s[(i + 4) % s.length];
      const c = s[(i + 8) % s.length];
      const turn = Math.abs(((c.heading - a.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      if (turn < 0.09) continue;
      const side = (c.heading - a.heading + Math.PI * 3) % (Math.PI * 2) - Math.PI > 0 ? 1 : -1;
      const nx = Math.cos(a.heading + Math.PI / 2) * side;
      const ny = Math.sin(a.heading + Math.PI / 2) * side;
      ctx.strokeStyle = (i / 8) % 2 === 0 ? PALETTE.kerbRed : PALETTE.kerbWhite;
      ctx.beginPath();
      ctx.moveTo(a.x + nx * (TRACK_HALF_WIDTH - 5), a.y + ny * (TRACK_HALF_WIDTH - 5));
      ctx.lineTo(b.x + nx * (TRACK_HALF_WIDTH - 5), b.y + ny * (TRACK_HALF_WIDTH - 5));
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawStartLine(track) {
    const p = track.pointAt(0);
    const nx = Math.cos(p.heading + Math.PI / 2);
    const ny = Math.sin(p.heading + Math.PI / 2);
    const cells = 12;
    const cell = (TRACK_HALF_WIDTH * 2) / cells;
    for (let i = 0; i < cells; i += 1) {
      for (let j = 0; j < 2; j += 1) {
        ctx.fillStyle = (i + j) % 2 === 0 ? '#111111' : '#f5f5f5';
        const along = (j - 1) * 7;
        const lat = -TRACK_HALF_WIDTH + i * cell;
        const cx = p.x + Math.cos(p.heading) * along + nx * lat;
        const cy = p.y + Math.sin(p.heading) * along + ny * lat;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(p.heading);
        ctx.fillRect(0, 0, 7, cell + 0.5);
        ctx.restore();
      }
    }
  }

  function drawCar(car, isPlayer) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.heading);
    const L = CAR.length;
    const W = CAR.width;
    const body = car.def.color;
    const accent = car.def.accent;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.ellipse(2, 3, L / 2 + 3, W / 2 + 3, 0, 0, Math.PI * 2);
    ctx.fill();
    // Distinct silhouettes per car so rivals read at a glance.
    ctx.fillStyle = body;
    ctx.beginPath();
    if (car.def.shape === 'dart') {
      ctx.moveTo(L / 2, 0);
      ctx.lineTo(L / 2 - 12, -W / 2);
      ctx.lineTo(-L / 2 + 4, -W / 2 + 2);
      ctx.lineTo(-L / 2, 0);
      ctx.lineTo(-L / 2 + 4, W / 2 - 2);
      ctx.lineTo(L / 2 - 12, W / 2);
    } else if (car.def.shape === 'wedge') {
      ctx.moveTo(L / 2 - 4, 0);
      ctx.lineTo(L / 2 - 14, -W / 2);
      ctx.lineTo(-L / 2 + 8, -W / 2);
      ctx.lineTo(-L / 2, -W / 2 + 6);
      ctx.lineTo(-L / 2, W / 2 - 6);
      ctx.lineTo(-L / 2 + 8, W / 2);
      ctx.lineTo(L / 2 - 14, W / 2);
    } else {
      ctx.moveTo(L / 2 - 6, -W / 2 + 3);
      ctx.quadraticCurveTo(L / 2 + 2, 0, L / 2 - 6, W / 2 - 3);
      ctx.lineTo(-L / 2 + 6, W / 2 - 3);
      ctx.quadraticCurveTo(-L / 2 - 2, 0, -L / 2 + 6, -W / 2 + 3);
    }
    ctx.closePath();
    ctx.fill();
    // Cabin, stripe and number.
    ctx.fillStyle = 'rgba(16, 22, 30, 0.9)';
    roundRect(-8, -W / 2 + 5, 16, W - 10, 4);
    ctx.fill();
    ctx.fillStyle = accent;
    ctx.fillRect(L / 2 - 16, -2, 8, 4);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(car.def.number), -L / 2 + 8, 0);
    // Headlights.
    ctx.fillStyle = '#fff7c0';
    ctx.fillRect(L / 2 - 3, -W / 2 + 3, 3, 4);
    ctx.fillRect(L / 2 - 3, W / 2 - 7, 3, 4);
    ctx.restore();
    if (isPlayer) {
      ctx.save();
      ctx.translate(car.x, car.y);
      ctx.rotate(car.heading);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -W / 2 - 14);
      ctx.lineTo(-6, -W / 2 - 24);
      ctx.lineTo(6, -W / 2 - 24);
      ctx.closePath();
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.restore();
    }
  }

  function drawMinimap(world, x, y, w, h) {
    const track = world.track;
    const sx = w / WORLD.width;
    const sy = h / WORLD.height;
    const scale = Math.min(sx, sy);
    const ox = x + (w - WORLD.width * scale) / 2;
    const oy = y + (h - WORLD.height * scale) / 2;
    ctx.save();
    roundRect(x - 6, y - 6, w + 12, h + 12, 8);
    ctx.fillStyle = PALETTE.hudPanel;
    ctx.fill();
    ctx.strokeStyle = PALETTE.hudBorder;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.beginPath();
    const s = track.samples;
    ctx.moveTo(ox + s[0].x * scale, oy + s[0].y * scale);
    for (let i = 4; i < s.length; i += 4) ctx.lineTo(ox + s[i].x * scale, oy + s[i].y * scale);
    ctx.closePath();
    ctx.strokeStyle = '#c8ccd2';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.lineWidth = 2;
    ctx.stroke();
    world.cars.forEach((car) => {
      ctx.beginPath();
      ctx.arc(ox + car.x * scale, oy + car.y * scale, car === world.player ? 4.5 : 3, 0, Math.PI * 2);
      ctx.fillStyle = car.def.color;
      ctx.fill();
      if (car === world.player) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    });
    ctx.restore();
  }

  function panel(x, y, w, h) {
    roundRect(x, y, w, h, 10);
    ctx.fillStyle = PALETTE.hudPanel;
    ctx.fill();
    ctx.strokeStyle = PALETTE.hudBorder;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function drawHud(world, position) {
    const player = world.player;
    ctx.textBaseline = 'alphabetic';
    // Lap + position, top left.
    panel(16, 14, 218, 74);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '600 12px ' + FONT;
    ctx.textAlign = 'left';
    ctx.fillText('LAP', 30, 36);
    ctx.fillText('POSITION', 118, 36);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 26px ' + FONT;
    ctx.fillText(`${Math.min(player.lap, LAPS)} / ${LAPS}`, 30, 66);
    ctx.fillStyle = position === 1 ? PALETTE.gold : PALETTE.text;
    ctx.fillText(`${position} / ${world.cars.length}`, 118, 66);
    // Race time + best lap, top centre.
    panel(VIEW_W / 2 - 130, 14, 260, 74);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '600 12px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText('RACE TIME', VIEW_W / 2 - 62, 36);
    ctx.fillText('BEST LAP', VIEW_W / 2 + 62, 36);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 22px ' + FONT;
    ctx.fillText(formatMs(world.raceMs), VIEW_W / 2 - 62, 66);
    ctx.fillText(formatMs(player.bestLapMs || world.bestLapMs), VIEW_W / 2 + 62, 66);
    // Speed, bottom right.
    panel(VIEW_W - 196, VIEW_H - 92, 180, 78);
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 44px ' + FONT;
    ctx.fillText(String(kmh(player.speed)), VIEW_W - 66, VIEW_H - 34);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '600 13px ' + FONT;
    ctx.fillText('km/h', VIEW_W - 30, VIEW_H - 34);
    ctx.fillStyle = player.drift ? '#ffb020' : PALETTE.muted;
    ctx.font = 'bold 13px ' + FONT;
    ctx.textAlign = 'left';
    ctx.fillText(player.offTrack ? 'OFF TRACK' : player.drift ? 'DRIFT!' : 'GRIP', VIEW_W - 182, VIEW_H - 66);
    // Minimap, top right.
    drawMinimap(world, VIEW_W - 236, 102, 220, 146);
    // Lap / finish banner.
    if (world.messageMs > 0 && world.message) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, world.messageMs / 400);
      ctx.textAlign = 'center';
      ctx.font = 'bold 44px ' + FONT;
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = 'rgba(0,0,0,0.6)';
      ctx.shadowBlur = 12;
      ctx.fillText(world.message, VIEW_W / 2, 190);
      ctx.restore();
    }
  }

  function drawCountdown(world) {
    const elapsed = 3000 - world.countdownMs;
    const lit = Math.min(3, Math.floor(elapsed / 700) + 1);
    ctx.save();
    ctx.textAlign = 'center';
    panel(VIEW_W / 2 - 110, 110, 220, 100);
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.arc(VIEW_W / 2 - 56 + i * 56, 170, 24, 0, Math.PI * 2);
      ctx.fillStyle = i < lit ? '#ff3b30' : 'rgba(255,255,255,0.18)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 20px ' + FONT;
    ctx.fillText('GET READY', VIEW_W / 2, 132);
    ctx.restore();
  }

  function button(id, x, y, w, h, label) {
    roundRect(x, y, w, h, 10);
    ctx.fillStyle = '#f2c94c';
    ctx.fill();
    ctx.fillStyle = '#1c1c1c';
    ctx.font = 'bold 20px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w / 2, y + h / 2 + 1);
    ctx.textBaseline = 'alphabetic';
    return { id, x, y, w, h };
  }

  function drawTitle(world, bestLap, bestResult) {
    ctx.save();
    ctx.fillStyle = 'rgba(8, 12, 8, 0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.title;
    ctx.font = 'bold 64px ' + FONT;
    ctx.shadowColor = 'rgba(0,0,0,0.7)';
    ctx.shadowBlur = 18;
    ctx.fillText('SUNSET GRAND PRIX', VIEW_W / 2, 150);
    ctx.shadowBlur = 0;
    ctx.fillStyle = PALETTE.text;
    ctx.font = '600 22px ' + FONT;
    ctx.fillText('Five cars. Three laps. One sunset circuit — hairpin, S-curves, long straight.', VIEW_W / 2, 192);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '16px ' + FONT;
    ctx.fillText('Drive:  ↑ / W accelerate    ↓ / S brake & reverse    ← → / A D steer', VIEW_W / 2, 232);
    ctx.fillText('Brake early for the corners — the racing line rewards it.  P pause · M mute · R restart', VIEW_W / 2, 258);
    if (bestLap) {
      ctx.fillStyle = PALETTE.gold;
      ctx.font = 'bold 18px ' + FONT;
      ctx.fillText(`Best lap ${formatMs(bestLap)}${bestResult ? `  ·  Best finish ${bestResult}` : ''}`, VIEW_W / 2, 296);
    }
    const btns = [button('start', VIEW_W / 2 - 130, 330, 260, 58, 'START RACE')];
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '14px ' + FONT;
    ctx.fillText('Original circuit “Sunset Loop” · no network, no downloads — just you and four rivals.', VIEW_W / 2, 430);
    ctx.restore();
    return btns;
  }

  function drawPaused() {
    ctx.save();
    ctx.fillStyle = 'rgba(8, 12, 8, 0.6)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 52px ' + FONT;
    ctx.fillText('PAUSED', VIEW_W / 2, 300);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '18px ' + FONT;
    ctx.fillText('Press P or click to keep racing', VIEW_W / 2, 340);
    ctx.restore();
    return [button('resume', VIEW_W / 2 - 110, 370, 220, 54, 'RESUME')];
  }

  function drawResults(world) {
    const results = world.results || [];
    ctx.save();
    ctx.fillStyle = 'rgba(8, 12, 8, 0.72)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    const mine = results.find((r) => r.name === world.player.def.name);
    ctx.fillStyle = PALETTE.title;
    ctx.font = 'bold 52px ' + FONT;
    ctx.fillText(mine && mine.position === 1 ? 'YOU WIN!' : `FINISH — P${mine ? mine.position : '?'}`, VIEW_W / 2, 120);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '600 18px ' + FONT;
    ctx.fillText(`Your best lap ${formatMs(world.player.bestLapMs)}`, VIEW_W / 2, 152);
    panel(VIEW_W / 2 - 300, 180, 600, 40 + results.length * 44);
    ctx.textAlign = 'left';
    ctx.font = 'bold 17px ' + FONT;
    results.forEach((r, i) => {
      const y = 180 + 34 + i * 44;
      ctx.fillStyle = r.name === world.player.def.name ? PALETTE.gold : PALETTE.text;
      ctx.fillText(`${r.position}`, VIEW_W / 2 - 280, y);
      ctx.fillStyle = r.color;
      ctx.fillRect(VIEW_W / 2 - 252, y - 13, 14, 14);
      ctx.fillStyle = r.name === world.player.def.name ? PALETTE.gold : PALETTE.text;
      ctx.fillText(`${r.name}  #${r.number}`, VIEW_W / 2 - 228, y);
      ctx.textAlign = 'right';
      ctx.fillText(r.finished || r.position === 1 ? formatMs(r.timeMs) : `+${formatMs(r.timeMs - (results[0] ? results[0].timeMs : 0))}`, VIEW_W / 2 + 280, y);
      ctx.textAlign = 'left';
      ctx.fillStyle = PALETTE.muted;
      ctx.font = '15px ' + FONT;
      ctx.fillText(`best ${formatMs(r.bestLapMs)}`, VIEW_W / 2 + 48, y);
      ctx.font = 'bold 17px ' + FONT;
    });
    const btns = [
      button('again', VIEW_W / 2 - 230, 180 + 40 + results.length * 44 + 24, 220, 54, 'RACE AGAIN'),
      button('title', VIEW_W / 2 + 10, 180 + 40 + results.length * 44 + 24, 220, 54, 'TITLE SCREEN'),
    ];
    ctx.restore();
    return btns;
  }

  function drawWorld(world) {
    const player = world.player;
    const zoom = world.zoom || 1;
    const vw = VIEW_W / zoom;
    const vh = VIEW_H / zoom;
    const camX = Math.max(vw / 2, Math.min(WORLD.width - vw / 2, player.x + player.vx * 0.28));
    const camY = Math.max(vh / 2, Math.min(WORLD.height - vh / 2, player.y + player.vy * 0.28));
    ctx.save();
    ctx.translate(VIEW_W / 2, VIEW_H / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-camX, -camY);
    ctx.fillStyle = grassPattern;
    ctx.fillRect(camX - vw / 2 - 40, camY - vh / 2 - 40, vw + 80, vh + 80);
    drawTrackPath(world.track, TRACK_HALF_WIDTH * 2 + 26);
    ctx.strokeStyle = PALETTE.dirt;
    ctx.stroke();
    drawTrackPath(world.track, TRACK_HALF_WIDTH * 2 + 6);
    ctx.strokeStyle = PALETTE.asphaltEdge;
    ctx.stroke();
    drawTrackPath(world.track, TRACK_HALF_WIDTH * 2);
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.stroke();
    ctx.setLineDash([26, 26]);
    drawTrackPath(world.track, 3);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.stroke();
    ctx.setLineDash([]);
    drawKerbs(world.track);
    drawStartLine(world.track);
    // Skid marks.
    world.skids.forEach((s) => {
      ctx.save();
      ctx.globalAlpha = Math.max(0, s.life) * 0.55;
      ctx.strokeStyle = '#141414';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
      ctx.restore();
    });
    // Particles: sparks fly bright, dust hangs brown.
    world.particles.forEach((p) => {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.kind === 'spark' ? '#ffd94d' : '#a98a5f';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.kind === 'spark' ? 2.5 : 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
    // Rivals first, player on top.
    [...world.cars].sort((a, b) => (a === player ? 1 : b === player ? -1 : 0)).forEach((car) => drawCar(car, car === player));
    ctx.restore();
  }

  function drawTitleBackdrop(world) {
    // A slow overview of the whole circuit behind the title screen.
    ctx.save();
    const scale = Math.min(VIEW_W / (WORLD.width + 120), VIEW_H / (WORLD.height + 120));
    ctx.translate(VIEW_W / 2 - (WORLD.width * scale) / 2, VIEW_H / 2 - (WORLD.height * scale) / 2);
    ctx.scale(scale, scale);
    ctx.fillStyle = grassPattern;
    ctx.fillRect(-60, -60, WORLD.width + 120, WORLD.height + 120);
    drawTrackPath(world.track, TRACK_HALF_WIDTH * 2 + 26);
    ctx.strokeStyle = PALETTE.dirt;
    ctx.stroke();
    drawTrackPath(world.track, TRACK_HALF_WIDTH * 2 + 6);
    ctx.strokeStyle = PALETTE.asphaltEdge;
    ctx.stroke();
    drawTrackPath(world.track, TRACK_HALF_WIDTH * 2);
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.stroke();
    drawKerbs(world.track);
    drawStartLine(world.track);
    world.cars.forEach((car) => drawCar(car, car === world.player));
    ctx.restore();
  }

  let buttons = [];

  function draw(world, screen, bestLap, bestResult) {
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    buttons = [];
    if (screen === SCREEN_TITLE) {
      drawTitleBackdrop(world);
      buttons = drawTitle(world, bestLap, bestResult);
      return;
    }
    drawWorld(world);
    if (screen === SCREEN_PLAY) {
      const order = world.positions();
      const position = order.indexOf(world.player) + 1;
      drawHud(world, position);
      if (world.phase === 'countdown') drawCountdown(world);
    } else if (screen === SCREEN_PAUSED) {
      const order = world.positions();
      drawHud(world, order.indexOf(world.player) + 1);
      buttons = drawPaused();
    } else if (screen === SCREEN_OVER) {
      buttons = drawResults(world);
    }
  }

  return { draw, buttons: () => buttons, view: { width: VIEW_W, height: VIEW_H } };
}
