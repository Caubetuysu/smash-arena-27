'use strict';
import * as THREE from '../../vendor/three/three.module.js';
import { getRacket, getShoe } from '../equipment.js?v=53';
import { getCountryCode3 } from '../stats.js?v=53';
import { createProRacketMesh, createProShoeMesh } from './equipment3d.js?v=53';

/* ============================================================
   VĐV 3D Chuẩn Badminton 27 — SkinnedMesh Liền Khối & Giải Phẫu Thật (v45)
   - Xương THREE.Bone (13 khớp) khớp 100% tọa độ pivot cho solveArmIK & animatePlayerRig
   - SkinnedMesh liền khối: thân áo jersey V-taper + tay raglan + quần short may đo + tay/chân/tất
     (triệt tiêu hoàn toàn các khớp cầu rời ở vai, khuỷu, hông và đầu gối)
   - Khuôn mặt 512×512 sắc nét, đầu điêu khắc giải phẫu, tóc nhiều lọn & tóc đuôi ngựa nữ VĐV
   - Bàn tay có đủ lòng bàn tay, 4 ngón & ngón cái ôm cán vợt thật
   - Áo đấu sublimation 1024×1024 in tên thật VĐV + mã quốc gia + quốc kỳ + logo ngực
   ============================================================ */

const FEMALE_NAME_HINTS = [
  'an se-young', 'an se young', 'anseyoung',
  'chen yufei', 'chenyufei',
  'tai tzu ying', 'taitzuying',
  'nguyễn thùy linh', 'nguyen thuy linh', 'thùy linh', 'thuy linh',
  'akane yamaguchi', 'carolina marin', 'pusarla', 'sindhu', 'ratchanok', 'he bingjiao',
];

export function isFemaleAthleteName(name = '') {
  const n = String(name || '').trim().toLowerCase();
  if (!n) return false;
  return FEMALE_NAME_HINTS.some((h) => n.includes(h));
}

export function extractPlayerSurname(name = '') {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  if (parts.length === 1) return parts[0].toUpperCase().slice(0, 12);
  // Keep iconic short names crisp on back of jersey
  const joined = parts.join(' ');
  if (/an\s+se/i.test(joined)) return 'AN SE YOUNG';
  if (/tai\s+tzu/i.test(joined)) return 'TAI TZU YING';
  if (/lee\s+chong/i.test(joined)) return 'LEE C W';
  if (/lee\s+zii/i.test(joined)) return 'LEE ZII JIA';
  if (/loh\s+kean/i.test(joined)) return 'LOH K Y';
  if (/lin\s+dan/i.test(joined)) return 'LIN DAN';
  if (/shi\s+yuqi/i.test(joined)) return 'SHI YUQI';
  if (/chen\s+yufei/i.test(joined)) return 'CHEN YUFEI';
  if (/chou\s+tien/i.test(joined)) return 'CHOU T C';
  if (/lee\s+yong/i.test(joined)) return 'LEE Y D';
  if (/zheng\s+siwei/i.test(joined)) return 'ZHENG S W';
  if (/thùy linh|thuy linh/i.test(joined)) return 'THUY LINH';
  if (/tiến minh|tien minh/i.test(joined)) return 'TIEN MINH';
  if (/đức phát|duc phat/i.test(joined)) return 'DUC PHAT';
  if (/hải đăng|hai dang/i.test(joined)) return 'HAI DANG';
  return parts[parts.length - 1].toUpperCase().slice(0, 12);
}

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0 || 1e-6), 0, 1);
  return t * t * (3 - 2 * t);
}
function hexToCss(h) {
  return `#${Number(h >>> 0).toString(16).padStart(6, '0')}`;
}

function makeCanvasTex(w, h, drawFn, opts = {}) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  drawFn(ctx, w, h);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = opts.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.anisotropy = opts.anisotropy || 8;
  if (opts.wrap) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  return tex;
}

/* ============================================================
   1. Bộ xương 13 khớp (giữ nguyên 100% pivot cho solveArmIK)
   ============================================================ */
export function createAthleteSkeleton() {
  const makeBone = (name, x, y, z) => {
    const b = new THREE.Bone();
    b.name = name;
    b.position.set(x, y, z);
    return b;
  };

  const pelvis = makeBone('pelvis', 0, 0, 0);        // 0
  const torso = makeBone('torso', 0, 0.08, 0);       // 1
  const headGrp = makeBone('head', 0, 0.52, 0);      // 2
  const rSh = makeBone('rSh', -0.22, 0.41, 0);       // 3
  const rElb = makeBone('rElb', 0, -0.28, 0);        // 4
  const lSh = makeBone('lSh', 0.22, 0.41, 0);        // 5
  const lElb = makeBone('lElb', 0, -0.28, 0);        // 6
  const rHip = makeBone('rHip', -0.10, -0.06, 0);    // 7
  const rKnee = makeBone('rKnee', 0, -0.42, 0);      // 8
  const rAnkle = makeBone('rAnkle', 0, -0.34, 0);    // 9
  const lHip = makeBone('lHip', 0.10, -0.06, 0);     // 10
  const lKnee = makeBone('lKnee', 0, -0.42, 0);      // 11
  const lAnkle = makeBone('lAnkle', 0, -0.34, 0);    // 12

  pelvis.add(torso, rHip, lHip);
  torso.add(headGrp, rSh, lSh);
  rSh.add(rElb);
  lSh.add(lElb);
  rHip.add(rKnee);
  rKnee.add(rAnkle);
  lHip.add(lKnee);
  lKnee.add(lAnkle);

  const bones = [pelvis, torso, headGrp, rSh, rElb, lSh, lElb, rHip, rKnee, rAnkle, lHip, lKnee, lAnkle];
  return {
    bones,
    pelvis,
    torso,
    headGrp,
    rSh,
    rElb,
    lSh,
    lElb,
    legR: { hip: rHip, knee: rKnee, ankle: rAnkle },
    legL: { hip: lHip, knee: lKnee, ankle: lAnkle },
    idx: {
      pelvis: 0, torso: 1, head: 2,
      rSh: 3, rElb: 4, lSh: 5, lElb: 6,
      rHip: 7, rKnee: 8, rAnkle: 9,
      lHip: 10, lKnee: 11, lAnkle: 12,
    },
  };
}

function finalizeOutwardTube(positions, uvs, indices, skinIndices, skinWeights) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function pushSkinWeight(skinIndices, skinWeights, i0, w0, i1 = 0, w1 = 0, i2 = 0, w2 = 0) {
  const sum = w0 + w1 + w2 || 1;
  skinIndices.push(i0, i1, i2, 0);
  skinWeights.push(w0 / sum, w1 / sum, w2 / sum, 0);
}

/* ============================================================
   2. Tay, Chân & Tất SkinnedMesh liền khối (không khớp cầu rời)
   ============================================================ */
