// All sound is synthesised with WebAudio: forest ambience, a light whimsical tune and effects.
// No audio files, so the game stays tiny.

export class Sound {
  constructor(prefs) {
    this.prefs = prefs; this.ctx = null; this.amb = 'birds'; this.timers = [];
  }
  // Browsers only allow audio after a click or key press.
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC());
    this.gAmb = c.createGain(); this.gMus = c.createGain(); this.gSfx = c.createGain();
    for (const g of [this.gAmb, this.gMus, this.gSfx]) g.connect(c.destination);
    const len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noise = buf;
    this.applyVolumes();
    this.startWind();
    this.loopAmbience();
    this.startMusic();
  }
  applyVolumes() {
    if (!this.ctx) return;
    this.gAmb.gain.value = this.prefs.ambience * 0.5;
    this.gMus.gain.value = this.musicMuted ? 0 : this.prefs.music * 0.35;
    this.gSfx.gain.value = this.prefs.sfx * 0.8;
  }
  setAmbience(kind) { this.amb = kind; }

  noiseSrc() { const s = this.ctx.createBufferSource(); s.buffer = this.noise; s.loop = true; return s; }
  env(g, t, a, peak, dur) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }
  tone(dest, type, f0, f1, t, dur, peak, attack = 0.01) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    this.env(g, t, attack, peak, dur);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
    return o;
  }
  burst(dest, t, dur, peak, type, f0, f1, q = 1) {
    const c = this.ctx, s = this.noiseSrc(), f = c.createBiquadFilter(), g = c.createGain();
    f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    this.env(g, t, 0.01, peak, dur);
    s.connect(f); f.connect(g); g.connect(dest); s.start(t); s.stop(t + dur + 0.05);
  }

  startWind() {
    const c = this.ctx, s = this.noiseSrc(), f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'lowpass'; f.frequency.value = 420; g.gain.value = 0.25;
    const lfo = c.createOscillator(), lg = c.createGain();
    lfo.frequency.value = 0.07; lg.gain.value = 0.12; lfo.connect(lg); lg.connect(g.gain); lfo.start();
    s.connect(f); f.connect(g); g.connect(this.gAmb); s.start();
    this.windGain = g;
  }
  loopAmbience() {
    const tick = () => {
      if (!this.ctx) return;
      const t = this.ctx.currentTime + 0.05, k = this.amb;
      if (this.ctx.state === 'running') {
        if (k === 'birds') this.bird(t);
        else if (k === 'frogs') (Math.random() < 0.6 ? this.frog(t) : this.bird(t));
        else if (Math.random() < 0.25) this.bird(t);
      }
      this.timers[0] = setTimeout(tick, (k === 'wind' ? 5000 : 1400) + Math.random() * 4200);
    };
    tick();
  }
  bird(t) {
    const base = 1800 + Math.random() * 2600, n = 2 + Math.floor(Math.random() * 4), pan = this.ctx.createStereoPanner();
    pan.pan.value = Math.random() * 2 - 1; pan.connect(this.gAmb);
    for (let i = 0; i < n; i++) this.tone(pan, 'sine', base * (1 + Math.random() * 0.2), base * (0.8 + Math.random() * 0.5), t + i * (0.09 + Math.random() * 0.08), 0.07 + Math.random() * 0.06, 0.05 + Math.random() * 0.05);
  }
  frog(t) {
    const f = 90 + Math.random() * 60, pan = this.ctx.createStereoPanner();
    pan.pan.value = Math.random() * 2 - 1; pan.connect(this.gAmb);
    for (let i = 0; i < 2 + Math.floor(Math.random() * 3); i++) this.tone(pan, 'square', f, f * 1.5, t + i * 0.22, 0.12, 0.04);
  }

  // A plinky, slightly silly pentatonic tune that never quite repeats.
  startMusic() {
    const scale = [0, 2, 4, 7, 9, 12, 14, 16], root = 196, beat = 60 / 104;
    let step = 0, note = 3, next = this.ctx.currentTime + 0.3;
    const chords = [0, 0, 5, 5, -3, -3, 7, 5];
    const sched = () => {
      if (!this.ctx) return;
      while (next < this.ctx.currentTime + 0.4) {
        const bar = Math.floor(step / 8) % chords.length, tr = chords[bar], t = next, sw = step % 2 ? beat * 0.12 : 0;
        const hz = (semi) => root * Math.pow(2, (semi + tr) / 12);
        if (step % 4 === 0) this.tone(this.gMus, 'triangle', hz(-12), hz(-12), t, 0.5, 0.22);
        if (step % 4 === 2) this.tone(this.gMus, 'triangle', hz(-5), hz(-5), t, 0.3, 0.12);
        if (Math.random() < (step % 2 === 0 ? 0.8 : 0.45)) {
          note = Math.max(0, Math.min(scale.length - 1, note + Math.floor(Math.random() * 5) - 2));
          const f = hz(scale[note] + 12);
          this.tone(this.gMus, 'sine', f, f, t + sw, 0.32, 0.16, 0.005);
          this.tone(this.gMus, 'triangle', f * 2, f * 2, t + sw, 0.12, 0.05, 0.005);
        }
        if (step % 16 === 14 && Math.random() < 0.5) this.tone(this.gMus, 'sine', hz(24), hz(31), t, 0.25, 0.06); // slide whistle
        next += beat / 2; step++;
      }
      this.timers[1] = setTimeout(sched, 120);
    };
    sched();
  }

  // ---- Positional deer calls ----
  listen(x, y, z, fx, fy, fz) {
    if (!this.ctx) return;
    const l = this.ctx.listener;
    if (l.positionX) {
      l.positionX.value = x; l.positionY.value = y; l.positionZ.value = z;
      l.forwardX.value = fx; l.forwardY.value = fy; l.forwardZ.value = fz;
      l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0;
    } else { l.setPosition(x, y, z); l.setOrientation(fx, fy, fz, 0, 1, 0); }
  }
  // A doe bleat (long, nasal, rising then falling) or a buck's run of low grunts.
  // The voice is a sawtooth through two formant filters, placed in 3D.
  deerCall(x, y, z, delay, buck) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const c = this.ctx, t = c.currentTime + delay, pan = c.createPanner();
    pan.panningModel = 'HRTF'; pan.distanceModel = 'inverse'; pan.refDistance = 45; pan.rolloffFactor = 1.1;
    if (pan.positionX) { pan.positionX.value = x; pan.positionY.value = y; pan.positionZ.value = z; } else pan.setPosition(x, y, z);
    pan.connect(this.gSfx);
    const o = c.createOscillator(), g = c.createGain(), k = 0.92 + Math.random() * 0.16;
    o.type = 'sawtooth'; g.gain.setValueAtTime(0, t); o.connect(g);
    for (const [f, q, lvl] of buck ? [[420, 3, 1], [1150, 4, 0.5], [2300, 5, 0.2]] : [[900, 4, 1], [1900, 5, 0.6], [2900, 6, 0.3]]) {
      const bp = c.createBiquadFilter(), lg = c.createGain();
      bp.type = 'bandpass'; bp.frequency.value = f * k; bp.Q.value = q; lg.gain.value = lvl;
      g.connect(bp); bp.connect(lg); lg.connect(pan);
    }
    let end;
    if (buck) {
      const base = 88 * k; let at = t;
      for (const [len, gap] of [[0.3, 0.16], [0.3, 0.16], [0.34, 0.2], [0.9, 0]]) {
        o.frequency.setValueAtTime(base * 1.12, at); o.frequency.linearRampToValueAtTime(base * 0.82, at + len);
        g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(3, at + 0.04); g.gain.setValueAtTime(3, at + len * 0.6); g.gain.linearRampToValueAtTime(0, at + len);
        at += len + gap;
      }
      end = at;
    } else {
      const base = 400 * k, dur = 1.5;
      o.frequency.setValueAtTime(base * 0.82, t); o.frequency.linearRampToValueAtTime(base * 1.1, t + 0.35);
      o.frequency.setValueAtTime(base * 1.1, t + 0.8); o.frequency.linearRampToValueAtTime(base * 0.78, t + dur);
      g.gain.linearRampToValueAtTime(2.5, t + 0.12); g.gain.setValueAtTime(2.5, t + 1.0); g.gain.linearRampToValueAtTime(0, t + dur);
      // the quaver in a bleat
      const l = c.createOscillator(), lg = c.createGain(), tg = c.createGain();
      l.frequency.value = 9; lg.gain.value = base * 0.035; tg.gain.value = 0.6;
      l.connect(lg); lg.connect(o.frequency); l.connect(tg); tg.connect(g.gain); l.start(t); l.stop(t + dur + 0.05);
      end = t + dur;
    }
    o.start(t); o.stop(end + 0.05);
  }

  // ---- Effects ----
  sfx(name, v = 1) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime, d = this.gSfx, k = Math.min(1, Math.max(0.15, v));
    switch (name) {
      case 'throw': this.burst(d, t, 0.35, 0.5 * k, 'bandpass', 500, 2400, 1.5); break;
      case 'trunk': this.tone(d, 'sine', 170, 70, t, 0.18, 0.7 * k); this.burst(d, t, 0.06, 0.4 * k, 'highpass', 1500, 900); break;
      case 'rock': this.tone(d, 'triangle', 900, 500, t, 0.07, 0.4 * k); this.burst(d, t, 0.05, 0.4 * k, 'highpass', 3000, 2000); break;
      case 'ground': this.tone(d, 'sine', 110, 50, t, 0.14, 0.5 * k); this.burst(d, t, 0.1, 0.2 * k, 'lowpass', 900, 300); break;
      case 'branch': this.burst(d, t, 0.25, 0.35 * k, 'highpass', 2500, 5000); break;
      case 'stuck': this.burst(d, t, 0.4, 0.4, 'highpass', 2000, 4000); this.tone(d, 'sine', 500, 250, t + 0.15, 0.4, 0.2); break;
      case 'splash': this.burst(d, t, 0.6, 0.7, 'lowpass', 2500, 300); this.tone(d, 'sine', 300, 90, t, 0.3, 0.3); break;
      case 'waterskip': this.burst(d, t, 0.15, 0.4, 'bandpass', 2000, 3000, 2); break;
      case 'dome': this.tone(d, 'sine', 200, 900, t, 0.25, 0.4); this.tone(d, 'sine', 900, 300, t + 0.2, 0.5, 0.25); break;
      case 'bleat': { // "Meh-eh-eh!"
        const o = this.tone(d, 'sawtooth', 420, 330, t, 0.55, 0.3, 0.03), l = this.ctx.createOscillator(), lg = this.ctx.createGain();
        l.frequency.value = 13; lg.gain.value = 45; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + 0.6);
        break;
      }
      case 'fatal': this.sfx('bleat'); [523, 659, 784, 1047].forEach((f, i) => this.tone(d, 'triangle', f, f, t + 0.25 + i * 0.09, 0.3, 0.25)); break;
      case 'ding': [784, 1175].forEach((f, i) => this.tone(d, 'sine', f, f, t + i * 0.08, 0.4, 0.25)); break;
      case 'sad': this.tone(d, 'triangle', 392, 370, t, 0.25, 0.25); this.tone(d, 'triangle', 330, 233, t + 0.25, 0.6, 0.25); break;
      case 'turn': this.tone(d, 'sine', 660, 660, t, 0.12, 0.2); this.tone(d, 'sine', 880, 880, t + 0.12, 0.2, 0.2); break;
      case 'sense': this.tone(d, 'sine', 55, 55, t, 1.4, 0.6, 0.3); this.tone(d, 'sine', 82, 80, t + 0.1, 1.2, 0.3, 0.3); break;
      case 'call': this.tone(d, 'sawtooth', 300, 420, t, 0.35, 0.25, 0.05); this.tone(d, 'sawtooth', 420, 260, t + 0.35, 0.5, 0.25, 0.02); break;
      case 'bait': this.burst(d, t, 0.2, 0.3, 'bandpass', 800, 400, 2); break;
      case 'basket': [2100, 2900, 3700, 2500, 3300].forEach((f, i) => this.tone(d, 'triangle', f, f * 0.97, t + i * 0.045, 0.5, 0.16, 0.003)); this.burst(d, t, 0.3, 0.3, 'highpass', 5000, 3000); break;
      case 'squeak': this.tone(d, 'sine', 1700, 2700, t, 0.07, 0.3, 0.005); this.tone(d, 'sine', 2300, 1500, t + 0.09, 0.1, 0.25, 0.005); break;
      case 'click': this.tone(d, 'square', 700, 700, t, 0.03, 0.08); break;
      case 'hoof': this.tone(d, 'sine', 140, 80, t, 0.06, 0.25); this.tone(d, 'sine', 140, 80, t + 0.12, 0.06, 0.2); break;
    }
  }
}
