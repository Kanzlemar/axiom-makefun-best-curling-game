// Curling stone physics: 2D top-down simulation in sheet meters.
// Origin (0,0)=hack end of sheet centerline; +y toward far house; +x to the right.
export const SHEET = {
  // Single-house sheet model (meters). Stones travel from hack (y=0) toward the house.
  width: 4.75,
  height: 45.72,
  hackY: 0,
  hogY: 6.401,        // hog line: a delivered stone must fully cross this to remain in play
  teeY: 38.405,       // tee line / center of house
  backY: 40.234,      // back line (1.829m past tee)
  farEndY: 42.062,    // back board edge of play area
  houseR: { twelve: 1.829, eight: 1.219, four: 0.610, button: 0.152 },
  centerX: 0,
};

export const STONE = {
  radius: 0.145,
  mass: 19.96,
  restitution: 0.92, // stone-stone liveliness
};

export const ICE = {
  // Base linear speed decay (m/s^2) and curl model tuned for playable realism.
  friction: 0.0165,          // base deceleration
  curlBase: 0.0018,          // lateral accel scale
  curlLate: 0.0032,          // extra curl when slow
  minSpeed: 0.015,           // below this stone stops
  spinFriction: 0.12,        // spin decay
  sweepFrictionDrop: 0.0038, // less decel while sweeping
  sweepCurlDrop: 0.45,       // curl multiplier while sweeping (1-drop)
  maxDt: 1 / 30,
};

export function makeStone(id, team, x = 0, y = 0) {
  return {
    id, team,
    x, y,
    vx: 0, vy: 0,
    spin: 0,          // +1 in-turn (curls right as it travels +y?), -1 out-turn; magnitude carries rotation
    active: false,    // in play on sheet
    moving: false,
    delivered: false,
    removed: false,   // removed from play (out of bounds / rule)
  };
}

export function resetStone(stone, x = 0, y = 0) {
  stone.x = x; stone.y = y; stone.vx = 0; stone.vy = 0; stone.spin = 0;
  stone.active = false; stone.moving = false; stone.delivered = false; stone.removed = false;
}

export function placeForDelivery(stone) {
  resetStone(stone, SHEET.centerX, SHEET.hackY + 1.2);
  stone.active = true;
  stone.moving = false;
  stone.delivered = false;
}

export function deliverStone(stone, { speed, aimX, spin }) {
  // aimX is the lateral target offset at the tee line (meters). Converted to launch angle.
  const clampedSpeed = Math.max(0.8, Math.min(3.2, speed));
  const angle = Math.atan2(aimX, SHEET.teeY - stone.y);
  stone.vx = Math.sin(angle) * clampedSpeed;
  stone.vy = Math.cos(angle) * clampedSpeed;
  stone.spin = spin < 0 ? -1 : 1;
  stone.moving = true;
  stone.delivered = true;
  stone.active = true;
}

export function isInHouse(stone) {
  const dx = stone.x - SHEET.centerX;
  const dy = stone.y - SHEET.teeY;
  return Math.hypot(dx, dy) <= SHEET.houseR.twelve + STONE.radius;
}

export function distanceToButton(stone) {
  return Math.hypot(stone.x - SHEET.centerX, stone.y - SHEET.teeY);
}

export function isOutOfPlay(stone) {
  if (!stone.active || stone.removed) return true;
  const half = SHEET.width / 2 - STONE.radius;
  if (stone.x < -half || stone.x > half) return true;
  if (stone.y > SHEET.backY + STONE.radius) return true; // fully past back line
  if (stone.y < -2.0) return true; // behind hack area
  return false;
}

export function isInFreeGuardZone(stone) {
  // Between hog line and tee line, excluding stones touching the house.
  if (!stone.active || stone.removed) return false;
  const inZoneY = stone.y >= SHEET.hogY && stone.y <= SHEET.teeY;
  if (!inZoneY) return false;
  return distanceToButton(stone) > SHEET.houseR.twelve + STONE.radius;
}