export function buildSkinnedArmGeo(shX, shY, shIdx, elbIdx, radSegs = 20, axialSegs = 26) {
  // Runs in body bind space from y = shY + 0.028 down to shY - 0.54 (wrist)
  const positions = [];
  const uvs = [];
  const indices = [];
  const skinIndices = [];
  const skinWeights = [];

  const yTop = 0.028;
  const yBot = -0.54;
  const elbowY = -0.28;

  for (let iy = 0; iy <= axialSegs; iy++) {
    const v = iy / axialSegs;
    const ly = lerp(yTop, yBot, v);
    const wy = shY + ly;

    // Anatomical deltoid -> bicep -> elbow -> forearm -> slender wrist taper
    let rx, rz;
    if (ly >= elbowY) {
      const t = (yTop - ly) / (yTop - elbowY); // 0 shoulder -> 1 elbow
      const delt = Math.exp(-Math.pow((t - 0.14) / 0.16, 2)) * 0.011;
      const bicep = Math.exp(-Math.pow((t - 0.52) / 0.25, 2)) * 0.008;
      rx = lerp(0.048, 0.032, t) + delt + bicep * 0.8;
      rz = lerp(0.046, 0.030, t) + delt * 0.7 + bicep * 1.15;
    } else {
      const t = (elbowY - ly) / (elbowY - yBot); // 0 elbow -> 1 wrist
      const fore = Math.exp(-Math.pow((t - 0.24) / 0.22, 2)) * 0.0075;
      rx = lerp(0.032, 0.021, t) + fore * 0.9;
      rz = lerp(0.030, 0.019, t) + fore * 1.1;
    }

    // Smooth skinning blend around elbow (±0.055m)
    const wElb = smoothstep(elbowY + 0.058, elbowY - 0.058, ly);
    const wSh = 1 - wElb;

    for (let ix = 0; ix <= radSegs; ix++) {
      const u = ix / radSegs;
      const ang = u * Math.PI * 2;
      // Front-facing seam at +Z = 0; winding checked below for outward normals
      const x = shX - Math.sin(ang) * rx;
      const z = Math.cos(ang) * rz;
      positions.push(x, wy, z);
      uvs.push(u, 1 - v);
      pushSkinWeight(skinIndices, skinWeights, shIdx, wSh, elbIdx, wElb);
    }
  }

  const row = radSegs + 1;
  for (let iy = 0; iy < axialSegs; iy++) {
    for (let ix = 0; ix < radSegs; ix++) {
      const a = iy * row + ix;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  return finalizeOutwardTube(positions, uvs, indices, skinIndices, skinWeights);
}

export function buildSkinnedLegGeo(hipX, hipY, hipIdx, kneeIdx, ankleIdx, radSegs = 20, axialSegs = 34) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const skinIndices = [];
  const skinWeights = [];

  const yTop = 0.025;
  const kneeY = -0.42;
  const yBot = -0.76;

  for (let iy = 0; iy <= axialSegs; iy++) {
    const v = iy / axialSegs;
    const ly = lerp(yTop, yBot, v);
    const wy = hipY + ly;

    let rx, rz, zOff = 0;
    if (ly >= kneeY) {
      const t = (yTop - ly) / (yTop - kneeY); // 0 hip -> 1 knee
      const quad = Math.exp(-Math.pow((t - 0.36) / 0.28, 2)) * 0.011;
      rx = lerp(0.074, 0.044, t) + quad * 0.72;
      rz = lerp(0.078, 0.046, t) + quad * 1.15;
      zOff = Math.exp(-Math.pow((t - 0.96) / 0.14, 2)) * 0.008; // subtle patella knee cap
    } else {
      const t = (kneeY - ly) / (kneeY - yBot); // 0 knee -> 1 ankle
      const calf = Math.exp(-Math.pow((t - 0.32) / 0.22, 2)) * 0.014;
      rx = lerp(0.044, 0.030, t) + calf * 0.85;
      rz = lerp(0.045, 0.031, t) + calf * 1.2;
      zOff = -calf * 0.45; // gastrocnemius curves toward back (-Z)
    }

    // Smooth skin weights across hip -> knee -> ankle
    const wKneeFromHip = smoothstep(kneeY + 0.068, kneeY - 0.068, ly);
    const wAnk = smoothstep(yBot + 0.075, yBot - 0.01, ly);
    const wHip = 1 - wKneeFromHip;
    const wKnee = wKneeFromHip * (1 - wAnk);
    const wAnkF = wKneeFromHip * wAnk;

    for (let ix = 0; ix <= radSegs; ix++) {
      const u = ix / radSegs;
      const ang = u * Math.PI * 2;
      const x = hipX - Math.sin(ang) * rx;
      const z = Math.cos(ang) * rz + zOff;
      positions.push(x, wy, z);
      uvs.push(u, 1 - v);
      pushSkinWeight(skinIndices, skinWeights, hipIdx, wHip, kneeIdx, wKnee, ankleIdx, wAnkF);
    }
  }

  const row = radSegs + 1;
  for (let iy = 0; iy < axialSegs; iy++) {
    for (let ix = 0; ix < radSegs; ix++) {
      const a = iy * row + ix;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  return finalizeOutwardTube(positions, uvs, indices, skinIndices, skinWeights);
}

export function buildSkinnedSockGeo(hipX, hipY, kneeIdx, ankleIdx, radSegs = 18, axialSegs = 10) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const skinIndices = [];
  const skinWeights = [];

  const kneeY = -0.42;
  const yTop = -0.605;
  const yBot = -0.765;

  for (let iy = 0; iy <= axialSegs; iy++) {
    const v = iy / axialSegs;
    const ly = lerp(yTop, yBot, v);
    const wy = hipY + ly;
    const t = (kneeY - ly) / (kneeY - (-0.76));
    const calf = Math.exp(-Math.pow((t - 0.32) / 0.22, 2)) * 0.014;
    const flare = v < 0.14 ? 0.004 : 0.0025;
    const rx = lerp(0.044, 0.030, t) + calf * 0.85 + flare;
    const rz = lerp(0.045, 0.031, t) + calf * 1.2 + flare;
    const zOff = -calf * 0.45;
    const wAnk = smoothstep(yBot + 0.08, yBot - 0.005, ly);
    const wKnee = 1 - wAnk;

    for (let ix = 0; ix <= radSegs; ix++) {
      const u = ix / radSegs;
      const ang = u * Math.PI * 2;
      positions.push(hipX - Math.sin(ang) * rx, wy, Math.cos(ang) * rz + zOff);
      uvs.push(u, 1 - v);
      pushSkinWeight(skinIndices, skinWeights, kneeIdx, wKnee, ankleIdx, wAnk);
    }
  }

  const row = radSegs + 1;
  for (let iy = 0; iy < axialSegs; iy++) {
    for (let ix = 0; ix < radSegs; ix++) {
      const a = iy * row + ix;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  return finalizeOutwardTube(positions, uvs, indices, skinIndices, skinWeights);
}

/* ============================================================
   3. Áo jersey V-taper, Tay áo Raglan & Quần short may đo SkinnedMesh
   ============================================================ */
export function buildSkinnedJerseyGeo(pelvisIdx, torsoIdx, radSegs = 32, axialSegs = 24) {
  // Body bind space: untucked jersey hem overlaps shorts at y = -0.055 up to collar at y = +0.57
  const positions = [];
  const uvs = [];
  const indices = [];
  const skinIndices = [];
  const skinWeights = [];

  const yBot = -0.055;
  const yTop = 0.568;

  for (let iy = 0; iy <= axialSegs; iy++) {
    const v = iy / axialSegs; // 0 bottom hem -> 1 collar
    const wy = lerp(yBot, yTop, v);

    let rx, rz;
    if (v < 0.22) {
      // Untucked jersey hem slightly flared over shorts
      const t = v / 0.22;
      rx = lerp(0.168, 0.146, t);
      rz = lerp(0.114, 0.100, t);
    } else if (v < 0.72) {
      // Athletic V-taper waist -> chest -> broad shoulders
      const t = (v - 0.22) / 0.50;
      rx = lerp(0.146, 0.214, Math.pow(t, 0.85));
      rz = lerp(0.100, 0.132, t);
    } else if (v < 0.86) {
      // Deltoid cap & upper chest shelf
      const t = (v - 0.72) / 0.14;
      rx = lerp(0.214, 0.184, t * t);
      rz = lerp(0.132, 0.116, t);
    } else {
      // Trapezius slope into athletic crew/V-neck collar
      const t = (v - 0.86) / 0.14;
      rx = lerp(0.184, 0.068, Math.pow(t, 0.8));
      rz = lerp(0.116, 0.068, Math.pow(t, 0.8));
    }

    const wTorso = smoothstep(0.02, 0.20, wy);
    const wPelvis = 1 - wTorso;

    for (let ix = 0; ix <= radSegs; ix++) {
      const u = ix / radSegs;
      const ang = u * Math.PI * 2;
      const sinA = Math.sin(ang);
      const cosA = Math.cos(ang);
      let modX = rx;
      let modZ = rz;

      // Sculpted pectoral fullness (+Z) & scapulae/lat definition (-Z)
      if (v > 0.44 && v < 0.86) {
        const band = Math.sin(((v - 0.44) / 0.42) * Math.PI);
        if (cosA > 0.1) {
          const pec = Math.exp(-Math.pow((Math.abs(sinA) - 0.46) / 0.34, 2)) * 0.016 * band * cosA;
          modZ += pec;
        } else if (cosA < -0.1) {
          const back = Math.exp(-Math.pow((Math.abs(sinA) - 0.50) / 0.36, 2)) * 0.011 * band * (-cosA);
          modZ += back;
        }
      }
      // Subtle vertical hem drape wave near bottom edge
      if (v < 0.25) {
        const drapeFade = 1 - v / 0.25;
        const ripple = Math.sin(ang * 7) * 0.004 * drapeFade;
        modX += ripple;
        modZ += ripple;
      }

      // Subtle V-neck dip at front center (+Z) near collar
      let yAdj = wy;
      if (v > 0.90 && cosA > 0.45) {
        yAdj -= (cosA - 0.45) * 0.052 * ((v - 0.90) / 0.10);
      }

      // u=0.0 (+Z front chest), u=0.5 (-Z back surname+code+flag)
      const x = -sinA * modX;
      const z = cosA * modZ;
      positions.push(x, yAdj, z);
      uvs.push(u, v);
      pushSkinWeight(skinIndices, skinWeights, pelvisIdx, wPelvis, torsoIdx, wTorso);
    }
  }

  const row = radSegs + 1;
  for (let iy = 0; iy < axialSegs; iy++) {
    for (let ix = 0; ix < radSegs; ix++) {
      const a = iy * row + ix;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      // Note v increases upward here (wy ascends), so outward normal needs (a, c, b)
      indices.push(a, c, b, b, c, d);
    }
  }
  return finalizeOutwardTube(positions, uvs, indices, skinIndices, skinWeights);
}

export function buildSkinnedSleeveGeo(shX, shY, torsoIdx, shIdx, radSegs = 18, axialSegs = 10) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const skinIndices = [];
  const skinWeights = [];

  const yTop = 0.036;
  const yBot = -0.145;
  const signX = shX < 0 ? -1 : 1;

  for (let iy = 0; iy <= axialSegs; iy++) {
    const v = iy / axialSegs; // 0 top shoulder -> 1 cuff hem
    const ly = lerp(yTop, yBot, v);
    const wy = shY + ly;
    const rx = lerp(0.068, 0.056, v);
    const rz = lerp(0.064, 0.054, v);
    const cx = shX - signX * lerp(0.018, 0.0, v);

    // Upper sleeve hugs torso shoulder; lower sleeve moves with upper arm
    const wSh = smoothstep(0.032, -0.068, ly);
    const wTorso = 1 - wSh;

    for (let ix = 0; ix <= radSegs; ix++) {
      const u = ix / radSegs;
      const ang = u * Math.PI * 2;
      const x = cx - Math.sin(ang) * rx;
      const z = Math.cos(ang) * rz;
      positions.push(x, wy, z);
      uvs.push(u, 1 - v);
      pushSkinWeight(skinIndices, skinWeights, torsoIdx, wTorso, shIdx, wSh);
    }
  }

  const row = radSegs + 1;
  for (let iy = 0; iy < axialSegs; iy++) {
    for (let ix = 0; ix < radSegs; ix++) {
      const a = iy * row + ix;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  return finalizeOutwardTube(positions, uvs, indices, skinIndices, skinWeights);
}

export function buildSkinnedShortsGeo(pelvisIdx, rHipIdx, lHipIdx, radSegs = 24, axialSegs = 12) {
  // Two flared athletic short legs seamlessly merged with pelvis waist band
  const positions = [];
  const uvs = [];
  const indices = [];
  const skinIndices = [];
  const skinWeights = [];

  // Part A: Pelvis waist block (y = +0.07 -> -0.11)
  const addTube = (cx, yTop, yBot, rFn, wFn, aSegs, rSegs, vFlip = false) => {
    const base = positions.length / 3;
    for (let iy = 0; iy <= aSegs; iy++) {
      const v = iy / aSegs;
      const wy = lerp(yTop, yBot, v);
      const { rx, rz } = rFn(v);
      for (let ix = 0; ix <= rSegs; ix++) {
        const u = ix / rSegs;
        const ang = u * Math.PI * 2;
        const x = cx - Math.sin(ang) * rx;
        const z = Math.cos(ang) * rz;
        positions.push(x, wy, z);
        uvs.push(u, vFlip ? v : 1 - v);
        const w = wFn(x, wy, v);
        pushSkinWeight(skinIndices, skinWeights, w[0], w[1], w[2] || 0, w[3] || 0, w[4] || 0, w[5] || 0);
      }
    }
    const row = rSegs + 1;
    for (let iy = 0; iy < aSegs; iy++) {
      for (let ix = 0; ix < rSegs; ix++) {
        const a = base + iy * row + ix;
        const b = a + 1;
        const c = a + row;
        const d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }
  };

  addTube(
    0, 0.068, -0.115,
    (v) => ({ rx: lerp(0.148, 0.168, v), rz: lerp(0.104, 0.118, v) }),
    (x, y, v) => {
      const hipW = smoothstep(0.01, -0.10, y) * 0.48;
      if (x < 0) return [pelvisIdx, 1 - hipW, rHipIdx, hipW];
      return [pelvisIdx, 1 - hipW, lHipIdx, hipW];
    },
    6, radSegs
  );

  // Part B: Right & Left flared tailored short legs (overlap pelvis at -0.05 down to -0.285)
  for (const [cx, hIdx] of [[-0.10, rHipIdx], [0.10, lHipIdx]]) {
    addTube(
      cx, -0.055, -0.285,
      (v) => ({ rx: lerp(0.088, 0.095, v), rz: lerp(0.092, 0.098, v) }),
      (_x, _y, v) => {
        const wHip = smoothstep(0.0, 0.35, v) * 0.9 + 0.1;
        return [hIdx, wHip, pelvisIdx, 1 - wHip];
      },
      axialSegs, 18
    );
  }

  return finalizeOutwardTube(positions, uvs, indices, skinIndices, skinWeights);
}

/* ============================================================
   4. Đầu điêu khắc giải phẫu, Khuôn mặt 512×512 & Tóc nhiều lọn
   ============================================================ */
export function makeProFaceTexture(skinHex) {
  const base = hexToCss(skinHex);
  return makeCanvasTex(512, 512, (ctx, W, H) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, W, H);

    // Subtle facial shading: jawline contour, temples, under-brow, cheekbones
    const vig = ctx.createRadialGradient(W * 0.5, H * 0.48, W * 0.05, W * 0.5, H * 0.5, W * 0.32);
    vig.addColorStop(0, 'rgba(255,244,232,0.12)');
    vig.addColorStop(0.65, 'rgba(220,160,125,0.02)');
    vig.addColorStop(1, 'rgba(72,30,14,0.18)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);

    // Subtle jaw / temple sculpting shadows
    const jawL = ctx.createRadialGradient(W * 0.38, H * 0.62, 6, W * 0.38, H * 0.62, 58);
    jawL.addColorStop(0, 'rgba(85,40,22,0.14)');
    jawL.addColorStop(1, 'rgba(85,40,22,0)');
    ctx.fillStyle = jawL; ctx.fillRect(0, 0, W, H);
    const jawR = ctx.createRadialGradient(W * 0.62, H * 0.62, 6, W * 0.62, H * 0.62, 58);
    jawR.addColorStop(0, 'rgba(85,40,22,0.14)');
    jawR.addColorStop(1, 'rgba(85,40,22,0)');
    ctx.fillStyle = jawR; ctx.fillRect(0, 0, W, H);

    // Natural athletic cheek warmth
    for (const cx of [W * 0.432, W * 0.568]) {
      ctx.fillStyle = 'rgba(218, 102, 86, 0.14)';
      ctx.beginPath(); ctx.ellipse(cx, H * 0.535, 22, 13, 0, 0, Math.PI * 2); ctx.fill();
    }

    // Subtle orbital eye socket shading
    for (const ex of [W * 0.456, W * 0.544]) {
      const sock = ctx.createRadialGradient(ex, H * 0.478, 5, ex, H * 0.478, 28);
      sock.addColorStop(0, 'rgba(82, 42, 26, 0.18)');
      sock.addColorStop(1, 'rgba(82, 42, 26, 0)');
      ctx.fillStyle = sock;
      ctx.beginPath(); ctx.arc(ex, H * 0.478, 28, 0, Math.PI * 2); ctx.fill();
    }

    // Sculpted athletic eyebrows with hair strokes
    ctx.strokeStyle = 'rgba(26, 20, 16, 0.94)';
    ctx.lineCap = 'round';
    ctx.lineWidth = 7.2;
    ctx.beginPath(); ctx.moveTo(W * 0.422, H * 0.435); ctx.quadraticCurveTo(W * 0.456, H * 0.417, W * 0.483, H * 0.432); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(W * 0.517, H * 0.432); ctx.quadraticCurveTo(W * 0.544, H * 0.417, W * 0.578, H * 0.435); ctx.stroke();

    // Crisp expressive eyes: sclera, dark iris ring, pupil, dual catchlights, upper lash line
    for (const ex of [W * 0.456, W * 0.544]) {
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath(); ctx.ellipse(ex, H * 0.478, 15.5, 9.2, 0, 0, Math.PI * 2); ctx.fill();
      // Soft upper sclera shadow
      ctx.fillStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.beginPath(); ctx.ellipse(ex, H * 0.471, 14.5, 3.8, 0, 0, Math.PI * 2); ctx.fill();
      // Iris with radial dark rim
      ctx.fillStyle = '#292524';
      ctx.beginPath(); ctx.arc(ex, H * 0.479, 8.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#44403c';
      ctx.beginPath(); ctx.arc(ex, H * 0.481, 6.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#09090b';
      ctx.beginPath(); ctx.arc(ex, H * 0.479, 3.8, 0, Math.PI * 2); ctx.fill();
      // Dual specular catchlights
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(ex + 2.8, H * 0.471, 2.2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(ex - 2.4, H * 0.485, 1.0, 0, Math.PI * 2); ctx.fill();
      // Upper lash line & soft lower lid crease
      ctx.strokeStyle = 'rgba(20, 14, 12, 0.88)';
      ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.ellipse(ex, H * 0.480, 15.8, 9.2, 0, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
      ctx.strokeStyle = 'rgba(92, 52, 34, 0.25)';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.ellipse(ex, H * 0.483, 14.5, 8.5, 0, Math.PI * 0.16, Math.PI * 0.84); ctx.stroke();
    }

    // Sculpted nose bridge highlight + nostril shadow
    ctx.strokeStyle = 'rgba(255, 240, 224, 0.26)';
    ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.moveTo(W * 0.5, H * 0.455); ctx.lineTo(W * 0.5, H * 0.532); ctx.stroke();
    ctx.strokeStyle = 'rgba(105, 58, 36, 0.26)';
    ctx.lineWidth = 3.6;
    ctx.beginPath(); ctx.moveTo(W * 0.487, H * 0.468); ctx.lineTo(W * 0.485, H * 0.534); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(W * 0.513, H * 0.468); ctx.lineTo(W * 0.515, H * 0.534); ctx.stroke();
    ctx.fillStyle = 'rgba(110, 56, 36, 0.30)';
    ctx.beginPath(); ctx.ellipse(W * 0.486, H * 0.548, 4.6, 2.8, 0.25, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(W * 0.514, H * 0.548, 4.6, 2.8, -0.25, 0, Math.PI * 2); ctx.fill();

    // Determined athletic lips with subtle cupid's bow & lower-lip shadow
    ctx.strokeStyle = 'rgba(155, 68, 60, 0.85)';
    ctx.lineWidth = 5.2;
    ctx.beginPath();
    ctx.moveTo(W * 0.464, H * 0.602);
    ctx.quadraticCurveTo(W * 0.5, H * 0.618, W * 0.536, H * 0.602);
    ctx.stroke();
    ctx.fillStyle = 'rgba(195, 102, 92, 0.42)';
    ctx.beginPath(); ctx.ellipse(W * 0.5, H * 0.614, 15, 5.2, 0, 0, Math.PI); ctx.fill();
    ctx.fillStyle = 'rgba(85, 42, 24, 0.22)';
    ctx.beginPath(); ctx.ellipse(W * 0.5, H * 0.630, 12, 3.2, 0, 0, Math.PI * 2); ctx.fill();
  });
}

let _hairStrandCache = null;
function getHairStrandMaps() {
  if (_hairStrandCache) return _hairStrandCache;
  const w = 256, h = 256;
  const bCv = document.createElement('canvas');
  bCv.width = w; bCv.height = h;
  const bCtx = bCv.getContext('2d');
  bCtx.fillStyle = '#707070';
  bCtx.fillRect(0, 0, w, h);
  for (let i = 0; i < 420; i++) {
    const x = (i / 420) * w;
    const tone = 82 + ((i * 53) % 120);
    bCtx.strokeStyle = `rgb(${tone},${tone},${tone})`;
    bCtx.lineWidth = 1.6;
    bCtx.beginPath();
    bCtx.moveTo(x, 0);
    bCtx.quadraticCurveTo(x + Math.sin(i * 0.7) * 6, h * 0.5, x + Math.cos(i * 0.5) * 4, h);
    bCtx.stroke();
  }
  _hairStrandCache = makeCanvasTex(w, h, (ctx) => ctx.drawImage(bCv, 0, 0), { linear: true, wrap: true });
  return _hairStrandCache;
}

function makeSculptedHeadGeo() {
  const geo = new THREE.SphereGeometry(0.100, 32, 24);
  // Rotate so UV u=0.5 faces straight +Z (matching face texture center)
  geo.rotateY(-Math.PI / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i);
    let y = p.getY(i);
    let z = p.getZ(i);

    // Athletic cranial ratios
    x *= 0.90;
    y *= 1.12;
    z *= 0.98;

    // Tapered jawline & defined athletic chin (lower front)
    if (y < -0.015) {
      const jt = clamp((-y - 0.015) / 0.095, 0, 1);
      x *= lerp(1.0, 0.68, Math.pow(jt, 1.3));
      if (z > 0) z *= lerp(1.0, 0.92, jt * 0.5);
      else z *= lerp(1.0, 0.72, jt);
    }
    // Slight cheekbone fullness
    if (y > -0.025 && y < 0.022 && z > 0.02) {
      const cheek = Math.exp(-Math.pow((Math.abs(x) - 0.055) / 0.028, 2));
      x += Math.sign(x) * cheek * 0.005;
      z += cheek * 0.004;
    }
    // Brow ridge protrusion
    if (y > 0.018 && y < 0.044 && z > 0.065) {
      z += Math.sin(((y - 0.018) / 0.026) * Math.PI) * 0.006;
    }
    // Subtle recessed eye sockets
    if (y > 0.002 && y < 0.025 && z > 0.065 && Math.abs(x) > 0.016 && Math.abs(x) < 0.052) {
      z -= 0.0045;
    }
    // Sculpted nose bridge & tip
    if (y > -0.030 && y < 0.024 && z > 0.072 && Math.abs(x) < 0.020) {
      const nx = 1 - Math.abs(x) / 0.020;
      const ny = smoothstep(0.024, -0.018, y) * smoothstep(-0.032, -0.016, y);
      z += nx * nx * ny * 0.016;
    }

    p.setXYZ(i, x, y, z);
  }
  p.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function createAnatomicalHead(headBone, skinMat, faceMat, hairMat, bandMat, isFemale = false) {
  // Neck blending into trapezius / jersey V-neck collar
  const neckGeo = new THREE.CylinderGeometry(0.046, 0.058, 0.145, 16);
  const neck = new THREE.Mesh(neckGeo, skinMat);
  neck.position.set(0, 0.018, -0.004);
  neck.castShadow = true;

  // Vertex-sculpted head mesh
  const headMesh = new THREE.Mesh(makeSculptedHeadGeo(), faceMat);
  headMesh.position.y = 0.148;
  headMesh.castShadow = true;

  // Sculpted ears
  const earGeo = new THREE.SphereGeometry(0.020, 10, 8);
  const earL = new THREE.Mesh(earGeo, skinMat);
  earL.scale.set(0.42, 1.24, 0.80);
  earL.position.set(0.089, 0.146, -0.008);
  const earR = new THREE.Mesh(earGeo, skinMat);
  earR.scale.set(0.42, 1.24, 0.80);
  earR.position.set(-0.089, 0.146, -0.008);

  // Hair cap with directional strand bump map
  hairMat.bumpMap = getHairStrandMaps();
  hairMat.bumpScale = 0.006;
  const hairCrown = new THREE.Mesh(new THREE.SphereGeometry(0.104, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
  hairCrown.scale.set(0.94, 1.12, 1.00);
  hairCrown.position.set(0, 0.156, -0.006);
  hairCrown.castShadow = true;
  const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.088, 16, 12), hairMat);
  hairBack.scale.set(0.94, 0.96, 0.78);
  hairBack.position.set(0, 0.142, -0.044);

  // 9 tapered swept athletic hair locks across crown & forehead (no flat capsule!)
  const locksGrp = new THREE.Group();
  locksGrp.position.set(0, 0.228, 0.022);
  const lockSpecs = [
    [-0.056, -0.006, 0.036, 0.28, 0.35, 0.42, 0.068],
    [-0.040, 0.006, 0.046, 0.34, 0.22, 0.26, 0.080],
    [-0.022, 0.012, 0.052, 0.38, 0.10, 0.12, 0.086],
    [-0.004, 0.014, 0.054, 0.40, -0.04, -0.04, 0.090],
    [0.014, 0.012, 0.052, 0.36, -0.16, -0.14, 0.086],
    [0.032, 0.008, 0.048, 0.32, -0.28, -0.24, 0.078],
    [0.050, -0.002, 0.038, 0.26, -0.38, -0.38, 0.068],
    [-0.068, -0.024, 0.014, 0.15, 0.45, 0.58, 0.062],
    [0.068, -0.024, 0.014, 0.15, -0.45, -0.58, 0.062],
  ];
  for (const [lx, ly, lz, rx, ry, rz, len] of lockSpecs) {
    const lockGeo = new THREE.ConeGeometry(0.017, len, 7);
    lockGeo.scale(0.85, 1.0, 0.55);
    const lock = new THREE.Mesh(lockGeo, hairMat);
    lock.position.set(lx, ly, lz);
    lock.rotation.set(Math.PI * 0.42 + rx, ry, rz);
    locksGrp.add(lock);
  }

  // Sleek low-profile forehead sweatband
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.010, 8, 24), bandMat);
  band.rotation.x = Math.PI / 2 - 0.10;
  band.scale.set(0.95, 1.02, 1.0);
  band.position.set(0, 0.194, 0.004);

  // Female pro high ponytail (dynamically swayed in animatePlayerRig)
  const ponytailGrp = new THREE.Group();
  ponytailGrp.position.set(0, 0.175, -0.095);
  const tie = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.007, 6, 12), bandMat);
  tie.rotation.x = Math.PI * 0.18;
  const tailGeo = new THREE.LatheGeometry([
    new THREE.Vector2(0.016, 0.00),
    new THREE.Vector2(0.032, -0.05),
    new THREE.Vector2(0.034, -0.11),
    new THREE.Vector2(0.022, -0.18),
    new THREE.Vector2(0.005, -0.24),
  ], 12);
  tailGeo.scale(0.92, 1.0, 0.78);
  const tailMesh = new THREE.Mesh(tailGeo, hairMat);
  tailMesh.position.set(0, 0.008, -0.018);
  tailMesh.rotation.x = 0.28;
  tailMesh.castShadow = true;
  ponytailGrp.add(tie, tailMesh);
  ponytailGrp.visible = !!isFemale;

  headBone.add(neck, headMesh, earL, earR, hairCrown, hairBack, locksGrp, band, ponytailGrp);
  return { ponytailGrp };
}

/* ============================================================
   5. Bàn tay giải phẫu (4 ngón + ngón cái ôm cán vợt)
   ============================================================ */
function createAthleteHand(skinMat, isGrip = true) {
  const g = new THREE.Group();
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.050, 0.020), skinMat);
  palm.scale.set(1.0, 1.0, 0.92);
  palm.castShadow = true;
  g.add(palm);

  const fingerGeo = new THREE.CapsuleGeometry(0.0056, 0.026, 4, 6);
  const fingerLens = [0.88, 1.0, 0.96, 0.80];
  for (let i = 0; i < 4; i++) {
    const fg = new THREE.Mesh(fingerGeo, skinMat);
    const ox = -0.0135 + i * 0.009;
    fg.scale.set(1, fingerLens[i], 1);
    if (isGrip) {
      fg.position.set(ox, -0.012, 0.020);
      fg.rotation.x = 1.25;
    } else {
      fg.position.set(ox, -0.030, 0.008);
      fg.rotation.x = 0.35;
    }
    g.add(fg);
  }
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.0064, 0.022, 4, 6), skinMat);
  if (isGrip) {
    thumb.position.set(0.020, 0.002, 0.016);
    thumb.rotation.set(0.65, 0, -0.65);
  } else {
    thumb.position.set(0.022, -0.008, 0.008);
    thumb.rotation.set(0.28, 0, -0.45);
  }
  g.add(thumb);
  return g;
}

/* ============================================================
   6. Texture Áo đấu 1024×1024 (tên thật VĐV) & Da người PBR
   ============================================================ */
export function makeProJerseyTexture(shirtHex, accentHex, code3 = 'VIE', countryCode = 'VN', pattern = 'diag', playerName = '', drawFlagFn = null) {
  const base = hexToCss(shirtHex);
  const acc = hexToCss(accentHex);
  const isLight = shirtHex === 0xf8fafc || shirtHex === 0xffffff;
  const surname = extractPlayerSurname(playerName);

  return makeCanvasTex(1024, 1024, (ctx, W, H) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, W, H);

    // Sublimation depth gradient
    const drape = ctx.createLinearGradient(0, 0, 0, H);
    drape.addColorStop(0, 'rgba(255,255,255,0.16)');
    drape.addColorStop(0.26, 'rgba(255,255,255,0.03)');
    drape.addColorStop(0.76, 'rgba(2,6,23,0.10)');
    drape.addColorStop(1, 'rgba(2,6,23,0.28)');
    ctx.fillStyle = drape;
    ctx.fillRect(0, 0, W, H);

    // Fine athletic polyester micro-texture
    ctx.fillStyle = 'rgba(255,255,255,0.025)';
    for (let y = 0; y < H; y += 10) ctx.fillRect(0, y, W, 3);

    // Country sublimation graphics
    ctx.save();
    ctx.fillStyle = acc;
    ctx.globalAlpha = 0.90;
    if (pattern === 'chevron') {
      ctx.beginPath();
      ctx.moveTo(0, H * 0.34); ctx.lineTo(W * 0.25, H * 0.44); ctx.lineTo(W * 0.5, H * 0.34);
      ctx.lineTo(W * 0.75, H * 0.44); ctx.lineTo(W, H * 0.34); ctx.lineTo(W, H * 0.43);
      ctx.lineTo(W * 0.75, H * 0.53); ctx.lineTo(W * 0.5, H * 0.43); ctx.lineTo(W * 0.25, H * 0.53); ctx.lineTo(0, H * 0.43);
      ctx.closePath(); ctx.fill();
    } else if (pattern === 'stripe') {
      ctx.fillRect(W * 0.35, 0, W * 0.055, H);
      ctx.fillRect(W * 0.595, 0, W * 0.055, H);
      ctx.fillRect(W * 0.02, 0, W * 0.04, H);
      ctx.fillRect(W * 0.94, 0, W * 0.04, H);
    } else if (pattern === 'split') {
      ctx.fillRect(0, H * 0.54, W, H * 0.46);
    } else if (pattern === 'cross') {
      ctx.fillRect(0, H * 0.40, W, H * 0.085);
      ctx.fillRect(W * 0.84, 0, W * 0.06, H);
      ctx.fillRect(W * 0.46, 0, W * 0.08, H * 0.85);
    } else if (pattern === 'band') {
      ctx.fillRect(0, H * 0.38, W, H * 0.13);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, H * 0.365, W, H * 0.025);
      ctx.fillRect(0, H * 0.505, W, H * 0.025);
    } else if (pattern === 'sakura') {
      ctx.beginPath();
      ctx.moveTo(0, H * 0.28); ctx.lineTo(W * 0.42, H * 0.48); ctx.lineTo(W * 0.32, H * 0.56); ctx.lineTo(0, H * 0.40);
      ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(W, H * 0.28); ctx.lineTo(W * 0.58, H * 0.48); ctx.lineTo(W * 0.68, H * 0.56); ctx.lineTo(W, H * 0.40);
      ctx.closePath(); ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(0, H * 0.42); ctx.lineTo(W * 0.35, H * 0.24); ctx.lineTo(W * 0.35, H * 0.34); ctx.lineTo(0, H * 0.54);
      ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(W, H * 0.42); ctx.lineTo(W * 0.65, H * 0.24); ctx.lineTo(W * 0.65, H * 0.34); ctx.lineTo(W, H * 0.54);
      ctx.closePath(); ctx.fill();
    }
    ctx.globalAlpha = 0.48;
    ctx.fillStyle = acc;
    ctx.fillRect(0, H * 0.86, W, H * 0.04);
    ctx.restore();

    // Breathable laser-cut side mesh panels (u ≈ 0.25 & u ≈ 0.75)
    ctx.fillStyle = 'rgba(2, 6, 23, 0.28)';
    ctx.fillRect(W * 0.21, 0, W * 0.08, H);
    ctx.fillRect(W * 0.71, 0, W * 0.08, H);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    for (let y = 24; y < H; y += 16) {
      for (const sx of [W * 0.225, W * 0.255, W * 0.275, W * 0.725, W * 0.755, W * 0.775]) {
        ctx.fillRect(sx, y, 4, 4);
      }
    }

    // Soft spine contour & abdominal folds
    const spine = ctx.createLinearGradient(W * 0.38, 0, W * 0.62, 0);
    spine.addColorStop(0, 'rgba(2,6,23,0)');
    spine.addColorStop(0.5, 'rgba(2,6,23,0.16)');
    spine.addColorStop(1, 'rgba(2,6,23,0)');
    ctx.fillStyle = spine;
    ctx.fillRect(W * 0.38, H * 0.06, W * 0.24, H * 0.82);

    ctx.strokeStyle = 'rgba(2,6,23,0.14)';
    ctx.lineWidth = 6;
    for (const fy of [0.64, 0.74, 0.84]) {
      ctx.beginPath();
      ctx.moveTo(W * 0.14, H * fy);
      ctx.quadraticCurveTo(W * 0.5, H * (fy + 0.025), W * 0.86, H * fy);
      ctx.stroke();
    }

    // Collar trim
    ctx.fillStyle = acc;
    ctx.fillRect(0, 0, W, H * 0.055);

    // BACK (u = 0.5 -> -Z): REAL PLAYER SURNAME + COUNTRY CODE + FLAG
    const textCol = isLight ? '#0f172a' : '#f8fafc';
    const strokeCol = isLight ? 'rgba(255,255,255,0.72)' : 'rgba(2,6,23,0.78)';
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (surname) {
      ctx.font = `900 ${surname.length > 9 ? 54 : 66}px "Be Vietnam Pro", system-ui, sans-serif`;
      ctx.lineWidth = 10;
      ctx.strokeStyle = strokeCol;
      ctx.strokeText(surname, W * 0.5, H * 0.175);
      ctx.fillStyle = textCol;
      ctx.fillText(surname, W * 0.5, H * 0.175);
    }
    const label = String(code3 || '').toUpperCase().slice(0, 3);
    if (label) {
      ctx.font = '900 108px "Be Vietnam Pro", system-ui, sans-serif';
      ctx.lineWidth = 14;
      ctx.strokeStyle = strokeCol;
      ctx.strokeText(label, W * 0.5, H * 0.295);
      ctx.fillStyle = textCol;
      ctx.fillText(label, W * 0.5, H * 0.295);
    }
    if (typeof drawFlagFn === 'function') {
      drawFlagFn(ctx, countryCode, W * 0.5 - 58, H * 0.39, 116, 74);
      ctx.strokeStyle = 'rgba(255,255,255,0.72)';
      ctx.lineWidth = 5;
      ctx.strokeRect(W * 0.5 - 58, H * 0.39, 116, 74);
      // Front left chest flag (u ≈ 0.89 -> +Z left chest)
      drawFlagFn(ctx, countryCode, W * 0.84, H * 0.19, 86, 55);
      ctx.strokeRect(W * 0.84, H * 0.19, 86, 55);
    }
    // Front sponsor crest (u ≈ 0.10 -> +Z right chest)
    ctx.fillStyle = isLight ? '#0f172a' : '#f8fafc';
    ctx.font = '900 34px "Be Vietnam Pro", system-ui, sans-serif';
    ctx.fillText('PT NEX', W * 0.11, H * 0.22);
    ctx.font = '800 22px "Be Vietnam Pro", system-ui, sans-serif';
    ctx.fillStyle = acc;
    ctx.fillText('SMASH 27', W * 0.11, H * 0.265);
    ctx.restore();
  }, { anisotropy: 8 });
}

