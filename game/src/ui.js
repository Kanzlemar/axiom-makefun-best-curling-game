// DOM HUD updates. Keeps rendering code separate from game state rendering.

import { PHASE, TEAM, TEAM_INFO, stonesRemaining } from './state.js';

export function createUi() {
  const el = {
    scoreRed: document.getElementById('score-red'),
    scoreYellow: document.getElementById('score-yellow'),
    remainRed: document.getElementById('remain-red'),
    remainYellow: document.getElementById('remain-yellow'),
    hammerRed: document.getElementById('hammer-red'),
    hammerYellow: document.getElementById('hammer-yellow'),
    endNum: document.getElementById('end-num'),
    phase: document.getElementById('phase-label'),
    message: document.getElementById('message'),
    overlay: document.getElementById('overlay'),
    startBtn: document.getElementById('start-btn'),
    card: document.querySelector('.card'),
  };

  function setOverlay(show, opts = {}) {
    el.overlay.classList.toggle('show', !!show);
    if (opts.title) el.card.querySelector('h1').textContent = opts.title;
    if (opts.lead) el.card.querySelector('.lead').textContent = opts.lead;
    if (opts.button) el.startBtn.textContent = opts.button;
    if (opts.eyebrow) el.card.querySelector('.eyebrow').textContent = opts.eyebrow;
    const rules = el.card.querySelector('.rules');
    if (opts.rulesHTML !== undefined) rules.innerHTML = opts.rulesHTML;
    else if (opts.showRules === false) rules.style.display = 'none';
    else rules.style.display = '';
  }

  function showMessage(text) {
    if (!text) {
      el.message.classList.remove('show');
      el.message.textContent = '';
      return;
    }
    el.message.textContent = text;
    el.message.classList.add('show');
  }

  function phaseLabel(state) {
    switch (state.phase) {
      case PHASE.AIM: return `${TEAM_INFO[state.nextTeam].name} to throw`;
      case PHASE.DELIVERY:
      case PHASE.SWEEP: return state.sweeping ? 'Sweeping!' : 'Stone sliding';
      case PHASE.SETTLED: return 'Stone settled';
      case PHASE.END_SCORE: return 'End complete';
      case PHASE.GAME_OVER: return 'Final score';
      default: return 'Ready';
    }
  }

  function sync(state) {
    el.scoreRed.textContent = String(state.totalScore.red);
    el.scoreYellow.textContent = String(state.totalScore.yellow);
    el.remainRed.textContent = `${stonesRemaining(state, TEAM.RED)} stones`;
    el.remainYellow.textContent = `${stonesRemaining(state, TEAM.YELLOW)} stones`;
    el.hammerRed.classList.toggle('active', state.hammer === TEAM.RED);
    el.hammerYellow.classList.toggle('active', state.hammer === TEAM.YELLOW);
    el.endNum.textContent = `${state.end} / ${state.endsTotal}`;
    el.phase.textContent = phaseLabel(state);
    showMessage(state.messageTimer > 0 ? state.message : (state.phase === PHASE.AIM ? state.message : ''));
  }

  function showTitle() {
    setOverlay(true, {
      eyebrow: '8-END MATCH',
      title: 'HOUSE CALL',
      lead: 'A game of inches, ice, and nerve.',
      button: 'Throw First Stone',
      showRules: true,
    });
  }

  function showGameOver(state) {
    const r = state.totalScore.red;
    const y = state.totalScore.yellow;
    const tie = r === y;
    const winner = r > y ? 'Red' : 'Yellow';
    const lead = tie ? `Tied ${r}–${y} after ${state.endsTotal} ends.` : `${winner} wins ${Math.max(r, y)}–${Math.min(r, y)}.`;
    const rows = state.endScores.map((s, i) => {
      const mark = s.blank ? 'Blank' : `${TEAM_INFO[s.scoredBy].name} +${s.points}`;
      return `<p><strong>End ${i + 1}:</strong> ${mark}</p>`;
    }).join('');
    setOverlay(true, {
      eyebrow: 'FINAL SCORE',
      title: tie ? 'DRAW' : `${winner.toUpperCase()} WINS`,
      lead,
      button: 'Play Again',
      rulesHTML: rows || '<p>No ends played.</p>',
    });
  }

  function hideOverlay() { setOverlay(false); }

  return { sync, showMessage, showTitle, showGameOver, hideOverlay, startBtn: el.startBtn, overlay: el.overlay };
}
