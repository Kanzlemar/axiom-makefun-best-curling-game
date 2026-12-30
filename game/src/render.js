// Renders the curling sheet and stones. Pure drawing: reads state, writes pixels.
// Coordinates are in sheet space (FIELD); the canvas is sized to FIELD and CSS scales it.

import { DELIVERY, FIELD, MATCH, PALETTE, RINK, STONE, SWEEP } from './config.js';
import { PHASE, activeStones, runningStone } from './state.js';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = FIELD.width;
  canvas.height = FIELD.height;

  function clear() {
    ctx.clearRect(0, 0, FIELD.width, FIELD.height);
  }

  function drawSheet() {
    // Ice base
    ctx.fillStyle = PALETTE.ice;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);

    // subtle horizontal sheen bands
    for (let y = 0; y < FIELD.height; y += 80) {
      ctx.fillStyle = y % 160 === 0 ? 'rgba(255,255,255,0.25)' : 'rgba(180,210,230,0.12)';
      ctx.fillRect(0, y, FIELD.width, 40);
    }

    // Sheet border
    ctx.strokeStyle = PALETTE.sheetBorder;
    ctx.lineWidth = 4;
    ctx.strokeRect(RINK.left, RINK.top, RINK.right - RINK.left, RINK.bottom - RINK.top);

    // Side margins (darker)
    ctx.fillStyle = '#b7ccd9';
    ctx.fillRect(0, 0, RINK.left, FIELD.height);
    ctx.fillRect(RINK.right, 0, FIELD.width - RINK.right, FIELD.height);
    ctx.fillRect(RINK.left, 0, RINK.right - RINK.left, RINK.top);
    ctx.fillRect(RINK.left, RINK.bottom, RINK.right - RINK.left, FIELD.height - RINK.bottom);

    drawHouse();
    drawLines();
    drawHack();
    drawLabels();
  }

  function drawHouse() {
    const x = RINK.houseX;
    const y = RINK.teeY;
    const colors = ['#2f6fb0', '#eef5fa', '#d84a45', '#eef5fa']; // outer to inner (12,8,4,button)
    const radii = RINK.rings;
    for (let i = 0; i < radii.length; i++) {
      ctx.beginPath();
      ctx.arc(x, y, radii[i], 0, Math.PI * 2);
      ctx.fillStyle = colors[i];
      ctx.fill();
      ctx.strokeStyle = 'rgba(40,60,75,0.25)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    // button dot
    ctx.beginPath();
    ctx.arc(x, y, 3, 0, Math.PI * 2);
    ctx.fillStyle = '#2f6fb0';
    ctx.fill();
  }

  function drawLines() {
    const l = RINK.left;
    const r = RINK.right;
    ctx.lineWidth = 2;

    // Tee line (horizontal through button)
    ctx.strokeStyle = PALETTE.tee;
    ctx.lineWidth = 2.5;
    line(l, RINK.teeY, r, RINK.teeY);

    // Center line
    ctx.strokeStyle = 'rgba(47,111,176,0.55)';
    ctx.lineWidth = 1.5;
    line(RINK.houseX, RINK.top, RINK.houseX, RINK.bottom);

    // Back line
    ctx.strokeStyle = PALETTE.back;
    ctx.lineWidth = 2;
    line(l, RINK.backY, r, RINK.backY);

    // Hog lines
    ctx.strokeStyle = PALETTE.hog;
    ctx.lineWidth = 3;
    line(l, RINK.hogFarY, r, RINK.hogFarY);
    line(l, RINK.hogNearY, r, RINK.hogNearY);

    // Hog line labels
    ctx.fillStyle = 'rgba(204,51,68,0.7)';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText('HOG', l + 6, RINK.hogFarY - 4);
    ctx.fillText('HOG', l + 6, RINK.hogNearY - 4);
  }

  function drawHack() {
    const x = RINK.houseX;
    const y = RINK.hackY;
    ctx.strokeStyle = PALETTE.hack;
    ctx.lineWidth = 3;
    // hack footrests
    line(x - 18, y, x - 2, y);
    line(x + 2, y, x + 18, y);
    line(x - 18, y, x - 18, y + 14);
    line(x - 2, y, x - 2, y + 14);
    line(x + 2, y, x + 2, y + 14);
    line(x + 18, y, x + 18, y + 14);
    // center notch
    ctx.fillStyle = 'rgba(60,70,80,0.5)';
    ctx.fillRect(x - 2, y, 4, 10);
  }

  function drawLabels() {
    ctx.fillStyle = 'rgba(40,70,95,0.45)';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('HOUSE', RINK.houseX, RINK.teeY + RINK.rings[0] + 22);
  }

  function line(x1, y1, x2, y2) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  function drawStone(stone, options = {}) {
    const { ghost = false, alpha = 1 } = options;
    const x = stone.x;
    const y = stone.y;
    const r = stone.radius;
    const team = MATCH.teams[stone.team];
    ctx.save();
    ctx.globalAlpha = alpha;

    // shadow
    if (!ghost) {
      ctx.beginPath();
      ctx.arc(x + 2, y + 3, r + 1, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(20,30,40,0.18)';
      ctx.fill();
    }

    // granite body
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = '#7a8288';
    ctx.fill();
    ctx.strokeStyle = '#3f474d';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // colored band
    ctx.beginPath();
    ctx.arc(x, y, r - 4, 0, Math.PI * 2);
    ctx.fillStyle = team.color;
    ctx.fill();
    ctx.strokeStyle = team.dark;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // inner granite top
    ctx.beginPath();
    ctx.arc(x, y, r - 9, 0, Math.PI * 2);
    ctx.fillStyle = '#9aa3aa';
    ctx.fill();
    ctx.strokeStyle = '#6b757c';
    ctx.lineWidth = 1;
    ctx.stroke();

    // handle
    const handleAngle = ghost ? -Math.PI / 2 : (stone.spin >= 0 ? -0.45 : Math.PI + 0.45);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(handleAngle);
    ctx.strokeStyle = team.dark;
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-6, 0);
    ctx.lineTo(6, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-6, 0);
    ctx.lineTo(-6, -5);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.lineTo(6, -5);
    ctx.stroke();
    ctx.restore();

    // highlight
    ctx.beginPath();
    ctx.arc(x - r * 0.28, y - r * 0.28, r * 0.25, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.fill();

    ctx.restore();
  }

  function drawStones(state) {
    // draw settled stones first, running stone last
    const run = runningStone(state);
    const stones = activeStones(state);
    for (const s of stones) {
      if (run && s.id === run.id) continue;
      drawStone(s);
    }
    if (run && run.inPlay) {
      // glow under running stone
      ctx.beginPath();
      ctx.arc(run.x, run.y, run.radius + 6, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.fill();
      drawStone(run);
    }
  }

  function drawAim(state) {
    if (state.phase !== PHASE.AIM && state.phase !== PHASE.POWER) return;
    const x = RINK.startX;
    const y = RINK.startY;
    const aim = state.aim;
    const power = state.power;
    const maxLen = 520;
    const minLen = 180;
    const t = (power - DELIVERY.minPower) / (DELIVERY.maxPower - DELIVERY.minPower);
    const len = minLen + t * (maxLen - minLen);

    // aim line
    ctx.save();
    ctx.strokeStyle = 'rgba(47, 111, 176, 0.7)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 7]);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(aim) * len, y + Math.sin(aim) * len);
    ctx.stroke();
    ctx.setLineDash([]);

    // target ghost stone at approximate landing based on power (simple visual cue)
    const ghostDist = 120 + t * 760;
    const gx = x + Math.cos(aim) * Math.min(ghostDist, 1150);
    const gy = y + Math.sin(aim) * Math.min(ghostDist, 1150);
    // clamp to sheet
    const cgx = Math.max(RINK.left + STONE.radius, Math.min(RINK.right - STONE.radius, gx));
    const cgy = Math.max(RINK.top + STONE.radius, Math.min(RINK.bottom - STONE.radius, gy));
    drawStone({ x: cgx, y: cgy, radius: STONE.radius, team: state.turn, spin: state.spin }, { ghost: true, alpha: 0.35 });

    // delivery stone at hack
    drawStone({ x, y, radius: STONE.radius, team: state.turn, spin: state.spin }, { ghost: false, alpha: 0.95 });

    // broom hint behind hack stone
    ctx.fillStyle = 'rgba(80, 120, 150, 0.45)';
    ctx.fillRect(x - 3, y + 20, 6, 44);
    ctx.fillStyle = PALETTE.brushHead;
    ctx.fillRect(x - 16, y + 58, 32, 10);

    ctx.restore();
  }

  function drawSweep(state) {
    // Draw brush trails for any stone that has them.
    for (const s of activeStones(state)) {
      if (!s.trail || s.trail.length < 2) continue;
      ctx.save();
      ctx.strokeStyle = 'rgba(110, 200, 255, 0.55)';
      ctx.lineWidth = SWEEP.trailWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(s.trail[0].x, s.trail[0].y);
      for (let i = 1; i < s.trail.length; i++) ctx.lineTo(s.trail[i].x, s.trail[i].y);
      ctx.stroke();
      // inner glow
      ctx.strokeStyle = 'rgba(200, 240, 255, 0.7)';
      ctx.lineWidth = SWEEP.trailWidth * 0.35;
      ctx.stroke();
      ctx.restore();
    }

    // Active broom head near the running swept stone
    const run = runningStone(state);
    if (state.phase === PHASE.SWEEP && state.sweeping && run && run.inPlay) {
      const bx = run.x;
      const by = run.y + run.radius + 18;
      ctx.save();
      // glow
      ctx.fillStyle = 'rgba(120, 220, 255, 0.25)';
      ctx.beginPath();
      ctx.ellipse(bx, by + 4, 30, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      // handle
      ctx.strokeStyle = '#6b7c86';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(bx, by - 6);
      ctx.lineTo(bx + 10, by - 54);
      ctx.stroke();
      // head
      ctx.fillStyle = PALETTE.brushHead;
      ctx.fillRect(bx - 18, by - 8, 36, 14);
      ctx.strokeStyle = '#3e9bc7';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(bx - 18, by - 8, 36, 14);
      ctx.restore();

      // "SWEEP!" label
      ctx.save();
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(90, 210, 255, 0.95)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText('SWEEP!', bx, by - 58);
      ctx.restore();
    }
  }

  function drawPowerOnSheet(state) {
    if (state.phase !== PHASE.POWER) return;
    const x = RINK.houseX;
    const y = RINK.startY + 90;
    const w = 180;
    const h = 14;
    const t = (state.power - DELIVERY.minPower) / (DELIVERY.maxPower - DELIVERY.minPower);
    ctx.save();
    ctx.fillStyle = 'rgba(16,28,36,0.75)';
    roundRect(x - w / 2 - 10, y - 24, w + 20, 50, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(150,190,215,0.5)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#9fb0bc';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('WEIGHT', x, y - 6);
    // track
    ctx.fillStyle = '#0f1820';
    roundRect(x - w / 2, y, w, h, 6);
    ctx.fill();
    // fill
    const grad = ctx.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
    grad.addColorStop(0, '#4fa3d8');
    grad.addColorStop(1, '#f0c34a');
    ctx.fillStyle = grad;
    roundRect(x - w / 2, y, w * t, h, 6);
    ctx.fill();
    // marker
    ctx.fillStyle = '#fff';
    ctx.fillRect(x - w / 2 + w * t - 2, y - 3, 4, h + 6);
    ctx.restore();
  }

  function roundRect(x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function draw(state) {
    clear();
    drawSheet();
    drawSweep(state);
    drawStones(state);
    drawAim(state);
    drawPowerOnSheet(state);
  }

  return { draw };
}
