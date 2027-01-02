// Match rules and mutable state for an 8-stone end of curling.

import {
  SHEET,
  STONE,
  PHYSICS,
  allStonesSettled,
  applySweepBoost,
  createStone,
  distanceToButton,
  isInHouse,
  isPastHog,
  launchStone,
  markOut,
  resolveStoneCollisions,
  stepStone,
  stoneInPlay,
} from './physics.js';

export const TEAMS = {
  red: { id: 'red', name: 'Red', color: '#d9534f' },
  yellow: { id: 'yellow', name: 'Yellow', color: '#f2c94c' },
};

export const SHOT_PHASE = {
  AIM: 'aim',
  POWER: 'power',
  SWEEP: 'sweep',
  SETTLE: 'settle',
  BETWEEN: 'between',
  END: 'end',
  MATCH: 'match',
};

const SHOTS_PER_TEAM = 4;
const TOTAL_SHOTS = SHOTS_PER_TEAM * 2;

function otherTeam(team) {
  return team === 'red' ? 'yellow' : 'red';
}

function createScoreboard() {
  return { red: 0, yellow: 0, ends: [{ red: 0, yellow: 0 }] };
}

function makeStoneSet() {
  const stones = [];
  for (let i = 0; i < SHOTS_PER_TEAM; i += 1) stones.push(createStone(`red-${i + 1}`, 'red', SHEET.centerX, SHEET.hackY + 40 + i * 34));
  for (let i = 0; i < SHOTS_PER_TEAM; i += 1) stones.push(createStone(`yellow-${i + 1}`, 'yellow', SHEET.centerX, SHEET.hackY + 176 + i * 34));
  return stones;
}

function stoneForShot(stones, team, shotIndexInTeam) {
  return stones.find((stone) => stone.id === `${team}-${shotIndexInTeam + 1}`) || null;
}

function resetStoneToRack(stone, indexInTeam) {
  const base = stone.team === 'red' ? SHEET.hackY + 40 : SHEET.hackY + 176;
  stone.x = SHEET.centerX + (indexInTeam % 2 === 0 ? -26 : 26);
  stone.y = base + indexInTeam * 34;
  stone.vx = 0;
  stone.vy = 0;
  stone.spin = 0;
  stone.out = false;
  stone.stopped = true;
  stone.active = true;
  stone.swept = 0;
  stone.trail = [];
}

export function createInitialState() {
  const stones = makeStoneSet();
  return {
    phase: SHOT_PHASE.AIM,
    endNumber: 1,
    maxEnds: 1,
    hammer: 'yellow',
    nextTeam: 'red',
    shotInEnd: 0,
    redThrown: 0,
    yellowThrown: 0,
    activeStoneId: null,
    aim: 0,
    aimDir: 1,
    power: 0.56,
    powerDir: 1,
    spin: 1,
    sweeping: false,
    broom: { x: SHEET.centerX, y: SHEET.teeY + 180, active: false },
    message: 'Red to throw. Aim, then set weight.',
    lastResult: '',
    score: createScoreboard(),
    stones,
    winner: null,
    demo: false,
  };
}

export function resetMatch(state) {
  const fresh = createInitialState();
  Object.keys(state).forEach((key) => { delete state[key]; });
  Object.assign(state, fresh);
  stonesToRack(state);
  syncActiveStone(state);
  return state;
}

function stonesToRack(state) {
  let red = 0;
  let yellow = 0;
  for (const stone of state.stones) {
    const idx = stone.team === 'red' ? red++ : yellow++;
    resetStoneToRack(stone, idx);
  }
}

function syncActiveStone(state) {
  const team = state.nextTeam;
  const shotIndex = team === 'red' ? state.redThrown : state.yellowThrown;
  const stone = stoneForShot(state.stones, team, shotIndex);
  state.activeStoneId = stone ? stone.id : null;
  if (stone) {
    stone.x = SHEET.centerX + state.aim;
    stone.y = STONE.launchY;
    stone.vx = 0;
    stone.vy = 0;
    stone.stopped = true;
    stone.out = false;
    stone.active = true;
    stone.trail = [];
  }
}

export function getActiveStone(state) {
  return state.stones.find((stone) => stone.id === state.activeStoneId) || null;
}

export function getStoneById(state, id) {
  return state.stones.find((stone) => stone.id === id) || null;
}