export function makeProSkinTexture(skinHex) {
  const base = hexToCss(skinHex);
  return makeCanvasTex(512, 512, (ctx, W, H) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, W, H);
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(90, 42, 22, 0.14)');
    g.addColorStop(0.24, 'rgba(255, 244, 232, 0.12)');
    g.addColorStop(0.54, 'rgba(215, 130, 94, 0.08)');
    g.addColorStop(0.84, 'rgba(110, 56, 30, 0.10)');
    g.addColorStop(1, 'rgba(85, 42, 22, 0.16)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    const cyl = ctx.createLinearGradient(0, 0, W, 0);
    cyl.addColorStop(0, 'rgba(72, 34, 16, 0.12)');
    cyl.addColorStop(0.28, 'rgba(255, 245, 232, 0.10)');
    cyl.addColorStop(0.5, 'rgba(95, 48, 26, 0.06)');
    cyl.addColorStop(0.75, 'rgba(255, 242, 226, 0.09)');
    cyl.addColorStop(1, 'rgba(72, 34, 16, 0.12)');
    ctx.fillStyle = cyl;
    ctx.fillRect(0, 0, W, H);
  });
}

function makeShortsTex(shortsHex, accentHex) {
  const base = hexToCss(shortsHex);
  const acc = hexToCss(accentHex);
  return makeCanvasTex(512, 512, (ctx, W, H) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, W, H);
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(255,255,255,0.08)');
    g.addColorStop(1, 'rgba(0,0,0,0.22)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // Athletic side stripe + hem trim
    ctx.fillStyle = acc;
    ctx.fillRect(W * 0.22, 0, W * 0.055, H);
    ctx.fillRect(W * 0.725, 0, W * 0.055, H);
    ctx.fillRect(0, H * 0.90, W, H * 0.045);
  });
}

