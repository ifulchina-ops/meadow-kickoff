// Meadow Kickoff — the computer's football brain. It holds a team shape that slides with
// the ball, sends the nearest player to press while the rest mark goal-side, makes support
// runs into open lanes, and decides for a carrier when to dribble, pass, thread a through
// ball or shoot. The same planner moves the human's teammates, so a move can be shaped by
// passing rather than by chasing the ball.

import {
  GOAL_HALF, HALF_LENGTH, HALF_WIDTH, PENALTY_BOX_DEPTH, TACKLE_RANGE,
} from './config.js';
import { choosePassTarget, laneOpenness, pressureOn } from './actions.js';
import { distanceBetween } from './players.js';
import { ROLE_FORWARD, ROLE_KEEPER, ROLE_MIDFIELDER } from './teams.js';

/**
 * Where a player's formation anchor sits right now: mirrored for the side they defend,
 * slid up and across with the ball, and pushed higher when their team has possession.
 */
export function anchorFor(state, team, player) {
  const dir = team.attackDirection;
  const ball = state.ball;
  const hasBall = ball.ownerId !== null && state.playersById.get(ball.ownerId)?.teamIndex === team.index;
  const blockShiftX = ball.x * dir * 0.32;
  const blockShiftY = ball.y * 0.22;
  const push = hasBall ? 7 : -2.5;
  const x = dir * (player.anchorX + push) + blockShiftX * dir * 0.4 + ball.x * 0.18;
  const y = player.anchorY + blockShiftY;
  return {
    x: clamp(x, -HALF_LENGTH + 1, HALF_LENGTH - 1),
    y: clamp(y, -HALF_WIDTH + 1.5, HALF_WIDTH - 1.5),
  };
}

/** The outfield player of a team nearest to a point. */
export function nearestOutfielder(team, x, y, excludeId = null) {
  let best = null;
  let bestDistance = Infinity;
  for (const player of team.players) {
    if (player.role === ROLE_KEEPER || player.id === excludeId) continue;
    const d = distanceBetween(player.x, player.y, x, y);
    if (d < bestDistance) {
      bestDistance = d;
      best = player;
    }
  }
  return best;
}

/** Predicted intercept point for a loose ball: where it will be when the chaser arrives. */
function interceptPoint(ball, chaser) {
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed < 0.5) return { x: ball.x, y: ball.y };
  const distance = distanceBetween(chaser.x, chaser.y, ball.x, ball.y);
  const time = Math.min(1.6, distance / 7);
  return { x: ball.x + ball.vx * time * 0.7, y: ball.y + ball.vy * time * 0.7 };
}

/** Goalkeeper positioning: on the line from ball to goal, advancing as the ball nears. */
function keeperTarget(state, team, keeper) {
  const ball = state.ball;
  const goalX = -team.attackDirection * HALF_LENGTH;
  const ballDistance = distanceBetween(ball.x, ball.y, goalX, 0);
  const advance = 0.8 + clamp((34 - ballDistance) / 34, 0, 1) * 1.2;
  let targetX = goalX + team.attackDirection * advance;
  let targetY = clamp(ball.y * 0.34, -GOAL_HALF + 0.5, GOAL_HALF - 0.5);

  // A shot on its way: after the reaction beat, commit to where it crosses the line.
  const shotComing = ball.isShot && ball.ownerId === null
    && Math.sign(ball.vx) === -team.attackDirection && ballDistance < 26;
  if (shotComing && state.keeperReact[team.index] <= 0) {
    const timeToLine = Math.abs((goalX - ball.x) / (ball.vx || -team.attackDirection));
    targetY = clamp(ball.y + ball.vy * timeToLine + (state.keeperDiveError[team.index] ?? 0), -GOAL_HALF - 0.6, GOAL_HALF + 0.6);
    targetX = goalX + team.attackDirection * 0.7;
    if (Math.abs(targetY - keeper.y) > 1.1) {
      keeper.diveTimer = 0.45;
      keeper.diveX = targetX;
      keeper.diveY = targetY;
    }
  }

  // A loose ball rolling into the box belongs to the keeper when they are closest to it.
  // A shot is never "loose" for this purpose: the keeper sets for it instead of charging it.
  const looseInBox = ball.ownerId === null && !ball.isShot && Math.abs(ball.x - goalX) < PENALTY_BOX_DEPTH + 2
    && Math.abs(ball.y) < 13;
  if (looseInBox) {
    const chaser = nearestOutfielder(team, ball.x, ball.y);
    if (!chaser || distanceBetween(keeper.x, keeper.y, ball.x, ball.y) < distanceBetween(chaser.x, chaser.y, ball.x, ball.y)) {
      const point = interceptPoint(ball, keeper);
      return { x: point.x, y: point.y, sprint: true };
    }
  }
  return { x: targetX, y: targetY, sprint: shotComing && state.keeperReact[team.index] <= 0 };
}

