// Full curling match state: teams, ends, hammer, scoring, free-guard-zone enforcement, and shot flow.
// Depends on physics for stone creation and rule checks only; no DOM.

import {
  SHEET, STONE, makeStone, placeForDelivery, deliverStone,
  isInHouse, distanceToButton, isInFreeGuardZone, stepStones, allSettled,
} from './physics.js';

export const PHASE = {
  TITLE: 'title',
  AIM: 'aim',          // player setting aim/spin/weight
  DELIVERY: 'delivery',// stone sliding after release
  SWEEP: 'sweep',      // active sweeping while stone moves
  SETTLED: 'settled',  // shot done, brief pause / message
  END_SCORE: 'endScore',
  GAME_OVER: 'gameOver',
};

export const TEAM = {
  RED: 'red',
  YELLOW: 'yellow',
};

export const TEAM_INFO = {
  red: { name: 'Red', short: 'R', color: '#d9534f' },
  yellow: { name: 'Yellow', short: 'Y', color: '#f2c94c' },
};

export const SHOTS_PER_TEAM = 4; // 4 stones per team per end (fast, readable; scales to 8 easily)
export const ENDS_PER_GAME = 8;

export function otherTeam(team) {
  return team === TEAM.RED ? TEAM.YELLOW : TEAM.RED;
}

function makeEndScore() {
  return { red: 0, yellow: 0, scoredBy: null, points: 0, blank: true };
}

export function createGameState() {
  return {
    phase: PHASE.TITLE,
    end: 1,
    endsTotal: ENDS_PER_GAME,
    hammer: TEAM.RED,       // team with last-stone advantage this end
    nextTeam: TEAM.YELLOW,  // team throwing next (without hammer throws first)
    shotInEnd: 0,           // 0-based count of shots taken in current end (total)
    stonesThrown: { red: 0, yellow: 0 },
    stones: [],             // all 8 stones for the end
    currentStoneId: null,
    totalScore: { red: 0, yellow: 0 },
    endScores: [],          // per-end records
    message: '',
    messageTimer: 0,
    // delivery controls
    aim: 0,                 // lateral aim offset in meters at tee line
    weight: 2.0,            // delivery speed m/s
    spin: 1,                // 1 in-turn, -1 out-turn
    sweeping: false,
    sweepPower: 0,           // 0..1 visual/logic
    // free guard zone tracking for current shot
    preShotGuardIds: [],
    pendingViolation: null,
    // meta
    winner: null,
  };
}

function stonesForTeam(state, team) {
  return state.stones.filter((s) => s.team === team);
}

export function stonesRemaining(state, team) {
  return SHOTS_PER_TEAM - state.stonesThrown[team];
}

export function currentTeam(state) {
  return state.nextTeam;
}

function buildStonesForEnd() {
  const stones = [];
  for (let i = 0; i < SHOTS_PER_TEAM; i += 1) {
    stones.push(makeStone(`red-${i}`, TEAM.RED));
    stones.push(makeStone(`yellow-${i}`, TEAM.YELLOW));
  }
  return stones;
}

export function resetMatch(state) {
  state.phase = PHASE.TITLE;
  state.end = 1;
  state.endsTotal = ENDS_PER_GAME;
  state.hammer = TEAM.RED;
  state.nextTeam = TEAM.YELLOW; // hammer throws last
  state.shotInEnd = 0;
  state.stonesThrown = { red: 0, yellow: 0 };
  state.stones = buildStonesForEnd();
  state.currentStoneId = null;
  state.totalScore = { red: 0, yellow: 0 };
  state.endScores = [];
  state.message = 'Red vs Yellow. 8 ends. Red has hammer.';
  state.messageTimer = 2.5;
  state.aim = 0;
  state.weight = 2.0;
  state.spin = 1;
  state.sweeping = false;
  state.sweepPower = 0;
  state.preShotGuardIds = [];
  state.pendingViolation = null;
  state.winner = null;
}

export function startMatch(state) {
  resetMatch(state);
  beginEnd(state);
}

function beginEnd(state) {
  state.shotInEnd = 0;
  state.stonesThrown = { red: 0, yellow: 0 };
  state.stones = buildStonesForEnd();
  state.currentStoneId = null;
  state.pendingViolation = null;
  state.preShotGuardIds = [];
  // Team without hammer throws first.
  state.nextTeam = otherTeam(state.hammer);
  state.phase = PHASE.AIM;
  prepareNextShot(state);
}

