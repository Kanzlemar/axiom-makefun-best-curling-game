// Match state and curling rules. This module owns "what the game is" (teams, ends, hammer,
// turn order, scoring, phases) and delegates "how stones move" to physics.js. It mutates a
// single state object in place so there are no per-frame allocations.

import { DELIVERY, MATCH, PHASE, RINK, STONE, SWEEP } from './config.js';
import { allStopped, createStone, distanceToButton, isInHouse, stepStones, wouldStop } from './physics.js';

export { PHASE };

export function createInitialState() {
  return {
    phase: PHASE.AIM,
    end: 1,
    // Hammer = team that throws the last stone of the end. Team 0 starts with hammer by default.
    hammer: 0,
    // Whose turn it is to deliver.
    turn: 0,
    // Stones delivered this end per team.
    thrown: [0, 0],
    stones: [],
    // Current delivery settings.
    aim: -Math.PI / 2,
    power: (DELIVERY.minPower + DELIVERY.maxPower) / 2,
    powerDir: 1,
    spin: 1, // +1 curls one way, -1 the other (in-turn/out-turn)
    sweeping: false,
    sweepBudget: SWEEP.budget,
    // Current running stone id (the one just delivered).
    runningId: -1,
    // Scoreboard: per-end points (null until scored) and totals.
    endScores: Array.from({ length: MATCH.ends }, () => [null, null]),
    totals: [0, 0],
    // Last end's scoring summary for display.
    lastScore: null, // { team, points, note }
    shot: 0, // total shots delivered in match
    message: '',
    winner: null, // 0,1,'tie',null
  };
}

function stonesInEndTotal() {
  return MATCH.stonesPerTeam * 2;
}

function nextTeam(state) {
  // The team without hammer throws first in an end. Turn alternates, but we must respect
  // how many stones each team has left. Hammer team throws the last stone overall.
  const other = state.turn === 0 ? 1 : 0;
  const remainingThis = MATCH.stonesPerTeam - state.thrown[state.turn];
  const remainingOther = MATCH.stonesPerTeam - state.thrown[other];
  if (remainingOther > 0 && remainingThis > 0) return other;
  if (remainingOther > 0) return other;
  if (remainingThis > 0) return state.turn;
  return other;
}

function teamWithoutHammer(state) {
  return state.hammer === 0 ? 1 : 0;
}

export function resetEnd(state) {
  state.stones.length = 0;
  state.thrown[0] = 0;
  state.thrown[1] = 0;
  state.turn = teamWithoutHammer(state);
  state.aim = -Math.PI / 2;
  state.power = (DELIVERY.minPower + DELIVERY.maxPower) / 2;
  state.powerDir = 1;
  state.spin = state.turn === 0 ? 1 : -1;
  state.sweeping = false;
  state.sweepBudget = SWEEP.budget;
  state.runningId = -1;
  state.lastScore = null;
  state.phase = PHASE.AIM;
  state.message = `End ${state.end}: ${MATCH.teams[state.turn].name} to throw (no hammer)`;
}

export function resetMatch(state) {
  const fresh = createInitialState();
  Object.assign(state, fresh);
  // deep arrays were replaced; ensure endScores are fresh
  state.endScores = Array.from({ length: MATCH.ends }, () => [null, null]);
  state.totals = [0, 0];
  state.stones = [];
  state.thrown = [0, 0];
  resetEnd(state);
  state.message = `End 1: ${MATCH.teams[state.turn].name} throws first. ${MATCH.teams[state.hammer].name} has hammer.`;
}

export function beginDelivery(state) {
  if (state.phase !== PHASE.AIM) return false;
  state.phase = PHASE.POWER;
  state.message = `${MATCH.teams[state.turn].name}: set weight`;
  return true;
}

export function lockPower(state) {
  if (state.phase !== PHASE.POWER) return false;
  // Create the stone at the hack and launch it.
  const stone = createStone(state.stones.length, state.turn, RINK.startX, RINK.startY);
  const speed = state.power;
  stone.vx = Math.cos(state.aim) * speed;
  stone.vy = Math.sin(state.aim) * speed;
  stone.spin = state.spin;
  stone.released = true;
  state.stones.push(stone);
  state.thrown[state.turn] += 1;
  state.shot += 1;
  state.runningId = stone.id;
  state.sweeping = false;
  state.sweepBudget = SWEEP.budget;
  state.phase = PHASE.SWEEP;
  state.message = `${MATCH.teams[state.turn].name} delivered - sweep!`;
  return true;
}

