// Boot and the frame loop. The canvas always draws the 1280x720 pitch scaled
// to the window; the match runs on a fixed 60 Hz step, so play is the same on
// any display. With ?shot=start|play|goal|end the page instead stages that
// screenshot scene once and draws it still.
import { PITCH, STEP } from './config.js';
import { createSound } from './audio.js';
import { createInput } from './input.js';
import { createMatch, stepMatch } from './match.js';
import { createRenderer } from './render.js';
import { readShotQuery, stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
canvas.width = PITCH.width;
canvas.height = PITCH.height;

const sound = createSound();
const input = createInput(canvas);
const { shot, seed } = readShotQuery();
const match = createMatch(seed);
const renderer = createRenderer(seed);

function describe(match) {
  if (match.screen === 'title') return 'Senja Cup: Garuda lawan Samudra. Tekan Enter untuk kick-off.';
  if (match.screen === 'fulltime') return `Full-time: Garuda ${match.scoreHome}, Samudra ${match.scoreAway}.`;
  return `Garuda ${match.scoreHome}, Samudra ${match.scoreAway}, menit ${Math.min(90, Math.floor((match.elapsed / 120) * 90) + 1)}.`;
}

function drawFrame() {
  const scale = Math.min(window.innerWidth / PITCH.width, window.innerHeight / PITCH.height);
  canvas.style.width = `${Math.floor(PITCH.width * scale)}px`;
  canvas.style.height = `${Math.floor(PITCH.height * scale)}px`;
  renderer.draw(ctx, match);
  status.textContent = describe(match);
}

if (shot !== '') {
  // Screenshot mode: stage the scene, draw it once, and stop.
  stageShot(shot, match);
  drawFrame();
  document.title = `Senja Cup — ${shot}`;
} else {
  let last = performance.now();
  let accumulator = 0;
  window.addEventListener('pointerdown', () => sound.unlock(), { once: true });
  window.addEventListener('keydown', () => sound.unlock(), { once: true });

  function frame(now) {
    const elapsed = Math.min(0.1, (now - last) / 1000);
    last = now;
    accumulator += elapsed;
    while (accumulator >= STEP) {
      accumulator -= STEP;
      stepMatch(
        match,
        {
          direction: input.moveDirection(),
          sprinting: input.sprinting(),
          actions: input.takeActions(),
          clickTarget: input.takeClickTarget(),
        },
        sound,
        STEP,
      );
    }
    drawFrame();
    requestAnimationFrame(frame);
  }
  drawFrame();
  requestAnimationFrame(frame);
}
