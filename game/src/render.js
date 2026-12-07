// Everything the eye sees: the stands and crowd, the marked pitch, the goals,
// the players in readable kits, the ball, and the big scoreboard with its
// clock. All drawing is canvas 2D, no images.
import { BALL, FONT, PALETTE, PITCH, RUNNER, TEAM_AWAY, TEAM_HOME } from './config.js';
import { createRandom } from './random.js';
import { clockText, resultLine, SCREEN_FULLTIME, SCREEN_GOAL, SCREEN_PLAY, SCREEN_TITLE } from './match.js';

const FIELD_LEFT = PITCH.marginX;
const FIELD_RIGHT = PITCH.width - PITCH.marginX;
const FIELD_TOP = PITCH.marginY;
const FIELD_BOTTOM = PITCH.height - PITCH.marginY;
const CENTRE_X = PITCH.width / 2;
const CENTRE_Y = PITCH.height / 2;

/** The crowd: dots placed once, in fixed rows behind each touchline. */
function crowdDots(random) {
  const dots = [];
  for (let row = 0; row < 3; row += 1) {
    for (let x = 16; x < PITCH.width - 16; x += 18) {
      dots.push({
        x: x + random() * 8,
        yTop: 18 + row * 13 + random() * 4,
        yBottom: PITCH.height - 18 - row * 13 - random() * 4,
        color: PALETTE.crowdDot[Math.floor(random() * PALETTE.crowdDot.length)],
        radius: 3 + random() * 2.5,
      });
    }
  }
  return dots;
}

