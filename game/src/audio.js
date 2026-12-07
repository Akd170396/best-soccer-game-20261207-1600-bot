// All sound comes from the Web Audio API, synthesised on the spot: short
// oscillator blips for kicks and whistles, filtered noise for the crowd. No
// audio files, no network. Sound starts only after the first user gesture,
// as browsers require.
export function createSound() {
  let context = null;
  let crowdGain = null;
  let crowdSource = null;

  function ensureContext() {
    if (context !== null) return context;
    const AudioContext = window.AudioContext ?? window.webkitAudioContext;
    if (!AudioContext) return null;
    context = new AudioContext();
    return context;
  }

  /** A short tone that slides from `fromHz` to `toHz` over `seconds`. */
  function blip(fromHz, toHz, seconds, volume, type = 'sine') {
    const ctx = ensureContext();
    if (ctx === null) return;
    if (ctx.state === 'suspended') void ctx.resume();
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(fromHz, ctx.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, toHz), ctx.currentTime + seconds);
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + seconds);
    oscillator.connect(gain).connect(ctx.destination);
    oscillator.start();
    oscillator.stop(ctx.currentTime + seconds);
  }

  /** A burst of white noise through a band-pass filter, for kicks and cheers. */
  function noise(seconds, volume, filterHz) {
    const ctx = ensureContext();
    if (ctx === null) return;
    if (ctx.state === 'suspended') void ctx.resume();
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterHz;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + seconds);
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start();
  }

  return {
    /** Unlock audio on the first gesture; safe to call on every pointer/key event. */
    unlock() {
      ensureContext();
    },
    kick(power) {
      blip(190, 70, 0.09, 0.22 + power * 0.25, 'triangle');
      noise(0.06, 0.12 + power * 0.15, 900);
    },
    pass() {
      blip(320, 210, 0.07, 0.14, 'triangle');
    },
    whistle(long) {
      blip(2350, 2350, long ? 0.7 : 0.22, 0.16, 'square');
      blip(2480, 2480, long ? 0.7 : 0.22, 0.1, 'square');
    },
    /** The crowd swells for a few seconds after a goal. */
    cheer() {
      noise(2.6, 0.32, 700);
      blip(523, 784, 0.5, 0.08, 'sine');
    },
    /** A low, continuous murmur under play; call once, it fades in by itself. */
    startCrowdMurmur() {
      const ctx = ensureContext();
      if (ctx === null || crowdSource !== null) return;
      const length = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
      crowdSource = ctx.createBufferSource();
      crowdSource.buffer = buffer;
      crowdSource.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      crowdGain = ctx.createGain();
      crowdGain.gain.setValueAtTime(0.0, ctx.currentTime);
      crowdGain.gain.linearRampToValueAtTime(0.035, ctx.currentTime + 2);
      crowdSource.connect(filter).connect(crowdGain).connect(ctx.destination);
      crowdSource.start();
    },
  };
}