function nextUndeliveredStone(state, team) {
  return state.stones.find((s) => s.team === team && !s.delivered);
}

function prepareNextShot(state) {
  const stone = nextUndeliveredStone(state, state.nextTeam);
  if (!stone) {
    finishEnd(state);
    return;
  }
  placeForDelivery(stone);
  state.currentStoneId = stone.id;
  state.sweeping = false;
  state.sweepPower = 0;
  state.pendingViolation = null;
  // Snapshot guard-zone stones for free-guard-zone rule (before this team's shot).
  state.preShotGuardIds = state.stones
    .filter((s) => s.active && !s.removed && s.id !== stone.id && isInFreeGuardZone(s))
    .map((s) => ({ id: s.id, team: s.team, x: s.x, y: s.y }));
  state.phase = PHASE.AIM;
  const hand = state.hammer === state.nextTeam ? 'hammer' : 'no hammer';
  state.message = `End ${state.end}/${state.endsTotal} · ${TEAM_INFO[state.nextTeam].name} to throw (${hand})`;
  state.messageTimer = 1.6;
}

export function getCurrentStone(state) {
  return state.stones.find((s) => s.id === state.currentStoneId) || null;
}

export function canSweep(state) {
  // Sweeping allowed while delivered stone is moving and before far hog line? (simplified: allowed while moving).
  const stone = getCurrentStone(state);
  return !!stone && stone.active && stone.moving && (state.phase === PHASE.DELIVERY || state.phase === PHASE.SWEEP);
}

export function setAim(state, delta) {
  if (state.phase !== PHASE.AIM) return;
  state.aim = Math.max(-1.8, Math.min(1.8, state.aim + delta));
}

export function setWeight(state, delta) {
  if (state.phase !== PHASE.AIM) return;
  state.weight = Math.max(1.2, Math.min(3.2, state.weight + delta));
}

export function toggleSpin(state) {
  if (state.phase !== PHASE.AIM) return;
  state.spin = state.spin === 1 ? -1 : 1;
}

export function beginDelivery(state) {
  if (state.phase !== PHASE.AIM) return false;
  const stone = getCurrentStone(state);
  if (!stone) return false;
  deliverStone(stone, { speed: state.weight, aimX: state.aim, spin: state.spin });
  state.phase = PHASE.DELIVERY;
  state.message = state.spin === 1 ? 'In-turn' : 'Out-turn';
  state.messageTimer = 0.6;
  return true;
}

function enforceFreeGuardZone(state) {
  // Free Guard Zone rule (standard spirit, simplified for 8-stone ends):
  // During the first 4 delivered stones of an end (the two leads per team), an opponent's
  // stone resting in the free guard zone may not be removed from play by the delivered stone.
  // If it is, the delivered stone is taken out and all displaced opponent guards are restored.
  // Own stones may be moved freely.
  const totalThrownBefore = state.shotInEnd; // shots already completed before this one
  const guardProtected = totalThrownBefore < 4;
  if (!guardProtected) return;

  const shooter = getCurrentStone(state);
  if (!shooter) return;

  let violated = false;
  for (const before of state.preShotGuardIds) {
    if (before.team === shooter.team) continue; // own stones can be moved
    const stone = state.stones.find((s) => s.id === before.id);
    if (!stone) continue;
    const removedFromPlay = stone.removed || !stone.active;
    if (removedFromPlay) {
      // Restore opponent guard to its pre-shot position.
      stone.x = before.x;
      stone.y = before.y;
      stone.vx = 0; stone.vy = 0; stone.moving = false;
      stone.active = true; stone.removed = false;
      violated = true;
    }
  }
  if (violated) {
    shooter.active = false;
    shooter.removed = true;
    shooter.moving = false;
    shooter.vx = 0; shooter.vy = 0;
    state.pendingViolation = 'Free guard zone: opponent guard restored, shooter removed.';
    state.message = state.pendingViolation;
    state.messageTimer = 2.2;
  }
}

