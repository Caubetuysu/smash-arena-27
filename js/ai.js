'use strict';
import { PH, clamp } from './physics.js?v=12';
import { KITS } from './player.js?v=12';

/* ============================================================
   AI đối thủ 3D — 8 tay vợt đẳng cấp thế giới + 4 nhóm phong cách
   - Phân tách rõ Độ khó (Tập chơi / Dễ / Vừa / Khó) và Phong cách Bot
   - Mô phỏng thể lực, độ mỏi (fatigue), chạy với (stretched) và lỗi tự nhiên
     để bot đánh có cảm xúc, biết đuối sức và thua lỗi như người thật.
   ============================================================ */
export const DIFF_TIERS = {
  beginner: {
    label: 'Tập chơi',
    desc: 'Rất thân thiện, bot dễ mắc lỗi & trả bóng bổng',
    speedMul: 0.66,
    reactAdd: 0.24,
    sigmaAdd: 0.50,
    errChance: 0.19,
    leaveMul: 0.35,
    smashMul: 0.32,
    humanHitBonus: 0.38,
    humanSpeed: 5.8,
    botStaminaMul: 1.35,
  },
  easy: {
    label: 'Dễ',
    desc: 'Vui vẻ dễ tiếp cận, bot biết mệt & đánh hỏng khi bị ép',
    speedMul: 0.78,
    reactAdd: 0.14,
    sigmaAdd: 0.30,
    errChance: 0.12,
    leaveMul: 0.55,
    smashMul: 0.58,
    humanHitBonus: 0.24,
    humanSpeed: 5.65,
    botStaminaMul: 1.18,
  },
  normal: {
    label: 'Vừa',
    desc: 'Cân bằng 50/50, ép góc khiến bot đuối sức rõ rệt',
    speedMul: 0.90,
    reactAdd: 0.05,
    sigmaAdd: 0.14,
    errChance: 0.06,
    leaveMul: 0.78,
    smashMul: 0.85,
    humanHitBonus: 0.10,
    humanSpeed: 5.5,
    botStaminaMul: 1.0,
  },
  hard: {
    label: 'Khó',
    desc: 'Thử thách cao thủ — vẫn tuân theo thể lực & độ mỏi',
    speedMul: 1.02,
    reactAdd: 0.0,
    sigmaAdd: 0.0,
    errChance: 0.025,
    leaveMul: 0.94,
    smashMul: 1.05,
    humanHitBonus: 0.0,
    humanSpeed: 5.45,
    botStaminaMul: 0.88,
  },
};

