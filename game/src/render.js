import { HOUSE, SHEET, STONE, clamp, distanceToButton, inHouse } from './physics.js';
import { CONFIG, PHASE, TEAM, getShotLabel, otherTeam } from './state.js';

const VIEW = { width: 1280, height: 800 };
const CAMERA = { x: 170, y: 28, scale: 0.455 };

function worldToScreen(x, y) {
  return {
    x: CAMERA.x + (x - 0) * CAMERA.scale,
    y: CAMERA.y + y * CAMERA.scale,
  };
}

function stoneScreenRadius() {
  return STONE.radius * CAMERA.scale;
}

function clear(ctx) {
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  const bg = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  bg.addColorStop(0, '#f4f9fc');
  bg.addColorStop(1, '#dbe8f0');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

function drawSheet(ctx) {
  const p0 = worldToScreen(0, SHEET.top);
  const p1 = worldToScreen(SHEET.width, SHEET.bottom);
  const w = p1.x - p0.x;
  const h = p1.y - p0.y;
  const r = 22;

  ctx.save();
  roundRect(ctx, p0.x, p0.y, w, h, r);
  const ice = ctx.createLinearGradient(p0.x, p0.y, p0.x + w, p0.y + h);
  ice.addColorStop(0, '#fbfdff');
  ice.addColorStop(0.35, '#eef7fc');
  ice.addColorStop(0.5, '#fbfeff');
  ice.addColorStop(1, '#e6f1f8');
  ctx.fillStyle = ice;
  ctx.fill();
  ctx.strokeStyle = '#7f9fb5';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.save();
  ctx.clip();
  for (let i = -200; i < w + h; i += 34) {
    ctx.strokeStyle = 'rgba(165, 201, 223, 0.2)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(p0.x + i, p0.y);
    ctx.lineTo(p0.x + i - h, p0.y + h);
    ctx.stroke();
  }
  for (let i = 40; i < h; i += 120) {
    ctx.fillStyle = 'rgba(255,255,255,0.42)';
    ctx.fillRect(p0.x, p0.y + i, w, 2);
  }
  ctx.restore();

  const tee = worldToScreen(SHEET.centerX, SHEET.teeY);
  const ringColors = ['#1f6fb2', '#f4f8fb', '#d94843', '#ffffff'];
  for (let i = 0; i < HOUSE.radii.length; i += 1) {
    const radius = HOUSE.radii[i] * CAMERA.scale;
    ctx.beginPath();
    ctx.arc(tee.x, tee.y, radius, 0, Math.PI * 2);
    ctx.fillStyle = ringColors[i];
    ctx.fill();
    ctx.strokeStyle = 'rgba(28, 52, 74, 0.22)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  ctx.strokeStyle = '#cf4f57';
  ctx.lineWidth = 2.8;
  line(ctx, worldToScreen(0, SHEET.teeY), worldToScreen(SHEET.width, SHEET.teeY));
  ctx.strokeStyle = '#2f79b8';
  line(ctx, worldToScreen(SHEET.centerX, SHEET.top), worldToScreen(SHEET.centerX, SHEET.bottom));

  ctx.strokeStyle = '#3f6f97';
  ctx.lineWidth = 3.4;
  line(ctx, worldToScreen(0, SHEET.hogFar), worldToScreen(SHEET.width, SHEET.hogFar));
  line(ctx, worldToScreen(0, SHEET.hogNear), worldToScreen(SHEET.width, SHEET.hogNear));
  line(ctx, worldToScreen(0, SHEET.bottom - 8), worldToScreen(SHEET.width, SHEET.bottom - 8));

  drawHack(ctx, worldToScreen(SHEET.centerX - 22, SHEET.hackY));
  drawHack(ctx, worldToScreen(SHEET.centerX + 22, SHEET.hackY));

  ctx.fillStyle = 'rgba(45, 72, 96, 0.72)';
  ctx.font = '800 13px Avenir Next, Trebuchet MS, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('HOG LINE', p0.x + 10, worldToScreen(0, SHEET.hogFar).y - 8);
  ctx.fillText('HOG LINE', p0.x + 10, worldToScreen(0, SHEET.hogNear).y - 8);
  ctx.textAlign = 'center';
  ctx.fillText('HOME END', tee.x, p1.y - 14);

  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function line(ctx, a, b) {
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
}

function drawHack(ctx, p) {
  ctx.save();
  ctx.strokeStyle = '#5a7288';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(p.x - 10, p.y);
  ctx.lineTo(p.x + 10, p.y);
  ctx.lineTo(p.x + 10, p.y + 10);
  ctx.stroke();
  ctx.restore();
}

function drawAimGuide(ctx, state) {
  if (state.phase !== PHASE.aiming && state.phase !== PHASE.power) return;
  const start = worldToScreen(SHEET.centerX, STONE.launchY);
  const aimX = SHEET.centerX + state.aim * STONE.maxAimOffset;
  const end = worldToScreen(aimX, SHEET.teeY);
  const control = worldToScreen(SHEET.centerX + state.aim * STONE.maxAimOffset * 0.35, 860);
  const color = state.turnTeam === TEAM.red.id ? 'rgba(217,83,79,0.9)' : 'rgba(214,168,20,0.95)';

  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5;
  ctx.setLineDash([8, 8]);
  ctx.beginPath();
  ctx.moveTo(start.x, start.y);
  ctx.quadraticCurveTo(control.x, control.y, end.x, end.y);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(start.x, start.y, stoneScreenRadius() + 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(end.x, end.y, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBroom(ctx, stone) {
  if (!stone.active || stone.removed) return;
  const p = worldToScreen(stone.x, stone.y);
  const r = stoneScreenRadius();
  ctx.save();
  if (stone.swept > 0.02) {
    ctx.fillStyle = `rgba(255, 244, 170, ${0.18 + stone.swept * 0.28})`;
    ctx.beginPath();
    ctx.ellipse(p.x - 2, p.y + r + 18, 34, 14, -0.15, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = `rgba(255, 236, 120, ${0.35 + stone.swept * 0.55})`;
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(p.x - 28, p.y + r + 22);
    ctx.lineTo(p.x - 4, p.y + r + 8);
    ctx.lineTo(p.x + 22, p.y + r + 22);
    ctx.stroke();

    ctx.strokeStyle = `rgba(90, 165, 220, ${0.22 + stone.swept * 0.25})`;
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 4; i += 1) {
      ctx.beginPath();
      ctx.moveTo(p.x - 20 + i * 10, p.y + r + 24);
      ctx.lineTo(p.x - 28 + i * 10, p.y + r + 46);
      ctx.stroke();
    }
  }
  ctx.translate(p.x + r + 18, p.y + r + 10);
  ctx.rotate(-0.35);
  ctx.fillStyle = '#6f5237';
  ctx.fillRect(-2.5, -36, 5, 44);
  ctx.fillStyle = '#1f8fce';
  ctx.fillRect(-15, 6, 30, 11);
  ctx.fillStyle = '#d8f1ff';
  ctx.fillRect(-13, 8, 26, 6);
  ctx.strokeStyle = 'rgba(18,45,70,0.25)';
  ctx.lineWidth = 1;
  ctx.strokeRect(-15, 6, 30, 11);
  ctx.restore();
}

function drawStone(ctx, stone) {
  if (!stone.active || stone.removed) return;
  const p = worldToScreen(stone.x, stone.y);
  const r = stoneScreenRadius();
  const team = stone.team === TEAM.red.id ? TEAM.red : TEAM.yellow;

  ctx.save();
  ctx.fillStyle = 'rgba(25, 45, 65, 0.2)';
  ctx.beginPath();
  ctx.ellipse(p.x + 3, p.y + 4, r * 1.04, r * 0.84, 0, 0, Math.PI * 2);
  ctx.fill();

  const body = ctx.createRadialGradient(p.x - r * 0.4, p.y - r * 0.5, r * 0.2, p.x, p.y, r * 1.2);
  body.addColorStop(0, '#9aa3ab');
  body.addColorStop(1, '#4a535b');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(20,30,40,0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const face = ctx.createRadialGradient(p.x - r * 0.3, p.y - r * 0.3, r * 0.1, p.x, p.y, r * 0.85);
  face.addColorStop(0, '#ffffff');
  face.addColorStop(1, '#d7dfe6');
  ctx.fillStyle = face;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * 0.74, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = team.color;
  ctx.lineWidth = 3.6;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * 0.54, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = team.dark;
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - r * 0.95);
  ctx.lineTo(p.x, p.y - r * 1.5);
  ctx.lineTo(p.x + r * 0.58, p.y - r * 1.5);
  ctx.stroke();

  ctx.fillStyle = 'rgba(20,35,50,0.82)';
  ctx.font = '800 10px Avenir Next, Trebuchet MS, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(stone.label), p.x, p.y + 0.5);
  ctx.restore();
}

function drawPowerMeter(ctx, state) {
  const x = 1015;
  const y = 170;
  const w = 34;
  const h = 430;
  ctx.save();
  ctx.fillStyle = 'rgba(250,252,255,0.84)';
  roundRect(ctx, x - 20, y - 40, 92, h + 90, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(24,50,74,0.12)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = '#5f7689';
  ctx.font = '700 12px Avenir Next, Trebuchet MS, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('WEIGHT', x + w / 2, y - 16);

  roundRect(ctx, x, y, w, h, 8);
  ctx.fillStyle = '#e8eff4';
  ctx.fill();
  ctx.strokeStyle = 'rgba(24,50,74,0.16)';
  ctx.stroke();

  const grad = ctx.createLinearGradient(0, y + h, 0, y);
  grad.addColorStop(0, '#8ecf9a');
  grad.addColorStop(0.55, '#f2c94c');
  grad.addColorStop(1, '#e06a5f');
  ctx.save();
  roundRect(ctx, x, y, w, h, 8);
  ctx.clip();
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, h);
  ctx.restore();

  const p = clamp(state.power, 0, 1);
  const markerY = y + h - p * h;
  ctx.strokeStyle = '#16324a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - 8, markerY);
  ctx.lineTo(x + w + 8, markerY);
  ctx.stroke();
  ctx.fillStyle = '#16324a';
  ctx.beginPath();
  ctx.moveTo(x + w + 10, markerY);
  ctx.lineTo(x + w + 22, markerY - 6);
  ctx.lineTo(x + w + 22, markerY + 6);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#5f7689';
  ctx.font = '700 11px Avenir Next, Trebuchet MS, sans-serif';
  ctx.fillText('HACK', x + w / 2, y + h + 20);
  ctx.fillText('DRAW', x + w / 2, y + h / 2 + 4);
  ctx.fillText('TAKEOUT', x + w / 2, y - 4);
  ctx.restore();
}

function drawTurnBadge(ctx, state) {
  const x = 1018;
  const y = 640;
  ctx.save();
  ctx.fillStyle = 'rgba(250,252,255,0.84)';
  roundRect(ctx, x - 18, y, 88, 74, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(24,50,74,0.12)';
  ctx.stroke();
  ctx.fillStyle = '#5f7689';
  ctx.font = '700 12px Avenir Next, Trebuchet MS, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('TURN', x + 26, y + 20);
  ctx.strokeStyle = '#2f7fc2';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  const dir = state.turnDir;
  ctx.arc(x + 26, y + 46, 16, Math.PI * 0.2, Math.PI * 1.8, dir < 0);
  ctx.stroke();
  ctx.beginPath();
  if (dir > 0) {
    ctx.moveTo(x + 40, y + 40);
    ctx.lineTo(x + 46, y + 48);
    ctx.lineTo(x + 36, y + 50);
  } else {
    ctx.moveTo(x + 12, y + 40);
    ctx.lineTo(x + 6, y + 48);
    ctx.lineTo(x + 16, y + 50);
  }
  ctx.closePath();
  ctx.fillStyle = '#2f7fc2';
  ctx.fill();
  ctx.restore();
}

function drawLegend(ctx, state) {
  ctx.save();
  ctx.fillStyle = 'rgba(250,252,255,0.72)';
  roundRect(ctx, 30, 676, 360, 92, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(24,50,74,0.1)';
  ctx.stroke();
  ctx.fillStyle = '#496174';
  ctx.font = '700 13px Avenir Next, Trebuchet MS, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('PLAN THE END', 48, 700);
  ctx.font = '600 12px Avenir Next, Trebuchet MS, sans-serif';
  ctx.fillStyle = '#617a8d';
  ctx.fillText('Draw behind guards. Take out when open. Hammer throws last.', 48, 722);
  const phase = state.phase === PHASE.power ? 'Locking weight...' : state.phase === PHASE.running ? (state.sweeping ? 'Sweeping! Less curl, more carry.' : 'Stone is running.') : 'Set line and weight.';
  ctx.fillStyle = '#29465f';
  ctx.fillText(phase, 48, 744);
  ctx.restore();
}

function drawMessage(ctx, state) {
  if (!state.message || state.messageTimer <= 0) return;
  const alpha = clamp(state.messageTimer / 0.3, 0, 1);
  ctx.save();
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.font = '700 22px Avenir Next, Trebuchet MS, sans-serif';
  ctx.textAlign = 'center';
  const text = state.message;
  const metrics = ctx.measureText(text);
  const padX = 28;
  const w = metrics.width + padX * 2;
  const x = VIEW.width / 2 - w / 2;
  const y = 730;
  ctx.fillStyle = 'rgba(22,50,74,0.84)';
  roundRect(ctx, x, y, w, 44, 22);
  ctx.fill();
  ctx.fillStyle = '#f6fbff';
  ctx.fillText(text, VIEW.width / 2, y + 28);
  ctx.restore();
}

function drawTitleOverlay(ctx, state) {
  if (state.phase !== PHASE.title && state.phase !== PHASE.gameOver) return;
  ctx.save();
  ctx.fillStyle = 'rgba(17, 38, 56, 0.18)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const w = 560;
  const h = state.phase === PHASE.gameOver ? 220 : 250;
  const x = (VIEW.width - w) / 2;
  const y = 250;
  ctx.fillStyle = 'rgba(251, 253, 255, 0.95)';
  roundRect(ctx, x, y, w, h, 18);
  ctx.fill();
  ctx.strokeStyle = 'rgba(24,50,74,0.12)';
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#16324a';
  ctx.font = '800 52px Avenir Next, Trebuchet MS, sans-serif';
  ctx.fillText(state.phase === PHASE.gameOver ? 'Final Score' : 'Sheet Sense', VIEW.width / 2, y + 72);

  ctx.font = '700 20px Avenir Next, Trebuchet MS, sans-serif';
  ctx.fillStyle = '#567289';
  if (state.phase === PHASE.gameOver) {
    const red = state.total[TEAM.red.id];
    const yellow = state.total[TEAM.yellow.id];
    const line = red === yellow ? `Tie game ${red} - ${yellow}` : `${red > yellow ? 'Red' : 'Yellow'} wins ${Math.max(red, yellow)} - ${Math.min(red, yellow)}`;
    ctx.fillText(line, VIEW.width / 2, y + 120);
    ctx.font = '600 16px Avenir Next, Trebuchet MS, sans-serif';
    ctx.fillText('Click or press Space to play again', VIEW.width / 2, y + 168);
  } else {
    ctx.fillText('A tactical curling duel on real-feeling ice.', VIEW.width / 2, y + 118);
    ctx.font = '600 16px Avenir Next, Trebuchet MS, sans-serif';
    ctx.fillStyle = '#60798d';
    ctx.fillText('Aim with mouse/arrow keys. Space/click to lock power and throw.', VIEW.width / 2, y + 158);
    ctx.fillText('Hold Space or mouse while the stone runs to sweep.', VIEW.width / 2, y + 184);
    ctx.font = '800 18px Avenir Next, Trebuchet MS, sans-serif';
    ctx.fillStyle = '#2f7fc2';
    ctx.fillText('Click or press Space to start', VIEW.width / 2, y + 224);
  }
  ctx.restore();
}

function drawHouseDistanceHint(ctx, state) {
  for (const stone of state.stones) {
    if (!stone.active || stone.removed || !inHouse(stone)) continue;
    if (distanceToButton(stone) > 30) continue;
    const p = worldToScreen(stone.x, stone.y);
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, stoneScreenRadius() + 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

export function render(ctx, state) {
  clear(ctx);
  drawSheet(ctx);
  drawAimGuide(ctx, state);

  const stones = [...state.stones]
    .filter((stone) => stone.active && !stone.removed)
    .sort((a, b) => a.y - b.y);
  for (const stone of stones) drawStone(ctx, stone);

  const active = state.currentStone && state.currentStone.active && !state.currentStone.removed ? state.currentStone : null;
  if (active) drawBroom(ctx, active);

  drawHouseDistanceHint(ctx, state);
  drawPowerMeter(ctx, state);
  drawTurnBadge(ctx, state);
  drawLegend(ctx, state);
  drawMessage(ctx, state);
  drawTitleOverlay(ctx, state);
}

export function syncHud(state) {
  const red = document.getElementById('score-red');
  const yellow = document.getElementById('score-yellow');
  const end = document.getElementById('end-label');
  const shot = document.getElementById('shot-label');
  const hammerRed = document.getElementById('hammer-red');
  const hammerYellow = document.getElementById('hammer-yellow');
  const message = document.getElementById('message');
  if (red) red.textContent = String(state.total[TEAM.red.id]);
  if (yellow) yellow.textContent = String(state.total[TEAM.yellow.id]);
  if (end) end.textContent = `END ${Math.min(state.end, CONFIG.totalEnds)} / ${CONFIG.totalEnds}`;
  if (shot) shot.textContent = state.phase === PHASE.gameOver ? 'Final' : getShotLabel(state);
  if (hammerRed) hammerRed.classList.toggle('active', state.hammer === TEAM.red.id);
  if (hammerYellow) hammerYellow.classList.toggle('active', state.hammer === TEAM.yellow.id);
  if (message) {
    message.textContent = state.message;
    message.classList.toggle('subtle', state.phase === PHASE.running && !state.sweeping);
  }
}
