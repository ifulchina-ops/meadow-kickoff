// Meadow Kickoff — what a player does with the ball: the pass that travels to a teammate's
// run, the through ball into space, the shot that rises as it is struck harder, and the
// tackle that pokes the ball loose. match.js decides when these happen; this module makes
// each one happen well, with the errors that pressure and tired legs cause.

import {
  GOAL_HALF, HALF_LENGTH, PASS_MAX_SPEED, PASS_MIN_SPEED, SHOT_MAX_SPEED, SHOT_MIN_SPEED,
  TACKLE_LUNGE_RANGE, TACKLE_RANGE,
} from './config.js';
import { ballSpeed, strikeBall } from './ball.js';
import { canTackle, distanceBetween, startLunge } from './players.js';
import { ROLE_KEEPER } from './teams.js';

/** How open the lane from one point to another is: 1 clear, 0 blocked by the nearest foe.
 *  A shooting lane ignores the keeper: he is meant to be there, and the shot goes past him. */
export function laneOpenness(state, teamIndex, fromX, fromY, toX, toY, ignoreKeeper = false) {
  let worst = 1;
  for (const foe of state.teams[1 - teamIndex].players) {
    if (ignoreKeeper && foe.role === ROLE_KEEPER) continue;
    const t = projectOnSegment(foe.x, foe.y, fromX, fromY, toX, toY);
    if (t <= 0.05 || t >= 0.98) continue;
    const px = fromX + (toX - fromX) * t;
    const py = fromY + (toY - fromY) * t;
    const gap = distanceBetween(foe.x, foe.y, px, py);
    worst = Math.min(worst, Math.min(1, gap / 3.2));
  }
  return worst;
}

/** Where a point projects onto a segment, as a fraction along it. */
function projectOnSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSq = dx * dx + dy * dy;
  if (lengthSq === 0) return 0;
  return Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSq));
}

/** Pressure on the carrier: how close the nearest opponent is, 0 free to 1 smothered. */
export function pressureOn(state, carrier) {
  let nearest = Infinity;
  for (const foe of state.teams[1 - carrier.teamIndex].players) {
    nearest = Math.min(nearest, distanceBetween(carrier.x, carrier.y, foe.x, foe.y));
  }
  return Math.max(0, Math.min(1, (4.5 - nearest) / 3.5));
}

/**
 * Choose the teammate a pass should find: the one best aligned with the aim, in an open
 * lane, and furthest up the pitch. Returns null when every lane is shut.
 */