export const BOT_ROSTER = {
  lindan: {
    id: 'lindan',
    name: 'Lin Dan',
    country: 'CN',
    group: 'Tấn công / Áp đặt',
    style: 'Tấn công toàn diện & biến hóa',
    desc: 'Smash uy lực, đánh giả đổi nhịp bất ngờ',
    speed: 5.35, react: 0.17, sigma: 0.21,
    smash: 0.54, drive: 0.36, netCross: 0.28, drop: 0.38,
    jump: true, leave: 0.88, err: 0.045, staminaDrain: 1.0, height: 1.0,
    feint: 0.38, counter: 0.22, crossBias: 0.55, kit: KITS.dark,
    stats: { speed: 81, agility: 76, power: 92, control: 76, stamina: 75 },
  },
  lcw: {
    id: 'lcw',
    name: 'Lee Chong Wei',
    country: 'MY',
    group: 'Phòng thủ – Phản công',
    style: 'Tốc độ, linh hoạt & phản công',
    desc: 'Di chuyển nhanh, phản công góc khó mượt',
    speed: 5.72, react: 0.15, sigma: 0.22,
    smash: 0.44, drive: 0.42, netCross: 0.26, drop: 0.34,
    jump: true, leave: 0.90, err: 0.045, staminaDrain: 0.92, height: 0.98,
    feint: 0.18, counter: 0.55, crossBias: 0.58, kit: KITS.blue,
    stats: { speed: 94, agility: 83, power: 73, control: 72, stamina: 73 },
  },
  axelsen: {
    id: 'axelsen',
    name: 'Viktor Axelsen',
    country: 'DK',
    group: 'Tấn công / Áp đặt',
    style: 'Tấn công tầm vóc + kiểm soát',
    desc: 'Tầm cao vượt trội, bắt lưới & đập góc sâu',
    speed: 5.15, react: 0.19, sigma: 0.19,
    smash: 0.62, drive: 0.28, netCross: 0.22, drop: 0.30,
    jump: true, leave: 0.90, err: 0.04, staminaDrain: 1.08, height: 1.12,
    feint: 0.12, counter: 0.3, crossBias: 0.6, kit: KITS.navy,
    stats: { speed: 75, agility: 72, power: 96, control: 76, stamina: 77 },
  },
  momota: {
    id: 'momota',
    name: 'Kento Momota',
    country: 'JP',
    group: 'Kiểm soát / Điều tiết',
    style: 'Kiểm soát & điều tiết',
    desc: 'Đọc trận tốt, giữ cầu gọn, ít tự đánh hỏng',
    speed: 5.25, react: 0.16, sigma: 0.14,
    smash: 0.28, drive: 0.30, netCross: 0.34, drop: 0.46,
    jump: false, leave: 0.94, err: 0.025, staminaDrain: 0.85, height: 0.98,
    feint: 0.2, counter: 0.35, crossBias: 0.5, kit: KITS.blue,
    stats: { speed: 77, agility: 80, power: 71, control: 95, stamina: 73 },
  },
  ctc: {
    id: 'ctc',
    name: 'Chou Tien Chen',
    country: 'TW',
    group: 'Kiểm soát / Điều tiết',
    style: 'Bền bỉ, áp lực & đánh chéo sân',
    desc: 'Thể lực dày, đập nhanh & đẩy chéo khó chịu',
    speed: 5.20, react: 0.19, sigma: 0.24,
    smash: 0.48, drive: 0.38, netCross: 0.24, drop: 0.32,
    jump: true, leave: 0.86, err: 0.05, staminaDrain: 0.58, height: 1.03,
    feint: 0.15, counter: 0.25, crossBias: 0.72, kit: KITS.teal,
    stats: { speed: 76, agility: 74, power: 75, control: 75, stamina: 96 },
  },
  tty: {
    id: 'tty',
    name: 'Tai Tzu Ying',
    country: 'TW',
    group: 'Tốc độ & Tạt/Lưới',
    style: 'Sáng tạo & kỹ thuật cổ tay',
    desc: 'Kéo lưới cực gắt, cổ tay biến hóa khó lường',
    speed: 5.40, react: 0.17, sigma: 0.25,
    smash: 0.34, drive: 0.38, netCross: 0.62, drop: 0.48,
    jump: false, leave: 0.84, err: 0.068, staminaDrain: 1.02, height: 0.94,
    feint: 0.50, counter: 0.28, crossBias: 0.75, kit: KITS.violet,
    stats: { speed: 77, agility: 93, power: 72, control: 84, stamina: 70 },
  },
  lyd: {
    id: 'lyd',
    name: 'Lee Yong Dae',
    country: 'KR',
    group: 'Phòng thủ – Phản công',
    style: 'Phòng thủ & bắt lưới',
    desc: 'Thủ phẳng chắc, phản tạt nhanh & chụp lưới',
    speed: 5.45, react: 0.15, sigma: 0.20,
    smash: 0.38, drive: 0.56, netCross: 0.36, drop: 0.30,
    jump: false, leave: 0.89, err: 0.04, staminaDrain: 0.88, height: 1.02,
    feint: 0.15, counter: 0.52, crossBias: 0.52, kit: KITS.gold,
    stats: { speed: 81, agility: 88, power: 75, control: 83, stamina: 76 },
  },
  zsw: {
    id: 'zsw',
    name: 'Zheng Siwei',
    country: 'CN',
    group: 'Tốc độ & Tạt/Lưới',
    style: 'Tốc độ, Tạt cầu & Bắt lưới',
    desc: 'Nhịp đánh siêu nhanh, tạt cầu liên tục',
    speed: 5.65, react: 0.14, sigma: 0.24,
    smash: 0.50, drive: 0.65, netCross: 0.35, drop: 0.28,
    jump: true, leave: 0.86, err: 0.055, staminaDrain: 1.06, height: 0.99,
    feint: 0.22, counter: 0.38, crossBias: 0.55, kit: KITS.orange,
    stats: { speed: 91, agility: 86, power: 77, control: 71, stamina: 73 },
  },
};

