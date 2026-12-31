// Sheet, stone, and shot physics for a top-down curling game.
// Coordinates are sheet units in pixels: x across the sheet, y down the sheet toward the far house.

export const SHEET = {
  width: 480,
  height: 1650,
  top: 90,
  bottom: 1560,
  hogFar: 430,
  hogNear: 1220,
  teeY: 360,
  hackY: 1490,
  centerX: 240,
};

export const HOUSE = {
  radii: [120, 80, 40, 12],
  colors: ['#d9eef8', '#2f7fc2', '#d9534f', '#f7f7f7'],
};

export const STONE = {
  radius: 18,
  mass: 1,
  launchY: 1465,
  minLaunchSpeed: 220,
  maxLaunchSpeed: 760,
  maxAimOffset: 170,
};

export const ICE = {
  friction: 118,
  sweepFriction: 78,
  curlBase: 18,
  curlLate: 34,
  sweepCurlScale: 0.55,
  stopSpeed: 7,
  spinDecay: 0.18,
  maxSpin: 1,
};

export const COLLISION = {
  restitution: 0.92,
  minImpulse: 0.0001,
};

export const DELIVERY = {
  aimMin: -1,
  aimMax: 1,
  powerMin: 0.18,
  powerMax: 1,
};

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function length(x, y) {
  return Math.hypot(x, y);
}

export function distanceToButton(stone) {
  return Math.hypot(stone.x - SHEET.centerX, stone.y - SHEET.teeY);
}

export function inHouse(stone) {
  return distanceToButton(stone) <= HOUSE.radii[0] + STONE.radius * 0.15;
}

export function inPlay(stone) {
  return (
    stone.x >= -STONE.radius &&
    stone.x <= SHEET.width + STONE.radius &&
    stone.y >= SHEET.top - STONE.radius &&
    stone.y <= SHEET.bottom + STONE.radius
  );
}

export function isMoving(stone) {
  return stone.active && !stone.removed && Math.hypot(stone.vx, stone.vy) > ICE.stopSpeed;
}

export function isStopped(stone) {
  return stone.active && !stone.removed && Math.hypot(stone.vx, stone.vy) <= ICE.stopSpeed;
}

export function makeStone(id, team, label) {
  return {
    id,
    team,
    label,
    active: false,
    removed: false,
    x: SHEET.centerX,
    y: STONE.launchY,
    vx: 0,
    vy: 0,
    spin: 0,
    swept: 0,
  };
}

export function placeStone(stone, x, y, vx = 0, vy = 0, spin = 0) {
  stone.active = true;
  stone.removed = false;
  stone.x = x;
  stone.y = y;
  stone.vx = vx;
  stone.vy = vy;
  stone.spin = clamp(spin, -ICE.maxSpin, ICE.maxSpin);
  stone.swept = 0;
}

export function removeStone(stone) {
  stone.active = false;
  stone.removed = true;
  stone.vx = 0;
  stone.vy = 0;
  stone.spin = 0;
  stone.swept = 0;
}

export function launchStone(stone, aim, power, spin = 0.85) {
  const clampedAim = clamp(aim, DELIVERY.aimMin, DELIVERY.aimMax);
  const clampedPower = clamp(power, DELIVERY.powerMin, DELIVERY.powerMax);
  const targetX = SHEET.centerX + clampedAim * STONE.maxAimOffset;
  const targetY = SHEET.teeY;
  const dx = targetX - STONE.launchY_X_ORIGIN();
  const dy = targetY - STONE.launchY;
  const dist = Math.hypot(dx, dy) || 1;
  const speed = STONE.minLaunchSpeed + (STONE.maxLaunchSpeed - STONE.minLaunchSpeed) * clampedPower;
  stone.active = true;
  stone.removed = false;
  stone.x = SHEET.centerX;
  stone.y = STONE.launchY;
  stone.vx = (dx / dist) * speed;
  stone.vy = (dy / dist) * speed;
  stone.spin = clamp(spin, -ICE.maxSpin, ICE.maxSpin) * (clampedAim >= 0 ? 1 : -1);
  stone.swept = 0;
}

STONE.launchY_X_ORIGIN = () => SHEET.centerX;

