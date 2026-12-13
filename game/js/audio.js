// audio.js — all sound is synthesized with WebAudio oscillators; no audio
// files, no network. A tiny ambient drone starts on first user gesture.

let ctx = null;
let drone = null;
let muted = false;

function audioCtx() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type, vol, when = 0, slideTo = null) {
  if (muted) return;
  try {
    const ac = audioCtx();
    const t0 = ac.currentTime + when;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  } catch (e) { /* audio is decoration; never break the game */ }
}

export const sfx = {
  playCard() { tone(520, 0.09, 'triangle', 0.12, 0, 760); },
  hit() { tone(180, 0.14, 'sawtooth', 0.16, 0, 70); tone(90, 0.1, 'square', 0.08); },
  block() { tone(300, 0.1, 'sine', 0.14, 0, 420); },
  draw() { tone(660, 0.05, 'sine', 0.06, 0, 880); },
  gold() { tone(880, 0.08, 'sine', 0.1); tone(1320, 0.12, 'sine', 0.1, 0.07); },
  hurt() { tone(140, 0.22, 'sawtooth', 0.18, 0, 55); },
  enemyDie() { tone(220, 0.3, 'triangle', 0.14, 0, 40); tone(440, 0.2, 'sine', 0.08, 0.05, 110); },
  heal() { tone(523, 0.16, 'sine', 0.1); tone(784, 0.2, 'sine', 0.08, 0.1); },
  win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.25, 'triangle', 0.12, i * 0.12)); },
  lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.3, 'sine', 0.11, i * 0.16)); },
  click() { tone(440, 0.05, 'sine', 0.07); },
};

export function startDrone() {
  if (muted || drone) return;
  try {
    const ac = audioCtx();
    const osc = ac.createOscillator();
    const osc2 = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'sine'; osc.frequency.value = 55;
    osc2.type = 'sine'; osc2.frequency.value = 82.5;
    gain.gain.value = 0.02;
    osc.connect(gain); osc2.connect(gain); gain.connect(ac.destination);
    osc.start(); osc2.start();
    drone = { osc, osc2, gain };
  } catch (e) { /* ignore */ }
}

export function toggleMute() {
  muted = !muted;
  if (drone) drone.gain.gain.value = muted ? 0 : 0.02;
  return muted;
}
