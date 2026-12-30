// Curling game tuning and rink geometry. All positions are in sheet-space pixels; the renderer
// scales the sheet to the canvas. The origin is the top-left of the sheet: y grows downward,
// so the scoring house is near the top and stones are delivered upward from the hack near the bottom.

export const FIELD = { width: 470, height: 1600 };

export const STEP = 1 / 60;

/** Rink landmarks (y). Delivery goes from hack upward (decreasing y) toward the house. */
export const RINK = {
  left: 35,
  right: 435,
  top: 60,
  bottom: 1540,
  // House (target) centered on the tee line near the top.
  houseX: 235,
  teeY: 330,
  // Ring radii from outer to button.
  rings: [180, 120, 60, 18],
  // Lines.
  backY: 150,      // stones fully crossing this (past house) are out
  hogFarY: 540,    // far hog line: a delivered stone must fully cross this to stay in play
  hogNearY: 1180,  // near hog line: stone must be released before crossing this
  hackY: 1460,     // delivery hack
  // Delivery/start box.
  startX: 235,
  startY: 1420,
};

/** Stone and motion. Radius is in sheet pixels; masses are equal (1). */
export const STONE = {
  radius: 18,
  mass: 1,
  // Base linear deceleration (sheet units / s^2). Real ice is ~0.02-0.04 m/s^2; scaled to this sheet.
  friction: 34,
  // Extra deceleration while swept (reduces friction effect by letting stone travel farther).
  sweepFriction: 22,
  // Curl acceleration (lateral), applied perpendicular to velocity and scaled by speed factor.
  curl: 12,
  // Curl is stronger as the stone slows (real "snap" near the end).
  curlLateBoost: 1.8,
  // How much sweeping straightens the curl (1 = no curl while swept, 0 = no effect).
  sweepCurlDampen: 0.55,
  // Spin (radians/s equivalent) imparted at delivery; sign gives curl direction.
  spin: 1,
  // Below this speed a stone is considered stopped.
  stopSpeed: 2.5,
  // Coefficient of restitution for stone-stone impacts (granite is lively but not perfectly elastic).
  restitution: 0.92,
  // Small tangential damping on collision to avoid endless jitter.
  collisionDamp: 0.985,
  // Max speed clamp.
  maxSpeed: 420,
};

/** Delivery controls. */
export const DELIVERY = {
  // Aim angle in radians from straight up (-PI/2). Limits keep shots on-sheet.
  minAim: -Math.PI / 2 - 0.42,
  maxAim: -Math.PI / 2 + 0.42,
  aimStep: 0.012,
  // Power as speed (sheet units/s).
  minPower: 120,
  maxPower: 410,
  powerStep: 4,
  // Time for power meter to oscillate full range (s).
  meterPeriod: 2.4,
};

/** Sweeping: a player can sweep while a delivered stone is running. */
export const SWEEP = {
  // Maximum sweep energy per shot (seconds of effective sweeping).
  budget: 2.8,
  // How fast budget drains when sweeping.
  drain: 1,
  // Brush visual trail half-width.
  trailWidth: 22,
};

/** Match rules. */
export const MATCH = {
  ends: 4,
  stonesPerTeam: 4, // per end; 4 keeps a full game readable and fast (structure supports 8)
  teams: [
    { id: 0, name: 'Red', color: '#d9534f', dark: '#8f2e2b' },
    { id: 1, name: 'Yellow', color: '#f0c34a', dark: '#a07a12' },
  ],
};

/** Phases of play. */
export const PHASE = {
  AIM: 'aim',
  POWER: 'power',
  SWEEP: 'sweep',
  SETTLE: 'settle',
  SCORE: 'score',
  GAME_OVER: 'game_over',
};

export const PALETTE = {
  ice: '#dcecf7',
  iceShade: '#c8deef',
  sheetBorder: '#8aa9bf',
  hog: '#cc3344',
  tee: '#2f6fb0',
  back: '#8898a6',
  hack: '#555d66',
  text: '#1f2b33',
  muted: '#5f6f7a',
  panel: 'rgba(18, 30, 40, 0.78)',
  panelText: '#f2f6f9',
  brush: 'rgba(80, 170, 255, 0.35)',
  brushHead: '#7ec8ff',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

export const BEST_KEY = 'curling.best';
