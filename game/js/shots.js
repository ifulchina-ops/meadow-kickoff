// Meadow Kickoff — the screenshot scenes behind ?shot=kickoff|attack|goal|fulltime. Each one
// plays a real computer-versus-computer match forward with the game's own rules until the
// moment worth photographing arrives, so every frame is a true render of play and the same
// seed always gives the same frame.

import { STEP } from './config.js';
import { createMatch, drainEvents, PHASE_FULLTIME, PHASE_GOAL, PHASE_PLAY, stepMatch } from './match.js';

const MAX_STEPS = 60 * 60 * 8;

/** A neutral control frame for the staged demo match. */
function idleFrame() {
  return {
    moveX: 0, moveY: 0, sprint: false, passPressed: false, throughPressed: false,
    shootHeld: false, shootReleased: false, tacklePressed: false, tackleHeld: false,
    switchPressed: false, aimX: 0, aimY: 0, hasAim: false,
  };
}

/**
 * Stage the named scene and return the match state frozen at its moment, with the events
 * the shell still needs (a goal's confetti burst). Unknown names stage the kickoff scene.
 */
export function stageShot(name, seed) {
  const state = createMatch({
    seed,
    halfSeconds: 60,
    difficulty: 'pro',
    goldenGoal: true,
    humanTeamIndex: -1,
  });
  const frames = [idleFrame(), idleFrame()];
  const pendingEvents = [];
  const trail = [];
  let goalAge = -1;
  let fallback = null;

  for (let step = 0; step < MAX_STEPS; step++) {
    stepMatch(state, frames, STEP);
    const events = drainEvents(state);
    pendingEvents.push(...events);
    const ball = state.ball;
    trail.push({ x: ball.x, y: ball.y, z: ball.z });
    if (trail.length > 9) trail.shift();

    if (name === 'kickoff') {
      // Early open play around the middle: both teams shaped, ball live, clock running.
      if (state.totalElapsed > 9 && state.phase === PHASE_PLAY && Math.abs(ball.x) < 17) {
        return { state, events: pendingEvents, trail };
      }
    } else if (name === 'attack') {
      // A shot in flight, rising toward goal, trail streaming behind it.
      if (ball.isShot && ball.z > 0.7 && Math.abs(ball.x) > 17) {
        return { state, events: pendingEvents, trail };
      }
      if (ball.isShot && ball.z > 0.3 && !fallback) {
        fallback = { step, ballX: ball.x };
      }
      if (fallback && step > fallback.step + 40) {
        return { state, events: pendingEvents, trail };
      }
    } else if (name === 'goal') {
      // Just after the ball crosses the line: banner up, scorer wheeling away.
      if (state.phase === PHASE_GOAL) {
        goalAge += STEP;
        if (goalAge > 0.75) return { state, events: pendingEvents, trail };
      }
    } else if (name === 'fulltime') {
      if (state.phase === PHASE_FULLTIME) return { state, events: pendingEvents, trail };
    }
  }
  return { state, events: pendingEvents, trail };
}