export function choosePassTarget(state, team, carrier, aimX, aimY) {
  const aimLength = Math.hypot(aimX - carrier.x, aimY - carrier.y) || 1;
  const aimDirX = (aimX - carrier.x) / aimLength;
  const aimDirY = (aimY - carrier.y) / aimLength;
  let best = null;
  let bestScore = -Infinity;
  for (const mate of team.players) {
    if (mate.id === carrier.id || mate.role === ROLE_KEEPER) continue;
    const dx = mate.x - carrier.x;
    const dy = mate.y - carrier.y;
    const distance = Math.hypot(dx, dy) || 1;
    const alignment = (dx / distance) * aimDirX + (dy / distance) * aimDirY;
    const lane = laneOpenness(state, carrier.teamIndex, carrier.x, carrier.y, mate.x, mate.y);
    const progress = (mate.x - carrier.x) * team.attackDirection;
    const score = alignment * 3.2 + lane * 2.4 + progress * 0.08 - distance * 0.015;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

/** Play a pass to a chosen teammate, led into their run so they meet it in stride. */
export function executePass(state, team, carrier, receiver) {
  const ball = state.ball;
  const distance = distanceBetween(carrier.x, carrier.y, receiver.x, receiver.y);
  const speed = Math.max(PASS_MIN_SPEED, Math.min(PASS_MAX_SPEED, 7 + distance * 0.85));
  const travel = distance / speed;
  const leadX = receiver.x + receiver.vx * travel * 0.85;
  const leadY = receiver.y + receiver.vy * travel * 0.85;
  strikeBall(ball, leadX, leadY, speed, 0);
  ball.releasedById = carrier.id;
  ball.releaseTimer = 0.45;
  ball.lastTouchTeam = carrier.teamIndex;
  ball.lastTouchPlayerId = carrier.id;
  ball.intendedReceiverId = receiver.id;
  ball.isShot = false;
  state.pendingPass = { fromId: carrier.id, teamIndex: carrier.teamIndex, receiverId: receiver.id };
  team.stats.passes += 1;
  state.events.push({ type: 'pass', x: ball.x, y: ball.y });
}

/**
 * Thread a through ball into the space a runner is attacking. The ball is played ahead of
 * the best-placed teammate toward the goal they attack, and they sprint onto it.
 */
export function executeThroughBall(state, team, carrier, aimX, aimY) {
  const ball = state.ball;
  const receiver = choosePassTarget(state, team, carrier, aimX, aimY);
  if (!receiver) return false;
  const spaceX = receiver.x + team.attackDirection * 7;
  const spaceY = receiver.y + (aimY - receiver.y) * 0.35;
  const distance = distanceBetween(carrier.x, carrier.y, spaceX, spaceY);
  const speed = Math.max(PASS_MIN_SPEED + 2, Math.min(PASS_MAX_SPEED + 3, 9 + distance * 0.8));
  strikeBall(ball, spaceX, spaceY, speed, 0.6);
  ball.releasedById = carrier.id;
  ball.releaseTimer = 0.45;
  ball.lastTouchTeam = carrier.teamIndex;
  ball.lastTouchPlayerId = carrier.id;
  ball.intendedReceiverId = receiver.id;
  ball.isShot = false;
  state.pendingPass = { fromId: carrier.id, teamIndex: carrier.teamIndex, receiverId: receiver.id };
  team.stats.passes += 1;
  state.events.push({ type: 'through', x: ball.x, y: ball.y });
  return true;
}

/**
 * Strike a shot. Charge sets the pace and the rise: a tapped shot stays low and placed, a
 * full-blooded one climbs and can clear the keeper — or the bar. Pressure, tired legs and
 * the shooter's finishing all bend the aim.
 */
export function executeShoot(state, team, carrier, charge, aimX, aimY) {
  const ball = state.ball;
  const goalX = team.attackDirection * HALF_LENGTH;
  const distance = distanceBetween(carrier.x, carrier.y, goalX, 0);
  const pressure = pressureOn(state, carrier);
  const staminaFactor = 0.75 + 0.25 * (carrier.stamina / 100);
  const speed = (SHOT_MIN_SPEED + (SHOT_MAX_SPEED - SHOT_MIN_SPEED) * charge) * staminaFactor;
  // The rise grows with the strike: a placed shot skims, a full one climbs toward the bar.
  const lift = 1.0 + charge * 8.5;
  const errorSpread = (0.25 + pressure * 0.9 + charge * 0.55) * (1.25 - carrier.finishing * 0.6);
  const targetY = clamp(aimY + state.rng.error(errorSpread), -GOAL_HALF - 2.6, GOAL_HALF + 2.6);
  const overBar = charge > 0.93 && state.rng.chance(0.45);
  strikeBall(ball, goalX + team.attackDirection * 2, targetY, speed, overBar ? lift + 3.4 : lift);
  ball.releasedById = carrier.id;
  ball.releaseTimer = 0.45;
  ball.lastTouchTeam = carrier.teamIndex;
  ball.lastTouchPlayerId = carrier.id;
  ball.intendedReceiverId = null;
  ball.isShot = true;
  state.keeperDiveError[1 - carrier.teamIndex] = state.rng.error(0.9 + charge * 0.6);
  state.pendingPass = null;
  state.lastShooterId = carrier.id;
  team.stats.shots += 1;
  const onTarget = Math.abs(targetY) < GOAL_HALF && !overBar && distance < 46;
  if (onTarget) team.stats.shotsOnTarget += 1;
  state.crowdExcitement = Math.min(1, state.crowdExcitement + 0.35);
  state.events.push({ type: 'shot', x: ball.x, y: ball.y, power: charge });
}

/**
 * Attempt a tackle on the carrier. A well-timed poke wins the ball when it is exposed —
 * pushed ahead at a sprint or turned away from the tackler. A lunge that misses the ball
 * and meets the carrier is a foul, which match.js whistles.
 * Returns 'won', 'loose', 'foul' or 'miss'.
 */
export function attemptTackle(state, tackler) {
  const ball = state.ball;
  if (!canTackle(tackler) || ball.ownerId === null) return 'miss';
  const carrier = state.playersById.get(ball.ownerId);
  if (!carrier || carrier.teamIndex === tackler.teamIndex) return 'miss';
  const gap = distanceBetween(tackler.x, tackler.y, carrier.x, carrier.y);
  if (gap > TACKLE_LUNGE_RANGE) return 'miss';

  const ballGap = distanceBetween(tackler.x, tackler.y, ball.x, ball.y);
  // The ball is exposed only when it sits closer to the tackler than the carrier's body:
  // pushed ahead at a sprint toward the challenge, or loose at the carrier's feet.
  const exposed = ballGap < gap - 0.25;

  startLunge(tackler, ball.x, ball.y);
  if (gap <= TACKLE_RANGE && exposed) {
    // The poke: the ball squirts loose toward the tackler's side of the challenge.
    const pokeX = ball.x + (tackler.x - carrier.x) * 0.35 + state.rng.error(0.8);
    const pokeY = ball.y + (tackler.y - carrier.y) * 0.35 + state.rng.error(0.8);
    strikeBall(ball, pokeX, pokeY, 4.5, 0);
    ball.lastTouchTeam = tackler.teamIndex;
    ball.lastTouchPlayerId = tackler.id;
    ball.intendedReceiverId = null;
    ball.isShot = false;
    state.pendingPass = null;
    carrier.stumbleTimer = 0.35;
    state.teams[tackler.teamIndex].stats.tackles += 1;
    state.events.push({ type: 'tackle', x: ball.x, y: ball.y });
    return 'loose';
  }
  if (gap <= TACKLE_RANGE) {
    // Through the carrier without the ball: sometimes a foul, sometimes the carrier
    // rides the challenge and the tackler is left on the turf.
    if (state.rng.chance(0.45)) {
      carrier.stumbleTimer = 0.7;
      state.teams[tackler.teamIndex].stats.fouls += 1;
      state.events.push({ type: 'foul', x: carrier.x, y: carrier.y });
      return 'foul';
    }
    tackler.stumbleTimer = 0.4;
    return 'miss';
  }
  return 'miss';
}

/** Clamp a number into a range. */
function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export { ballSpeed };
