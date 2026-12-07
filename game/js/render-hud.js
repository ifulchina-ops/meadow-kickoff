// Meadow Kickoff — everything written over the match: the scoreboard with its clock, the
// shot-power bar, goal banners, and the menu, help, pause and full-time screens with their
// buttons. The match renders beneath; this module only reads its state.

import { CANVAS_HEIGHT, CANVAS_WIDTH, SCOREBOARD_HEIGHT } from './config.js';
import { matchClockText, PHASE_FULLTIME, PHASE_GOAL, PHASE_HALFTIME } from './match.js';

const PANEL = 'rgba(8, 32, 20, 0.92)';
const INK = '#f1f8ec';
const FAINT = '#b9d8ae';
const ACCENT = '#ffd23f';

/** The scoreboard strip: kits, score, clock and half, always on screen during a match. */
export function drawScoreboard(ctx, state) {
  ctx.fillStyle = '#0a2417';
  ctx.fillRect(0, 0, CANVAS_WIDTH, SCOREBOARD_HEIGHT);
  ctx.fillStyle = ACCENT;
  ctx.fillRect(0, SCOREBOARD_HEIGHT - 3, CANVAS_WIDTH, 3);
  const [foxes, owls] = state.teams;
  drawTeamScore(ctx, foxes, 470, 'right');
  drawTeamScore(ctx, owls, 810, 'left');

  ctx.fillStyle = INK;
  ctx.font = 'bold 30px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(matchClockText(state), CANVAS_WIDTH / 2, 24);
  ctx.font = 'bold 12px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = FAINT;
  const halfLabel = state.phase === PHASE_FULLTIME
    ? 'FULL TIME'
    : state.half === 3 ? 'GOLDEN GOAL' : state.half === 2 ? '2ND HALF' : '1ST HALF';
  ctx.fillText(halfLabel, CANVAS_WIDTH / 2, 41);

  // Possession split as a slim bar under the clock.
  const total = Math.max(0.001, foxes.stats.possession + owls.stats.possession);
  const foxShare = foxes.stats.possession / total;
  ctx.fillStyle = foxes.data.kit.shirt;
  ctx.fillRect(CANVAS_WIDTH / 2 - 90, 50, 180 * foxShare, 3);
  ctx.fillStyle = owls.data.kit.shirt;
  ctx.fillRect(CANVAS_WIDTH / 2 - 90 + 180 * foxShare, 50, 180 * (1 - foxShare), 3);
}

/** One team's name, kit chip and score on the scoreboard. */
function drawTeamScore(ctx, team, anchorX, align) {
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = INK;
  ctx.font = 'bold 21px "Segoe UI", Arial, sans-serif';
  const label = align === 'right' ? `${team.data.short}  ${team.score}` : `${team.score}  ${team.data.short}`;
  ctx.fillText(label, anchorX, 27);
  const chipX = align === 'right' ? anchorX + 14 : anchorX - 30;
  ctx.fillStyle = team.data.kit.shirt;
  ctx.beginPath();
  ctx.arc(chipX, 27, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.6;
  ctx.stroke();
}

/** The shot-power bar while the human holds a strike: green placed, red row Z. */
export function drawShotPower(ctx, charge) {
  if (charge <= 0.01) return;
  const width = 240;
  const x = CANVAS_WIDTH / 2 - width / 2;
  const y = CANVAS_HEIGHT - 64;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(x - 6, y - 18, width + 12, 30);
  ctx.fillStyle = FAINT;
  ctx.font = 'bold 11px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SHOT POWER', CANVAS_WIDTH / 2, y - 9);
  const gradient = ctx.createLinearGradient(x, 0, x + width, 0);
  gradient.addColorStop(0, '#69db7c');
  gradient.addColorStop(0.65, '#ffd43b');
  gradient.addColorStop(1, '#ff6b6b');
  ctx.fillStyle = gradient;
  ctx.fillRect(x, y, width * Math.min(1, charge), 9);
  ctx.strokeStyle = '#ffffff';
  ctx.strokeRect(x, y, width, 9);
}

