// Tiny synthesized sound kit (no audio files). Soft, bell-like and quiet.

const PENTA = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98, 1760.0, 2093.0];

export class Sfx {
  constructor() {
    this.enabled = true;
    this.ctx = null;
    this.combo = 0;
    this.lastLock = 0;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.55;
      const comp = this.ctx.createDynamicsCompressor();
      this.master.connect(comp);
      comp.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  #ok() { return this.enabled && this.ctx && this.ctx.state === 'running'; }

  #tone(freq, { dur = 0.2, type = 'sine', gain = 0.2, when = 0, attack = 0.004, slide = 0 } = {}) {
    const t = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq * slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  #bell(f, gain = 0.16, when = 0) {
    const partials = [[1, 1, 0.9], [2.0, 0.45, 0.55], [3.01, 0.2, 0.35], [4.17, 0.1, 0.25]];
    for (const [m, g, d] of partials) this.#tone(f * m, { dur: d, gain: gain * g, when });
  }

  pick() {
    if (!this.#ok()) return;
    this.#tone(1318.5, { dur: 0.06, gain: 0.08 });
    this.#tone(1975.5, { dur: 0.05, gain: 0.04, when: 0.02 });
  }

  drop() {
    if (!this.#ok()) return;
    this.#tone(420, { dur: 0.09, type: 'triangle', gain: 0.14, slide: 0.8 });
  }

  whoosh() {
    if (!this.#ok()) return;
    const ctx = this.ctx;
    const len = 0.18;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * len), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.4;
    const t = ctx.currentTime;
    bp.frequency.setValueAtTime(900, t);
    bp.frequency.exponentialRampToValueAtTime(3200, t + len);
    const g = ctx.createGain();
    g.gain.value = 0.05;
    src.connect(bp).connect(g).connect(this.master);
    src.start();
  }

  lock(note) {
    if (!this.#ok()) return;
    const now = performance.now();
    this.combo = now - this.lastLock < 2600 ? this.combo + 1 : 0;
    this.lastLock = now;
    const f = PENTA[Math.min(note ?? this.combo, PENTA.length - 1)];
    this.#bell(f, 0.16);
    this.#bell(f * 2, 0.05, 0.05);
  }

  deny() {
    if (!this.#ok()) return;
    this.#tone(220, { dur: 0.12, gain: 0.12, slide: 0.7 });
  }

  win() {
    if (!this.#ok()) return;
    [0, 2, 4, 5, 7, 9, 10].forEach((k, n) => this.#bell(PENTA[k], 0.15, n * 0.11));
    this.#bell(PENTA[5] / 2, 0.12, 0.85);
    this.#bell(PENTA[7] / 2, 0.1, 0.85);
    this.#bell(PENTA[10], 0.1, 0.85);
  }
}
