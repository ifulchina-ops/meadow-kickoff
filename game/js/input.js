// Meadow Kickoff — keyboard and mouse, translated into the control frame the match reads.
// Movement is WASD or arrows; the mouse aims passes and shots. A quick click passes, a
// held press charges a shot — the same press the space bar makes.

import { pixelToWorldX, pixelToWorldY } from './config.js';

const CLICK_PASS_SECONDS = 0.19;
const CHARGE_DELAY_SECONDS = 0.1;

/** Attach listeners to the canvas and window; returns the live input state. */
export function createInput(canvas) {
  const input = {
    keys: new Set(),
    mouseX: 640,
    mouseY: 360,
    mouseDown: false,
    mouseDownAt: 0,
    mouseClicked: false,
    pressed: new Set(),
    released: new Set(),
    now: 0,
  };

  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (key === 'tab' || key === ' ') event.preventDefault();
    if (!input.keys.has(key)) input.pressed.add(key);
    input.keys.add(key);
  });
  window.addEventListener('keyup', (event) => {
    const key = event.key.toLowerCase();
    input.keys.delete(key);
    input.released.add(key);
  });
  canvas.addEventListener('mousemove', (event) => {
    const point = canvasPoint(canvas, event);
    input.mouseX = point.x;
    input.mouseY = point.y;
  });
  canvas.addEventListener('mousedown', (event) => {
    const point = canvasPoint(canvas, event);
    input.mouseX = point.x;
    input.mouseY = point.y;
    input.mouseDown = true;
    input.mouseDownAt = input.now;
    input.mouseClicked = true;
  });
  window.addEventListener('mouseup', () => {
    if (input.mouseDown) input.released.add('mouse');
    input.mouseDown = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  return input;
}

/** Convert a mouse event to canvas pixel coordinates, whatever the page scale. */
function canvasPoint(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * canvas.width,
    y: ((event.clientY - rect.top) / rect.height) * canvas.height,
  };
}

/** Advance the input clock and clear per-frame edges. Call once per rendered frame. */
export function tickInput(input, dt) {
  input.now += dt;
  input.pressed.clear();
  input.released.clear();
  input.mouseClicked = false;
}

/**
 * Build one control frame for the human's team from the current keys and mouse.
 * Edge flags (passPressed and friends) are true for exactly one frame.
 */
export function controlFrame(input) {
  const keys = input.keys;
  let moveX = 0;
  let moveY = 0;
  if (keys.has('a') || keys.has('arrowleft')) moveX -= 1;
  if (keys.has('d') || keys.has('arrowright')) moveX += 1;
  if (keys.has('w') || keys.has('arrowup')) moveY -= 1;
  if (keys.has('s') || keys.has('arrowdown')) moveY += 1;

  const mouseHeldFor = input.mouseDown ? input.now - input.mouseDownAt : 0;
  const mouseReleased = input.released.has('mouse');
  const quickClick = mouseReleased && input.now - input.mouseDownAt <= CLICK_PASS_SECONDS;
  const spaceHeld = keys.has(' ');
  const spaceReleased = input.released.has(' ');

  return {
    moveX,
    moveY,
    sprint: keys.has('shift'),
    passPressed: input.pressed.has('z') || quickClick,
    throughPressed: input.pressed.has('x'),
    shootHeld: spaceHeld || (input.mouseDown && mouseHeldFor > CHARGE_DELAY_SECONDS),
    shootReleased: spaceReleased || (mouseReleased && !quickClick),
    tacklePressed: input.pressed.has('c'),
    tackleHeld: keys.has('c'),
    switchPressed: input.pressed.has('tab') || input.pressed.has('q'),
    aimX: pixelToWorldX(input.mouseX),
    aimY: pixelToWorldY(input.mouseY),
    hasAim: true,
  };
}

/** A neutral frame for computer teams and menus. */
export function idleFrame() {
  return {
    moveX: 0, moveY: 0, sprint: false, passPressed: false, throughPressed: false,
    shootHeld: false, shootReleased: false, tacklePressed: false, tackleHeld: false,
    switchPressed: false, aimX: 0, aimY: 0, hasAim: false,
  };
}

/** True when a key was pressed this frame (menu shortcuts). */
export function wasPressed(input, key) {
  return input.pressed.has(key);
}
