'use strict';
import * as THREE from '../../vendor/three/three.module.js';
import { getRacket, getShoe } from '../equipment.js?v=53';

/* ============================================================
   Trang bị PBR dùng chung 100% giữa Sân đấu & Phòng trưng bày 3D
   - Carbon weave 3K normal/bump + clearcoat cho khung & thân vợt
   - Dây cước mắt vuông xuyên thấu + stencil sắc nét
   - Quấn cán overgrip vân xoắn chéo + nút đáy kim loại
   - Giày cầu lông PBR: đế gum-rubber chống trượt, midsole 2 lớp,
     lõi carbon midfoot, thân engineered-mesh, kẹp gót TPU & mũi chống mài
   ============================================================ */

let _carbonMaps = null;
let _gripMaps = null;
let _stringTex = null;
let _shoeMeshMaps = null;
let _gumBumpTex = null;

function makeTex(cv, opts = {}) {
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = opts.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.anisotropy = opts.anisotropy || 8;
  if (opts.wrap) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    if (opts.rx || opts.ry) tex.repeat.set(opts.rx || 1, opts.ry || 1);
  }
  return tex;
}

export function getCarbonWeaveMaps() {
  if (_carbonMaps) return _carbonMaps;
  const size = 256;
  const bCv = document.createElement('canvas');
  bCv.width = size; bCv.height = size;
  const bCtx = bCv.getContext('2d');
  const rCv = document.createElement('canvas');
  rCv.width = size; rCv.height = size;
  const rCtx = rCv.getContext('2d');

  bCtx.fillStyle = '#707070';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#484848';
  rCtx.fillRect(0, 0, size, size);

  const cell = 16;
  for (let y = 0; y < size; y += cell) {
    for (let x = 0; x < size; x += cell) {
      const parity = ((x / cell) + (y / cell)) & 1;
      const gB = parity === 0
        ? bCtx.createLinearGradient(x, y, x + cell, y)
        : bCtx.createLinearGradient(x, y, x, y + cell);
      gB.addColorStop(0, '#585858');
      gB.addColorStop(0.5, '#c4c4c4');
      gB.addColorStop(1, '#585858');
      bCtx.fillStyle = gB;
      bCtx.fillRect(x + 1, y + 1, cell - 2, cell - 2);

      // Glossy strand vs satin cross-strand roughness contrast
      rCtx.fillStyle = parity === 0 ? '#2f2f2f' : '#5e5e5e';
      rCtx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
    }
  }

  _carbonMaps = {
    bumpMap: makeTex(bCv, { linear: true, wrap: true, rx: 3, ry: 3 }),
    roughnessMap: makeTex(rCv, { linear: true, wrap: true, rx: 3, ry: 3 }),
  };
  return _carbonMaps;
}

export function getOvergripMaps() {
  if (_gripMaps) return _gripMaps;
  const w = 128, h = 256;
  const bCv = document.createElement('canvas');
  bCv.width = w; bCv.height = h;
  const bCtx = bCv.getContext('2d');
  bCtx.fillStyle = '#909090';
  bCtx.fillRect(0, 0, w, h);

  const rCv = document.createElement('canvas');
  rCv.width = w; rCv.height = h;
  const rCtx = rCv.getContext('2d');
  rCtx.fillStyle = '#cfcfcf'; // ~0.81 tacky matte PU grip
  rCtx.fillRect(0, 0, w, h);

  // Diagonal spiral wrap seams
  for (let y = -w; y < h + w; y += 34) {
    bCtx.strokeStyle = '#383838';
    bCtx.lineWidth = 4;
    bCtx.beginPath(); bCtx.moveTo(0, y); bCtx.lineTo(w, y + 48); bCtx.stroke();
    bCtx.strokeStyle = '#c8c8c8';
    bCtx.lineWidth = 2;
    bCtx.beginPath(); bCtx.moveTo(0, y + 4); bCtx.lineTo(w, y + 52); bCtx.stroke();

    rCtx.strokeStyle = '#8a8a8a';
    rCtx.lineWidth = 4;
    rCtx.beginPath(); rCtx.moveTo(0, y); rCtx.lineTo(w, y + 48); rCtx.stroke();
  }

  // Subtle tacky micro-pores
  bCtx.fillStyle = '#707070';
  for (let i = 0; i < 650; i++) {
    const rx = ((i * 73) % w);
    const ry = ((i * 139) % h);
    bCtx.fillRect(rx, ry, 2, 2);
  }

  _gripMaps = {
    bumpMap: makeTex(bCv, { linear: true, wrap: true }),
    roughnessMap: makeTex(rCv, { linear: true, wrap: true }),
  };
  return _gripMaps;
}