function applyFrictionAndCurl(stone, dt, sweeping) {
  const speed = Math.hypot(stone.vx, stone.vy);
  if (speed < ICE.minSpeed) {
    stone.vx = 0; stone.vy = 0; stone.moving = false; stone.spin *= 0.5;
    return;
  }
  const dirX = stone.vx / speed;
  const dirY = stone.vy / speed;

  // Sweep effect: less friction, less curl, slightly preserves speed.
  const friction = ICE.friction - (sweeping ? ICE.sweepFrictionDrop : 0);
  const curlMul = sweeping ? (1 - ICE.sweepCurlDrop) : 1;
  // Late curl: stones curl more as they slow.
  const slowFactor = Math.max(0, 1 - speed / 2.4);
  const curlAcc = (ICE.curlBase + ICE.curlLate * slowFactor) * curlMul * Math.sign(stone.spin || 1);

  // Lateral (curl) perpendicular to velocity. For travel mostly +y, +spin curls toward +x.
  const latX = -dirY * curlAcc;
  const latY = dirX * curlAcc;

  const newSpeed = Math.max(0, speed - friction * dt);
  stone.vx = dirX * newSpeed + latX * dt;
  stone.vy = dirY * newSpeed + latY * dt;
  stone.spin *= Math.max(0, 1 - ICE.spinFriction * dt);

  if (Math.hypot(stone.vx, stone.vy) < ICE.minSpeed) {
    stone.vx = 0; stone.vy = 0; stone.moving = false;
  }
}

function resolveCollision(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let dist = Math.hypot(dx, dy);
  const minDist = STONE.radius * 2;
  if (dist === 0) { dist = 0.0001; }
  if (dist >= minDist) return false;

  const nx = dx / dist;
  const ny = dy / dist;
  const overlap = minDist - dist;
  // Separate proportionally (equal mass).
  a.x -= nx * overlap / 2;
  a.y -= ny * overlap / 2;
  b.x += nx * overlap / 2;
  b.y += ny * overlap / 2;

  // Relative velocity along normal.
  const rvx = b.vx - a.vx;
  const rvy = b.vy - a.vy;
  const velAlongNormal = rvx * nx + rvy * ny;
  if (velAlongNormal > 0) return true; // separating

  const impulse = -(1 + STONE.restitution) * velAlongNormal / 2; // equal mass
  a.vx -= impulse * nx;
  a.vy -= impulse * ny;
  b.vx += impulse * nx;
  b.vy += impulse * ny;

  // Small tangential transfer from spin to add realism.
  const tx = -ny;
  const ty = nx;
  const spinEffect = ((a.spin || 0) - (b.spin || 0)) * 0.002;
  a.vx -= tx * spinEffect;
  a.vy -= ty * spinEffect;
  b.vx += tx * spinEffect;
  b.vy += ty * spinEffect;

  a.moving = Math.hypot(a.vx, a.vy) >= ICE.minSpeed;
  b.moving = Math.hypot(b.vx, b.vy) >= ICE.minSpeed;
  a.active = true; b.active = true; a.delivered = true; b.delivered = true;
  return true;
}

export function stepStones(stones, dt, sweepingStoneId = null) {
  const steps = Math.max(1, Math.ceil(dt / ICE.maxDt));
  const h = dt / steps;
  let anyMoving = false;
  for (let s = 0; s < steps; s += 1) {
    // Integrate motion.
    for (const stone of stones) {
      if (!stone.active || stone.removed || !stone.moving) continue;
      stone.x += stone.vx * h;
      stone.y += stone.vy * h;
      applyFrictionAndCurl(stone, h, sweepingStoneId === stone.id);
    }
    // Collisions (a few passes for stability).
    for (let pass = 0; pass < 2; pass += 1) {
      for (let i = 0; i < stones.length; i += 1) {
        const a = stones[i];
        if (!a.active || a.removed) continue;
        for (let j = i + 1; j < stones.length; j += 1) {
          const b = stones[j];
          if (!b.active || b.removed) continue;
          resolveCollision(a, b);
        }
      }
    }
    // Bounds / hog-line removal.
    for (const stone of stones) {
      if (!stone.active || stone.removed) continue;
      if (isOutOfPlay(stone)) {
        stone.removed = true;
        stone.active = false;
        stone.moving = false;
        stone.vx = 0; stone.vy = 0;
        continue;
      }
      // Hog line rule: a delivered stone that comes to rest before fully crossing hog is removed.
      if (stone.delivered && !stone.moving && stone.y < SHEET.hogY + STONE.radius) {
        stone.removed = true;
        stone.active = false;
      }
    }
  }
  for (const stone of stones) {
    if (stone.active && !stone.removed && stone.moving) { anyMoving = true; break; }
  }
  return anyMoving;
}

export function allSettled(stones) {
  for (const stone of stones) {
    if (stone.active && !stone.removed && stone.moving) return false;
  }
  return true;
}
