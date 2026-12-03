// All sound is synthesised with WebAudio: no audio files, no network. The engine is a
// sawtooth whose pitch follows speed through a low-pass filter; skids are looped noise
// through a band-pass; the countdown, lap chime and finish fanfare are short beeps.
// Everything starts on the first user gesture, so browsers allow it.

export function createAudio() {
  let ctx = null;
  let master = null;
  let engineOsc = null;
  let engineFilter = null;
  let engineGain = null;
  let skidSource = null;
  let skidGain = null;
  let skidFilter = null;
  let muted = false;
  let started = false;

  function ensure() {
    if (started) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ctx.destination);

      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 55;
      engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 420;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(master);
      engineOsc.start();

      const len = ctx.sampleRate * 1;
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      skidSource = ctx.createBufferSource();
      skidSource.buffer = buffer;
      skidSource.loop = true;
      skidFilter = ctx.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 900;
      skidFilter.Q.value = 1.2;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      skidSource.connect(skidFilter);
      skidFilter.connect(skidGain);
      skidGain.connect(master);
      skidSource.start();
      started = true;
      return true;
    } catch {
      return false;
    }
  }

  function beep(freq, at, dur, type, vol) {
    if (!ctx || !master) return;
    const osc = ctx.createOscillator();
    osc.type = type || 'sine';
    osc.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, ctx.currentTime + at);
    gain.gain.linearRampToValueAtTime(vol || 0.25, ctx.currentTime + at + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + at + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(ctx.currentTime + at);
    osc.stop(ctx.currentTime + at + dur + 0.05);
  }

  return {
    /** Call from a user gesture; safe to call any time. */
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    /** Continuous engine + skid levels, called every frame while racing. */
    update(speedKmh, drifting, racing) {
      if (!started || !ctx) return;
      const t = ctx.currentTime;
      const rpm = 55 + Math.min(1, speedKmh / 260) * 165;
      engineOsc.frequency.setTargetAtTime(rpm, t, 0.06);
      engineFilter.frequency.setTargetAtTime(380 + Math.min(1, speedKmh / 260) * 1400, t, 0.08);
      engineGain.gain.setTargetAtTime(racing ? 0.05 + Math.min(1, speedKmh / 260) * 0.075 : 0, t, 0.09);
      skidGain.gain.setTargetAtTime(drifting && racing ? 0.11 : 0, t, 0.05);
    },
    countdownTick(final) {
      if (!ensure()) return;
      beep(final ? 880 : 440, 0, final ? 0.5 : 0.18, 'square', 0.16);
    },
    lapChime() {
      if (!ensure()) return;
      beep(660, 0, 0.14, 'sine', 0.22);
      beep(880, 0.12, 0.2, 'sine', 0.22);
    },
    fanfare() {
      if (!ensure()) return;
      [523, 659, 784, 1047].forEach((f, i) => beep(f, i * 0.13, 0.32, 'triangle', 0.24));
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    isMuted() {
      return muted;
    },
  };
}