export function getStringBedTexture() {
  if (_stringTex) return _stringTex;
  const s = 256;
  const cv = document.createElement('canvas');
  cv.width = s; cv.height = s;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, s, s);

  // Crisp woven badminton string grid with transparent gaps
  const step = 12;
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.88)';
  ctx.lineWidth = 1.9;
  for (let i = 6; i < s; i += step) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, s); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(s, i); ctx.stroke();
  }
  // Subtle cross-string tension intersection dots
  ctx.fillStyle = 'rgba(255, 255, 255, 0.48)';
  for (let y = 6; y < s; y += step) {
    for (let x = 6; x < s; x += step) {
      ctx.fillRect(x - 1.2, y - 1.2, 2.4, 2.4);
    }
  }
  // Pro double-chevron stencil mark
  ctx.strokeStyle = 'rgba(83, 242, 163, 0.72)';
  ctx.lineWidth = 6.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(s * 0.31, s * 0.62);
  ctx.lineTo(s * 0.50, s * 0.32);
  ctx.lineTo(s * 0.69, s * 0.62);
  ctx.stroke();

  _stringTex = makeTex(cv, { anisotropy: 8 });
  return _stringTex;
}

export function getShoeUpperMaps() {
  if (_shoeMeshMaps) return _shoeMeshMaps;
  const s = 256;
  const bCv = document.createElement('canvas');
  bCv.width = s; bCv.height = s;
  const bCtx = bCv.getContext('2d');
  bCtx.fillStyle = '#6e6e6e';
  bCtx.fillRect(0, 0, s, s);

  const rCv = document.createElement('canvas');
  rCv.width = s; rCv.height = s;
  const rCtx = rCv.getContext('2d');
  rCtx.fillStyle = '#8c8c8c'; // ~0.55 engineered knit
  rCtx.fillRect(0, 0, s, s);

  for (let y = 0; y < s; y += 8) {
    const off = ((y / 8) & 1) * 4;
    for (let x = 0; x < s; x += 8) {
      bCtx.fillStyle = '#b4b4b4';
      bCtx.fillRect(x + off, y, 3, 5);
      bCtx.fillStyle = '#383838';
      bCtx.fillRect((x + off + 4) % s, y + 3, 2, 2);

      rCtx.fillStyle = '#666666'; // slightly slick TPU weave highlight
      rCtx.fillRect(x + off, y, 3, 4);
      rCtx.fillStyle = '#b5b5b5'; // matte mesh pore
      rCtx.fillRect((x + off + 4) % s, y + 3, 2, 2);
    }
  }

  _shoeMeshMaps = {
    bumpMap: makeTex(bCv, { linear: true, wrap: true, rx: 2, ry: 2 }),
    roughnessMap: makeTex(rCv, { linear: true, wrap: true, rx: 2, ry: 2 }),
  };
  return _shoeMeshMaps;
}

function getGumOutsoleBump() {
  if (_gumBumpTex) return _gumBumpTex;
  const s = 128;
  const cv = document.createElement('canvas');
  cv.width = s; cv.height = s;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#606060';
  ctx.fillRect(0, 0, s, s);
  ctx.strokeStyle = '#d4d4d4';
  ctx.lineWidth = 4;
  for (let y = -16; y < s + 32; y += 14) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(s * 0.5, y + 14);
    ctx.lineTo(s, y);
    ctx.stroke();
  }
  _gumBumpTex = makeTex(cv, { linear: true, wrap: true, rx: 1, ry: 2 });
  return _gumBumpTex;
}

/**
 * Tạo model vợt cầu lông PBR đồng nhất 100% giữa sân đấu & Locker 3D.
 * Pivot gốc (y = 0) nằm đúng tâm nắm tay phải (RightHand).
 * opts.centerY = true dịch khối hình ảnh xuống -0.26 để xoay quanh tâm vợt trong Locker 3D.
 */
