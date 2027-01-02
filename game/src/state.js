import {
  DELIVERY,
  HOUSE,
  ICE,
  SHEET,
  STONE,
  anyStoneMoving,
  clamp,
  distanceToButton,
  inHouse,
  launchStoneFromHack,
  makeStone,
  placeStone,
  resolveCollisions,
  stepStone,
} from './physics.js';

export const TEAM = {
  red: { id: 'red', name: 'Red', short: 'R', color: '#d9534f', dark: '#8f2f2c' },
  yellow: { id: 'yellow', name: 'Yellow', short: 'Y', color: '#f2c94c', dark: '#9a7a12' },
};

export const PHASE = {
  title: 'title',
  aiming: 'aiming',
  power: 'power',
  running: 'running',
  betweenEnds: 'betweenEnds',
  gameOver: 'gameOver',
};

export const CONFIG = {
  stonesPerTeam: 4,
  totalEnds: 3,
  powerSpeed: 0.95,
};

export function otherTeam(teamId) {
  return teamId === TEAM.red.id ? TEAM.yellow.id : TEAM.red.id;
}

export function createRng(seed) {
  let t = (seed >>> 0) || 1;
  return function rand() {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), t | 1);
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function createStones() {
  const stones = [];
  for (let i = 0; i < CONFIG.stonesPerTeam; i += 1) {
    stones.push(makeStone(`red-${i + 1}`, TEAM.red.id, `${i + 1}`));
    stones.push(makeStone(`yellow-${i + 1}`, TEAM.yellow.id, `${i + 1}`));
  }
  return stones;
}

function freshScoreboard() {
  return {
    [TEAM.red.id]: Array(CONFIG.totalEnds).fill(null),
    [TEAM.yellow.id]: Array(CONFIG.totalEnds).fill(null),
  };
}

function getTeamMeta(teamId) {
  return teamId === TEAM.red.id ? TEAM.red : TEAM.yellow;
}

function nextUndeliveredStone(state, teamId) {
  return state.stones.find((stone) => stone.team === teamId && !stone.active && !stone.removed) || null;
}

function deliveredCount(state, teamId) {
  return state.stones.filter((stone) => stone.team === teamId && (stone.active || stone.removed)).length;
}

function resetForEnd(state, keepScores) {
  for (const stone of state.stones) {
    stone.active = false;
    stone.removed = false;
    stone.x = SHEET.centerX;
    stone.y = STONE.launchY;
    stone.vx = 0;
    stone.vy = 0;
    stone.spin = 0;
    stone.swept = 0;
  }
  state.currentStone = null;
  state.shotNumber = 0;
  state.aim = 0;
  state.power = 0.55;
  state.powerDir = 1;
  state.turn = 1;
  state.sweeping = false;
  state.message = `${getTeamMeta(state.hammer).name} has hammer. ${getTeamMeta(state.turnTeam).name} to throw.`;
  state.messageTimer = 2.2;
  if (!keepScores) {
    state.end = 1;
    state.scores = freshScoreboard();
    state.total = { [TEAM.red.id]: 0, [TEAM.yellow.id]: 0 };
    state.hammer = TEAM.yellow.id;
    state.turnTeam = TEAM.red.id;
  }
}

export function createInitialState(seed = 1) {
  const rng = createRng(seed);
  const state = {
    seed,
    rng,
    phase: PHASE.title,
    end: 1,
    hammer: TEAM.yellow.id,
    turnTeam: TEAM.red.id,
    turn: 1,
    shotNumber: 0,
    stones: createStones(),
    currentStone: null,
    aim: 0,
    power: 0.55,
    powerDir: 1,
    turnDir: 1,
    sweeping: false,
    scores: freshScoreboard(),
    total: { [TEAM.red.id]: 0, [TEAM.yellow.id]: 0 },
    winner: null,
    message: 'Red throws first. Yellow has hammer.',
    messageTimer: 2.5,
    demo: false,
  };
  resetForEnd(state, false);
  state.phase = PHASE.title;
  state.message = 'Aim, set weight, sweep. Closest stone scores.';
  return state;
}

export function totalScore(state, teamId) {
  return state.total[teamId];
}

export function stonesInHouse(state, teamId) {
  return state.stones
    .filter((stone) => stone.team === teamId && stone.active && !stone.removed && inHouse(stone))
    .map((stone) => ({ stone, dist: distanceToButton(stone) }))
    .sort((a, b) => a.dist - b.dist);
}

export function scoreEnd(state) {
  const red = stonesInHouse(state, TEAM.red.id);
  const yellow = stonesInHouse(state, TEAM.yellow.id);
  if (red.length === 0 && yellow.length === 0) {
    return { scoringTeam: null, points: 0, detail: 'Blank end. Hammer stays.' };
  }
  if (red.length > 0 && (yellow.length === 0 || red[0].dist < yellow[0].dist)) {
    const otherBest = yellow.length === 0 ? Infinity : yellow[0].dist;
    const points = red.filter((entry) => entry.dist < otherBest).length;
    return { scoringTeam: TEAM.red.id, points, detail: `Red scores ${points}.` };
  }
  if (yellow.length > 0 && (red.length === 0 || yellow[0].dist < red[0].dist)) {
    const otherBest = red.length === 0 ? Infinity : red[0].dist;
    const points = yellow.filter((entry) => entry.dist < otherBest).length;
    return { scoringTeam: TEAM.yellow.id, points, detail: `Yellow scores ${points}.` };
  }
  return { scoringTeam: null, points: 0, detail: 'Tied distance. Blank end.' };
}