export function countThrown(state, team) {
  return team === 'red' ? state.redThrown : state.yellowThrown;
}

export function shotsRemaining(state, team) {
  return SHOTS_PER_TEAM - countThrown(state, team);
}

export function currentShotNumber(state) {
  return countThrown(state, state.nextTeam) + 1;
}

function houseStones(state) {
  return state.stones.filter((stone) => stoneInPlay(stone) && isInHouse(stone));
}

export function scoreEnd(state) {
  const inHouse = houseStones(state)
    .map((stone) => ({ team: stone.team, d: distanceToButton(stone) }))
    .sort((a, b) => a.d - b.d);

  if (inHouse.length === 0) {
    return { team: null, points: 0, detail: 'Blank end. Hammer stays.' };
  }

  const winner = inHouse[0].team;
  let points = 0;
  for (const stone of inHouse) {
    if (stone.team !== winner) break;
    points += 1;
  }

  const other = otherTeam(winner);
  const otherBest = inHouse.find((stone) => stone.team === other);
  const detail = otherBest
    ? `${TEAMS[winner].name} scores ${points}, closest by ${(otherBest.d - inHouse[points - 1].d).toFixed(1)}.`
    : `${TEAMS[winner].name} scores ${points}, uncontested.`;
  return { team: winner, points, detail };
}

function finishEnd(state) {
  const result = scoreEnd(state);
  const endIndex = state.endNumber - 1;
  state.score.ends[endIndex] = { red: 0, yellow: 0 };
  if (result.team) {
    state.score[result.team] += result.points;
    state.score.ends[endIndex][result.team] = result.points;
    state.hammer = otherTeam(result.team); // scored team loses hammer
    state.lastResult = `${TEAMS[result.team].name} takes ${result.points}.`;
  } else {
    state.lastResult = 'Blank end.';
  }
  state.message = `${result.detail} ${state.hammer === 'red' ? 'Red' : 'Yellow'} keeps hammer.`;
  state.winner = state.score.red === state.score.yellow ? 'tie' : (state.score.red > state.score.yellow ? 'red' : 'yellow');
  state.phase = SHOT_PHASE.MATCH;
}

function beginNextShot(state) {
  if (state.redThrown >= SHOTS_PER_TEAM && state.yellowThrown >= SHOTS_PER_TEAM) {
    finishEnd(state);
    return;
  }

  // Hammer throws last: non-hammer alternates first each pair.
  const lead = otherTeam(state.hammer);
  const leadThrown = countThrown(state, lead);
  const hammerThrown = countThrown(state, state.hammer);
  state.nextTeam = leadThrown <= hammerThrown && leadThrown < SHOTS_PER_TEAM ? lead : state.hammer;
  if (countThrown(state, state.nextTeam) >= SHOTS_PER_TEAM) {
    state.nextTeam = otherTeam(state.nextTeam);
  }

  state.phase = SHOT_PHASE.AIM;
  state.sweeping = false;
  state.broom.active = false;
  state.aimDir = 1;
  state.power = 0.56;
  state.powerDir = 1;
  state.message = `${TEAMS[state.nextTeam].name} to throw. Aim left/right, then lock weight.`;
  syncActiveStone(state);
}

export function startMatch(state) {
  resetMatch(state);
  state.message = 'Red throws first. Yellow has hammer. Aim, then lock weight.';
  beginNextShot(state);
}

export function setAim(state, delta) {
  if (state.phase !== SHOT_PHASE.AIM) return;
  state.aim = Math.max(-42, Math.min(42, state.aim + delta));
  const stone = getActiveStone(state);
  if (stone) stone.x = SHEET.centerX + state.aim;
}

export function nudgeAim(state, direction) {
  setAim(state, direction * 2.2);
}

export function toggleSpin(state) {
  if (state.phase !== SHOT_PHASE.AIM && state.phase !== SHOT_PHASE.POWER) return;
  state.spin *= -1;
}

export function lockAim(state) {
  if (state.phase !== SHOT_PHASE.AIM) return;
  state.phase = SHOT_PHASE.POWER;
  state.message = `${TEAMS[state.nextTeam].name}: set weight, then deliver.`;
}

export function setPower(state, value) {
  state.power = Math.max(0.2, Math.min(1, value));
}

