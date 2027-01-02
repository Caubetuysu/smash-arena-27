'use strict';
import { PH, clamp, lerp, stepShuttle3D } from './physics.js?v=54';

/* ============================================================
   Vận động viên 3D: chuyển động sân, chiều cao, thể lực & độ mỏi
   - Hỗ trợ đầy đủ 6 nhóm động tác: over, forehand, backhand, under, drive, netCross
   ============================================================ */
export const SW = { STRIKE: 0.09, FOLLOW: 0.21, RECOVER: 0.22 };

export const KITS = {
  red:    { shirt: 0xe11d48, accent: 0xfecdd3, shorts: 0x0f172a, skin: 0xf1c29b, hair: 0x1e293b, shoe: 0xf8fafc, racket: 0xfb7185, grip: 0x111827, band: 0xf8fafc },
  blue:   { shirt: 0x1d4ed8, accent: 0x93c5fd, shorts: 0x0f172a, skin: 0xe8b896, hair: 0x172554, shoe: 0xf8fafc, racket: 0x22d3ee, grip: 0x0e7490, band: 0xfacc15 },
  navy:   { shirt: 0x0f172a, accent: 0x38bdf8, shorts: 0x090d16, skin: 0xf3cfb6, hair: 0x78350f, shoe: 0xf8fafc, racket: 0x38bdf8, grip: 0x0f172a, band: 0xf8fafc },
  dark:   { shirt: 0x18181b, accent: 0xef4444, shorts: 0x090d16, skin: 0xf1c29b, hair: 0x09090b, shoe: 0xf8fafc, racket: 0xef4444, grip: 0x18181b, band: 0xef4444 },
  teal:   { shirt: 0x0f766e, accent: 0x5eead4, shorts: 0x0f172a, skin: 0xecc49e, hair: 0x1e293b, shoe: 0xf8fafc, racket: 0x2dd4bf, grip: 0x134e4a, band: 0xfef08a },
  violet: { shirt: 0x6d28d9, accent: 0xe9d5ff, shorts: 0x1e1b4b, skin: 0xf3d0b5, hair: 0x1e1b4b, shoe: 0xf8fafc, racket: 0xc084fc, grip: 0x3b0764, band: 0xfde047 },
  gold:   { shirt: 0xb45309, accent: 0xfde68a, shorts: 0x0f172a, skin: 0xf1c9a5, hair: 0x1e293b, shoe: 0xf8fafc, racket: 0xfacc15, grip: 0x451a03, band: 0xffffff },
  orange: { shirt: 0xc2410c, accent: 0xffedd5, shorts: 0x111827, skin: 0xf0c19d, hair: 0x18181b, shoe: 0xf8fafc, racket: 0xfb923c, grip: 0x431407, band: 0x38bdf8 },
};

export class Player3D {
  constructor(side, opts = {}) {
    this.side = side;              // 0: gần (+z, đánh -z), 1: xa (-z, đánh +z)
    this.dirZ = side === 0 ? -1 : 1;
    this.rightX = -this.dirZ;
    this.name = opts.name || (side === 0 ? 'Trần Minh Khoa' : 'Kento Momota');
    this.country = opts.country || (side === 0 ? 'VN' : 'JP');
    this.kit = opts.kit || (side === 0 ? KITS.red : KITS.blue);
    this.maxSpeed = opts.maxSpeed || 5.2;
    this.heightScale = opts.heightScale || 1.0;
    this.staminaDrainMul = opts.staminaDrainMul || 1.0;
    this.powerMul = 1.0;
    this.swingSpeedMul = 1.0;
    this.controlSigma = 0.0;
    this.jumpMul = 1.0;
    this.racketId = opts.racketId || 'drivex12';
    this.shoeId = opts.shoeId || 'pc65z4';
    this.accel = 32;
    this.stamina = 100;
    this.reset(0, side === 0 ? 3.8 : -3.8, true);
  }