/** The centre banner: kickoffs, restarts, goals, half time. */
export function drawBanner(ctx, state) {
  if (state.banner.timer <= 0 || !state.banner.text) return;
  const isGoal = state.phase === PHASE_GOAL;
  const isHalf = state.phase === PHASE_HALFTIME;
  const centreY = isGoal ? 300 : 150;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const titleSize = isGoal ? 74 : 34;
  ctx.font = `bold ${titleSize}px "Segoe UI", Arial, sans-serif`;
  const titleWidth = ctx.measureText(state.banner.text).width;
  ctx.font = '600 19px "Segoe UI", Arial, sans-serif';
  const subWidth = ctx.measureText(state.banner.sub).width;
  const boxWidth = Math.max(titleWidth, subWidth) + 56;
  const boxHeight = isGoal ? 128 : 84;
  ctx.fillStyle = isGoal ? 'rgba(124, 45, 18, 0.88)' : PANEL;
  roundRect(ctx, CANVAS_WIDTH / 2 - boxWidth / 2, centreY - boxHeight / 2, boxWidth, boxHeight, 14);
  ctx.fill();
  ctx.strokeStyle = isGoal ? ACCENT : 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = isGoal ? ACCENT : INK;
  ctx.font = `bold ${titleSize}px "Segoe UI", Arial, sans-serif`;
  ctx.fillText(state.banner.text, CANVAS_WIDTH / 2, centreY - (isGoal ? 22 : 14));
  ctx.fillStyle = INK;
  ctx.font = '600 19px "Segoe UI", Arial, sans-serif';
  ctx.fillText(state.banner.sub, CANVAS_WIDTH / 2, centreY + (isGoal ? 34 : 20));
  ctx.restore();
  void isHalf;
}

/** A rounded rectangle path. */
function roundRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/** One menu button; returns its clickable rectangle. */
function drawButton(ctx, id, x, y, width, label, hovered) {
  const height = 44;
  ctx.fillStyle = hovered ? '#2b8a3e' : '#1d5c2e';
  roundRect(ctx, x, y, width, height, 9);
  ctx.fill();
  ctx.strokeStyle = hovered ? ACCENT : 'rgba(255,255,255,0.3)';
  ctx.lineWidth = hovered ? 2.4 : 1.4;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 18px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + width / 2, y + height / 2 + 1);
  return { id, x, y, width, height };
}

/** The title menu over a live demo pitch. Returns the buttons drawn. */
export function drawMenu(ctx, settings, hoveredId) {
  ctx.fillStyle = 'rgba(6, 26, 15, 0.72)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  const panelWidth = 560;
  const panelX = CANVAS_WIDTH / 2 - panelWidth / 2;
  const panelY = 96;
  ctx.fillStyle = PANEL;
  roundRect(ctx, panelX, panelY, panelWidth, 512, 18);
  ctx.fill();
  ctx.strokeStyle = ACCENT;
  ctx.lineWidth = 2.4;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = ACCENT;
  ctx.font = 'bold 52px "Segoe UI", Arial, sans-serif';
  ctx.fillText('MEADOW KICKOFF', CANVAS_WIDTH / 2, panelY + 54);
  ctx.fillStyle = INK;
  ctx.font = '600 19px "Segoe UI", Arial, sans-serif';
  ctx.fillText('5-a-side soccer · Harbor Foxes vs Summit Owls', CANVAS_WIDTH / 2, panelY + 94);
  ctx.fillStyle = FAINT;
  ctx.font = '15px "Segoe UI", Arial, sans-serif';
  ctx.fillText('Pass, press, shoot — shape the move, mind your stamina.', CANVAS_WIDTH / 2, panelY + 120);

  const buttons = [];
  const bx = CANVAS_WIDTH / 2 - 200;
  let by = panelY + 146;
  buttons.push(drawButton(ctx, 'quick', bx, by, 400, '▶  Quick Match (you are the Foxes)', hoveredId === 'quick'));
  by += 56;
  buttons.push(drawButton(ctx, 'demo', bx, by, 400, 'Watch Demo (computer vs computer)', hoveredId === 'demo'));
  by += 56;
  buttons.push(drawButton(ctx, 'difficulty', bx, by, 400, `Difficulty: ${settings.difficultyLabel}`, hoveredId === 'difficulty'));
  by += 56;
  buttons.push(drawButton(ctx, 'half', bx, by, 400, `Half length: ${settings.halfSeconds} seconds`, hoveredId === 'half'));
  by += 56;
  buttons.push(drawButton(ctx, 'golden', bx, by, 400, `Golden goal if level: ${settings.goldenGoal ? 'On' : 'Off'}`, hoveredId === 'golden'));
  by += 56;
  buttons.push(drawButton(ctx, 'help', bx, by, 400, 'How to play', hoveredId === 'help'));
  ctx.fillStyle = FAINT;
  ctx.font = '14px "Segoe UI", Arial, sans-serif';
  ctx.fillText('Press Enter for a quick match · M mutes sound', CANVAS_WIDTH / 2, panelY + 486);
  return buttons;
}

