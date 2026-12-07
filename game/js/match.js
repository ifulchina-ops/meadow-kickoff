// Meadow Kickoff — the match itself: kickoffs, open play, goals and celebrations, throw-ins,
// corners, goal kicks, free kicks and penalties, half-time with sides swapped, golden goal,
// and full time with the result. It steps the ball and the players, spends the computer's
// plans from ai.js, executes the human's controls, and keeps the score, clock and stats.

import {
  CONTROL_MAX_HEIGHT, CONTROL_MAX_SPEED, CONTROL_RADIUS, DIFFICULTIES,
  GOAL_CELEBRATION_SECONDS, HALF_LENGTH, HALF_WIDTH, KICKOFF_PAUSE_SECONDS,
  PENALTY_BOX_DEPTH, PENALTY_BOX_HALF_WIDTH, PENALTY_SPOT_DISTANCE, RESTART_PAUSE_SECONDS,
  STEP,
} from './config.js';
import {
  attemptTackle, choosePassTarget, executePass, executeShoot, executeThroughBall,
} from './actions.js';
import { kickoffPositions, nearestOutfielder, planTeam } from './ai.js';
import {
  ballSpeed, createBall, crossedGoalLine, crossedTouchline, goalMouthAt, placeBall, stepBall, strikeBall,
} from './ball.js';
import {
  clampToPitch, createPlayer, distanceBetween, drivePlayer, dribbleBall,
  movePlayerToward, placePlayer, updatePlayerBody,
} from './players.js';
import { makeRng } from './rng.js';
import { ROLE_FORWARD, ROLE_KEEPER, ROLE_MIDFIELDER, TEAMS } from './teams.js';

export const PHASE_KICKOFF = 'kickoff';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_RESTART = 'restart';
export const PHASE_PENALTY = 'penalty';
export const PHASE_HALFTIME = 'halftime';
export const PHASE_FULLTIME = 'fulltime';

const RESTART_LABELS = {
  throwin: 'Throw-in',
  corner: 'Corner',
  goalkick: 'Goal kick',
  freekick: 'Free kick',
  keeperBall: 'Keeper ball',
};

/** Fresh stats line for one team. */
function freshStats() {
  return { shots: 0, shotsOnTarget: 0, passes: 0, passesCompleted: 0, tackles: 0, fouls: 0, possession: 0 };
}

/**
 * Build a match ready for its first kickoff. settings: seed, halfSeconds, difficulty key,
 * goldenGoal, and humanTeamIndex (0 for the Foxes, -1 for a computer-versus-computer demo).
 */
export function createMatch(settings) {
  const teams = TEAMS.map((data, index) => ({
    index,
    data,
    attackDirection: index === 0 ? 1 : -1,
    score: 0,
    players: data.players.map((slotData) => createPlayer(data, slotData, index)),
    activeIndex: 4,
    stats: freshStats(),
  }));
  const playersById = new Map();
  for (const team of teams) for (const player of team.players) playersById.set(player.id, player);

  const state = {
    rng: makeRng(settings.seed),
    settings,
    difficulty: DIFFICULTIES[settings.difficulty] ?? DIFFICULTIES.pro,
    teams,
    playersById,
    ball: createBall(),
    phase: PHASE_KICKOFF,
    phaseTimer: 0,
    half: 1,
    elapsed: 0,
    totalElapsed: 0,
    events: [],
    banner: { text: '', sub: '', timer: 0 },
    restart: null,
    pendingPass: null,
    lastShooterId: null,
    lastScorerId: null,
    shootCharge: [0, 0],
    aiThink: [0, 0],
    keeperReact: [0, 0],
    keeperDiveError: [0, 0],
    possessionSince: 0,
    switchTimer: 0,
    crowdExcitement: 0.25,
    kickoffTeam: 0,
    result: null,
  };
  beginKickoff(state, 0, true);
  return state;
}

/** The player currently holding the ball, or null while it is loose. */
export function carrierOf(state) {
  return state.ball.ownerId ? state.playersById.get(state.ball.ownerId) : null;
}

/** The human's controlled player (never the keeper, who always plays himself). */
export function activePlayerOf(state, teamIndex) {
  return state.teams[teamIndex].players[state.teams[teamIndex].activeIndex];
}