export function createProRacketMesh(racketData, opts = {}) {
  const rk = racketData || getRacket('drivex12');
  const carbon = getCarbonWeaveMaps();
  const gripMaps = getOvergripMaps();
  const strTex = getStringBedTexture();

  const gripMat = new THREE.MeshStandardMaterial({
    color: rk.grip ?? 0xf8fafc,
    bumpMap: gripMaps.bumpMap,
    bumpScale: 0.008,
    roughnessMap: gripMaps.roughnessMap,
    roughness: 0.86,
    metalness: 0.02,
  });
  const shaftMat = new THREE.MeshPhysicalMaterial({
    color: rk.shaft ?? 0x1e293b,
    bumpMap: carbon.bumpMap,
    bumpScale: 0.005,
    roughnessMap: carbon.roughnessMap,
    roughness: 0.34,
    metalness: 0.45,
    clearcoat: 0.72,
    clearcoatRoughness: 0.16,
    envMapIntensity: 1.2,
  });
  const tJointMat = new THREE.MeshPhysicalMaterial({
    color: rk.accent ?? rk.frameR ?? 0x38bdf8,
    metalness: 0.62,
    roughness: 0.24,
    clearcoat: 0.6,
    clearcoatRoughness: 0.18,
    envMapIntensity: 1.15,
  });
  const frameMatL = new THREE.MeshPhysicalMaterial({
    color: rk.frameL ?? 0x38bdf8,
    emissive: rk.frameL ?? 0x38bdf8,
    emissiveIntensity: 0.16,
    bumpMap: carbon.bumpMap,
    bumpScale: 0.006,
    roughnessMap: carbon.roughnessMap,
    roughness: 0.30,
    metalness: 0.52,
    clearcoat: 0.75,
    clearcoatRoughness: 0.15,
    envMapIntensity: 1.25,
  });
  const frameMatR = new THREE.MeshPhysicalMaterial({
    color: rk.frameR ?? 0x38bdf8,
    emissive: rk.frameR ?? 0x38bdf8,
    emissiveIntensity: 0.16,
    bumpMap: carbon.bumpMap,
    bumpScale: 0.006,
    roughnessMap: carbon.roughnessMap,
    roughness: 0.30,
    metalness: 0.52,
    clearcoat: 0.75,
    clearcoatRoughness: 0.15,
    envMapIntensity: 1.25,
  });
  const capMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.34, metalness: 0.58 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.88, roughness: 0.20 });
  const strMat = new THREE.MeshBasicMaterial({
    map: strTex,
    transparent: true,
    opacity: 0.90,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const visualRoot = new THREE.Group();
  if (opts.centerY) visualRoot.position.y = -0.26;

  // Nắp đáy cán (butt cap) + viền kim loại + cán cầm overgrip
  const buttCap = new THREE.Mesh(new THREE.CylinderGeometry(0.0205, 0.0225, 0.024, 12), capMat);
  buttCap.position.y = -0.044;
  const buttRing = new THREE.Mesh(new THREE.TorusGeometry(0.021, 0.0022, 6, 14), rimMat);
  buttRing.rotation.x = Math.PI / 2;
  buttRing.position.y = -0.032;

  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.0195, 0.182, 14), gripMat);
  grip.position.y = 0.05;
  grip.castShadow = !!opts.castShadow;

  for (let i = 0; i < 4; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.0185, 0.0020, 5, 12), capMat);
    ring.rotation.x = Math.PI / 2 + 0.14;
    ring.position.y = -0.008 + i * 0.036;
    visualRoot.add(ring);
  }

  // Cổ côn khí động (energy-boost cap) + thân đũa carbon siêu mảnh
  const coneCap = new THREE.Mesh(new THREE.CylinderGeometry(0.0105, 0.019, 0.040, 12), tJointMat);
  coneCap.position.y = 0.157;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0072, 0.0092, 0.272, 12), shaftMat);
  shaft.position.y = 0.295;
  shaft.castShadow = !!opts.castShadow;
  const tJoint = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.0115, 0.044, 12), tJointMat);
  tJoint.position.y = 0.415;

  // Khung oval isometric aero-box 2 nửa màu đặc trưng + dải gen cước (grommet strip) kim loại
  const headGrp = new THREE.Group();
  headGrp.position.y = 0.54;
  headGrp.scale.set(0.88, 1.19, 0.78);
  const headL = new THREE.Mesh(new THREE.TorusGeometry(0.116, 0.0148, 12, 26, Math.PI), frameMatL);
  headL.rotation.z = Math.PI / 2;
  headL.castShadow = !!opts.castShadow;
  const headR = new THREE.Mesh(new THREE.TorusGeometry(0.116, 0.0148, 12, 26, Math.PI), frameMatR);
  headR.rotation.z = -Math.PI / 2;
  headR.castShadow = !!opts.castShadow;
  const rimStripe = new THREE.Mesh(new THREE.TorusGeometry(0.103, 0.0038, 6, 32), rimMat);
  const outerGrommet = new THREE.Mesh(new THREE.TorusGeometry(0.129, 0.0028, 6, 32), capMat);
  const strings = new THREE.Mesh(new THREE.CircleGeometry(0.109, 26), strMat);
  headGrp.add(headL, headR, rimStripe, outerGrommet, strings);

  visualRoot.add(buttCap, buttRing, grip, coneCap, shaft, tJoint, headGrp);

  const g = new THREE.Group();
  g.rotation.order = 'XZY';
  g.add(visualRoot);
  if (opts.scale) g.scale.setScalar(opts.scale);

  function applyRacket(nextRk) {
    if (!nextRk) return;
    frameMatL.color.setHex(nextRk.frameL ?? 0x38bdf8);
    frameMatL.emissive.setHex(nextRk.frameL ?? 0x38bdf8);
    frameMatL.emissiveIntensity = 0.22;
    frameMatR.color.setHex(nextRk.frameR ?? 0x38bdf8);
    frameMatR.emissive.setHex(nextRk.frameR ?? 0x38bdf8);
    frameMatR.emissiveIntensity = 0.22;
    shaftMat.color.setHex(nextRk.shaft ?? 0x1e293b);
    gripMat.color.setHex(nextRk.grip ?? 0xf8fafc);
    tJointMat.color.setHex(nextRk.accent ?? nextRk.frameR ?? 0x38bdf8);
  }

  g.userData = {
    head: headL,
    headL,
    headR,
    visualRoot,
    mats: { gripMat, shaftMat, tJointMat, frameMatL, frameMatR },
    applyRacket,
  };
  return g;
}

