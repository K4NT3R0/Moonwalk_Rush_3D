/* ==========================================================================
   MOONWALK RUSH 3D v2.0 — PROCEDURAL POP-FUNK GROOVE SYNTH & HAPTICS
   Zero external MP3s · Synchronized 114 BPM Beat Clock · P90 Safe Suspend
========================================================================== */
(function (global) {
  'use strict';

  var audioCtx = null;
  var grooveTimer = null;
  var stepIdx = 0;
  var paused = false;
  var BPM = 114;
  var STEP_MS = (60000 / BPM) / 2; // 8th-note grid (~263 ms)
  var lastBeatPerf = 0;
  var BEAT_MS = 60000 / BPM;       // Quarter-note beat (~526 ms)

  // Pop-Funk 16-step synth bassline frequencies (F minor pentatonic groove)
  var BASS_SEQ = [87.31, 0, 87.31, 103.83, 0, 116.54, 130.81, 0, 87.31, 0, 130.81, 116.54, 103.83, 0, 77.78, 0];

  function getSettings() {
    return global.MWState ? global.MWState.get() : { sound: true, music: true, haptics: true };
  }

  function ensureCtx() {
    var st = getSettings();
    if (!st.sound && !st.music) return null;
    try {
      if (!audioCtx) {
        var AC = global.AudioContext || global.webkitAudioContext;
        if (AC) audioCtx = new AC();
      }
      if (audioCtx && audioCtx.state === 'suspended' && !paused) {
        audioCtx.resume().catch(function () {});
      }
    } catch (e) {}
    return audioCtx;
  }

  function playKick(ctx, t) {
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.11);
    g.gain.setValueAtTime(0.16, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    o.connect(g); g.connect(ctx.destination);
    o.start(t); o.stop(t + 0.14);
  }

  function playSnare(ctx, t) {
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(240, t);
    o.frequency.exponentialRampToValueAtTime(95, t + 0.08);
    g.gain.setValueAtTime(0.09, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    o.connect(g); g.connect(ctx.destination);
    o.start(t); o.stop(t + 0.09);
  }

  function playBass(ctx, t, freq) {
    var o = ctx.createOscillator();
    var f = ctx.createBiquadFilter();
    var g = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(freq, t);
    f.type = 'lowpass';
    f.frequency.setValueAtTime(640, t);
    f.frequency.exponentialRampToValueAtTime(210, t + 0.18);
    g.gain.setValueAtTime(0.065, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
    o.connect(f); f.connect(g); g.connect(ctx.destination);
    o.start(t); o.stop(t + 0.19);
  }

  function tickGroove() {
    if (paused) return;
    var st = getSettings();
    if (stepIdx % 2 === 0) lastBeatPerf = performance.now();
    if (st.music && st.sound) {
      var ctx = ensureCtx();
      if (ctx && ctx.state === 'running') {
        try {
          var t = ctx.currentTime;
          if (stepIdx % 4 === 0) playKick(ctx, t);
          if (stepIdx % 4 === 2) playSnare(ctx, t);
          var note = BASS_SEQ[stepIdx % BASS_SEQ.length];
          if (note > 0) playBass(ctx, t, note);
        } catch (e) {}
      }
    }
    stepIdx = (stepIdx + 1) % 16;
  }

  function startGroove() {
    if (grooveTimer !== null || paused) return;
    lastBeatPerf = performance.now();
    grooveTimer = setInterval(tickGroove, STEP_MS);
  }

  function stopGroove() {
    if (grooveTimer !== null) {
      clearInterval(grooveTimer);
      grooveTimer = null;
    }
  }

  // Returns 0..1 beat phase (0.5 = center of sweet spot on visual bar)
  function getBeatPhase() {
    var elapsed = (performance.now() - lastBeatPerf) % BEAT_MS;
    if (elapsed < 0) elapsed += BEAT_MS;
    return elapsed / BEAT_MS;
  }

  // True if player tapped within +-22% of the beat pulse!
  function isTapOnBeat() {
    var ph = getBeatPhase();
    return ph <= 0.22 || ph >= 0.78;
  }

  function playTone(freq, dur, type, vol) {
    var st = getSettings();
    if (!st.sound || paused) return;
    var ctx = ensureCtx();
    if (!ctx) return;
    try {
      var o = ctx.createOscillator();
      var g = ctx.createGain();
      o.type = type || 'triangle';
      o.frequency.setValueAtTime(freq, ctx.currentTime);
      g.gain.setValueAtTime(vol || 0.06, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0008, ctx.currentTime + (dur || 0.09));
      o.connect(g); g.connect(ctx.destination);
      o.start(); o.stop(ctx.currentTime + (dur || 0.09));
    } catch (e) {}
  }

  function playPerfectGroove() {
    playTone(587.33, 0.08, 'sine', 0.075);
    setTimeout(function () { playTone(880, 0.14, 'triangle', 0.07); }, 55);
  }

  function haptic(ms) {
    var st = getSettings();
    if (!st.haptics || paused) return;
    try {
      if (global.AndroidBridge && typeof global.AndroidBridge.vibrate === 'function') {
        global.AndroidBridge.vibrate(ms || 14);
      } else if (navigator.vibrate) {
        navigator.vibrate(ms || 14);
      }
    } catch (e) {}
  }

  function suspend() {
    paused = true;
    stopGroove();
    try {
      if (audioCtx && audioCtx.state === 'running') audioCtx.suspend().catch(function () {});
    } catch (e) {}
  }

  function resume(withGroove) {
    paused = false;
    ensureCtx();
    if (withGroove) startGroove();
  }

  global.MWAudio = {
    ensure: ensureCtx,
    playTone: playTone,
    playPerfectGroove: playPerfectGroove,
    haptic: haptic,
    startGroove: startGroove,
    stopGroove: stopGroove,
    getBeatPhase: getBeatPhase,
    isTapOnBeat: isTapOnBeat,
    suspend: suspend,
    resume: resume
  };
})(window);
