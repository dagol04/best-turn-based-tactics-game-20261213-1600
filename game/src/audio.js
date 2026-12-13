// Sable Banner — synthesized sound. No audio files: every effect is a few
// oscillators and filtered noise, composed for this game.

let ctx = null;
let muted = false;

export function setMuted(value) {
  muted = value;
  return muted;
}
export function isMuted() {
  return muted;
}

/** Create/resume the context on a user gesture (browser autoplay rules). */
export function wakeAudio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone({ freq, end, type = 'sine', dur = 0.18, gain = 0.16, delay = 0 }) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (end) osc.frequency.exponentialRampToValueAtTime(Math.max(30, end), t0 + dur);
  amp.gain.setValueAtTime(0, t0);
  amp.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
  osc.connect(amp).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noise({ dur = 0.16, gain = 0.14, delay = 0, low = 400, high = 2400 }) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime((low + high) / 2, t0);
  filter.frequency.exponentialRampToValueAtTime(low, t0 + dur);
  filter.Q.value = 0.8;
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
  src.connect(filter).connect(amp).connect(ctx.destination);
  src.start(t0);
}

export const sfx = {
  select() { tone({ freq: 660, end: 880, type: 'triangle', dur: 0.09, gain: 0.08 }); },
  step() { noise({ dur: 0.07, gain: 0.05, low: 300, high: 900 }); },
  move() {
    noise({ dur: 0.22, gain: 0.07, low: 500, high: 1600 });
    tone({ freq: 392, end: 523, type: 'triangle', dur: 0.16, gain: 0.06 });
  },
  sword() {
    noise({ dur: 0.14, gain: 0.16, low: 1800, high: 5200 });
    tone({ freq: 1240, end: 420, type: 'square', dur: 0.12, gain: 0.05 });
  },
  bow() {
    tone({ freq: 980, end: 300, type: 'sawtooth', dur: 0.16, gain: 0.045 });
    noise({ dur: 0.18, gain: 0.08, low: 1200, high: 4200 });
  },
  magic() {
    tone({ freq: 523, end: 1046, type: 'sine', dur: 0.28, gain: 0.11 });
    tone({ freq: 784, end: 1568, type: 'sine', dur: 0.28, gain: 0.07, delay: 0.05 });
  },
  hit() {
    noise({ dur: 0.13, gain: 0.18, low: 220, high: 1100 });
    tone({ freq: 150, end: 70, type: 'triangle', dur: 0.16, gain: 0.16 });
  },
  crit() {
    sfx.sword();
    tone({ freq: 1568, end: 2093, type: 'square', dur: 0.2, gain: 0.07, delay: 0.03 });
    noise({ dur: 0.25, gain: 0.2, low: 300, high: 2000, delay: 0.02 });
  },
  miss() { noise({ dur: 0.16, gain: 0.09, low: 900, high: 3000 }); },
  heal() {
    [523, 659, 784].forEach((f, i) =>
      tone({ freq: f, type: 'sine', dur: 0.32, gain: 0.09, delay: i * 0.09 }));
  },
  brace() { tone({ freq: 196, end: 147, type: 'triangle', dur: 0.25, gain: 0.14 }); },
  death() {
    tone({ freq: 330, end: 82, type: 'sawtooth', dur: 0.5, gain: 0.1 });
    noise({ dur: 0.4, gain: 0.1, low: 160, high: 700 });
  },
  turn() { tone({ freq: 587, end: 880, type: 'triangle', dur: 0.14, gain: 0.09 }); },
  enemyTurn() { tone({ freq: 220, end: 165, type: 'triangle', dur: 0.22, gain: 0.1 }); },
  victory() {
    [392, 523, 659, 784, 1046].forEach((f, i) =>
      tone({ freq: f, type: 'triangle', dur: 0.5, gain: 0.13, delay: i * 0.13 }));
  },
  defeat() {
    [392, 370, 311, 262].forEach((f, i) =>
      tone({ freq: f, type: 'triangle', dur: 0.55, gain: 0.12, delay: i * 0.18 }));
  },
};