export const BOT_LIST = Object.values(BOT_ROSTER);
export const OPPONENTS = {
  beginner: BOT_ROSTER.momota,
  easy: BOT_ROSTER.ctc,
  normal: BOT_ROSTER.momota,
  hard: BOT_ROSTER.axelsen,
};

export class AIController3D {
  constructor(player, level = 'easy', botId = 'lindan') {
    this.p = player;
    this.level = 'easy';
    this.botId = 'lindan';
    this.setConfig(level, botId);
    this.reset();
  }

  setLevel(level) {
    this.setConfig(level, this.botId);
  }

  setConfig(level = 'easy', botId = 'lindan') {
    this.level = DIFF_TIERS[level] ? level : 'easy';
    this.botId = BOT_ROSTER[botId] ? botId : 'lindan';
    this.tier = DIFF_TIERS[this.level];
    this.bot = BOT_ROSTER[this.botId];
    this.p.maxSpeed = this.bot.speed * this.tier.speedMul;
    this.p.heightScale = this.bot.height || 1.0;
    this.p.staminaDrainMul = (this.bot.staminaDrain || 1.0) * (this.tier.botStaminaMul || 1.0);
  }

  get lv() {
    const fatigue = clamp(1 - this.p.stamina / 100, 0, 0.92);
    return {
      react: this.bot.react + this.tier.reactAdd + fatigue * 0.16,
      sigma: this.bot.sigma + this.tier.sigmaAdd + fatigue * 0.38,
      leave: clamp(this.bot.leave * this.tier.leaveMul, 0.15, 0.96),
      smash: clamp(this.bot.smash * this.tier.smashMul, 0.08, 0.85),
      jump: this.bot.jump && this.level !== 'beginner' && fatigue < 0.55,
      whiff: clamp(this.tier.errChance * 0.55 + fatigue * 0.09, 0, 0.32),
    };
  }

  reset() {
    this.plan = null;
    this.react = 0;
    this.needPlan = false;
    this.swung = false;
    this.jumped = false;
    this.stretched = false;
  }

  get baseX() { return 0; }
  get baseZ() { return this.p.side === 0 ? 3.85 : -3.85; }

  onHit(byMe) {
    this.plan = null;
    this.swung = false;
    this.jumped = false;
    this.stretched = false;
    if (byMe) {
      this.needPlan = false;
      this.react = 0.14;
    } else {
      this.needPlan = true;
      this.react = this.lv.react * (0.78 + Math.random() * 0.44);
    }
  }

  onReplan() {
    if (!this.swung) {
      this.plan = null;
      this.needPlan = true;
      this.react = Math.min(this.react, 0.08);
    }
  }