export function deliverStone(state) {
  if (state.phase === SHOT_PHASE.AIM) {
    lockAim(state);
    return;
  }
  if (state.phase !== SHOT_PHASE.POWER) return;
  const stone = getActiveStone(state);
  if (!stone) return;

  const speed = 150 + state.power * 220;
  const aimOffset = state.aim;
  launchStone(stone, speed, aimOffset, state.spin);
  stone.trail.push({ x: stone.x, y: stone.y, sweep: 0 });
  if (state.nextTeam === 'red') state.redThrown += 1;
  else state.yellowThrown += 1;
  state.shotInEnd += 1;
  state.phase = SHOT_PHASE.SWEEP;
  state.sweeping = false;
  state.broom.active = true;
  state.broom.x = stone.x;
  state.broom.y = stone.y - 34;
  state.message = `${TEAMS[state.nextTeam].name} stone running. Hold sweep to carry it farther.`;
}

export function setSweeping(state, sweeping) {
  if (state.phase !== SHOT_PHASE.SWEEP) {
    state.sweeping = false;
    state.broom.active = false;
    return;
  }
  state.sweeping = sweeping;
  state.broom.active = true;
}

export function updateAimOscillation(state, dt) {
  if (state.phase !== SHOT_PHASE.AIM) return;
  state.aim += state.aimDir * dt * 28;
  if (state.aim > 42) { state.aim = 42; state.aimDir = -1; }
  if (state.aim < -42) { state.aim = -42; state.aimDir = 1; }
  const stone = getActiveStone(state);
  if (stone) stone.x = SHEET.centerX + state.aim;
}

export function updatePowerOscillation(state, dt) {
  if (state.phase !== SHOT_PHASE.POWER) return;
  state.power += state.powerDir * dt * 0.75;
  if (state.power >= 1) { state.power = 1; state.powerDir = -1; }
  if (state.power <= 0.2) { state.power = 0.2; state.powerDir = 1; }
}

function cleanupAfterShot(state) {
  for (const stone of state.stones) {
    if (!stoneInPlay(stone)) continue;
    if (stone.y > SHEET.hogNearY + 30 && stone.vy >= -1) markOut(stone);
    if (!isPastHog(stone) && Math.abs(stone.vy) < 0.01 && Math.abs(stone.vx) < 0.01 && stone.y > SHEET.hogFarY + 20) {
      // Stones that never cross far hog are removed in real curling when no stones remain in play.
      // Keep simple: only remove clearly dead short stones that are far from house action.
      if (distanceToButton(stone) > 700) markOut(stone);
    }
  }
}

export function stepMatch(state, dt) {
  updateAimOscillation(state, dt);
  updatePowerOscillation(state, dt);

  if (state.phase !== SHOT_PHASE.SWEEP && state.phase !== SHOT_PHASE.SETTLE) return;

  const active = getActiveStone(state);
  for (const stone of state.stones) {
    if (!stoneInPlay(stone)) continue;
    const sweeping = state.sweeping && active && stone.id === active.id;
    if (sweeping) applySweepBoost(stone, dt * 1.8);
    stepStone(stone, dt, sweeping);
  }
  resolveStoneCollisions(state.stones);

  if (active && stoneInPlay(active)) {
    state.broom.x = active.x + (state.sweeping ? 10 : 16);
    state.broom.y = active.y - 30;
    state.broom.active = !active.stopped;
  } else {
    state.broom.active = false;
  }

  if (allStonesSettled(state.stones)) {
    cleanupAfterShot(state);
    state.sweeping = false;
    state.broom.active = false;
    state.phase = SHOT_PHASE.BETWEEN;
    beginNextShot(state);
  }
}

function placeStone(state, team, indexInTeam, x, y, vx = 0, vy = 0, spin = 0) {
  const stone = stoneForShot(state.stones, team, indexInTeam);
  if (!stone) return null;
  stone.active = true;
  stone.out = false;
  stone.stopped = Math.abs(vx) < 0.01 && Math.abs(vy) < 0.01;
  stone.x = x;
  stone.y = y;
  stone.vx = vx;
  stone.vy = vy;
  stone.spin = spin;
  stone.swept = 0;
  stone.trail = [{ x, y, sweep: 0 }];
  return stone;
}

function markThrown(state, team, count) {
  if (team === 'red') state.redThrown = count;
  else state.yellowThrown = count;
}