/** Match clock as football minutes:seconds, 45 minutes mapped onto each half. */
export function matchClockText(state) {
  if (state.half === 3) {
    const extra = Math.floor(state.elapsed);
    return `90:${String(Math.min(59, extra)).padStart(2, '0')}`;
  }
  const halfMinutes = 45;
  const inHalf = Math.min(1, state.elapsed / state.settings.halfSeconds) * halfMinutes;
  const totalMinutes = (state.half - 1) * halfMinutes + inHalf;
  const minutes = Math.floor(totalMinutes);
  const seconds = Math.floor((totalMinutes - minutes) * 60);
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/** Show a banner line over the pitch for a few seconds. */
function showBanner(state, text, sub, seconds) {
  state.banner = { text, sub, timer: seconds };
}

/** Set up a kickoff: shapes reset, the taking team's forward on the ball at the centre. */
export function beginKickoff(state, teamIndex, opening = false) {
  state.phase = PHASE_KICKOFF;
  state.phaseTimer = KICKOFF_PAUSE_SECONDS;
  state.kickoffTeam = teamIndex;
  state.restart = null;
  state.pendingPass = null;
  placeBall(state.ball, 0, 0);
  state.ball.lastTouchTeam = teamIndex;
  for (const team of state.teams) {
    const positions = kickoffPositions(state, team, team.index === teamIndex);
    for (const player of team.players) {
      const spot = positions.get(player.id);
      placePlayer(player, spot.x, spot.y, team.attackDirection);
    }
  }
  const taker = state.teams[teamIndex].players.find((p) => p.role === ROLE_FORWARD);
  state.ball.ownerId = taker.id;
  state.possessionSince = state.totalElapsed;
  state.ball.lastTouchPlayerId = taker.id;
  state.teams[teamIndex].activeIndex = state.teams[teamIndex].players.indexOf(taker);
  showBanner(
    state,
    opening ? 'Kick off' : 'Kick off',
    `${state.teams[teamIndex].data.name} to restart`,
    KICKOFF_PAUSE_SECONDS,
  );
  state.events.push({ type: 'whistle', count: 1 });
}

/** Set up a restart: ball placed, taker chosen, opponents ushered back. */
function beginRestart(state, kind, teamIndex, x, y) {
  const team = state.teams[teamIndex];
  state.phase = PHASE_RESTART;
  state.phaseTimer = kind === 'keeperBall' ? 0.9 : RESTART_PAUSE_SECONDS;
  placeBall(state.ball, x, y);
  let taker;
  if (kind === 'goalkick' || kind === 'keeperBall') {
    taker = team.players[0];
  } else if (kind === 'corner') {
    taker = team.players.find((p) => p.role === ROLE_MIDFIELDER);
  } else {
    taker = nearestOutfielder(team, x, y);
  }
  state.ball.ownerId = taker.id;
  state.possessionSince = state.totalElapsed;
  state.ball.lastTouchTeam = teamIndex;
  state.ball.lastTouchPlayerId = taker.id;
  state.restart = { kind, teamIndex, x, y, takerId: taker.id };
  team.activeIndex = team.players.indexOf(taker);
  showBanner(state, RESTART_LABELS[kind], team.data.name, RESTART_PAUSE_SECONDS);
  if (kind === 'freekick') state.events.push({ type: 'whistle', count: 1 });
}

/** Set up a penalty: ball on the spot, shooter over it, keeper on the line. */
function beginPenalty(state, teamIndex, foulSpot) {
  const team = state.teams[teamIndex];
  const goalX = team.attackDirection * HALF_LENGTH;
  const spotX = goalX - team.attackDirection * PENALTY_SPOT_DISTANCE;
  state.phase = PHASE_PENALTY;
  state.phaseTimer = 1.6;
  placeBall(state.ball, spotX, 0);
  const shooter = team.players.find((p) => p.role === ROLE_FORWARD);
  placePlayer(shooter, spotX - team.attackDirection * 1.6, 0.4, team.attackDirection);
  state.ball.ownerId = shooter.id;
  state.ball.lastTouchTeam = teamIndex;
  state.ball.lastTouchPlayerId = shooter.id;
  const keeper = state.teams[1 - teamIndex].players[0];
  placePlayer(keeper, goalX - team.attackDirection * 0.5, 0, -team.attackDirection);
  state.restart = { kind: 'penalty', teamIndex, x: spotX, y: 0, takerId: shooter.id, struck: false, keeperGuess: 0 };
  team.activeIndex = team.players.indexOf(shooter);
  showBanner(state, 'Penalty!', `${team.data.name} — ${shooter.name} to take it`, 2.2);
  state.events.push({ type: 'whistle', count: 1 });
  void foulSpot;
}

/** A goal: score it, celebrate it, then kick off again (or end a golden-goal match). */
function registerGoal(state, side) {
  const scoringTeam = state.teams.find((t) => t.attackDirection === side);
  const scorer = state.playersById.get(state.lastShooterId)
    ?? state.playersById.get(state.ball.lastTouchPlayerId);
  scoringTeam.score += 1;
  state.lastScorerId = scorer ? scorer.id : null;
  state.ball.inNet = true;
  state.ball.ownerId = null;
  state.phase = PHASE_GOAL;
  state.phaseTimer = GOAL_CELEBRATION_SECONDS;
  state.crowdExcitement = 1;
  if (scorer) scorer.celebrateTimer = GOAL_CELEBRATION_SECONDS;
  const minute = matchClockText(state).slice(0, 2);
  showBanner(
    state,
    'GOAL!',
    scorer ? `${scorer.name} scores for ${scoringTeam.data.name} · ${minute}'` : scoringTeam.data.name,
    GOAL_CELEBRATION_SECONDS,
  );
  state.events.push({ type: 'goal', x: state.ball.x, y: state.ball.y, teamIndex: scoringTeam.index });
  state.events.push({ type: 'whistle', count: 1 });
}

/** End the match and settle the result line. */
function finishMatch(state) {
  state.phase = PHASE_FULLTIME;
  const [a, b] = state.teams;
  if (a.score === b.score) {
    state.result = { winnerIndex: null, text: `Honours even, ${a.score}–${b.score}` };
  } else {
    const winner = a.score > b.score ? a : b;
    state.result = { winnerIndex: winner.index, text: `${winner.data.name} win ${a.score}–${b.score}` };
  }
  showBanner(state, 'Full time', state.result.text, 999);
  state.events.push({ type: 'whistle', count: 3 });
}

/** Half-time: swap ends, breathe, and kick off the second half. */
function beginHalftime(state) {
  state.phase = PHASE_HALFTIME;
  state.phaseTimer = 3.6;
  const [a, b] = state.teams;
  showBanner(state, 'Half time', `${a.data.short} ${a.score} — ${b.score} ${b.data.short}`, 3.6);
  state.events.push({ type: 'whistle', count: 2 });
}

function startSecondHalf(state) {
  for (const team of state.teams) {
    team.attackDirection = -team.attackDirection;
    for (const player of team.players) {
      player.stamina = Math.min(100, player.stamina + 30);
    }
  }
  state.half = 2;
  state.elapsed = 0;
  beginKickoff(state, 1);
}

/** Keep overlapping players from sharing a spot: a gentle separation each step. */
function separatePlayers(state) {
  const all = [...state.teams[0].players, ...state.teams[1].players];
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      const a = all[i];
      const b = all[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const distance = Math.hypot(dx, dy);
      const minDistance = 0.85;
      if (distance > 0 && distance < minDistance) {
        const push = ((minDistance - distance) / distance) * 0.5;
        a.x -= dx * push;
        a.y -= dy * push;
        b.x += dx * push;
        b.y += dy * push;
      }
    }
  }
}