  reset(x, z, fullStamina = false) {
    this.x = x;
    this.y = 0;
    this.z = z;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.onGround = true;
    if (fullStamina) this.stamina = 100;
    this.gait = 0;
    this.landT = 0;
    this.splitT = 0;
    this.lunge = 0;
    this.footMode = 'ready';
    this.facingLean = 0;
    this.t = Math.random() * 10;
    this.swing = null;
    this.holding = false;
    this.locked = false;
    this.moveX = 0;
    this.moveZ = 0;
    this.wantJump = false;
  }

  recoverBetweenPoints(amount = 28) {
    this.stamina = clamp(this.stamina + amount, 10, 100);
  }

  triggerSplitStep() {
    if (this.onGround && !this.swing) {
      this.splitT = 1.0;
    }
  }

  get minX() { return -3.45; }
  get maxX() { return 3.45; }
  get minZ() { return this.side === 0 ? 0.42 : -7.25; }
  get maxZ() { return this.side === 0 ? 7.25 : -0.42; }
  ownSide(z) { return this.side === 0 ? z >= -0.05 : z <= 0.05; }

  /** Vị trí cầm vợt chuẩn (sweet spot) ước lượng theo khung xương & chiều cao tay vợt. */
  getRacketWorldPos() {
    const sw = this.swing;
    const hs = this.heightScale;
    const baseY = this.y + 1.38 * hs;
    if (!sw) {
      return {
        x: this.x + this.rightX * 0.42 * hs,
        y: baseY + 0.12,
        z: this.z + this.dirZ * 0.35 * hs,
      };
    }
    const { fam, t, tc } = sw;
    const p = clamp(t / Math.max(0.05, tc), 0, 1.4);
    let lx = 0.45, ly = 0.1, lz = 0.45;
    if (fam === 'over') {
      lx = lerp(0.55, 0.3, Math.min(1, p));
      ly = p < 1 ? lerp(0.45, 0.94, p) : lerp(0.94, -0.1, (p - 1) / 0.4);
      lz = p < 1 ? lerp(-0.18, 0.42, p) : lerp(0.42, 0.65, (p - 1) / 0.4);
    } else if (fam === 'backOver') {
      lx = lerp(0.18, -0.68, Math.min(1, p));
      ly = p < 1 ? lerp(0.42, 0.88, p) : lerp(0.88, -0.06, (p - 1) / 0.4);
      lz = p < 1 ? lerp(-0.16, 0.36, p) : lerp(0.36, 0.58, (p - 1) / 0.4);
    } else if (fam === 'forehand') {
      lx = p < 1 ? lerp(0.85, 0.72, p) : lerp(0.72, 0.05, (p - 1) / 0.4);
      ly = lerp(0.05, 0.18, Math.min(1, p));
      lz = p < 1 ? lerp(-0.2, 0.64, p) : lerp(0.64, 0.76, (p - 1) / 0.4);
    } else if (fam === 'backhand') {
      lx = p < 1 ? lerp(0.25, -0.8, p) : lerp(-0.8, -0.25, (p - 1) / 0.4);
      ly = lerp(0.12, 0.18, Math.min(1, p));
      lz = p < 1 ? lerp(0.05, 0.6, p) : lerp(0.6, 0.74, (p - 1) / 0.4);
    } else {
      lx = sw.sideSign >= 0 ? 0.48 : -0.46;
      ly = p < 1 ? lerp(-0.46, -0.3, p) : lerp(-0.3, 0.25, (p - 1) / 0.4);
      lz = p < 1 ? lerp(0.18, 0.74 + this.lunge * 0.4, p) : lerp(0.74, 0.65, (p - 1) / 0.4);
    }
    return {
      x: this.x + this.rightX * lx * hs,
      y: Math.max(0.2, baseY + ly * hs),
      z: this.z + this.dirZ * lz * hs,
    };
  }

