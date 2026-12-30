// Deterministic screenshot/demo scenes. Uses the real rules/physics so captures look like real play.
// ?shot=start|play|end renders a staged frame and sets window.__shotReady.
// ?demo=midend stages an exciting mid-end position (both teams in house, active brush trail).

import { DELIVERY, MATCH, PHASE, RINK, SWEEP } from './config.js';
import { createStone, stepStones, allStopped } from './physics.js';
import { resetMatch } from './state.js';

function placeStone(state, team, x, y, spin = 0) {
  const s = createStone(state.stones.length, team, x, y);
  s.inPlay = true;
  s.released = true;
  s.crossedFarHog = true; // in-house stones have crossed
  s.spin = spin;
  state.stones.push(s);
  return s;
}

function simulateShot(state, angleDeg, power, spin, sweepPlan) {
  // sweepPlan: function(t, stone) -> bool
  const stone = createStone(state.stones.length, state.turn, RINK.startX, RINK.startY);
  const angle = -Math.PI / 2 + (angleDeg * Math.PI) / 180;
  stone.vx = Math.cos(angle) * power;
  stone.vy = Math.sin(angle) * power;
  stone.spin = spin;
  stone.released = true;
  stone.inPlay = true;
  state.stones.push(stone);
  state.thrown[state.turn] += 1;
  state.shot += 1;
  state.runningId = stone.id;
  state.sweepBudget = SWEEP.budget;
  state.sweeping = false;
  state.phase = PHASE.SWEEP;

  let t = 0;
  for (let i = 0; i < 2000; i++) {
    t += 1 / 60;
    const moving = !stone.inPlay ? false : (Math.hypot(stone.vx, stone.vy) > 2.5);
    const wantSweep = moving && sweepPlan ? sweepPlan(t, stone) : false;
    stone.sweeping = wantSweep && state.sweepBudget > 0;
    if (stone.sweeping) {
      state.sweepBudget = Math.max(0, state.sweepBudget - SWEEP.drain / 60);
      recordTrail(stone);
    }
    stepStones(state.stones, 1 / 60);
    if (allStopped(state.stones)) break;
  }
  stone.sweeping = false;
  state.sweeping = false;
  state.runningId = -1;
  // switch turn for next manual/setup action
  state.turn = state.turn === 0 ? 1 : 0;
  state.spin = state.turn === 0 ? 1 : -1;
  state.phase = PHASE.AIM;
  state.sweepBudget = SWEEP.budget;
}

function recordTrail(stone) {
  if (!stone.trail) stone.trail = [];
  const last = stone.trail[stone.trail.length - 1];
  const dx = last ? stone.x - last.x : 999;
  const dy = last ? stone.y - last.y : 999;
  if (dx * dx + dy * dy > 36) {
    stone.trail.push({ x: stone.x, y: stone.y - stone.radius - 4 });
    if (stone.trail.length > 40) stone.trail.shift();
  }
}

function setupMidEnd(state) {
  resetMatch(state);
  state.end = 2;
  // End 1: blank (hammer stayed with Red). Set totals to reflect a close game.
  state.endScores[0] = [0, 0];
  state.endScores[1] = [null, null];
  state.totals = [1, 1];
  state.hammer = 0; // Red has hammer
  state.turn = 1; // Yellow throws now (no hammer team throws first)
  state.thrown = [0, 0];
  state.stones = [];
  state.shot = 8;

  // Place a realistic mid-end position: both teams in house, one guard.
  // Yellow (team 1) sitting shot near button, slightly high.
  placeStone(state, 1, RINK.houseX - 8, RINK.teeY - 10, -1);
  // Red (team 0) second shot, biting the 8-foot.
  placeStone(state, 0, RINK.houseX + 44, RINK.teeY + 28, 1);
  // Yellow third, top 12-foot.
  placeStone(state, 1, RINK.houseX - 52, RINK.teeY - 78, -1);
  // Red guard left of center.
  placeStone(state, 0, RINK.houseX - 22, RINK.hogFarY + 120, 1);
  // Yellow stone out wide in house (back 8-foot).
  placeStone(state, 1, RINK.houseX + 72, RINK.teeY - 52, 1);

  state.thrown = [2, 4]; // 6 stones played including the running stone
  state.turn = 1; // yellow delivered this stone
  state.spin = -1;
  state.phase = PHASE.SWEEP;
  state.sweepBudget = SWEEP.budget * 0.55;
  state.message = 'Yellow draws around the guard - sweep to hold the line!  Red has hammer.'

  // Add a running yellow stone with a visible brush trail (the exciting moment).
  const run = createStone(state.stones.length, 1, RINK.houseX - 60, RINK.hogFarY + 70);
  run.vx = 18;
  run.vy = -185;
  run.spin = -1;
  run.inPlay = true;
  run.released = true;
  run.crossedFarHog = true;
  run.sweeping = true;
  run.trail = [
    { x: RINK.houseX - 18, y: RINK.hogNearY - 40 },
    { x: RINK.houseX - 28, y: RINK.hogNearY - 120 },
    { x: RINK.houseX - 38, y: RINK.hogNearY - 210 },
    { x: RINK.houseX - 48, y: RINK.hogNearY - 300 },
    { x: RINK.houseX - 55, y: RINK.hogNearY - 390 },
    { x: RINK.houseX - 58, y: RINK.hogNearY - 470 },
  ];
  state.stones.push(run);
  state.runningId = run.id;
  state.shot = 9;
  state.sweeping = true;
}