/** Move every player one step toward the target their plan or their human chose. */
function movePlayers(state, controls, dt) {
  const humanTeam = state.settings.humanTeamIndex;
  for (const team of state.teams) {
    const isHuman = team.index === humanTeam;
    const frame = controls[team.index];
    const plan = state.plans[team.index];
    for (const player of team.players) {
      const isActive = isHuman && team.players[team.activeIndex].id === player.id;
      if (isActive && state.phase === PHASE_PLAY) {
        const receiving = state.ball.intendedReceiverId === player.id && state.ball.ownerId === null;
        const steering = Math.hypot(frame.moveX, frame.moveY) > 0.3;
        if (receiving && !steering) {
          const target = plan.targets.get(player.id);
          if (target) movePlayerToward(player, target.x, target.y, true, dt);
        } else {
          drivePlayer(player, frame.moveX, frame.moveY, frame.sprint, dt);
        }
      } else {
        const target = plan.targets.get(player.id);
        if (target) movePlayerToward(player, target.x, target.y, target.sprint, dt);
      }
      updatePlayerBody(player, dt);
      clampToPitch(player, HALF_LENGTH, HALF_WIDTH);
    }
  }
  separatePlayers(state);
}

/** Give the ball to a player who has won it, crediting a completed pass on the way. */
function gainPossession(state, player) {
  const ball = state.ball;
  ball.ownerId = player.id;
  state.possessionSince = state.totalElapsed;
  ball.lastTouchTeam = player.teamIndex;
  ball.lastTouchPlayerId = player.id;
  ball.intendedReceiverId = null;
  ball.isShot = false;
  ball.z = 0;
  ball.vz = 0;
  if (state.pendingPass && state.pendingPass.teamIndex === player.teamIndex
    && state.pendingPass.fromId !== player.id) {
    state.teams[player.teamIndex].stats.passesCompleted += 1;
  }
  state.pendingPass = null;
  const team = state.teams[player.teamIndex];
  if (player.role !== ROLE_KEEPER) {
    team.activeIndex = team.players.indexOf(player);
  }
}