/** Where a supporting teammate runs: an open lane, stretched wide or beyond the ball line. */
function supportTarget(state, team, player, carrier) {
  const anchor = anchorFor(state, team, player);
  const dir = team.attackDirection;
  const candidates = [
    anchor,
    { x: anchor.x + dir * 6, y: anchor.y },
    { x: anchor.x + dir * 3, y: clamp(anchor.y * 1.7, -HALF_WIDTH + 3, HALF_WIDTH - 3) },
    { x: carrier.x + dir * 8, y: clamp(carrier.y + (player.anchorY >= 0 ? 9 : -9), -HALF_WIDTH + 3, HALF_WIDTH - 3) },
  ];
  if (player.role === ROLE_FORWARD) {
    candidates.push({ x: dir * (HALF_LENGTH - 9), y: clamp(carrier.y * 0.4, -8, 8) });
  }
  let best = anchor;
  let bestScore = -Infinity;
  for (const candidate of candidates) {
    const lane = laneOpenness(state, team.index, carrier.x, carrier.y, candidate.x, candidate.y);
    const progress = (candidate.x - carrier.x) * dir;
    const room = nearestOpponentDistance(state, team.index, candidate.x, candidate.y);
    const score = lane * 3 + progress * 0.12 + Math.min(room, 8) * 0.25;
    if (score > bestScore) {
      bestScore = score;
      best = candidate;
    }
  }
  return { x: best.x, y: best.y, sprint: (best.x - player.x) * dir > 4 };
}

/** Distance from a point to the nearest opponent of a team. */
function nearestOpponentDistance(state, teamIndex, x, y) {
  let nearest = Infinity;
  for (const foe of state.teams[1 - teamIndex].players) {
    nearest = Math.min(nearest, distanceBetween(x, y, foe.x, foe.y));
  }
  return nearest;
}

/** Defensive shape: one presses, one contains goal-side, the rest mark or hold the block. */
function defensiveTargets(state, team, carrier, pressHeld) {
  const targets = new Map();
  const presser = nearestOutfielder(team, carrier.x, carrier.y);
  const goalX = -team.attackDirection * HALF_LENGTH;
  let tacklerId = null;
  for (const player of team.players) {
    if (player.role === ROLE_KEEPER) continue;
    if (presser && player.id === presser.id) {
      const gap = distanceBetween(player.x, player.y, carrier.x, carrier.y);
      const carrierSpeed = Math.hypot(carrier.vx, carrier.vy);
      // Jockey goal-side a stride away; only close right down when the carrier is
      // sprinting at goal or the human calls the press.
      const closing = pressHeld || carrierSpeed > 5.8 || gap > 3.2;
      let target;
      if (closing) {
        target = { x: carrier.x + carrier.vx * 0.18, y: carrier.y + carrier.vy * 0.18 };
      } else {
        const toGoalX = goalX - carrier.x;
        const toGoalY = 0 - carrier.y;
        const length = Math.hypot(toGoalX, toGoalY) || 1;
        target = {
          x: carrier.x + (toGoalX / length) * 1.45,
          y: carrier.y + (toGoalY / length) * 1.45,
        };
      }
      targets.set(player.id, { ...target, sprint: gap > 2.4 || pressHeld });
      const ballGap = distanceBetween(player.x, player.y, state.ball.x, state.ball.y);
      if (gap < TACKLE_RANGE + 0.1 && (carrierSpeed > 4.2 || ballGap < gap - 0.15)) tacklerId = player.id;
      continue;
    }
    // Mark the nearest opponent from the goal side, blended with the team block.
    const anchor = anchorFor(state, team, player);
    let marked = null;
    let markedDistance = Infinity;
    for (const foe of state.teams[1 - team.index].players) {
      if (foe.role === ROLE_KEEPER) continue;
      const d = distanceBetween(player.x, player.y, foe.x, foe.y);
      if (d < markedDistance) {
        markedDistance = d;
        marked = foe;
      }
    }
    if (marked && markedDistance < 13) {
      const goalSideX = marked.x + (goalX - marked.x) * 0.14;
      targets.set(player.id, {
        x: goalSideX * 0.5 + anchor.x * 0.5,
        y: marked.y * 0.5 + anchor.y * 0.5,
        sprint: markedDistance > 5,
      });
    } else {
      targets.set(player.id, { ...anchor, sprint: false });
    }
  }
  return { targets, tacklerId };
}

