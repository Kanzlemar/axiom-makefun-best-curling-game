// Entry loop for House Call Curling.
// Wires input -> state/physics -> renderer/UI. Supports ?demo=midend for screenshot capture.

import { createRenderer } from './render.js';
import { createUi } from './ui.js';
import {
  createGameState, startMatch, resetMatch, stepGame,
  beginDelivery, advanceAfterEndScore, setAim, setWeight, toggleSpin, setSweeping,
  getCurrentStone, PHASE, TEAM,
} from './state.js';
import { makeStone, placeForDelivery, deliverStone, SHEET } from './physics.js';

const canvas = document.getElementById('sheet');
const renderer = createRenderer(canvas);
const ui = createUi();
const state = createGameState();

const params = new URLSearchParams(window.location.search);
const demo = params.get('demo') || params.get('shot');

let last = 0;
let running = false;
let pointerAimActive = false;

function resize() { renderer.resize(); }
window.addEventListener('resize', resize);
resize();

function startGame() {
  startMatch(state);
  ui.hideOverlay();
  running = true;
}

function restartToTitle() {
  resetMatch(state);
  ui.showTitle();
  ui.sync(state);
}

ui.startBtn.addEventListener('click', (e) => {
  e.preventDefault();
  if (state.phase === PHASE.GAME_OVER) startGame();
  else if (state.phase === PHASE.TITLE) startGame();
  else startGame();
});

function handlePrimaryAction() {
  if (state.phase === PHASE.TITLE) { startGame(); return; }
  if (state.phase === PHASE.GAME_OVER) { startGame(); return; }
  if (state.phase === PHASE.END_SCORE) { advanceAfterEndScore(state); return; }
  if (state.phase === PHASE.AIM) { beginDelivery(state); return; }
}

function onKeyDown(e) {
  if (e.repeat) return;
  const k = e.key.toLowerCase();
  if (k === ' ' || k === 'enter') {
    e.preventDefault();
    if (state.phase === PHASE.AIM || state.phase === PHASE.TITLE || state.phase === PHASE.GAME_OVER || state.phase === PHASE.END_SCORE) {
      handlePrimaryAction();
    } else {
      setSweeping(state, true);
    }
    return;
  }
  if (k === 'arrowleft' || k === 'a') { e.preventDefault(); setAim(state, -0.08); }
  if (k === 'arrowright' || k === 'd') { e.preventDefault(); setAim(state, 0.08); }
  if (k === 'arrowup' || k === 'w') { e.preventDefault(); setWeight(state, 0.08); }
  if (k === 'arrowdown' || k === 's') { e.preventDefault(); setWeight(state, -0.08); }
  if (k === 't') { e.preventDefault(); toggleSpin(state); }
  if (k === 'r' && (state.phase === PHASE.TITLE || state.phase === PHASE.GAME_OVER)) { e.preventDefault(); startGame(); }
}

function onKeyUp(e) {
  const k = e.key.toLowerCase();
  if (k === ' ') { setSweeping(state, false); }
}

window.addEventListener('keydown', onKeyDown);
window.addEventListener('keyup', onKeyUp);

function pointerToAim(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const sx = clientX - rect.left;
  const sy = clientY - rect.top;
  const world = renderer.screenToWorld(sx, sy);
  // Map x position to aim offset, clamped.
  const aim = Math.max(-1.8, Math.min(1.8, world.x));
  state.aim = aim;
}

canvas.addEventListener('pointermove', (e) => {
  if (state.phase === PHASE.AIM) pointerToAim(e.clientX, e.clientY);
});

canvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  pointerAimActive = true;
  canvas.setPointerCapture(e.pointerId);
  if (state.phase === PHASE.AIM) {
    pointerToAim(e.clientX, e.clientY);
    beginDelivery(state);
  } else if (state.phase === PHASE.END_SCORE) {
    advanceAfterEndScore(state);
  } else if (state.phase === PHASE.DELIVERY || state.phase === PHASE.SWEEP) {
    setSweeping(state, true);
  }
});