/**
 * Loose-ball contact: control it, block it, catch it, or parry it. A keeper's reach grows
 * while diving; a cross met in the air by its runner becomes a first-time volley.
 */
function resolveBallContact(state) {
  const ball = state.ball;
  if (ball.ownerId !== null) return;
  const speed = ballSpeed(ball);
  const candidates = [...state.teams[0].players, ...state.teams[1].players]
    .map((player) => ({ player, gap: distanceBetween(player.x, player.y, ball.x, ball.y) }))
    .sort((a, b) => a.gap - b.gap);

  for (const { player, gap } of candidates) {
    if (player.id === ball.releasedById && ball.releaseTimer > 0) continue;
    const isKeeper = player.role === ROLE_KEEPER;
    const reach = CONTROL_RADIUS + (isKeeper ? 0.35 + (player.diveTimer > 0 ? 0.4 : 0) : 0);
    if (gap > reach) continue;

    if (isKeeper) {
      if (ball.z > 2.35) continue;
      const team = state.teams[player.teamIndex];
      if (speed <= 16.5) {
        gainPossession(state, player);
        state.events.push({ type: 'catch', x: ball.x, y: ball.y });
        beginRestart(state, 'keeperBall', player.teamIndex, ball.x, ball.y);
        return;
      }
      // Parry: push the shot wide of the goal and away from danger.
      const awayY = ball.y >= 0 ? 1 : -1;
      strikeBall(ball, ball.x + team.attackDirection * 4, ball.y + awayY * 9, speed * 0.34, 1.2);
      ball.releasedById = player.id;
      ball.releaseTimer = 0.55;
      ball.lastTouchTeam = player.teamIndex;
      ball.lastTouchPlayerId = player.id;
      ball.isShot = false;
      state.pendingPass = null;
      state.crowdExcitement = Math.min(1, state.crowdExcitement + 0.3);
      state.events.push({ type: 'save', x: ball.x, y: ball.y });
      return;
    }

    if (ball.z > CONTROL_MAX_HEIGHT + 0.5) continue;
    const intended = ball.intendedReceiverId === player.id;
    const controlLimit = CONTROL_MAX_SPEED + (intended ? 6 : 0);
    if (ball.z <= CONTROL_MAX_HEIGHT && speed <= controlLimit) {
      if (ball.isCross && intended && ball.z > 0.35) {
        ball.isCross = false;
        gainPossession(state, player);
        executeShoot(state, state.teams[player.teamIndex], player, 0.52, player.x, ball.y);
        return;
      }
      ball.isCross = false;
      gainPossession(state, player);
      return;
    }
    // Too hot to control: it cannons off the player and stays live.
    ball.vx = -ball.vx * 0.22 + state.rng.error(2.2);
    ball.vy = -ball.vy * 0.22 + state.rng.error(2.2);
    ball.releasedById = player.id;
    ball.releaseTimer = 0.3;
    ball.lastTouchTeam = player.teamIndex;
    ball.lastTouchPlayerId = player.id;
    ball.isShot = false;
    state.pendingPass = null;
    state.events.push({ type: 'block', x: ball.x, y: ball.y });
    return;
  }
}

