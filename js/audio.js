'use strict';
/* Âm thanh tổng hợp bằng Web Audio (không cần file)
   Bao gồm hệ thống tiếng khán đài cổ vũ & vỗ tay rộn rã (lấy cảm hứng từ âm thanh
   reo hò + tràng pháo tay nhà thi đấu sống động, không vỡ tiếng nhờ DynamicsCompressor) */
export const Sound = {
  ctx: null,
  master: null,
  compressor: null,
  reverb: null,
  reverbGain: null,
  noise: null,
  crowdNoise: null,
  enabled: true,
  crowdEnabled: true,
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
      this.master.gain.value = 0.64;

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 5;
      this.compressor.attack.value = 0.004;
      this.compressor.release.value = 0.16;

      this.master.connect(this.compressor);
      this.compressor.connect(this.ctx.destination);

      // Reverb âm học nhà thi đấu (stereo IR 1.15s + early reflections)
      try {
        const sr = this.ctx.sampleRate;
        const irLen = Math.floor(sr * 1.15);
        const ir = this.ctx.createBuffer(2, irLen, sr);
        const taps = [0.018, 0.034, 0.056, 0.083];
        for (let ch = 0; ch < 2; ch++) {
          const d = ir.getChannelData(ch);
          let lp = 0;
          for (let i = 0; i < irLen; i++) {
            const t = i / sr;
            const env = Math.pow(1 - t / 1.15, 2.8) * (t < 0.012 ? t / 0.012 : 1);
            const raw = Math.random() * 2 - 1;
            lp = lp * 0.62 + raw * 0.38;
            d[i] = lp * env * 0.42;
          }
          for (let ti = 0; ti < taps.length; ti++) {
            const idx = Math.floor((taps[ti] + ch * 0.003) * sr);
            if (idx < irLen) d[idx] += (0.34 - ti * 0.06) * (ti % 2 === 0 ? 1 : -0.8);
          }
        }
        this.reverb = this.ctx.createConvolver();
        this.reverb.buffer = ir;
        this.reverbGain = this.ctx.createGain();
        this.reverbGain.gain.value = 0.22;
        this.reverb.connect(this.reverbGain);
        this.reverbGain.connect(this.compressor);
      } catch (e) {
        this.reverb = null;
        this.reverbGain = null;
      }

      const len = Math.floor(this.ctx.sampleRate * 3.0);
      const b = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = b.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noise = b;

      // Pink noise 3s cho nền tiếng khán đài dày và ấm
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
  sendReverb(node, amount = 0.22) {
    if (!this.reverb || !this.ctx || amount <= 0.001) return;
    const g = this.ctx.createGain();
    g.gain.value = amount;
    node.connect(g);
    g.connect(this.reverb);
  },
  nz(freq, q, dur, vol, type = 'bandpass', attack = 0.002, delay = 0, reverbAmt = 0) {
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
    if (reverbAmt > 0) this.sendReverb(g, reverbAmt);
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
  /** Mô phỏng giọng reo hò "WOOO! / YEAAAH!" của khán giả thật qua 2 formant nguyên âm. */
  vocalCheer(basePitch, pitchEnd, dur, vol, delay = 0) {
    const c = this.ctx;
    const t0 = c.currentTime + delay;
    const atk = Math.min(0.22, dur * 0.2);
    const rel = Math.min(0.65, dur * 0.42);
    const tAtk = t0 + Math.max(0.04, atk);
    const tHold = Math.max(tAtk + 0.03, t0 + dur - rel);
    const tEnd = tHold + Math.max(0.08, rel);

    const osc = c.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(Math.max(90, basePitch), t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(90, pitchEnd), tHold);
    osc.frequency.exponentialRampToValueAtTime(Math.max(90, pitchEnd * 0.88), tEnd);

    // Vibrato nhẹ tạo chất giọng người thật
    const lfo = c.createOscillator();
    const lfoG = c.createGain();
    lfo.frequency.value = 5.2 + Math.random() * 1.4;
    lfoG.gain.value = basePitch * 0.025;
    lfo.connect(lfoG);
    lfoG.connect(osc.frequency);

    const f1 = c.createBiquadFilter();
    f1.type = 'bandpass'; f1.Q.value = 3.2;
    f1.frequency.setValueAtTime(480 + Math.random() * 140, t0);
    f1.frequency.exponentialRampToValueAtTime(680 + Math.random() * 160, tHold);

    const f2 = c.createBiquadFilter();
    f2.type = 'bandpass'; f2.Q.value = 4.0;
    f2.frequency.setValueAtTime(1100 + Math.random() * 260, t0);
    f2.frequency.exponentialRampToValueAtTime(1750 + Math.random() * 320, tHold);

    const g1 = c.createGain(); g1.gain.value = 0.62;
    const g2 = c.createGain(); g2.gain.value = 0.42;

    const env = c.createGain();
    const peak = Math.max(0.0002, vol);
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(peak, tAtk);
    env.gain.setValueAtTime(peak * 0.85, tHold);
    env.gain.exponentialRampToValueAtTime(0.0001, tEnd);

    osc.connect(f1); osc.connect(f2);
    f1.connect(g1); f2.connect(g2);
    g1.connect(env); g2.connect(env);
    env.connect(this.master);

    osc.start(t0); lfo.start(t0);
    osc.stop(tEnd + 0.06); lfo.stop(tEnd + 0.06);
  },
  /** Chùm tiếng vỗ tay 2 lớp (đập lòng bàn tay 1300-2800Hz + tiếng tách sắc 3600Hz). */
  clapBurst(count, spreadSec, vol, delay = 0) {
    if (!this.noise) return;
    for (let i = 0; i < count; i++) {
      const jitter = (i / Math.max(1, count)) * spreadSec + Math.random() * Math.min(0.12, spreadSec * 0.22);
      const freq = 1300 + Math.random() * 1500;
      const dur = 0.028 + Math.random() * 0.026;
      const v = vol * (0.55 + Math.random() * 0.6);
      this.nz(freq, 1.3 + Math.random() * 1.2, dur, v, 'bandpass', 0.002, delay + jitter);
      if (i % 2 === 0) {
        this.nz(3500 + Math.random() * 700, 1.8, 0.018, v * 0.42, 'highpass', 0.002, delay + jitter + 0.006);
      }
    }
  },
  /** Tiếng đập 2 cây cổ vũ hơi (thundersticks) "bịch bịch" rộn rã theo nhịp. */
  thunderstickBurst(hits, intervalSec, vol, delay = 0, jitter = 0.018) {
    if (!this.noise || !this.ctx) return;
    for (let i = 0; i < hits; i++) {
      const baseT = delay + i * intervalSec;
      const microHits = i % 2 === 0 ? 3 : 2;
      for (let k = 0; k < microHits; k++) {
        const dt = baseT + (Math.random() * 2 - 1) * jitter + k * 0.014;
        const tDelay = Math.max(0, dt);
        const v = vol * (0.68 + Math.random() * 0.42) * (k === 0 ? 1.0 : 0.72);
        // Thân ống hơi cộng hưởng "bịch"
        this.tone(215 + Math.random() * 45, 105 + Math.random() * 20, 0.068, v * 0.48, 'triangle', tDelay);
        // Tiếng túi khí va đập trầm ấm
        this.nz(540 + Math.random() * 200, 2.2, 0.048, v * 0.85, 'bandpass', 0.003, tDelay);
        // Tiếng vỏ nhựa vinyl tách sắc
        this.nz(1850 + Math.random() * 500, 1.6, 0.022, v * 0.42, 'bandpass', 0.002, tDelay + 0.002);
      }
    }
  },
  tone(f0, f1, dur, vol, type = 'sine', delay = 0, reverbAmt = 0) {
    const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master);
    if (reverbAmt > 0) this.sendReverb(g, reverbAmt);
    o.start(t); o.stop(t + dur + 0.05);
  },
  sneakerSqueak(intensity = 1) {
    const c = this.ctx, t0 = c.currentTime;
    const s = Math.max(0.55, Math.min(1.25, intensity));
    const dur = 0.068 + Math.random() * 0.048;
    const fStart = 2380 + Math.random() * 520;
    const fEnd = fStart * (0.86 + Math.random() * 0.24);
    const osc = c.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(fStart, t0);
    osc.frequency.exponentialRampToValueAtTime(fEnd, t0 + dur);
    // Điều biến FM nhẹ tạo tiếng ma sát đế cao su rít trên thảm Taraflex
    const fm = c.createOscillator();
    const fmG = c.createGain();
    fm.frequency.value = 34 + Math.random() * 18;
    fmG.gain.value = 140 + Math.random() * 70;
    fm.connect(fmG);
    fmG.connect(osc.frequency);
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = fStart * 1.02;
    bp.Q.value = 4.2;
    const g = c.createGain();
    const peak = 0.052 * s;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + 0.008);
    g.gain.setValueAtTime(peak * 0.85, t0 + dur * 0.62);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(bp); bp.connect(g); g.connect(this.master);
    this.sendReverb(g, 0.20);
    osc.start(t0); fm.start(t0);
    osc.stop(t0 + dur + 0.04); fm.stop(t0 + dur + 0.04);
    // Chút ma sát khô mịn
    this.nz(3900 + Math.random() * 600, 3.0, dur * 0.72, 0.036 * s, 'bandpass', 0.004, 0, 0.14);
  },
  play(name, p = 1) {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    if (!this.crowdEnabled && (name === 'cheer' || name === 'crowd_gasp' || name === 'crowd_cheer' || name === 'crowd_roar' || name === 'crowd_tension')) return;
    switch (name) {
      case 'hit': {
        const s = Math.max(0.35, Math.min(1.2, p));
        this.nz(2200 + s * 1650, 1.35, 0.055 + 0.045 * s, 0.26 + 0.34 * s, 'bandpass', 0.001, 0, 0.18);
        this.tone(1320 + s * 340, 480, 0.048, 0.12 * s + 0.03, 'triangle', 0, 0.16);
        break;
      }
      case 'soft': {
        const s = Math.max(0.3, Math.min(0.9, p));
        this.nz(1650 + s * 400, 1.8, 0.046, 0.18 * (0.7 + s * 0.5), 'bandpass', 0.002, 0, 0.10);
        this.tone(1060, 580, 0.032, 0.048 * (0.7 + s * 0.5), 'triangle', 0, 0.08);
        break;
      }
      case 'drive': {
        const s = Math.max(0.65, Math.min(1.25, p));
        this.nz(2850 + s * 950, 1.05, 0.075, 0.44 * s, 'bandpass', 0.001, 0, 0.24);
        this.tone(1680 + s * 220, 540, 0.055, 0.20 * s, 'triangle', 0, 0.22);
        this.tone(320, 130, 0.048, 0.11 * s, 'sine', 0, 0.12);
        break;
      }
      case 'smash': {
        const s = Math.max(0.75, Math.min(1.4, p));
        // 3 lớp: tiếng quất cước sắc bén + tiếng nổ mặt vợt + âm bass dội ngực nhà thi đấu
        this.nz(3550 + s * 550, 0.85, 0.11, 0.72 * s, 'bandpass', 0.001, 0, 0.36);
        this.tone(1420 + s * 180, 420, 0.068, 0.24 * s, 'triangle', 0, 0.32);
        this.tone(245, 74, 0.12, 0.32 * s, 'sine', 0, 0.28);
        this.nz(980, 1.2, 0.095, 0.34 * s, 'lowpass', 0.002, 0.006, 0.34);
        break;
      }
      case 'squeak':
        this.sneakerSqueak(p);
        break;
      case 'whoosh':
        this.nz(900 + p * 700, 0.7, 0.13, 0.06 + 0.06 * p, 'bandpass', 0.05);
        break;
      case 'net':
        // Tiếng bật dây căng mép lưới + sột soạt mắt lưới
        this.tone(295, 178, 0.14, 0.16, 'triangle', 0, 0.22);
        this.nz(480, 0.9, 0.18, 0.32, 'lowpass', 0.004, 0, 0.20);
        this.nz(1950, 2.2, 0.075, 0.09, 'bandpass', 0.006, 0.012, 0.16);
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
        const s = Math.max(0.5, Math.min(1.25, p));
        this.crowdFormant(460, 650, 1.5, 1.45, 0.24 * s, 0, 0.15, 0.55);
        this.crowdFormant(1120, 1380, 2.0, 1.3, 0.15 * s, 0.04, 0.16, 0.5);
        this.vocalCheer(360, 440, 0.75, 0.055 * s, 0.06);
        this.clapBurst(8, 1.05, 0.10 * s, 0.08);
        this.thunderstickBurst(4, 0.24, 0.16 * s, 0.08);
        this.tone(880, 880, 0.12, 0.05);
        this.tone(1320, 1320, 0.2, 0.045, 'sine', 0.09);
        break;
      }
      case 'crowd_gasp': {
        // Tiếng "ỒỒỒ!" nhanh của khán đài khi nhảy đập / chạm mép lưới / rally dài
        const s = Math.max(0.6, Math.min(1.3, p));
        this.crowdFormant(360, 560, 1.9, 0.9, 0.30 * s, 0.02, 0.10, 0.42);
        this.crowdFormant(920, 1380, 2.2, 0.82, 0.20 * s, 0.03, 0.11, 0.38);
        this.crowdFormant(190, 240, 0.9, 0.88, 0.18 * s, 0.02, 0.12, 0.44);
        this.vocalCheer(260, 340, 0.65, 0.065 * s, 0.05);
        this.vocalCheer(410, 510, 0.6, 0.045 * s, 0.08);
        this.thunderstickBurst(2, 0.20, 0.15 * s, 0.14);
        break;
      }
      case 'crowd_cheer': {
        // Tiếng reo hò "WOOO! YEAAAH!" + tràng pháo tay dày giòn tan
        const s = Math.max(0.55, Math.min(1.35, p));
        this.crowdFormant(540, 720, 1.45, 2.1, 0.36 * s, 0.01, 0.14, 0.82);
        this.crowdFormant(1120, 1460, 1.9, 1.95, 0.26 * s, 0.03, 0.16, 0.78);
        this.crowdFormant(2050, 2400, 2.3, 1.7, 0.14 * s, 0.06, 0.18, 0.7);
        this.crowdFormant(175, 250, 0.85, 2.0, 0.24 * s, 0.0, 0.15, 0.85);
        // Dàn giọng reo hò cổ vũ (nam + nữ lệch cao độ)
        this.vocalCheer(285, 390, 1.25, 0.095 * s, 0.04);
        this.vocalCheer(430, 540, 1.15, 0.08 * s, 0.09);
        this.vocalCheer(335, 455, 1.05, 0.07 * s, 0.28);
        this.vocalCheer(515, 620, 0.95, 0.06 * s, 0.42);
        this.clapBurst(18, 1.75, 0.14 * s, 0.08);
        this.thunderstickBurst(7, 0.21, 0.20 * s, 0.06);
        break;
      }
      case 'crowd_roar': {
        // Khán đài bùng nổ kiểu chung kết: 2 đợt reo hò vang dội + mưa pháo tay rộn rã
        const s = Math.max(0.6, Math.min(1.45, p));
        const dur = p >= 1.25 ? 3.6 : 3.15;
        // Làn sóng 1
        this.crowdFormant(540, 790, 1.35, dur, 0.44 * s, 0.0, 0.14, 1.15);
        this.crowdFormant(1160, 1560, 1.8, dur * 0.95, 0.32 * s, 0.03, 0.15, 1.05);
        this.crowdFormant(2100, 2550, 2.1, dur * 0.88, 0.19 * s, 0.05, 0.18, 0.95);
        this.crowdFormant(170, 265, 0.8, dur, 0.34 * s, 0.0, 0.15, 1.15);
        // Làn sóng 2 dâng trào sau 0.52s
        this.crowdFormant(620, 880, 1.5, dur * 0.78, 0.36 * s, 0.52, 0.22, 1.1);
        this.crowdFormant(1320, 1720, 1.9, dur * 0.72, 0.24 * s, 0.56, 0.24, 1.0);
        // Dàn giọng "WOOO / YEAAAH" đa tầng (tạo cảm giác cả nhà thi đấu vỡ òa)
        this.vocalCheer(265, 395, 1.65, 0.115 * s, 0.02);
        this.vocalCheer(395, 555, 1.5, 0.105 * s, 0.08);
        this.vocalCheer(520, 680, 1.35, 0.085 * s, 0.14);
        this.vocalCheer(310, 440, 1.55, 0.095 * s, 0.55);
        this.vocalCheer(455, 610, 1.4, 0.085 * s, 0.65);
        this.vocalCheer(585, 725, 1.15, 0.065 * s, 0.88);
        // Mưa pháo tay dày 32 phát vỗ tay 2 lớp + 2 cây cổ vũ đập "bịch bịch"
        this.clapBurst(32, dur * 0.82, 0.165 * s, 0.06);
        this.thunderstickBurst(12, 0.175, 0.24 * s, 0.04);
        if (p >= 1.2) {
          this.tone(523.25, 523.25, 0.55, 0.06, 'sine', 0.12);
          this.tone(659.25, 659.25, 0.65, 0.06, 'sine', 0.22);
          this.tone(783.99, 783.99, 0.8, 0.07, 'sine', 0.34);
          this.tone(1046.5, 1046.5, 1.1, 0.07, 'sine', 0.46);
        }
        break;
      }
      case 'crowd_tension': {
        this.crowdFormant(220, 290, 1.1, 1.4, 0.16, 0.0, 0.28, 0.55);
        this.crowdFormant(520, 610, 1.8, 1.25, 0.08, 0.08, 0.26, 0.5);
        this.clapBurst(3, 0.07, 0.10, 0.15);
        this.clapBurst(3, 0.07, 0.105, 0.55);
        this.clapBurst(4, 0.08, 0.12, 0.95);
        this.thunderstickBurst(4, 0.48, 0.17, 0.06, 0.012);
        break;
      }
      case 'whistle':
        this.tone(2700, 2650, 0.45, 0.09, 'sine', 0, 0.32);
        this.tone(2820, 2780, 0.45, 0.05, 'sine', 0, 0.30);
        break;
      case 'hawk':
        this.tone(520, 980, 0.18, 0.08, 'triangle', 0, 0.18);
        this.tone(980, 1320, 0.22, 0.09, 'sine', 0.16, 0.22);
        break;
      case 'click':
        this.tone(700, 500, 0.04, 0.05, 'triangle');
        break;
      case 'racket_tap':
        // Tiếng 2 khung vợt carbon chạm nhẹ chào đối thủ đầu trận
        this.tone(2150, 1280, 0.055, 0.16, 'triangle', 0, 0.28);
        this.nz(3600, 2.8, 0.032, 0.24, 'bandpass', 0.001, 0, 0.26);
        this.tone(1750, 980, 0.048, 0.10, 'sine', 0.06, 0.24);
        break;
      case 'hug_pat':
        // Tiếng vỗ vai ấm áp trong nghi thức ôm nhau cuối trận
        this.nz(420, 1.4, 0.055, 0.20, 'bandpass', 0.004);
        this.tone(185, 95, 0.06, 0.10, 'sine');
        this.nz(440, 1.4, 0.055, 0.18, 'bandpass', 0.004, 0.24);
        this.tone(190, 98, 0.06, 0.09, 'sine', 0.24);
        break;
      case 'intro_whoosh':
        // Hiệu ứng mở màn Intro + vệt cầu lao tới đập nổ ánh sáng
        this.nz(550, 0.7, 0.75, 0.16, 'bandpass', 0.28);
        this.nz(2900, 0.9, 0.18, 0.45, 'bandpass', 0.004, 1.05);
        this.tone(261.63, 523.25, 0.55, 0.08, 'sine', 1.05);
        this.tone(659.25, 659.25, 0.65, 0.07, 'sine', 1.15);
        this.tone(783.99, 783.99, 0.85, 0.07, 'sine', 1.25);
        break;
      case 'buy':
        this.tone(660, 660, 0.08, 0.11, 'sine');
        this.tone(880, 880, 0.10, 0.11, 'sine', 0.07);
        this.tone(1320, 1320, 0.18, 0.12, 'sine', 0.14);
        break;
      case 'page_flip':
        // Tiếng lật trang giấy cẩm nang tự nhiên (2 lớp lướt giấy mềm + sột soạt nhẹ)
        this.nz(1150, 1.4, 0.095, 0.14, 'bandpass', 0.012, 0.0);
        this.nz(2650, 1.9, 0.075, 0.09, 'bandpass', 0.010, 0.045);
        this.tone(240, 160, 0.055, 0.035, 'sine', 0.01);
        break;
    }
  },
};