function endPointer(e) {
  pointerAimActive = false;
  if (state.phase === PHASE.DELIVERY || state.phase === PHASE.SWEEP) setSweeping(state, false);
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('pointerleave', (e) => { if (e.buttons === 0) endPointer(e); });

// --- Demo / screenshot scene ---
function setupDemoMidEnd() {
  startMatch(state);
  ui.hideOverlay();
  // Build a believable mid-end: some guards, stones in house from both teams, one stone in motion with sweep.
  state.end = 4;
  state.hammer = TEAM.YELLOW;
  state.nextTeam = TEAM.RED;
  state.stones = [];
  const stones = state.stones;
  // Previous delivered stones (mix of in-house and guards).
  const preset = [
    { team: TEAM.YELLOW, x: -0.08, y: SHEET.teeY + 0.05, delivered: true }, // yellow on button
    { team: TEAM.RED, x: 0.28, y: SHEET.teeY - 0.35, delivered: true },      // red biting top 4
    { team: TEAM.YELLOW, x: -0.55, y: SHEET.teeY + 0.45, delivered: true }, // yellow in 8-foot
    { team: TEAM.RED, x: 0.85, y: SHEET.teeY - 0.1, delivered: true },       // red in 12-foot
    { team: TEAM.YELLOW, x: 0.05, y: 18.0, delivered: true },                // center guard
    { team: TEAM.RED, x: -1.1, y: 22.5, delivered: true },                   // corner guard
  ];
  let id = 0;
  for (const p of preset) {
    const s = makeStone(`${p.team}-demo-${id++}`, p.team, p.x, p.y);
    s.active = true; s.delivered = true; s.moving = false; s.removed = false;
    stones.push(s);
  }
  // Remaining undelivered stones for counts.
  for (let i = 0; i < 2; i += 1) stones.push(makeStone(`red-rem-${i}`, TEAM.RED));
  for (let i = 0; i < 3; i += 1) stones.push(makeStone(`yellow-rem-${i}`, TEAM.YELLOW));
  state.stonesThrown = { red: 2, yellow: 2 };
  state.shotInEnd = 4;
  state.totalScore = { red: 2, yellow: 3 };
  state.endScores = [
    { red: 1, yellow: 0, scoredBy: TEAM.RED, points: 1, blank: false },
    { red: 0, yellow: 2, scoredBy: TEAM.YELLOW, points: 2, blank: false },
    { red: 1, yellow: 0, scoredBy: TEAM.RED, points: 1, blank: false },
    { red: 0, yellow: 1, scoredBy: TEAM.YELLOW, points: 1, blank: false },
  ];

  // Current red stone sliding, being swept.
  const shooter = makeStone('red-shooter', TEAM.RED, 0.18, 28.5);
  shooter.active = true;
  shooter.delivered = true;
  shooter.moving = true;
  shooter.vx = -0.05;
  shooter.vy = 1.55;
  shooter.spin = -1;
  stones.push(shooter);
  state.currentStoneId = shooter.id;
  state.nextTeam = TEAM.RED;
  state.phase = PHASE.SWEEP;
  state.sweeping = true;
  state.sweepPower = 1;
  state.aim = 0.25;
  state.weight = 2.3;
  state.spin = -1;
  state.message = 'Sweep! Hold the line for a tap-back.';
  state.messageTimer = 99;

  // seed a visible broom trail
  for (let i = 0; i < 22; i += 1) {
    const t = i / 21;
    renderer.trail.push({
      x: renderer.toScreen(0.18 + t * 0.25, 24.0 + t * 4.2).x,
      y: renderer.toScreen(0.18 + t * 0.25, 24.0 + t * 4.2).y,
      age: i,
    });
  }
  running = true;
}

function setupDemoTitle() {
  resetMatch(state);
  state.phase = PHASE.TITLE;
  ui.showTitle();
  running = false;
}

function setupDemoAim() {
  startMatch(state);
  ui.hideOverlay();
  state.end = 2;
  state.hammer = TEAM.RED;
  state.nextTeam = TEAM.YELLOW;
  state.stones = [];
  const stones = state.stones;
  const preset = [
    { team: TEAM.RED, x: -0.1, y: SHEET.teeY + 0.1, delivered: true },
    { team: TEAM.YELLOW, x: 0.55, y: SHEET.teeY - 0.55, delivered: true },
    { team: TEAM.RED, x: -0.05, y: 16.5, delivered: true },
  ];
  let id = 0;
  for (const p of preset) {
    const s = makeStone(`${p.team}-aim-${id++}`, p.team, p.x, p.y);
    s.active = true; s.delivered = true; s.moving = false; s.removed = false;
    stones.push(s);
  }
  for (let i = 0; i < 3; i += 1) stones.push(makeStone(`red-rem-${i}`, TEAM.RED));
  for (let i = 0; i < 3; i += 1) stones.push(makeStone(`yellow-rem-${i}`, TEAM.YELLOW));
  // current yellow stone in hack ready to aim
  const shooter = makeStone('yellow-shooter', TEAM.YELLOW);
  placeForDelivery(shooter);
  stones.push(shooter);
  state.currentStoneId = shooter.id;
  state.stonesThrown = { red: 2, yellow: 1 };
  state.shotInEnd = 3;
  state.totalScore = { red: 1, yellow: 0 };
  state.endScores = [{ red: 1, yellow: 0, scoredBy: TEAM.RED, points: 1, blank: false }];
  state.aim = -0.35;
  state.weight = 2.35;
  state.spin = 1;
  state.phase = PHASE.AIM;
  state.message = 'Aim, set weight, choose curl, then deliver.';
  state.messageTimer = 99;
  running = true;
}

function setupDemoEndScore() {
  startMatch(state);
  ui.hideOverlay();
  state.end = 4;
  state.hammer = TEAM.YELLOW;
  state.nextTeam = TEAM.RED;
  state.stones = [];
  const preset = [
    { team: TEAM.RED, x: 0.0, y: SHEET.teeY - 0.05, delivered: true },
    { team: TEAM.RED, x: -0.32, y: SHEET.teeY + 0.28, delivered: true },
    { team: TEAM.YELLOW, x: 0.72, y: SHEET.teeY + 0.15, delivered: true },
    { team: TEAM.YELLOW, x: -1.0, y: SHEET.teeY - 0.5, delivered: true },
    { team: TEAM.RED, x: 0.15, y: 20.0, delivered: true },
  ];
  let id = 0;
  for (const p of preset) {
    const s = makeStone(`${p.team}-es-${id++}`, p.team, p.x, p.y);
    s.active = true; s.delivered = true; s.moving = false; s.removed = false;
    state.stones.push(s);
  }
  state.stonesThrown = { red: 4, yellow: 4 };
  state.shotInEnd = 8;
  state.totalScore = { red: 3, yellow: 2 };
  state.endScores = [
    { red: 1, yellow: 0, scoredBy: TEAM.RED, points: 1, blank: false },
    { red: 0, yellow: 2, scoredBy: TEAM.YELLOW, points: 2, blank: false },
    { red: 0, yellow: 0, scoredBy: null, points: 0, blank: true },
  ];
  // score this end as Red +2
  state.endScores.push({ red: 2, yellow: 0, scoredBy: TEAM.RED, points: 2, blank: false });
  state.totalScore = { red: 5, yellow: 2 };
  state.phase = PHASE.END_SCORE;
  state.hammer = TEAM.YELLOW; // will pass after scoring
  state.message = 'End 4: Red scores 2. Hammer passes to Yellow.';
  state.messageTimer = 99;
  running = false;
}

function setupDemoGameOver() {
  startMatch(state);
  ui.hideOverlay();
  state.end = 8;
  state.totalScore = { red: 5, yellow: 6 };
  state.endScores = [
    { red: 0, yellow: 2, scoredBy: TEAM.YELLOW, points: 2, blank: false },
    { red: 1, yellow: 0, scoredBy: TEAM.RED, points: 1, blank: false },
    { red: 0, yellow: 1, scoredBy: TEAM.YELLOW, points: 1, blank: false },
    { red: 2, yellow: 0, scoredBy: TEAM.RED, points: 2, blank: false },
    { red: 0, yellow: 0, scoredBy: null, points: 0, blank: true },
    { red: 1, yellow: 0, scoredBy: TEAM.RED, points: 1, blank: false },
    { red: 0, yellow: 2, scoredBy: TEAM.YELLOW, points: 2, blank: false },
    { red: 1, yellow: 0, scoredBy: TEAM.RED, points: 1, blank: false },
  ];
  state.stones = [];
  const preset = [
    { team: TEAM.YELLOW, x: 0.0, y: SHEET.teeY, delivered: true },
    { team: TEAM.YELLOW, x: -0.32, y: SHEET.teeY + 0.2, delivered: true },
    { team: TEAM.RED, x: 0.5, y: SHEET.teeY - 0.1, delivered: true },
    { team: TEAM.RED, x: -0.9, y: SHEET.teeY + 0.7, delivered: true },
    { team: TEAM.YELLOW, x: 1.2, y: SHEET.teeY + 0.4, delivered: true },
  ];
  let id = 0;
  for (const p of preset) {
    const s = makeStone(`${p.team}-fin-${id++}`, p.team, p.x, p.y);
    s.active = true; s.delivered = true; s.moving = false; s.removed = false;
    state.stones.push(s);
  }
  state.stonesThrown = { red: 4, yellow: 4 };
  state.shotInEnd = 8;
  state.hammer = TEAM.YELLOW;
  state.nextTeam = TEAM.RED;
  state.phase = PHASE.GAME_OVER;
  state.winner = TEAM.YELLOW;
  state.message = 'Game over: Yellow wins 6–5.';
  state.messageTimer = 99;
  ui.showGameOver(state);
  running = false;
}

// --- main loop ---
function frame(ts) {
  requestAnimationFrame(frame);
  if (!last) last = ts;
  const dt = Math.min(0.05, (ts - last) / 1000);
  last = ts;

  if (running) {
    stepGame(state, dt);
    // auto-advance settled -> next shot handled by stepGame timer
    // auto-advance end score after a pause for demo? no, wait for user.
    if (state.phase === PHASE.GAME_OVER) {
      ui.showGameOver(state);
      running = false;
    }
  }

  ui.sync(state);
  renderer.draw(state);
}

// Boot
if (demo === 'midend' || demo === 'play') {
  setupDemoMidEnd();
} else if (demo === 'aim' || demo === 'delivery') {
  setupDemoAim();
} else if (demo === 'endscore' || demo === 'score') {
  setupDemoEndScore();
} else if (demo === 'gameover' || demo === 'end') {
  setupDemoGameOver();
} else if (demo === 'title' || demo === 'start') {
  setupDemoTitle();
} else {
  resetMatch(state);
  ui.showTitle();
}

requestAnimationFrame(frame);

// Signal readiness for screenshot capture after two paints.
requestAnimationFrame(() => requestAnimationFrame(() => { window.__shotReady = true; }));
