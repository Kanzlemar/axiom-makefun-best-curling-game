// Stone physics: 2D slide on ice with velocity-proportional-ish deceleration, late-breaking curl,
// stone-stone collisions, and sweeping effects. Pure-ish functions over plain stone objects.
// No allocations in the per-frame step.

import { RINK, STONE } from './config.js';

export function createStone(id, team, x, y) {
  return {
    id,
    team,
    x,
    y,
    vx: 0,
    vy: 0,
    radius: STONE.radius,
    mass: STONE.mass,
    // spin: -1 or +1, sets curl direction (clockwise/counterclockwise). 0 means no curl.
    spin: 0,
    // inPlay false means removed (hogged, out of bounds, or past back line rules).
    inPlay: true,
    // has been delivered (crossed the near hog line release zone) - for hog-line rule.
    released: false,
    // whether this stone has ever fully crossed the far hog line (hog-line rule).
    crossedFarHog: false,
    // sweeping currently applied to this stone.
    sweeping: false,
    // trail of points for the brush visual (cleared per shot).
    trail: [],
    // for scoring: distance to button (computed when needed)
    distanceToButton: Infinity,
  };
}

export function speedOf(stone) {
  return Math.hypot(stone.vx, stone.vy);
}

export function isMoving(stone) {
  return stone.inPlay && speedOf(stone) > STONE.stopSpeed;
}

export function allStopped(stones) {
  for (let i = 0; i < stones.length; i++) {
    if (isMoving(stones[i])) return false;
  }
  return true;
}

/** Distance from stone center to button (tee). */
export function distanceToButton(stone) {
  const dx = stone.x - RINK.houseX;
  const dy = stone.y - RINK.teeY;
  return Math.hypot(dx, dy);
}

/** Whether stone is in the house (any part touching the 12-foot ring). */
export function isInHouse(stone) {
  if (!stone.inPlay) return false;
  return distanceToButton(stone) <= RINK.rings[0] + stone.radius;
}

/** Whether stone is fully past the back line (out). */
export function isPastBack(stone) {
  return stone.y - stone.radius < RINK.backY;
}

/** Whether stone is fully outside the side lines. */
export function isOutSide(stone) {
  return stone.x + stone.radius < RINK.left || stone.x - stone.radius > RINK.right;
}

/**
 * Apply one fixed physics step to all stones. Mutates stones in place.
 * `sweptStoneId` is the stone currently being swept (or -1).
 */
export function stepStones(stones, dt) {
  // 1) Integrate motion for each moving stone.
  for (let i = 0; i < stones.length; i++) {
    const s = stones[i];
    if (!s.inPlay) continue;
    const speed = speedOf(s);
    if (speed <= STONE.stopSpeed) {
      s.vx = 0;
      s.vy = 0;
      continue;
    }

    // Unit velocity.
    const nx = s.vx / speed;
    const ny = s.vy / speed;

    // Friction: constant-ish deceleration, reduced by sweeping.
    const friction = s.sweeping ? STONE.sweepFriction : STONE.friction;
    // Late-break curl: curl grows as speed drops (normalized against a reference speed).
    const slowFactor = 1 + (1 - clamp(speed / 220, 0, 1)) * (STONE.curlLateBoost - 1);
    let curlAcc = STONE.curl * slowFactor * s.spin;
    if (s.sweeping) curlAcc *= (1 - STONE.sweepCurlDampen);

    // Curl acts perpendicular to velocity. For a stone moving "up" (ny negative),
    // perpendicular (left/right) depends on spin sign.
    const perpX = -ny;
    const perpY = nx;

    // Apply accelerations.
    s.vx += (-nx * friction + perpX * curlAcc) * dt;
    s.vy += (-ny * friction + perpY * curlAcc) * dt;

    // Clamp max speed.
    const newSpeed = speedOf(s);
    if (newSpeed > STONE.maxSpeed) {
      const scale = STONE.maxSpeed / newSpeed;
      s.vx *= scale;
      s.vy *= scale;
    }

    // Stop if very slow or if friction would reverse direction.
    const after = speedOf(s);
    if (after <= STONE.stopSpeed || dot(s.vx, s.vy, nx, ny) <= 0) {
      s.vx = 0;
      s.vy = 0;
      continue;
    }

    s.x += s.vx * dt;
    s.y += s.vy * dt;
  }

  // 2) Stone-stone collisions (a few iterations for stability in clusters).
  for (let iter = 0; iter < 2; iter++) {
    for (let i = 0; i < stones.length; i++) {
      const a = stones[i];
      if (!a.inPlay) continue;
      for (let j = i + 1; j < stones.length; j++) {
        const b = stones[j];
        if (!b.inPlay) continue;
        resolveCollision(a, b);
      }
    }
  }

  // 3) Remove stones that are out.
  for (let i = 0; i < stones.length; i++) {
    const s = stones[i];
    if (!s.inPlay) continue;
    // Mark far-hog crossing.
    if (s.y <= RINK.hogFarY) s.crossedFarHog = true;

    // Out of bounds (sides).
    if (isOutSide(s)) {
      s.inPlay = false;
      s.vx = 0;
      s.vy = 0;
      continue;
    }
    // Past back line.
    if (isPastBack(s)) {
      s.inPlay = false;
      s.vx = 0;
      s.vy = 0;
      continue;
    }
    // Stopped before fully crossing far hog line => hogged (removed), only for stones that were delivered.
    if (s.released && !s.crossedFarHog && !isMoving(s) && speedOf(s) <= STONE.stopSpeed) {
      // Stone never reached the far hog line and has come to rest: it is hogged.
      // (Don't remove stones still in the delivery area that haven't been launched meaningfully.)
      if (s.y < RINK.hogNearY && s.y > RINK.hogFarY) {
        s.inPlay = false;
        s.vx = 0;
        s.vy = 0;
      }
    }
  }
}

