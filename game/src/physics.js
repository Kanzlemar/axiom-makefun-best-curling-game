// Curling stone physics: 2D top-down slide, curl, friction, sweeping, and circle collisions.
// Units are logical pixels on a 1280x720 sheet; the simulation is deterministic given dt/inputs.

export const STONE_R = 18;
export const STONE_MASS = 1;
export const REST_SPEED = 1.6;
export const STOP_SPEED = 0.18;
export const SPIN_DECAY = 0.985;
export const CURL_STRENGTH = 18; // lateral accel per unit speed*spin, tuned for visible curl
export const BASE_FRICTION = 0.9925; // velocity retained per 60hz frame-equivalent
export const SWEEP_FRICTION = 0.9965; // less friction while sweeping
export const SWEEP_CURL_DAMP = 0.55; // sweeping straightens the path slightly
export const MAX_SPEED = 520;

export function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export function len(x, y) {
  return Math.hypot(x, y);
}

export function createStone(id, team, x, y) {
  return {
    id,
    team, // 'red' | 'yellow'
    x,
    y,
    vx: 0,
    vy: 0,
    spin: 0, // -1..1 (negative curls left relative to travel, positive right)
    active: false, // in play on sheet
    delivered: false,
    stopped: false,
    sweeping: false,
  };
}

export function isMoving(stone) {
  return stone.active && !stone.stopped && len(stone.vx, stone.vy) > STOP_SPEED;
}

export function speedOf(stone) {
  return len(stone.vx, stone.vy);
}

export function deliverStone(stone, speed, aimAngle, spin) {
  stone.active = true;
  stone.delivered = true;
  stone.stopped = false;
  stone.sweeping = false;
  const s = clamp(speed, 0, MAX_SPEED);
  stone.vx = Math.cos(aimAngle) * s;
  stone.vy = Math.sin(aimAngle) * s;
  stone.spin = clamp(spin, -1, 1);
}

export function stepStone(stone, dt, sweeping) {
  if (!stone.active || stone.stopped) return;
  const speed = speedOf(stone);
  if (speed <= STOP_SPEED) {
    stone.vx = 0;
    stone.vy = 0;
    stone.stopped = true;
    stone.sweeping = false;
    return;
  }

  // Friction: exponential decay scaled to dt (base tuned at 60fps).
  const friction = sweeping ? SWEEP_FRICTION : BASE_FRICTION;
  const decay = Math.pow(friction, dt * 60);
  let vx = stone.vx * decay;
  let vy = stone.vy * decay;

  // Curl: lateral acceleration perpendicular to velocity, proportional to speed and spin.
  // Sweeping dampens curl (holds line / "melts" ice) while preserving distance.
  const v = Math.max(speed, 1);
  const curlScale = sweeping ? SWEEP_CURL_DAMP : 1;
  const curl = (CURL_STRENGTH * stone.spin * curlScale * (v / MAX_SPEED)) * dt;
  // Perp vector (-vy, vx) normalized gives left-hand lateral; spin sign sets direction.
  vx += (-vy / v) * curl;
  vy += (vx / v) * curl;

  stone.vx = vx;
  stone.vy = vy;
  stone.spin *= Math.pow(SPIN_DECAY, dt * 60);
  stone.x += stone.vx * dt;
  stone.y += stone.vy * dt;
  stone.sweeping = !!sweeping;

  if (speedOf(stone) <= STOP_SPEED) {
    stone.vx = 0;
    stone.vy = 0;
    stone.stopped = true;
    stone.sweeping = false;
  }
}

export function stonesColliding(a, b) {
  if (!a.active || !b.active) return false;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const rr = STONE_R * 2;
  return dx * dx + dy * dy <= rr * rr;
}

export function resolveCollision(a, b) {
  if (!stonesColliding(a, b)) return false;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let dist = Math.hypot(dx, dy);
  if (dist === 0) {
    dist = 0.01;
  }
  const nx = dx / dist;
  const ny = dy / dist;
  const overlap = STONE_R * 2 - dist;
  if (overlap > 0) {
    const sep = overlap / 2 + 0.01;
    a.x -= nx * sep;
    a.y -= ny * sep;
    b.x += nx * sep;
    b.y += ny * sep;
  }

  // Relative velocity along normal (1D elastic for equal masses).
  const rvx = a.vx - b.vx;
  const rvy = a.vy - b.vy;
  const velAlongNormal = rvx * nx + rvy * ny;
  if (velAlongNormal > 0) {
    // Transfer momentum / impulse along normal from a to b.
    const restitution = 0.92;
    const impulse = (1 + restitution) * velAlongNormal / 2;
    const ix = impulse * nx;
    const iy = impulse * ny;
    a.vx -= ix;
    a.vy -= iy;
    b.vx += ix;
    b.vy += iy;
    a.stopped = false;
    b.stopped = false;
    a.delivered = true;
    b.delivered = true;
  }
  return true;
}

export function resolveAllCollisions(stones) {
  let hit = false;
  for (let i = 0; i < stones.length; i += 1) {
    const a = stones[i];
    if (!a.active) continue;
    for (let j = i + 1; j < stones.length; j += 1) {
      const b = stones[j];
      if (!b.active) continue;
      if (resolveCollision(a, b)) hit = true;
    }
  }
  return hit;
}

export function anyMoving(stones) {
  for (let i = 0; i < stones.length; i += 1) {
    if (isMoving(stones[i])) return true;
  }
  return false;
}

export function distanceTo(x1, y1, x2, y2) {
  return Math.hypot(x2 - x1, y2 - y1);
}
