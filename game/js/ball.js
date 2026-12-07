// Meadow Kickoff — the ball: its position, velocity and height, rolling friction, bounces
// off the posts and crossbar, and the geometry that decides goals and restarts. The match
// owns the ball's meaning (who touched it last, whether it is held); this module only moves it.

import {
  BALL_BOUNCE, BALL_FRICTION, BALL_RADIUS, BALL_STOP_SPEED, CROSSBAR_HEIGHT,
  GOAL_DEPTH, GOAL_HALF, GRAVITY, HALF_LENGTH, HALF_WIDTH,
} from './config.js';

/** A fresh ball resting on the centre spot. */
export function createBall() {
  return {
    x: 0, y: 0, z: 0,
    vx: 0, vy: 0, vz: 0,
    spin: 0,
    ownerId: null,
    lastTouchTeam: null,
    lastTouchPlayerId: null,
    intendedReceiverId: null,
    isShot: false,
    inNet: false,
    releasedById: null,
    releaseTimer: 0,
  };
}

/** Place the ball at rest on a spot, clearing any flight. */
export function placeBall(ball, x, y) {
  ball.x = x;
  ball.y = y;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.ownerId = null;
  ball.intendedReceiverId = null;
  ball.isShot = false;
  ball.inNet = false;
  ball.releasedById = null;
  ball.releaseTimer = 0;
}

/** Strike the ball toward a point: flat for a pass, lifted when the shot rises. */
export function strikeBall(ball, targetX, targetY, speed, lift) {
  const dx = targetX - ball.x;
  const dy = targetY - ball.y;
  const distance = Math.hypot(dx, dy) || 1;
  ball.vx = (dx / distance) * speed;
  ball.vy = (dy / distance) * speed;
  ball.vz = lift;
  ball.z = Math.max(ball.z, 0.02);
  ball.ownerId = null;
  ball.inNet = false;
}

/** Ground speed of the ball, ignoring its height. */
export function ballSpeed(ball) {
  return Math.hypot(ball.vx, ball.vy);
}

/** Which goal mouth the ball is inside, if any: -1 left, 1 right, 0 neither. */
export function goalMouthAt(ball) {
  if (Math.abs(ball.y) > GOAL_HALF || ball.z > CROSSBAR_HEIGHT) return 0;
  if (ball.x < -HALF_LENGTH) return -1;
  if (ball.x > HALF_LENGTH) return 1;
  return 0;
}

/** True once the whole ball has crossed a touchline. */
export function crossedTouchline(ball) {
  return Math.abs(ball.y) > HALF_WIDTH + BALL_RADIUS;
}

/** True once the whole ball has crossed a goal line outside the goal mouth. */
export function crossedGoalLine(ball) {
  return Math.abs(ball.x) > HALF_LENGTH + BALL_RADIUS && goalMouthAt(ball) === 0;
}

/** Bounce the ball off a post treated as a small circle; returns true on contact. */
function bounceOffPost(ball, postX, postY) {
  const dx = ball.x - postX;
  const dy = ball.y - postY;
  const distance = Math.hypot(dx, dy);
  const reach = BALL_RADIUS + 0.12;
  if (distance === 0 || distance >= reach || ball.z > CROSSBAR_HEIGHT + 0.3) return false;
  const nx = dx / distance;
  const ny = dy / distance;
  const toward = ball.vx * nx + ball.vy * ny;
  ball.x = postX + nx * reach;
  ball.y = postY + ny * reach;
  if (toward < 0) {
    ball.vx -= (1 + BALL_BOUNCE) * toward * nx;
    ball.vy -= (1 + BALL_BOUNCE) * toward * ny;
    ball.vx *= 0.82;
    ball.vy *= 0.82;
    return true;
  }
  return false;
}

/**
 * Advance a loose ball one step: gravity on its height, friction on the ground, posts and
 * crossbar, and the net that catches a goal. Returns 'post' or 'bar' when it strikes the
 * woodwork so the match can play the clang, else null.
 */
export function stepBall(ball, dt) {
  if (ball.ownerId !== null) return null;
  let struck = null;

  if (ball.z > 0 || ball.vz > 0) {
    ball.vz -= GRAVITY * dt;
    ball.z += ball.vz * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = Math.abs(ball.vz) > 2.2 ? -ball.vz * 0.42 : 0;
      ball.vx *= 0.86;
      ball.vy *= 0.86;
    }
  }

  const drag = ball.z > 0.05 ? 0.1 : 0.38;
  const speed = ballSpeed(ball);
  if (speed > 0) {
    const slowed = Math.max(0, speed * Math.exp(-drag * dt) - (ball.z > 0.05 ? 0 : 0.5 * dt));
    const scale = slowed / speed;
    ball.vx *= scale;
    ball.vy *= scale;
    if (slowed < BALL_STOP_SPEED && ball.z === 0) {
      ball.vx = 0;
      ball.vy = 0;
    }
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.spin += ballSpeed(ball) * dt * 2.2;

  for (const side of [-1, 1]) {
    const postX = side * HALF_LENGTH;
    if (bounceOffPost(ball, postX, -GOAL_HALF) || bounceOffPost(ball, postX, GOAL_HALF)) {
      struck = 'post';
    }
    // The crossbar: a rising ball that meets it at goal height drops or deflects away.
    if (Math.abs(ball.x - postX) < BALL_RADIUS + 0.1 && Math.abs(ball.y) < GOAL_HALF
      && Math.abs(ball.z - CROSSBAR_HEIGHT) < 0.22 && ball.vz !== 0) {
      ball.vz = -Math.abs(ball.vz) * 0.35;
      ball.vx = -ball.vx * 0.45;
      struck = 'bar';
    }
    // The net: once inside the goal, the ball is caught and settles.
    if (ball.inNet && Math.abs(ball.x) > HALF_LENGTH + GOAL_DEPTH - 0.4) {
      ball.x = Math.sign(ball.x) * (HALF_LENGTH + GOAL_DEPTH - 0.4);
      ball.vx *= 0.2;
      ball.vy *= 0.4;
    }
  }
  return struck;
}
