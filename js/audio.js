'use strict';
/* Âm thanh tổng hợp bằng Web Audio (không cần file)
   Bao gồm hệ thống tiếng khán giả nhà thi đấu (gasp, cheer, roar, tension)
   kết hợp DynamicsCompressor để không bị vỡ tiếng khi smash + hò reo cùng lúc */
export const Sound = {
  ctx: null,
  master: null,
  compressor: null,
  noise: null,
  crowdNoise: null,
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
      this.master.gain.value = 0.62;

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 5;
      this.compressor.attack.value = 0.005;
      this.compressor.release.value = 0.18;

      this.master.connect(this.compressor);
      this.compressor.connect(this.ctx.destination);

      // Buffer white noise 3s
      const len = Math.floor(this.ctx.sampleRate * 3.0);
      const b = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = b.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noise = b;

      // Buffer pink noise 3s (Paul Kellet filter) tạo nền tiếng đám đông ấm & tự nhiên
      const pb = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const pd = pb.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.0168980;
        pd[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.095;
        b6 = w * 0.115926;
      }
      this.crowdNoise = pb;
    } catch (e) {
      this.ctx = null;
    }
  },
  nz(freq, q, dur, vol, type = 'bandpass', attack = 0.002, delay = 0) {
    const c = this.ctx, t = c.currentTime + delay;
    const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain();
    const atk = Math.max(0.002, attack);
    const end = t + Math.max(atk + 0.01, dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    s.connect(f); f.connect(g); g.connect(this.master);
    s.start(t, Math.random() * 1.5); s.stop(end + 0.05);
  },
  crowdFormant(f0, f1, q, dur, vol, delay = 0, attack = 0.18, release = 0.65) {
    const buf = this.crowdNoise || this.noise;
    if (!buf) return;
    const c = this.ctx;
    const t0 = c.currentTime + delay;
    const atk = Math.max(0.02, attack);
    const rel = Math.max(0.08, release);
    const tAtk = t0 + atk;
    const tHold = Math.max(tAtk + 0.02, t0 + dur - rel);
    const tEnd = tHold + rel;

    const s = c.createBufferSource();
    s.buffer = buf;
    s.loop = true;

    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = q;
    f.frequency.setValueAtTime(Math.max(60, f0), t0);
    f.frequency.exponentialRampToValueAtTime(Math.max(60, f1), tHold);
    f.frequency.exponentialRampToValueAtTime(Math.max(60, f0 * 0.92), tEnd);

    const g = c.createGain();
    const peak = Math.max(0.0002, vol);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, tAtk);
    g.gain.setValueAtTime(peak * 0.92, tHold);
    g.gain.exponentialRampToValueAtTime(0.0001, tEnd);

    s.connect(f); f.connect(g); g.connect(this.master);
    s.start(t0, Math.random() * 2.4);
    s.stop(tEnd + 0.06);
  },
  clapBurst(count, spreadSec, vol, delay = 0) {
    if (!this.noise) return;
    for (let i = 0; i < count; i++) {
      const jitter = (i / Math.max(1, count)) * spreadSec + Math.random() * Math.min(0.14, spreadSec * 0.25);
      const freq = 1500 + Math.random() * 1000;
      const dur = 0.032 + Math.random() * 0.024;
      const v = vol * (0.6 + Math.random() * 0.55);
      this.nz(freq, 1.4 + Math.random() * 1.1, dur, v, 'bandpass', 0.003, delay + jitter);
    }
  },
  tone(f0, f1, dur, vol, type = 'sine', delay = 0) {
    const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.005);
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
      case 'cheer': {
        const s = Math.max(0.5, Math.min(1.2, p));
        this.crowdFormant(460, 620, 1.6, 1.35, 0.22 * s, 0, 0.16, 0.55);
        this.crowdFormant(1080, 1320, 2.1, 1.25, 0.14 * s, 0.04, 0.18, 0.5);
        this.clapBurst(5, 0.9, 0.08 * s, 0.12);
        this.tone(880, 880, 0.12, 0.06);
        this.tone(1320, 1320, 0.2, 0.05, 'sine', 0.09);
        break;
      }
      case 'crowd_gasp': {
        // Tiếng "ỒỒỒ!" nhanh của khán đài khi nhảy đập / chạm mép lưới / rally dài
        const s = Math.max(0.6, Math.min(1.3, p));
        this.crowdFormant(380, 560, 2.0, 0.85, 0.28 * s, 0.03, 0.12, 0.42);
        this.crowdFormant(900, 1350, 2.3, 0.78, 0.18 * s, 0.04, 0.12, 0.38);
        this.crowdFormant(190, 240, 0.9, 0.85, 0.16 * s, 0.02, 0.14, 0.45);
        break;
      }
      case 'crowd_cheer': {
        // Tiếng hò reo + vỗ tay BWF cho pha Highlight và winner đẹp
        const s = Math.max(0.55, Math.min(1.3, p));
        this.crowdFormant(520, 680, 1.5, 1.85, 0.34 * s, 0.02, 0.18, 0.75);
        this.crowdFormant(1050, 1320, 2.0, 1.75, 0.24 * s, 0.04, 0.2, 0.72);
        this.crowdFormant(1950, 2200, 2.5, 1.5, 0.12 * s, 0.08, 0.22, 0.65);
        this.crowdFormant(180, 250, 0.85, 1.8, 0.22 * s, 0.0, 0.18, 0.8);
        this.clapBurst(10, 1.4, 0.12 * s, 0.15);
        break;
      }
      case 'crowd_roar': {
        // Tiếng khán đài bùng nổ (Siêu Highlight / Game Point / Match Point / IRS đảo ngược)
        const s = Math.max(0.6, Math.min(1.45, p));
        const dur = p >= 1.25 ? 3.3 : 2.85;
        // Làn sóng 1: bùng nổ tức thì
        this.crowdFormant(540, 760, 1.35, dur, 0.42 * s, 0.0, 0.16, 1.05);
        this.crowdFormant(1120, 1480, 1.85, dur * 0.95, 0.3 * s, 0.03, 0.18, 1.0);
        this.crowdFormant(2050, 2450, 2.2, dur * 0.85, 0.17 * s, 0.06, 0.2, 0.9);
        this.crowdFormant(170, 260, 0.8, dur, 0.32 * s, 0.0, 0.16, 1.1);
        // Làn sóng 2: cổ vũ dâng trào lần 2 sau 0.5s
        this.crowdFormant(620, 860, 1.55, dur * 0.78, 0.34 * s, 0.5, 0.26, 1.05);
        this.crowdFormant(1280, 1620, 2.0, dur * 0.72, 0.22 * s, 0.55, 0.28, 0.95);
        // Mưa pháo tay rộn rã
        this.clapBurst(18, dur * 0.75, 0.15 * s, 0.12);
        // Hợp âm lấp lánh nhà thi đấu khi vô địch / Match Point
        if (p >= 1.2) {
          this.tone(523.25, 523.25, 0.55, 0.06, 'sine', 0.12);
          this.tone(659.25, 659.25, 0.65, 0.06, 'sine', 0.22);
          this.tone(783.99, 783.99, 0.8, 0.07, 'sine', 0.34);
          this.tone(1046.5, 1046.5, 1.1, 0.07, 'sine', 0.46);
        }
        break;
      }
      case 'crowd_tension': {
        // Không khí hồi hộp trước quả giao cầu quyết định (rì rầm + 3 nhịp vỗ tay)
        this.crowdFormant(220, 290, 1.1, 1.4, 0.16, 0.0, 0.28, 0.55);
        this.crowdFormant(520, 610, 1.8, 1.25, 0.08, 0.08, 0.26, 0.5);
        this.clapBurst(2, 0.06, 0.09, 0.15);
        this.clapBurst(2, 0.06, 0.095, 0.55);
        this.clapBurst(3, 0.07, 0.11, 0.95);
        break;
      }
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
