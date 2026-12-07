// Meadow Kickoff — shared constants: pitch geometry in metres, ball and player physics,
// match timing, and the canvas layout the renderers draw into. Every other module reads
// these numbers from here so the simulation and the picture always agree.

export const CANVAS_WIDTH = 1280;
export const CANVAS_HEIGHT = 720;

// The pitch is a 5-a-side meadow pitch, 68 m by 44 m. World coordinates are metres with the
// origin at the centre spot: x runs goal to goal (-34..34), y runs touchline to touchline.
export const PITCH_LENGTH = 68;
export const PITCH_WIDTH = 44;
export const HALF_LENGTH = PITCH_LENGTH / 2;
export const HALF_WIDTH = PITCH_WIDTH / 2;
export const GOAL_WIDTH = 6;
export const GOAL_HALF = GOAL_WIDTH / 2;
export const GOAL_DEPTH = 2.2;
export const CROSSBAR_HEIGHT = 2.2;
export const PENALTY_BOX_DEPTH = 11;
export const PENALTY_BOX_HALF_WIDTH = 13;
export const SIX_YARD_DEPTH = 4;
export const SIX_YARD_HALF_WIDTH = 7;
export const PENALTY_SPOT_DISTANCE = 8;
export const CENTRE_CIRCLE_RADIUS = 7;
export const CORNER_ARC_RADIUS = 1;

// Canvas layout: a scoreboard strip on top, crowd bands above and below the pitch, and the
// pitch itself drawn at one uniform scale so circles stay circles.
export const SCOREBOARD_HEIGHT = 54;
export const PITCH_PIXEL_WIDTH = 902;
export const PITCH_PIXEL_HEIGHT = 584;
export const PITCH_ORIGIN_X = (CANVAS_WIDTH - PITCH_PIXEL_WIDTH) / 2;
export const PITCH_ORIGIN_Y = 100;
export const METRE = PITCH_PIXEL_WIDTH / PITCH_LENGTH;

/** Convert a world x in metres to a canvas pixel x. */
export function worldToPixelX(x) {
  return PITCH_ORIGIN_X + (x + HALF_LENGTH) * METRE;
}

/** Convert a world y in metres to a canvas pixel y. */
export function worldToPixelY(y) {
  return PITCH_ORIGIN_Y + (y + HALF_WIDTH) * METRE;
}

/** Convert a canvas pixel x back to a world x in metres (mouse aiming). */
export function pixelToWorldX(px) {
  return (px - PITCH_ORIGIN_X) / METRE - HALF_LENGTH;
}

/** Convert a canvas pixel y back to a world y in metres (mouse aiming). */
export function pixelToWorldY(py) {
  return (py - PITCH_ORIGIN_Y) / METRE - HALF_WIDTH;
}

// Simulation runs on a fixed step so a seeded match replays identically in the browser and
// in the headless tests.
export const STEP = 1 / 60;
export const GRAVITY = 22;

// Ball physics: rolling friction, bounce off the posts, and the speeds a pass and a shot use.
export const BALL_RADIUS = 0.32;
export const BALL_FRICTION = 0.62;
export const BALL_BOUNCE = 0.55;
export const BALL_STOP_SPEED = 0.25;
export const PASS_MIN_SPEED = 9;
export const PASS_MAX_SPEED = 21;
export const SHOT_MIN_SPEED = 17;
export const SHOT_MAX_SPEED = 37;
export const CONTROL_RADIUS = 0.95;
export const CONTROL_MAX_SPEED = 13.5;
export const CONTROL_MAX_HEIGHT = 1.15;

// Player movement: jog and sprint speeds, acceleration, and how stamina drains and returns.
export const PLAYER_RADIUS = 0.55;
export const JOG_SPEED = 4.9;
export const SPRINT_SPEED = 7.6;
export const PLAYER_ACCEL = 26;
export const STAMINA_DRAIN = 17;
export const STAMINA_REGEN_JOG = 5;
export const STAMINA_REGEN_IDLE = 11;
export const TACKLE_RANGE = 1.7;
export const TACKLE_LUNGE_RANGE = 2.5;
export const TACKLE_COOLDOWN = 0.9;

// Match timing: two halves of real seconds, shown on the clock as 45 football minutes each.
export const HALF_SECONDS_CHOICES = [45, 60, 90];
export const DEFAULT_HALF_SECONDS = 60;
export const GOAL_CELEBRATION_SECONDS = 3.2;
export const RESTART_PAUSE_SECONDS = 1.1;
export const KICKOFF_PAUSE_SECONDS = 1.4;

// Difficulty tunes the computer team: how fast it thinks, presses, shoots and keeps goal.
export const DIFFICULTIES = {
  casual: { label: 'Casual', thinkEvery: 0.22, pressSpeed: 0.86, shotError: 0.16, keeperReaction: 0.45, tackleError: 0.4 },
  pro: { label: 'Pro', thinkEvery: 0.14, pressSpeed: 0.97, shotError: 0.09, keeperReaction: 0.32, tackleError: 0.24 },
  legend: { label: 'Legend', thinkEvery: 0.09, pressSpeed: 1.05, shotError: 0.045, keeperReaction: 0.22, tackleError: 0.12 },
};
export const DEFAULT_DIFFICULTY = 'pro';
