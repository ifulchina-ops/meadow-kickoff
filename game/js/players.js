// Meadow Kickoff — one footballer: where they stand, how fast they run, the stamina that
// sprinting spends, and the close control that keeps the ball at their feet while dribbling.
// Decisions live in ai.js and match.js; this module only moves a body honestly.

import {
  JOG_SPEED, PLAYER_ACCEL, PLAYER_RADIUS, SPRINT_SPEED,
  STAMINA_DRAIN, STAMINA_REGEN_IDLE, STAMINA_REGEN_JOG, TACKLE_COOLDOWN,
} from './config.js';
import { ROLE_KEEPER } from './teams.js';

/** Build a player from a team slot. Ids read like "foxes-8" so logs and stats stay readable. */
export function createPlayer(team, slotData, teamIndex) {
  return {
    id: `${team.id}-${slotData.number}`,
    teamIndex,
    teamId: team.id,
    name: slotData.name,
    number: slotData.number,
    role: slotData.role,
    pace: slotData.pace,
    finishing: slotData.finishing,
    anchorX: slotData.anchorX,
    anchorY: slotData.anchorY,
    x: 0, y: 0, vx: 0, vy: 0,
    facingX: 1, facingY: 0,
    stamina: 100,
    tackleCooldown: 0,
    lungeTimer: 0,
    stumbleTimer: 0,
    diveTimer: 0,
    diveX: 0, diveY: 0,
    celebrateTimer: 0,
    runPhase: 0,
    targetX: 0, targetY: 0,
    sprinting: false,
  };
}

/** Put a player on a spot at rest, facing the way their team attacks. */
export function placePlayer(player, x, y, attackDirection) {
  player.x = x;
  player.y = y;
  player.vx = 0;
  player.vy = 0;
  player.facingX = attackDirection;
  player.facingY = 0;
  player.targetX = x;
  player.targetY = y;
  player.lungeTimer = 0;
  player.stumbleTimer = 0;
  player.diveTimer = 0;
}

/** Speed this player can reach right now: pace, stamina and a stumble all tell. */
export function topSpeed(player, sprinting) {
  const staminaFactor = 0.72 + 0.28 * (player.stamina / 100);
  const keeperFactor = player.role === ROLE_KEEPER ? 0.72 : 1;
  const base = (sprinting ? SPRINT_SPEED : JOG_SPEED) * player.pace * staminaFactor * keeperFactor;
  return player.stumbleTimer > 0 ? base * 0.45 : base;
}

/**
 * Steer a player toward a target point for one step, accelerating like a body with weight.
 * Returns the distance still to cover. Stamina drains only while truly sprinting.
 */
export function movePlayerToward(player, targetX, targetY, sprinting, dt) {
  player.targetX = targetX;
  player.targetY = targetY;
  const dx = targetX - player.x;
  const dy = targetY - player.y;
  const distance = Math.hypot(dx, dy);
  const speed = topSpeed(player, sprinting);
  let wantX = 0;
  let wantY = 0;
  if (distance > 0.08) {
    const arrive = Math.min(1, distance / 1.6);
    wantX = (dx / distance) * speed * Math.max(arrive, 0.25);
    wantY = (dy / distance) * speed * Math.max(arrive, 0.25);
  }
  const dvx = wantX - player.vx;
  const dvy = wantY - player.vy;
  const dv = Math.hypot(dvx, dvy);
  const maxChange = PLAYER_ACCEL * dt;
  if (dv > maxChange && dv > 0) {
    player.vx += (dvx / dv) * maxChange;
    player.vy += (dvy / dv) * maxChange;
  } else {
    player.vx = wantX;
    player.vy = wantY;
  }
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  const moving = Math.hypot(player.vx, player.vy);
  if (moving > 0.4) {
    player.facingX = player.vx / moving;
    player.facingY = player.vy / moving;
    player.runPhase += moving * dt * 2.6;
  }
  player.sprinting = sprinting && moving > JOG_SPEED * 0.95;
  return distance;
}

/** Direct velocity control for the human's player, who steers with keys rather than targets. */
export function drivePlayer(player, moveX, moveY, sprinting, dt) {
  const length = Math.hypot(moveX, moveY);
  if (length < 0.05) {
    return movePlayerToward(player, player.x, player.y, false, dt);
  }
  const reach = 6;
  return movePlayerToward(
    player,
    player.x + (moveX / length) * reach,
    player.y + (moveY / length) * reach,
    sprinting,
    dt,
  );
}

/** Spend or recover stamina and run down the small timers every player carries. */
export function updatePlayerBody(player, dt) {
  const moving = Math.hypot(player.vx, player.vy);
  if (player.sprinting) {
    player.stamina = Math.max(0, player.stamina - STAMINA_DRAIN * dt);
  } else if (moving > 1.2) {
    player.stamina = Math.min(100, player.stamina + STAMINA_REGEN_JOG * dt);
  } else {
    player.stamina = Math.min(100, player.stamina + STAMINA_REGEN_IDLE * dt);
  }
  player.tackleCooldown = Math.max(0, player.tackleCooldown - dt);
  player.lungeTimer = Math.max(0, player.lungeTimer - dt);
  player.stumbleTimer = Math.max(0, player.stumbleTimer - dt);
  player.diveTimer = Math.max(0, player.diveTimer - dt);
  player.celebrateTimer = Math.max(0, player.celebrateTimer - dt);
}

/** Start a tackle lunge: a burst toward the ball that leaves the tackler recovering. */
export function startLunge(player, towardX, towardY) {
  const dx = towardX - player.x;
  const dy = towardY - player.y;
  const distance = Math.hypot(dx, dy) || 1;
  player.vx = (dx / distance) * SPRINT_SPEED * 1.18;
  player.vy = (dy / distance) * SPRINT_SPEED * 1.18;
  player.facingX = dx / distance;
  player.facingY = dy / distance;
  player.lungeTimer = 0.32;
  player.tackleCooldown = TACKLE_COOLDOWN;
}

/** True while this player may lunge at the ball. */
export function canTackle(player) {
  return player.tackleCooldown <= 0 && player.role !== ROLE_KEEPER;
}

/**
 * Keep a held ball at the carrier's feet: close and tidy at a jog, pushed further ahead at
 * a sprint, which is exactly when a presser can poke it away.
 */
export function dribbleBall(player, ball, dt) {
  const speed = Math.hypot(player.vx, player.vy);
  const ahead = 0.55 + Math.min(1.15, speed * 0.16);
  const wantX = player.x + player.facingX * ahead;
  const wantY = player.y + player.facingY * ahead;
  const blend = Math.min(1, dt * 14);
  ball.x += (wantX - ball.x) * blend;
  ball.y += (wantY - ball.y) * blend;
  ball.z = 0;
  ball.vx = player.vx;
  ball.vy = player.vy;
  ball.vz = 0;
  ball.spin += speed * dt * 2.4;
}

/** Distance between two points, the question every module asks most. */
export function distanceBetween(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Keep a player inside the playing area plus a small run-off. */
export function clampToPitch(player, halfLength, halfWidth) {
  player.x = Math.max(-halfLength - 1.5, Math.min(halfLength + 1.5, player.x));
  player.y = Math.max(-halfWidth - 1.5, Math.min(halfWidth + 1.5, player.y));
}

export { PLAYER_RADIUS };