export function launchStoneFromHack(stone, aim, power, turnSpin = 1) {
  const clampedAim = clamp(aim, DELIVERY.aimMin, DELIVERY.aimMax);
  const clampedPower = clamp(power, DELIVERY.powerMin, DELIVERY.powerMax);
  const targetX = SHEET.centerX + clampedAim * STONE.maxAimOffset;
  const targetY = SHEET.teeY;
  const startX = SHEET.centerX;
  const startY = STONE.launchY;
  const dx = targetX - startX;
  const dy = targetY - startY;
  const dist = Math.hypot(dx, dy) || 1;
  const speed = STONE.minLaunchSpeed + (STONE.maxLaunchSpeed - STONE.minLaunchSpeed) * clampedPower;
  stone.active = true;
  stone.removed = false;
  stone.x = startX;
  stone.y = startY;
  stone.vx = (dx / dist) * speed;
  stone.vy = (dy / dist) * speed;
  stone.spin = clamp(turnSpin, -ICE.maxSpin, ICE.maxSpin);
  stone.swept = 0;
}

export function stepStone(stone, dt, sweeping) {
  if (!stone.active || stone.removed) return;
  const speed = Math.hypot(stone.vx, stone.vy);
  if (speed <= ICE.stopSpeed) {
    stone.vx = 0;
    stone.vy = 0;
    stone.spin *= 0.9;
    stone.swept = Math.max(0, stone.swept - dt * 2);
    return;
  }

  const dirX = stone.vx / speed;
  const dirY = stone.vy / speed;
  const friction = sweeping ? ICE.sweepFriction : ICE.friction;
  const nextSpeed = Math.max(0, speed - friction * dt);
  const speedRatio = clamp(speed / STONE.maxLaunchSpeed, 0, 1);
  const lateCurl = 1 + (1 - speedRatio) * (ICE.curlLate / Math.max(1, ICE.curlBase));
  const curlScale = sweeping ? ICE.sweepCurlScale : 1;
  const curlMag = stone.spin * ICE.curlBase * lateCurl * curlScale * dt * (0.35 + speedRatio);

  stone.vx = dirX * nextSpeed - dirY * curlMag;
  stone.vy = dirY * nextSpeed + dirX * curlMag;

  stone.spin *= Math.max(0, 1 - ICE.spinDecay * dt);
  if (sweeping) stone.swept = Math.min(1, stone.swept + dt * 3);
  else stone.swept = Math.max(0, stone.swept - dt * 1.5);

  if (!inPlay(stone)) removeStone(stone);
}

export function stonesColliding(a, b) {
  if (!a.active || !b.active || a.removed || b.removed) return false;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const r = STONE.radius * 2;
  return dx * dx + dy * dy <= r * r;
}

export function resolveCollision(a, b) {
  if (!stonesColliding(a, b)) return false;
  let dx = b.x - a.x;
  let dy = b.y - a.y;
  let dist = Math.hypot(dx, dy);
  if (dist === 0) {
    dx = 0.01;
    dy = -1;
    dist = Math.hypot(dx, dy);
  }

  const overlap = STONE.radius * 2 - dist;
  if (overlap > 0) {
    const nx = dx / dist;
    const ny = dy / dist;
    const push = overlap / 2;
    a.x -= nx * push;
    a.y -= ny * push;
    b.x += nx * push;
    b.y += ny * push;
    dist = STONE.radius * 2;
  }

  const nx = dx / dist;
  const ny = dy / dist;
  const rvx = b.vx - a.vx;
  const rvy = b.vy - a.vy;
  const velAlongNormal = rvx * nx + rvy * ny;
  if (velAlongNormal > 0) return true;

  const impulse = -(1 + COLLISION.restitution) * velAlongNormal / 2;
  if (Math.abs(impulse) < COLLISION.minImpulse) return true;
  const ix = impulse * nx;
  const iy = impulse * ny;
  a.vx -= ix;
  a.vy -= iy;
  b.vx += ix;
  b.vy += iy;

  // A small spin transfer gives takeouts a natural curl release.
  const spinSwap = (a.spin - b.spin) * 0.08;
  a.spin -= spinSwap;
  b.spin += spinSwap;
  return true;
}

export function resolveCollisions(stones) {
  let hit = false;
  for (let i = 0; i < stones.length; i += 1) {
    const a = stones[i];
    if (!a.active || a.removed) continue;
    for (let j = i + 1; j < stones.length; j += 1) {
      const b = stones[j];
      if (!b.active || b.removed) continue;
      if (resolveCollision(a, b)) hit = true;
    }
  }
  return hit;
}

export function anyStoneMoving(stones) {
  for (let i = 0; i < stones.length; i += 1) {
    if (isMoving(stones[i])) return true;
  }
  return false;
}
