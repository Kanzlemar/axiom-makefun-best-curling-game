// Frostline Curling Club: boot, input, fixed-step loop, and screenshot hooks.
// No network, no dependencies.

import {
  createInitialState,
  resetMatch,
  loadDemoMidEnd,
  update,
  setAim,
  setPower,
  setSpin,
  setSweeping,
  deliverCurrentStone,
  startNextEnd,
  beginAiming,
  SHEET,
  RULES,
} from './state.js';
import { createRenderer } from './render.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const renderer = createRenderer(canvas);

const params = new URLSearchParams(window.location.search);
const seedParam = Number.parseInt(params.get('seed') || '7', 10);
const seed = Number.isFinite(seedParam) ? seedParam : 7;
const demo = params.get('demo');
const shot = params.get('shot');

const state = createInitialState(seed);

function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

function syncStatus() {
  announce(state.message);
}

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const wantedW = Math.round(SHEET.width * dpr);
  const wantedH = Math.round(SHEET.height * dpr);
  if (canvas.width !== wantedW || canvas.height !== wantedH) {
    canvas.width = wantedW;
    canvas.height = wantedH;
  }
}

function toSheet(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const x = ((clientX - rect.left) / rect.width) * SHEET.width;
  const y = ((clientY - rect.top) / rect.height) * SHEET.height;
  return { x, y };
}

let pointerDown = false;
let dragStart = null;

function handlePointerMove(event) {
  const p = toSheet(event.clientX, event.clientY);
  setAim(state, p.x);
  if (pointerDown && dragStart) {
    const dy = dragStart.y - p.y;
    // Drag up increases power, down decreases.
    const base = dragStart.power;
    setPower(state, base + dy / 260);
  }
}

function handlePointerDown(event) {
  canvas.setPointerCapture?.(event.pointerId);
  const p = toSheet(event.clientX, event.clientY);
  pointerDown = true;
  dragStart = { x: p.x, y: p.y, power: state.input.power };
  setAim(state, p.x);

  if (state.phase === 'title') {
    state.phase = 'aiming';
    beginAiming(state);
    syncStatus();
    return;
  }
  if (state.phase === 'between_ends') {
    startNextEnd(state);
    syncStatus();
    return;
  }
  if (state.phase === 'game_over') {
    resetMatch(state, seed);
    state.phase = 'aiming';
    beginAiming(state);
    syncStatus();
    return;
  }
  // During sliding, holding pointer sweeps.
  if (state.phase === 'sliding') {
    setSweeping(state, true);
  }
}

function handlePointerUp(event) {
  const wasDragging = pointerDown;
  pointerDown = false;
  if (!wasDragging) return;
  const p = toSheet(event.clientX, event.clientY);
  if (state.phase === 'aiming') {
    const moved = dragStart ? Math.hypot(p.x - dragStart.x, p.y - dragStart.y) : 0;
    // Click delivers; drag sets power (deliver on release if dragged significantly upward)
    if (moved < 12) {
      deliverCurrentStone(state);
      syncStatus();
    } else {
      // If user dragged to set power, a release also delivers when aim is in lower half.
      deliverCurrentStone(state);
      syncStatus();
    }
  } else if (state.phase === 'sliding') {
    // stop sweeping on release unless key holds it
    if (!keys.has('Space')) setSweeping(state, false);
  }
  dragStart = null;
}

const keys = new Set();

function handleKeyDown(event) {
  const code = event.code;
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'Enter', 'KeyA', 'KeyD', 'KeyW', 'KeyS'].includes(code)) {
    event.preventDefault();
  }
  keys.add(code);

  if (code === 'KeyR') {
    resetMatch(state, seed);
    state.phase = 'aiming';
    beginAiming(state);
    syncStatus();
    return;
  }

  if (code === 'Enter') {
    if (state.phase === 'title') {
      state.phase = 'aiming';
      beginAiming(state);
    } else if (state.phase === 'between_ends') {
      startNextEnd(state);
    } else if (state.phase === 'game_over') {
      resetMatch(state, seed);
      state.phase = 'aiming';
      beginAiming(state);
    } else if (state.phase === 'aiming') {
      deliverCurrentStone(state);
    }
    syncStatus();
    return;
  }

  if (code === 'Space') {
    if (state.phase === 'between_ends') {
      startNextEnd(state);
      syncStatus();
      return;
    }
    if (state.phase === 'aiming') {
      // Space can be used to sweep intent is ambiguous; prioritize deliver when aiming via Enter/click.
      // Use Space as sweep when sliding, but if aiming and no pointer drag, don't deliver.
    }
    if (state.phase === 'sliding') setSweeping(state, true);
  }

  if (code === 'ArrowLeft' || code === 'KeyA') {
    if (state.phase === 'aiming') setAim(state, state.input.aimX - 18);
  }
  if (code === 'ArrowRight' || code === 'KeyD') {
    if (state.phase === 'aiming') setAim(state, state.input.aimX + 18);
  }
  if (code === 'ArrowUp' || code === 'KeyW') {
    setPower(state, state.input.power + 0.04);
  }
  if (code === 'ArrowDown' || code === 'KeyS') {
    setPower(state, state.input.power - 0.04);
  }
  if (code === 'KeyQ') setSpin(state, -1);
  if (code === 'KeyE') setSpin(state, 1);
  if (code === 'KeyZ') setSpin(state, state.input.spin - 0.2);
  if (code === 'KeyC') setSpin(state, state.input.spin + 0.2);
}

