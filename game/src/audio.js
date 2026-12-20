// Tiny WebAudio synth: a low engine hum that follows the throttle, delivery
// chimes, a soft thud for hard knocks. No audio files, starts on first input.

export function createAudio() {
  let ctx = null, engine = null, engineGain = null, muted = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    engine = ctx.createOscillator();
    engine.type = 'sawtooth';
    engine.frequency.value = 62;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 320;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engine.connect(filter).connect(engineGain).connect(ctx.destination);
    engine.start();
  }

  function tone(freq, dur, type = 'sine', gain = 0.12, when = 0) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type; osc.frequency.value = freq;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  return {
    get muted() { return muted; },
    unlock() { ensure(); },
    toggleMute() { muted = !muted; return muted; },
    engine(throttle, speed, flying) {
      if (!ctx || !engineGain) return;
      const target = muted || !flying ? 0 : 0.018 + throttle * 0.035;
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.12);
      engine.frequency.setTargetAtTime(48 + throttle * 58 + speed * 0.22,
        ctx.currentTime, 0.12);
    },
    cue(name) {
      ensure();
      if (name === 'ring') { tone(880, 0.35); tone(1318, 0.45, 'sine', 0.1, 0.09); }
      if (name === 'centre') { [880, 1174, 1568].forEach((f, i) => tone(f, 0.5, 'sine', 0.11, i * 0.08)); }
      if (name === 'thud') tone(72, 0.4, 'triangle', 0.22);
      if (name === 'splash') tone(210, 0.7, 'triangle', 0.14);
      if (name === 'crash') { tone(58, 0.9, 'sawtooth', 0.18); tone(92, 0.7, 'triangle', 0.16, 0.05); }
      if (name === 'win') { [659, 880, 1108, 1318].forEach((f, i) => tone(f, 0.65, 'sine', 0.11, i * 0.13)); }
    },
  };
}
