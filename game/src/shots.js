// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the
// real rules forward from a fresh match for a fixed number of steps, steered
// by a simple autopilot that moves the home side's controlled player toward
// the ball and shoots near the goal, so the frame is what a short game really
// looks like and the same seed always gives the same frame.
import { BALL, MATCH_SECONDS, PITCH, STEP } from './config.js';
import { distance } from './random.js';
import { SCREEN_FULLTIME, SCREEN_GOAL, SCREEN_PLAY, SCREEN_TITLE, createMatch, startMatch, stepMatch } from './match.js';
import { kickBall } from './physics.js';
import { attackGoalX } from './ai.js';
import { TEAM_HOME } from './config.js';

const PLAY_SECONDS = 38;
const GOAL_LIMIT_SECONDS = 120;
const END_LIMIT_SECONDS = 300;
const SAMPLE = 1 / 30;

/** A silent sound object: screenshot scenes make no noise. */
const SILENT_SOUND = {
  unlock() {},
  kick() {},
  pass() {},
  whistle() {},
  cheer() {},
  startCrowdMurmur() {},
};

/** The autopilot's input for one step: chase the ball, dribble up the pitch
 *  with it, and shoot when in range. */
function autopilotInput(match) {
  const controlled = match.controlled;
  const ball = match.ball;
  let direction = { x: 0, y: 0 };
  let actions = 0;
  let sprint = false;
  if (controlled !== null) {
    if (ball.carrier === controlled) {
      // Dribble toward the goal, on a lane slightly off the centre.
      const goalX = attackGoalX(TEAM_HOME);
      const targetY = PITCH.height / 2 + (controlled.y < PITCH.height / 2 ? -50 : 50);
      const dx = goalX - controlled.x;
      const dy = targetY - controlled.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 12) direction = { x: dx / dist, y: dy / dist };
      sprint = dist > 200;
      const goalDist = distance(ball.x, ball.y, goalX, PITCH.height / 2);
      if (goalDist < 250) actions |= 1;
    } else {
      const dx = ball.x - controlled.x;
      const dy = ball.y - controlled.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 12) direction = { x: dx / dist, y: dy / dist };
      sprint = dist > 200;
    }
  }
  return { direction, sprinting: sprint, actions, clickTarget: null };
}

/** Run the match forward `seconds` with the autopilot, or until `stop` says so. */
function simulate(match, seconds, stop) {
  const steps = Math.floor(seconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    stepMatch(match, autopilotInput(match), SILENT_SOUND, STEP);
    if (stop !== null && stop(match)) break;
  }
}

/**
 * Set `match` to the named scene (start, play, goal or end; any other name is
 * start) and return the screen to show. The goal scene keeps simulating until
 * a goal actually happens, so its banner is real.
 */
export function stageShot(name, match) {
  if (name === 'play') {
    startMatch(match, SILENT_SOUND);
    simulate(match, PLAY_SECONDS, null);
    // If the frame landed on a goal celebration, play on until open play
    // resumes, so this scene shows the game in motion, not a banner.
    if (match.screen !== SCREEN_PLAY) {
      simulate(match, 15, (m) => m.screen === SCREEN_PLAY);
    }
    return SCREEN_PLAY;
  }
  if (name === 'goal') {
    startMatch(match, SILENT_SOUND);
    simulate(match, GOAL_LIMIT_SECONDS, (m) => m.screen === SCREEN_GOAL);
    if (match.screen !== SCREEN_GOAL) {
      // No goal came in open play: restart and take a direct shot from a
      // set piece, through the same kick and goal rules, so the scene still
      // shows a real celebration.
      startMatch(match, SILENT_SOUND);
      const taker = match.players.find((p) => p.team === TEAM_HOME && p.role === 'striker');
      taker.x = PITCH.width / 2 + 320;
      taker.y = PITCH.height / 2 - 40;
      taker.facingX = 1;
      taker.facingY = 0;
      match.ball.carrier = taker;
      match.ball.x = taker.x + 26;
      match.ball.y = taker.y;
      const target = { x: PITCH.width - PITCH.marginX, y: PITCH.height / 2 + PITCH.goalHalfWidth - 18 };
      match.ball.liftVelocity = BALL.shotSpeed * BALL.shotLift;
      kickBall(match.ball, taker, target.x, target.y, BALL.shotSpeed);
      simulate(match, 5, (m) => m.screen === SCREEN_GOAL);
    }
    return match.screen === SCREEN_GOAL ? SCREEN_GOAL : SCREEN_PLAY;
  }
  if (name === 'end') {
    startMatch(match, SILENT_SOUND);
    simulate(match, END_LIMIT_SECONDS, (m) => m.screen === SCREEN_FULLTIME);
    return match.screen === SCREEN_FULLTIME ? SCREEN_FULLTIME : SCREEN_PLAY;
  }
  // Start: the title screen over a fresh kickoff, both teams on their spots
  // and the ball on the centre spot, 0-0 on the clock.
  startMatch(match, SILENT_SOUND);
  match.screen = SCREEN_TITLE;
  return SCREEN_TITLE;
}

/** The URL query of this page, e.g. { shot: 'play', seed: '7' }. */
export function readShotQuery() {
  const params = new URLSearchParams(window.location.search);
  return {
    shot: params.get('shot') ?? '',
    seed: Number(params.get('seed') ?? '1') || 1,
  };
}