  /** Dự đoán thời điểm cầu bay vào tầm với 3D. */
  planContact3D(sh, wearMul = 1) {
    const sim = { x: sh.x, y: sh.y, z: sh.z, vx: sh.vx, vy: sh.vy, vz: sh.vz };
    const dt = 1 / 60;
    const hs = this.heightScale;
    let t = 0;
    while (t < 0.55) {
      stepShuttle3D(sim, dt, wearMul);
      t += dt;
      if (sim.y <= 0.04) break;
      if (t < 0.015 || !this.ownSide(sim.z)) continue;
      const px = clamp(this.x + this.vx * t * 0.5, this.minX, this.maxX);
      const pz = clamp(this.z + this.vz * t * 0.5, this.minZ, this.maxZ);
      const py = this.onGround ? 0 : Math.max(0, this.y + this.vy * t - 0.5 * PH.G * t * t);
      const horiz = Math.hypot(sim.x - px, sim.z - pz);
      const dy = sim.y - (py + 1.32 * hs);
      const maxH = (this.onGround ? 1.55 : 1.78) * hs;
      if (horiz <= 1.42 * hs && dy <= maxH && sim.y >= 0.16 && sim.y <= py + 2.88 * hs) {
        return {
          t,
          x: sim.x,
          y: sim.y,
          z: sim.z,
          lx: (sim.x - px) * this.rightX,
          ly: dy,
          lz: (sim.z - pz) * this.dirZ,
        };
      }
    }
    return null;
  }

  startSwing(intent, sh, serve = false, wearMul = 1, charge = 0.65) {
    if (this.swing && this.swing.t < this.swing.tc + 0.085) return false;
    const ch = clamp(Number.isFinite(charge) ? charge : 0.65, 0.5, 1.0);
    let plan = null;
    let tc = 0.15;
    let lx = 0.45, ly = 0.15, lz = 0.48;
    const swMul = clamp(this.swingSpeedMul || 1, 0.86, 1.16);
    if (serve) {
      tc = 0.23;
      lx = 0.28;
      ly = -0.32;
      lz = 0.52;
    } else if (sh) {
      plan = this.planContact3D(sh, wearMul);
      if (plan) {
        tc = clamp(plan.t / swMul, 0.052, 0.34);
        lx = plan.lx;
        ly = plan.ly;
        lz = plan.lz;
      } else {
        tc = clamp(0.15 / swMul, 0.09, 0.22);
        lx = (sh.x - this.x) * this.rightX;
        ly = sh.y - (this.y + 1.32 * this.heightScale);
        lz = (sh.z - this.z) * this.dirZ;
      }
    } else {
      tc = clamp(0.15 / swMul, 0.09, 0.22);
    }

    const hs = this.heightScale || 1;
    const isBackhand = !serve && lx < -0.18 * hs;
    const isTrick = intent === 'trickHoldDrop' || intent === 'trickFlickPush' || intent === 'trickSpinNet' || intent === 'trickSliceCross';
    let fam;
    if (serve) fam = 'under';
    else if (intent === 'trickHoldDrop' || intent === 'trickSliceCross') fam = lx < -0.22 * hs ? 'backOver' : 'over';
    else if (intent === 'trickSpinNet') fam = ly < 0.12 ? 'under' : (lx >= -0.14 * hs ? 'forehand' : 'backhand');
    else if (intent === 'trickFlickPush') fam = ly < 0.05 ? 'under' : (lx >= -0.14 * hs ? 'forehand' : 'backhand');
    else if (intent === 'drive') fam = lx >= -0.14 * hs ? 'forehand' : 'backhand';
    else if (intent === 'netCross') fam = ly < 0.1 ? 'under' : (lx >= -0.14 * hs ? 'forehand' : 'backhand');
    else if (ly > 0.32) fam = lx < -0.22 * hs ? 'backOver' : 'over';
    else if (ly < -0.32) fam = 'under';
    else fam = lx >= -0.14 * hs ? 'forehand' : 'backhand';

    const distXZ = Math.hypot(lx, lz);
    const reachRatio = clamp(distXZ / (1.58 * hs), 0, 1.25);
    const farStretch = !serve && distXZ > 1.08 * hs;
    const lungeMax = farStretch ? 1.18 : 1.12;
    const lungeTarget = fam === 'under'
      ? clamp(Math.max(0.38, (distXZ - 0.52) * 0.96), 0.38, lungeMax)
      : (distXZ > 0.82 ? clamp((distXZ - 0.55) * 0.96, 0, lungeMax) : 0);
    const jumpKind = Math.hypot(this.vx, this.vz) > 1.3 ? 'scissor' : 'china';
    this.swing = {
      fam,
      intent,
      t: 0,
      tc,
      serve: !!serve,
      plan,
      hit: false,
      missed: false,
      whoosh: false,
      backhand: isBackhand,
      isTrick,
      trickId: isTrick ? intent : '',
      farStretch,
      reachRatio,
      sideSign: lx >= -0.14 * hs ? 1 : -1,
      lungeTarget,
      aimYaw: 0,
      shotKey: '',
      jumpKind,
      charge: ch,
      contactDist: distXZ,
      contact: sh && Number.isFinite(sh.x) && Number.isFinite(sh.y) && Number.isFinite(sh.z)
        ? { x: sh.x, y: sh.y, z: sh.z }
        : null,
      launchDir: null,
    };

    const cost = ((intent === 'attack' || intent === 'drive' ? 1.9 : intent === 'netCross' ? 1.25 : 1.05) + lungeTarget * 1.75) * (0.85 + 0.35 * ch);
    this.stamina = Math.max(8, this.stamina - cost * this.staminaDrainMul);
    return true;
  }