/** The how-to-play panel: every control and the street rules of the meadow. */
export function drawHelp(ctx, hoveredId) {
  ctx.fillStyle = 'rgba(6, 26, 15, 0.82)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  const panelWidth = 720;
  const panelX = CANVAS_WIDTH / 2 - panelWidth / 2;
  const panelY = 92;
  ctx.fillStyle = PANEL;
  roundRect(ctx, panelX, panelY, panelWidth, 520, 18);
  ctx.fill();
  ctx.strokeStyle = ACCENT;
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = ACCENT;
  ctx.font = 'bold 34px "Segoe UI", Arial, sans-serif';
  ctx.fillText('HOW TO PLAY', CANVAS_WIDTH / 2, panelY + 42);
  const lines = [
    ['Move', 'WASD or arrow keys'],
    ['Pass', 'Z, or a quick mouse click — aims at the mouse'],
    ['Through ball', 'X — threaded ahead of a runner'],
    ['Shoot', 'Hold Space or the mouse to charge, release to strike'],
    ['Sprint', 'Shift — drains stamina; tired legs shoot weaker'],
    ['Tackle / press', 'C — lunge for the ball; hold to send a teammate pressing'],
    ['Switch player', 'Tab — the ringed Fox is yours'],
    ['Pause', 'P or Esc'],
    ['', ''],
    ['Meadow rules', '5-a-side, no offside. Two halves, sides swap at half-time.'],
    ['', 'Out over the touchline is a throw-in; over the goal line a'],
    ['', 'corner or goal kick. A tackle through the man is a foul —'],
    ['', 'a free kick, or a penalty in the box. Keepers parry hard'],
    ['', 'shots, so follow in for rebounds. Shape the move with'],
    ['', 'passes: chasing the ball alone tires your team out.'],
  ];
  ctx.font = '17px "Segoe UI", Arial, sans-serif';
  let y = panelY + 88;
  for (const [key, text] of lines) {
    ctx.textAlign = 'right';
    ctx.fillStyle = ACCENT;
    ctx.font = 'bold 17px "Segoe UI", Arial, sans-serif';
    ctx.fillText(key, CANVAS_WIDTH / 2 - 150, y);
    ctx.textAlign = 'left';
    ctx.fillStyle = INK;
    ctx.font = '17px "Segoe UI", Arial, sans-serif';
    ctx.fillText(text, CANVAS_WIDTH / 2 - 132, y);
    y += 26;
  }
  return [drawButton(ctx, 'back', CANVAS_WIDTH / 2 - 130, panelY + 452, 260, 'Back', hoveredId === 'back')];
}

