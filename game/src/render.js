import { SHEET, STONE, stoneInPlay, isInHouse, distanceToButton } from './physics.js';
import { TEAMS, SHOT_PHASE, getActiveStone, shotsRemaining } from './state.js';

const W = 1280;
const H = 800;
const VIEW = { x: 470, y: 44, scale: 0.4 };
const PAD = 24;

function toScreen(x, y) {
  return { x: VIEW.x + (x - SHEET.left) * VIEW.scale, y: VIEW.y + (y - SHEET.top) * VIEW.scale };
}

function ringColor(index) {
  return ['#1f6fb8', '#f7fbff', '#d24a4a', '#fbfeff'][index] || '#fff';
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function stoneColor(team) {
  return team === 'red' ? '#d95652' : '#efc84d';
}

function stoneDark(team) {
  return team === 'red' ? '#9f2f35' : '#b68a1f';
}

export function render(ctx, state) {
  ctx.clearRect(0, 0, W, H);
  drawBackground(ctx);
  drawBoard(ctx, state);
  drawHud(ctx, state);
  drawMessage(ctx, state);
}

function drawBackground(ctx) {
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#eef7fb');
  sky.addColorStop(1, '#d6e5ee');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = '#18324a';
  ctx.font = '700 34px "Trebuchet MS", "Segoe UI", sans-serif';
  ctx.fillText('HARBOR CURLING CLUB', PAD, 44);
  ctx.fillStyle = '#5f788c';
  ctx.font = '16px "Trebuchet MS", "Segoe UI", sans-serif';
  ctx.fillText('Top-down end play: draw, guard, hit, and sweep to hold the house.', PAD, 70);
}

function drawBoard(ctx, state) {
  const sheetTL = toScreen(SHEET.left, SHEET.top);
  const sheetBR = toScreen(SHEET.right, SHEET.bottom);
  const sw = sheetBR.x - sheetTL.x;
  const sh = sheetBR.y - sheetTL.y;

  ctx.save();
  ctx.shadowColor = 'rgba(28, 54, 78, 0.18)';
  ctx.shadowBlur = 20;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = '#d8a874';
  drawRoundedRect(ctx, sheetTL.x - 22, sheetTL.y - 22, sw + 44, sh + 44, 18);
  ctx.fill();
  ctx.restore();

  const ice = ctx.createLinearGradient(sheetTL.x, sheetTL.y, sheetTL.x, sheetBR.y);
  ice.addColorStop(0, '#f8fcff');
  ice.addColorStop(0.45, '#edf6fb');
  ice.addColorStop(1, '#e8f2f8');
  ctx.fillStyle = ice;
  drawRoundedRect(ctx, sheetTL.x, sheetTL.y, sw, sh, 10);
  ctx.fill();

  // Pebble texture.
  ctx.fillStyle = 'rgba(110, 150, 180, 0.16)';
  for (let y = 0; y < 95; y += 1) {
    for (let x = 0; x < 17; x += 1) {
      const px = sheetTL.x + 10 + x * 15 + ((y % 2) * 7);
      const py = sheetTL.y + 8 + y * 7;
      if (px < sheetBR.x - 8 && py < sheetBR.y - 8) ctx.fillRect(px, py, 1.6, 1.6);
    }
  }

  // Hog lines and center line.
  const hogFar = toScreen(SHEET.left, SHEET.hogFarY);
  const hogNear = toScreen(SHEET.left, SHEET.hogNearY);
  const tee = toScreen(SHEET.left, SHEET.teeY);
  const back = toScreen(SHEET.left, SHEET.teeY - 180);
  const mid = toScreen(SHEET.centerX, SHEET.top);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#c24650';
  ctx.beginPath(); ctx.moveTo(sheetTL.x, hogFar.y); ctx.lineTo(sheetBR.x, hogFar.y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(sheetTL.x, hogNear.y); ctx.lineTo(sheetBR.x, hogNear.y); ctx.stroke();
  ctx.strokeStyle = '#355f86';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(mid.x, sheetTL.y); ctx.lineTo(mid.x, sheetBR.y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(sheetTL.x, tee.y); ctx.lineTo(sheetBR.x, tee.y); ctx.stroke();
  ctx.strokeStyle = 'rgba(55, 90, 120, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(sheetTL.x, back.y); ctx.lineTo(sheetBR.x, back.y); ctx.stroke();

  // House rings.
  const center = toScreen(SHEET.centerX, SHEET.teeY);
  for (let i = 0; i < SHEET.houseRings.length; i += 1) {
    const r = SHEET.houseRings[i] * VIEW.scale;
    ctx.fillStyle = ringColor(i);
    ctx.beginPath();
    ctx.arc(center.x, center.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(35, 60, 85, 0.28)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  ctx.fillStyle = '#2f5f84';
  ctx.beginPath();
  ctx.arc(center.x, center.y, 3, 0, Math.PI * 2);
  ctx.fill();

  // Hack.
  const hack = toScreen(SHEET.centerX, SHEET.hackY);
  ctx.fillStyle = '#3b4a57';
  ctx.fillRect(hack.x - 18, hack.y - 4, 36, 8);
  ctx.fillStyle = '#6d7f90';
  ctx.fillRect(hack.x - 3, hack.y - 28, 6, 24);

  drawLabels(ctx, sheetTL, sheetBR, hogFar.y, hogNear.y);
  drawTrails(ctx, state);
  drawAimGuide(ctx, state);
  drawStones(ctx, state);
  drawBroom(ctx, state);
}

function drawLabels(ctx, sheetTL, sheetBR, hogFarY, hogNearY) {
  ctx.fillStyle = 'rgba(70, 100, 130, 0.7)';
  ctx.font = '700 12px "Trebuchet MS", sans-serif';
  ctx.fillText('HOG LINE', sheetTL.x + 8, hogFarY - 8);
  ctx.fillText('HOG LINE', sheetTL.x + 8, hogNearY + 18);
  ctx.fillText('BACK', sheetBR.x - 42, toScreen(SHEET.centerX, SHEET.teeY - 180).y - 8);
  ctx.save();
  ctx.translate(sheetBR.x + 16, sheetTL.y + 100);
  ctx.rotate(Math.PI / 2);
  ctx.fillText('HACK END', 0, 0);
  ctx.restore();
}

function drawTrails(ctx, state) {
  for (const stone of state.stones) {
    if (!stone.trail || stone.trail.length < 2) continue;
    for (let i = 1; i < stone.trail.length; i += 1) {
      const a = toScreen(stone.trail[i - 1].x, stone.trail[i - 1].y);
      const b = toScreen(stone.trail[i].x, stone.trail[i].y);
      const t = i / stone.trail.length;
      const sweep = stone.trail[i].sweep || 0;
      const swept = sweep > 0.18;
      ctx.strokeStyle = swept ? `rgba(70, 205, 255, ${0.18 + sweep * 0.42})` : `rgba(90, 125, 155, ${0.10 + t * 0.12})`;
      ctx.lineWidth = swept ? 2.5 + sweep * 4.5 : 1.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      if (swept && i % 3 === 0) {
        ctx.strokeStyle = `rgba(220, 250, 255, ${0.10 + sweep * 0.2})`;
        ctx.lineWidth = 1.2 + sweep * 1.8;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
  }
}

function drawAimGuide(ctx, state) {
  if (state.phase !== SHOT_PHASE.AIM && state.phase !== SHOT_PHASE.POWER) return;
  const stone = getActiveStone(state);
  if (!stone) return;
  const start = toScreen(SHEET.centerX + state.aim, STONE.launchY);
  const aimX = SHEET.centerX + state.aim + state.spin * (state.power * 38);
  const end = toScreen(aimX, SHEET.teeY - 10);
  ctx.strokeStyle = 'rgba(40, 90, 140, 0.45)';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 8]);
  ctx.beginPath();
  ctx.moveTo(start.x, start.y);
  ctx.quadraticCurveTo(toScreen(SHEET.centerX + state.aim, 900).x, toScreen(SHEET.centerX + state.aim, 900).y, end.x, end.y);
  ctx.stroke();
  ctx.setLineDash([]);

  // Weight preview bar near hack.
  const powerH = 100 * state.power;
  ctx.fillStyle = 'rgba(40, 90, 140, 0.12)';
  ctx.fillRect(start.x + 34, start.y - 110, 12, 100);
  ctx.fillStyle = state.phase === SHOT_PHASE.POWER ? '#2f9d6a' : '#6aa7d8';
  ctx.fillRect(start.x + 34, start.y - 10 - powerH, 12, powerH);
  ctx.strokeStyle = 'rgba(40, 70, 100, 0.35)';
  ctx.strokeRect(start.x + 34, start.y - 110, 12, 100);
}

function drawStones(ctx, state) {
  const sorted = [...state.stones].sort((a, b) => a.y - b.y);
  for (const stone of sorted) {
    if (!stoneInPlay(stone)) continue;
    const p = toScreen(stone.x, stone.y);
    const r = stone.radius * VIEW.scale;
    const active = stone.id === state.activeStoneId && (state.phase === SHOT_PHASE.SWEEP || state.phase === SHOT_PHASE.AIM || state.phase === SHOT_PHASE.POWER);

    if (active) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.beginPath(); ctx.arc(p.x, p.y, r + 5, 0, Math.PI * 2); ctx.fill();
    }

    ctx.fillStyle = 'rgba(35, 55, 75, 0.18)';
    ctx.beginPath(); ctx.arc(p.x + 2, p.y + 2.5, r, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = '#8a99a7';
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#dde5ec';
    ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.72, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = stoneColor(stone.team);
    ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.52, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = stoneDark(stone.team);
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Handle indicates curl/spin.
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(stone.spin ? stone.spin * 0.35 : 0);
    ctx.strokeStyle = '#495867';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.65, 0);
    ctx.lineTo(r * 0.65, 0);
    ctx.stroke();
    ctx.fillStyle = '#f6fbff';
    ctx.fillRect(r * 0.35, -2.5, r * 0.45, 5);
    ctx.restore();
  }
}

function drawBroom(ctx, state) {
  if (!state.broom.active) return;
  const p = toScreen(state.broom.x, state.broom.y);
  const sweep = state.sweeping;
  if (sweep) {
    ctx.fillStyle = 'rgba(90, 215, 255, 0.26)';
    ctx.beginPath(); ctx.ellipse(p.x - 10, p.y + 10, 26, 13, -0.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(140, 235, 255, 0.2)';
    ctx.beginPath(); ctx.ellipse(p.x - 2, p.y + 20, 22, 11, -0.2, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(210, 250, 255, 0.55)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.moveTo(p.x - 24 + i * 8, p.y + 4 + i * 4);
      ctx.lineTo(p.x - 10 + i * 8, p.y + 18 + i * 2);
      ctx.stroke();
    }
  }
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(-0.45);
  ctx.strokeStyle = '#6f5237';
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, -36); ctx.lineTo(0, 18); ctx.stroke();
  ctx.fillStyle = sweep ? '#1ea0d8' : '#4d6275';
  drawRoundedRect(ctx, -18, 12, 38, 13, 3);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fillRect(-13, 14, 28, 3);
  ctx.restore();
}

function drawHud(ctx, state) {
  const panelX = 930;
  const panelY = 100;
  const panelW = 320;
  ctx.save();
  ctx.shadowColor = 'rgba(20, 40, 60, 0.12)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 4;
  ctx.fillStyle = 'rgba(251, 254, 255, 0.96)';
  drawRoundedRect(ctx, panelX, panelY, panelW, 520, 16);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(45, 78, 108, 0.2)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = '#142d42';
  ctx.font = '700 20px "Trebuchet MS", sans-serif';
  ctx.fillText('END SCOREBOARD', panelX + 24, panelY + 38);

  drawTeamRow(ctx, panelX + 24, panelY + 72, 'Red', TEAMS.red.color, state.score.red, state.hammer === 'red', shotsRemaining(state, 'red'));
  drawTeamRow(ctx, panelX + 24, panelY + 126, 'Yellow', TEAMS.yellow.color, state.score.yellow, state.hammer === 'yellow', shotsRemaining(state, 'yellow'));

  ctx.strokeStyle = 'rgba(60, 95, 125, 0.14)';
  ctx.beginPath(); ctx.moveTo(panelX + 24, panelY + 176); ctx.lineTo(panelX + panelW - 24, panelY + 176); ctx.stroke();

  drawInfo(ctx, panelX + 24, panelY + 214, 'End', `${state.endNumber} of ${state.maxEnds}`);
  drawInfo(ctx, panelX + 24, panelY + 250, 'Hammer', `${state.hammer === 'red' ? 'Red' : 'Yellow'} (last stone)`);
  drawInfo(ctx, panelX + 24, panelY + 286, 'To throw', `${state.nextTeam === 'red' ? 'Red' : 'Yellow'}`);
  drawInfo(ctx, panelX + 24, panelY + 322, 'Phase', phaseName(state));
  drawInfo(ctx, panelX + 24, panelY + 358, 'Spin', state.spin === 1 ? 'In-turn (curls right)' : 'Out-turn (curls left)');

  ctx.fillStyle = '#5b7488';
  ctx.font = '15px "Trebuchet MS", sans-serif';
  ctx.fillText('Controls', panelX + 24, panelY + 408);
  ctx.font = '14px "Trebuchet MS", sans-serif';
  const lines = [
    'Mouse: aim  •  Click: lock/deliver',
    'Space: lock aim / deliver stone',
    'Left/Right or A/D: fine aim',
    'Up/Down: set weight  •  S: spin',
    'Hold Space / click: sweep brush',
    'R: restart end  •  M: mid-end demo',
  ];
  for (let i = 0; i < lines.length; i += 1) ctx.fillText(lines[i], panelX + 24, panelY + 434 + i * 24);
}

function drawTeamRow(ctx, x, y, name, color, score, hammer, remaining) {
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(x + 10, y - 6, 11, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(30,45,60,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#20394d';
  ctx.font = '700 22px "Trebuchet MS", sans-serif';
  ctx.fillText(name, x + 30, y);
  ctx.font = '15px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#5f768a';
  ctx.fillText(`${remaining} stones left`, x + 30, y + 22);

  if (hammer) {
    ctx.fillStyle = '#1f6da8';
    drawRoundedRect(ctx, x + 124, y - 16, 66, 20, 10);
    ctx.fill();
    ctx.fillStyle = '#f6fbff';
    ctx.font = '700 11px "Trebuchet MS", sans-serif';
    ctx.fillText('HAMMER', x + 133, y - 2);
  }

  ctx.fillStyle = '#132b40';
  ctx.font = '700 36px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(String(score), x + 270, y + 8);
  ctx.textAlign = 'left';
}

function drawInfo(ctx, x, y, label, value) {
  ctx.fillStyle = '#678094';
  ctx.font = '14px "Trebuchet MS", sans-serif';
  ctx.fillText(label, x, y);
  ctx.fillStyle = '#22384a';
  ctx.font = '700 18px "Trebuchet MS", sans-serif';
  ctx.fillText(value, x + 112, y);
}

function phaseName(state) {
  if (state.phase === SHOT_PHASE.AIM) return 'Aim';
  if (state.phase === SHOT_PHASE.POWER) return 'Set weight';
  if (state.phase === SHOT_PHASE.SWEEP) return 'Sweeping';
  if (state.phase === SHOT_PHASE.SETTLE) return 'Stones settling';
  if (state.phase === SHOT_PHASE.MATCH) return 'End complete';
  return 'Ready';
}

function drawMessage(ctx, state) {
  const y = 736;
  ctx.fillStyle = 'rgba(24, 50, 74, 0.84)';
  drawRoundedRect(ctx, 24, y, 890, 44, 10);
  ctx.fill();
  ctx.fillStyle = '#f5fbff';
  ctx.font = '18px "Trebuchet MS", sans-serif';
  ctx.fillText(state.message, 42, y + 28);

  if (state.phase === SHOT_PHASE.MATCH) {
    const boxW = 500;
    const boxH = 160;
    const x = (W - boxW) / 2 - 100;
    const by = 250;
    ctx.fillStyle = 'rgba(17, 36, 54, 0.72)';
    drawRoundedRect(ctx, x, by, boxW, boxH, 16);
    ctx.fill();
    ctx.fillStyle = '#f7fbff';
    ctx.font = '700 38px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(state.winner === 'tie' ? 'End Tied' : `${state.winner === 'red' ? 'Red' : 'Yellow'} Wins the End`, x + boxW / 2, by + 58);
    ctx.font = '22px "Trebuchet MS", sans-serif';
    ctx.fillText(`Final score ${state.score.red} - ${state.score.yellow}  •  Hammer: ${state.hammer === 'red' ? 'Red' : 'Yellow'}`, x + boxW / 2, by + 98);
    ctx.font = '16px "Trebuchet MS", sans-serif';
    ctx.fillStyle = '#d7e8f4';
    ctx.fillText('Press R to play again', x + boxW / 2, by + 130);
    ctx.textAlign = 'left';
  }
}
