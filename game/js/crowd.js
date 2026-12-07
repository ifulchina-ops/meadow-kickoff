// Meadow Kickoff — the crowd in the stands above and below the pitch, and the confetti that
// bursts when a goal goes in. Fans bounce harder as the match heats up and leap together
// for a goal, which is the game's loudest visual cheer.

import { CANVAS_WIDTH } from './config.js';
import { makeRng } from './rng.js';

const FAN_COLOURS = ['#f6c453', '#e4572e', '#7fb069', '#4ea5d9', '#f2f2f2', '#e88ca0', '#9b7ede', '#f2762e', '#1597a5'];
const BAND_TOP = { y: 58, height: 34 };
const BAND_BOTTOM = { y: 688, height: 30 };

/** Build the crowd: fixed fans in two bands plus a confetti particle pool. */
export function createCrowd() {
  const rng = makeRng(20261208);
  const fans = [];
  for (const band of [BAND_TOP, BAND_BOTTOM]) {
    const rows = 3;
    for (let row = 0; row < rows; row++) {
      for (let x = 14; x < CANVAS_WIDTH - 10; x += 13) {
        fans.push({
          x: x + rng.range(-2.5, 2.5),
          y: band.y + 7 + row * 10 + rng.range(-1.5, 1.5),
          colour: FAN_COLOURS[Math.floor(rng.next() * FAN_COLOURS.length)],
          phase: rng.range(0, Math.PI * 2),
          size: rng.range(2.6, 3.6),
        });
      }
    }
  }
  return { fans, confetti: [], cheerTimer: 0 };
}

/** Burst confetti from a point (a goal mouth, in canvas pixels). */
export function burstConfetti(crowd, x, y, count = 90) {
  const rng = makeRng((x * 31 + y * 17 + crowd.confetti.length * 7) | 0);
  for (let i = 0; i < count; i++) {
    crowd.confetti.push({
      x, y,
      vx: rng.range(-190, 190),
      vy: rng.range(-320, -60),
      life: rng.range(1.2, 2.4),
      age: 0,
      size: rng.range(3, 6),
      colour: FAN_COLOURS[Math.floor(rng.next() * FAN_COLOURS.length)],
      spin: rng.range(-9, 9),
      angle: rng.range(0, Math.PI),
    });
  }
  crowd.cheerTimer = 2.2;
}

/** Advance confetti and the cheer decay. */
export function updateCrowd(crowd, dt) {
  crowd.cheerTimer = Math.max(0, crowd.cheerTimer - dt);
  for (const piece of crowd.confetti) {
    piece.age += dt;
    piece.vy += 340 * dt;
    piece.vx *= 1 - 0.7 * dt;
    piece.x += piece.vx * dt;
    piece.y += piece.vy * dt;
    piece.angle += piece.spin * dt;
  }
  crowd.confetti = crowd.confetti.filter((piece) => piece.age < piece.life);
}

/** Draw the stands: dark terraces, bouncing fans, and falling confetti. */
export function drawCrowd(ctx, crowd, excitement, time) {
  ctx.fillStyle = '#123524';
  ctx.fillRect(0, BAND_TOP.y - 4, CANVAS_WIDTH, BAND_TOP.height + 8);
  ctx.fillRect(0, BAND_BOTTOM.y - 4, CANVAS_WIDTH, BAND_BOTTOM.height + 8);
  const bounce = 0.7 + excitement * 2.4 + (crowd.cheerTimer > 0 ? 2.6 : 0);
  const speed = 2.2 + excitement * 4.5;
  for (const fan of crowd.fans) {
    const lift = Math.abs(Math.sin(time * speed + fan.phase)) * bounce;
    ctx.fillStyle = fan.colour;
    ctx.beginPath();
    ctx.arc(fan.x, fan.y - lift, fan.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,235,200,0.9)';
    ctx.beginPath();
    ctx.arc(fan.x, fan.y - lift - fan.size * 0.85, fan.size * 0.52, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const piece of crowd.confetti) {
    ctx.save();
    ctx.translate(piece.x, piece.y);
    ctx.rotate(piece.angle);
    ctx.globalAlpha = Math.max(0, 1 - piece.age / piece.life);
    ctx.fillStyle = piece.colour;
    ctx.fillRect(-piece.size / 2, -piece.size / 4, piece.size, piece.size / 2);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}
