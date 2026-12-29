'use strict';
/* Âm thanh tổng hợp bằng Web Audio (không cần file) */
export const Sound = {
  ctx: null,
  master: null,
  noise: null,
  enabled: true,
  init() {
    if (typeof window === 'undefined') return;
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.55;
      this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate;
      const b = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = b.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noise = b;
    } catch (e) {
      this.ctx = null;
    }
  },
  nz(freq, q, dur, vol, type = 'bandpass', attack = 0.002) {
    const c = this.ctx, t = c.currentTime;
    const s = c.createBufferSource(); s.buffer = this.noise;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  },
  tone(f0, f1, dur, vol, type = 'sine', delay = 0) {
    const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.05);
  },
  play(name, p = 1) {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    switch (name) {
      case 'hit':
        this.nz(2400 + p * 1600, 1.3, 0.06 + 0.05 * p, 0.28 + 0.38 * p);
        this.tone(1500, 520, 0.045, 0.12 * p + 0.03, 'triangle');
        break;
      case 'soft':
        this.nz(1700, 1.6, 0.05, 0.2);
        this.tone(1100, 600, 0.03, 0.05, 'triangle');
        break;
      case 'smash':
        this.nz(3300, 0.8, 0.14, 0.9);
        this.tone(1050, 150, 0.11, 0.28, 'triangle');
        break;
      case 'whoosh':
        this.nz(900 + p * 700, 0.7, 0.13, 0.06 + 0.06 * p, 'bandpass', 0.05);
        break;
      case 'net':
        this.nz(450, 0.7, 0.2, 0.35, 'lowpass');
        break;
      case 'land':
        this.nz(800, 1, 0.06, 0.22, 'lowpass');
        this.tone(190, 90, 0.07, 0.16);
        break;
      case 'point':
        this.tone(880, 880, 0.12, 0.08, 'sine');
        this.tone(1320, 1320, 0.18, 0.07, 'sine', 0.09);
        break;
      case 'cheer':
        this.nz(1300, 0.4, 1.3, 0.08, 'bandpass', 0.25);
        this.tone(880, 880, 0.12, 0.07);
        this.tone(1320, 1320, 0.2, 0.06, 'sine', 0.09);
        break;
      case 'whistle':
        this.tone(2700, 2650, 0.45, 0.09, 'sine');
        this.tone(2820, 2780, 0.45, 0.05, 'sine');
        break;
      case 'hawk':
        this.tone(520, 980, 0.18, 0.08, 'triangle');
        this.tone(980, 1320, 0.22, 0.09, 'sine', 0.16);
        break;
      case 'click':
        this.tone(700, 500, 0.04, 0.05, 'triangle');
        break;
    }
  },
};
