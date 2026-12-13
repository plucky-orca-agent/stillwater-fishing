// All sound is synthesized with WebAudio — no audio files. A tiny helper
// builds tones and filtered noise; the game calls the named cues below.
// M toggles mute. The context is created lazily on the first user gesture.

let ctx = null;
let muted = false;

function ensure() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function toggleMute() {
  muted = !muted;
  return muted;
}
export function isMuted() {
  return muted;
}

function tone(freq, dur, { type = 'sine', gain = 0.12, slideTo = null, delay = 0 } = {}) {
  const ac = ensure();
  if (!ac || muted) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur, { gain = 0.08, freq = 900, delay = 0 } = {}) {
  const ac = ensure();
  if (!ac || muted) return;
  const t0 = ac.currentTime + delay;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buf;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  const g = ac.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(g).connect(ac.destination);
  src.start(t0);
}

export const sfx = {
  cast() { noise(0.35, { gain: 0.05, freq: 1600 }); tone(620, 0.3, { slideTo: 180, gain: 0.03 }); },
  plip() { tone(520, 0.14, { slideTo: 190, gain: 0.1 }); noise(0.12, { gain: 0.05, freq: 700 }); },
  nibble() { tone(880, 0.07, { gain: 0.05 }); },
  bite() { tone(1175, 0.12, { gain: 0.12 }); tone(1568, 0.18, { gain: 0.12, delay: 0.09 }); noise(0.2, { gain: 0.07, freq: 600 }); },
  hook() { tone(392, 0.15, { type: 'triangle', gain: 0.12 }); tone(587, 0.2, { type: 'triangle', gain: 0.1, delay: 0.07 }); },
  reelClick() { noise(0.03, { gain: 0.035, freq: 2400 }); },
  splash() { noise(0.3, { gain: 0.09, freq: 500 }); },
  snap() { tone(180, 0.25, { type: 'sawtooth', slideTo: 60, gain: 0.08 }); noise(0.15, { gain: 0.08, freq: 3000 }); },
  escape() { tone(494, 0.2, { slideTo: 330, gain: 0.07 }); },
  catchChime(rarity = 0) {
    const base = [523, 659, 784, 1047];
    base.forEach((f, i) => tone(f, 0.35, { type: 'triangle', gain: 0.1, delay: i * 0.09 }));
    if (rarity >= 3) [1319, 1568].forEach((f, i) => tone(f, 0.5, { type: 'triangle', gain: 0.09, delay: 0.38 + i * 0.11 }));
  },
  coin() { tone(1568, 0.09, { gain: 0.07 }); tone(2093, 0.16, { gain: 0.07, delay: 0.06 }); },
  buy() { tone(784, 0.1, { type: 'triangle', gain: 0.09 }); tone(1175, 0.18, { type: 'triangle', gain: 0.09, delay: 0.07 }); },
  deny() { tone(220, 0.16, { type: 'square', gain: 0.04 }); },
  ui() { tone(740, 0.06, { gain: 0.045 }); },
};