export function setSweeping(state, on) {
  if (state.phase !== PHASE.SWEEP) {
    state.sweeping = false;
    return;
  }
  state.sweeping = on && state.sweepBudget > 0;
}

export function toggleSpin(state) {
  if (state.phase === PHASE.AIM) state.spin = state.spin === 1 ? -1 : 1;
}

export function adjustAim(state, dir) {
  if (state.phase !== PHASE.AIM) return;
  state.aim += dir * DELIVERY.aimStep;
  if (state.aim < DELIVERY.minAim) state.aim = DELIVERY.minAim;
  if (state.aim > DELIVERY.maxAim) state.aim = DELIVERY.maxAim;
}

export function nudgePower(state, dir) {
  if (state.phase !== PHASE.AIM) return;
  state.power += dir * DELIVERY.powerStep;
  if (state.power < DELIVERY.minPower) state.power = DELIVERY.minPower;
  if (state.power > DELIVERY.maxPower) state.power = DELIVERY.maxPower;
}

/** Advance the power meter oscillation while in POWER phase. */
export function tickPowerMeter(state, dt) {
  if (state.phase !== PHASE.POWER) return;
  const range = DELIVERY.maxPower - DELIVERY.minPower;
  const speed = (range * 2) / DELIVERY.meterPeriod; // full up+down per period
  state.power += state.powerDir * speed * dt;
  if (state.power >= DELIVERY.maxPower) {
    state.power = DELIVERY.maxPower;
    state.powerDir = -1;
  } else if (state.power <= DELIVERY.minPower) {
    state.power = DELIVERY.minPower;
    state.powerDir = 1;
  }
}

/** Score the current end. Returns {team, points}. team null means blank end. */
export function scoreEnd(state) {
  // Only stones in the house (and in play) count. Closest stone's team scores 1 point for
  // each of its stones closer to the button than the opponent's closest.
  const inHouse = [];
  for (const s of state.stones) {
    if (!s.inPlay) continue;
    const d = distanceToButton(s);
    s.distanceToButton = d;
    if (isInHouse(s)) inHouse.push({ team: s.team, d });
  }
  inHouse.sort((a, b) => a.d - b.d);
  if (inHouse.length === 0) {
    return { team: null, points: 0, note: 'Blank end - hammer stays' };
  }
  const winner = inHouse[0].team;
  let points = 0;
  for (const s of inHouse) {
    if (s.team === winner) points += 1;
    else break; // stop at first opponent stone
  }
  // Also count stones of winner that are closer than opponent's closest (handles interleaving after first opp)
  // Standard rule: count all winner stones closer than the nearest opponent stone.
  const oppClosest = inHouse.find((s) => s.team !== winner);
  if (oppClosest) {
    points = inHouse.filter((s) => s.team === winner && s.d < oppClosest.d).length;
  } else {
    points = inHouse.filter((s) => s.team === winner).length;
  }
  return { team: winner, points, note: `${MATCH.teams[winner].name} scores ${points}` };
}

function finishEnd(state) {
  const result = scoreEnd(state);
  state.endScores[state.end - 1] = [0, 0];
  if (result.team !== null && result.points > 0) {
    state.endScores[state.end - 1][result.team] = result.points;
    state.totals[result.team] += result.points;
    // Hammer rule: team that scored gives up hammer; if blank, hammer stays.
    state.hammer = result.team === 0 ? 1 : 0;
    state.lastScore = result;
    state.message = `End ${state.end}: ${result.note}. ${MATCH.teams[state.hammer].name} gets hammer.`;
  } else {
    state.lastScore = result;
    // blank end: hammer unchanged
    state.message = `End ${state.end}: blank. ${MATCH.teams[state.hammer].name} keeps hammer.`;
  }
  state.phase = PHASE.SCORE;
}

export function advanceAfterScore(state) {
  if (state.phase !== PHASE.SCORE) return;
  if (state.end >= MATCH.ends) {
    finishMatch(state);
    return;
  }
  state.end += 1;
  resetEnd(state);
  const hammerName = MATCH.teams[state.hammer].name;
  state.message = `End ${state.end}: ${MATCH.teams[state.turn].name} throws first. ${hammerName} has hammer.`;
}

function finishMatch(state) {
  state.phase = PHASE.GAME_OVER;
  const [a, b] = state.totals;
  if (a > b) state.winner = 0;
  else if (b > a) state.winner = 1;
  else state.winner = 'tie';
  if (state.winner === 'tie') state.message = `Game over: tie ${a}-${b}.`;
  else state.message = `Game over: ${MATCH.teams[state.winner].name} wins ${a}-${b}!`;
}

