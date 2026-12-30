// DOM HUD updates. Keeps rendering of text/controls out of the canvas renderer.

import { DELIVERY, MATCH, PHASE, SWEEP } from './config.js';

export function createUi() {
  const el = {
    endNow: document.getElementById('endNow'),
    score0: document.getElementById('score0'),
    score1: document.getElementById('score1'),
    hammer0: document.getElementById('hammer0'),
    hammer1: document.getElementById('hammer1'),
    team0: document.getElementById('team0'),
    team1: document.getElementById('team1'),
    shotCount: document.getElementById('shotCount'),
    turnDot: document.getElementById('turnDot'),
    turnText: document.getElementById('turnText'),
    powerFill: document.getElementById('powerFill'),
    powerLabel: document.getElementById('powerLabel'),
    spinArrow: document.getElementById('spinArrow'),
    spinLabel: document.getElementById('spinLabel'),
    spinNote: document.getElementById('spinNote'),
    sweepFill: document.getElementById('sweepFill'),
    sweepLabel: document.getElementById('sweepLabel'),
    message: document.getElementById('message'),
    overlay: document.getElementById('overlay'),
    overlayEyebrow: document.getElementById('overlayEyebrow'),
    overlayTitle: document.getElementById('overlayTitle'),
    overlayBody: document.getElementById('overlayBody'),
    overlayScore: document.getElementById('overlayScore'),
    overlayPrompt: document.getElementById('overlayPrompt'),
    status: document.getElementById('status'),
  };

  function powerName(v) {
    const t = (v - DELIVERY.minPower) / (DELIVERY.maxPower - DELIVERY.minPower);
    if (t < 0.28) return 'Guard';
    if (t < 0.55) return 'Draw';
    if (t < 0.78) return 'Take-out';
    return 'Peel';
  }

  function setOverlay(show, opts = {}) {
    el.overlay.classList.toggle('hidden', !show);
    if (!show) return;
    el.overlayEyebrow.textContent = opts.eyebrow || 'Curling Club';
    el.overlayTitle.textContent = opts.title || '';
    el.overlayBody.textContent = opts.body || '';
    el.overlayScore.textContent = opts.score || '';
    el.overlayPrompt.textContent = opts.prompt || '';
  }

  function announce(text) {
    el.status.textContent = text;
  }

  function sync(state) {
    el.endNow.textContent = String(state.end);
    el.score0.textContent = String(state.totals[0]);
    el.score1.textContent = String(state.totals[1]);
    el.hammer0.classList.toggle('on', state.hammer === 0);
    el.hammer1.classList.toggle('on', state.hammer === 1);

    const totalShots = MATCH.stonesPerTeam * 2;
    const thrown = state.thrown[0] + state.thrown[1];
    el.shotCount.textContent = `${thrown} / ${totalShots}`;

    const team = MATCH.teams[state.turn];
    const activeTeam = state.phase === PHASE.GAME_OVER ? -1 : state.turn;
    el.team0.classList.toggle('active', activeTeam === 0);
    el.team1.classList.toggle('active', activeTeam === 1);
    el.turnDot.style.background = team.color;
    const hammerNote = state.turn === state.hammer ? ' · hammer' : '';
    el.turnText.textContent = state.phase === PHASE.GAME_OVER
      ? 'Match complete'
      : `${team.name} to throw${hammerNote}`;

    const p = (state.power - DELIVERY.minPower) / (DELIVERY.maxPower - DELIVERY.minPower);
    el.powerFill.style.width = `${Math.max(0, Math.min(1, p)) * 100}%`;
    el.powerLabel.textContent = powerName(state.power);

    const spinRight = state.spin >= 0;
    el.spinArrow.textContent = spinRight ? '↻' : '↺';
    el.spinLabel.textContent = spinRight ? 'In-turn' : 'Out-turn';
    el.spinNote.textContent = spinRight ? 'curls right' : 'curls left';

    const sweepPct = Math.max(0, Math.min(1, state.sweepBudget / SWEEP.budget));
    el.sweepFill.style.width = `${sweepPct * 100}%`;
    if (state.phase === PHASE.SWEEP) {
      el.sweepLabel.textContent = state.sweeping ? 'Sweeping!' : (state.sweepBudget > 0 ? 'Hold Shift' : 'Used');
    } else {
      el.sweepLabel.textContent = state.sweepBudget >= SWEEP.budget ? 'Ready' : 'Spent';
    }

    el.message.textContent = state.message;

    // Overlay by phase
    if (state.phase === PHASE.SCORE) {
      const r = state.lastScore;
      const scoreLine = `Red ${state.totals[0]}  ·  Yellow ${state.totals[1]}`;
      const title = r && r.points > 0 ? `${MATCH.teams[r.team].name} scores ${r.points}` : 'Blank end';
      const body = r && r.points > 0
        ? `${MATCH.teams[r.team === 0 ? 1 : 0].name} takes hammer next end.`
        : `${MATCH.teams[state.hammer].name} keeps the hammer.`;
      setOverlay(true, {
        eyebrow: `End ${state.end} complete`,
        title,
        body,
        score: scoreLine,
        prompt: state.end >= MATCH.ends ? 'Press Space to see final result' : 'Press Space for next end',
      });
    } else if (state.phase === PHASE.GAME_OVER) {
      const [a, b] = state.totals;
      let title = `Tie game ${a}-${b}`;
      if (state.winner === 0) title = `Red wins ${a}-${b}`;
      if (state.winner === 1) title = `Yellow wins ${a}-${b}`;
      setOverlay(true, {
        eyebrow: 'Final score',
        title,
        body: 'A full 4-end match with hammer, draws, and take-outs.',
        score: `Red ${a}  ·  Yellow ${b}`,
        prompt: 'Press Space to play again',
      });
    } else {
      setOverlay(false);
    }
  }

  function showTitle(state) {
    setOverlay(true, {
      eyebrow: 'A game of inches',
      title: 'Curling Club',
      body: 'Slide stones into the house, knock your rival out, and use the hammer wisely. Sweep to hold the line.',
      score: '',
      prompt: 'Press Space or click to start',
    });
    el.message.textContent = 'Aim at the house. Space locks aim, then sets weight.';
    announce('Curling Club. Press Space to start.');
  }

  return { sync, showTitle, setOverlay, announce, el };
}