function drawStands(ctx, dots, excitement) {
  ctx.fillStyle = PALETTE.stand;
  ctx.fillRect(0, 0, PITCH.width, PITCH.height);
  ctx.fillStyle = PALETTE.standRow;
  for (let row = 0; row < 3; row += 1) {
    ctx.fillRect(0, 10 + row * 14, PITCH.width, 6);
    ctx.fillRect(0, PITCH.height - 16 - row * 14, PITCH.width, 6);
  }
  for (const dot of dots) {
    ctx.fillStyle = dot.color;
    ctx.beginPath();
    ctx.arc(dot.x, dot.yTop + Math.sin(dot.x * 0.05 + excitement * 6) * excitement * 3, dot.radius, 0, Math.PI * 2);
    ctx.arc(dot.x, dot.yBottom + Math.sin(dot.x * 0.05 + excitement * 6) * excitement * 3, dot.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  // Floodlight glow in the corners.
  ctx.fillStyle = 'rgba(255, 244, 200, 0.10)';
  ctx.beginPath();
  ctx.arc(0, 0, 180, 0, Math.PI / 2);
  ctx.arc(PITCH.width, 0, 180, Math.PI / 2, Math.PI);
  ctx.arc(0, PITCH.height, 180, -Math.PI / 2, 0);
  ctx.arc(PITCH.width, PITCH.height, 180, Math.PI, Math.PI * 1.5);
  ctx.fill();
}

function drawPitch(ctx) {
  // Mowing stripes.
  for (let stripe = 0; stripe < 10; stripe += 1) {
    ctx.fillStyle = stripe % 2 === 0 ? PALETTE.grassLight : PALETTE.grassDark;
    const x = FIELD_LEFT + (stripe * (FIELD_RIGHT - FIELD_LEFT)) / 10;
    ctx.fillRect(x, FIELD_TOP, (FIELD_RIGHT - FIELD_LEFT) / 10 + 1, FIELD_BOTTOM - FIELD_TOP);
  }
  ctx.strokeStyle = PALETTE.line;
  ctx.lineWidth = PITCH.lineWidth;
  ctx.strokeRect(FIELD_LEFT, FIELD_TOP, FIELD_RIGHT - FIELD_LEFT, FIELD_BOTTOM - FIELD_TOP);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(CENTRE_X, FIELD_TOP);
  ctx.lineTo(CENTRE_X, FIELD_BOTTOM);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(CENTRE_X, CENTRE_Y, 92, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = PALETTE.line;
  ctx.beginPath();
  ctx.arc(CENTRE_X, CENTRE_Y, 5, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes and six-yard boxes, both ends.
  for (const side of [-1, 1]) {
    const boxX = side === -1 ? FIELD_LEFT : FIELD_RIGHT - 168;
    ctx.strokeRect(boxX, CENTRE_Y - 168, 168, 336);
    const sixX = side === -1 ? FIELD_LEFT : FIELD_RIGHT - 72;
    ctx.strokeRect(sixX, CENTRE_Y - 92, 72, 184);
    // Penalty spot and arc.
    const spotX = side === -1 ? FIELD_LEFT + 116 : FIELD_RIGHT - 116;
    ctx.beginPath();
    ctx.arc(spotX, CENTRE_Y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(spotX, CENTRE_Y, 72, side === -1 ? -Math.PI / 3 : Math.PI * 2 / 3, side === -1 ? Math.PI / 3 : Math.PI * 4 / 3);
    ctx.stroke();
    // Corner arcs.
    for (const cornerY of [FIELD_TOP, FIELD_BOTTOM]) {
      ctx.beginPath();
      ctx.arc(side === -1 ? FIELD_LEFT : FIELD_RIGHT, cornerY, 18, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function drawGoals(ctx) {
  for (const side of [-1, 1]) {
    const postX = side === -1 ? FIELD_LEFT : FIELD_RIGHT;
    const netX = side === -1 ? FIELD_LEFT - PITCH.goalDepth : FIELD_RIGHT;
    ctx.fillStyle = 'rgba(244, 247, 242, 0.16)';
    ctx.fillRect(Math.min(netX, postX), CENTRE_Y - PITCH.goalHalfWidth, PITCH.goalDepth, PITCH.goalHalfWidth * 2);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.strokeRect(Math.min(netX, postX), CENTRE_Y - PITCH.goalHalfWidth, PITCH.goalDepth, PITCH.goalHalfWidth * 2);
    // Net mesh.
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i += 1) {
      const x = netX + ((postX - netX) * i) / 4;
      ctx.beginPath();
      ctx.moveTo(x, CENTRE_Y - PITCH.goalHalfWidth);
      ctx.lineTo(x, CENTRE_Y + PITCH.goalHalfWidth);
      ctx.stroke();
    }
    for (let i = 1; i < 5; i += 1) {
      const y = CENTRE_Y - PITCH.goalHalfWidth + ((PITCH.goalHalfWidth * 2 * i) / 5);
      ctx.beginPath();
      ctx.moveTo(Math.min(netX, postX), y);
      ctx.lineTo(Math.max(netX, postX), y);
      ctx.stroke();
    }
  }
}

function drawPlayer(ctx, player, isControlled, isCarrier) {
  const team = player.team;
  const shadow = 1;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.beginPath();
  ctx.ellipse(player.x + 2, player.y + RUNNER.radius * 0.85, RUNNER.radius * 0.9, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  // Ring under the controlled player, so the human always finds them.
  if (isControlled) {
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(player.x, player.y, RUNNER.radius + 7, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Body: shirt circle, shorts band, head.
  ctx.fillStyle = team.shirt;
  ctx.beginPath();
  ctx.arc(player.x, player.y, RUNNER.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = team.shorts;
  ctx.fillRect(player.x - RUNNER.radius * 0.7, player.y + 4, RUNNER.radius * 1.4, 7);
  ctx.fillStyle = player.skin;
  ctx.beginPath();
  ctx.arc(player.x + player.facingX * 3, player.y - RUNNER.radius * 0.55, 8, 0, Math.PI * 2);
  ctx.fill();
  // Shirt number, in the team's dark shade.
  ctx.fillStyle = team.shirtDark;
  ctx.font = `bold 15px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(player.number), player.x, player.y + 1);
  if (player.role === 'keeper') {
    ctx.fillStyle = '#ffd23f';
    ctx.font = `bold 11px ${FONT}`;
    ctx.fillText('GK', player.x, player.y - RUNNER.radius - 9);
  }
  if (isCarrier) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(player.x, player.y, RUNNER.radius + 3, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawBall(ctx, ball) {
  const scale = 1 + ball.lift / 160;
  const y = ball.y - ball.lift;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.30)';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + BALL.radius * 0.8, BALL.radius * 0.9, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.ball;
  ctx.strokeStyle = PALETTE.ballPanel;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(ball.x, y, BALL.radius * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = PALETTE.ballPanel;
  ctx.beginPath();
  ctx.arc(ball.x - 3 * scale, y - 2 * scale, 3.4 * scale, 0, Math.PI * 2);
  ctx.arc(ball.x + 4 * scale, y + 3 * scale, 2.6 * scale, 0, Math.PI * 2);
  ctx.fill();
}

/** The big scoreboard: teams, score, clock and match state, top centre. */
function drawScoreboard(ctx, match) {
  const panelW = 560;
  const panelH = 64;
  const x = (PITCH.width - panelW) / 2;
  const y = 8;
  ctx.fillStyle = PALETTE.hudPanel;
  ctx.beginPath();
  ctx.roundRect(x, y, panelW, panelH, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.textBaseline = 'middle';
  // Home side, red chip.
  ctx.fillStyle = TEAM_HOME.shirt;
  ctx.beginPath();
  ctx.roundRect(x + 10, y + 12, 118, 40, 8);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 22px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(TEAM_HOME.name, x + 69, y + 33);
  // Away side, blue chip.
  ctx.fillStyle = TEAM_AWAY.shirt;
  ctx.beginPath();
  ctx.roundRect(x + panelW - 128, y + 12, 118, 40, 8);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillText(TEAM_AWAY.name, x + panelW - 69, y + 33);
  // Score, big in the middle.
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = `bold 34px ${FONT}`;
  ctx.fillText(`${match.scoreHome}  -  ${match.scoreAway}`, x + panelW / 2 - 52, y + 30);
  // Clock, to the right of the score.
  ctx.fillStyle = '#ffd23f';
  ctx.font = `bold 26px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(clockText(match), x + panelW / 2 + 62, y + 31);
  // Stamina bar of the controlled player, under the panel.
  const controlled = match.controlled;
  if (controlled !== null && match.screen !== SCREEN_TITLE) {
    const barW = 180;
    const barX = (PITCH.width - barW) / 2;
    const barY = y + panelH + 8;
    ctx.fillStyle = 'rgba(8, 20, 14, 0.75)';
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW, 12, 6);
    ctx.fill();
    ctx.fillStyle = controlled.stamina > 30 ? '#7ee081' : '#ff9f43';
    ctx.beginPath();
    ctx.roundRect(barX, barY, Math.max(12, (barW * controlled.stamina) / 100), 12, 6);
    ctx.fill();
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `bold 11px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('STAMINA', barX + barW + 8, barY + 7);
  }
}

function drawBanner(ctx, title, subtitle) {
  ctx.fillStyle = 'rgba(8, 20, 14, 0.72)';
  ctx.fillRect(0, CENTRE_Y - 110, PITCH.width, 220);
  ctx.fillStyle = PALETTE.banner;
  ctx.font = `bold 92px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, CENTRE_X, CENTRE_Y - 22);
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 30px ${FONT}`;
  ctx.fillText(subtitle, CENTRE_X, CENTRE_Y + 62);
}

function drawTitle(ctx, match) {
  drawBanner(ctx, 'SENJA CUP', 'GARUDA  vs  SAMUDRA  ·  5 lawan 5');
  ctx.fillStyle = '#ffffff';
  ctx.font = `24px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('WASD / panah bergerak  ·  SPASI tembak  ·  X oper  ·  SHIFT lari cepat', CENTRE_X, CENTRE_Y + 108);
  ctx.fillStyle = '#ffd23f';
  ctx.font = `bold 26px ${FONT}`;
  ctx.fillText('Tekan ENTER atau klik untuk kick-off', CENTRE_X, CENTRE_Y + 148);
  if (match.bestScore > 0) {
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `20px ${FONT}`;
    ctx.fillText(`Gol terbanyakmu dalam satu laga: ${match.bestScore}`, CENTRE_X, CENTRE_Y + 182);
  }
}

function drawFullTime(ctx, match) {
  const title = resultLine(match);
  drawBanner(ctx, 'FULL-TIME', `${TEAM_HOME.name} ${match.scoreHome} - ${match.scoreAway} ${TEAM_AWAY.name}  ·  ${title}`);
  ctx.fillStyle = '#ffd23f';
  ctx.font = `bold 26px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('Tekan ENTER untuk main lagi', CENTRE_X, CENTRE_Y + 148);
}

function drawGoal(ctx, match) {
  const scorer = match.lastScorer === TEAM_HOME ? TEAM_HOME.name : TEAM_AWAY.name;
  drawBanner(ctx, 'GOOOL!', `${scorer} mencetak gol  ·  menit ${match.lastGoalMinute}'  ·  ${match.scoreHome} - ${match.scoreAway}`);
}

/** Create the renderer, with its crowd laid out from `seed`. */
export function createRenderer(seed) {
  const dots = crowdDots(createRandom(seed * 7 + 3));
  return {
    draw(ctx, match) {
      const excitement = match.screen === SCREEN_GOAL ? 1 : match.screen === SCREEN_PLAY ? 0.35 : 0.12;
      drawStands(ctx, dots, excitement);
      drawPitch(ctx);
      drawGoals(ctx);
      for (const player of match.players) {
        drawPlayer(ctx, player, player === match.controlled, match.ball.carrier === player);
      }
      drawBall(ctx, match.ball);
      drawScoreboard(ctx, match);
      if (match.screen === SCREEN_TITLE) drawTitle(ctx, match);
      else if (match.screen === SCREEN_GOAL) drawGoal(ctx, match);
      else if (match.screen === SCREEN_FULLTIME) drawFullTime(ctx, match);
      else if (match.paused) {
        ctx.fillStyle = 'rgba(8, 20, 14, 0.6)';
        ctx.fillRect(0, 0, PITCH.width, PITCH.height);
        ctx.fillStyle = '#ffffff';
        ctx.font = `bold 56px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('JEDA  ·  tekan P untuk lanjut', CENTRE_X, CENTRE_Y);
      }
    },
  };
}