  makePlan(game) {
    const p = this.p;
    const path = game.path;
    if (!path || !path.pts || !path.pts.length) return null;

    if (path.netY !== null && path.netY < PH.NET_H_CENTER - 0.01) {
      return { leave: true };
    }

    const out = Math.abs(path.landX) > PH.SINGLES_HALF_W + 0.04 || Math.abs(path.landZ) > PH.HALF_L + 0.04;
    if (out) {
      const mX = Math.max(0, Math.abs(path.landX) - PH.SINGLES_HALF_W);
      const mZ = Math.max(0, Math.abs(path.landZ) - PH.HALF_L);
      const margin = Math.max(mX, mZ);
      const certain = clamp(margin / 0.5, 0, 1);
      if (Math.random() < this.lv.leave * (0.35 + 0.65 * certain)) return { leave: true };
    }

    const now = game.time;
    const hs = p.heightScale || 1;
    const maxOver = (this.lv.jump ? 3.0 : 2.55) * hs;
    const effSpeed = p.maxSpeed * (0.68 + 0.32 * (p.stamina / 100));
    const cands = [];

    for (let i = 0; i < path.pts.length; i++) {
      const pt = path.pts[i];
      const tAbs = path.t0 + pt.t;
      const tl = tAbs - now;
      if (tl < 0.11 || !p.ownSide(pt.z) || pt.y < 0.28) continue;

      let fam, reachZ, jump = false;
      if (pt.y > 1.98 && pt.y < maxOver) {
        fam = 'over';
        reachZ = 0.26;
        jump = pt.y > 2.52 * hs;
      } else if (pt.y >= 1.08 && pt.y <= 1.98) {
        fam = 'side';
        reachZ = 0.55;
      } else if (pt.y < 1.08) {
        fam = 'under';
        reachZ = 0.72;
      } else continue;

      const reachX = fam === 'side' ? 0.5 : 0.28;
      const sideSign = pt.x >= p.x ? 1 : -1;
      const bx = clamp(pt.x - sideSign * reachX, p.minX, p.maxX);
      const bz = clamp(pt.z - p.dirZ * reachZ, p.minZ, p.maxZ);
      const dist = Math.hypot(bx - p.x, bz - p.z);
      const need = dist / effSpeed + 0.09;
      if (need > tl) continue;

      let score = fam === 'over' ? 3 : fam === 'side' ? 2 : 1;
      if (pt.vy < 0) score += 0.5;
      if (Math.abs(pt.z) < 2.2 && this.bot.id === 'axelsen') score += 0.45;
      score -= Math.abs(pt.x) * 0.04;
      cands.push({ tHit: tAbs, bx, bz, fam, x: pt.x, y: pt.y, z: pt.z, jump, dist, score });
    }

    let c;
    if (!cands.length) {
      const last = path.pts[path.pts.length - 1];
      const bx = clamp(last.x, p.minX, p.maxX);
      const bz = clamp(last.z - p.dirZ * 0.68, p.minZ, p.maxZ);
      c = {
        tHit: path.t0 + last.t - 0.04,
        bx, bz,
        fam: 'under',
        x: last.x,
        y: 0.35,
        z: last.z,
        jump: false,
        dist: Math.hypot(bx - p.x, bz - p.z),
      };
    } else {
      cands.sort((a, b) => b.score - a.score || a.tHit - b.tHit);
      c = cands[0];
    }

    this.stretched = c.dist > 2.35;
    c.lead = 0.18;

    // Lỗi tự nhiên khi độ khó dễ, bị ép góc hoặc đuối sức
    if (Math.random() < this.lv.whiff + (this.stretched ? 0.06 : 0)) {
      c.bx = clamp(c.bx + (Math.random() < 0.5 ? -1 : 1) * (0.75 + Math.random() * 0.5), p.minX, p.maxX);
    }
    return c;
  }

  chooseIntent(game) {
    const p = this.p;
    const opp = game.other(p);
    const c = this.plan || { fam: 'side', x: p.x, z: p.z };
    const bot = this.bot;
    const fatigue = clamp(1 - p.stamina / 100, 0, 0.92);
    const oppNet = Math.abs(opp.z);
    const myNet = Math.abs(c.z);
    const r = Math.random();

    // Khi đuối sức hoặc chạy với: bot có thể trả cầu lỏng giữa sân cho người chơi đập!
    const weakChance = this.tier.errChance * 0.65 + (fatigue > 0.35 ? fatigue * 0.32 : 0) + (this.stretched ? 0.18 : 0);
    if (r < weakChance) return 'high';

    const oppSmashed = game.lastShot === 'smash' || game.lastShot === 'kill';
    if (oppSmashed && Math.random() < (bot.counter || 0.25)) {
      return Math.random() < 0.58 ? 'drive' : 'soft';
    }

    if (c.fam === 'over') {
      const sm = this.lv.smash * (myNet < 4.9 ? 1.25 : 0.72) * (1 - fatigue * 0.4);
      if (Math.random() < sm) return 'attack';
      if (oppNet < 2.7) return 'high';
      if (oppNet > 5.0) return Math.random() < 0.7 ? 'soft' : 'high';
      return Math.random() < 0.48 ? 'soft' : 'high';
    }

    if (c.fam === 'side') {
      if (Math.random() < bot.drive * (1 - fatigue * 0.25)) return 'drive';
      if (Math.random() < 0.32 * this.tier.smashMul) return 'attack';
      return Math.random() < 0.58 ? 'high' : 'soft';
    }

    // Gần lưới: Tai Tzu Ying / Momota / Zheng Siwei rất thích KÉO LƯỚI!
    if (myNet < 2.5) {
      if (Math.random() < bot.netCross * (1 - fatigue * 0.25)) return 'netCross';
      return Math.random() < 0.52 ? 'soft' : 'high';
    }
    return Math.random() < 0.75 ? 'high' : 'soft';
  }

