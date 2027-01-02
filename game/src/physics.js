// Stone physics for top-down curling: slide, curl, friction, sweep boost, and collisions.

export const SHEET = {
  width: 480,
  height: 1800,
  top: 90,
  bottom: 1710,
  left: 90,
  right: 390,
  centerX: 240,
  hogFarY: 430,
  hogNearY: 1410,
  teeY: 360,
  hackY: 1600,
  houseRings: [120, 80, 40, 12],
};

export const STONE = {
  radius: 18,
  mass: 1,
  launchY: 1540,
  minSpeed: 2.2,
  stopSpeed: 1.1,
};

export const PHYSICS = {
  iceFriction: 22,
  sweepFriction: 13,
  curlBase: 8.5,
  curlSweepScale: 0.55,
  maxCurlDrift: 34,
  restitution: 0.92,
  guardLineY: 430,
};

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function length(vx, vy) {
  return Math.hypot(vx, vy);
}

export function stoneStopped(stone) {
  return stone.active && stone.stopped;
}

export function stoneInPlay(stone) {
  return stone.active && !stone.out;
}

export function isPastHog(stone) {
  return stone.y < SHEET.hogFarY - STONE.radius;
}

export function isInHouse(stone) {
  const dx = stone.x - SHEET.centerX;
  const dy = stone.y - SHEET.teeY;
  return Math.hypot(dx, dy) <= SHEET.houseRings[0] + STONE.radius;
}

export function distanceToButton(stone) {
  return Math.hypot(stone.x - SHEET.centerX, stone.y - SHEET.teeY);
}

export function createStone(id, team, x, y) {
  return {
    id,
    team,
    x,
    y,
    vx: 0,
    vy: 0,
    spin: 0,
    radius: STONE.radius,
    active: true,
    out: false,
    stopped: true,
    swept: 0,
    trail: [],
  };
}

export function launchStone(stone, speed, aimOffset, spin) {
  stone.x = SHEET.centerX + aimOffset;
  stone.y = STONE.launchY;
  stone.vx = 0;
  stone.vy = -speed;
  stone.spin = spin;
  stone.active = true;
  stone.out = false;
  stone.stopped = false;
  stone.swept = 0;
  stone.trail = [];
}

export function markOut(stone) {
  stone.out = true;
  stone.stopped = true;
  stone.vx = 0;
  stone.vy = 0;
}

export function applySweepBoost(stone, amount) {
  if (!stone.active || stone.out || stone.stopped) return;
  stone.swept = clamp(stone.swept + amount, 0, 1);
}

export function stepStone(stone, dt, sweeping) {
  if (!stone.active || stone.out || stone.stopped) return;

  const speed = length(stone.vx, stone.vy);
  if (speed < STONE.stopSpeed) {
    stone.vx = 0;
    stone.vy = 0;
    stone.stopped = true;
    stone.swept = 0;
    return;
  }

  const dirX = stone.vx / speed;
  const dirY = stone.vy / speed;
  const sweepFactor = sweeping ? 1 : 0;
  stone.swept = clamp(sweepFactor ? stone.swept * 0.92 + sweepFactor * 0.25 : stone.swept * 0.9, 0, 1);

  const friction = PHYSICS.iceFriction - (PHYSICS.sweepFriction - PHYSICS.iceFriction * 0.15) * sweepFactor;
  const newSpeed = Math.max(0, speed - friction * dt);
  const slowFactor = clamp(1 - newSpeed / 320, 0.15, 1);
  const curlScale = sweeping ? PHYSICS.curlSweepScale : 1;
  const curl = stone.spin * PHYSICS.curlBase * slowFactor * curlScale;

  // Curl bends the path sideways relative to travel direction.
  const perpX = -dirY;
  const perpY = dirX;
  let nextVx = dirX * newSpeed + perpX * curl * dt;
  let nextVy = dirY * newSpeed + perpY * curl * dt;

  const nextSpeed = length(nextVx, nextVy);
  if (nextSpeed > 0.001) {
    const capped = Math.min(nextSpeed, newSpeed + PHYSICS.maxCurlDrift * dt * 0.15);
    nextVx = (nextVx / nextSpeed) * capped;
    nextVy = (nextVy / nextSpeed) * capped;
  }

  stone.vx = nextVx;
  stone.vy = nextVy;
  stone.x += stone.vx * dt;
  stone.y += stone.vy * dt;

  if (stone.trail.length === 0) {
    stone.trail.push({ x: stone.x, y: stone.y, sweep: stone.swept });
  } else {
    const last = stone.trail[stone.trail.length - 1];
    const dx = stone.x - last.x;
    const dy = stone.y - last.y;
    if (dx * dx + dy * dy > 16 || (sweeping && stone.trail.length < 240)) {
      stone.trail.push({ x: stone.x, y: stone.y, sweep: stone.swept });
      if (stone.trail.length > 260) stone.trail.shift();
    }
  }

  const outOfBounds =
    stone.x < SHEET.left - STONE.radius * 2 ||
    stone.x > SHEET.right + STONE.radius * 2 ||
    stone.y < SHEET.top - STONE.radius * 2 ||
    stone.y > SHEET.bottom + STONE.radius * 2;
  if (outOfBounds) markOut(stone);
}

export function resolveStoneCollisions(stones) {
  for (let i = 0; i < stones.length; i += 1) {
    const a = stones[i];
    if (!stoneInPlay(a)) continue;
    for (let j = i + 1; j < stones.length; j += 1) {
      const b = stones[j];
      if (!stoneInPlay(b)) continue;

      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const minDist = a.radius + b.radius;
      if (dist === 0 || dist >= minDist) continue;

      const nx = dx / (dist || 1);
      const ny = dy / (dist || 1);
      const overlap = minDist - dist;
      a.x -= nx * overlap * 0.5;
      a.y -= ny * overlap * 0.5;
      b.x += nx * overlap * 0.5;
      b.y += ny * overlap * 0.5;

      const rvx = b.vx - a.vx;
      const rvy = b.vy - a.vy;
      const velAlongNormal = rvx * nx + rvy * ny;
      if (velAlongNormal > 0) continue;

      const impulse = -(1 + PHYSICS.restitution) * velAlongNormal * 0.5;
      const ix = impulse * nx;
      const iy = impulse * ny;
      a.vx -= ix;
      a.vy -= iy;
      b.vx += ix;
      b.vy += iy;
      a.stopped = false;
      b.stopped = false;
    }
  }
}

export function allStonesSettled(stones) {
  for (const stone of stones) {
    if (stoneInPlay(stone) && !stone.stopped) return false;
  }
  return true;
}
