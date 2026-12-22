/* Ember Bay Karts — audio.js
   Tiny WebAudio synth: engine hum + one-shot effects. No audio assets.
   Everything is guarded so a blocked AudioContext never breaks the game. */
(function () {
  'use strict';
  var EK = window.EK = window.EK || {};

  var ctx = null, engineOsc = null, engineGain = null, muted = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 60;
      var filter = ctx.createBiquadFilter();
      filter.type = 'lowpass'; filter.frequency.value = 420;
      engineGain = ctx.createGain(); engineGain.gain.value = 0;
      engineOsc.connect(filter); filter.connect(engineGain); engineGain.connect(ctx.destination);
      engineOsc.start();
      return true;
    } catch (e) { ctx = null; return false; }
  }

  function tone(freq, dur, type, vol, slideTo, delay) {
    if (muted || !ensure()) return;
    try {
      var t0 = ctx.currentTime + (delay || 0);
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t0);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
      g.gain.setValueAtTime(vol || 0.15, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      o.connect(g); g.connect(ctx.destination);
      o.start(t0); o.stop(t0 + dur + 0.02);
    } catch (e) { /* silent */ }
  }

  function noise(dur, vol, freq) {
    if (muted || !ensure()) return;
    try {
      var n = Math.floor(ctx.sampleRate * dur);
      var buf = ctx.createBuffer(1, n, ctx.sampleRate);
      var d = buf.getChannelData(0);
      for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
      var src = ctx.createBufferSource(); src.buffer = buf;
      var f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq || 900;
      var g = ctx.createGain(); g.gain.value = vol || 0.2;
      src.connect(f); f.connect(g); g.connect(ctx.destination);
      src.start();
    } catch (e) { /* silent */ }
  }

  EK.audio = {
    unlock: function () { ensure(); },
    toggleMute: function () {
      muted = !muted;
      if (engineGain) engineGain.gain.value = 0;
      return muted;
    },
    isMuted: function () { return muted; },
    engine: function (speed01, racing) {
      if (!ctx || !engineOsc) return;
      try {
        engineOsc.frequency.value = 55 + speed01 * 165;
        engineGain.gain.value = (muted || !racing) ? 0 : 0.028 + speed01 * 0.03;
      } catch (e) { /* silent */ }
    },
    pickup: function () { tone(880, 0.12, 'sine', 0.16); tone(1320, 0.18, 'sine', 0.16, null, 0.07); },
    boost: function () { noise(0.5, 0.22, 1400); tone(220, 0.45, 'sawtooth', 0.08, 660); },
    hit: function () { noise(0.35, 0.3, 500); tone(300, 0.4, 'square', 0.12, 70); },
    shieldPop: function () { tone(1200, 0.2, 'sine', 0.18, 500); },
    launch: function () { tone(500, 0.35, 'sine', 0.14, 1500); },
    count: function (go) { tone(go ? 880 : 440, go ? 0.5 : 0.22, 'square', 0.14); },
    lap: function () { tone(660, 0.15, 'triangle', 0.16); tone(990, 0.25, 'triangle', 0.16, null, 0.12); },
    finish: function () {
      var notes = [523, 659, 784, 1047];
      for (var i = 0; i < notes.length; i++) tone(notes[i], 0.35, 'triangle', 0.18, null, i * 0.16);
    }
  };
})();