function finishEnd(state) {
  const result = scoreEnd(state);
  const endIndex = state.end - 1;
  state.scores[TEAM.red.id][endIndex] = result.scoringTeam === TEAM.red.id ? result.points : 0;
  state.scores[TEAM.yellow.id][endIndex] = result.scoringTeam === TEAM.yellow.id ? result.points : 0;
  if (result.scoringTeam) {
    state.total[result.scoringTeam] += result.points;
    state.hammer = otherTeam(result.scoringTeam);
  }
  state.message = result.scoringTeam
    ? `${result.detail} ${getTeamMeta(state.hammer).name} gets hammer next.`
    : `${result.detail} ${getTeamMeta(state.hammer).name} keeps hammer.`;
  state.messageTimer = 3.2;

  if (state.end >= CONFIG.totalEnds) {
    state.phase = PHASE.gameOver;
    const red = state.total[TEAM.red.id];
    const yellow = state.total[TEAM.yellow.id];
    if (red === yellow) state.winner = null;
    else state.winner = red > yellow ? TEAM.red.id : TEAM.yellow.id;
    state.message = state.winner
      ? `${getTeamMeta(state.winner).name} wins ${state.total[state.winner]}-${state.total[otherTeam(state.winner)]}.`
      : `Tie game ${red}-${yellow}.`;
    return;
  }

  state.end += 1;
  state.turnTeam = otherTeam(state.hammer);
  resetForEnd(state, true);
  state.phase = PHASE.aiming;
}

function prepareNextShot(state) {
  const redDone = deliveredCount(state, TEAM.red.id);
  const yellowDone = deliveredCount(state, TEAM.yellow.id);
  const totalDone = redDone + yellowDone;
  if (totalDone >= CONFIG.stonesPerTeam * 2) {
    finishEnd(state);
    return;
  }

  const redRemaining = CONFIG.stonesPerTeam - redDone;
  const yellowRemaining = CONFIG.stonesPerTeam - yellowDone;
  let nextTeam = state.turnTeam;
  if (redRemaining === 0) nextTeam = TEAM.yellow.id;
  else if (yellowRemaining === 0) nextTeam = TEAM.red.id;
  else if (redDone === yellowDone) nextTeam = otherTeam(state.hammer);
  else nextTeam = redDone < yellowDone ? TEAM.red.id : TEAM.yellow.id;

  state.turnTeam = nextTeam;
  state.turn += 1;
  state.shotNumber = deliveredCount(state, nextTeam) + 1;
  state.currentStone = null;
  state.aim = 0;
  state.power = 0.55;
  state.powerDir = 1;
  state.sweeping = false;
  state.phase = PHASE.aiming;
  state.message = `${getTeamMeta(nextTeam).name} to throw. ${state.shotNumber}/${CONFIG.stonesPerTeam}`;
  state.messageTimer = 1.4;
}

export function startGame(state) {
  state.demo = false;
  state.phase = PHASE.aiming;
  state.end = 1;
  state.hammer = TEAM.yellow.id;
  state.turnTeam = TEAM.red.id;
  state.scores = freshScoreboard();
  state.total = { [TEAM.red.id]: 0, [TEAM.yellow.id]: 0 };
  state.winner = null;
  resetForEnd(state, false);
  state.phase = PHASE.aiming;
  state.turnTeam = TEAM.red.id;
  state.shotNumber = 1;
  state.message = 'Red throws first. Yellow has hammer.';
  state.messageTimer = 1.8;
}

export function beginPower(state) {
  if (state.phase !== PHASE.aiming) return;
  state.phase = PHASE.power;
  state.message = 'Set weight, then release.';
  state.messageTimer = 0.8;
}

export function confirmAim(state) {
  if (state.phase === PHASE.title) {
    startGame(state);
    return;
  }
  if (state.phase === PHASE.gameOver || state.phase === PHASE.betweenEnds) {
    startGame(state);
    return;
  }
  if (state.phase === PHASE.aiming) {
    beginPower(state);
  }
}

export function releaseStone(state) {
  if (state.phase !== PHASE.power) return;
  const stone = nextUndeliveredStone(state, state.turnTeam);
  if (!stone) {
    prepareNextShot(state);
    return;
  }
  launchStoneFromHack(stone, state.aim, state.power, state.turnDir);
  state.currentStone = stone;
  state.phase = PHASE.running;
  state.sweeping = false;
  state.message = state.power > 0.78 ? 'Heavy takeout weight.' : state.power < 0.42 ? 'Soft draw.' : 'Good weight.';
  state.messageTimer = 0.9;
}

export function toggleTurn(state) {
  if (state.phase === PHASE.aiming || state.phase === PHASE.power) {
    state.turnDir *= -1;
  }
}

