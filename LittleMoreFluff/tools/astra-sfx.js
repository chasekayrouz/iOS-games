const SFX = (() => {
  let ctx, master, compressor, noise;
  let muted = false;
  let resuming = false;

  async function unlock() {
    try {
      if (!ctx || ctx.state === 'closed') {
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (!Audio) return;
        ctx = new Audio();
        compressor = ctx.createDynamicsCompressor();
        compressor.threshold.value = -12;
        compressor.knee.value = 8;
        compressor.ratio.value = 16;
        compressor.attack.value = 0.003;
        compressor.release.value = 0.14;
        master = ctx.createGain();
        master.gain.value = muted ? 0 : 0.35;
        compressor.connect(master);
        master.connect(ctx.destination);

        noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.5), ctx.sampleRate);
        const samples = noise.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      }
      if (ctx.state !== 'running') {
        resuming = true;
        await ctx.resume();
      }
    } catch {} finally { resuming = false; }
  }

  function voice(source, filter, t, length, attack, volume) {
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(volume, t + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, t + length - 0.005);
    env.gain.linearRampToValueAtTime(0, t + length);
    if (filter) {
      source.connect(filter);
      filter.connect(env);
    } else {
      source.connect(env);
    }
    env.connect(compressor);
    source.onended = () => {
      try {
        source.disconnect();
        if (filter) filter.disconnect();
        env.disconnect();
      } catch {}
    };
    source.start(t);
    source.stop(t + length);
  }

  function play(name, opts) {
    try {
      if (!ctx || !compressor || muted || (ctx.state !== 'running' && !resuming)) return;
      const p = opts && opts.pitch;
      const pitch = Number.isFinite(p) && p > 0 ? p : 1;
      const hz = value => Math.max(25, Math.min(6000, value * pitch));
      const now = ctx.currentTime + 0.004;

      function tone(delay, from, to, length, volume, attack = 0.008, wobble = false) {
        const t = now + delay;
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(hz(from), t);
        osc.frequency.exponentialRampToValueAtTime(hz(to), t + length * 0.8);
        if (wobble) {
          osc.detune.setValueAtTime(0, t);
          osc.detune.linearRampToValueAtTime(-32, t + length * 0.22);
          osc.detune.linearRampToValueAtTime(18, t + length * 0.45);
          osc.detune.linearRampToValueAtTime(0, t + length * 0.7);
        }
        voice(osc, null, t, length, attack, volume);
      }

      function air(from, to, length, attack, volume) {
        const source = ctx.createBufferSource();
        source.buffer = noise;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.Q.value = 0.75;
        filter.frequency.setValueAtTime(hz(from), now);
        filter.frequency.exponentialRampToValueAtTime(hz(to), now + length);
        voice(source, filter, now, length, attack, volume);
      }

      function bell(delay, note, length, volume) {
        tone(delay, note, note, length, volume, 0.012);
        tone(delay, note * 2.01, note * 2, length * 0.46, volume * 0.18);
      }

      switch (name) {
        case 'pick':
          tone(0, 680, 830, 0.075, 0.13);
          break;
        case 'fluff':
          air(1750, 560, 0.21, 0.035, 0.33);
          break;
        case 'land':
          tone(0, 185, 103, 0.16, 0.32);
          air(620, 290, 0.09, 0.009, 0.18);
          break;
        case 'firm':
          tone(0, 230, 465, 0.16, 0.32);
          bell(0.068, 988, 0.24, 0.095);
          break;
        case 'soft':
          tone(0, 350, 129, 0.25, 0.30, 0.018);
          air(820, 310, 0.20, 0.035, 0.19);
          break;
        case 'full':
          tone(0, 183, 155, 0.28, 0.30, 0.015, true);
          tone(0.07, 245, 196, 0.16, 0.075);
          break;
        case 'fail':
          tone(0, 370, 329, 0.20, 0.22, 0.022, true);
          tone(0.17, 294, 246, 0.32, 0.23, 0.028, true);
          break;
        case 'undo':
          air(400, 1570, 0.19, 0.14, 0.34);
          break;
        case 'tap':
          tone(0, 510, 440, 0.055, 0.11);
          break;
        case 'heart':
          bell(0, 880, 0.26, 0.16);
          bell(0.08, 1108.73, 0.30, 0.13);
          break;
        case 'win':
          [392, 493.88, 587.33, 783.99, 987.77].forEach((note, i) => {
            bell(i * 0.16, note, i === 4 ? 0.56 : 0.39, 0.21 - i * 0.011);
          });
          break;
      }
    } catch {}
  }

  function setMuted(value) {
    try {
      muted = Boolean(value);
      if (master) master.gain.setTargetAtTime(muted ? 0 : 0.35, ctx.currentTime, 0.008);
    } catch {}
  }

  return { unlock, play, get muted() { return muted; }, setMuted };
})();
