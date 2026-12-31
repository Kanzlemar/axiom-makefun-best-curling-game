// Canvas renderer for the curling sheet. Draws only; no game rules.
// Coordinates: world meters (physics) -> screen pixels. The sheet is shown top-down.
// Camera shows the full sheet with the house at the top.

import { SHEET, STONE } from './physics.js';
import { TEAM } from './state.js';

const COLORS = {
  ice: '#dceaf5',
  iceShadow: '#c9dbe9',
  pebble: 'rgba(255,255,255,0.35)',
  border: '#b7ccde',
  lineRed: '#cc4b4b',
  lineBlue: '#2f7dc0',
  ringBlue: '#3a86c8',
  ringWhite: '#f7fbff',
  ringRed: '#d85a5a',
  text: '#4e6b82',
  redStone: '#d9534f',
  redDark: '#a83e3b',
  yellowStone: '#f2c94c',
  yellowDark: '#c89f1f',
  handle: '#8a949e',
  shadow: 'rgba(20, 35, 50, 0.22)',
  aim: 'rgba(31, 95, 143, 0.75)',
  aimGhost: 'rgba(31, 95, 143, 0.18)',
  broom: '#d9772b',
  broomHead: '#2d3a45',
  trail: 'rgba(120, 200, 255, 0.0)',
};

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const cam = { x: 0, y: 0, scale: 1, w: 0, h: 0, dpr: 1 };
  const trail = []; // recent broom positions for glow trail
  const MAX_TRAIL = 28;

  function resize() {
    const dpr = window.devicePixelRatio || 1;
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    cam.dpr = dpr;
    cam.w = w;
    cam.h = h;

    // Fit whole sheet with margin.
    const margin = 28;
    const topHud = 118;
    const usableW = w - margin * 2;
    const usableH = h - topHud - margin - 20;
    const scale = Math.min(usableW / SHEET.width, usableH / SHEET.height);
    cam.scale = scale;
    cam.x = (w - SHEET.width * scale) / 2;
    cam.y = topHud + (usableH - SHEET.height * scale) / 2;
  }

  function toScreen(wx, wy) {
    // world: x centered at 0, y grows upward toward far house. Screen y grows down.
    // Map world y=0 (hack end) to bottom of sheet, y=SHEET.height to top.
    return {
      x: cam.x + (wx - (-SHEET.width / 2)) * cam.scale,
      y: cam.y + (SHEET.height - (wy - 0)) * cam.scale,
    };
  }

  function screenToWorld(sx, sy) {
    return {
      x: (sx - cam.x) / cam.scale + (-SHEET.width / 2),
      y: SHEET.height - (sy - cam.y) / cam.scale,
    };
  }

  function clear() {
    ctx.setTransform(cam.dpr, 0, 0, cam.dpr, 0, 0);
    ctx.clearRect(0, 0, cam.w, cam.h);
  }

  function drawSheet() {
    const tl = toScreen(-SHEET.width / 2, SHEET.height);
    const br = toScreen(SHEET.width / 2, 0);
    const w = br.x - tl.x;
    const h = br.y - tl.y;

    // Ice base
    ctx.save();
    ctx.fillStyle = COLORS.ice;
    roundRect(ctx, tl.x, tl.y, w, h, 10);
    ctx.fill();

    // subtle vertical sheen bands
    for (let i = 0; i < 8; i += 1) {
      const bx = tl.x + (i / 8) * w;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.18)' : 'rgba(120,160,190,0.045)';
      ctx.fillRect(bx, tl.y, w / 8, h);
    }

    // pebble dots
    for (let gy = 1; gy < SHEET.height; gy += 1.1) {
      for (let gx = -SHEET.width / 2 + 0.35; gx < SHEET.width / 2; gx += 0.8) {
        const jx = (Math.sin(gy * 12.9898 + gx * 78.233) * 43758.5453) % 1;
        const jy = (Math.sin(gy * 93.989 + gx * 47.12) * 127.1) % 1;
        const p = toScreen(gx + jx * 0.28, gy + jy * 0.28);
        ctx.fillStyle = (jx + jy) > 0 ? 'rgba(255,255,255,0.42)' : 'rgba(170,195,215,0.28)';
        ctx.fillRect(p.x, p.y, 1.6, 1.6);
      }
    }

    // border
    ctx.strokeStyle = COLORS.border;
    ctx.lineWidth = 2;
    roundRect(ctx, tl.x, tl.y, w, h, 10);
    ctx.stroke();
    ctx.restore();

    drawHouse();
    drawLines();
    drawHogLabels();
  }

  function drawLines() {
    const left = -SHEET.width / 2;
    const right = SHEET.width / 2;
    const line = (y, color, width, dash) => {
      const a = toScreen(left, y);
      const b = toScreen(right, y);
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.setLineDash(dash || []);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.restore();
    };
    // center line
    const top = toScreen(0, SHEET.height);
    const bot = toScreen(0, 0);
    ctx.save();
    ctx.strokeStyle = 'rgba(80,120,155,0.35)';
    ctx.lineWidth = 1;
    ctx.setLineDash([8, 8]);
    ctx.beginPath(); ctx.moveTo(top.x, top.y); ctx.lineTo(bot.x, bot.y); ctx.stroke();
    ctx.restore();

    line(SHEET.teeY, COLORS.lineRed, 2);
    line(SHEET.backY, 'rgba(90,120,150,0.7)', 1.5);
    line(SHEET.hogY, COLORS.lineBlue, 2.5);
    // hack line
    line(1.2, 'rgba(90,120,150,0.35)', 1);

    // side labels area ticks
    ctx.save();
    ctx.fillStyle = COLORS.text;
    ctx.font = '10px Avenir Next, Gill Sans, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const hog = toScreen(right + 0.1, SHEET.hogY);
    ctx.fillText('HOG', hog.x - 38, hog.y);
    const tee = toScreen(right + 0.1, SHEET.teeY);
    ctx.fillText('TEE', tee.x - 34, tee.y);
    ctx.restore();
  }

  function drawHogLabels() {
    const p = toScreen(0, SHEET.hogY);
    ctx.save();
    ctx.strokeStyle = 'rgba(47,125,192,0.2)';
    ctx.lineWidth = 1;
    ctx.setLineDash([6, 6]);
    ctx.strokeRect(p.x - 120 * cam.scale / 20, p.y - 2, 1, 1); // noop
    ctx.restore();
  }

  function drawHouse() {
    const c = toScreen(SHEET.centerX, SHEET.teeY);
    const r = (m) => m * cam.scale;
    const rings = [
      { radius: SHEET.houseR.twelve, color: COLORS.ringBlue },
      { radius: SHEET.houseR.eight, color: COLORS.ringWhite },
      { radius: SHEET.houseR.four, color: COLORS.ringRed },
      { radius: SHEET.houseR.button, color: COLORS.ringWhite },
    ];
    for (const ring of rings) {
      ctx.beginPath();
      ctx.arc(c.x, c.y, r(ring.radius), 0, Math.PI * 2);
      ctx.fillStyle = ring.color;
      ctx.fill();
      ctx.strokeStyle = 'rgba(40,60,80,0.18)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    // button dot
    ctx.beginPath();
    ctx.arc(c.x, c.y, Math.max(2, r(0.05)), 0, Math.PI * 2);
    ctx.fillStyle = '#7a8a98';
    ctx.fill();
  }

  function drawStone(stone, isCurrent, aimState) {
    if (!stone.active || stone.removed) return;
    const p = toScreen(stone.x, stone.y);
    const r = STONE.radius * cam.scale;
    const isRed = stone.team === TEAM.RED;

    // shadow
    ctx.beginPath();
    ctx.ellipse(p.x + r * 0.25, p.y + r * 0.35, r * 1.02, r * 0.72, 0, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.shadow;
    ctx.fill();

    // body
    const bodyGrad = ctx.createRadialGradient(p.x - r * 0.3, p.y - r * 0.3, r * 0.2, p.x, p.y, r);
    if (isRed) { bodyGrad.addColorStop(0, '#f06a66'); bodyGrad.addColorStop(1, COLORS.redDark); }
    else { bodyGrad.addColorStop(0, '#ffe27a'); bodyGrad.addColorStop(1, COLORS.yellowDark); }
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fillStyle = bodyGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(35,40,45,0.35)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // running band
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 0.72, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // handle
    const angle = stone.moving ? Math.atan2(stone.vy, stone.vx) : -Math.PI / 2;
    const handleAngle = angle + (stone.spin || 1) * 0.35;
    const hx = Math.cos(handleAngle) * r * 0.45;
    const hy = -Math.sin(handleAngle) * r * 0.45;
    ctx.save();
    ctx.strokeStyle = COLORS.handle;
    ctx.lineWidth = Math.max(2, r * 0.28);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(p.x - hx, p.y - hy);
    ctx.lineTo(p.x + hx, p.y + hy);
    ctx.stroke();
    // handle nub
    ctx.fillStyle = '#eef3f7';
    ctx.beginPath();
    ctx.arc(p.x + hx, p.y + hy, Math.max(1.8, r * 0.2), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // current stone marker
    if (isCurrent && aimState) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + 4, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(42,122,181,0.7)';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  function drawAim(state, stone) {
    if (!stone || state.phase !== 'aim') return;
    const start = toScreen(stone.x, stone.y);
    // aim line to tee area and beyond
    const aimX = state.aim;
    const target = toScreen(aimX, SHEET.teeY);
    const far = toScreen(aimX * 0.9, SHEET.backY + 0.8);

    ctx.save();
    ctx.strokeStyle = COLORS.aimGhost;
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(far.x, far.y);
    ctx.stroke();

    ctx.strokeStyle = COLORS.aim;
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(far.x, far.y);
    ctx.stroke();
    ctx.setLineDash([]);

    // target marker
    ctx.beginPath();
    ctx.arc(target.x, target.y, 7, 0, Math.PI * 2);
    ctx.strokeStyle = COLORS.aim;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(target.x, target.y, 2, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.aim;
    ctx.fill();

    // curl arrow
    const curlDir = state.spin; // +1 in-turn shown as arrow curving rightward
    const mid = toScreen(aimX * 0.4, (stone.y + SHEET.teeY) / 2);
    ctx.strokeStyle = 'rgba(31,95,143,0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(mid.x, mid.y, 18, Math.PI * 0.15, Math.PI * 0.85, curlDir < 0);
    ctx.stroke();
    // arrow head
    const ahx = mid.x + Math.cos(curlDir < 0 ? Math.PI * 0.15 : Math.PI * 0.85) * 18;
    const ahy = mid.y + Math.sin(curlDir < 0 ? Math.PI * 0.15 : Math.PI * 0.85) * 18;
    ctx.fillStyle = 'rgba(31,95,143,0.8)';
    ctx.beginPath();
    ctx.arc(ahx, ahy, 3.5, 0, Math.PI * 2);
    ctx.fill();

    drawPowerMeter(state);
    ctx.restore();
  }

  function drawPowerMeter(state) {
    // Weight meter on left side of sheet.
    const anchor = toScreen(-SHEET.width / 2 - 0.35, 18);
    const x = anchor.x - 18;
    const y = anchor.y;
    const h = 180;
    const w = 14;
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    roundRect(ctx, x, y - h, w, h, 7);
    ctx.fill();
    ctx.strokeStyle = 'rgba(60,90,120,0.25)';
    ctx.lineWidth = 1;
    roundRect(ctx, x, y - h, w, h, 7);
    ctx.stroke();

    const t = (state.weight - 1.2) / (3.2 - 1.2);
    const fillH = h * clamp(t, 0, 1);
    const grad = ctx.createLinearGradient(0, y, 0, y - h);
    grad.addColorStop(0, '#6fb1de');
    grad.addColorStop(0.6, '#3f8fca');
    grad.addColorStop(1, '#e07a5f');
    ctx.fillStyle = grad;
    roundRect(ctx, x + 2, y - fillH + 2, w - 4, Math.max(0, fillH - 4), 5);
    ctx.fill();

    ctx.fillStyle = '#445d73';
    ctx.font = 'bold 10px Avenir Next, Gill Sans, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('WEIGHT', x + w / 2, y + 6);
    ctx.textBaseline = 'bottom';
    ctx.fillText(state.weight.toFixed(1), x + w / 2, y - h - 4);
    ctx.restore();
  }

  function pushTrail(stone, sweeping) {
    if (!sweeping || !stone || !stone.moving) {
      // fade trail
      if (trail.length > 0) trail.shift();
      return;
    }
    const p = toScreen(stone.x, stone.y + 0.35);
    trail.push({ x: p.x, y: p.y, age: 0 });
    if (trail.length > MAX_TRAIL) trail.shift();
    for (const t of trail) t.age += 1;
  }

  function drawBroom(stone, sweeping) {
    if (trail.length > 1) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 1; i < trail.length; i += 1) {
        const a = trail[i - 1];
        const b = trail[i];
        const alpha = (i / trail.length) * 0.30;
        ctx.strokeStyle = `rgba(110, 205, 255, ${alpha})`;
        ctx.lineWidth = 14;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      for (let i = 1; i < trail.length; i += 1) {
        const a = trail[i - 1];
        const b = trail[i];
        const alpha = (i / trail.length) * 0.60;
        ctx.strokeStyle = `rgba(185, 240, 255, ${alpha})`;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (!sweeping || !stone || !stone.moving) return;
    const p = toScreen(stone.x, stone.y + 0.58);
    const wobble = Math.sin(performance.now() * 0.022) * 5;

    ctx.save();
    ctx.strokeStyle = COLORS.broom;
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(p.x - 7 + wobble, p.y + 30);
    ctx.lineTo(p.x + 2 + wobble, p.y - 2);
    ctx.stroke();
    ctx.translate(p.x + wobble, p.y);
    ctx.rotate(-0.18);
    ctx.fillStyle = COLORS.broomHead;
    roundRect(ctx, -15, -4, 30, 11, 3);
    ctx.fill();
    ctx.fillStyle = '#8ad9ff';
    ctx.globalAlpha = 0.85;
    roundRect(ctx, -13, 4, 26, 4, 1.5);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function draw(state) {
    clear();
    drawSheet();
    drawAim(state, getCurrentStoneFromState(state));

    // draw settled stones first, moving/current last
    const stones = state.stones.slice().sort((a, b) => (a.moving === b.moving ? 0 : a.moving ? 1 : -1));
    for (const stone of stones) {
      drawStone(stone, stone.id === state.currentStoneId, state.phase === 'aim');
    }

    const current = getCurrentStoneFromState(state);
    pushTrail(current, state.sweeping && current && current.moving);
    drawBroom(current, state.sweeping && current && current.moving);

    // hack marker
    const hack = toScreen(0, 1.2);
    ctx.save();
    ctx.strokeStyle = 'rgba(70, 95, 120, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(hack.x - 10, hack.y);
    ctx.lineTo(hack.x + 10, hack.y);
    ctx.moveTo(hack.x, hack.y - 10);
    ctx.lineTo(hack.x, hack.y + 10);
    ctx.stroke();
    ctx.restore();
  }

  function getCurrentStoneFromState(state) {
    return state.stones.find((s) => s.id === state.currentStoneId) || null;
  }

  return { resize, draw, screenToWorld, toScreen, cam, trail };
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}
