// The match itself: its screens, its clock, its score, and who controls the
// ball. A match is title -> kickoff -> play -> (goal -> kickoff) -> full-time,
// and Enter restarts from full-time.
import {
  BALL,
  FORMATION,
  GOAL_CELEBRATION_SECONDS,
  MATCH_MINUTES,
  MATCH_SECONDS,
  PITCH,
  PLAYERS_PER_TEAM,
  RUNNER,
  STEP,
  TEAM_AWAY,
  TEAM_HOME,
} from './config.js';
import { clamp, createRandom, distance, pick } from './random.js';
import { createBall, createPlayer, GOAL_AWAY, GOAL_HOME, GOAL_NONE, integratePlayer, kickBall, nearestToBall, separatePlayers, stepBall, steerPlayer, tryTrap } from './physics.js';
import { attackGoalX, pickPassTarget, runTeamAI, shotTarget } from './ai.js';
import { ACTION_CONFIRM, ACTION_PASS, ACTION_PAUSE, ACTION_SHOOT } from './input.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_GOAL = 'goal';
export const SCREEN_FULLTIME = 'fulltime';

const FIELD_LEFT = PITCH.marginX;
const FIELD_RIGHT = PITCH.width - PITCH.marginX;

/** Build a full squad for a team: keeper first, then outfield by formation. */
function buildSquad(team) {
  const squad = [];
  const numbers = [1, 2, 3, 8, 9];
  for (let i = 0; i < PLAYERS_PER_TEAM; i += 1) {
    const spot = FORMATION[i];
    const mirrored = {
      x: team.attackDirection === 1 ? spot.x : 1 - spot.x,
      y: spot.y,
    };
    squad.push(createPlayer(team, spot.role, mirrored.x, mirrored.y, team.skin[i % team.skin.length], numbers[i]));
  }
  return squad;
}

/** A fresh match: squads on their spots, ball at centre, clock at zero. */
export function createMatch(seed) {
  const random = createRandom(seed);
  const home = buildSquad(TEAM_HOME);
  const away = buildSquad(TEAM_AWAY);
  const match = {
    random,
    players: [...home, ...away],
    ball: createBall(),
    screen: SCREEN_TITLE,
    scoreHome: 0,
    scoreAway: 0,
    elapsed: 0,
    celebrationTimer: 0,
    lastScorer: null,
    lastGoalMinute: 0,
    paused: false,
    // The human's player: whoever is nearest the ball on the home team.
    controlled: null,
    bestScore: 0,
    kickoffTeam: TEAM_HOME,
    goalFlash: 0,
  };
  match.controlled = nearestToBall(match.players, TEAM_HOME, match.ball);
  return match;
}

/** The match minute the clock shows, 1 to 90. */
export function matchMinute(match) {
  return Math.min(MATCH_MINUTES, Math.floor((match.elapsed / MATCH_SECONDS) * MATCH_MINUTES) + 1);
}

/** The clock text, e.g. "67'". */
export function clockText(match) {
  return `${matchMinute(match)}'`;
}

/** Put everyone back on their spots for a kickoff to `team`. */
export function resetForKickoff(match, team) {
  for (const player of match.players) {
    player.x = player.homeX;
    player.y = player.homeY;
    player.vx = 0;
    player.vy = 0;
    player.stamina = Math.max(player.stamina, 60);
    player.receiving = false;
    player.clickX = null;
    player.clickY = null;
  }
  match.ball = createBall();
  const taker = match.players.find((p) => p.team === team && p.role === 'striker');
  match.ball.carrier = taker ?? null;
  if (taker !== null) {
    taker.x = PITCH.width / 2 - team.attackDirection * 30;
    taker.y = PITCH.height / 2;
  }
  match.kickoffTeam = team;
  match.controlled = team === TEAM_HOME ? taker : nearestToBall(match.players, TEAM_HOME, match.ball);
}

/** Start the match from the title screen. */
export function startMatch(match, sound) {
  resetForKickoff(match, TEAM_HOME);
  match.screen = SCREEN_PLAY;
  match.elapsed = 0;
  match.scoreHome = 0;
  match.scoreAway = 0;
  match.lastScorer = null;
  sound.whistle(false);
  sound.startCrowdMurmur();
}

/** Handle a goal: score it, celebrate, then kick off to the other team. */
function onGoal(match, which, sound) {
  if (which === GOAL_HOME) {
    match.scoreHome += 1;
    match.lastScorer = TEAM_HOME;
  } else {
    match.scoreAway += 1;
    match.lastScorer = TEAM_AWAY;
  }
  match.lastGoalMinute = matchMinute(match);
  match.screen = SCREEN_GOAL;
  match.celebrationTimer = GOAL_CELEBRATION_SECONDS;
  match.goalFlash = 1;
  sound.cheer();
  sound.whistle(false);
}

/** Drive the human's player from keys or a mouse click. */
function driveControlled(match, direction, sprinting, clickTarget, dt) {
  const player = match.controlled;
  if (player === null) return;
  if (clickTarget !== null) {
    player.clickX = clickTarget.x;
    player.clickY = clickTarget.y;
  }
  let tx;
  let ty;
  let speed = RUNNER.walkSpeed;
  if (direction.x !== 0 || direction.y !== 0) {
    player.clickX = null;
    player.clickY = null;
    tx = player.x + direction.x * 60;
    ty = player.y + direction.y * 60;
  } else if (player.clickX !== null) {
    tx = player.clickX;
    ty = player.clickY;
    if (distance(player.x, player.y, tx, ty) < 14) {
      player.clickX = null;
      player.clickY = null;
      return;
    }
  } else {
    return;
  }
  const wantsSprint = sprinting && player.stamina > 1;
  if (wantsSprint) {
    // Dribbling with the ball is slower than running free.
    speed = match.ball.carrier === player ? 330 : RUNNER.sprintSpeed;
    player.stamina = clamp(player.stamina - RUNNER.sprintDrain * dt, 0, 100);
  } else {
    player.stamina = clamp(player.stamina + RUNNER.staminaRegen * dt, 0, 100);
  }
  steerPlayer(player, tx, ty, speed, dt);
}

