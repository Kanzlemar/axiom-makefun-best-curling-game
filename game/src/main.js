import { render, syncHud } from './render.js';
import {
  PHASE,
  confirmAim,
  createInitialState,
  loadDemoMidEnd,
  releaseStone,
  setAim,
  setSweeping,
  startGame,
  toggleTurn,
  update,
} from './state.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(window.location.search);
const demo = params.get('demo');
const shot = params.get('shot');
const seed = Number.parseInt(params.get('seed') || '7', 10) || 7;

const state = createInitialState(seed);
const keys = new Set();
let pointerDown = false;
let lastTime = 0;
let accumulator = 0;
const FIXED = 1 / 60;

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = 1280;
  const h = 800;
  canvas.width = Math.floor(w * dpr);
  canvas.height = Math.floor(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * 1280,
    y: ((event.clientY - rect.top) / rect.height) * 800,
  };
}

function aimFromPointer(event) {
  const p = canvasPoint(event);
  const minX = 330;
  const maxX = 690;
  const t = (p.x - minX) / (maxX - minX);
  const aim = (Math.max(0, Math.min(1, t)) - 0.5) * 2;
  setAim(state, aim - state.aim);
}

function handlePrimaryAction() {
  if (state.phase === PHASE.aiming || state.phase === PHASE.title || state.phase === PHASE.gameOver) {
    confirmAim(state);
    return;
  }
  if (state.phase === PHASE.power) {
    releaseStone(state);
  }
}

function onKeyDown(event) {
  if (event.repeat) return;
  keys.add(event.code);
  if (event.code === 'Space' || event.code === 'Enter') {
    event.preventDefault();
    if (state.phase === PHASE.running) {
      setSweeping(state, true);
    } else {
      handlePrimaryAction();
    }
  }
  if (event.code === 'KeyQ' || event.code === 'KeyE') {
    toggleTurn(state);
  }
  if (event.code === 'KeyR') {
    startGame(state);
  }
}

function onKeyUp(event) {
  keys.delete(event.code);
  if (event.code === 'Space' || event.code === 'Enter') {
    if (state.phase === PHASE.running) setSweeping(state, false);
  }
}

function onPointerMove(event) {
  if (state.phase === PHASE.aiming || state.phase === PHASE.power) {
    aimFromPointer(event);
  }
}

function onPointerDown(event) {
  pointerDown = true;
  canvas.setPointerCapture?.(event.pointerId);
  if (state.phase === PHASE.aiming) {
    aimFromPointer(event);
    confirmAim(state);
  } else if (state.phase === PHASE.power) {
    aimFromPointer(event);
    releaseStone(state);
  } else if (state.phase === PHASE.running) {
    setSweeping(state, true);
  } else if (state.phase === PHASE.title || state.phase === PHASE.gameOver) {
    handlePrimaryAction();
  }
}

function onPointerUp() {
  pointerDown = false;
  if (state.phase === PHASE.running) setSweeping(state, false);
}

function applyHeldInput(dt) {
  if (state.phase === PHASE.aiming || state.phase === PHASE.power) {
    let dir = 0;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) dir -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) dir += 1;
    if (dir !== 0) setAim(state, dir * dt * 0.9);
  }
  if (state.phase === PHASE.running) {
    const sweep = keys.has('Space') || keys.has('Enter') || pointerDown;
    setSweeping(state, sweep);
  }
}

function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000 || FIXED);
  lastTime = now;
  accumulator += dt;
  while (accumulator >= FIXED) {
    applyHeldInput(FIXED);
    update(state, FIXED);
    accumulator -= FIXED;
  }
  render(ctx, state);
  syncHud(state);
  requestAnimationFrame(frame);
}

function bootShotMode() {
  if (demo === 'midend' || shot === 'midend' || shot === 'play') {
    loadDemoMidEnd(state);
  } else if (shot === 'end' || shot === 'gameover') {
    loadDemoMidEnd(state);
    state.phase = PHASE.gameOver;
    state.end = 3;
    state.scores.red = [2, 0, 1];
    state.scores.yellow = [0, 1, 0];
    state.total.red = 3;
    state.total.yellow = 1;
    state.winner = 'red';
    state.hammer = 'yellow';
    state.sweeping = false;
    state.currentStone = null;
    for (const stone of state.stones) {
      stone.vx = 0;
      stone.vy = 0;
      stone.swept = 0;
    }
    state.message = 'Red wins 3-1. A steal in end 2 made the difference.';
    state.messageTimer = 99;
  } else {
    loadDemoMidEnd(state);
    state.phase = PHASE.aiming;
    state.sweeping = false;
    if (state.currentStone) {
      state.currentStone.active = false;
      state.currentStone.removed = false;
      state.currentStone = null;
    }
    state.turnTeam = 'red';
    state.shotNumber = 4;
    state.aim = -0.18;
    state.turnDir = 1;
    state.message = 'Red to draw behind cover. Yellow holds hammer.';
    state.messageTimer = 99;
  }
  render(ctx, state);
  syncHud(state);
  window.__shotReady = true;
  window.__gameState = state;
}

function boot() {
  resize();
  window.addEventListener('resize', resize);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  if (demo || shot) {
    bootShotMode();
    return;
  }

  state.phase = PHASE.title;
  requestAnimationFrame((now) => {
    lastTime = now;
    requestAnimationFrame(frame);
  });
}

boot();
