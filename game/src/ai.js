// Team intelligence: where each player runs, when the away team shoots or
// passes, and how the keeper reads the ball. The human side uses the same
// helpers for its off-ball players; only the ball carrier is human-driven.
import { BALL, PITCH, RUNNER, TEAM_AWAY, TEAM_HOME } from './config.js';
import { clamp, distance } from './random.js';
import { kickBall, nearestToBall, steerPlayer } from './physics.js';

const FIELD_LEFT = PITCH.marginX;
const FIELD_RIGHT = PITCH.width - PITCH.marginX;
const FIELD_TOP = PITCH.marginY;
const FIELD_BOTTOM = PITCH.height - PITCH.marginY;

/** The goal a team attacks: home shoots right, away shoots left. */
export function attackGoalX(team) {
  return team === TEAM_HOME ? FIELD_RIGHT : FIELD_LEFT;
}

/** The goal a team defends. */
export function defendGoalX(team) {
  return team === TEAM_HOME ? FIELD_LEFT : FIELD_RIGHT;
}

/** How far along the pitch the ball is toward `team`'s attack, 0 to 1. */
export function attackProgress(team, ball) {
  const span = FIELD_RIGHT - FIELD_LEFT;
  if (team === TEAM_HOME) return (ball.x - FIELD_LEFT) / span;
  return (FIELD_RIGHT - ball.x) / span;
}

/**
 * Where a player should stand when its team has the ball: its formation spot,
 * pushed up the pitch as the ball advances, so the team shapes a move instead
 * of crowding the ball.
 */
export function supportSpot(player, ball) {
  const progress = attackProgress(player.team, ball);
  const push = (progress - 0.5) * 320 * player.team.attackDirection;
  const spread = player.role === 'striker' ? 90 : 40;
  return {
    x: clamp(player.homeX + push, FIELD_LEFT + 30, FIELD_RIGHT - 30),
    y: clamp(player.homeY + (ball.y - PITCH.height / 2) * 0.25, FIELD_TOP + 30, FIELD_BOTTOM - 30),
    spread,
  };
}

/**
 * Where a player should stand when the other team has the ball: between the
 * ball and its own goal, with a presser closing down.
 */
export function defendSpot(player, ball, isPresser) {
  const goalX = defendGoalX(player.team);
  const midX = (ball.x + goalX) / 2;
  const midY = (ball.y + PITCH.height / 2) / 2;
  if (isPresser) return { x: ball.x, y: ball.y };
  return {
    x: clamp(midX + (player.homeX - PITCH.width / 2) * 0.3, FIELD_LEFT + 30, FIELD_RIGHT - 30),
    y: clamp(midY + (player.homeY - PITCH.height / 2) * 0.3, FIELD_TOP + 30, FIELD_BOTTOM - 30),
  };
}

/** The keeper's spot: on the line of its goal, tracking the ball's height, and
 *  stepping out to narrow the angle when the ball comes close. */
export function keeperSpot(player, ball) {
  const goalX = defendGoalX(player.team);
  const inward = player.team === TEAM_HOME ? 26 : -26;
  const ballCloseness = 1 - clamp(distance(ball.x, ball.y, goalX, PITCH.height / 2) / 700, 0, 1);
  const rush = ballCloseness > 0.45 ? (ballCloseness - 0.45) * 90 : 0;
  return {
    x: goalX + inward + (PITCH.width / 2 - goalX) * 0.08 * ballCloseness + (player.team === TEAM_HOME ? rush : -rush),
    y: clamp(PITCH.height / 2 + (ball.y - PITCH.height / 2) * 0.7, PITCH.height / 2 - 70, PITCH.height / 2 + 70),
  };
}

