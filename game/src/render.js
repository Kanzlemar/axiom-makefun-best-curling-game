// Canvas renderer for Frostline Curling Club: top-down sheet, stones, HUD, and overlays.
// Draws only from state; no game rules live here.

import { SHEET, RULES, TEAM_RED, TEAM_YELLOW, stonesLeft, formatScore, currentStone } from './state.js';
import { STONE_R } from './physics.js';

const W = SHEET.width;
const H = SHEET.height;

const COLORS = {
  ice: '#d7ebf6',
  iceShadow: '#bfd7e6',
  border: '#f3f8fb',
  lineRed: '#cc3f3f',
  lineBlue: '#2f74c4',
  ringBlue: '#2f7fd6',
  ringWhite: '#f7fbfd',
  ringRed: '#d94a4a',
  text: '#1a2a33',
  textLight: '#edf6fb',
  muted: '#5f7482',
  panel: 'rgba(10, 24, 36, 0.84)',
  panelLight: 'rgba(245, 250, 253, 0.9)',
  red: '#e24b4b',
  redDark: '#9f2f2f',
  yellow: '#f0c83a',
  yellowDark: '#b88910',
  broom: '#d98b3a',
  broomHead: '#5a4638',
  trail: 'rgba(90, 235, 255, 0.72)',
  trailGlow: 'rgba(90, 235, 255, 0.24)',
};