function handleKeyUp(event) {
  keys.delete(event.code);
  if (event.code === 'Space') {
    if (state.phase === 'sliding' && !pointerDown) setSweeping(state, false);
  }
}

canvas.addEventListener('pointermove', handlePointerMove);
canvas.addEventListener('pointerdown', handlePointerDown);
window.addEventListener('pointerup', handlePointerUp);
window.addEventListener('keydown', handleKeyDown);
window.addEventListener('keyup', handleKeyUp);
window.addEventListener('resize', resize);

function applyInputHeld(dt) {
  if (state.phase === 'aiming') {
    if (keys.has('ArrowLeft') || keys.has('KeyA')) setAim(state, state.input.aimX - 220 * dt);
    if (keys.has('ArrowRight') || keys.has('KeyD')) setAim(state, state.input.aimX + 220 * dt);
  }
  if (keys.has('ArrowUp') || keys.has('KeyW')) setPower(state, state.input.power + 0.45 * dt);
  if (keys.has('ArrowDown') || keys.has('KeyS')) setPower(state, state.input.power - 0.45 * dt);
  if (state.phase === 'sliding') {
    const sweep = keys.has('Space') || pointerDown;
    setSweeping(state, sweep);
  }
}

let last = 0;
let acc = 0;
const STEP = 1 / 60;
const MAX_FRAME = 0.1;

function frame(ts) {
  if (!last) last = ts;
  const delta = Math.min((ts - last) / 1000, MAX_FRAME);
  last = ts;
  acc += delta;
  while (acc >= STEP) {
    applyInputHeld(STEP);
    update(state, STEP);
    acc -= STEP;
  }
  resize();
  // draw in CSS pixels scaled by DPR; use transform
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const ctx = canvas.getContext('2d');
  ctx.save();
  ctx.setTransform(canvas.width / SHEET.width, 0, 0, canvas.height / SHEET.height, 0, 0);
  renderer.render(state);
  ctx.restore();
  syncStatus();
  requestAnimationFrame(frame);
}

function boot() {
  resize();
  if (demo === 'midend') {
    loadDemoMidEnd(state);
    state.phase = 'aiming';
  } else if (shot === 'start') {
    resetMatch(state, seed);
    state.phase = 'title';
  } else if (shot === 'play' || shot === 'midend') {
    loadDemoMidEnd(state);
  } else if (shot === 'play2') {
    loadDemoMidEnd(state);
    // show a different moment: aimed but no sweep trail emphasis, different power/spin
    state.input.sweeping = false;
    state.sweepTrail = [];
    state.input.power = 0.58;
    state.input.spin = -0.7;
    state.input.aimX = SHEET.centerX + 30;
    const cur = state.stones.find(s => s.id === state.currentStoneId);
    if (cur) { cur.x = state.input.aimX; cur.y = SHEET.hackY; }
    state.message = 'Red in the house. Yellow plans a takeout: aim, set weight, curl left.';
  } else if (shot === 'end') {
    resetMatch(state, seed);
    state.phase = 'game_over';
    state.end = 8;
    state.scores.red = 4;
    state.scores.yellow = 6;
    state.endScores = [
      { end: 1, team: 'red', points: 1 },
      { end: 2, team: 'yellow', points: 2 },
      { end: 3, team: 'red', points: 1 },
      { end: 4, team: 'yellow', points: 1 },
      { end: 5, team: 'red', points: 2 },
      { end: 6, team: 'yellow', points: 1 },
      { end: 7, team: null, points: 0 },
      { end: 8, team: 'yellow', points: 2 },
    ];
    state.hammer = 'yellow';
    state.message = 'Yellow wins 6-4. Press R to play again.';
  } else {
    resetMatch(state, seed);
    state.phase = 'title';
    beginAiming(state); // prepare stone position behind overlay
    state.phase = 'title';
  }
  syncStatus();
  requestAnimationFrame(frame);

  // Signal readiness for screenshot tools.
  setTimeout(() => {
    window.__shotReady = true;
  }, 400);
}

boot();