/** After the ball moves in open play: goals, restarts, and the clock. */
function resolveOpenPlay(state, dt) {
  const ball = state.ball;
  const mouth = goalMouthAt(ball);
  if (mouth !== 0 && ball.ownerId === null) {
    registerGoal(state, mouth);
    return;
  }
  if (ball.ownerId === null && crossedTouchline(ball)) {
    const teamIndex = ball.lastTouchTeam === null ? 0 : 1 - ball.lastTouchTeam;
    beginRestart(state, 'throwin', teamIndex, ball.x, Math.sign(ball.y) * (HALF_WIDTH - 0.4));
    return;
  }
  if (ball.ownerId === null && crossedGoalLine(ball)) {
    const side = Math.sign(ball.x);
    const defending = state.teams.find((t) => t.attackDirection === -side);
    const attacking = state.teams.find((t) => t.attackDirection === side);
    if (ball.lastTouchTeam === defending.index) {
      beginRestart(state, 'corner', attacking.index, side * (HALF_LENGTH - 0.6), Math.sign(ball.y || 1) * (HALF_WIDTH - 0.6));
    } else {
      beginRestart(state, 'goalkick', defending.index, -defending.attackDirection * (HALF_LENGTH - 4), 0);
    }
    return;
  }
  state.elapsed += dt;
  const holder = carrierOf(state);
  const possessionTeam = holder ? holder.teamIndex : (ball.lastTouchTeam ?? 0);
  state.teams[possessionTeam].stats.possession += dt;
  if (state.elapsed >= state.settings.halfSeconds) {
    if (state.half === 1) {
      beginHalftime(state);
    } else if (state.half === 2 && state.teams[0].score === state.teams[1].score && state.settings.goldenGoal) {
      state.half = 3;
      state.elapsed = 0;
      showBanner(state, 'Golden goal', 'Next goal wins the match', 2.4);
      beginKickoff(state, state.rng.int(0, 1));
    } else {
      finishMatch(state);
    }
  }
}

/** Execute the restart once its pause ends: throw, cross, distribution, or a free kick. */
function executeRestart(state, controls) {
  const restart = state.restart;
  const team = state.teams[restart.teamIndex];
  const taker = state.playersById.get(restart.takerId);
  const isHuman = restart.teamIndex === state.settings.humanTeamIndex;
  const frame = controls[restart.teamIndex];
  const ball = state.ball;

  if (restart.kind === 'corner') {
    const goalX = team.attackDirection * HALF_LENGTH;
    const target = team.players.find((p) => p.role === ROLE_FORWARD);
    strikeBall(ball, goalX - team.attackDirection * 6.5, target.y * 0.5, 15.5, 3.4);
    ball.releasedById = taker.id;
    ball.releaseTimer = 0.45;
    ball.ownerId = null;
    ball.lastTouchTeam = team.index;
    ball.lastTouchPlayerId = taker.id;
    ball.intendedReceiverId = target.id;
    ball.isCross = true;
    ball.isShot = false;
    team.stats.passes += 1;
    state.pendingPass = { fromId: taker.id, teamIndex: team.index, receiverId: target.id };
    state.events.push({ type: 'cross', x: ball.x, y: ball.y });
  } else if (restart.kind === 'freekick') {
    const goalX = team.attackDirection * HALF_LENGTH;
    const distance = distanceBetween(ball.x, ball.y, goalX, 0);
    if (isHuman && frame.shootReleased) {
      executeShoot(state, team, taker, Math.max(0.3, state.shootCharge[team.index]), goalX, frame.aimY);
    } else if (!isHuman && distance < 24 && state.rng.chance(0.65)) {
      executeShoot(state, team, taker, 0.55 + state.rng.range(0, 0.25), goalX, state.rng.error(1.6));
    } else {
      const receiver = choosePassTarget(state, team, taker, goalX, 0)
        ?? team.players.find((p) => p.role === ROLE_MIDFIELDER);
      executePass(state, team, taker, receiver);
    }
  } else {
    // Throw-in, goal kick and keeper distribution all find a teammate in space.
    const receiver = choosePassTarget(state, team, taker, team.attackDirection * HALF_LENGTH, 0)
      ?? team.players.find((p) => p.role === ROLE_MIDFIELDER);
    executePass(state, team, taker, receiver);
  }
  state.shootCharge[team.index] = 0;
  state.restart = null;
  state.phase = PHASE_PLAY;
}