/* ============================================================
   7. Lắp ráp toàn bộ VĐV 3D SkinnedMesh chuẩn Badminton 27
   ============================================================ */
export function createProAthleteRig(kit, countryCode = 'VN', opts = {}) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.895;
  root.add(body);

  const skinTex = makeProSkinTexture(kit.skin);
  const skinMat = new THREE.MeshPhysicalMaterial({
    map: skinTex,
    roughness: 0.48,
    metalness: 0.0,
    clearcoat: 0.08,
    clearcoatRoughness: 0.62,
    sheen: 0.30,
    sheenColor: new THREE.Color(0xffc6a8),
    sheenRoughness: 0.68,
  });
  const faceTex = makeProFaceTexture(kit.skin);
  const faceMat = new THREE.MeshPhysicalMaterial({
    map: faceTex,
    roughness: 0.48,
    metalness: 0.0,
    clearcoat: 0.06,
    clearcoatRoughness: 0.66,
    sheen: 0.26,
    sheenColor: new THREE.Color(0xffc6a8),
    sheenRoughness: 0.70,
  });
  const jerseyTex = makeProJerseyTexture(
    kit.shirt, kit.accent, getCountryCode3(countryCode), countryCode,
    opts.pattern || 'diag', opts.playerName || '', opts.drawFlagFn || null
  );
  const shirtMat = new THREE.MeshStandardMaterial({
    color: kit.shirt,
    normalMap: opts.jerseyNormalMap || null,
    normalScale: new THREE.Vector2(0.22, 0.22),
    roughness: 0.56,
  });
  const jerseyMat = new THREE.MeshStandardMaterial({
    map: jerseyTex,
    normalMap: opts.jerseyNormalMap || null,
    normalScale: new THREE.Vector2(0.22, 0.22),
    roughness: 0.56,
  });
  const accentMat = new THREE.MeshStandardMaterial({ color: kit.accent, roughness: 0.44 });
  const shortMat = new THREE.MeshStandardMaterial({
    map: makeShortsTex(kit.shorts, kit.accent),
    normalMap: opts.jerseyNormalMap || null,
    normalScale: new THREE.Vector2(0.14, 0.14),
    roughness: 0.58,
  });
  const sockMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.68 });
  const hairMat = new THREE.MeshStandardMaterial({ color: kit.hair, roughness: 0.66 });
  const bandMat = new THREE.MeshStandardMaterial({ color: kit.band ?? kit.accent, roughness: 0.48 });

  // Shoe material placeholders kept for legacy compatibility
  const shoeUpperMat = new THREE.MeshStandardMaterial({ color: kit.shoe ?? 0xf8fafc, roughness: 0.34, metalness: 0.14 });
  const shoeAccentMat = new THREE.MeshStandardMaterial({ color: kit.accent, roughness: 0.30, metalness: 0.35 });
  const shoeSoleMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.72 });

  // 1) Skeleton (13 bones with EXACT pivot coordinates)
  const skel = createAthleteSkeleton();
  const { pelvis, torso, headGrp, rSh, rElb, lSh, lElb, legR, legL, idx } = skel;
  body.add(pelvis);

  // 2) Continuous SkinnedMeshes bound in body local space
  const bindPart = (geo, mat) => {
    const m = new THREE.SkinnedMesh(geo, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    m.frustumCulled = false;
    body.add(m);
    return m;
  };

  const jerseySkinned = bindPart(buildSkinnedJerseyGeo(idx.pelvis, idx.torso), jerseyMat);
  const rSleeveSkinned = bindPart(buildSkinnedSleeveGeo(-0.22, 0.49, idx.torso, idx.rSh), shirtMat);
  const lSleeveSkinned = bindPart(buildSkinnedSleeveGeo(0.22, 0.49, idx.torso, idx.lSh), shirtMat);
  const shortsSkinned = bindPart(buildSkinnedShortsGeo(idx.pelvis, idx.rHip, idx.lHip), shortMat);
  const rArmSkinned = bindPart(buildSkinnedArmGeo(-0.22, 0.49, idx.rSh, idx.rElb), skinMat);
  const lArmSkinned = bindPart(buildSkinnedArmGeo(0.22, 0.49, idx.lSh, idx.lElb), skinMat);
  const rLegSkinned = bindPart(buildSkinnedLegGeo(-0.10, -0.06, idx.rHip, idx.rKnee, idx.rAnkle), skinMat);
  const lLegSkinned = bindPart(buildSkinnedLegGeo(0.10, -0.06, idx.lHip, idx.lKnee, idx.lAnkle), skinMat);
  const rSockSkinned = bindPart(buildSkinnedSockGeo(-0.10, -0.06, idx.rKnee, idx.rAnkle), sockMat);
  const lSockSkinned = bindPart(buildSkinnedSockGeo(0.10, -0.06, idx.lKnee, idx.lAnkle), sockMat);

  // Collar trim ring seated neatly on torso neck opening
  const collarTrim = new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.008, 6, 20), accentMat);
  collarTrim.rotation.x = Math.PI / 2 + 0.08;
  collarTrim.scale.set(1.06, 0.94, 1.0);
  collarTrim.position.y = 0.486;
  torso.add(collarTrim);

  // 3) Sculpted Anatomical Head + Hair + Optional Female Ponytail
  const { ponytailGrp } = createAnatomicalHead(
    headGrp, skinMat, faceMat, hairMat, bandMat, isFemaleAthleteName(opts.playerName || '')
  );

  // 4) Sculpted Hands + Wristband + Synchronized PBR Racket & Shoes
  const rWristBand = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.024, 0.036, 12), bandMat);
  rWristBand.position.y = -0.222;
  const rHand = createAthleteHand(skinMat, true);
  rHand.position.set(0, -0.258, 0.004);
  const rightHandSocket = new THREE.Group();
  rightHandSocket.name = 'RightHand';
  rightHandSocket.position.y = -0.26;
  const racket = createProRacketMesh(getRacket('drivex12'), { castShadow: true });
  const swoosh = new THREE.Mesh(
    new THREE.RingGeometry(0.12, 0.34, 18, 1, -Math.PI * 0.25, Math.PI * 0.92),
    new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
  );
  swoosh.position.set(0, 0.54, 0);
  swoosh.rotation.y = Math.PI / 2;
  racket.add(swoosh);
  rightHandSocket.add(racket);
  rElb.add(rWristBand, rHand, rightHandSocket);

  const lHand = createAthleteHand(skinMat, false);
  lHand.position.set(0, -0.262, 0.004);
  lElb.add(lHand);

  const rFootSocket = new THREE.Group();
  rFootSocket.name = 'RightFoot';
  const rShoe = createProShoeMesh(getShoe('pc65z4'));
  rFootSocket.add(rShoe);
  legR.ankle.add(rFootSocket);

  const lFootSocket = new THREE.Group();
  lFootSocket.name = 'LeftFoot';
  const lShoe = createProShoeMesh(getShoe('pc65z4'));
  lFootSocket.add(lShoe);
  legL.ankle.add(lFootSocket);

  // Bind skeleton after world matrices match rest pose
  body.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(skel.bones);
  for (const sm of [
    jerseySkinned, rSleeveSkinned, lSleeveSkinned, shortsSkinned,
    rArmSkinned, lArmSkinned, rLegSkinned, lLegSkinned, rSockSkinned, lSockSkinned,
  ]) {
    sm.bind(skeleton);
  }

  // Contact AO shadow blob + Stamina bar
  const blob = new THREE.Mesh(
    new THREE.PlaneGeometry(1.12, 1.12),
    new THREE.MeshBasicMaterial({ map: opts.softShadowTex || null, transparent: true, opacity: 0.78, depthWrite: false })
  );
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.008;

  const stamBg = new THREE.Mesh(
    new THREE.PlaneGeometry(0.68, 0.065),
    new THREE.MeshBasicMaterial({ color: 0x022c22, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
  );
  stamBg.rotation.x = -Math.PI / 2;
  stamBg.position.set(0, 0.015, 0.44);
  const stamFill = new THREE.Mesh(
    new THREE.PlaneGeometry(0.62, 0.04),
    new THREE.MeshBasicMaterial({ color: 0x4ade80, side: THREE.DoubleSide })
  );
  stamFill.position.z = 0.001;
  stamBg.add(stamFill);

  const holder = new THREE.Group();
  holder.add(root, blob, stamBg);

  holder.userData = {
    root, body, pelvis, torso, headGrp, rSh, rElb, lSh, lElb, racket, legR, legL,
    blob, stamBg, stamFill, swoosh, ponytailGrp, skeleton,
    sockets: { RightHand: rightHandSocket, LeftFoot: lFootSocket, RightFoot: rFootSocket },
    shoeGroups: [rShoe, lShoe],
    mats: {
      shirtMat, jerseyMat, accentMat, shortMat, skinMat, faceMat, hairMat, bandMat,
      sockMat, shoeUpperMat, shoeAccentMat, shoeSoleMat,
      racketMats: racket.userData.mats,
      swooshMat: swoosh.material,
    },
  };
  return holder;
}
