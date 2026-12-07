// Meadow Kickoff — the pitch itself: mowing stripes, every marking a soccer pitch carries,
// the two goals with their nets, and the advertising boards along the sides. Drawn fresh
// each frame from the same metre geometry the simulation plays on.

import {
  CENTRE_CIRCLE_RADIUS, CORNER_ARC_RADIUS, GOAL_DEPTH, GOAL_HALF, HALF_LENGTH, HALF_WIDTH,
  METRE, PENALTY_BOX_DEPTH, PENALTY_BOX_HALF_WIDTH, PENALTY_SPOT_DISTANCE, PITCH_ORIGIN_X,
  PITCH_ORIGIN_Y, PITCH_PIXEL_HEIGHT, PITCH_PIXEL_WIDTH, SIX_YARD_DEPTH, SIX_YARD_HALF_WIDTH,
  worldToPixelX, worldToPixelY,
} from './config.js';

const BOARD_WORDS = ['MEADOW KICKOFF', 'HARBOR FOXES', 'SUMMIT OWLS', 'FRESH AIR FC', '5-A-SIDE', 'PLAY FAIR'];

/** Draw the whole ground: surround, boards, striped grass, markings and goals. */
export function drawPitch(ctx, ball) {
  drawSurround(ctx);
  drawBoards(ctx);
  drawGrass(ctx);
  drawMarkings(ctx);
  drawGoal(ctx, -1, ball);
  drawGoal(ctx, 1, ball);
}

/** The dark apron around the pitch, under the stands. */
function drawSurround(ctx) {
  ctx.fillStyle = '#14532d';
  ctx.fillRect(0, 54, 1280, 666);
  ctx.fillStyle = '#166534';
  ctx.fillRect(PITCH_ORIGIN_X - 26, PITCH_ORIGIN_Y - 14, PITCH_PIXEL_WIDTH + 52, PITCH_PIXEL_HEIGHT + 28);
}

/** Advertising boards down both sides of the pitch. */
function drawBoards(ctx) {
  ctx.font = 'bold 15px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const boards = [
    { x: 24, y: PITCH_ORIGIN_Y + 40, w: 132, h: 34 },
    { x: 24, y: PITCH_ORIGIN_Y + 250, w: 132, h: 34 },
    { x: 24, y: PITCH_ORIGIN_Y + 460, w: 132, h: 34 },
    { x: 1280 - 156, y: PITCH_ORIGIN_Y + 40, w: 132, h: 34 },
    { x: 1280 - 156, y: PITCH_ORIGIN_Y + 250, w: 132, h: 34 },
    { x: 1280 - 156, y: PITCH_ORIGIN_Y + 460, w: 132, h: 34 },
  ];
  boards.forEach((board, index) => {
    ctx.fillStyle = index % 2 === 0 ? '#0b3b4d' : '#7c2d12';
    ctx.fillRect(board.x, board.y, board.w, board.h);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.strokeRect(board.x, board.y, board.w, board.h);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(BOARD_WORDS[index % BOARD_WORDS.length], board.x + board.w / 2, board.y + board.h / 2 + 1);
  });
}