/**
 * Tạo model giày cầu lông PBR đồng nhất 100% giữa sân đấu & Locker 3D.
 * Pivot gốc sân đấu: mũi giày hướng +Z, mặt đáy đế cao su gum nằm đúng y = -0.072.
 * opts.displayMode = true nâng đáy lên y = 0 & xoay ngang hông cho kệ kính Locker 3D.
 */
export function createProShoeMesh(shoeData, opts = {}) {
  const sh = shoeData || getShoe('pc65z4');
  const meshMaps = getShoeUpperMaps();
  const gumBump = getGumOutsoleBump();

  const shoeUpperMat = new THREE.MeshPhysicalMaterial({
    color: sh.upper ?? 0xf1f5f9,
    emissive: sh.upper ?? 0xf1f5f9,
    emissiveIntensity: sh.vfx === 'speed' ? 0.12 : 0.04,
    bumpMap: meshMaps.bumpMap,
    bumpScale: 0.005,
    roughnessMap: meshMaps.roughnessMap,
    roughness: 0.44,
    metalness: 0.08,
    clearcoat: 0.22,
    clearcoatRoughness: 0.38,
    envMapIntensity: 0.95,
  });
  const shoeAccentMat = new THREE.MeshPhysicalMaterial({
    color: sh.accent ?? 0x38bdf8,
    emissive: sh.accent ?? 0x38bdf8,
    emissiveIntensity: 0.14,
    roughness: 0.28,
    metalness: 0.38,
    clearcoat: 0.55,
    clearcoatRoughness: 0.22,
    envMapIntensity: 1.15,
  });
  const shoeSoleMat = new THREE.MeshStandardMaterial({
    color: sh.sole ?? 0xe2e8f0,
    roughness: 0.62,
    metalness: 0.04,
  });
  const gumMat = new THREE.MeshStandardMaterial({
    color: 0xc26c0c,
    bumpMap: gumBump,
    bumpScale: 0.006,
    roughness: 0.78,
    metalness: 0.04,
  });
  const carbonShankMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.26,
    metalness: 0.62,
    clearcoat: 0.7,
    clearcoatRoughness: 0.2,
  });

  const visualRoot = new THREE.Group();
  if (opts.displayMode) {
    visualRoot.position.y = 0.072;
    visualRoot.rotation.y = Math.PI * 0.5;
  }

  // Đế gum-rubber non-marking herringbone (mặt đáy y = -0.072) + gờ ổn định ngang (lateral outrigger)
  const outsole = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.138, 6, 14), gumMat);
  outsole.rotation.x = Math.PI / 2;
  outsole.scale.set(1.08, 1.0, 0.22);
  outsole.position.set(0, -0.063, 0.048);
  outsole.castShadow = true;

  const outrigger = new THREE.Mesh(new THREE.BoxGeometry(0.106, 0.015, 0.075), gumMat);
  outrigger.position.set(0.004, -0.063, 0.088);

  // Đệm midsole 2 lớp (Power Cushion / NitroLite) + thanh carbon chống xoắn giữa bàn chân
  const midsole = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.132, 6, 12), shoeSoleMat);
  midsole.rotation.x = Math.PI / 2;
  midsole.scale.set(1.05, 1.0, 0.32);
  midsole.position.set(0, -0.049, 0.047);

  const shank = new THREE.Mesh(new THREE.BoxGeometry(0.098, 0.016, 0.056), carbonShankMat);
  shank.position.set(0, -0.054, 0.025);

  // Thân giày engineered-mesh bo tròn ôm mu bàn chân + mũi chống mài (toe-drag bumper)
  const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.122, 8, 14), shoeUpperMat);
  upper.rotation.x = Math.PI / 2;
  upper.scale.set(1.0, 1.03, 0.70);
  upper.position.set(0, -0.031, 0.045);
  upper.castShadow = true;

  const heel = new THREE.Mesh(new THREE.SphereGeometry(0.0465, 12, 10), shoeUpperMat);
  heel.scale.set(0.96, 0.96, 1.02);
  heel.position.set(0, -0.025, -0.018);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.011, 8, 16), shoeAccentMat);
  collar.rotation.x = Math.PI / 2 - 0.18;
  collar.scale.set(0.92, 1.08, 0.95);
  collar.position.set(0, 0.008, -0.015);

  // Kẹp ổn định gót TPU + mũi chống kéo rách + cánh sọc thể thao + lưỡi gà & dây giày
  const heelClip = new THREE.Mesh(new THREE.BoxGeometry(0.094, 0.028, 0.046), shoeAccentMat);
  heelClip.position.set(0, -0.039, -0.034);

  const toeBumper = new THREE.Mesh(new THREE.SphereGeometry(0.040, 10, 8), shoeSoleMat);
  toeBumper.scale.set(1.04, 0.56, 0.88);
  toeBumper.position.set(0, -0.046, 0.118);

  const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.022, 0.116), shoeAccentMat);
  wingL.position.set(0.044, -0.030, 0.044);
  wingL.rotation.x = -0.18;
  const wingR = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.022, 0.116), shoeAccentMat);
  wingR.position.set(-0.044, -0.030, 0.044);
  wingR.rotation.x = -0.18;

  const lace = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.014, 0.072), shoeAccentMat);
  lace.position.set(0, -0.008, 0.054);
  lace.rotation.x = 0.28;

  const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.030, 0.024), shoeUpperMat);
  tongue.position.set(0, 0.012, 0.018);
  tongue.rotation.x = -0.35;

  visualRoot.add(outsole, outrigger, midsole, shank, upper, heel, collar, heelClip, toeBumper, wingL, wingR, lace, tongue);

  const g = new THREE.Group();
  g.add(visualRoot);
  if (opts.scale) g.scale.setScalar(opts.scale);

  function applyShoe(nextSh) {
    if (!nextSh) return;
    shoeUpperMat.color.setHex(nextSh.upper ?? 0xf1f5f9);
    shoeUpperMat.emissive.setHex(nextSh.upper ?? 0xf1f5f9);
    shoeUpperMat.emissiveIntensity = nextSh.vfx === 'speed' ? 0.14 : 0.05;
    shoeAccentMat.color.setHex(nextSh.accent ?? 0x38bdf8);
    shoeAccentMat.emissive.setHex(nextSh.accent ?? 0x38bdf8);
    shoeAccentMat.emissiveIntensity = 0.16;
    shoeSoleMat.color.setHex(nextSh.sole ?? 0xe2e8f0);
  }

  g.userData = {
    visualRoot,
    mats: { shoeUpperMat, shoeAccentMat, shoeSoleMat, gumMat },
    applyShoe,
  };
  return g;
}