  getSwingState() {
    const sw = this.swing;
    if (!sw) {
      return {
        active: false, fam: 'idle', phase: 'idle', u: 0, sideSign: 1,
        aimYaw: 0, shotKey: '', jumpKind: 'scissor', contact: null, launchDir: null,
        backhand: false, farStretch: false, reachRatio: 0,
      };
    }
    const { t, tc, fam, sideSign } = sw;
    const aimYaw = Number.isFinite(sw.aimYaw) ? sw.aimYaw : 0;
    const shotKey = sw.shotKey || '';
    const jumpKind = sw.jumpKind || 'scissor';
    const backhand = !!sw.backhand;
    const farStretch = !!sw.farStretch;
    const reachRatio = Number.isFinite(sw.reachRatio) ? sw.reachRatio : 0;
    const contact = sw.contact && Number.isFinite(sw.contact.x) && Number.isFinite(sw.contact.y) && Number.isFinite(sw.contact.z)
      ? { x: sw.contact.x, y: sw.contact.y, z: sw.contact.z }
      : null;
    const launchDir = sw.launchDir && Number.isFinite(sw.launchDir.x) && Number.isFinite(sw.launchDir.y) && Number.isFinite(sw.launchDir.z)
      ? { x: sw.launchDir.x, y: sw.launchDir.y, z: sw.launchDir.z }
      : null;
    const strDur = Math.min(SW.STRIKE, tc * 0.6);
    const windEnd = Math.max(0.01, tc - strDur);
    if (t < windEnd) return { active: true, fam, phase: 'wind', u: clamp(t / windEnd, 0, 1), sideSign, aimYaw, shotKey, jumpKind, contact, launchDir, backhand, farStretch, reachRatio };
    if (t < tc) return { active: true, fam, phase: 'strike', u: clamp((t - windEnd) / strDur, 0, 1), sideSign, aimYaw, shotKey, jumpKind, contact, launchDir, backhand, farStretch, reachRatio };
    if (t < tc + SW.FOLLOW) return { active: true, fam, phase: 'follow', u: clamp((t - tc) / SW.FOLLOW, 0, 1), sideSign, aimYaw, shotKey, jumpKind, contact, launchDir, backhand, farStretch, reachRatio };
    return { active: true, fam, phase: 'recover', u: clamp((t - tc - SW.FOLLOW) / SW.RECOVER, 0, 1), sideSign, aimYaw, shotKey, jumpKind, contact, launchDir, backhand, farStretch, reachRatio };
  }