/** Strike the penalty once its pause ends; the keeper commits to a guess. */
function executePenalty(state, controls) {
  const restart = state.restart;
  const team = state.teams[restart.teamIndex];
  const shooter = state.playersById.get(restart.takerId);
  const keeper = state.teams[1 - restart.teamIndex].players[0];
  const isHuman = restart.teamIndex === state.settings.humanTeamIndex;
  const frame = controls[restart.teamIndex];
  const goalX = team.attackDirection * HALF_LENGTH;

  let aimY;
  if (isHuman && frame.hasAim) {
    aimY = frame.aimY;
  } else if (isHuman) {
    aimY = (state.rng.chance(0.5) ? -1 : 1) * 2.1;
  } else {
    aimY = (state.rng.chance(0.5) ? -1 : 1) * (2.2 + state.rng.error(0.5));
  }
  const keeperReadsIt = state.rng.chance(0.42);
  restart.keeperGuess = keeperReadsIt ? Math.sign(aimY) : -Math.sign(aimY);
  keeper.diveTimer = 0.6;
  keeper.diveY = restart.keeperGuess * 2.4;
  keeper.diveX = goalX - team.attackDirection * 0.6;
  executeShoot(state, team, shooter, 0.58, goalX, aimY);
  state.keeperReact[1 - restart.teamIndex] = 0.05;
  restart.struck = true;
  state.phase = PHASE_PLAY;
  state.restart = null;
}

/** Human carrier actions in open play: pass, through ball, and the charged shot. */
function applyHumanCarrierActions(state, controls) {
  const humanTeam = state.settings.humanTeamIndex;
  if (humanTeam < 0 || state.phase !== PHASE_PLAY) return;
  const team = state.teams[humanTeam];
  const frame = controls[humanTeam];
  const active = activePlayerOf(state, humanTeam);
  const carrier = carrierOf(state);

  if (frame.switchPressed) {
    const sorted = team.players
      .filter((p) => p.role !== ROLE_KEEPER)
      .sort((a, b) => distanceBetween(a.x, a.y, state.ball.x, state.ball.y)
        - distanceBetween(b.x, b.y, state.ball.x, state.ball.y));
    const current = sorted.findIndex((p) => p.id === active.id);
    const next = sorted[(current + 1) % sorted.length];
    team.activeIndex = team.players.indexOf(next);
  }

  if (carrier && carrier.teamIndex === humanTeam) {
    const goalX = team.attackDirection * HALF_LENGTH;
    const aimX = frame.hasAim ? frame.aimX : carrier.x + carrier.facingX * 10;
    const aimY = frame.hasAim ? frame.aimY : carrier.y + carrier.facingY * 10;
    if (frame.passPressed) {
      const receiver = choosePassTarget(state, team, carrier, aimX, aimY);
      if (receiver) executePass(state, team, carrier, receiver);
    } else if (frame.throughPressed) {
      executeThroughBall(state, team, carrier, aimX, aimY);
    }
    if (frame.shootHeld) {
      state.shootCharge[humanTeam] = Math.min(1, state.shootCharge[humanTeam] + STEP / 0.85);
    }
    if (frame.shootReleased && state.shootCharge[humanTeam] > 0.04) {
      executeShoot(state, team, carrier, state.shootCharge[humanTeam], goalX, frame.hasAim ? frame.aimY : carrier.y * 0.4);
      state.keeperReact[1 - humanTeam] = state.difficulty.keeperReaction;
      state.shootCharge[humanTeam] = 0;
    }
  } else {
    state.shootCharge[humanTeam] = 0;
  }
}

/** Tackles from both sides, after every carrier has had their moment to play the ball. */
function applyTackles(state, controls) {
  const humanTeam = state.settings.humanTeamIndex;
  if (humanTeam >= 0 && state.phase === PHASE_PLAY) {
    const frame = controls[humanTeam];
    const carrier = carrierOf(state);
    if (frame.tacklePressed && carrier && carrier.teamIndex !== humanTeam) {
      const active = activePlayerOf(state, humanTeam);
      const outcome = attemptTackle(state, active);
      if (outcome === 'foul') handleFoul(state, active, carrier);
    }
  }
  if (state.phase !== PHASE_PLAY) return;
  for (const team of state.teams) {
    const plan = state.plans[team.index];
    if (plan.tacklerId) {
      const tackler = state.playersById.get(plan.tacklerId);
      const carrier = carrierOf(state);
      if (tackler && carrier && carrier.teamIndex !== team.index) {
        const outcome = attemptTackle(state, tackler);
        if (outcome === 'foul') handleFoul(state, tackler, carrier);
        if (state.phase !== PHASE_PLAY) return;
      }
    }
  }
}

