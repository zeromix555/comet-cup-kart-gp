// audio.js — procedural WebAudio: engine hum that follows your speed,
// countdown beeps, item jingles, drift squeal and a little victory tune.
// Everything is oscillators and filtered noise; no audio files.

export class KartAudio {
  constructor() { this.ctx = null; this.muted = false; }
  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    // engine: two detuned saws through a lowpass, pitch set per frame
    this.engineOsc = this.ctx.createOscillator(); this.engineOsc.type = 'sawtooth';
    this.engineOsc2 = this.ctx.createOscillator(); this.engineOsc2.type = 'square';
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass'; this.engineFilter.frequency.value = 700;
    this.engineGain = this.ctx.createGain(); this.engineGain.gain.value = 0;
    this.engineOsc.connect(this.engineFilter); this.engineOsc2.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain); this.engineGain.connect(this.master);
    this.engineOsc.start(); this.engineOsc2.start();
    // drift squeal: band-passed noise
    const len = this.ctx.sampleRate;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    const noise = this.ctx.createBufferSource(); noise.buffer = buf; noise.loop = true;
    this.driftFilter = this.ctx.createBiquadFilter();
    this.driftFilter.type = 'bandpass'; this.driftFilter.frequency.value = 1400; this.driftFilter.Q.value = 6;
    this.driftGain = this.ctx.createGain(); this.driftGain.gain.value = 0;
    noise.connect(this.driftFilter); this.driftFilter.connect(this.driftGain);
    this.driftGain.connect(this.master); noise.start();
  }
  setEngine(speedFrac, drifting, boosting) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const f = 55 + speedFrac * 190 + (boosting ? 40 : 0);
    this.engineOsc.frequency.setTargetAtTime(f, t, 0.05);
    this.engineOsc2.frequency.setTargetAtTime(f * 0.5 + 2, t, 0.05);
    this.engineFilter.frequency.setTargetAtTime(500 + speedFrac * 1600, t, 0.08);
    this.engineGain.gain.setTargetAtTime(this.muted ? 0 : 0.028 + speedFrac * 0.05, t, 0.1);
    this.driftGain.gain.setTargetAtTime(this.muted || !drifting ? 0 : 0.05, t, 0.06);
  }
  stopEngine() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.engineGain.gain.setTargetAtTime(0, t, 0.1);
    this.driftGain.gain.setTargetAtTime(0, t, 0.05);
  }
  tone(freq, dur = 0.15, type = 'sine', vol = 0.16, when = 0, slideTo = null) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(this.master); o.start(t0); o.stop(t0 + dur + 0.02);
  }
  noise(dur = 0.25, vol = 0.18, freq = 900) {
    if (!this.ctx || this.muted) return;
    const src = this.ctx.createBufferSource(); src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, this.ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(); src.stop(this.ctx.currentTime + dur + 0.02);
  }
  countBeep(final) { this.tone(final ? 880 : 440, final ? 0.5 : 0.18, 'square', 0.14); }
  pickup() { [660, 880, 1320].forEach((f, i) => this.tone(f, 0.12, 'triangle', 0.16, i * 0.06)); }
  roulette() { this.tone(520 + Math.random() * 500, 0.05, 'square', 0.05); }
  boost() { this.noise(0.55, 0.16, 2400); this.tone(220, 0.5, 'sawtooth', 0.07, 0, 660); }
  shield() { this.tone(520, 0.3, 'sine', 0.14, 0, 1040); }
  launch() { this.tone(900, 0.35, 'sawtooth', 0.08, 0, 240); }
  hit() { this.noise(0.3, 0.22, 700); this.tone(160, 0.3, 'square', 0.14, 0, 70); }
  bump() { this.noise(0.12, 0.14, 500); }
  lap(finalLap) {
    [784, 988, 1175].forEach((f, i) => this.tone(f, 0.16, 'triangle', 0.16, i * 0.09));
    if (finalLap) this.tone(1568, 0.3, 'triangle', 0.16, 0.3);
  }
  fanfare() {
    [523, 659, 784, 1047, 784, 1047].forEach((f, i) =>
      this.tone(f, i === 5 ? 0.7 : 0.18, 'triangle', 0.18, i * 0.16));
  }
  click() { this.tone(700, 0.06, 'square', 0.08); }
}