/** The best teammate to pass to: the one furthest up the pitch with a lane. */
export function pickPassTarget(players, passer) {
  let best = null;
  let bestScore = -Infinity;
  for (const mate of players) {
    if (mate.team !== passer.team || mate === passer) continue;
    const forward = (mate.x - passer.x) * passer.team.attackDirection;
    const dist = distance(passer.x, passer.y, mate.x, mate.y);
    if (dist < 60) continue;
    const score = forward * 1.6 - dist * 0.25;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

/**
 * Decide what an AI ball carrier does. Returns 'shoot' when close enough to
 * try the goal, 'pass' when a teammate is better placed, else null (dribble).
 */
export function carrierDecision(player, ball, players, random) {
  const goalX = attackGoalX(player.team);
  const goalDist = distance(ball.x, ball.y, goalX, PITCH.height / 2);
  const progress = attackProgress(player.team, ball);
  if (goalDist < 270 && random() < 0.22) return 'shoot';
  if (progress > 0.45 && random() < 0.35) {
    const target = pickPassTarget(players, player);
    if (target !== null) return 'pass';
  }
  if (goalDist < 420 && random() < 0.18) return 'shoot';
  return null;
}

/** Aim a shot: at the far corner of the goal, with a little error, and
 *  sometimes just wide of the post, as a hurried shot is. */
export function shotTarget(player, random) {
  const goalX = attackGoalX(player.team);
  const farCorner = player.y < PITCH.height / 2
    ? PITCH.height / 2 + PITCH.goalHalfWidth - 18
    : PITCH.height / 2 - PITCH.goalHalfWidth + 18;
  const wide = random() < 0.25;
  const outside = (farCorner > PITCH.height / 2 ? 1 : -1) * (wide ? 26 + random() * 22 : 0);
  return {
    x: goalX,
    y: farCorner + outside + (random() - 0.5) * 56,
  };
}

/**
 * Move every player that is not the human-controlled carrier. `controlled` is
 * the human's player (or null for the autopilot, where everyone is AI).
 * `onKick` is called with (player, kind, target) when an AI carrier shoots or
 * passes, so the match can play the sound and charge stamina.
 */
export function runTeamAI(players, ball, controlled, random, dt, onKick) {
  const carrier = ball.carrier;
  const presser = carrier === null ? null : nearestToBall(players, carrier.team === TEAM_HOME ? TEAM_AWAY : TEAM_HOME, ball);

  for (const player of players) {
    if (player === controlled) continue;
    if (carrier === player) {
      // AI carrier: dribble toward the goal, shoot or pass when it pays.
      const goalX = attackGoalX(player.team);
      const decision = carrierDecision(player, ball, players, random);
      if (decision === 'shoot') {
        const target = shotTarget(player, random);
        ball.liftVelocity = BALL.shotSpeed * BALL.shotLift;
        kickBall(ball, player, target.x, target.y, BALL.shotSpeed);
        onKick(player, 'shoot', target);
        continue;
      }
      if (decision === 'pass') {
        const target = pickPassTarget(players, player);
        if (target !== null) {
          target.receiving = true;
          kickBall(ball, player, target.x, target.y, BALL.passSpeed);
          onKick(player, 'pass', target);
          continue;
        }
      }
      const laneY = clamp(ball.y + (goalX > ball.x ? 60 : -60) * 0.3, FIELD_TOP + 40, FIELD_BOTTOM - 40);
      steerPlayer(player, goalX, laneY, RUNNER.walkSpeed * 1.25, dt);
      continue;
    }
    if (player.role === 'keeper') {
      const spot = keeperSpot(player, ball);
      steerPlayer(player, spot.x, spot.y, RUNNER.walkSpeed * 1.05, dt);
      continue;
    }
    if (carrier !== null && carrier.team === player.team) {
      const spot = supportSpot(player, ball);
      steerPlayer(player, spot.x, spot.y, RUNNER.walkSpeed * 0.9, dt);
    } else if (carrier !== null) {
      const spot = defendSpot(player, ball, player === presser);
      const speed = player === presser ? RUNNER.sprintSpeed * 0.92 : RUNNER.walkSpeed * 0.9;
      steerPlayer(player, spot.x, spot.y, speed, dt);
    } else {
      // Loose ball: the nearest player of each team chases it.
      const nearest = nearestToBall(players, player.team, ball);
      if (nearest === player) {
        steerPlayer(player, ball.x, ball.y, RUNNER.sprintSpeed * 0.9, dt);
      } else {
        const spot = defendSpot(player, ball, false);
        steerPlayer(player, spot.x, spot.y, RUNNER.walkSpeed * 0.85, dt);
      }
    }
  }
}