/** A foul: a free kick where it happened, or a penalty when it happened in the box. */
function handleFoul(state, fouler, victim) {
  const foulingTeam = state.teams[fouler.teamIndex];
  const goalX = -foulingTeam.attackDirection * HALF_LENGTH;
  const inBox = Math.abs(victim.x - goalX) < PENALTY_BOX_DEPTH
    && Math.abs(victim.y) < PENALTY_BOX_HALF_WIDTH;
  if (inBox) {
    beginPenalty(state, victim.teamIndex, { x: victim.x, y: victim.y });
  } else {
    beginRestart(state, 'freekick', victim.teamIndex, victim.x, victim.y);
  }
}

/** Computer carrier actions from the plans, in open play. Tackles run separately, after. */
function applyComputerCarrierActions(state) {
  const humanTeam = state.settings.humanTeamIndex;
  for (const team of state.teams) {
    const plan = state.plans[team.index];
    if (plan.carrierAction && team.index !== humanTeam) {
      const carrier = carrierOf(state);
      if (carrier && carrier.teamIndex === team.index) {
        const action = plan.carrierAction;
        if (action.type === 'pass') {
          const receiver = state.playersById.get(action.receiverId);
          if (receiver) executePass(state, team, carrier, receiver);
        } else if (action.type === 'through') {
          executeThroughBall(state, team, carrier, action.aimX, action.aimY);
        } else if (action.type === 'shoot') {
          executeShoot(state, team, carrier, action.charge, action.aimX, action.aimY);
          state.keeperReact[1 - team.index] = state.difficulty.keeperReaction;
        }
      }
    }
  }
}

/** Restart-phase movement: the ball sits on its spot, the taker stands over it facing play. */
function moveForRestart(state, dt) {
  const restart = state.restart;
  const ball = state.ball;
  ball.x = restart.x;
  ball.y = restart.y;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  for (const team of state.teams) {
    for (const player of team.players) {
      if (player.id === restart.takerId) {
        movePlayerToward(player, restart.x - team.attackDirection * 0.85, restart.y, false, dt);
        player.facingX = team.attackDirection;
        player.facingY = 0;
      } else if (player.role === ROLE_KEEPER) {
        const goalX = -team.attackDirection * HALF_LENGTH;
        movePlayerToward(player, goalX + team.attackDirection * 1.6, state.ball.y * 0.3, false, dt);
      } else {
        const anchorX = team.attackDirection * player.anchorX;
        let targetX = anchorX * 0.7 + state.ball.x * 0.3;
        let targetY = player.anchorY * 0.7 + state.ball.y * 0.3;
        const gap = distanceBetween(player.x, player.y, state.ball.x, state.ball.y);
        if (team.index !== restart.teamIndex && gap < 4.5) {
          targetX = player.x + (player.x - state.ball.x) * 0.6;
          targetY = player.y + (player.y - state.ball.y) * 0.6;
        }
        movePlayerToward(player, targetX, targetY, gap > 7, dt);
      }
      updatePlayerBody(player, dt);
      clampToPitch(player, HALF_LENGTH, HALF_WIDTH);
    }
  }
  separatePlayers(state);
}

/** Goal-phase movement: the scorer wheels away, teammates converge, the rest reset. */
function moveForGoal(state, dt) {
  const scorer = state.lastScorerId ? state.playersById.get(state.lastScorerId) : null;
  for (const team of state.teams) {
    for (const player of team.players) {
      if (scorer && player.id === scorer.id) {
        const cornerX = team.attackDirection * (HALF_LENGTH - 3);
        const cornerY = Math.sign(player.y || 1) * (HALF_WIDTH - 3);
        movePlayerToward(player, cornerX, cornerY, true, dt);
      } else if (scorer && player.teamIndex === scorer.teamIndex && player.role !== ROLE_KEEPER) {
        movePlayerToward(player, scorer.x, scorer.y, true, dt);
      } else {
        movePlayerToward(player, team.attackDirection * player.anchorX * 0.6, player.anchorY * 0.6, false, dt);
      }
      updatePlayerBody(player, dt);
      clampToPitch(player, HALF_LENGTH, HALF_WIDTH);
    }
  }
  separatePlayers(state);
}

/**
 * Advance the whole match one fixed step. controls holds one frame per team; the computer
 * teams ignore theirs. Events accumulate in state.events for the shell to sound and show.
 */