function teamColor(team) {
  return team === TEAM_RED ? COLORS.red : COLORS.yellow;
}
function teamDark(team) {
  return team === TEAM_RED ? COLORS.redDark : COLORS.yellowDark;
}
function teamName(team) {
  return team === TEAM_RED ? 'Red' : 'Yellow';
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

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function clear() {
    ctx.clearRect(0, 0, W, H);
  }

  function drawSheet() {
    // Ice base
    ctx.fillStyle = COLORS.ice;
    ctx.fillRect(0, 0, W, H);

    // subtle frost bands
    for (let i = 0; i < 8; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.28)' : 'rgba(150,190,214,0.10)';
      ctx.fillRect(0, i * 100, W, 50);
    }
    // pebble texture dots (deterministic)
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    for (let y = 30; y < H - 30; y += 26) {
      for (let x = SHEET.margin + 20 + ((y % 52) ? 13 : 0); x < W - SHEET.margin - 20; x += 26) {
        ctx.fillRect(x, y, 2, 2);
      }
    }

    // Sheet boundary
    ctx.strokeStyle = '#b8ccd8';
    ctx.lineWidth = 4;
    roundRect(ctx, SHEET.margin, 20, W - SHEET.margin * 2, H - 40, 18);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.fill();

    // Center line
    ctx.strokeStyle = 'rgba(80,120,150,0.18)';
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 10]);
    ctx.beginPath();
    ctx.moveTo(SHEET.centerX, 30);
    ctx.lineTo(SHEET.centerX, H - 30);
    ctx.stroke();
    ctx.setLineDash([]);

    // Hog line
    ctx.strokeStyle = COLORS.lineRed;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(SHEET.margin + 20, SHEET.hogY);
    ctx.lineTo(W - SHEET.margin - 20, SHEET.hogY);
    ctx.stroke();
    ctx.fillStyle = '#4f6675';
    ctx.font = 'bold 16px "Trebuchet MS", "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('HOG LINE', SHEET.margin + 28, SHEET.hogY - 12);

    // Back line
    ctx.strokeStyle = '#7a8f9d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(SHEET.centerX - 150, SHEET.backY);
    ctx.lineTo(SHEET.centerX + 150, SHEET.backY);
    ctx.stroke();

    // Tee line across house
    ctx.strokeStyle = COLORS.lineBlue;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(SHEET.centerX - SHEET.house.r12 - 20, SHEET.house.y);
    ctx.lineTo(SHEET.centerX + SHEET.house.r12 + 20, SHEET.house.y);
    ctx.stroke();

    // House rings (12, 8, 4, button)
    const h = SHEET.house;
    const rings = [
      { r: h.r12, color: COLORS.ringBlue },
      { r: h.r8, color: COLORS.ringWhite },
      { r: h.r4, color: COLORS.ringRed },
      { r: h.rButton, color: COLORS.ringWhite },
    ];
    for (const ring of rings) {
      ctx.beginPath();
      ctx.arc(h.x, h.y, ring.r, 0, Math.PI * 2);
      ctx.fillStyle = ring.color;
      ctx.fill();
      ctx.strokeStyle = 'rgba(25,45,60,0.28)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
    // Button dot
    ctx.beginPath();
    ctx.arc(h.x, h.y, 3, 0, Math.PI * 2);
    ctx.fillStyle = '#6a7f8f';
    ctx.fill();

    // Hack / delivery area
    ctx.fillStyle = 'rgba(60,80,95,0.16)';
    roundRect(ctx, SHEET.centerX - 70, SHEET.hackY - 10, 140, 52, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(60,80,95,0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = COLORS.muted;
    ctx.textAlign = 'center';
    ctx.font = '15px "Trebuchet MS", "Segoe UI", sans-serif';
    ctx.fillText('HACK', SHEET.centerX, SHEET.hackY + 58);
  }

  function drawSweepTrail(state) {
    const trail = state.sweepTrail;
    if (!trail || trail.length < 2) return;
    ctx.save();
    for (let i = 1; i < trail.length; i += 1) {
      const p0 = trail[i - 1];
      const p1 = trail[i];
      const alpha = Math.max(0, 0.72 - p1.age * 0.18);
      if (alpha <= 0) continue;
      ctx.strokeStyle = `rgba(80, 220, 255, ${alpha * 0.35})`;
      ctx.lineWidth = 24;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();

      ctx.strokeStyle = `rgba(120, 235, 255, ${alpha})`;
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();

      ctx.strokeStyle = `rgba(225, 250, 255, ${alpha * 0.85})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(p0.x - 7, p0.y);
      ctx.lineTo(p1.x - 7, p1.y);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(p0.x + 7, p0.y);
      ctx.lineTo(p1.x + 7, p1.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawAimGuide(state) {
    if (state.phase !== 'aiming') return;
    const stone = currentStone(state);
    if (!stone) return;
    const x = stone.x;
    const y = stone.y;
    const aimX = state.input.aimX;
    const aimAngle = Math.atan2(SHEET.house.y - y, aimX - x);
    const power = state.input.power;
    const len = 120 + power * 260;
    const tx = x + Math.cos(aimAngle) * len;
    const ty = y + Math.sin(aimAngle) * len;

    // guide line
    ctx.save();
    ctx.strokeStyle = 'rgba(20, 55, 80, 0.45)';
    ctx.lineWidth = 3.5;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.moveTo(x, y - STONE_R - 2);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.setLineDash([]);
    // power dots
    for (let i = 1; i <= 8; i += 1) {
      const t = i / 8;
      const dx = x + (tx - x) * t;
      const dy = (y - STONE_R - 2) + (ty - (y - STONE_R - 2)) * t;
      ctx.beginPath();
      ctx.arc(dx, dy, 3, 0, Math.PI * 2);
      ctx.fillStyle = t <= power ? 'rgba(235,106,90,0.75)' : 'rgba(30,60,80,0.20)';
      ctx.fill();
    }

    // target ghost
    ctx.beginPath();
    ctx.arc(tx, ty, STONE_R, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(40,70,95,0.25)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // curl hint arrow
    const curlDir = state.input.spin;
    const midX = x + Math.cos(aimAngle) * (len * 0.55);
    const midY = y + Math.sin(aimAngle) * (len * 0.55);
    const perpX = -Math.sin(aimAngle) * curlDir * 36;
    const perpY = Math.cos(aimAngle) * curlDir * 36;
    ctx.strokeStyle = 'rgba(58, 127, 202, 0.8)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(midX - perpX * 0.4, midY - perpY * 0.4);
    ctx.quadraticCurveTo(midX + Math.cos(aimAngle) * 20, midY + Math.sin(aimAngle) * 20, midX + perpX, midY + perpY);
    ctx.stroke();
    // arrow head
    ctx.fillStyle = 'rgba(58, 127, 202, 0.8)';
    ctx.beginPath();
    ctx.arc(midX + perpX, midY + perpY, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawStone(stone, ghost = false) {
    const { x, y, team } = stone;
    ctx.save();
    if (ghost) ctx.globalAlpha = 0.45;

    ctx.beginPath();
    ctx.ellipse(x + 4, y + 5, STONE_R + 2, STONE_R - 1, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(15,25,35,0.22)';
    ctx.fill();

    const grad = ctx.createRadialGradient(x - 6, y - 7, 4, x, y, STONE_R + 1);
    grad.addColorStop(0, '#fbfcfc');
    grad.addColorStop(0.55, '#c2cace');
    grad.addColorStop(1, '#7b868d');
    ctx.beginPath();
    ctx.arc(x, y, STONE_R, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = '#5a676f';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(x, y, STONE_R - 5, 0, Math.PI * 2);
    ctx.strokeStyle = teamDark(team);
    ctx.lineWidth = 4.5;
    ctx.stroke();

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.35);
    ctx.fillStyle = teamColor(team);
    roundRect(ctx, -11, -5, 22, 10, 4);
    ctx.fill();
    ctx.strokeStyle = teamDark(team);
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = teamColor(team);
    ctx.fillRect(-3, -STONE_R + 2, 6, 8);
    ctx.strokeRect(-3, -STONE_R + 2, 6, 8);
    ctx.restore();

    // team label dot highlight
    ctx.beginPath();
    ctx.arc(x - 5, y - 5, 3, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fill();

    ctx.restore();
  }

  function drawStones(state) {
    // draw inactive current stone as ghost at hack
    const cur = currentStone(state);
    for (const stone of state.stones) {
      if (!stone.active) continue;
      drawStone(stone, false);
    }
    if (cur && !cur.active && state.phase === 'aiming') {
      drawStone({ ...cur, active: true }, true);
    }
  }

  function drawBroom(state) {
    const stone = state.stones.find((s) => s.active && !s.stopped && s.delivered);
    const aiming = state.phase === 'aiming' ? currentStone(state) : null;
    let bx;
    let by;
    let sweeping = false;
    if (stone) {
      bx = stone.x + 26;
      by = stone.y + 34;
      sweeping = !!stone.sweeping || state.input.sweeping;
    } else if (aiming && (state.demo === 'midend' || state.input.sweeping)) {
      const tip = state.sweepTrail && state.sweepTrail.length ? state.sweepTrail[state.sweepTrail.length - 1] : null;
      bx = tip ? tip.x + 24 : aiming.x + 26;
      by = tip ? tip.y + 10 : 560;
      sweeping = state.input.sweeping;
    } else if (aiming && state.demo === 'midend') {
      bx = SHEET.centerX + 190;
      by = 520;
      sweeping = false;
    } else {
      return;
    }

    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(-0.45);
    ctx.strokeStyle = '#c8ced3';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -58);
    ctx.lineTo(0, 8);
    ctx.stroke();
    ctx.strokeStyle = COLORS.broom;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(0, -52);
    ctx.lineTo(0, -28);
    ctx.stroke();
    ctx.fillStyle = sweeping ? '#ffd86a' : '#4f3f38';
    roundRect(ctx, -20, 8, 40, 15, 4);
    ctx.fill();
    ctx.strokeStyle = '#2f2622';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    if (sweeping) {
      ctx.fillStyle = 'rgba(120,235,255,0.34)';
      roundRect(ctx, -28, 20, 56, 20, 8);
      ctx.fill();
      ctx.strokeStyle = 'rgba(170,245,255,0.75)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-14, 24); ctx.lineTo(-10, 38);
      ctx.moveTo(0, 24); ctx.lineTo(0, 40);
      ctx.moveTo(14, 24); ctx.lineTo(10, 38);
      ctx.stroke();
    }
    ctx.restore();

    if (sweeping && (stone || state.demo === 'midend')) {
      ctx.save();
      ctx.fillStyle = 'rgba(175, 245, 255, 0.96)';
      ctx.font = 'bold 18px "Trebuchet MS", "Segoe UI", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('SWEEP!', bx + 20, by - 14);
      ctx.restore();
    }
  }

  function drawScoreboard(state) {
    const x = 40;
    const y = 16;
    const w = 452;
    const h = 98;
    ctx.save();
    roundRect(ctx, x, y, w, h, 12);
    ctx.fillStyle = COLORS.panel;
    ctx.fill();
    ctx.strokeStyle = 'rgba(160,220,245,0.22)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#f2f9fc';
    ctx.font = 'bold 21px "Trebuchet MS", "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('FROSTLINE CURLING CLUB', x + 16, y + 30);

    const scoreY = y + 60;
    function pill(px, team, score) {
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      roundRect(ctx, px, scoreY - 26, 124, 42, 9);
      ctx.fill();
      ctx.strokeStyle = teamColor(team);
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(px + 20, scoreY - 5, 10, 0, Math.PI * 2);
      ctx.fillStyle = teamColor(team);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = COLORS.textLight;
      ctx.font = 'bold 18px "Trebuchet MS", "Segoe UI", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(teamName(team), px + 38, scoreY + 2);
      ctx.textAlign = 'right';
      ctx.font = 'bold 28px "Trebuchet MS", "Segoe UI", sans-serif';
      ctx.fillText(String(score), px + 112, scoreY + 5);
    }
    pill(x + 16, TEAM_RED, state.scores[TEAM_RED]);
    pill(x + 152, TEAM_YELLOW, state.scores[TEAM_YELLOW]);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#d9ecf5';
    ctx.font = 'bold 16px "Trebuchet MS", "Segoe UI", sans-serif';
    ctx.fillText(`END ${state.end} / ${state.endsTotal}`, x + 296, y + 48);
    const hammerTeam = state.hammer;
    ctx.fillStyle = teamColor(hammerTeam);
    ctx.font = 'bold 16px "Trebuchet MS", "Segoe UI", sans-serif';
    ctx.fillText(`HAMMER: ${teamName(hammerTeam).toUpperCase()}`, x + 296, y + 76);
    // hammer icon
    ctx.beginPath();
    ctx.arc(x + 426, y + 70, 7, 0, Math.PI * 2);
    ctx.fillStyle = teamColor(hammerTeam);
    ctx.fill();
    ctx.restore();
  }

  function drawPowerMeter(state) {
    const x = W - 86;
    const y = 170;
    const w = 34;
    const h = 360;
    ctx.save();
    roundRect(ctx, x, y, w, h, 8);
    ctx.fillStyle = COLORS.panel;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.stroke();

    // fill
    const p = state.input.power;
    const fillH = Math.max(0, (h - 10) * p);
    const grad = ctx.createLinearGradient(0, y + h, 0, y);
    grad.addColorStop(0, '#4ecb71');
    grad.addColorStop(0.6, '#f2c94c');
    grad.addColorStop(1, '#eb6a5a');
    roundRect(ctx, x + 5, y + h - 5 - fillH, w - 10, fillH, 5);
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.fillStyle = '#dceaf2';
    ctx.font = 'bold 13px "Trebuchet MS", "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('WEIGHT', x + w / 2, y - 10);
    ctx.fillText(`${Math.round(p * 100)}`, x + w / 2, y + h + 20);

    // spin indicator
    const sy = y + h + 52;
    ctx.fillStyle = COLORS.panel;
    roundRect(ctx, x - 14, sy, w + 28, 56, 8);
    ctx.fill();
    ctx.fillStyle = '#dceaf2';
    ctx.font = '12px "Trebuchet MS", "Segoe UI", sans-serif';
    ctx.fillText('CURL', x + w / 2, sy + 18);
    ctx.font = 'bold 20px "Trebuchet MS", "Segoe UI", sans-serif';
    ctx.fillStyle = '#9fd6ff';
    const spinLabel = state.input.spin < -0.15 ? 'IN' : state.input.spin > 0.15 ? 'OUT' : 'FLAT';
    ctx.fillText(spinLabel, x + w / 2, sy + 42);
    ctx.restore();
  }

  function drawMessage(state) {
    const y = H - 58;
    ctx.save();
    roundRect(ctx, W / 2 - 360, y, 720, 44, 10);
    ctx.fillStyle = COLORS.panel;
    ctx.fill();
    ctx.fillStyle = COLORS.textLight;
    ctx.font = '18px "Trebuchet MS", "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(state.message, W / 2, y + 28);
    ctx.restore();
  }

  function drawHelp() {
    ctx.save();
    ctx.fillStyle = 'rgba(20,35,48,0.72)';
    roundRect(ctx, W - 350, 16, 310, 112, 10);
    ctx.fill();
    ctx.fillStyle = '#e8f2f8';
    ctx.font = 'bold 15px "Trebuchet MS", "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Controls', W - 332, 40);
    ctx.font = '14px "Trebuchet MS", "Segoe UI", sans-serif';
    ctx.fillStyle = '#cfe0ea';
    const lines = [
      'Mouse: aim  |  Drag up/down: weight',
      'Click / Enter: deliver stone',
      'Hold Space or hold click: sweep brush',
      'A/D or arrows: curl direction  |  R: reset',
    ];
    for (let i = 0; i < lines.length; i += 1) ctx.fillText(lines[i], W - 332, 64 + i * 20);
    ctx.restore();
  }

  function drawStonesRemaining(state) {
    const baseY = H - 88;
    function row(team, x) {
      const left = stonesLeft(state, team);
      ctx.fillStyle = '#d7e6ef';
      ctx.font = '13px "Trebuchet MS", "Segoe UI", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`${teamName(team)} stones`, x, baseY);
      for (let i = 0; i < RULES.stonesPerTeam; i += 1) {
        ctx.beginPath();
        ctx.arc(x + 10 + i * 24, baseY + 18, 8, 0, Math.PI * 2);
        ctx.fillStyle = i < left ? teamColor(team) : 'rgba(255,255,255,0.15)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.35)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
    row(TEAM_RED, 48);
    row(TEAM_YELLOW, 190);
  }

  function drawTitleOverlay(state) {
    if (state.phase !== 'title') return;
    ctx.save();
    ctx.fillStyle = 'rgba(10, 22, 32, 0.28)';
    ctx.fillRect(0, 0, W, H);
    roundRect(ctx, W / 2 - 320, 220, 640, 260, 18);
    ctx.fillStyle = 'rgba(15, 30, 42, 0.84)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(150, 225, 255, 0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#eef8fd';
    ctx.font = 'bold 56px Georgia, "Times New Roman", serif';
    ctx.fillText('Frostline Curling Club', W / 2, 300);
    ctx.font = '22px "Trebuchet MS", "Segoe UI", sans-serif';
    ctx.fillStyle = '#b9dced';
    ctx.fillText('A top-down curling game of draw, guard, and takeout.', W / 2, 342);
    ctx.font = '18px "Trebuchet MS", "Segoe UI", sans-serif';
    ctx.fillStyle = '#d7e8f2';
    ctx.fillText('Aim with the mouse. Set weight by dragging up/down.', W / 2, 390);
    ctx.fillText('Click or press Enter to deliver. Hold Space or mouse to sweep.', W / 2, 418);
    ctx.font = 'bold 22px "Trebuchet MS", "Segoe UI", sans-serif';
    ctx.fillStyle = '#f2cf63';
    ctx.fillText('Click or press Enter to start', W / 2, 462);
    ctx.restore();
  }

  function drawEndOverlay(state) {
    if (state.phase !== 'between_ends' && state.phase !== 'game_over') return;
    ctx.save();
    ctx.fillStyle = 'rgba(10, 22, 32, 0.25)';
    ctx.fillRect(0, 0, W, H);
    roundRect(ctx, W / 2 - 260, 250, 520, 220, 16);
    ctx.fillStyle = 'rgba(15, 30, 42, 0.86)';
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#eef8fd';
    ctx.font = 'bold 44px Georgia, "Times New Roman", serif';
    if (state.phase === 'game_over') {
      const r = state.scores[TEAM_RED];
      const y = state.scores[TEAM_YELLOW];
      const msg = r === y ? 'Draw Game' : `${r > y ? 'Red' : 'Yellow'} Wins!`;
      ctx.fillText(msg, W / 2, 320);
      ctx.font = '24px "Trebuchet MS", "Segoe UI", sans-serif';
      ctx.fillStyle = '#cfe3ef';
      ctx.fillText(`Final score: Red ${r}  -  Yellow ${y}`, W / 2, 366);
      ctx.fillStyle = '#f2cf63';
      ctx.font = 'bold 20px "Trebuchet MS", "Segoe UI", sans-serif';
      ctx.fillText('Press R or Enter to play again', W / 2, 430);
    } else {
      const last = state.endScores[state.endScores.length - 1];
      const msg = !last || !last.team ? 'Blank End' : `${teamName(last.team)} scores ${last.points}`;
      ctx.fillText(`End ${state.end} Complete`, W / 2, 318);
      ctx.font = '24px "Trebuchet MS", "Segoe UI", sans-serif';
      ctx.fillStyle = '#cfe3ef';
      ctx.fillText(msg, W / 2, 362);
      ctx.fillStyle = '#f2cf63';
      ctx.font = 'bold 20px "Trebuchet MS", "Segoe UI", sans-serif';
      ctx.fillText('Press Space or Enter for next end', W / 2, 430);
    }
    ctx.restore();
  }

  function render(state) {
    clear();
    drawSheet();
    drawSweepTrail(state);
    drawAimGuide(state);
    drawStones(state);
    drawBroom(state);
    drawScoreboard(state);
    drawPowerMeter(state);
    drawStonesRemaining(state);
    drawHelp();
    drawMessage(state);
    drawTitleOverlay(state);
    drawEndOverlay(state);
  }

  return { render };
}
