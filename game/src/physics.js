// Movement, collisions and goal detection. Everything here is pure motion:
// the match module decides what a goal or a kick means.
import { BALL, PITCH, RUNNER } from './config.js';
import { clamp, distance } from './random.js';

export const GOAL_NONE = 0;
export const GOAL_HOME = 1;
export const GOAL_AWAY = 2;

const FIELD_LEFT = PITCH.marginX;
const FIELD_RIGHT = PITCH.width - PITCH.marginX;
const FIELD_TOP = PITCH.marginY;
const FIELD_BOTTOM = PITCH.height - PITCH.marginY;
const GOAL_TOP = PITCH.height / 2 - PITCH.goalHalfWidth;
const GOAL_BOTTOM = PITCH.height / 2 + PITCH.goalHalfWidth;

/** A fresh ball at the centre spot, at rest. */
export function createBall() {
  return {
    x: PITCH.width / 2,
    y: PITCH.height / 2,
    vx: 0,
    vy: 0,
    // How high the ball is above the grass, for a shot that rises.
    lift: 0,
    liftVelocity: 0,
    carrier: null,
    // The team that last kicked the ball, while it is still travelling fast:
    // opponents cannot trap a fast ball, so a shot reaches the goal.
    kickTeam: null,
  };
}

/** A fresh player of `team` at a formation spot (fractions of the pitch). */
export function createPlayer(team, role, spotX, spotY, skin, number) {
  return {
    team,
    role,
    number,
    homeX: FIELD_LEFT + spotX * (FIELD_RIGHT - FIELD_LEFT),
    homeY: FIELD_TOP + spotY * (FIELD_BOTTOM - FIELD_TOP),
    x: FIELD_LEFT + spotX * (FIELD_RIGHT - FIELD_LEFT),
    y: FIELD_TOP + spotY * (FIELD_BOTTOM - FIELD_TOP),
    vx: 0,
    vy: 0,
    facingX: team.attackDirection,
    facingY: 0,
    stamina: 100,
    skin,
    // Where a mouse click told this player to run, if anywhere.
    clickX: null,
    clickY: null,
    // A pass in flight toward this player, if one is coming.
    receiving: false,
  };
}

/** Steer a player toward (tx, ty) at `speed`, with smooth acceleration. */
export function steerPlayer(player, tx, ty, speed, dt) {
  const dx = tx - player.x;
  const dy = ty - player.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 4) {
    player.vx *= 0.8;
    player.vy *= 0.8;
    return;
  }
  const wantX = (dx / dist) * speed;
  const wantY = (dy / dist) * speed;
  player.vx += (wantX - player.vx) * Math.min(1, RUNNER.acceleration * dt / speed);
  player.vy += (wantY - player.vy) * Math.min(1, RUNNER.acceleration * dt / speed);
  player.facingX = dx / dist;
  player.facingY = dy / dist;
}

/** Move a player by its velocity and keep it inside the pitch. */
export function integratePlayer(player, dt) {
  player.x = clamp(player.x + player.vx * dt, FIELD_LEFT + RUNNER.radius, FIELD_RIGHT - RUNNER.radius);
  player.y = clamp(player.y + player.vy * dt, FIELD_TOP + RUNNER.radius, FIELD_BOTTOM - RUNNER.radius);
}

/** Keep two players from overlapping; push them apart along their centres. */
export function separatePlayers(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const min = RUNNER.radius * 2 - 2;
  if (dist >= min || dist === 0) return;
  const push = (min - dist) / 2;
  const nx = dx / dist;
  const ny = dy / dist;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
}

/** Kick the ball from `player` toward (tx, ty) at `speed`. */
export function kickBall(ball, player, tx, ty, speed) {
  const dx = tx - player.x;
  const dy = ty - player.y;
  const dist = Math.hypot(dx, dy) || 1;
  ball.vx = (dx / dist) * speed;
  ball.vy = (dy / dist) * speed;
  ball.carrier = null;
  ball.kickTeam = player.team;
}