/** The pause overlay. */
export function drawPause(ctx, hoveredId) {
  ctx.fillStyle = 'rgba(6, 26, 15, 0.7)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  ctx.textAlign = 'center';
  ctx.fillStyle = INK;
  ctx.font = 'bold 44px "Segoe UI", Arial, sans-serif';
  ctx.fillText('PAUSED', CANVAS_WIDTH / 2, 300);
  return [
    drawButton(ctx, 'resume', CANVAS_WIDTH / 2 - 150, 336, 300, 'Resume', hoveredId === 'resume'),
    drawButton(ctx, 'quit', CANVAS_WIDTH / 2 - 150, 392, 300, 'Quit to menu', hoveredId === 'quit'),
  ];
}

/** Full time: the result and the match numbers, with rematch and menu buttons. */
export function drawFulltime(ctx, state, hoveredId) {
  ctx.fillStyle = 'rgba(6, 26, 15, 0.78)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  const panelWidth = 640;
  const panelX = CANVAS_WIDTH / 2 - panelWidth / 2;
  const panelY = 92;
  ctx.fillStyle = PANEL;
  roundRect(ctx, panelX, panelY, panelWidth, 536, 18);
  ctx.fill();
  ctx.strokeStyle = ACCENT;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  const [foxes, owls] = state.teams;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = ACCENT;
  ctx.font = 'bold 40px "Segoe UI", Arial, sans-serif';
  ctx.fillText('FULL TIME', CANVAS_WIDTH / 2, panelY + 44);
  ctx.fillStyle = INK;
  ctx.font = 'bold 58px "Segoe UI", Arial, sans-serif';
  ctx.fillText(`${foxes.data.short} ${foxes.score} — ${owls.score} ${owls.data.short}`, CANVAS_WIDTH / 2, panelY + 102);
  ctx.font = '600 21px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = FAINT;
  ctx.fillText(state.result ? state.result.text : '', CANVAS_WIDTH / 2, panelY + 140);

  const totalPossession = Math.max(0.001, foxes.stats.possession + owls.stats.possession);
  const rows = [
    ['Shots', foxes.stats.shots, owls.stats.shots],
    ['On target', foxes.stats.shotsOnTarget, owls.stats.shotsOnTarget],
    ['Passes', `${foxes.stats.passesCompleted}/${foxes.stats.passes}`, `${owls.stats.passesCompleted}/${owls.stats.passes}`],
    ['Pass accuracy', accuracy(foxes.stats), accuracy(owls.stats)],
    ['Possession', `${Math.round((foxes.stats.possession / totalPossession) * 100)}%`, `${Math.round((owls.stats.possession / totalPossession) * 100)}%`],
    ['Tackles won', foxes.stats.tackles, owls.stats.tackles],
    ['Fouls', foxes.stats.fouls, owls.stats.fouls],
  ];
  let y = panelY + 186;
  ctx.font = '600 17px "Segoe UI", Arial, sans-serif';
  for (const [label, left, right] of rows) {
    ctx.textAlign = 'right';
    ctx.fillStyle = INK;
    ctx.fillText(String(left), CANVAS_WIDTH / 2 - 110, y);
    ctx.textAlign = 'center';
    ctx.fillStyle = FAINT;
    ctx.fillText(label, CANVAS_WIDTH / 2, y);
    ctx.textAlign = 'left';
    ctx.fillStyle = INK;
    ctx.fillText(String(right), CANVAS_WIDTH / 2 + 110, y);
    y += 30;
  }
  return [
    drawButton(ctx, 'rematch', CANVAS_WIDTH / 2 - 260, panelY + 452, 240, 'Rematch', hoveredId === 'rematch'),
    drawButton(ctx, 'menu', CANVAS_WIDTH / 2 + 20, panelY + 452, 240, 'Main menu', hoveredId === 'menu'),
  ];
}

/** Pass accuracy as a percentage string. */
function accuracy(stats) {
  return stats.passes === 0 ? '—' : `${Math.round((stats.passesCompleted / stats.passes) * 100)}%`;
}
