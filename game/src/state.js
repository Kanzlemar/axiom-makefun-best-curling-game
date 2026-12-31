// Game state and curling rules: ends, hammer, stone delivery order, scoring, and demo setup.
// This module owns the match logic; physics owns motion.

import {
  STONE_R,
  createStone,
  deliverStone,
  stepStone,
  resolveAllCollisions,
  anyMoving,
  distanceTo,
} from './physics.js';

export const TEAM_RED = 'red';
export const TEAM_YELLOW = 'yellow';
export const TEAMS = [TEAM_RED, TEAM_YELLOW];

export const SHEET = {
  width: 1280,
  height: 800,
  margin: 40,
  hogY: 530, // hog line stones must fully cross to remain in play (delivery from top)
  backY: 130, // back boundary
  hackY: 730, // delivery origin y
  centerX: 640,
  house: { x: 640, y: 260, r12: 120, r8: 84, r4: 48, rButton: 14 },
};

export const RULES = {
  ends: 8,
  stonesPerTeam: 4, // 8 stones per end total (4 each) for brisk play/readable screenshots
  deliverySpeedMin: 120,
  deliverySpeedMax: 420,
};

export function otherTeam(team) {
  return team === TEAM_RED ? TEAM_YELLOW : TEAM_RED;
}

function createRng(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function stoneSetForEnd() {
  const stones = [];
  let id = 0;
  for (const team of TEAMS) {
    for (let i = 0; i < RULES.stonesPerTeam; i += 1) {
      stones.push(createStone(`${team}-${i}`, team, SHEET.centerX, SHEET.hackY));
    }
  }
  return stones;
}

export function createInitialState(seed = 1) {
  const random = createRng(seed);
  const state = {
    seed,
    random,
    phase: 'title', // title | aiming | sliding | between_ends | game_over
    end: 1,
    endsTotal: RULES.ends,
    hammer: TEAM_YELLOW, // has last stone; red throws first in end 1
    nextTeam: TEAM_RED,
    stones: stoneSetForEnd(),
    thrown: { [TEAM_RED]: 0, [TEAM_YELLOW]: 0 },
    scores: { [TEAM_RED]: 0, [TEAM_YELLOW]: 0 },
    endScores: [],
    message: 'Red to throw',
    input: {
      aimX: SHEET.centerX,
      power: 0.62,
      spin: 1,
      sweeping: false,
    },
    currentStoneId: null,
    winner: null,
    shotName: '',
    demo: null,
    sweepTrail: [], // recent broom positions for visible trail
  };
  state.currentStoneId = nextUndeliveredId(state, state.nextTeam);
  syncMessage(state);
  return state;
}

export function resetMatch(state, seed = state.seed) {
  const fresh = createInitialState(seed);
  Object.keys(state).forEach((k) => delete state[k]);
  Object.assign(state, fresh);
  return state;
}

function nextUndeliveredId(state, team) {
  for (const stone of state.stones) {
    if (stone.team === team && !stone.delivered) return stone.id;
  }
  return null;
}

function countDelivered(state, team) {
  let n = 0;
  for (const stone of state.stones) if (stone.team === team && stone.delivered) n += 1;
  return n;
}

export function currentStone(state) {
  return state.stones.find((s) => s.id === state.currentStoneId) || null;
}

export function allDelivered(state) {
  return countDelivered(state, TEAM_RED) >= RULES.stonesPerTeam &&
    countDelivered(state, TEAM_YELLOW) >= RULES.stonesPerTeam;
}

export function inHouse(stone) {
  if (!stone.active) return false;
  return distanceTo(stone.x, stone.y, SHEET.house.x, SHEET.house.y) <= SHEET.house.r12 + STONE_R;
}

export function inPlay(stone) {
  if (!stone.active) return false;
  // out if fully past back line, through far side, or never crossed hog after release when stopped
  if (stone.y < SHEET.backY - STONE_R) return false;
  if (stone.y > SHEET.height - 20) return false;
  if (stone.x < SHEET.margin - STONE_R || stone.x > SHEET.width - SHEET.margin + STONE_R) return false;
  // hog line rule: stone must fully cross hogY toward house to remain once stopped
  if (stone.stopped && stone.y > SHEET.hogY - STONE_R) return false;
  return true;
}

export function cleanupStones(state) {
  for (const stone of state.stones) {
    if (!stone.active) continue;
    if (!inPlay(stone)) {
      stone.active = false;
      stone.stopped = true;
      stone.vx = 0;
      stone.vy = 0;
    }
  }
}

export function scoreEnd(state) {
  // Closest stone(s) to button score; only one team scores.
  const houseStones = state.stones
    .filter((s) => inHouse(s))
    .map((s) => ({ team: s.team, d: distanceTo(s.x, s.y, SHEET.house.x, SHEET.house.y) }))
    .sort((a, b) => a.d - b.d);
  if (houseStones.length === 0) {
    return { team: null, points: 0, hammerNext: state.hammer }; // blank end: hammer stays
  }
  const winner = houseStones[0].team;
  let points = 0;
  for (const s of houseStones) {
    if (s.team === winner) points += 1;
    else break;
  }
  // hammer goes to team that did NOT score; if they scored, they lose hammer
  const hammerNext = winner === TEAM_RED ? TEAM_YELLOW : TEAM_RED;
  return { team: winner, points, hammerNext };
}

function syncMessage(state) {
  if (state.phase === 'game_over') {
    const r = state.scores[TEAM_RED];
    const y = state.scores[TEAM_YELLOW];
    if (r === y) state.message = `Draw ${r}-${y}. Press R to play again.`;
    else {
      const winner = r > y ? 'Red' : 'Yellow';
      state.message = `${winner} wins ${Math.max(r, y)}-${Math.min(r, y)}. Press R to play again.`;
    }
    return;
  }
  if (state.phase === 'between_ends') {
    state.message = `End ${state.end} complete. Press Space for next end.`;
    return;
  }
  if (state.phase === 'sliding') {
    state.message = state.input.sweeping ? 'Sweeping! Hold mouse / Space to sweep.' : 'Stone sliding... sweep to hold the line.';
    return;
  }
  const name = state.nextTeam === TEAM_RED ? 'Red' : 'Yellow';
  const hammer = state.hammer === state.nextTeam ? ' (hammer)' : '';
  const left = RULES.stonesPerTeam - countDelivered(state, state.nextTeam);
  state.message = `${name}${hammer} to throw. Stones left: ${left}.`;
}

function prepareNextStone(state) {
  state.currentStoneId = nextUndeliveredId(state, state.nextTeam);
  const stone = currentStone(state);
  if (stone) {
    stone.x = clamp(state.input.aimX, SHEET.margin + 60, SHEET.width - SHEET.margin - 60);
    stone.y = SHEET.hackY;
    stone.vx = 0;
    stone.vy = 0;
    stone.active = false;
    stone.stopped = false;
    stone.delivered = false;
  }
}

function advanceTurn(state) {
  cleanupStones(state);
  if (allDelivered(state)) {
    const result = scoreEnd(state);
    state.endScores.push({ end: state.end, ...result });
    if (result.team) state.scores[result.team] += result.points;
    state.hammer = result.hammerNext;
    if (state.end >= state.endsTotal) {
      state.phase = 'game_over';
      state.winner = state.scores[TEAM_RED] === state.scores[TEAM_YELLOW]
        ? null
        : (state.scores[TEAM_RED] > state.scores[TEAM_YELLOW] ? TEAM_RED : TEAM_YELLOW);
    } else {
      state.phase = 'between_ends';
    }
    syncMessage(state);
    return;
  }

  // Alternate throw order: team without hammer throws first each end.
  // Next team is the one with fewer delivered stones, but respecting alternation.
  const redDone = countDelivered(state, TEAM_RED);
  const yellowDone = countDelivered(state, TEAM_YELLOW);
  // Hammer team throws second in each pair.
  const lead = otherTeam(state.hammer);
  if (redDone === yellowDone) {
    state.nextTeam = lead;
  } else if (redDone < yellowDone) {
    state.nextTeam = TEAM_RED;
  } else {
    state.nextTeam = TEAM_YELLOW;
  }
  // But enforce alternation within pair: if one team is ahead in throws, other must catch up.
  // (With equal totals lead throws next.)
  if (redDone < yellowDone) state.nextTeam = TEAM_RED;
  else if (yellowDone < redDone) state.nextTeam = TEAM_YELLOW;
  else state.nextTeam = lead;

  state.phase = 'aiming';
  prepareNextStone(state);
  syncMessage(state);
}

export function beginAiming(state) {
  state.phase = 'aiming';
  prepareNextStone(state);
  syncMessage(state);
}

export function startNextEnd(state) {
  if (state.phase !== 'between_ends') return;
  state.end += 1;
  state.stones = stoneSetForEnd();
  state.thrown[TEAM_RED] = 0;
  state.thrown[TEAM_YELLOW] = 0;
  state.sweepTrail = [];
  // team without hammer leads
  state.nextTeam = otherTeam(state.hammer);
  state.phase = 'aiming';
  state.input.sweeping = false;
  prepareNextStone(state);
  syncMessage(state);
}

export function setAim(state, aimX) {
  state.input.aimX = clamp(aimX, SHEET.margin + 60, SHEET.width - SHEET.margin - 60);
  if (state.phase === 'aiming') {
    const stone = currentStone(state);
    if (stone && !stone.delivered) stone.x = state.input.aimX;
  }
}

export function setPower(state, power) {
  state.input.power = clamp(power, 0.05, 1);
}

export function setSpin(state, spin) {
  state.input.spin = clamp(spin, -1, 1);
}

export function setSweeping(state, sweeping) {
  state.input.sweeping = !!sweeping;
  syncMessage(state);
}

export function canDeliver(state) {
  return state.phase === 'aiming' && !!currentStone(state);
}

export function deliverCurrentStone(state) {
  if (!canDeliver(state)) return false;
  const stone = currentStone(state);
  const fromX = stone.x;
  const fromY = SHEET.hackY;
  const targetX = state.input.aimX;
  const targetY = SHEET.house.y;
  const aimAngle = Math.atan2(targetY - fromY, targetX - fromX);
  const speed = RULES.deliverySpeedMin + (RULES.deliverySpeedMax - RULES.deliverySpeedMin) * state.input.power;
  deliverStone(stone, speed, aimAngle, state.input.spin);
  stone.y = fromY;
  state.phase = 'sliding';
  state.sweepTrail = [];
  syncMessage(state);
  return true;
}

export function update(state, dt) {
  if (state.phase !== 'sliding') {
    if (state.phase === 'aiming') {
      const stone = currentStone(state);
      if (stone && !stone.delivered) {
        stone.x = clamp(state.input.aimX, SHEET.margin + 60, SHEET.width - SHEET.margin - 60);
        stone.y = SHEET.hackY;
      }
    }
    return;
  }

  const movingBefore = [];
  for (const stone of state.stones) {
    if (!stone.active) continue;
    const sweeping = state.input.sweeping && stone.y > SHEET.hogY - 40 && stone.y < SHEET.hackY;
    // sweep affects delivered stone most; also allows gentle influence on any moving stone in sweep zone
    stepStone(stone, dt, sweeping && stone.delivered && !stone.stopped);
    if (stone.sweeping) {
      movingBefore.push(stone);
    }
  }
  resolveAllCollisions(state.stones);
  cleanupStones(state);

  // Record sweep trail for rendering.
  if (state.input.sweeping) {
    const stone = state.stones.find((s) => s.active && !s.stopped && s.delivered && s.y < SHEET.hackY - 10);
    if (stone) {
      const last = state.sweepTrail[state.sweepTrail.length - 1];
      if (!last || distanceTo(last.x, last.y, stone.x, stone.y) > 6) {
        state.sweepTrail.push({ x: stone.x, y: stone.y + 28, age: 0 });
        if (state.sweepTrail.length > 80) state.sweepTrail.shift();
      }
    }
  }
  for (const p of state.sweepTrail) p.age += dt;
  while (state.sweepTrail.length > 0 && state.sweepTrail[0].age > 2.5) state.sweepTrail.shift();

  if (!anyMoving(state.stones)) {
    // mark delivered count implicitly via stone.delivered flags
    state.input.sweeping = false;
    advanceTurn(state);
  } else {
    syncMessage(state);
  }
}

export function totalStonesThrown(state) {
  let n = 0;
  for (const stone of state.stones) if (stone.delivered) n += 1;
  return n;
}

export function stonesLeft(state, team) {
  let n = 0;
  for (const stone of state.stones) if (stone.team === team && !stone.delivered) n += 1;
  return n;
}

export function formatScore(state) {
  return `${state.scores[TEAM_RED]} - ${state.scores[TEAM_YELLOW]}`;
}

export function loadDemoMidEnd(state) {
  resetMatch(state, state.seed || 7);
  state.demo = 'midend';
  state.phase = 'aiming';
  state.end = 4;
  state.endsTotal = RULES.ends;
  state.hammer = TEAM_YELLOW;
  state.nextTeam = TEAM_YELLOW;
  state.scores[TEAM_RED] = 2;
  state.scores[TEAM_YELLOW] = 3;
  state.endScores = [
    { end: 1, team: TEAM_RED, points: 1, hammerNext: TEAM_YELLOW },
    { end: 2, team: TEAM_YELLOW, points: 2, hammerNext: TEAM_RED },
    { end: 3, team: TEAM_RED, points: 1, hammerNext: TEAM_YELLOW },
  ];
  state.stones = stoneSetForEnd();
  state.sweepTrail = [];

  const setStone = (id, x, y, active, delivered) => {
    const stone = state.stones.find((s) => s.id === id);
    if (!stone) return null;
    stone.x = x;
    stone.y = y;
    stone.vx = 0;
    stone.vy = 0;
    stone.spin = 0;
    stone.active = active;
    stone.delivered = delivered;
    stone.stopped = true;
    return stone;
  };

  // Red thrown 3: two in house, one out.
  setStone('red-0', SHEET.house.x - 8, SHEET.house.y + 16, true, true);
  setStone('red-1', SHEET.house.x + 54, SHEET.house.y - 34, true, true);
  setStone('red-2', 1080, 150, false, true); // out of play
  // Red has 1 left

  // Yellow thrown 2: one in house, one guard.
  setStone('yellow-0', SHEET.house.x - 48, SHEET.house.y - 8, true, true);
  setStone('yellow-1', SHEET.centerX, 395, true, true);
  // Yellow has 2 left (hammer team). Show aiming with active broom/trail.
  state.nextTeam = TEAM_YELLOW;
  state.currentStoneId = 'yellow-2';
  const current = currentStone(state);
  if (current) {
    current.x = SHEET.centerX - 40;
    current.y = SHEET.hackY;
    current.vx = 0;
    current.vy = 0;
    current.spin = 0;
    current.active = false;
    current.delivered = false;
    current.stopped = false;
  }
  // Add a recently played yellow stone in motion-look position? No - keep stable.
  // Place one more yellow stone as just-settled to make scene richer.
  setStone('yellow-2', SHEET.centerX - 40, SHEET.hackY, false, false);
  // Make yellow-3 also available later; current is yellow-2.
  state.phase = 'aiming';
  state.input.aimX = SHEET.centerX - 36;
  state.input.power = 0.72;
  state.input.spin = 0.55;
  state.input.sweeping = true;

  // Visible active brush trail on the ice (recent sweep marks).
  state.sweepTrail = [
    { x: SHEET.centerX - 6, y: 640, age: 0.1 },
    { x: SHEET.centerX - 8, y: 610, age: 0.25 },
    { x: SHEET.centerX - 10, y: 580, age: 0.4 },
    { x: SHEET.centerX - 13, y: 550, age: 0.6 },
    { x: SHEET.centerX - 16, y: 520, age: 0.8 },
    { x: SHEET.centerX - 20, y: 490, age: 1.0 },
    { x: SHEET.centerX - 24, y: 462, age: 1.2 },
  ];
  state.message = 'Yellow (hammer) to throw. Sweep to hold the line for a scoring draw around the guard.';
  return state;
}
