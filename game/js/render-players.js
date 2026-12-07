// Meadow Kickoff — the footballers and the ball as the crowd sees them: readable kits with
// shirt numbers, a ring on the player you control, shadows that ground every body, and a
// ball that grows and lifts its shadow as a shot rises. Drawn in pitch order so nearer
// players overlap farther ones.

import { METRE, worldToPixelX, worldToPixelY } from './config.js';
import { shirtColour } from './teams.js';

const SKIN_TONES = ['#f2c79b', '#d99e6a', '#b97a4a', '#8a5a33', '#f7d7b0'];

/** Draw every player and the ball for one frame. view carries the human's active player id. */
export function drawPlayersAndBall(ctx, state, view, time) {
  const ball = state.ball;
  const drawables = [];
  for (const team of state.teams) {
    for (const player of team.players) {
      drawables.push({ kind: 'player', y: player.y, player, team });
    }
  }
  drawables.push({ kind: 'ball', y: ball.y });
  drawables.sort((a, b) => a.y - b.y);

  // Ball shadow first, so bodies can pass over it.
  drawBallShadow(ctx, ball);
  for (const item of drawables) {
    if (item.kind === 'player') {
      drawPlayer(ctx, item.player, item.team, view, time);
    } else {
      drawBall(ctx, ball, view);
    }
  }
  drawAimGuide(ctx, state, view);
}

/** One footballer: shadow, kit, head, number, and the markers that say who is who. */
function drawPlayer(ctx, player, team, view, time) {
  const x = worldToPixelX(player.x);
  const y = worldToPixelY(player.y);
  const radius = 0.72 * METRE;
  const isActive = view.activePlayerId === player.id;
  const isCarrier = view.carrierId === player.id;
  const diving = player.diveTimer > 0;
  const celebrating = player.celebrateTimer > 0;
  const bob = celebrating ? Math.abs(Math.sin(time * 9 + player.number)) * 5 : Math.sin(player.runPhase) * 1.1;

  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(x + 2, y + radius * 0.72, radius * 0.95, radius * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();

  if (isActive) {
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(x, y, radius + 4.5 + Math.sin(time * 6) * 1.2, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.save();
  ctx.translate(x, y - bob);
  if (diving) {
    const angle = Math.atan2(player.diveY - player.y, player.diveX - player.x);
    ctx.rotate(angle);
    ctx.scale(1.45, 0.72);
  } else if (player.lungeTimer > 0) {
    ctx.rotate(Math.atan2(player.facingY, player.facingX));
    ctx.scale(1.3, 0.8);
  }
  // Shirt body with a trim ring, then shorts hinted at the trailing edge.
  ctx.fillStyle = shirtColour(team.data, player);
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.data.kit.shirtTrim;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = team.data.kit.shorts;
  ctx.beginPath();
  ctx.arc(-player.facingX * radius * 0.45, -player.facingY * radius * 0.45, radius * 0.52, 0, Math.PI * 2);
  ctx.fill();
  // Head, slightly toward the facing direction.
  ctx.fillStyle = SKIN_TONES[player.number % SKIN_TONES.length];
  ctx.beginPath();
  ctx.arc(player.facingX * radius * 0.3, player.facingY * radius * 0.3, radius * 0.42, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Shirt number, upright whatever the body is doing.
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.font = `bold ${Math.round(radius * 0.95)}px Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(player.number), x, y - bob + radius * 0.08);

  if (isCarrier) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(x - 5, y - radius - 11);
    ctx.lineTo(x + 5, y - radius - 11);
    ctx.lineTo(x, y - radius - 4);
    ctx.closePath();
    ctx.fill();
  }
  if (celebrating) {
    ctx.strokeStyle = shirtColour(team.data, player);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - radius * 0.7, y - bob - 2);
    ctx.lineTo(x - radius * 1.25, y - bob - radius * 1.1);
    ctx.moveTo(x + radius * 0.7, y - bob - 2);
    ctx.lineTo(x + radius * 1.25, y - bob - radius * 1.1);
    ctx.stroke();
  }
  if (isActive || isCarrier) {
    drawStaminaBar(ctx, x, y + radius + 6, player.stamina);
  }
}

/** A slim stamina bar: green while fresh, amber, then red on empty legs. */
function drawStaminaBar(ctx, x, y, stamina) {
  const width = 26;
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(x - width / 2, y, width, 4);
  ctx.fillStyle = stamina > 50 ? '#69db7c' : stamina > 25 ? '#ffd43b' : '#ff6b6b';
  ctx.fillRect(x - width / 2, y, (width * stamina) / 100, 4);
}

/** The ball's ground shadow: tight and dark on the grass, wide and faint at height. */
function drawBallShadow(ctx, ball) {
  const x = worldToPixelX(ball.x);
  const y = worldToPixelY(ball.y);
  const lift = Math.min(1, ball.z / 2.2);
  ctx.fillStyle = `rgba(0,0,0,${0.34 - lift * 0.16})`;
  ctx.beginPath();
  ctx.ellipse(x + ball.z * 2.2, y + 3 + ball.z * 1.4, 6.5 + lift * 3.5, 3 + lift * 1.4, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** The ball itself, patterned and spinning, with a speed trail on hard shots. */
function drawBall(ctx, ball, view) {
  const x = worldToPixelX(ball.x);
  const y = worldToPixelY(ball.y) - ball.z * METRE * 0.62;
  const radius = 5.4 + ball.z * 0.9;
  if (view.ballTrail && view.ballTrail.length > 1) {
    for (let i = 0; i < view.ballTrail.length; i++) {
      const ghost = view.ballTrail[i];
      ctx.fillStyle = `rgba(255,255,255,${0.05 + (i / view.ballTrail.length) * 0.12})`;
      ctx.beginPath();
      ctx.arc(worldToPixelX(ghost.x), worldToPixelY(ghost.y) - ghost.z * METRE * 0.62, radius * 0.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#212529';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = '#212529';
  for (let i = 0; i < 5; i++) {
    const angle = ball.spin + (i / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(x + Math.cos(angle) * radius * 0.55, y + Math.sin(angle) * radius * 0.55, radius * 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(x, y, radius * 0.22, 0, Math.PI * 2);
  ctx.fill();
}

/** The dotted pass lane and shot arrow the human aims with, while they hold the ball. */
function drawAimGuide(ctx, state, view) {
  if (!view.aim || !view.carrierId || view.humanTeamIndex < 0) return;
  const carrier = state.playersById.get(view.carrierId);
  if (!carrier || carrier.teamIndex !== view.humanTeamIndex) return;
  const fromX = worldToPixelX(carrier.x);
  const fromY = worldToPixelY(carrier.y);
  const toX = worldToPixelX(view.aim.x);
  const toY = worldToPixelY(view.aim.y);
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  ctx.moveTo(fromX, fromY);
  ctx.lineTo(toX, toY);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = '#ffd23f';
  ctx.beginPath();
  ctx.arc(toX, toY, 7, 0, Math.PI * 2);
  ctx.stroke();
}
