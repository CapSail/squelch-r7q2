// All sound is made here with WebAudio. Nothing is loaded from files.
let ctx = null, master, comp, noiseGain, noiseFilt, voiceGain, voiceFilt, stationGain, fxGain, noiseBuf;
let nextT = 0, step = 0, onStep = null;
export const STEP = 60 / 128 / 2;
export const mf = m => 440 * Math.pow(2, (m - 69) / 12);

export function ready() { return !!ctx; }
export function now() { return ctx ? ctx.currentTime : 0; }

export function init() {
  if (ctx) { if (ctx.state !== 'running') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14; comp.ratio.value = 4;
  master = ctx.createGain(); master.gain.value = 0.9;
  master.connect(comp); comp.connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (Math.random() < 0.002 ? 2.2 : 1);
  const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
  noiseFilt = ctx.createBiquadFilter(); noiseFilt.type = 'bandpass'; noiseFilt.frequency.value = 1700; noiseFilt.Q.value = 0.35;
  noiseGain = ctx.createGain(); noiseGain.gain.value = 0;
  src.connect(noiseFilt); noiseFilt.connect(noiseGain); noiseGain.connect(master); src.start();
  voiceFilt = ctx.createBiquadFilter(); voiceFilt.type = 'lowpass'; voiceFilt.frequency.value = 600; voiceFilt.Q.value = 2;
  voiceGain = ctx.createGain(); voiceGain.gain.value = 0;
  voiceFilt.connect(voiceGain); voiceGain.connect(master);
  stationGain = ctx.createGain(); stationGain.gain.value = 0.8; stationGain.connect(master);
  fxGain = ctx.createGain(); fxGain.gain.value = 0.9; fxGain.connect(master);
  nextT = ctx.currentTime + 0.05;
}
export function setMuted(m) { if (master) master.gain.setTargetAtTime(m ? 0 : 0.9, ctx.currentTime, 0.03); }
export function suspend() { if (ctx && ctx.state === 'running') ctx.suspend(); }
export function resume() { if (ctx && ctx.state !== 'running') ctx.resume(); }

export function setStatic(level, tone = 1700) {
  if (!ctx) return;
  noiseGain.gain.setTargetAtTime(level * 0.2, ctx.currentTime, 0.04);
  noiseFilt.frequency.setTargetAtTime(tone, ctx.currentTime, 0.1);
}
export function setVoice(level, cutoff) {
  if (!ctx) return;
  voiceGain.gain.setTargetAtTime(level, ctx.currentTime, 0.05);
  voiceFilt.frequency.setTargetAtTime(cutoff, ctx.currentTime, 0.05);
}

export function note(midi, when, dur, wave, dest = 'voice', detune = 0, vol = 0.3, wobble = 0) {
  if (!ctx || midi < 0) return;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = wave; o.frequency.value = mf(midi); o.detune.value = detune;
  if (wobble) {
    const l = ctx.createOscillator(), lg = ctx.createGain();
    l.frequency.value = 5.5; lg.gain.value = wobble; l.connect(lg); lg.connect(o.detune); l.start(when); l.stop(when + dur + 0.05);
  }
  const v = wave === 'square' || wave === 'sawtooth' ? vol * 0.45 : vol;
  g.gain.setValueAtTime(0.0001, when);
  g.gain.exponentialRampToValueAtTime(v, when + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
  o.connect(g);
  g.connect(dest === 'voice' ? voiceFilt : dest === 'station' ? stationGain : fxGain);
  o.start(when); o.stop(when + dur + 0.02);
}

// Step clock shared by the tuner voice and the station band
export function setStepHandler(fn) { onStep = fn; }
export function pump() {
  if (!ctx || ctx.state !== 'running') return;
  if (nextT < ctx.currentTime - 0.3) nextT = ctx.currentTime + 0.02;
  while (nextT < ctx.currentTime + 0.12) {
    if (onStep) onStep(step, nextT);
    step++; nextT += STEP;
  }
}

function burst(dur, f0, f1, vol, type = 'lowpass', when) {
  const t = when ?? ctx.currentTime;
  const s = ctx.createBufferSource(); s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(fxGain);
  s.start(t, Math.random()); s.stop(t + dur + 0.02);
}
export function click(strong = false) {
  if (!ctx) return;
  burst(0.018, strong ? 2500 : 4200, 1500, strong ? 0.5 : 0.28, 'highpass');
}
export function blip(m, dur = 0.08, wave = 'square', vol = 0.18) { if (ctx) note(m, ctx.currentTime, dur, wave, 'fx', 0, vol); }
export function jingle(song, wave = 'triangle') {
  if (!ctx) return;
  const t = ctx.currentTime + 0.02;
  const ns = song.filter(n => n >= 0);
  ns.forEach((n, i) => note(n + 12, t + i * 0.07, 0.16, wave, 'fx', 0, 0.22));
  const end = t + ns.length * 0.07;
  [0, 4, 7, 12].forEach(k => note(ns[0] + k, end, 0.7, 'triangle', 'fx', 0, 0.14));
}
export function fanfare() {
  if (!ctx) return;
  const t = ctx.currentTime + 0.02;
  [60, 64, 67, 72, 67, 72, 76].forEach((n, i) => note(n, t + i * 0.09, i === 6 ? 0.8 : 0.14, 'square', 'fx', 0, 0.2));
}
export function spoofSound() {
  if (!ctx) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'sawtooth'; o.frequency.setValueAtTime(520, t);
  o.frequency.exponentialRampToValueAtTime(260, t + 0.25); o.frequency.setValueAtTime(390, t + 0.3);
  o.frequency.exponentialRampToValueAtTime(70, t + 0.9);
  g.gain.setValueAtTime(0.18, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 1);
  o.connect(g); g.connect(fxGain); o.start(t); o.stop(t + 1.05);
  [0.95, 1.05, 1.15].forEach((d, i) => note(84 - i * 2, t + d, 0.06, 'square', 'fx', 0, 0.12));
}
export function boom() {
  if (!ctx) return;
  const t = ctx.currentTime;
  burst(1.6, 4000, 60, 1.0, 'lowpass', t);
  burst(0.25, 9000, 2000, 0.5, 'highpass', t);
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(28, t + 0.9);
  g.gain.setValueAtTime(0.9, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
  o.connect(g); g.connect(fxGain); o.start(t); o.stop(t + 1.2);
}
export function powerOn() {
  if (!ctx) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(15000, t);
  g.gain.setValueAtTime(0.03, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
  o.connect(g); g.connect(fxGain); o.start(t); o.stop(t + 1.3);
  burst(0.12, 400, 80, 0.8, 'lowpass', t);
}
export function whoosh() { if (ctx) burst(0.35, 300, 3000, 0.25, 'bandpass'); }