/**
 * Advance the ball one step. Returns GOAL_HOME when the reds score (ball in the
 * right-hand goal), GOAL_AWAY when the blues score, else GOAL_NONE. The ball
 * bounces off the touchlines and the wall behind each goal, but passes through
 * a goal mouth.
 */
export function stepBall(ball, dt) {
  if (ball.carrier !== null) {
    ball.x = ball.carrier.x + ball.carrier.facingX * BALL.dribbleDistance;
    ball.y = ball.carrier.y + ball.carrier.facingY * BALL.dribbleDistance;
    ball.vx = ball.carrier.vx;
    ball.vy = ball.carrier.vy;
    ball.kickTeam = null;
    return GOAL_NONE;
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.vx *= BALL.friction;
  ball.vy *= BALL.friction;
  if (Math.abs(ball.vx) < BALL.stopSpeed) ball.vx = 0;
  if (Math.abs(ball.vy) < BALL.stopSpeed) ball.vy = 0;
  if (Math.hypot(ball.vx, ball.vy) < 260) ball.kickTeam = null;

  // A shot that rises comes back down.
  if (ball.lift > 0 || ball.liftVelocity !== 0) {
    ball.lift += ball.liftVelocity * dt;
    ball.liftVelocity -= 260 * dt;
    if (ball.lift <= 0) {
      ball.lift = 0;
      ball.liftVelocity = 0;
    }
  }

  // Touchlines: bounce.
  if (ball.y < FIELD_TOP + BALL.radius) {
    ball.y = FIELD_TOP + BALL.radius;
    ball.vy = Math.abs(ball.vy) * 0.7;
  } else if (ball.y > FIELD_BOTTOM - BALL.radius) {
    ball.y = FIELD_BOTTOM - BALL.radius;
    ball.vy = -Math.abs(ball.vy) * 0.7;
  }
  // Goal lines: through the mouth is a goal, anywhere else bounces.
  if (ball.x < FIELD_LEFT + BALL.radius) {
    if (ball.y > GOAL_TOP && ball.y < GOAL_BOTTOM) return GOAL_AWAY;
    ball.x = FIELD_LEFT + BALL.radius;
    ball.vx = Math.abs(ball.vx) * 0.7;
  } else if (ball.x > FIELD_RIGHT - BALL.radius) {
    if (ball.y > GOAL_TOP && ball.y < GOAL_BOTTOM) return GOAL_HOME;
    ball.x = FIELD_RIGHT - BALL.radius;
    ball.vx = -Math.abs(ball.vx) * 0.7;
  }
  return GOAL_NONE;
}

/** The nearest player of `team` to the ball, among `players`. */
export function nearestToBall(players, team, ball) {
  let best = null;
  let bestDist = Infinity;
  for (const player of players) {
    if (player.team !== team) continue;
    const d = distance(player.x, player.y, ball.x, ball.y);
    if (d < bestDist) {
      bestDist = d;
      best = player;
    }
  }
  return best;
}

/**
 * Give the ball to a player standing close enough to trap it. A fast ball
 * (still carrying its kicker's team) can only be trapped by a teammate of
 * that team, so a shot or a firm pass travels; the one exception is the
 * keeper, who may dive on a fast ball within reach and save it.
 */
export function tryTrap(ball, players) {
  if (ball.carrier !== null) return;
  const speed = Math.hypot(ball.vx, ball.vy);
  for (const player of players) {
    const reach = RUNNER.radius + BALL.radius + 2 + (player.role === 'keeper' ? 26 : 0);
    const isOpponent = ball.kickTeam !== null && player.team !== ball.kickTeam;
    if (isOpponent && player.role !== 'keeper' && speed > 260) continue;
    if (distance(player.x, player.y, ball.x, ball.y) < reach) {
      ball.carrier = player;
      ball.vx = 0;
      ball.vy = 0;
      ball.lift = 0;
      ball.liftVelocity = 0;
      ball.kickTeam = null;
      return;
    }
  }
}
