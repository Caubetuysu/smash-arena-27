'use strict';
/* ============================================================
   Vật lý cầu lông 3D chuẩn BWF (tối ưu hiệu năng cao)
   - Trục x: ngang sân (-3.05 .. +3.05 m)
   - Trục y: chiều cao hướng lên (m)
   - Trục z: dọc sân (-6.70 .. +6.70 m), lưới ở z = 0
     Side 0 (bạn): z > 0, đánh về -z
     Side 1 (đối thủ): z < 0, đánh về +z
   - Lực cản khí động bậc 2 (F = -k|v|v), vận tốc rơi giới hạn ~6.8 m/s.
   - Bộ giải góc/tốc độ dùng mặt phẳng 2D (r, y) với bước RK2 1/36s,
     nhanh gấp ~12× so với lặp 3D đầy đủ để triệt tiêu giật lag khi đánh.
   ============================================================ */
export const PH = {
  G: 9.81,
  VT: 6.8,
  K: 9.81 / (6.8 * 6.8),
  COURT_W: 6.10,
  HALF_W: 3.05,
  SINGLES_W: 5.18,
  SINGLES_HALF_W: 2.59,
  COURT_L: 13.40,
  HALF_L: 6.70,
  NET_Z: 0,
  NET_H: 1.55,
  NET_H_CENTER: 1.524,
  SHORT_Z: 1.98,
  LONG_D_Z: 5.94,
  SERVE_LIMIT: 1.15,
  STEP: 1 / 90,
};

export const DEG = Math.PI / 180;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const randn = () => {
  let u = 0, v = 0;
  while (!u) u = Math.random();
  while (!v) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};