/**
 * The carrier's decision on a think tick: shoot when the goal is in range, pass when a lane
 * is open and pressure is coming, thread a through ball for a runner, else dribble on.
 * Returns an action for match.js to execute, or null to keep dribbling.
 */
function carrierDecision(state, team, carrier) {
  const difficulty = state.difficulty;
  const goalX = team.attackDirection * HALF_LENGTH;
  const distanceToGoal = distanceBetween(carrier.x, carrier.y, goalX, 0);
  const pressure = pressureOn(state, carrier);
  const heldFor = state.totalElapsed - (state.possessionSince ?? 0);
  if (heldFor < 0.65 && pressure < 0.85) return null;

  const keeper = state.teams[1 - team.index].players[0];
  const farCornerY = (keeper.y >= 0 ? -1 : 1) * (GOAL_HALF - 0.45);
  const shootingLane = laneOpenness(state, team.index, carrier.x, carrier.y, goalX, farCornerY, true);
  const nearestFoe = nearestOpponentDistance(state, team.index, carrier.x, carrier.y);
  const goodAngle = Math.abs(carrier.y) < 9 && distanceToGoal < 17.5;
  const closeRange = distanceToGoal < 12.5;
  if ((goodAngle && shootingLane > 0.3 && nearestFoe > 1.5) || (closeRange && shootingLane > 0.18)) {
    const aimY = farCornerY + state.rng.error(difficulty.shotError * 6);
    const charge = clamp(0.45 + distanceToGoal / 30 + state.rng.range(-0.08, 0.1), 0.25, 0.97);
    return { type: 'shoot', charge, aimX: goalX, aimY };
  }

  const receiver = choosePassTarget(state, team, carrier, goalX, carrier.y * 0.4);
  if (receiver) {
    const lane = laneOpenness(state, team.index, carrier.x, carrier.y, receiver.x, receiver.y);
    const progress = (receiver.x - carrier.x) * team.attackDirection;
    const runnerBeyond = progress > 7 && nearestOpponentDistance(state, team.index, receiver.x + team.attackDirection * 6, receiver.y) > 4;
    if (runnerBeyond && lane > 0.35 && state.rng.chance(0.55)) {
      return { type: 'through', aimX: receiver.x + team.attackDirection * 7, aimY: receiver.y };
    }
    if ((pressure > 0.55 && lane > 0.42) || (lane > 0.66 && progress > 2) || pressure > 0.88) {
      return { type: 'pass', receiverId: receiver.id };
    }
  }
  if (pressure > 0.92) {
    const anyMate = team.players.find((p) => p.id !== carrier.id && p.role !== ROLE_KEEPER);
    if (anyMate) return { type: 'pass', receiverId: anyMate.id };
  }
  return null;
}