/** The human shoots: power grows with stamina, the ball rises a little. */
function humanShoot(match, sound) {
  const player = match.controlled;
  const ball = match.ball;
  if (player === null || ball.carrier !== player) return;
  const target = shotTarget(player, match.random);
  const power = 0.75 + (player.stamina / 100) * 0.25;
  ball.liftVelocity = BALL.shotSpeed * BALL.shotLift * power;
  kickBall(ball, player, target.x, target.y, BALL.shotSpeed * power);
  player.stamina = clamp(player.stamina - RUNNER.staminaShotCost, 0, 100);
  sound.kick(power);
}

/** The human passes to the best-placed teammate. */
function humanPass(match, sound) {
  const player = match.controlled;
  const ball = match.ball;
  if (player === null || ball.carrier !== player) return;
  const target = pickPassTarget(match.players, player);
  if (target === null) return;
  target.receiving = true;
  kickBall(ball, player, target.x, target.y, BALL.passSpeed);
  sound.pass();
}

/**
 * One fixed step of the match. `input` carries the human's direction, sprint,
 * one-shot actions and click target; `sound` plays the match's noises.
 * Returns nothing; the match's `screen` and score carry the result.
 */
export function stepMatch(match, input, sound, dt = STEP) {
  if (match.screen === SCREEN_TITLE) {
    if (input.actions & ACTION_CONFIRM) startMatch(match, sound);
    return;
  }
  if (match.screen === SCREEN_FULLTIME) {
    if (input.actions & ACTION_CONFIRM) startMatch(match, sound);
    return;
  }
  if (input.actions & ACTION_PAUSE) {
    match.paused = !match.paused;
    return;
  }
  if (match.paused) return;

  if (match.screen === SCREEN_GOAL) {
    match.celebrationTimer -= dt;
    match.goalFlash = Math.max(0, match.goalFlash - dt * 0.8);
    if (match.celebrationTimer <= 0) {
      resetForKickoff(match, match.lastScorer === TEAM_HOME ? TEAM_AWAY : TEAM_HOME);
      match.screen = SCREEN_PLAY;
    }
    return;
  }

  // Play: the clock runs, and the match can end.
  match.elapsed += dt;
  if (match.elapsed >= MATCH_SECONDS) {
    match.elapsed = MATCH_SECONDS;
    match.screen = SCREEN_FULLTIME;
    match.bestScore = Math.max(match.bestScore, match.scoreHome);
    sound.whistle(true);
    return;
  }

  const ball = match.ball;

  // The human's player always moves under their keys, whether attacking or
  // chasing back; shooting and passing only work with the ball at their feet.
  if (match.controlled !== null) {
    driveControlled(match, input.direction, input.sprinting, input.clickTarget, dt);
    if (ball.carrier === match.controlled) {
      if (input.actions & ACTION_SHOOT) humanShoot(match, sound);
      else if (input.actions & ACTION_PASS) humanPass(match, sound);
    }
  }

  runTeamAI(match.players, ball, match.controlled, match.random, dt, (player, kind) => {
    if (kind === 'shoot') sound.kick(1);
    else sound.pass();
    player.stamina = clamp(player.stamina - (kind === 'shoot' ? RUNNER.staminaShotCost : 4), 0, 100);
  });

  for (const player of match.players) {
    if (player !== match.controlled) {
      player.stamina = clamp(player.stamina + RUNNER.staminaRegen * 0.6 * dt, 0, 100);
    }
    integratePlayer(player, dt);
  }
  for (let i = 0; i < match.players.length; i += 1) {
    for (let j = i + 1; j < match.players.length; j += 1) {
      separatePlayers(match.players[i], match.players[j]);
    }
  }

  // A tackle: an opponent glued to the carrier can poke the ball loose.
  if (ball.carrier !== null) {
    const carrier = ball.carrier;
    for (const opponent of match.players) {
      if (opponent.team === carrier.team) continue;
      if (distance(opponent.x, opponent.y, carrier.x, carrier.y) < RUNNER.radius + 16
        && match.random() < 0.025) {
        const away = Math.atan2(carrier.y - opponent.y, carrier.x - opponent.x);
        ball.vx = Math.cos(away) * 320;
        ball.vy = Math.sin(away) * 320;
        ball.carrier = null;
        sound.kick(0.4);
        break;
      }
    }
  }

  const goal = stepBall(ball, dt);
  if (goal !== GOAL_NONE) {
    onGoal(match, goal, sound);
    return;
  }
  tryTrap(ball, match.players);

  // Control follows the ball: the nearest home player to it.
  if (ball.carrier !== null && ball.carrier.team === TEAM_HOME) {
    match.controlled = ball.carrier;
  } else if (ball.carrier === null) {
    match.controlled = nearestToBall(match.players, TEAM_HOME, ball);
  }
}

/** The result line for the full-time screen. */
export function resultLine(match) {
  if (match.scoreHome > match.scoreAway) return 'GARUDA MENANG!';
  if (match.scoreHome < match.scoreAway) return 'SAMUDRA MENANG!';
  return 'IMBANG!';
}