export function stepMatch(state, controls, dt = STEP) {
  state.totalElapsed += dt;
  state.banner.timer = Math.max(0, state.banner.timer - dt);
  state.crowdExcitement = Math.max(0.18, state.crowdExcitement - dt * 0.12);
  for (let i = 0; i < 2; i++) {
    state.keeperReact[i] = Math.max(0, state.keeperReact[i] - dt);
    state.aiThink[i] -= dt;
  }
  state.ball.releaseTimer = Math.max(0, state.ball.releaseTimer - dt);

  // Plans first: every phase that moves players in open play reads them.
  state.plans = state.teams.map((team) => {
    const thinkDue = state.aiThink[team.index] <= 0;
    if (thinkDue) state.aiThink[team.index] = state.difficulty.thinkEvery;
    return planTeam(state, team.index, {
      humanControlled: team.index === state.settings.humanTeamIndex,
      pressHeld: controls[team.index]?.tackleHeld === true,
      thinkDue,
    });
  });

  switch (state.phase) {
    case PHASE_KICKOFF: {
      for (const team of state.teams) {
        const positions = kickoffPositions(state, team, team.index === state.kickoffTeam);
        for (const player of team.players) {
          const spot = positions.get(player.id);
          movePlayerToward(player, spot.x, spot.y, false, dt);
          updatePlayerBody(player, dt);
        }
      }
      const taker = carrierOf(state);
      if (taker) dribbleBall(taker, state.ball, dt);
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) {
        const team = state.teams[state.kickoffTeam];
        const midfielder = team.players.find((p) => p.role === ROLE_MIDFIELDER);
        executePass(state, team, taker, midfielder);
        state.phase = PHASE_PLAY;
      }
      break;
    }
    case PHASE_PLAY: {
      applyHumanCarrierActions(state, controls);
      applyComputerCarrierActions(state);
      applyTackles(state, controls);
      if (state.phase !== PHASE_PLAY) break;
      movePlayers(state, controls, dt);
      const carrier = carrierOf(state);
      if (carrier) {
        dribbleBall(carrier, state.ball, dt);
      } else {
        const struck = stepBall(state.ball, dt);
        if (struck) {
          state.crowdExcitement = Math.min(1, state.crowdExcitement + 0.25);
          state.events.push({ type: struck, x: state.ball.x, y: state.ball.y });
        }
        resolveBallContact(state);
      }
      if (state.phase === PHASE_PLAY) resolveOpenPlay(state, dt);
      break;
    }
    case PHASE_GOAL: {
      moveForGoal(state, dt);
      stepBall(state.ball, dt);
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) {
        if (state.half === 3) {
          finishMatch(state);
        } else {
          const conceding = state.teams.find((t) => t.attackDirection !== Math.sign(state.ball.x)).index;
          beginKickoff(state, conceding);
        }
      }
      break;
    }
    case PHASE_RESTART: {
      moveForRestart(state, dt);
      const frame = controls[state.restart.teamIndex];
      if (state.restart.kind === 'freekick' && frame?.shootHeld) {
        state.shootCharge[state.restart.teamIndex] = Math.min(1, state.shootCharge[state.restart.teamIndex] + dt / 0.85);
      }
      state.phaseTimer -= dt;
      const humanWaits = state.restart.teamIndex === state.settings.humanTeamIndex
        && state.restart.kind === 'freekick' && !frame?.shootReleased && !frame?.passPressed
        && state.phaseTimer > -2.5;
      if (state.phaseTimer <= 0 && !humanWaits) executeRestart(state, controls);
      break;
    }
    case PHASE_PENALTY: {
      moveForRestart(state, dt);
      state.phaseTimer -= dt;
      const frame = controls[state.restart.teamIndex];
      const humanWaits = state.restart.teamIndex === state.settings.humanTeamIndex
        && !frame?.shootReleased && !frame?.passPressed && state.phaseTimer > -3;
      if (state.phaseTimer <= 0 && !humanWaits) executePenalty(state, controls);
      break;
    }
    case PHASE_HALFTIME: {
      for (const team of state.teams) {
        for (const player of team.players) {
          movePlayerToward(player, team.attackDirection * player.anchorX * 0.5, player.anchorY, false, dt);
          updatePlayerBody(player, dt);
        }
      }
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) startSecondHalf(state);
      break;
    }
    case PHASE_FULLTIME: {
      for (const team of state.teams) {
        for (const player of team.players) {
          updatePlayerBody(player, dt);
        }
      }
      break;
    }
    default:
      break;
  }
  return state;
}

/** Drain the events queued since the last call (sounds and crowd cues for the shell). */
export function drainEvents(state) {
  const drained = state.events;
  state.events = [];
  return drained;
}