function resolveCollision(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let dist = Math.hypot(dx, dy);
  const minDist = a.radius + b.radius;
  if (dist <= 0.0001) {
    // Perfect overlap: nudge apart deterministically.
    dist = 0.0001;
  }
  if (dist >= minDist) return;

  const nx = dx / dist;
  const ny = dy / dist;
  const overlap = minDist - dist;

  // Separate proportionally (equal mass).
  const totalMass = a.mass + b.mass;
  const moveA = overlap * (b.mass / totalMass);
  const moveB = overlap * (a.mass / totalMass);
  a.x -= nx * moveA;
  a.y -= ny * moveA;
  b.x += nx * moveB;
  b.y += ny * moveB;

  // Relative velocity along normal.
  const rvx = b.vx - a.vx;
  const rvy = b.vy - a.vy;
  const velAlongNormal = rvx * nx + rvy * ny;
  if (velAlongNormal > 0) return; // already separating

  const e = STONE.restitution;
  const impulseMag = -(1 + e) * velAlongNormal / (1 / a.mass + 1 / b.mass);
  const ix = impulseMag * nx;
  const iy = impulseMag * ny;
  a.vx -= ix / a.mass;
  a.vy -= iy / a.mass;
  b.vx += ix / b.mass;
  b.vy += iy / b.mass;

  // Small damping to keep clusters stable.
  a.vx *= STONE.collisionDamp;
  a.vy *= STONE.collisionDamp;
  b.vx *= STONE.collisionDamp;
  b.vy *= STONE.collisionDamp;
}

function dot(ax, ay, bx, by) {
  return ax * bx + ay * by;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Give a stone an initial delivery velocity. angle is radians, 0 = up-sheet (toward negative y). */
export function launchStone(stone, angle, power, spin) {
  stone.vx = Math.sin(angle) * power;
  stone.vy = -Math.cos(angle) * power;
  stone.spin = spin;
  stone.released = true;
  stone.crossedFarHog = false;
  stone.sweeping = false;
  stone.trail = [];
}

/** Place a stone at the hack ready for delivery. */
export function placeAtHack(stone) {
  stone.x = RINK.startX;
  stone.y = RINK.startY;
  stone.vx = 0;
  stone.vy = 0;
  stone.inPlay = true;
  stone.released = false;
  stone.crossedFarHog = false;
  stone.sweeping = false;
  stone.trail = [];
}

/** Would a stone stop if stepped now? (used for UI). */
export function wouldStop(stone) {
  return !stone.inPlay || speedOf(stone) <= STONE.stopSpeed;
}