function scoreEnd(state) {
  // Closest stone(s) to button score. Only stones in house count.
  const inHouse = state.stones.filter((s) => s.active && !s.removed && isInHouse(s));
  const result = makeEndScore();
  if (inHouse.length === 0) {
    state.endScores.push(result);
    return result;
  }
  // Sort by distance.
  inHouse.sort((a, b) => distanceToButton(a) - distanceToButton(b));
  const winnerTeam = inHouse[0].team;
  let points = 0;
  for (const stone of inHouse) {
    if (stone.team === winnerTeam) points += 1;
    else break;
  }
  result.scoredBy = winnerTeam;
  result.points = points;
  result.blank = false;
  result[winnerTeam] = points;
  state.totalScore[winnerTeam] += points;
  state.endScores.push(result);
  return result;
}

function finishEnd(state) {
  const result = scoreEnd(state);
  if (result.blank) {
    // Blank end: hammer stays with same team.
    state.message = `End ${state.end}: blank. Hammer stays ${TEAM_INFO[state.hammer].name}.`;
  } else {
    state.message = `End ${state.end}: ${TEAM_INFO[result.scoredBy].name} scores ${result.points}.`;
    // Hammer goes to team that did NOT score.
    state.hammer = otherTeam(result.scoredBy);
  }
  state.messageTimer = 2.8;
  state.phase = PHASE.END_SCORE;
}

export function advanceAfterEndScore(state) {
  if (state.phase !== PHASE.END_SCORE) return;
  if (state.end >= state.endsTotal) {
    finishGame(state);
    return;
  }
  state.end += 1;
  beginEnd(state);
}

function finishGame(state) {
  state.phase = PHASE.GAME_OVER;
  const r = state.totalScore.red;
  const y = state.totalScore.yellow;
  if (r === y) {
    // Extra-end tiebreaker in real curling; we resolve with a draw-to-button shootout for simplicity.
    state.winner = 'tie';
    state.message = `Game over: ${r}–${y} tie.`;
  } else {
    state.winner = r > y ? TEAM.RED : TEAM.YELLOW;
    state.message = `Game over: ${TEAM_INFO[state.winner].name} wins ${Math.max(r, y)}–${Math.min(r, y)}.`;
  }
  state.messageTimer = 99;
}

export function stepGame(state, dt) {
  if (state.messageTimer > 0) state.messageTimer = Math.max(0, state.messageTimer - dt);

  if (state.phase === PHASE.DELIVERY || state.phase === PHASE.SWEEP) {
    const stone = getCurrentStone(state);
    const moving = stepStones(state.stones, dt, state.sweeping && stone ? stone.id : null);
    if (state.sweeping && (!stone || !stone.moving)) {
      state.sweeping = false;
      state.sweepPower = 0;
    }
    if (!moving) {
      // Shot settled.
      enforceFreeGuardZone(state);
      state.stonesThrown[state.nextTeam] += 1;
      state.shotInEnd += 1;
      state.sweeping = false;
      state.sweepPower = 0;
      state.phase = PHASE.SETTLED;
      if (!state.pendingViolation) {
        state.message = 'Stone settled.';
        state.messageTimer = 0.8;
      }
    }
  } else if (state.phase === PHASE.SETTLED) {
    if (state.messageTimer <= 0) {
      // Next shot or end.
      state.nextTeam = otherTeam(state.nextTeam);
      prepareNextShot(state);
    }
  } else if (state.phase === PHASE.END_SCORE) {
    // waits for input to advance
  }
}

export function setSweeping(state, on) {
  if (!canSweep(state)) { state.sweeping = false; state.sweepPower = 0; return; }
  state.sweeping = !!on;
  state.sweepPower = on ? 1 : 0;
}

export function snapshotForHud(state) {
  return {
    phase: state.phase,
    end: state.end,
    endsTotal: state.endsTotal,
    hammer: state.hammer,
    nextTeam: state.nextTeam,
    totalScore: { ...state.totalScore },
    stonesThrown: { ...state.stonesThrown },
    stonesRemaining: {
      red: stonesRemaining(state, TEAM.RED),
      yellow: stonesRemaining(state, TEAM.YELLOW),
    },
    aim: state.aim,
    weight: state.weight,
    spin: state.spin,
    message: state.message,
    winner: state.winner,
  };
}