function setupPlay(state) {
  resetMatch(state);
  // Simulate a couple of real shots so it looks like a game in progress.
  state.turn = 0; // red throws first (yellow has hammer default 0? wait resetMatch gives hammer 0, so team 1 throws first)
  // After resetMatch: hammer 0, turn = teamWithoutHammer(0)=1. So yellow throws first.
  // Let's set up: hammer is yellow (1), red throws first.
  state.hammer = 1;
  state.turn = 0;
  state.spin = 1;
  state.message = 'Red to throw. Aim for the button.';

  // Shot 1 (Red): draw to top of house
  simulateShot(state, -1.5, 238, 1, (t) => t > 1.2 && t < 2.0);
  // Shot 2 (Yellow): guard
  simulateShot(state, 1.0, 205, -1, null);
  // Shot 3 (Red): another draw, slightly heavy, swept
  simulateShot(state, 2.2, 255, 1, (t) => t > 1.0 && t < 2.3);

  // Leave as Red's turn? after 3 shots: turn should be yellow (4th). 
  // simulateShot flips turn; after 3 shots starting at red: red, yellow, red done => turn yellow.
  state.turn = 1;
  state.spin = -1;
  state.hammer = 1;
  state.end = 1;
  state.phase = PHASE.AIM;
  state.message = 'Yellow to throw: draw around the guard or hit the red stone.';
}

function setupEnd(state) {
  resetMatch(state);
  // Finished game: Red wins 4-2.
  state.end = 4;
  state.totals = [4, 2];
  state.endScores = [[1, 0], [0, 2], [2, 0], [1, 0]];
  state.hammer = 0;
  state.thrown = [4, 4];
  state.winner = 0;
  state.phase = PHASE.GAME_OVER;
  state.message = 'Game over: Red wins 4-2!';

  // Show final house position: red scoring two.
  placeStone(state, 0, RINK.houseX - 6, RINK.teeY + 4, 1);
  placeStone(state, 0, RINK.houseX + 30, RINK.teeY - 36, -1);
  placeStone(state, 1, RINK.houseX - 48, RINK.teeY + 40, 1);
  placeStone(state, 0, RINK.houseX - 88, RINK.teeY - 20, 1);
  placeStone(state, 1, RINK.houseX + 90, RINK.teeY + 70, -1);
}

export function stageShot(name, state, rng) {
  if (name === 'midend' || name === 'play') {
    // "play" gives an action mid-end with sweep trail (most exciting). "midend" same.
    // We support "play" as a mid-game action frame for the screenshot name.
    // For the 3 default shots: start=title, play=midend action, end=game over.
    // But also allow demo=midend.
  }
  if (name === 'start') {
    resetMatch(state);
    // Show a clean opening setup: stones placed? no, just title state.
    // put a couple of stones to make it look like curling, but keep phase AIM.
    state.hammer = 1;
    state.turn = 0;
    state.spin = 1;
    state.totals = [0, 0];
    state.end = 1;
    state.phase = PHASE.AIM;
    state.message = 'Red to throw first. Yellow has the hammer.';
    return;
  }
  if (name === 'play' || name === 'midend') {
    setupMidEnd(state);
    return;
  }
  if (name === 'aim') {
    setupAim(state);
    return;
  }
  if (name === 'end') {
    setupEnd(state);
    return;
  }
  // default
  resetMatch(state);
}

function setupAim(state) {
  resetMatch(state);
  state.hammer = 1; // yellow has hammer
  state.turn = 0;    // red throws
  state.spin = 1;
  state.end = 1;
  state.totals = [0, 0];
  state.thrown = [0, 1];
  state.shot = 1;
  // one yellow guard already placed
  placeStone(state, 1, RINK.houseX + 10, RINK.hogFarY + 140, -1);
  state.phase = PHASE.AIM;
  state.aim = -Math.PI / 2 - 0.06;
  state.power = 255;
  state.message = 'Red to throw: aim around the guard and set weight.';
}
