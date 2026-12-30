// Entry loop: wires input -> state/rules/physics -> render/UI. Fixed-step simulation.
// Supports deterministic screenshot scenes via ?shot=start|play|end&seed=N and a live
// demo scene via ?demo=midend (or ?demo=midend&play=1 to keep playing).

import { STEP } from './config.js';
import { createRandom } from './random.js';
import { createInitialState, resetMatch, stepMatch, PHASE } from './state.js';
import { createRenderer } from './render.js';
import { createUi } from './ui.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const demo = params.get('demo');
const autoPlay = params.get('play') === '1';
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 1337;

const canvas = document.getElementById('game');
const renderer = createRenderer(canvas);
const ui = createUi();
const state = createInitialState();
resetMatch(state);

function runShot(name) {
  const rng = createRandom(seed);
  stageShot(name, state, rng);
  ui.sync(state);
  if (name === 'start') {
    ui.showTitle(state);
  } else if (name === 'end') {
    // ui.sync already shows game-over overlay
  } else {
    ui.setOverlay(false);
  }
  // render twice to ensure layout/fonts settle
  let painted = 0;
  function paint() {
    renderer.draw(state);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function createInput() {
  const keys = new Set();
  let confirmQueued = false;
  let toggleSpinQueued = false;
  let pointerDown = false;

  function isDown(code) { return keys.has(code); }

  window.addEventListener('keydown', (e) => {
    const code = e.code;
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'KeyA', 'KeyD', 'KeyW', 'KeyS', 'KeyQ', 'KeyE', 'ShiftLeft', 'ShiftRight'].includes(code)) {
      e.preventDefault();
    }
    if (e.repeat) {
      keys.add(code);
      return;
    }
    keys.add(code);
    if (code === 'Space' || code === 'Enter') confirmQueued = true;
    if (code === 'KeyQ' || code === 'KeyE') toggleSpinQueued = true;
  });
  window.addEventListener('keyup', (e) => { keys.delete(e.code); });
  window.addEventListener('blur', () => { keys.clear(); pointerDown = false; });

  // Pointer: click/tap confirms; holding pointer sweeps.
  canvas.addEventListener('pointerdown', (e) => {
    pointerDown = true;
    confirmQueued = true;
    canvas.setPointerCapture(e.pointerId);
  });
  window.addEventListener('pointerup', () => { pointerDown = false; });
  window.addEventListener('pointercancel', () => { pointerDown = false; });

  function read() {
    let aimDir = 0;
    if (isDown('ArrowLeft') || isDown('KeyA')) aimDir -= 1;
    if (isDown('ArrowRight') || isDown('KeyD')) aimDir += 1;
    let powerNudge = 0;
    if (isDown('ArrowUp') || isDown('KeyW')) powerNudge += 1;
    if (isDown('ArrowDown') || isDown('KeyS')) powerNudge -= 1;
    const sweep = isDown('ShiftLeft') || isDown('ShiftRight') || pointerDown;
    const input = {
      aimDir,
      powerNudge,
      sweep,
      confirm: confirmQueued,
      toggleSpin: toggleSpinQueued,
    };
    confirmQueued = false;
    toggleSpinQueued = false;
    return input;
  }

  return { read };
}

function runGame() {
  const input = createInput();
  let started = false;
  let accumulator = 0;
  let last = performance.now();
  let lastPhase = state.phase;

  ui.showTitle(state);
  renderer.draw(state);

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    accumulator += dt;

    const inp = input.read();

    if (!started) {
      // Show title screen; start on confirm.
      if (inp.confirm) {
        started = true;
        resetMatch(state);
        ui.setOverlay(false);
        ui.announce('End 1. Red to throw.');
        accumulator = 0;
      } else {
        renderer.draw(state);
        ui.sync(state);
        // keep title overlay
        ui.showTitle(state);
        return;
      }
    }

    // Confirm also used inside match; pass through.
    // For score/gameover screens we want a single confirm pulse (already edged).
    while (accumulator >= STEP) {
      stepMatch(state, STEP, inp);
      // consume one-shot inputs after first step
      inp.confirm = false;
      inp.toggleSpin = false;
      // but keep aim/power/sweep held
      accumulator -= STEP;
    }

    if (state.phase !== lastPhase) {
      ui.announce(state.message);
      lastPhase = state.phase;
    }

    ui.sync(state);
    renderer.draw(state);
  }

  requestAnimationFrame(frame);
}

if (shot) {
  runShot(shot);
} else if (demo) {
  const rng = createRandom(seed);
  stageShot(demo, state, rng);
  ui.sync(state);
  ui.setOverlay(false);
  ui.announce('Demo: mid-end position. Sweep and deliver.');
  if (autoPlay) {
    runGameFromCurrent();
  } else {
    // Render static demo but keep it interactive after a click/space (start game loop but don't reset)
    runInteractiveFromCurrent();
  }
} else {
  runGame();
}

function runInteractiveFromCurrent() {
  const input = createInput();
  let accumulator = 0;
  let last = performance.now();
  let lastPhase = state.phase;
  let interactive = false;
  // draw static frame first
  renderer.draw(state);
  ui.sync(state);
  ui.setOverlay(true, {
    eyebrow: 'Mid-end demo',
    title: 'Stones in the house',
    body: 'Red has hammer. Yellow is sitting shot. Press Space to take control and throw.',
    score: `Red ${state.totals[0]}  ·  Yellow ${state.totals[1]}`,
    prompt: 'Press Space to play this end',
  });

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const inp = input.read();

    if (!interactive) {
      if (inp.confirm) {
        interactive = true;
        ui.setOverlay(false);
        accumulator = 0;
      } else {
        renderer.draw(state);
        return;
      }
    }

    accumulator += dt;
    while (accumulator >= STEP) {
      stepMatch(state, STEP, inp);
      inp.confirm = false;
      inp.toggleSpin = false;
      accumulator -= STEP;
    }
    if (state.phase !== lastPhase) {
      ui.announce(state.message);
      lastPhase = state.phase;
    }
    ui.sync(state);
    renderer.draw(state);
  }
  requestAnimationFrame(frame);
}

function runGameFromCurrent() {
  // Used for ?demo=...&play=1 - just start the normal loop from current state.
  const input = createInput();
  let accumulator = 0;
  let last = performance.now();
  let lastPhase = state.phase;
  ui.setOverlay(false);
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const inp = input.read();
    accumulator += dt;
    while (accumulator >= STEP) {
      stepMatch(state, STEP, inp);
      inp.confirm = false;
      inp.toggleSpin = false;
      accumulator -= STEP;
    }
    if (state.phase !== lastPhase) { ui.announce(state.message); lastPhase = state.phase; }
    ui.sync(state);
    renderer.draw(state);
  }
  requestAnimationFrame(frame);
}