/** Where a dribbling carrier steers: toward goal, veering away from the nearest presser. */
function dribbleTarget(state, team, carrier) {
  const goalX = team.attackDirection * HALF_LENGTH;
  let targetX = goalX;
  let targetY = clamp(carrier.y * 0.55, -9, 9);
  let nearest = null;
  let nearestDistance = Infinity;
  for (const foe of state.teams[1 - team.index].players) {
    if (foe.role === ROLE_KEEPER) continue;
    const d = distanceBetween(carrier.x, carrier.y, foe.x, foe.y);
    if (d < nearestDistance) {
      nearestDistance = d;
      nearest = foe;
    }
  }
  if (nearest && nearestDistance < 5) {
    const awayX = carrier.x - nearest.x;
    const awayY = carrier.y - nearest.y;
    const length = Math.hypot(awayX, awayY) || 1;
    // Knock the ball past the presser: beyond them and toward goal, not just away.
    targetX = carrier.x + (awayX / length) * 3 + team.attackDirection * 6;
    targetY = clamp(carrier.y + (awayY / length) * 4.5, -HALF_WIDTH + 3, HALF_WIDTH - 3);
  }
  const spaceAhead = nearestOpponentDistance(state, team.index, carrier.x + team.attackDirection * 6, carrier.y);
  return { x: targetX, y: targetY, sprint: spaceAhead > 5 && carrier.stamina > 25 };
}

/**
 * Plan one team's movement and carrier action for this step.
 * options.humanControlled: the human drives this team's active player, so the planner only
 * moves teammates and never spends the carrier's ball. options.pressHeld: the human is
 * calling a teammate press. options.thinkDue: the carrier may decide anew this step.
 */
export function planTeam(state, teamIndex, options) {
  const team = state.teams[teamIndex];
  const ball = state.ball;
  const targets = new Map();
  let carrierAction = null;
  let tacklerId = null;

  const keeper = team.players[0];
  targets.set(keeper.id, keeperTarget(state, team, keeper));

  const carrier = ball.ownerId ? state.playersById.get(ball.ownerId) : null;
  const weHaveBall = carrier && carrier.teamIndex === teamIndex;
  const theyHaveBall = carrier && carrier.teamIndex !== teamIndex;

  if (weHaveBall) {
    for (const player of team.players) {
      if (player.role === ROLE_KEEPER || player.id === carrier.id) continue;
      targets.set(player.id, supportTarget(state, team, player, carrier));
    }
    if (!options.humanControlled) {
      targets.set(carrier.id, dribbleTarget(state, team, carrier));
      if (options.thinkDue) carrierAction = carrierDecision(state, team, carrier);
    }
  } else if (theyHaveBall) {
    const defence = defensiveTargets(state, team, carrier, options.pressHeld);
    for (const [id, target] of defence.targets) targets.set(id, target);
    tacklerId = defence.tacklerId;
  } else {
    // Loose ball: the nearest outfielder hunts it, the rest recover their shape.
    const chaser = nearestOutfielder(team, ball.x, ball.y);
    for (const player of team.players) {
      if (player.role === ROLE_KEEPER) continue;
      if (chaser && player.id === chaser.id) {
        const point = interceptPoint(ball, player);
        targets.set(player.id, { ...point, sprint: true });
      } else if (ball.intendedReceiverId === player.id) {
        const point = interceptPoint(ball, player);
        targets.set(player.id, { ...point, sprint: true });
      } else {
        targets.set(player.id, { ...anchorFor(state, team, player), sprint: false });
      }
    }
  }
  return { targets, carrierAction, tacklerId };
}

/** Kickoff shape: everyone in their own half, the taking team around the centre spot. */
export function kickoffPositions(state, team, takingKickoff) {
  const positions = new Map();
  const dir = team.attackDirection;
  for (const player of team.players) {
    if (player.role === ROLE_KEEPER) {
      positions.set(player.id, { x: -dir * (HALF_LENGTH - 2.5), y: 0 });
    } else if (takingKickoff && player.role === ROLE_FORWARD) {
      positions.set(player.id, { x: -dir * 0.8, y: -0.8 });
    } else if (takingKickoff && player.role === ROLE_MIDFIELDER) {
      positions.set(player.id, { x: -dir * 3.5, y: 2.5 });
    } else {
      positions.set(player.id, {
        x: dir * player.anchorX * 0.9,
        y: player.anchorY,
      });
    }
  }
  return positions;
}

/** Clamp a number into a range. */
function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