/** Called after physics resolves a shot. */
function onShotSettled(state) {
  // Remove stones that are out of play (kept marked but no longer simulated; leave for render until end reset)
  // Determine next action: next stone or end scoring.
  const totalThrown = state.thrown[0] + state.thrown[1];
  if (totalThrown >= stonesInEndTotal()) {
    finishEnd(state);
    return;
  }
  // Next turn: alternate, respecting remaining stones.
  const other = state.turn === 0 ? 1 : 0;
  if (state.thrown[other] < MATCH.stonesPerTeam) state.turn = other;
  else state.turn = state.turn; // same team throws remaining
  state.spin = state.turn === 0 ? 1 : -1;
  state.sweeping = false;
  state.sweepBudget = SWEEP.budget;
  state.runningId = -1;
  state.phase = PHASE.AIM;
  const hammerMark = state.turn === state.hammer ? ' (hammer)' : '';
  state.message = `${MATCH.teams[state.turn].name}${hammerMark} to throw - stone ${state.thrown[state.turn] + 1} of ${MATCH.stonesPerTeam}`;
}

/**
 * Main per-frame update. dt is fixed STEP. direction/aimDir are input intents.
 * Returns an object of events for UI/sound hooks.
 */
export function stepMatch(state, dt, input) {
  const events = { settled: false, scored: false, gameOver: false, hit: false };

  if (state.phase === PHASE.AIM) {
    if (input.aimDir) adjustAim(state, input.aimDir);
    if (input.powerNudge) nudgePower(state, input.powerNudge);
    if (input.toggleSpin) toggleSpin(state);
    if (input.confirm) beginDelivery(state);
    return events;
  }

  if (state.phase === PHASE.POWER) {
    tickPowerMeter(state, dt);
    if (input.confirm) lockPower(state);
    return events;
  }

  if (state.phase === PHASE.SWEEP) {
    // Sweeping only affects the running stone and only while budget remains.
    const running = state.stones.find((s) => s.id === state.runningId);
    const canSweep = running && running.inPlay && !wouldStop(running) && state.sweepBudget > 0;
    state.sweeping = !!input.sweep && canSweep;
    if (state.sweeping) {
      state.sweepBudget -= SWEEP.drain * dt;
      if (state.sweepBudget < 0) state.sweepBudget = 0;
    }
    if (running) {
      running.sweeping = state.sweeping;
      if (state.sweeping) recordSweep(running);
    }
    const beforeMoving = countMoving(state.stones);
    stepStones(state.stones, dt);
    const afterMoving = countMoving(state.stones);
    if (afterMoving < beforeMoving) events.hit = true;
    // If running stone stopped or went out, end sweeping phase once all stones settle.
    if (allStopped(state.stones)) {
      state.sweeping = false;
      state.phase = PHASE.SETTLE;
    }
    return events;
  }

  if (state.phase === PHASE.SETTLE) {
    // A small settle window (stones already stopped, but we keep phase explicit for clarity/animation).
    onShotSettled(state);
    events.settled = true;
    if (state.phase === PHASE.SCORE) events.scored = true;
    return events;
  }

  if (state.phase === PHASE.SCORE) {
    if (input.confirm) {
      const wasEnd = state.end;
      advanceAfterScore(state);
      if (state.phase === PHASE.GAME_OVER) events.gameOver = true;
      else events.scored = wasEnd !== state.end;
    }
    return events;
  }

  if (state.phase === PHASE.GAME_OVER) {
    if (input.confirm) {
      resetMatch(state);
    }
    return events;
  }

  return events;
}

function countMoving(stones) {
  let n = 0;
  for (const s of stones) if (s.inPlay && !wouldStop(s)) n++;
  return n;
}

function recordSweep(stone) {
  // Keep a short trail for the brush visual; capped to avoid growth.
  if (!stone.trail) stone.trail = [];
  const last = stone.trail[stone.trail.length - 1];
  const dx = last ? stone.x - last.x : 999;
  const dy = last ? stone.y - last.y : 999;
  if (dx * dx + dy * dy > 36) {
    stone.trail.push({ x: stone.x, y: stone.y - STONE.radius - 4 });
    if (stone.trail.length > 40) stone.trail.shift();
  }
}

/** Convenience: current running stone, if any. */
export function runningStone(state) {
  return state.stones.find((s) => s.id === state.runningId) || null;
}

/** Stones still in play and on the sheet (for rendering). */
export function activeStones(state) {
  return state.stones.filter((s) => s.inPlay);
}

/** Score for a team. */
export function totalFor(state, team) {
  return state.totals[team];
}