export function setAim(state, delta) {
  if (state.phase !== PHASE.aiming && state.phase !== PHASE.power) return;
  state.aim = clamp(state.aim + delta, DELIVERY.aimMin, DELIVERY.aimMax);
}

export function setPowerDirect(state, value) {
  state.power = clamp(value, DELIVERY.powerMin, DELIVERY.powerMax);
}

export function setSweeping(state, sweeping) {
  state.sweeping = !!sweeping && state.phase === PHASE.running;
}

function updatePower(state, dt) {
  if (state.phase !== PHASE.power) return;
  state.power += state.powerDir * CONFIG.powerSpeed * dt;
  if (state.power >= DELIVERY.powerMax) {
    state.power = DELIVERY.powerMax;
    state.powerDir = -1;
  } else if (state.power <= DELIVERY.powerMin) {
    state.power = DELIVERY.powerMin;
    state.powerDir = 1;
  }
}

function updateRunning(state, dt) {
  const current = state.currentStone;
  for (const stone of state.stones) {
    const sweeping = state.sweeping && current && stone.id === current.id && stone.vy < -20;
    stepStone(stone, dt, sweeping);
  }
  resolveCollisions(state.stones);
  for (const stone of state.stones) {
    if (!inPlayBoundsForHouse(stone)) stone.active = stone.active;
  }
  if (!anyStoneMoving(state.stones)) {
    state.sweeping = false;
    if (current && current.active && !current.removed && current.y > SHEET.hogFar + STONE.radius) {
      current.active = false;
      current.removed = true;
      current.vx = 0;
      current.vy = 0;
      current.spin = 0;
      state.message = "Hogged stone removed (short of hog line).";
      state.messageTimer = 2.0;
    }
    prepareNextShot(state);
  }
}

function inPlayBoundsForHouse(stone) {
  if (!stone.active || stone.removed) return true;
  if (stone.y < SHEET.top - 30 || stone.y > SHEET.bottom + 30 || stone.x < -40 || stone.x > SHEET.width + 40) {
    stone.active = false;
    stone.removed = true;
    stone.vx = 0;
    stone.vy = 0;
    return false;
  }
  return true;
}

export function update(state, dt) {
  if (state.messageTimer > 0) state.messageTimer = Math.max(0, state.messageTimer - dt);
  if (state.phase === PHASE.power) updatePower(state, dt);
  if (state.phase === PHASE.running) updateRunning(state, dt);
}

export function loadDemoMidEnd(state) {
  state.demo = true;
  state.phase = PHASE.aiming;
  state.end = 2;
  state.hammer = TEAM.yellow.id;
  state.turnTeam = TEAM.red.id;
  state.scores = freshScoreboard();
  state.scores[TEAM.red.id][0] = 1;
  state.scores[TEAM.yellow.id][0] = 0;
  state.total = { [TEAM.red.id]: 1, [TEAM.yellow.id]: 0 };
  state.winner = null;
  for (const stone of state.stones) {
    stone.active = false;
    stone.removed = false;
    stone.vx = 0;
    stone.vy = 0;
    stone.spin = 0;
    stone.swept = 0;
  }
  const placements = [
    { id: 'yellow-1', x: SHEET.centerX - 8, y: SHEET.teeY + 10 },
    { id: 'red-1', x: SHEET.centerX + 24, y: SHEET.teeY - 22 },
    { id: 'yellow-2', x: SHEET.centerX - 52, y: SHEET.teeY - 4 },
    { id: 'red-2', x: SHEET.centerX + 8, y: SHEET.teeY + 54 },
    { id: 'yellow-3', x: SHEET.centerX - 92, y: SHEET.teeY + 86 },
    { id: 'red-3', x: SHEET.centerX + 116, y: SHEET.teeY - 72 },
  ];
  for (const placement of placements) {
    const stone = state.stones.find((entry) => entry.id === placement.id);
    if (stone) placeStone(stone, placement.x, placement.y, 0, 0, 0);
  }
  const shooter = state.stones.find((stone) => stone.id === 'red-4');
  if (shooter) {
    placeStone(shooter, SHEET.centerX - 4, 860, 4, -255, 0.95);
    shooter.swept = 0.85;
    state.currentStone = shooter;
  }
  state.turn = 7;
  state.shotNumber = 4;
  state.aim = -0.02;
  state.power = 0.62;
  state.powerDir = 1;
  state.turnDir = 1;
  state.sweeping = true;
  state.phase = PHASE.running;
  state.message = 'Mid-end: Red draws behind cover. Sweep to hold the line!';
  state.messageTimer = 3.5;
}

export function formatScoreLine(state, teamId) {
  const meta = getTeamMeta(teamId);
  const ends = state.scores[teamId].map((value) => (value == null ? '-' : String(value)));
  return `${meta.name}: ${ends.join(' ')}  Total ${state.total[teamId]}`;
}

export function getShotLabel(state) {
  return `End ${state.end}/${CONFIG.totalEnds} • Shot ${Math.min(deliveredCount(state, state.turnTeam) + 1, CONFIG.stonesPerTeam)}/${CONFIG.stonesPerTeam}`;
}