/** Striped mowing bands running goal to goal. */
function drawGrass(ctx) {
  const bands = 12;
  const bandWidth = PITCH_PIXEL_WIDTH / bands;
  for (let i = 0; i < bands; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2f9e44' : '#37b24d';
    ctx.fillRect(PITCH_ORIGIN_X + i * bandWidth, PITCH_ORIGIN_Y, bandWidth + 1, PITCH_PIXEL_HEIGHT);
  }
  // A soft floodlight sheen from the top corners.
  const sheen = ctx.createRadialGradient(640, 60, 80, 640, 380, 760);
  sheen.addColorStop(0, 'rgba(255,255,220,0.10)');
  sheen.addColorStop(1, 'rgba(255,255,220,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(PITCH_ORIGIN_X, PITCH_ORIGIN_Y, PITCH_PIXEL_WIDTH, PITCH_PIXEL_HEIGHT);
}

/** Every white line: boundary, halfway, centre circle, boxes, spots and corner arcs. */
function drawMarkings(ctx) {
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 2.4;
  ctx.strokeRect(PITCH_ORIGIN_X, PITCH_ORIGIN_Y, PITCH_PIXEL_WIDTH, PITCH_PIXEL_HEIGHT);

  const centreX = worldToPixelX(0);
  const centreY = worldToPixelY(0);
  line(ctx, centreX, PITCH_ORIGIN_Y, centreX, PITCH_ORIGIN_Y + PITCH_PIXEL_HEIGHT);
  ctx.beginPath();
  ctx.arc(centreX, centreY, CENTRE_CIRCLE_RADIUS * METRE, 0, Math.PI * 2);
  ctx.stroke();
  spot(ctx, centreX, centreY);

  for (const side of [-1, 1]) {
    const goalLineX = worldToPixelX(side * HALF_LENGTH);
    const boxX = worldToPixelX(side * (HALF_LENGTH - PENALTY_BOX_DEPTH));
    const sixX = worldToPixelX(side * (HALF_LENGTH - SIX_YARD_DEPTH));
    box(ctx, goalLineX, boxX, PENALTY_BOX_HALF_WIDTH);
    box(ctx, goalLineX, sixX, SIX_YARD_HALF_WIDTH);
    spot(ctx, worldToPixelX(side * (HALF_LENGTH - PENALTY_SPOT_DISTANCE)), centreY);
    // The penalty arc bulging from the box edge.
    ctx.beginPath();
    const arcCentreX = worldToPixelX(side * (HALF_LENGTH - PENALTY_SPOT_DISTANCE));
    const start = side < 0 ? -0.92 : Math.PI - 0.92;
    const end = side < 0 ? 0.92 : Math.PI + 0.92;
    ctx.arc(arcCentreX, centreY, 6 * METRE, start, end, side > 0);
    ctx.stroke();
    for (const cornerSide of [-1, 1]) {
      // Quarter arc inside the pitch at each corner.
      const cornerX = worldToPixelX(side * HALF_LENGTH);
      const cornerY = worldToPixelY(cornerSide * HALF_WIDTH);
      const startAngle = Math.atan2(-cornerSide, 0);
      const endAngle = side < 0 ? 0 : Math.PI;
      ctx.beginPath();
      ctx.arc(cornerX, cornerY, CORNER_ARC_RADIUS * METRE, startAngle, endAngle, side * cornerSide > 0);
      ctx.stroke();
      // Corner flag.
      const flagX = cornerX;
      const flagY = cornerY;
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 2;
      line(ctx, flagX, flagY, flagX, flagY - 12);
      ctx.fillStyle = '#e4572e';
      ctx.beginPath();
      ctx.moveTo(flagX, flagY - 12);
      ctx.lineTo(flagX + (side < 0 ? 9 : -9), flagY - 8.5);
      ctx.lineTo(flagX, flagY - 5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.92)';
      ctx.lineWidth = 2.4;
    }
  }
}

/** One penalty or six-yard box against a goal line. */
function box(ctx, goalLineX, edgeX, halfWidth) {
  const top = worldToPixelY(-halfWidth);
  const bottom = worldToPixelY(halfWidth);
  ctx.strokeRect(Math.min(goalLineX, edgeX), top, Math.abs(edgeX - goalLineX), bottom - top);
}

/** A filled white spot. */
function spot(ctx, x, y) {
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.beginPath();
  ctx.arc(x, y, 3, 0, Math.PI * 2);
  ctx.fill();
}

/** A straight white line between two points. */
function line(ctx, x1, y1, x2, y2) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

/**
 * One goal: posts, crossbar, and a net that bulges when the ball is buried in it.
 * side is -1 for the left goal, 1 for the right.
 */
function drawGoal(ctx, side, ball) {
  const lineX = worldToPixelX(side * HALF_LENGTH);
  const backX = worldToPixelX(side * (HALF_LENGTH + GOAL_DEPTH));
  const topY = worldToPixelY(-GOAL_HALF);
  const bottomY = worldToPixelY(GOAL_HALF);
  const inThisNet = ball && ball.inNet && Math.sign(ball.x) === side;
  const bulge = inThisNet ? Math.min(10, Math.abs(ball.x) - HALF_LENGTH) * 1.6 : 0;
  const netBackX = backX + side * bulge;

  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const y = topY + ((bottomY - topY) / 4) * i;
    line(ctx, lineX, y, netBackX, y + (i - 2) * bulge * 0.12);
  }
  for (let i = 0; i <= 3; i++) {
    const x = lineX + ((netBackX - lineX) / 3) * i;
    line(ctx, x, topY, x, bottomY);
  }
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3.4;
  line(ctx, lineX, topY, lineX, bottomY);
  ctx.fillStyle = '#ffffff';
  for (const postY of [topY, bottomY]) {
    ctx.beginPath();
    ctx.arc(lineX, postY, 3.6, 0, Math.PI * 2);
    ctx.fill();
  }
}
