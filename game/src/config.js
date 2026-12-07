// Every tuning number, colour and team fact in one place. The pitch is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule below
// depends on the screen size. A match lasts 120 real seconds, shown as 90 minutes.
export const PITCH = {
  width: 1280,
  height: 720,
  // The grass band the players run on; a margin around it holds the stands.
  marginX: 70,
  marginY: 64,
  lineWidth: 4,
  goalDepth: 34,
  goalHalfWidth: 78,
};

export const STEP = 1 / 60;
export const MATCH_SECONDS = 120;
export const MATCH_MINUTES = 90;
export const GOAL_CELEBRATION_SECONDS = 3;
export const PLAYERS_PER_TEAM = 5;

export const BALL = {
  radius: 11,
  friction: 0.985,
  stopSpeed: 12,
  dribbleDistance: 26,
  kickSpeed: 420,
  passSpeed: 560,
  shotSpeed: 880,
  shotLift: 0.35,
};

export const RUNNER = {
  radius: 17,
  walkSpeed: 250,
  sprintSpeed: 360,
  sprintDrain: 34,
  staminaRegen: 16,
  staminaShotCost: 12,
  acceleration: 2400,
  turnGrip: 0.82,
};

export const TEAM_HOME = {
  key: 'home',
  name: 'GARUDA',
  short: 'GRD',
  shirt: '#e63946',
  shirtDark: '#a8232e',
  shorts: '#ffffff',
  skin: ['#f2c79b', '#c98d5f', '#8a5a34', '#f0c297'],
  attackDirection: 1,
};

export const TEAM_AWAY = {
  key: 'away',
  name: 'SAMUDRA',
  short: 'SMD',
  shirt: '#2a6fd6',
  shirtDark: '#1c4d96',
  shorts: '#0f2a52',
  skin: ['#f2c79b', '#c98d5f', '#8a5a34', '#f0c297'],
  attackDirection: -1,
};

// Home-team shape (4 outfield + keeper), as fractions of the pitch, facing right.
export const FORMATION = [
  { role: 'keeper', x: 0.06, y: 0.5 },
  { role: 'defender', x: 0.26, y: 0.28 },
  { role: 'defender', x: 0.26, y: 0.72 },
  { role: 'midfielder', x: 0.46, y: 0.5 },
  { role: 'striker', x: 0.62, y: 0.5 },
];

export const PALETTE = {
  page: '#0c1a12',
  stand: '#12291c',
  standRow: '#1a3a28',
  grassLight: '#3da35a',
  grassDark: '#35894e',
  line: '#f4f7f2',
  hudPanel: 'rgba(8, 20, 14, 0.88)',
  hudText: '#f8faf7',
  hudMuted: '#b9c9bd',
  ball: '#ffffff',
  ballPanel: '#111111',
  banner: '#ffd23f',
  bannerText: '#1c1300',
  crowdDot: ['#f2c94c', '#e63946', '#2a6fd6', '#f8faf7', '#ff8c42'],
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

export const BEST_KEY = 'senja-cup.best-score';
