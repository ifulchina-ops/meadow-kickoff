// Meadow Kickoff — the shell that ties the game together: the fixed-step loop, the screens
// (menu, match, pause, full time), sound and crowd reactions to match events, and the
// screenshot scenes. The simulation itself lives in match.js and never touches the page.

import {
  burstConfetti, createCrowd, drawCrowd, updateCrowd,
} from './crowd.js';
import { CANVAS_HEIGHT, CANVAS_WIDTH, DIFFICULTIES, HALF_SECONDS_CHOICES, STEP, worldToPixelX, worldToPixelY } from './config.js';
import { createInput, controlFrame, idleFrame, tickInput, wasPressed } from './input.js';
import {
  activePlayerOf, carrierOf, createMatch, drainEvents, PHASE_FULLTIME, stepMatch,
} from './match.js';
import { drawPitch } from './render-pitch.js';
import { drawPlayersAndBall } from './render-players.js';
import {
  drawBanner, drawFulltime, drawHelp, drawMenu, drawPause, drawScoreboard, drawShotPower,
} from './render-hud.js';
import { seedFromQuery } from './rng.js';
import { stageShot } from './shots.js';
import { ensureAudio, playClick, playEvent, createAudio, setCrowdLevel, setMuted } from './audio.js';

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const input = createInput(canvas);
const audio = createAudio();
const crowd = createCrowd();

const query = new URLSearchParams(window.location.search);
const settings = {
  difficulty: 'pro',
  halfSeconds: 60,
  goldenGoal: true,
  seed: seedFromQuery(query.get('seed'), 20261208),
};

let screen = 'menu';
let match = null;
let demoMatch = null;
let buttons = [];
let ballTrail = [];
let fulltimeTimer = 0;
let clock = 0;

/** The view facts the player renderer needs: who is controlled, who carries, the aim. */
function currentView(frame) {
  if (!match) return { activePlayerId: null, carrierId: null, aim: null, humanTeamIndex: -1, ballTrail };
  const humanTeam = match.settings.humanTeamIndex;
  const carrier = carrierOf(match);
  return {
    activePlayerId: humanTeam >= 0 ? activePlayerOf(match, humanTeam).id : null,
    carrierId: carrier ? carrier.id : null,
    aim: frame && frame.hasAim ? { x: frame.aimX, y: frame.aimY } : null,
    humanTeamIndex: humanTeam,
    ballTrail,
  };
}

/** Start a match: humanTeamIndex 0 plays the Foxes, -1 watches the computers. */
function startMatch(humanTeamIndex) {
  ensureAudio(audio);
  match = createMatch({
    seed: settings.seed + Math.floor(clock * 10),
    halfSeconds: settings.halfSeconds,
    difficulty: settings.difficulty,
    goldenGoal: settings.goldenGoal,
    humanTeamIndex,
  });
  ballTrail = [];
  fulltimeTimer = 0;
  screen = 'match';
}

/** A gentle demo running behind the menu so the title screen shows the game alive. */
function ensureDemo() {
  if (!demoMatch || demoMatch.phase === PHASE_FULLTIME) {
    demoMatch = createMatch({
      seed: settings.seed,
      halfSeconds: 60,
      difficulty: 'pro',
      goldenGoal: true,
      humanTeamIndex: -1,
    });
  }
  return demoMatch;
}

/** React to match events: sounds, confetti, crowd level. */
function handleEvents(state) {
  for (const event of drainEvents(state)) {
    playEvent(audio, event);
    if (event.type === 'goal') {
      burstConfetti(crowd, worldToPixelX(event.x), worldToPixelY(event.y), 110);
    }
  }
  setCrowdLevel(audio, state.crowdExcitement);
}

/** Remember recent ball positions for the shot trail. */
function updateTrail(state) {
  const ball = state.ball;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 14 && ball.ownerId === null) {
    ballTrail.push({ x: ball.x, y: ball.y, z: ball.z });
    if (ballTrail.length > 9) ballTrail.shift();
  } else if (ballTrail.length > 0) {
    ballTrail.shift();
  }
}

/** Draw one full frame for the current screen. */
function render(frame) {
  ctx.fillStyle = '#0d2b1a';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  const state = screen === 'menu' || screen === 'help' ? ensureDemo() : match;
  if (state) {
    drawPitch(ctx, state.ball);
    drawCrowd(ctx, crowd, state.crowdExcitement, clock);
    drawPlayersAndBall(ctx, state, screen === 'match' || screen === 'paused' ? currentView(frame) : { activePlayerId: null, carrierId: null, aim: null, humanTeamIndex: -1, ballTrail }, clock);
    if (screen !== 'menu' && screen !== 'help') {
      drawScoreboard(ctx, state);
      drawBanner(ctx, state);
      if (match && match.settings.humanTeamIndex >= 0) {
        drawShotPower(ctx, match.shootCharge[match.settings.humanTeamIndex]);
      }
    }
  }
  buttons = [];
  if (screen === 'menu') {
    buttons = drawMenu(ctx, {
      difficultyLabel: DIFFICULTIES[settings.difficulty].label,
      halfSeconds: settings.halfSeconds,
      goldenGoal: settings.goldenGoal,
    }, hoveredButton());
  } else if (screen === 'help') {
    buttons = drawHelp(ctx, hoveredButton());
  } else if (screen === 'paused') {
    buttons = drawPause(ctx, hoveredButton());
  } else if (screen === 'fulltime' && match) {
    buttons = drawFulltime(ctx, match, hoveredButton());
  }
}

