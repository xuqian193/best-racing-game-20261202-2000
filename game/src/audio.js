// Synthesised audio: engine hum pitched by speed, skid noise, boost
// whoosh, countdown beeps, finish fanfare and a quiet music loop.
// Everything is WebAudio oscillators/noise — no audio files, no network.
// Audio only starts after a user gesture (main.js calls unlock()).
export function createAudio() {
  let ctx = null;
  let master = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let skidSrc = null;
  let skidGain = null;
  let musicGain = null;
  let musicTimer = null;
  let muted = false;
  let started = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.55;
      master.connect(ctx.destination);
      // Engine: two detuned sawtooths through a lowpass.
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc2 = ctx.createOscillator();
      engineOsc2.type = 'square';
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      const filt = ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = 900;
      engineOsc.connect(filt);
      engineOsc2.connect(filt);
      filt.connect(engineGain);
      engineGain.connect(master);
      engineOsc.start();
      engineOsc2.start();
      // Skid: looped white noise through a bandpass.
      const len = ctx.sampleRate * 1;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      skidSrc = ctx.createBufferSource();
      skidSrc.buffer = buf;
      skidSrc.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1100;
      bp.Q.value = 0.8;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      skidSrc.connect(bp);
      bp.connect(skidGain);
      skidGain.connect(master);
      skidSrc.start();
      // Music: soft pad loop, a slow chord walk.
      musicGain = ctx.createGain();
      musicGain.gain.value = 0.05;
      musicGain.connect(master);
      startMusic();
      started = true;
      return true;
    } catch (e) {
      ctx = null;
      return false;
    }
  }

  const CHORDS = [
    [110.0, 164.81, 220.0], // Am
    [87.31, 130.81, 174.61], // F
    [98.0, 146.83, 196.0], // G
    [82.41, 123.47, 164.81], // E
  ];
  function startMusic() {
    let step = 0;
    function playChord() {
      if (!ctx || muted) { musicTimer = setTimeout(playChord, 900); return; }
      const notes = CHORDS[step % CHORDS.length];
      step++;
      const t0 = ctx.currentTime;
      for (const f of notes) {
        const o = ctx.createOscillator();
        o.type = 'triangle';
        o.frequency.value = f;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t0);
        g.gain.linearRampToValueAtTime(1, t0 + 0.8);
        g.gain.linearRampToValueAtTime(0, t0 + 3.4);
        o.connect(g);
        g.connect(musicGain);
        o.start(t0);
        o.stop(t0 + 3.6);
      }
      musicTimer = setTimeout(playChord, 1800);
    }
    playChord();
  }

  function beep(freq, dur, type, vol, when) {
    if (!ctx) return;
    const t0 = ctx.currentTime + (when || 0);
    const o = ctx.createOscillator();
    o.type = type || 'sine';
    o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol || 0.3, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g);
    g.connect(master);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }

  return {
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume();
    },
    get muted() { return muted; },
    get ready() { return started; },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.55;
      return muted;
    },
    // Called every frame with the player's speed and state.
    update(speed, skidding, racing) {
      if (!ctx) return;
      const norm = Math.min(1, Math.abs(speed) / 700);
      const freq = 55 + norm * 165;
      engineOsc.frequency.setTargetAtTime(freq, ctx.currentTime, 0.06);
      engineOsc2.frequency.setTargetAtTime(freq * 1.5 + 3, ctx.currentTime, 0.06);
      engineGain.gain.setTargetAtTime(racing ? 0.05 + norm * 0.075 : 0.02, ctx.currentTime, 0.1);
      skidGain.gain.setTargetAtTime(skidding && racing ? 0.09 : 0, ctx.currentTime, 0.05);
    },
    countdownBeep(final) {
      beep(final ? 880 : 440, final ? 0.5 : 0.18, 'square', 0.22);
    },
    boost() {
      if (!ctx) return;
      const t0 = ctx.currentTime;
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(220, t0);
      o.frequency.exponentialRampToValueAtTime(880, t0 + 0.35);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t0);
      g.gain.exponentialRampToValueAtTime(0.25, t0 + 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.4);
      o.connect(g);
      g.connect(master);
      o.start(t0);
      o.stop(t0 + 0.45);
    },
    fanfare() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => beep(f, 0.55, 'triangle', 0.28, i * 0.16));
    },
    scrape() {
      beep(180, 0.08, 'sawtooth', 0.08);
    },
  };
}
