import { SHEET, STONE } from './physics.js';
import {
  SHOT_PHASE,
  createInitialState,
  deliverStone,
  loadEndDemo,
  loadMidEndDemo,
  nudgeAim,
  setAim,
  setSweeping,
  startMatch,
  stepMatch,
  toggleSpin,
} from './state.js';
import { render } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const state = createInitialState();

const VIEW = { x: 470, y: 44, scale: 0.4 };
const keys = new Set();
let pointerDown = false;
let lastTime = 0;

function toSheet(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const px = ((clientX - rect.left) / rect.width) * canvas.width;
  const py = ((clientY - rect.top) / rect.height) * canvas.height;
  return {
    x: SHEET.left + (px - VIEW.x) / VIEW.scale,
    y: SHEET.top + (py - VIEW.y) / VIEW.scale,
  };
}

function updateStatus() {
  const hammer = state.hammer === 'red' ? 'Red' : 'Yellow';
  const next = state.nextTeam === 'red' ? 'Red' : 'Yellow';
  statusEl.textContent = `End ${state.endNumber}. Hammer ${hammer}. ${next} to throw. Score Red ${state.score.red}, Yellow ${state.score.yellow}. ${state.message}`;
}

function syncSweep() {
  const sweeping = (pointerDown || keys.has('Space')) && state.phase === SHOT_PHASE.SWEEP;
  setSweeping(state, sweeping);
}

function handleAction() {
  if (state.phase === SHOT_PHASE.AIM) {
    deliverStone(state); // locks aim first
  } else if (state.phase === SHOT_PHASE.POWER) {
    deliverStone(state);
  }
  syncSweep();
  updateStatus();
}

function restart() {
  startMatch(state);
  updateStatus();
}

function bootFromQuery() {
  const params = new URLSearchParams(window.location.search);
  if (params.get('demo') === 'midend' || params.get('shot') === 'mid' || params.get('shot') === 'play') {
    loadMidEndDemo(state);
    updateStatus();
    return;
  }
  if (params.get('shot') === 'end') {
    loadEndDemo(state);
    updateStatus();
    return;
  }
  startMatch(state);
  if (params.get('shot') === 'start') {
    state.message = 'Red to throw first. Yellow holds hammer. Aim, lock weight, then sweep.';
  }
  updateStatus();
}

canvas.addEventListener('mousemove', (event) => {
  const p = toSheet(event.clientX, event.clientY);
  if (state.phase === SHOT_PHASE.AIM) {
    setAim(state, p.x - SHEET.centerX - state.aim);
  }
  if (state.phase === SHOT_PHASE.POWER) {
    const t = 1 - Math.min(1, Math.max(0, (p.y - 850) / (STONE.launchY - 850)));
    state.power = 0.2 + t * 0.8;
  }
});

canvas.addEventListener('mousedown', (event) => {
  event.preventDefault();
  pointerDown = true;
  if (state.phase === SHOT_PHASE.SWEEP) {
    syncSweep();
    return;
  }
  handleAction();
});

window.addEventListener('mouseup', () => {
  pointerDown = false;
  syncSweep();
});

canvas.addEventListener('mouseleave', () => {
  pointerDown = false;
  syncSweep();
});

canvas.addEventListener('touchstart', (event) => {
  const touch = event.changedTouches[0];
  if (!touch) return;
  pointerDown = true;
  const p = toSheet(touch.clientX, touch.clientY);
  if (state.phase === SHOT_PHASE.AIM) setAim(state, p.x - SHEET.centerX - state.aim);
  handleAction();
  event.preventDefault();
}, { passive: false });

window.addEventListener('touchend', () => {
  pointerDown = false;
  syncSweep();
}, { passive: false });

window.addEventListener('keydown', (event) => {
  if (event.repeat) return;
  keys.add(event.code);

  if (event.code === 'KeyR') {
    restart();
    event.preventDefault();
    return;
  }
  if (event.code === 'KeyM') {
    loadMidEndDemo(state);
    updateStatus();
    event.preventDefault();
    return;
  }
  if (event.code === 'KeyS') {
    toggleSpin(state);
    updateStatus();
    event.preventDefault();
    return;
  }
  if (event.code === 'Space' || event.code === 'Enter') {
    if (state.phase === SHOT_PHASE.SWEEP) {
      syncSweep();
    } else {
      handleAction();
    }
    event.preventDefault();
    return;
  }
  if (event.code === 'ArrowLeft' || event.code === 'KeyA') {
    nudgeAim(state, -1);
    event.preventDefault();
  }
  if (event.code === 'ArrowRight' || event.code === 'KeyD') {
    nudgeAim(state, 1);
    event.preventDefault();
  }
  if (event.code === 'ArrowUp' || event.code === 'KeyW') {
    if (state.phase === SHOT_PHASE.POWER) state.power = Math.min(1, state.power + 0.04);
    event.preventDefault();
  }
  if (event.code === 'ArrowDown') {
    if (state.phase === SHOT_PHASE.POWER) state.power = Math.max(0.2, state.power - 0.04);
    event.preventDefault();
  }
});

window.addEventListener('keyup', (event) => {
  keys.delete(event.code);
  syncSweep();
});

function frame(time) {
  const dt = Math.min(0.05, (time - lastTime) / 1000 || 0);
  lastTime = time;

  if (keys.has('ArrowLeft') || keys.has('KeyA')) nudgeAim(state, -dt * 18);
  if (keys.has('ArrowRight') || keys.has('KeyD')) nudgeAim(state, dt * 18);

  syncSweep();
  stepMatch(state, dt);
  render(ctx, state);

  requestAnimationFrame(frame);
}

bootFromQuery();
render(ctx, state);
requestAnimationFrame(frame);