/** The button under the mouse right now, for hover highlighting. */
function hoveredButton() {
  for (const button of buttons) {
    if (input.mouseX >= button.x && input.mouseX <= button.x + button.width
      && input.mouseY >= button.y && input.mouseY <= button.y + button.height) {
      return button.id;
    }
  }
  return null;
}

/** Act on a menu button press. */
function pressButton(id) {
  playClick(audio);
  if (id === 'quick') startMatch(0);
  else if (id === 'demo') startMatch(-1);
  else if (id === 'difficulty') {
    const order = ['casual', 'pro', 'legend'];
    settings.difficulty = order[(order.indexOf(settings.difficulty) + 1) % order.length];
  } else if (id === 'half') {
    const index = HALF_SECONDS_CHOICES.indexOf(settings.halfSeconds);
    settings.halfSeconds = HALF_SECONDS_CHOICES[(index + 1) % HALF_SECONDS_CHOICES.length];
  } else if (id === 'golden') settings.goldenGoal = !settings.goldenGoal;
  else if (id === 'help') screen = 'help';
  else if (id === 'back') screen = 'menu';
  else if (id === 'resume') screen = 'match';
  else if (id === 'quit' || id === 'menu') { screen = 'menu'; match = null; }
  else if (id === 'rematch') startMatch(match ? match.settings.humanTeamIndex : 0);
}

/** Pointer and shortcut handling for the current screen. */
function handleUiInput() {
  if (input.mouseClicked) {
    ensureAudio(audio);
    const id = hoveredButton();
    if (id) pressButton(id);
  }
  if (wasPressed(input, 'm')) setMuted(audio, !audio.muted);
  if (screen === 'menu' && wasPressed(input, 'enter')) startMatch(0);
  if (screen === 'help' && (wasPressed(input, 'escape') || wasPressed(input, 'enter'))) screen = 'menu';
  if (screen === 'match' && (wasPressed(input, 'p') || wasPressed(input, 'escape'))) screen = 'paused';
  else if (screen === 'paused' && (wasPressed(input, 'p') || wasPressed(input, 'escape'))) screen = 'match';
}

/** One rendered frame: step the simulation, then draw. */
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - lastNow) / 1000 || STEP);
  lastNow = now;
  clock += dt;
  handleUiInput();

  let control = null;
  if (screen === 'match' && match) {
    control = controlFrame(input);
    const frames = [idleFrame(), idleFrame()];
    if (match.settings.humanTeamIndex >= 0) frames[match.settings.humanTeamIndex] = control;
    accumulator += dt;
    let firstStep = true;
    while (accumulator >= STEP) {
      const stepFrames = firstStep ? frames : frames.map((f) => ({
        ...f, passPressed: false, throughPressed: false, shootReleased: false,
        tacklePressed: false, switchPressed: false,
      }));
      stepMatch(match, stepFrames, STEP);
      firstStep = false;
      accumulator -= STEP;
    }
    handleEvents(match);
    updateTrail(match);
    if (match.phase === PHASE_FULLTIME) {
      fulltimeTimer += dt;
      if (fulltimeTimer > 1.4) screen = 'fulltime';
    }
  } else if (screen === 'menu' || screen === 'help') {
    const demo = ensureDemo();
    accumulator += dt;
    while (accumulator >= STEP) {
      stepMatch(demo, [idleFrame(), idleFrame()], STEP);
      accumulator -= STEP;
    }
    drainEvents(demo);
    updateTrail(demo);
  }
  updateCrowd(crowd, dt);
  render(control);
  tickInput(input, dt);
}

let lastNow = performance.now();
let accumulator = 0;

/** Screenshot mode: stage the scene, render it once, and stop. */
function renderShotScene() {
  const name = query.get('shot');
  const seed = seedFromQuery(query.get('seed'), 7);
  const staged = stageShot(name, seed);
  match = staged.state;
  screen = name === 'fulltime' ? 'fulltime' : 'match';
  for (const event of staged.events) {
    if (event.type === 'goal') {
      burstConfetti(crowd, worldToPixelX(event.x), worldToPixelY(event.y), 110);
    }
  }
  for (let i = 0; i < 26; i++) updateCrowd(crowd, STEP);
  ballTrail = staged.trail ?? [];
  clock = 12.5;
  render(null);
}

if (query.has('shot')) {
  renderShotScene();
} else {
  requestAnimationFrame(frame);
}