export const angNear = (a, b) => a + ((((b - a) % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
export const netHeightAt = (x) => PH.NET_H_CENTER + (PH.NET_H - PH.NET_H_CENTER) * Math.min(1, Math.abs(x) / PH.HALF_W);
export const wearToDragMul = (wear) => 1 + (clamp(100 - wear, 0, 80) / 100) * 0.14;

/** Hệ số cản khí động phụ thuộc tốc độ (váy lông ép gọn ở tốc độ đập cao, xòe khi rơi chậm). */
export function shuttleDragK(v, wearMul = 1) {
  let dyn = 1;
  if (v > 22) dyn = 1 - Math.min(0.055, (v - 22) * 0.0024);
  else if (v < 14) dyn = 1 + Math.min(0.06, Math.max(0, 14 - v) * 0.006);
  return PH.K * wearMul * dyn;
}

/** Kiểm tra điểm rơi trong sân đơn. */
export function isInSingles(x, z) {
  return Math.abs(x) <= PH.SINGLES_HALF_W && Math.abs(z) <= PH.HALF_L;
}

/** Khoảng cách gần nhất tới đường biên sân đơn (âm = trong sân, dương = ngoài sân). */
export function signedDistSingles(x, z) {
  const dx = Math.abs(x) - PH.SINGLES_HALF_W;
  const dz = Math.abs(z) - PH.HALF_L;
  if (dx <= 0 && dz <= 0) return Math.max(dx, dz);
  return Math.hypot(Math.max(0, dx), Math.max(0, dz));
}

/** Khoảng cách gần nhất tới đường biên hợp lệ (dùng cho IRS). */
export function closestBoundaryDist(x, z, isServe, serverSide, serverScore) {
  if (!isServe) return Math.abs(signedDistSingles(x, z));
  const receiverSign = serverSide === 0 ? -1 : 1;
  const even = serverScore % 2 === 0;
  const targetXSign = serverSide === 0 ? (even ? -1 : 1) : (even ? 1 : -1);
  const dSide = Math.min(Math.abs(x), Math.abs(Math.abs(x) - PH.SINGLES_HALF_W));
  const dX = x * targetXSign < 0 ? Math.abs(x) : dSide;
  const az = z * receiverSign;
  const dShort = Math.abs(az - PH.SHORT_Z);
  const dBack = Math.abs(az - PH.HALF_L);
  return Math.min(dX, dShort, dBack);
}

/** Kiểm tra ô giao bóng đơn hợp lệ. */
export function checkServeBox(x, z, serverSide, serverScore) {
  const receiverSign = serverSide === 0 ? -1 : 1;
  const even = serverScore % 2 === 0;
  const targetXSign = serverSide === 0 ? (even ? -1 : 1) : (even ? 1 : -1);
  const az = z * receiverSign;
  if (az < 0) return 'net';
  if (az < PH.SHORT_Z) return 'serveShort';
  if (az > PH.HALF_L) return 'serveOut';
  if (Math.abs(x) > PH.SINGLES_HALF_W) return 'serveOut';
  if (x * targetXSign < -0.02) return 'serveFault';
  return 'in';
}

export function stepShuttle3D(s, dt, wearMul = 1) {
  const halfDt = dt * 0.5;
  const v1 = Math.hypot(s.vx, s.vy, s.vz);
  const k1 = shuttleDragK(v1, wearMul) * v1;
  const vxM = s.vx - k1 * s.vx * halfDt;
  const vyM = s.vy - (PH.G + k1 * s.vy) * halfDt;
  const vzM = s.vz - k1 * s.vz * halfDt;
  const v2 = Math.hypot(vxM, vyM, vzM);
  const k2 = shuttleDragK(v2, wearMul) * v2;
  s.x += vxM * dt;
  s.y += vyM * dt;
  s.z += vzM * dt;
  s.vx -= k2 * vxM * dt;
  s.vy -= (PH.G + k2 * vyM) * dt;
  s.vz -= k2 * vzM * dt;
}

/** Mô phỏng nhanh trong mặt phẳng thẳng đứng (r, y) bằng RK2 (dt = 1/36s). */
function simPlane2D(y0, vr0, vy0, netR, wearMul = 1, maxT = 6.5) {
  const dt = 1 / 36;
  const halfDt = dt * 0.5;
  const G = PH.G;
  let r = 0, y = y0, vr = vr0, vy = vy0, t = 0, netY = null;

  while (t < maxT) {
    const pr = r, py = y;
    const v1 = Math.hypot(vr, vy);
    const k1 = shuttleDragK(v1, wearMul) * v1;
    const vrM = vr - k1 * vr * halfDt;
    const vyM = vy - (G + k1 * vy) * halfDt;
    const v2 = Math.hypot(vrM, vyM);
    const k2 = shuttleDragK(v2, wearMul) * v2;
    r += vrM * dt;
    y += vyM * dt;
    vr -= k2 * vrM * dt;
    vy -= (G + k2 * vyM) * dt;
    t += dt;

    if (netY === null && netR >= 0 && pr <= netR && r >= netR && r > pr) {
      netY = py + (y - py) * ((netR - pr) / (r - pr));
    }
    if (y <= 0) {
      const denom = py - y;
      const f = denom > 1e-6 ? py / denom : 1;
      return { landR: pr + (r - pr) * f, netY };
    }
  }
  return { landR: r, netY };
}

/** Mô phỏng đường bay 3D cho dự đoán điểm rơi & AI (dt = 1/60s). */
export function simulate3D(x0, y0, z0, vx, vy, vz, wearMul = 1, maxT = 7, record = false) {
  const s = { x: x0, y: y0, z: z0, vx, vy, vz };
  const dt = 1 / 60;
  let t = 0, netY = null, netX = null, apex = y0, i = 0;
  const pts = record ? [{ t: 0, x: x0, y: y0, z: z0, vx, vy, vz }] : null;
  while (t < maxT) {
    const px = s.x, py = s.y, pz = s.z;
    stepShuttle3D(s, dt, wearMul);
    t += dt;
    i++;
    if (s.y > apex) apex = s.y;
    if (netY === null && pz !== s.z && pz * s.z <= 0) {
      const f = (0 - pz) / (s.z - pz);
      netY = py + (s.y - py) * f;
      netX = px + (s.x - px) * f;
    }
    if (record && (i & 1) === 0) {
      pts.push({ t, x: s.x, y: s.y, z: s.z, vx: s.vx, vy: s.vy, vz: s.vz });
    }
    if (s.y <= 0) {
      const denom = py - s.y;
      const f = denom > 1e-6 ? py / denom : 1;
      const landX = px + (s.x - px) * f;
      const landZ = pz + (s.z - pz) * f;
      const landT = t - dt + dt * f;
      if (record) pts.push({ t: landT, x: landX, y: 0, z: landZ, vx: s.vx, vy: s.vy, vz: s.vz });
      return { landX, landZ, netY, netX, t: landT, apex, pts };
    }
  }
  return { landX: s.x, landZ: s.z, netY, netX, t, apex, pts };
}

/** Giải tốc độ nhanh bằng mặt phẳng 2D theo danh sách góc ưu tiên. */
export function solveByAngles3D(x0, y0, z0, tx, tz, angles, vMax, minClear, wearMul = 1) {
  const dx = tx - x0;
  const dz = tz - z0;
  const Dt = Math.hypot(dx, dz);
  const ux = Dt > 1e-4 ? dx / Dt : 0;
  const uz = Dt > 1e-4 ? dz / Dt : -Math.sign(z0 || 1);
  const netR = Math.abs(uz) > 1e-5 && z0 * uz < 0 ? -z0 / uz : -1;
  const nh = netR >= 0 ? netHeightAt(x0 + netR * ux) : PH.NET_H;
  let fallback = null;

  for (let ai = 0; ai < angles.length; ai++) {
    const aDeg = angles[ai];
    const c = Math.cos(aDeg * DEG);
    const s = Math.sin(aDeg * DEG);
    let lo = 1, hi = vMax, v;
    let r = simPlane2D(y0, c * hi, s * hi, netR, wearMul);
    if (r.landR < Dt) {
      v = hi;
    } else {
      for (let i = 0; i < 12; i++) {
        const m = (lo + hi) * 0.5;
        const rr = simPlane2D(y0, c * m, s * m, netR, wearMul);
        if (rr.landR < Dt) lo = m;
        else { hi = m; r = rr; }
      }
      v = hi;
    }
    const clear = netR < 0 ? (y0 - nh) : (r.netY === null ? -9 : r.netY - nh);
    const sol = {
      vx: ux * c * v,
      vy: s * v,
      vz: uz * c * v,
      speed: v,
      clear,
      landX: x0 + ux * r.landR,
      landZ: z0 + uz * r.landR,
      angle: aDeg,
    };
    if (clear >= minClear) return sol;
    if (!fallback || clear > fallback.clear) fallback = sol;
  }
  return fallback;
}

/** Giải góc chúc xuống nhanh cho cú đập/chặn/tạt tốc độ cố định. */
export function solveSmash3D(x0, y0, z0, tx, tz, speed, minClear, wearMul = 1) {
  const dx = tx - x0;
  const dz = tz - z0;
  const Dt = Math.hypot(dx, dz);
  const ux = Dt > 1e-4 ? dx / Dt : 0;
  const uz = Dt > 1e-4 ? dz / Dt : -Math.sign(z0 || 1);
  const netR = Math.abs(uz) > 1e-5 && z0 * uz < 0 ? -z0 / uz : -1;
  const nh = netR >= 0 ? netHeightAt(x0 + netR * ux) : PH.NET_H;
  const run = (a) => simPlane2D(y0, Math.cos(a * DEG) * speed, Math.sin(a * DEG) * speed, netR, wearMul, 4.5);

  let lo = -38, hi = 18, a, r;
  const rHi = run(hi);
  if (rHi.landR < Dt) { a = hi; r = rHi; }
  else {
    const rLo = run(lo);
    if (rLo.landR > Dt) { a = lo; r = rLo; }
    else {
      r = rHi;
      for (let i = 0; i < 11; i++) {
        const m = (lo + hi) * 0.5;
        const rr = run(m);
        if (rr.landR < Dt) lo = m;
        else { hi = m; r = rr; }
      }
      a = hi;
    }
  }
  let clear = netR < 0 ? (y0 - nh) : (r.netY === null ? -9 : r.netY - nh);
  let guard = 0;
  if (netR >= 0) {
    while (clear < minClear && guard++ < 36) {
      a += 0.7;
      r = run(a);
      clear = r.netY === null ? -9 : r.netY - nh;
    }
  }
  let usedSpeed = speed;
  const targetIn = Math.abs(tx) <= PH.SINGLES_HALF_W && Math.abs(tz) <= PH.HALF_L;
  const landX0 = x0 + ux * r.landR;
  const landZ0 = z0 + uz * r.landR;
  const overshoots = r.landR > Dt + 0.45 && (Math.abs(landX0) > PH.SINGLES_HALF_W - 0.06 || Math.abs(landZ0) > PH.HALF_L - 0.10);
  if (targetIn && overshoots && speed > 14) {
    let sLo = 14;
    let sHi = speed;
    let best = null;
    for (let it = 0; it < 10; it++) {
      const sMid = (sLo + sHi) * 0.5;
      const runM = (ang) => simPlane2D(y0, Math.cos(ang * DEG) * sMid, Math.sin(ang * DEG) * sMid, netR, wearMul, 4.5);
      let loM = -38, hiM = 18, aM = hiM, rM = runM(hiM);
      if (rM.landR >= Dt) {
        const rLoM = runM(loM);
        if (rLoM.landR > Dt) { aM = loM; rM = rLoM; }
        else {
          for (let j = 0; j < 10; j++) {
            const mm = (loM + hiM) * 0.5;
            const rr = runM(mm);
            if (rr.landR < Dt) loM = mm;
            else { hiM = mm; rM = rr; }
          }
          aM = hiM;
        }
      }
      let clrM = netR < 0 ? (y0 - nh) : (rM.netY === null ? -9 : rM.netY - nh);
      let gM = 0;
      if (netR >= 0) {
        while (clrM < minClear && gM++ < 28) {
          aM += 0.7;
          rM = runM(aM);
          clrM = rM.netY === null ? -9 : rM.netY - nh;
        }
      }
      const lxM = x0 + ux * rM.landR;
      const lzM = z0 + uz * rM.landR;
      const inM = Math.abs(lxM) <= PH.SINGLES_HALF_W - 0.04 && Math.abs(lzM) <= PH.HALF_L - 0.08;
      if (inM && clrM >= minClear * 0.85) {
        best = { a: aM, r: rM, clear: clrM, speed: sMid };
        sLo = sMid;
      } else {
        sHi = sMid;
      }
    }
    if (best) {
      a = best.a;
      r = best.r;
      clear = best.clear;
      usedSpeed = best.speed;
    }
  }
  const c = Math.cos(a * DEG);
  const s = Math.sin(a * DEG);
  return {
    vx: ux * c * usedSpeed,
    vy: s * usedSpeed,
    vz: uz * c * usedSpeed,
    speed: usedSpeed,
    clear,
    landX: x0 + ux * r.landR,
    landZ: z0 + uz * r.landR,
    angle: a,
  };
}

/** Giải quỹ đạo 3D cho bất kỳ thông số cú đánh nào. */
export function solveShot3D(x0, y0, z0, tx, tz, shotSpec, wearMul = 1, quality = 1, jump = false, charge = 0.65) {
  const ch = clamp(Number.isFinite(charge) ? charge : 0.65, 0.5, 1.0);
  if (shotSpec.speed) {
    const chargeScale = 0.70 + 0.48 * ch;
    const spd = shotSpec.speed * (0.84 + 0.16 * quality) * chargeScale * (jump ? 1.1 : 1);
    return solveSmash3D(x0, y0, z0, tx, tz, spd, shotSpec.clear ?? 0.06, wearMul);
  }
  const vCap = shotSpec.v * (0.88 + 0.24 * ch);
  const tightClear = (shotSpec.clear ?? 0.08) * (1 - 0.35 * Math.max(0, ch - 0.65));
  return solveByAngles3D(x0, y0, z0, tx, tz, shotSpec.angles, vCap, tightClear, wearMul);
}