export function loadMidEndDemo(state) {
  resetMatch(state);
  state.demo = true;
  state.hammer = 'yellow';
  state.nextTeam = 'yellow';
  state.endNumber = 1;
  state.maxEnds = 1;
  state.message = 'Mid-end: Yellow has hammer. Sweep to bite the button.';
  state.score = { red: 0, yellow: 0, ends: [{ red: 0, yellow: 0 }] };

  stonesToRack(state);
  // Red stones already in play.
  placeStone(state, 'red', 0, SHEET.centerX - 10, SHEET.teeY + 10);
  placeStone(state, 'red', 1, SHEET.centerX + 46, SHEET.teeY - 34);
  placeStone(state, 'red', 2, SHEET.centerX - 54, SHEET.teeY + 82);
  markThrown(state, 'red', 3);

  // Yellow stones already in play.
  placeStone(state, 'yellow', 0, SHEET.centerX + 8, SHEET.teeY - 58);
  placeStone(state, 'yellow', 1, SHEET.centerX - 76, SHEET.teeY - 8);
  markThrown(state, 'yellow', 2);

  // Active yellow stone: delivered, curling in with a visible brush trail.
  const active = placeStone(state, 'yellow', 2, SHEET.centerX + 38, 700, -7, -118, -1);
  if (active) {
    active.stopped = false;
    active.swept = 0.75;
    active.trail = [];
    for (let i = 0; i < 18; i += 1) {
      const t = i / 17;
      active.trail.push({
        x: SHEET.centerX + 24 + t * 14 + Math.sin(t * 2.4) * 4,
        y: 980 - t * 280,
        sweep: 0.25 + t * 0.75,
      });
    }
    state.activeStoneId = active.id;
    state.phase = SHOT_PHASE.SWEEP;
    state.sweeping = true;
    state.broom.active = true;
    state.broom.x = active.x + 10;
    state.broom.y = active.y - 30;
    state.shotInEnd = 5;
  }

  // Remaining stones stay on rack.
  for (let i = 3; i < SHOTS_PER_TEAM; i += 1) {
    const red = stoneForShot(state.stones, 'red', i);
    const yellow = stoneForShot(state.stones, 'yellow', i);
    if (red) resetStoneToRack(red, i);
    if (yellow) resetStoneToRack(yellow, i);
  }
  return state;
}

export function loadEndDemo(state) {
  resetMatch(state);
  state.demo = true;
  state.hammer = 'yellow';
  state.nextTeam = 'yellow';
  state.endNumber = 1;
  stonesToRack(state);

  placeStone(state, 'red', 0, SHEET.centerX - 4, SHEET.teeY + 14);
  placeStone(state, 'red', 1, SHEET.centerX + 58, SHEET.teeY - 26);
  placeStone(state, 'red', 2, SHEET.centerX - 72, SHEET.teeY - 2);
  placeStone(state, 'red', 3, SHEET.centerX + 18, SHEET.teeY + 92);
  markThrown(state, 'red', 4);

  placeStone(state, 'yellow', 0, SHEET.centerX + 2, SHEET.teeY - 52);
  placeStone(state, 'yellow', 1, SHEET.centerX - 24, SHEET.teeY - 10);
  placeStone(state, 'yellow', 2, SHEET.centerX + 84, SHEET.teeY + 54);
  placeStone(state, 'yellow', 3, SHEET.centerX - 118, SHEET.teeY + 118);
  markThrown(state, 'yellow', 4);

  state.shotInEnd = 8;
  state.activeStoneId = null;
  finishEnd(state);
  state.message = `${state.lastResult} Yellow held hammer. Final score ${state.score.red}-${state.score.yellow}.`;
  return state;
}

export function formatScore(state) {
  return `${state.score.red} - ${state.score.yellow}`;
}

export function hammerName(state) {
  return TEAMS[state.hammer].name;
}

export function nextTeamName(state) {
  return TEAMS[state.nextTeam].name;
}

export function phaseLabel(state) {
  switch (state.phase) {
    case SHOT_PHASE.AIM: return 'Aim';
    case SHOT_PHASE.POWER: return 'Weight';
    case SHOT_PHASE.SWEEP: return 'Sweep';
    case SHOT_PHASE.SETTLE: return 'Settle';
    case SHOT_PHASE.END: return 'End';
    case SHOT_PHASE.MATCH: return 'Final';
    default: return 'Ready';
  }
}