  chooseTarget(game, key) {
    const p = this.p;
    const opp = game.other(p);
    const bot = this.bot;
    const fatigue = clamp(1 - p.stamina / 100, 0, 0.92);
    const tzSign = opp.side === 0 ? 1 : -1;

    const wantCross = Math.random() < (bot.crossBias || 0.55);
    const openSideX = wantCross
      ? (p.x >= 0 ? -1 : 1)
      : (opp.x > 0.35 ? -1 : opp.x < -0.35 ? 1 : (Math.random() < 0.5 ? -1 : 1));
    // Đánh giả đổi hướng ở giây cuối (Lin Dan, Tai Tzu Ying)
    const feintFlip = Math.random() < (bot.feint || 0) * (1 - fatigue * 0.5) ? -1 : 1;
    const dirX = openSideX * feintFlip;

    let tx = clamp(dirX * (1.05 + Math.random() * 1.15), -2.3, 2.3);
    let tz;

    // Khi bị ép hoặc đuối sức: đôi lúc tự đánh ra ngoài biên hoặc quá ngắn!
    const forceErrChance = this.tier.errChance + bot.err + (fatigue > 0.45 ? (fatigue - 0.4) * 0.22 : 0) + (this.stretched ? 0.1 : 0);
    const willErr = Math.random() < forceErrChance;

    if (key === 'netCross') {
      tx = clamp((p.x >= 0 ? -1 : 1) * (1.65 + Math.random() * 0.65), -2.35, 2.35);
      tz = tzSign * (0.58 + Math.random() * 0.65);
    } else if (key === 'clear' || key === 'lift') {
      // Nếu đuối sức: bóng dễ rơi lửng giữa sân cho người chơi đập!
      const shortTired = fatigue > 0.4 || this.stretched || this.level === 'beginner';
      tz = tzSign * (shortTired && Math.random() < 0.45 ? (3.6 + Math.random() * 1.1) : (5.35 + Math.random() * 0.9));
    } else if (key === 'smash') {
      tz = tzSign * (2.6 + Math.random() * 1.9);
      tx = clamp(dirX * (1.2 + Math.random() * 0.95), -2.2, 2.2);
    } else if (key === 'kill') {
      tz = tzSign * (1.9 + Math.random() * 1.35);
    } else if (key === 'drive' || key === 'push') {
      tz = tzSign * (3.9 + Math.random() * 1.6);
      tx = clamp(dirX * (1.35 + Math.random() * 0.85), -2.25, 2.25);
    } else if (key === 'drop') {
      tz = tzSign * (1.25 + Math.random() * 0.95);
    } else if (key === 'net') {
      tz = tzSign * (0.65 + Math.random() * 0.72);
      tx = clamp(opp.x * 0.25 + dirX * (0.7 + Math.random() * 0.85), -2.0, 2.0);
    } else {
      tz = tzSign * 4.1;
    }

    if (willErr) {
      if (Math.random() < 0.55) {
        tx = (tx >= 0 ? 1 : -1) * (PH.SINGLES_HALF_W + 0.14 + Math.random() * 0.35);
      } else {
        tz = tzSign * (PH.HALF_L + 0.16 + Math.random() * 0.4);
      }
    }
    return { tx, tz };
  }

  update(dt, game, moveOnly = false) {
    const p = this.p;
    if (game.state !== 'rally') {
      p.moveX = 0;
      p.moveZ = 0;
      return;
    }

    let tx = this.baseX;
    let tz = this.baseZ;
    if (this.react > 0) {
      this.react -= dt;
    } else if (this.needPlan) {
      this.plan = this.makePlan(game);
      this.needPlan = false;
    }

    if (this.react <= 0 && this.plan && !this.plan.leave) {
      tx = this.plan.bx;
      tz = this.plan.bz;
      const tl = this.plan.tHit - game.time;
      if (!moveOnly) {
        if (this.lv.jump && this.plan.jump && !this.jumped && tl < 0.34) {
          p.wantJump = true;
          this.jumped = true;
        }
        if (!this.swung && tl <= this.plan.lead) {
          const intent = this.chooseIntent(game);
          if (game.requestSwing(p, intent)) this.swung = true;
        }
      }
    }

    const dx = tx - p.x;
    const dz = tz - p.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.08) {
      p.moveX = 0;
      p.moveZ = 0;
    } else {
      const m = clamp(d * 3.0, 0, 1);
      p.moveX = (dx / d) * m;
      p.moveZ = (dz / d) * m;
    }
  }
}