  update(dt) {
    this.t += dt;
    const sw = this.swing;
    const moveMag = Math.hypot(this.moveX, this.moveZ);
    const norm = moveMag > 1 ? 1 / moveMag : 1;
    const mx = this.moveX * norm;
    const mz = this.moveZ * norm;

    // Khi đuối sức tốc độ giảm rõ rệt (từ 100% xuống 68%)
    const staminaMul = 0.68 + 0.32 * (this.stamina / 100);
    const swingSlow = sw ? (sw.lungeTarget > 0.25 ? 0.38 : 0.68) : 1;
    const spd = this.maxSpeed * staminaMul * swingSlow;

    const tvx = this.locked ? 0 : mx * spd;
    const tvz = this.locked ? 0 : mz * spd;
    if (this.locked) {
      this.vx = 0;
      this.vz = 0;
    } else {
      const a = (this.onGround ? this.accel : this.accel * 0.28) * dt;
      const dvx = tvx - this.vx;
      const dvz = tvz - this.vz;
      const dv = Math.hypot(dvx, dvz);
      if (dv > a) {
        this.vx += (dvx / dv) * a;
        this.vz += (dvz / dv) * a;
      } else {
        this.vx = tvx;
        this.vz = tvz;
      }
    }

    this.x = clamp(this.x + this.vx * dt, this.minX, this.maxX);
    this.z = clamp(this.z + this.vz * dt, this.minZ, this.maxZ);

    const curSpeed = Math.hypot(this.vx, this.vz);
    if (curSpeed > 2.8 && !this.locked) {
      this.stamina = Math.max(8, this.stamina - dt * 2.8 * this.staminaDrainMul);
    } else if (curSpeed < 1.1) {
      this.stamina = Math.min(100, this.stamina + dt * 6.8);
    } else {
      this.stamina = Math.min(100, this.stamina + dt * 2.4);
    }

    if (this.wantJump && this.onGround && !this.locked) {
      this.vy = 3.75 * (this.jumpMul || 1.0);
      this.onGround = false;
      this.stamina = Math.max(8, this.stamina - 4.0 * this.staminaDrainMul);
    }
    this.wantJump = false;

    if (!this.onGround) {
      this.vy -= PH.G * dt;
      this.y += this.vy * dt;
      if (this.y <= 0) {
        this.y = 0;
        this.vy = 0;
        this.onGround = true;
        this.landT = 1;
      }
    }
    this.landT = Math.max(0, this.landT - dt * 5);
    this.splitT = Math.max(0, this.splitT - dt * 4.2);

    if (this.onGround) {
      this.gait += (curSpeed * dt / 1.15) * Math.PI * 2;
    }

    const leanTarget = clamp(this.vx * this.rightX / 6, -0.35, 0.35);
    this.facingLean = lerp(this.facingLean, leanTarget, 1 - Math.exp(-dt * 10));

    // Xác định kiểu di chuyển chân (6 góc sân chuẩn BWF)
    if (!this.onGround) this.footMode = 'air';
    else if (this.lunge > 0.12) this.footMode = 'lunge';
    else if (curSpeed < 0.45) this.footMode = 'ready';
    else if (Math.abs(this.vx) > Math.abs(this.vz) * 1.15) this.footMode = 'chasse';
    else if (this.vz * this.dirZ < -0.55) this.footMode = 'retreat';
    else this.footMode = 'advance';

    if (sw) {
      sw.t += dt;
      const st = this.getSwingState();
      const lt = Number.isFinite(sw.lungeTarget) ? sw.lungeTarget : (sw.fam === 'under' ? 0.55 : 0);
      const lGoal = st.phase === 'wind' || st.phase === 'strike'
        ? lt * st.u
        : st.phase === 'follow'
          ? lt
          : lt * (1 - st.u);
      const curLunge = Number.isFinite(this.lunge) ? this.lunge : 0;
      this.lunge = lerp(curLunge, Number.isFinite(lGoal) ? lGoal : 0, 1 - Math.exp(-dt * 14));
      if (sw.t > sw.tc + SW.FOLLOW + SW.RECOVER) {
        this.swing = null;
      }
    } else {
      const curLunge = Number.isFinite(this.lunge) ? this.lunge : 0;
      this.lunge = lerp(curLunge, 0, 1 - Math.exp(-dt * 10));
    }
  }
}
