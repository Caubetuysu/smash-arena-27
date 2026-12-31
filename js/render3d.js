'use strict';
import * as THREE from '../vendor/three/three.module.js';
import { PH, clamp, lerp } from './physics.js?v=41';
import { getCountryCode3 } from './stats.js?v=41';
import { getRacket, getShoe } from './equipment.js?v=41';

/* ============================================================
   Bộ dựng 3D Three.js: Nhà thi đấu chuẩn BWF — PHUOC THANH OPEN / PT NEX
   - Sân thảm xanh ngọc chuẩn quốc tế, sàn đỏ crimson, 2 sân phụ hai bên
   - Bảng LED nhà tài trợ phát sáng, phông sân khấu sau, khán đài InstancedMesh
   - Trọng tài chính & trọng tài giao cầu tạo hình người thật (mặt, tai, tóc, tai nghe, bảng điểm)
   - 2 VĐV 3D tạo hình cơ thể liền khối (Lathe/Capsule cơ bắp, khuôn mặt, bàn tay, giày thể thao) + 2-bone IK
   - Cầu lông vũ 3D, vệt bay tốc độ, vòng ngắm xanh, vòng dự đoán điểm rơi, camera IRS & Replay
   ============================================================ */

const easeOutQ = (t) => 1 - (1 - t) * (1 - t);
const easeInQ = (t) => t * t;
const easeOutC = (t) => 1 - Math.pow(1 - t, 3);
const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

function makeCanvasTex(w, h, drawFn, opts = {}) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');
  drawFn(ctx, w, h);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = opts.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  if (opts.wrap) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  return { tex, cv, ctx };
}

export const ARENA_THEMES = {
  ptnex: {
    id: 'ptnex',
    name: 'PT NEX',
    sub: 'Crimson Super 1000',
    titleTop: 'PHUOC THANH OPEN 2027',
    titleMain: 'PHUOC THANH',
    titleSub: 'PT NEX CHAMPIONSHIP COURT',
    apronMain: '#08634f',
    apronSide: '#075240',
    courtTop: '#09785f',
    courtMid: '#0f9a79',
    courtSideTop: '#08604c',
    courtSideMid: '#0c785f',
    spotGlow: 'rgba(167, 243, 208, 0.16)',
    endLogo: 'PHUOC THANH',
    endSide: 'PT NEX',
    floorBase: '#6d0c1e',
    floorGlow: 'rgba(196, 28, 58, 0.52)',
    floorMid: 'rgba(128, 16, 36, 0.18)',
    floorEdge: 'rgba(22, 3, 10, 0.62)',
    woodFloor: false,
    bgHex: 0x160a14,
    fogHex: 0x1a0b15,
    hallBackHex: 0x1e0b13,
    tierHex: 0x171a26,
    backdropTop: '#4f0c18',
    backdropMid: '#8c1627',
    backdropBot: '#3b0711',
    accentCss: '#fde68a',
    accentHex: 0x53f2a3,
    hemiSky: 0xeef9ff,
    hemiGnd: 0x3b0c19,
    keyHex: 0xf8fafc,
    fillHex: 0xffdfe5,
    rimHex: 0x7dd3fc,
    lampHex: 0xe0f2fe,
    coneHex: 0xbae6fd,
    sbHeader: '#11203a',
    sbTitle: 'PHUOC THANH OPEN',
    sbTag: 'PT NEX',
  },
  allengland: {
    id: 'allengland',
    name: 'All England',
    sub: 'Royal Blue · Birmingham',
    titleTop: 'ALL ENGLAND OPEN 2027',
    titleMain: 'ALL ENGLAND',
    titleSub: 'BIRMINGHAM · SUPER 1000',
    apronMain: '#183a5c',
    apronSide: '#132e4a',
    courtTop: '#1d4f75',
    courtMid: '#256696',
    courtSideTop: '#173f5e',
    courtSideMid: '#1f537a',
    spotGlow: 'rgba(186, 230, 253, 0.18)',
    endLogo: 'ALL ENGLAND',
    endSide: 'BWF 1000',
    floorBase: '#111a2c',
    floorGlow: 'rgba(37, 99, 235, 0.28)',
    floorMid: 'rgba(30, 58, 138, 0.16)',
    floorEdge: 'rgba(6, 10, 22, 0.72)',
    woodFloor: false,
    bgHex: 0x091326,
    fogHex: 0x0b162b,
    hallBackHex: 0x0f1d36,
    tierHex: 0x151e30,
    backdropTop: '#0c1f40',
    backdropMid: '#1b3f78',
    backdropBot: '#09162e',
    accentCss: '#93c5fd',
    accentHex: 0x38bdf8,
    hemiSky: 0xeff6ff,
    hemiGnd: 0x1e293b,
    keyHex: 0xffffff,
    fillHex: 0xdbeafe,
    rimHex: 0x60a5fa,
    lampHex: 0xf0f9ff,
    coneHex: 0x93c5fd,
    sbHeader: '#0f274a',
    sbTitle: 'ALL ENGLAND OPEN',
    sbTag: 'S1000',
  },
  tokyo: {
    id: 'tokyo',
    name: 'Tokyo Wood',
    sub: 'Sàn gỗ Maple · Yoyogi',
    titleTop: 'TOKYO OPEN 2027',
    titleMain: 'TOKYO ARENA',
    titleSub: 'YOYOGI GYMNASIUM · SUPER 750',
    apronMain: '#0a5e4a',
    apronSide: '#084b3b',
    courtTop: '#0c6e56',
    courtMid: '#128a6c',
    courtSideTop: '#095845',
    courtSideMid: '#0e6f57',
    spotGlow: 'rgba(254, 243, 199, 0.16)',
    endLogo: 'TOKYO OPEN',
    endSide: 'YOYOGI',
    floorBase: '#8f5d32',
    floorGlow: 'rgba(217, 155, 92, 0.34)',
    floorMid: 'rgba(138, 86, 42, 0.22)',
    floorEdge: 'rgba(42, 24, 12, 0.65)',
    woodFloor: true,
    bgHex: 0x101720,
    fogHex: 0x121b24,
    hallBackHex: 0x17212b,
    tierHex: 0x1a202c,
    backdropTop: '#0f2b38',
    backdropMid: '#155e75',
    backdropBot: '#0d222c',
    accentCss: '#fde68a',
    accentHex: 0xfacc15,
    hemiSky: 0xfff8eb,
    hemiGnd: 0x3b2615,
    keyHex: 0xfff6e5,
    fillHex: 0xfde68a,
    rimHex: 0x67e8f9,
    lampHex: 0xfffbeb,
    coneHex: 0xfef08a,
    sbHeader: '#12313d',
    sbTitle: 'TOKYO OPEN 2027',
    sbTag: 'S750',
  },
  wtf: {
    id: 'wtf',
    name: 'WTF Black',
    sub: 'World Tour Finals · Gold',
    titleTop: 'WORLD TOUR FINALS',
    titleMain: 'GRAND FINALS',
    titleSub: 'CHAMPIONSHIP BLACK COURT',
    apronMain: '#0c1018',
    apronSide: '#090c13',
    courtTop: '#141a24',
    courtMid: '#1e2635',
    courtSideTop: '#10151e',
    courtSideMid: '#161d29',
    spotGlow: 'rgba(250, 204, 21, 0.14)',
    endLogo: 'WORLD TOUR',
    endSide: 'FINALS',
    floorBase: '#07080d',
    floorGlow: 'rgba(217, 119, 6, 0.24)',
    floorMid: 'rgba(24, 24, 34, 0.28)',
    floorEdge: 'rgba(0, 0, 0, 0.80)',
    woodFloor: false,
    bgHex: 0x050609,
    fogHex: 0x07080c,
    hallBackHex: 0x0b0c12,
    tierHex: 0x111219,
    backdropTop: '#090a0f',
    backdropMid: '#231c10',
    backdropBot: '#050608',
    accentCss: '#fbbf24',
    accentHex: 0xfbbf24,
    hemiSky: 0xf8fafc,
    hemiGnd: 0x1a150b,
    keyHex: 0xfffbeb,
    fillHex: 0xfcd34d,
    rimHex: 0x38bdf8,
    lampHex: 0xfef3c7,
    coneHex: 0xfde68a,
    sbHeader: '#1c1810',
    sbTitle: 'WORLD TOUR FINALS',
    sbTag: 'FINALS',
  },
  regional: {
    id: 'regional',
    name: 'Regional Open',
    sub: 'Giải Khu vực · Cobalt Blue',
    titleTop: 'REGIONAL CHAMPIONSHIPS 2027',
    titleMain: 'REGIONAL OPEN',
    titleSub: 'CONTINENTAL TOUR · SUPER 300',
    apronMain: '#134e70',
    apronSide: '#0f3d59',
    courtTop: '#16618a',
    courtMid: '#1f7ba8',
    courtSideTop: '#124e70',
    courtSideMid: '#19668c',
    spotGlow: 'rgba(125, 211, 252, 0.16)',
    endLogo: 'REGIONAL OPEN',
    endSide: 'TOUR 2027',
    floorBase: '#0b2238',
    floorGlow: 'rgba(14, 165, 233, 0.28)',
    floorMid: 'rgba(12, 74, 110, 0.22)',
    floorEdge: 'rgba(4, 12, 24, 0.72)',
    woodFloor: false,
    bgHex: 0x071524,
    fogHex: 0x091a2d,
    hallBackHex: 0x0d2238,
    tierHex: 0x132033,
    backdropTop: '#0b2747',
    backdropMid: '#134e7c',
    backdropBot: '#071b30',
    accentCss: '#7dd3fc',
    accentHex: 0x38bdf8,
    hemiSky: 0xf0f9ff,
    hemiGnd: 0x0f2940,
    keyHex: 0xffffff,
    fillHex: 0xbae6fd,
    rimHex: 0x53f2a3,
    lampHex: 0xf0f9ff,
    coneHex: 0x7dd3fc,
    sbHeader: '#0c3554',
    sbTitle: 'REGIONAL OPEN 2027',
    sbTag: 'REG',
  },
  seagames: {
    id: 'seagames',
    name: 'SEA Games',
    sub: 'Đông Nam Á · Crimson/Gold',
    titleTop: '34TH SOUTHEAST ASIAN GAMES',
    titleMain: 'SEA GAMES 2027',
    titleSub: 'ASEAN CHAMPIONS · GOLD MEDAL COURT',
    apronMain: '#0a5e48',
    apronSide: '#084b3a',
    courtTop: '#0c7358',
    courtMid: '#11916f',
    courtSideTop: '#0a5c46',
    courtSideMid: '#0e7459',
    spotGlow: 'rgba(253, 224, 71, 0.16)',
    endLogo: 'SEA GAMES',
    endSide: 'ASEAN 2027',
    floorBase: '#6b111c',
    floorGlow: 'rgba(234, 179, 8, 0.30)',
    floorMid: 'rgba(153, 27, 27, 0.24)',
    floorEdge: 'rgba(30, 4, 10, 0.72)',
    woodFloor: false,
    bgHex: 0x17080d,
    fogHex: 0x1b0910,
    hallBackHex: 0x240c14,
    tierHex: 0x1f1722,
    backdropTop: '#570d16',
    backdropMid: '#991b1b',
    backdropBot: '#38070d',
    accentCss: '#fde047',
    accentHex: 0xfacc15,
    hemiSky: 0xfffbeb,
    hemiGnd: 0x450a14,
    keyHex: 0xfffef5,
    fillHex: 0xfef08a,
    rimHex: 0xfb7185,
    lampHex: 0xfffbeb,
    coneHex: 0xfde047,
    sbHeader: '#4c1019',
    sbTitle: 'SEA GAMES 2027',
    sbTag: 'SEA',
  },
  olympic: {
    id: 'olympic',
    name: 'Olympic Games',
    sub: 'Royal Purple · Gold Medal',
    titleTop: 'SUMMER OLYMPIC GAMES',
    titleMain: 'OLYMPIC 2027',
    titleSub: 'GOLD MEDAL CHAMPIONSHIP COURT',
    apronMain: '#0d6b66',
    apronSide: '#0a5450',
    courtTop: '#10827c',
    courtMid: '#159c95',
    courtSideTop: '#0b6661',
    courtSideMid: '#0e7d77',
    spotGlow: 'rgba(216, 180, 254, 0.16)',
    endLogo: 'OLYMPIC 2027',
    endSide: 'GOLD MEDAL',
    floorBase: '#2e1652',
    floorGlow: 'rgba(168, 85, 247, 0.34)',
    floorMid: 'rgba(88, 28, 135, 0.24)',
    floorEdge: 'rgba(18, 6, 36, 0.78)',
    woodFloor: false,
    olympicRings: true,
    bgHex: 0x0e081a,
    fogHex: 0x120a21,
    hallBackHex: 0x180e2b,
    tierHex: 0x1b162e,
    backdropTop: '#240f4a',
    backdropMid: '#4c1d95',
    backdropBot: '#180933',
    accentCss: '#fde047',
    accentHex: 0xfacc15,
    hemiSky: 0xf5f3ff,
    hemiGnd: 0x2e1065,
    keyHex: 0xffffff,
    fillHex: 0xe9d5ff,
    rimHex: 0xfde047,
    lampHex: 0xfaf5ff,
    coneHex: 0xd8b4fe,
    sbHeader: '#2e1065',
    sbTitle: 'OLYMPIC GAMES',
    sbTag: 'OLY',
  },
  worlds: {
    id: 'worlds',
    name: 'World Champs',
    sub: 'Vô địch Thế giới · Burgundy',
    titleTop: 'BWF WORLD CHAMPIONSHIPS',
    titleMain: 'WORLDS 2027',
    titleSub: 'SUPREME CROWN · GOLD ARENA',
    apronMain: '#0b5c4d',
    apronSide: '#08473b',
    courtTop: '#0d705e',
    courtMid: '#138c76',
    courtSideTop: '#095547',
    courtSideMid: '#0d6b5a',
    spotGlow: 'rgba(251, 191, 36, 0.16)',
    endLogo: 'WORLD CHAMPS',
    endSide: 'BWF 2027',
    floorBase: '#330b14',
    floorGlow: 'rgba(190, 18, 60, 0.30)',
    floorMid: 'rgba(82, 16, 30, 0.24)',
    floorEdge: 'rgba(8, 2, 6, 0.85)',
    woodFloor: false,
    bgHex: 0x0c0508,
    fogHex: 0x10060a,
    hallBackHex: 0x18090f,
    tierHex: 0x171217,
    backdropTop: '#1c060c',
    backdropMid: '#4c0d1f',
    backdropBot: '#120408',
    accentCss: '#fbbf24',
    accentHex: 0xfbbf24,
    hemiSky: 0xfff8f0,
    hemiGnd: 0x2a0810,
    keyHex: 0xfffbeb,
    fillHex: 0xfecdd3,
    rimHex: 0xfbbf24,
    lampHex: 0xfffbeb,
    coneHex: 0xfde68a,
    sbHeader: '#3b0a18',
    sbTitle: 'WORLD CHAMPS 2027',
    sbTag: 'WC27',
  },
};

export const ARENA_LIST = [
  ARENA_THEMES.ptnex,
  ARENA_THEMES.allengland,
  ARENA_THEMES.tokyo,
  ARENA_THEMES.wtf,
  ARENA_THEMES.regional,
  ARENA_THEMES.seagames,
  ARENA_THEMES.olympic,
  ARENA_THEMES.worlds,
];

function drawArenaFloor(ctx, W, H, theme = ARENA_THEMES.ptnex) {
  if (theme.woodFloor) {
    // Sàn gỗ phong (maple hardwood planks) chân thực cho Tokyo Open
    ctx.fillStyle = '#9c6b3b';
    ctx.fillRect(0, 0, W, H);
    const rows = 28;
    const rowH = H / rows;
    const plankW = W / 6;
    for (let r = 0; r < rows; r++) {
      const y = r * rowH;
      const offset = (r % 2) * (plankW * 0.5) + ((r * 37) % 19) * 3;
      for (let c = -1; c < 7; c++) {
        const x = c * plankW + offset;
        const seed = Math.sin(r * 19.7 + c * 43.1);
        const shade = Math.round(seed * 18);
        const rr = clamp(156 + shade, 122, 186);
        const gg = clamp(106 + Math.round(shade * 0.72), 78, 134);
        const bb = clamp(58 + Math.round(shade * 0.45), 38, 82);
        ctx.fillStyle = `rgb(${rr},${gg},${bb})`;
        ctx.fillRect(x, y, plankW - 1, rowH - 1);
        // Vân gỗ ngang mịn
        ctx.fillStyle = seed > 0 ? 'rgba(255,235,200,0.06)' : 'rgba(55,28,10,0.08)';
        ctx.fillRect(x, y + rowH * 0.25, plankW - 1, rowH * 0.22);
        ctx.fillStyle = 'rgba(42,20,8,0.18)';
        ctx.fillRect(x, y, 1.5, rowH);
      }
      ctx.fillStyle = 'rgba(42,20,8,0.14)';
      ctx.fillRect(0, y, W, 1.2);
    }
    const rg = ctx.createRadialGradient(W * 0.5, H * 0.5, W * 0.08, W * 0.5, H * 0.5, W * 0.58);
    rg.addColorStop(0, theme.floorGlow);
    rg.addColorStop(0.58, 'rgba(0,0,0,0.04)');
    rg.addColorStop(1, theme.floorEdge);
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, W, H);
    return;
  }

  ctx.fillStyle = theme.floorBase;
  ctx.fillRect(0, 0, W, H);
  const rg = ctx.createRadialGradient(W * 0.5, H * 0.5, W * 0.08, W * 0.5, H * 0.5, W * 0.58);
  rg.addColorStop(0, theme.floorGlow);
  rg.addColorStop(0.55, theme.floorMid);
  rg.addColorStop(1, theme.floorEdge);
  ctx.fillStyle = rg;
  ctx.fillRect(0, 0, W, H);
  if (theme.id === 'wtf') {
    // Vòng viền ánh vàng tinh tế cho sân World Tour Finals
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.22)';
    ctx.lineWidth = 4;
    ctx.strokeRect(W * 0.22, H * 0.14, W * 0.56, H * 0.72);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.018)';
  for (let i = 0; i < 1600; i++) {
    const rx = Math.abs((Math.sin(i * 19.31) * 43758.54) % 1) * W;
    const ry = Math.abs((Math.sin(i * 67.19) * 19341.12) % 1) * H;
    ctx.fillRect(rx, ry, 2, 2);
  }
}

function drawCourtTexture(ctx, W, H, isMain = true, theme = ARENA_THEMES.ptnex) {
  // Nền ngoài viền apron (0.75m mỗi cạnh X, 1.05m mỗi cạnh Z)
  const padX = 0.75;
  const padZ = 1.05;
  const totalW = PH.COURT_W + padX * 2;
  const totalL = PH.COURT_L + padZ * 2;
  const sx = (x) => ((x + totalW / 2) / totalW) * W;
  const sz = (z) => ((z + totalL / 2) / totalL) * H;

  ctx.fillStyle = isMain ? theme.apronMain : theme.apronSide;
  ctx.fillRect(0, 0, W, H);

  // Mặt thảm thi đấu chuẩn giải đấu quốc tế
  const cx0 = sx(-PH.HALF_W), cz0 = sz(-PH.HALF_L);
  const cw = sx(PH.HALF_W) - cx0, ch = sz(PH.HALF_L) - cz0;
  const grad = ctx.createLinearGradient(0, cz0, 0, cz0 + ch);
  grad.addColorStop(0, isMain ? theme.courtTop : theme.courtSideTop);
  grad.addColorStop(0.5, isMain ? theme.courtMid : theme.courtSideMid);
  grad.addColorStop(1, isMain ? theme.courtTop : theme.courtSideTop);
  ctx.fillStyle = grad;
  ctx.fillRect(cx0, cz0, cw, ch);

  // Đường ghép cuộn thảm Taraflex dọc thực tế (4 tấm cuộn nối khít)
  const rolls = 4;
  for (let r = 0; r < rolls; r++) {
    const rx0 = (W / rolls) * r;
    const rw = W / rolls;
    ctx.fillStyle = r % 2 === 0 ? 'rgba(255,255,255,0.018)' : 'rgba(0,0,0,0.016)';
    ctx.fillRect(rx0, 0, rw, H);
    if (r > 0) {
      ctx.fillStyle = 'rgba(2, 24, 18, 0.14)';
      ctx.fillRect(rx0 - 1, 0, 2, H);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
      ctx.fillRect(rx0 + 1, 0, 1, H);
    }
  }

  if (isMain) {
    const spot = ctx.createRadialGradient(W * 0.5, H * 0.5, W * 0.04, W * 0.5, H * 0.5, H * 0.44);
    spot.addColorStop(0, theme.spotGlow);
    spot.addColorStop(0.52, 'rgba(56, 189, 248, 0.04)');
    spot.addColorStop(1, 'rgba(2, 12, 18, 0.24)');
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, W, H);

    // AO dưới hai chân trụ lưới và dải bóng mảnh ngay dưới đường lưới
    const netAO = ctx.createLinearGradient(0, sz(-0.45), 0, sz(0.45));
    netAO.addColorStop(0, 'rgba(2, 14, 14, 0)');
    netAO.addColorStop(0.5, 'rgba(2, 14, 14, 0.20)');
    netAO.addColorStop(1, 'rgba(2, 14, 14, 0)');
    ctx.fillStyle = netAO;
    ctx.fillRect(cx0 - 20, sz(-0.45), cw + 40, sz(0.45) - sz(-0.45));
    for (const psx of [-PH.HALF_W - 0.28, PH.HALF_W + 0.28]) {
      const pao = ctx.createRadialGradient(sx(psx), sz(0), 6, sx(psx), sz(0), 48);
      pao.addColorStop(0, 'rgba(2, 14, 12, 0.42)');
      pao.addColorStop(1, 'rgba(2, 14, 12, 0)');
      ctx.fillStyle = pao;
      ctx.fillRect(sx(psx) - 52, sz(0) - 52, 104, 104);
    }

    ctx.strokeStyle = theme.id === 'wtf' ? 'rgba(251, 191, 36, 0.55)' : 'rgba(2, 18, 14, 0.45)';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, W - 10, H - 10);
  }

  // Hạt vinyl sần mịn + vân chống trượt thực tế & vệt giày mờ nhẹ giữa khu cứu cầu
  ctx.fillStyle = 'rgba(255,255,255,0.032)';
  for (let i = 0; i < 960; i++) {
    const rx = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const ry = (Math.sin(i * 78.233) * 19341.123) % 1;
    ctx.fillRect(cx0 + Math.abs(rx) * cw, cz0 + Math.abs(ry) * ch, 7, 2);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.03)';
  for (let i = 0; i < 620; i++) {
    const rx = (Math.sin(i * 39.3468) * 24634.6345) % 1;
    const ry = (Math.sin(i * 91.1731) * 51823.7291) % 1;
    ctx.fillRect(cx0 + Math.abs(rx) * cw, cz0 + Math.abs(ry) * ch, 6, 2);
  }
  if (isMain) {
    ctx.strokeStyle = 'rgba(226, 248, 240, 0.04)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 24; i++) {
      const rx = (Math.abs((Math.sin(i * 93.7) * 4312.5) % 1) - 0.5) * 4.2;
      const rz = (Math.abs((Math.sin(i * 41.3) * 9182.1) % 1) - 0.5) * 9.8;
      ctx.beginPath();
      ctx.moveTo(sx(rx), sz(rz));
      ctx.quadraticCurveTo(sx(rx + 0.14), sz(rz + 0.08), sx(rx + 0.28), sz(rz - 0.06));
      ctx.stroke();
    }
  }

  // Vạch kẻ chuẩn BWF (0.04m)
  ctx.strokeStyle = theme.id === 'wtf' ? 'rgba(255, 255, 255, 0.98)' : 'rgba(248, 252, 250, 0.96)';
  ctx.lineWidth = Math.max(4, (0.048 / totalW) * W);
  const line = (x1, z1, x2, z2) => {
    ctx.beginPath();
    ctx.moveTo(sx(x1), sz(z1));
    ctx.lineTo(sx(x2), sz(z2));
    ctx.stroke();
  };

  for (const x of [-PH.HALF_W, -PH.SINGLES_HALF_W, PH.SINGLES_HALF_W, PH.HALF_W]) {
    line(x, -PH.HALF_L, x, PH.HALF_L);
  }
  for (const z of [-PH.HALF_L, -PH.LONG_D_Z, -PH.SHORT_Z, PH.SHORT_Z, PH.LONG_D_Z, PH.HALF_L]) {
    line(-PH.HALF_W, z, PH.HALF_W, z);
  }
  line(0, -PH.HALF_L, 0, -PH.SHORT_Z);
  line(0, PH.SHORT_Z, 0, PH.HALF_L);

  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 3;
  line(-PH.HALF_W - 0.15, 0, PH.HALF_W + 0.15, 0);

  if (isMain) {
    const drawEndLogos = (z) => {
      ctx.save();
      ctx.translate(W / 2, sz(z));
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `800 ${Math.round(H * 0.015)}px "Be Vietnam Pro", system-ui, sans-serif`;
      ctx.fillStyle = theme.id === 'wtf' ? '#fde68a' : '#e0f2fe';
      ctx.fillText(theme.endLogo, 0, 0);
      ctx.font = `800 ${Math.round(H * 0.013)}px "Be Vietnam Pro", system-ui, sans-serif`;
      ctx.fillStyle = theme.id === 'wtf' ? '#fbbf24' : '#7dd3fc';
      ctx.fillText(theme.endSide, -W * 0.35, 0);
      ctx.fillText(theme.endSide, W * 0.35, 0);
      ctx.restore();
    };
    drawEndLogos(-PH.HALF_L - 0.52);
    drawEndLogos(PH.HALF_L + 0.52);
  }
}

function drawSponsorStrip(ctx, W, H, items) {
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, W, H);
  const bw = W / items.length;
  items.forEach((it, i) => {
    const x = i * bw;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x + 2, 0, bw - 6, H);
    ctx.clip();
    ctx.fillStyle = it.bg;
    ctx.fillRect(x + 2, 0, bw - 6, H);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(x + 2, 0, bw - 6, H * 0.18);
    ctx.fillStyle = it.fg || '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 ${Math.round(H * 0.32)}px "Be Vietnam Pro", system-ui, sans-serif`;
    ctx.fillText(it.text, x + bw / 2, H * 0.52, bw - 26);
    ctx.restore();
  });
}

function drawBackdrop(ctx, W, H, theme = ARENA_THEMES.ptnex) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, theme.backdropTop);
  g.addColorStop(0.45, theme.backdropMid);
  g.addColorStop(1, theme.backdropBot);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = theme.id === 'wtf' ? 'rgba(251,191,36,0.06)' : 'rgba(255,255,255,0.045)';
  for (let i = -2; i < 10; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 150, 0);
    ctx.lineTo(i * 150 + 70, 0);
    ctx.lineTo(i * 150 - 90, H);
    ctx.lineTo(i * 150 - 160, H);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = theme.accentCss;
  ctx.fillRect(W * 0.36, H * 0.15, W * 0.28, H * 0.015);
  if (theme.olympicRings) {
    const cx = W / 2;
    const cy = H * 0.215;
    const r = Math.round(H * 0.048);
    const gap = Math.round(r * 2.25);
    const rings = [
      [-gap, -r * 0.2, '#3b82f6'],
      [0, -r * 0.2, '#f8fafc'],
      [gap, -r * 0.2, '#ef4444'],
      [-gap * 0.5, r * 0.72, '#facc15'],
      [gap * 0.5, r * 0.72, '#22c55e'],
    ];
    ctx.save();
    ctx.lineWidth = Math.max(3, Math.round(r * 0.22));
    for (const [dx, dy, col] of rings) {
      ctx.beginPath();
      ctx.arc(cx + dx, cy + dy, r, 0, Math.PI * 2);
      ctx.strokeStyle = col;
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 ${Math.round(H * 0.105)}px "Be Vietnam Pro", system-ui, sans-serif`;
  ctx.fillText(theme.titleTop, W / 2, H * 0.34);
  ctx.font = `800 ${Math.round(H * 0.185)}px "Be Vietnam Pro", system-ui, sans-serif`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(theme.titleMain, W / 2, H * 0.56);
  ctx.font = `700 ${Math.round(H * 0.075)}px "Be Vietnam Pro", system-ui, sans-serif`;
  ctx.fillStyle = theme.accentCss;
  ctx.fillText(theme.titleSub, W / 2, H * 0.78);
}

function drawNetTexture(ctx, W, H) {
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(20, 28, 38, 0.22)';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(241, 245, 249, 0.52)';
  ctx.lineWidth = 1.6;
  const stepX = 12;
  const stepY = 12;
  for (let x = 0; x <= W; x += stepX) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
  for (let y = 0; y <= H; y += stepY) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }
  // Băng trắng trên cùng
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, W, 18);
  // Băng viền hai bên & dưới
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 0, 10, H);
  ctx.fillRect(W - 10, 0, 10, H);
  ctx.fillRect(0, H - 8, W, 8);
}

function createRacketRig(kit) {
  const g = new THREE.Group();
  g.rotation.order = 'XZY'; // Y quay trước (sấp/ngửa cẳng tay quanh cán vợt), sau đó nghiêng Z cắt cầu & gập X
  const gripMat = new THREE.MeshStandardMaterial({ color: kit.grip, roughness: 0.78 });
  const shaftMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.72, roughness: 0.28 });
  const tJointMat = new THREE.MeshStandardMaterial({ color: kit.racket, metalness: 0.55, roughness: 0.3 });
  const frameMatL = new THREE.MeshStandardMaterial({ color: kit.racket, metalness: 0.48, roughness: 0.26, emissive: kit.racket, emissiveIntensity: 0.16 });
  const frameMatR = new THREE.MeshStandardMaterial({ color: kit.racket, metalness: 0.48, roughness: 0.26, emissive: kit.racket, emissiveIntensity: 0.16 });
  // Lưới đan vợt có hoa văn caro + logo mảnh giúp thấy rõ góc mặt vợt khi pronate/supinate
  const { tex: strTex } = makeCanvasTex(128, 128, (ctx, W, H) => {
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(248,250,252,0.78)';
    ctx.lineWidth = 2;
    for (let i = 10; i < W; i += 12) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, H); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(W, i); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(83,242,163,0.76)';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(W * 0.34, H * 0.56); ctx.lineTo(W * 0.5, H * 0.34); ctx.lineTo(W * 0.66, H * 0.56); ctx.stroke();
  });
  const strMat = new THREE.MeshBasicMaterial({ map: strTex, transparent: true, opacity: 0.85, side: THREE.DoubleSide });

  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.019, 0.18, 12), gripMat);
  grip.position.y = 0.05;
  // Vòng quấn cán vợt (overgrip ridges) + nắp chuôi cán
  const capMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.5 });
  const buttCap = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.022, 0.022, 10), capMat);
  buttCap.position.y = -0.042;
  const coneCap = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.019, 0.036, 10), tJointMat);
  coneCap.position.y = 0.155;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0075, 0.0095, 0.27, 10), shaftMat);
  shaft.position.y = 0.295;
  const tJoint = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.012, 0.042, 10), tJointMat);
  tJoint.position.y = 0.415;
  // Khung vợt aero-box isometric 2 nửa độc lập + đường viền kim loại mảnh sắc nét
  const headGrp = new THREE.Group();
  headGrp.position.y = 0.54;
  headGrp.scale.set(0.88, 1.19, 0.78);
  const headL = new THREE.Mesh(new THREE.TorusGeometry(0.116, 0.015, 10, 22, Math.PI), frameMatL);
  headL.rotation.z = Math.PI / 2;
  const headR = new THREE.Mesh(new THREE.TorusGeometry(0.116, 0.015, 10, 22, Math.PI), frameMatR);
  headR.rotation.z = -Math.PI / 2;
  const rimStripe = new THREE.Mesh(
    new THREE.TorusGeometry(0.104, 0.004, 6, 28),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.85, roughness: 0.22 })
  );
  const strings = new THREE.Mesh(new THREE.CircleGeometry(0.109, 22), strMat);
  headGrp.add(headL, headR, rimStripe, strings);

  g.add(buttCap, grip, coneCap, shaft, tJoint, headGrp);
  for (let i = 0; i < 4; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.0185, 0.0022, 4, 10), capMat);
    ring.rotation.x = Math.PI / 2 + 0.14;
    ring.position.y = -0.01 + i * 0.036;
    g.add(ring);
  }
  g.userData = { head: headL, headL, headR, mats: { gripMat, shaftMat, tJointMat, frameMatL, frameMatR } };
  return g;
}

function hexToCss(h) {
  return `#${Number(h >>> 0).toString(16).padStart(6, '0')}`;
}

function makeFaceTexture(skinHex) {
  const base = hexToCss(skinHex);
  const { tex } = makeCanvasTex(256, 256, (ctx, W, H) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, W, H);
    // Đổ bóng da nhẹ quanh hàm, thái dương và má cho chiều sâu thật
    const vig = ctx.createRadialGradient(W * 0.5, H * 0.5, W * 0.06, W * 0.5, H * 0.5, W * 0.25);
    vig.addColorStop(0, 'rgba(255,255,255,0.08)');
    vig.addColorStop(1, 'rgba(90,40,20,0.12)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);

    // Má hồng tự nhiên hai bên
    ctx.fillStyle = 'rgba(220, 110, 95, 0.14)';
    ctx.beginPath(); ctx.ellipse(W * 0.435, H * 0.535, 11, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(W * 0.565, H * 0.535, 11, 7, 0, 0, Math.PI * 2); ctx.fill();

    // Chân mày thể thao (tâm mặt u = 0.5, xoay headMesh -PI/2 để hướng +Z)
    ctx.strokeStyle = 'rgba(28, 22, 18, 0.92)';
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(W * 0.425, H * 0.43); ctx.quadraticCurveTo(W * 0.455, H * 0.415, W * 0.482, H * 0.428); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(W * 0.518, H * 0.428); ctx.quadraticCurveTo(W * 0.545, H * 0.415, W * 0.575, H * 0.43); ctx.stroke();

    // Hai mắt (tròng trắng, mống mắt, con ngươi, ánh sáng phản chiếu)
    for (const ex of [W * 0.456, W * 0.544]) {
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath(); ctx.ellipse(ex, H * 0.478, 8.2, 5.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1e293b';
      ctx.beginPath(); ctx.arc(ex, H * 0.478, 4.3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#09090b';
      ctx.beginPath(); ctx.arc(ex, H * 0.478, 2.3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(ex + 1.4, H * 0.470, 1.3, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(30,20,15,0.7)';
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(ex, H * 0.482, 8.2, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke();
    }

    // Bóng sống mũi & chóp mũi nhẹ
    ctx.strokeStyle = 'rgba(110, 62, 38, 0.28)';
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(W * 0.5, H * 0.465); ctx.lineTo(W * 0.496, H * 0.535); ctx.stroke();
    ctx.fillStyle = 'rgba(120, 68, 42, 0.22)';
    ctx.beginPath(); ctx.ellipse(W * 0.5, H * 0.545, 5.5, 2.8, 0, 0, Math.PI * 2); ctx.fill();

    // Môi tự nhiên hơi cười quyết tâm
    ctx.strokeStyle = 'rgba(155, 72, 62, 0.85)';
    ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.moveTo(W * 0.468, H * 0.602); ctx.quadraticCurveTo(W * 0.5, H * 0.618, W * 0.532, H * 0.602); ctx.stroke();
  });
  return tex;
}

export const NATIONAL_KITS = {
  VN: { shirt: 0xda251d, accent: 0xfacc15, shorts: 0x7f1d1d, band: 0xfacc15, pattern: 'chevron' },
  CN: { shirt: 0xc8102e, accent: 0xfbbf24, shorts: 0x111827, band: 0xfbbf24, pattern: 'diag' },
  MY: { shirt: 0x111827, accent: 0xfacc15, shorts: 0x0f172a, band: 0xfacc15, pattern: 'stripe' },
  ID: { shirt: 0xb91c1c, accent: 0xf8fafc, shorts: 0xf8fafc, band: 0xef4444, pattern: 'split' },
  JP: { shirt: 0xf8fafc, accent: 0xdc2626, shorts: 0x0f172a, band: 0xdc2626, pattern: 'sakura' },
  DK: { shirt: 0xc60c30, accent: 0xffffff, shorts: 0x111827, band: 0xffffff, pattern: 'cross' },
  KR: { shirt: 0x0f172a, accent: 0x38bdf8, shorts: 0x0f172a, band: 0xef4444, pattern: 'diag' },
  TW: { shirt: 0x1d4ed8, accent: 0xf8fafc, shorts: 0x0f172a, band: 0xef4444, pattern: 'chevron' },
  TH: { shirt: 0x1e3a8a, accent: 0xef4444, shorts: 0x0f172a, band: 0xf8fafc, pattern: 'band' },
  IN: { shirt: 0x0284c7, accent: 0xf97316, shorts: 0x0f172a, band: 0x22c55e, pattern: 'stripe' },
  GB: { shirt: 0x1e3a8a, accent: 0xef4444, shorts: 0x0f172a, band: 0xffffff, pattern: 'cross' },
  FR: { shirt: 0x002395, accent: 0xed2939, shorts: 0x0f172a, band: 0xffffff, pattern: 'split' },
  SG: { shirt: 0xef3340, accent: 0xf8fafc, shorts: 0x1e293b, band: 0xf8fafc, pattern: 'band' },
};

function makeJerseyTexture(shirtHex, accentHex, code3 = 'VIE', countryCode = 'VN', pattern = 'diag') {
  const base = hexToCss(shirtHex);
  const acc = hexToCss(accentHex);
  const { tex } = makeCanvasTex(256, 256, (ctx, W, H) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, W, H);
    // Đổ bóng cơ ngực / vai / lưng giúp áo có khối vải thật dưới đèn nhà thi đấu
    const drape = ctx.createLinearGradient(0, 0, 0, H);
    drape.addColorStop(0, 'rgba(255,255,255,0.14)');
    drape.addColorStop(0.28, 'rgba(255,255,255,0.03)');
    drape.addColorStop(0.75, 'rgba(2,6,23,0.10)');
    drape.addColorStop(1, 'rgba(2,6,23,0.24)');
    ctx.fillStyle = drape;
    ctx.fillRect(0, 0, W, H);

    // Sợi vải thể thao mảnh + nếp gấp tự nhiên ở eo
    ctx.fillStyle = 'rgba(255,255,255,0.032)';
    for (let y = 0; y < H; y += 6) ctx.fillRect(0, y, W, 2);
    ctx.strokeStyle = 'rgba(2, 6, 23, 0.14)';
    ctx.lineWidth = 2;
    for (const fy of [0.58, 0.68, 0.78]) {
      ctx.beginPath();
      ctx.moveTo(W * 0.12, H * fy);
      ctx.quadraticCurveTo(W * 0.5, H * (fy + 0.03), W * 0.88, H * fy);
      ctx.stroke();
    }

    // Họa tiết áo đội tuyển quốc gia riêng biệt (chevron / diag / stripe / split / cross / band / sakura)
    ctx.fillStyle = acc;
    ctx.globalAlpha = 0.88;
    if (pattern === 'chevron') {
      ctx.beginPath();
      ctx.moveTo(0, H * 0.34); ctx.lineTo(W * 0.25, H * 0.44); ctx.lineTo(W * 0.5, H * 0.34);
      ctx.lineTo(W * 0.75, H * 0.44); ctx.lineTo(W, H * 0.34); ctx.lineTo(W, H * 0.43);
      ctx.lineTo(W * 0.75, H * 0.53); ctx.lineTo(W * 0.5, H * 0.43); ctx.lineTo(W * 0.25, H * 0.53); ctx.lineTo(0, H * 0.43);
      ctx.closePath(); ctx.fill();
    } else if (pattern === 'stripe') {
      ctx.fillRect(W * 0.36, 0, W * 0.06, H);
      ctx.fillRect(W * 0.58, 0, W * 0.06, H);
      ctx.fillRect(W * 0.02, 0, W * 0.05, H);
      ctx.fillRect(W * 0.93, 0, W * 0.05, H);
    } else if (pattern === 'split') {
      ctx.fillRect(0, H * 0.52, W, H * 0.48);
    } else if (pattern === 'cross') {
      ctx.fillRect(0, H * 0.40, W, H * 0.09);
      ctx.fillRect(W * 0.84, 0, W * 0.07, H);
      ctx.fillRect(W * 0.46, 0, W * 0.08, H * 0.85);
    } else if (pattern === 'band') {
      ctx.fillRect(0, H * 0.36, W, H * 0.14);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, H * 0.34, W, H * 0.03);
      ctx.fillRect(0, H * 0.49, W, H * 0.03);
    } else if (pattern === 'sakura') {
      ctx.beginPath();
      ctx.moveTo(0, H * 0.30); ctx.lineTo(W * 0.42, H * 0.48); ctx.lineTo(W * 0.34, H * 0.56); ctx.lineTo(0, H * 0.42);
      ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(W, H * 0.30); ctx.lineTo(W * 0.58, H * 0.48); ctx.lineTo(W * 0.66, H * 0.56); ctx.lineTo(W, H * 0.42);
      ctx.closePath(); ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(0, H * 0.42); ctx.lineTo(W * 0.35, H * 0.25); ctx.lineTo(W * 0.35, H * 0.35); ctx.lineTo(0, H * 0.54);
      ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(W, H * 0.42); ctx.lineTo(W * 0.65, H * 0.25); ctx.lineTo(W * 0.65, H * 0.35); ctx.lineTo(W, H * 0.54);
      ctx.closePath(); ctx.fill();
    }
    ctx.globalAlpha = 0.44;
    ctx.fillStyle = acc;
    ctx.fillRect(0, H * 0.74, W, H * 0.065);
    ctx.globalAlpha = 1;

    // Đường phối lưới thoáng khí ở hai bên hông tạo dáng V-taper
    ctx.fillStyle = 'rgba(2, 6, 23, 0.26)';
    ctx.fillRect(W * 0.21, 0, W * 0.08, H);
    ctx.fillRect(W * 0.71, 0, W * 0.08, H);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    for (let y = 10; y < H; y += 7) {
      for (const sx of [W * 0.22, W * 0.25, W * 0.72, W * 0.75]) ctx.fillRect(sx, y, 2, 2);
    }

    // Đổ bóng rãnh sống lưng & cơ xô sau (u = 0.5)
    const spine = ctx.createLinearGradient(W * 0.38, 0, W * 0.62, 0);
    spine.addColorStop(0, 'rgba(2,6,23,0)');
    spine.addColorStop(0.5, 'rgba(2,6,23,0.16)');
    spine.addColorStop(1, 'rgba(2,6,23,0)');
    ctx.fillStyle = spine;
    ctx.fillRect(W * 0.38, H * 0.08, W * 0.24, H * 0.8);

    // Viền cổ áo thể thao V-neck + cầu vai
    ctx.fillStyle = acc;
    ctx.fillRect(0, 0, W, H * 0.06);

    // Mã quốc gia & dải quốc kỳ sắc nét phía sau lưng áo (u = 0.5 tương ứng -Z trên LatheGeometry)
    const label = String(code3 || '').toUpperCase().slice(0, 3);
    if (label) {
      ctx.save();
      ctx.font = '900 32px "Be Vietnam Pro", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(2, 6, 23, 0.72)';
      ctx.strokeText(label, W * 0.5, H * 0.25);
      ctx.fillStyle = (shirtHex === 0xf8fafc || shirtHex === 0xffffff) ? '#0f172a' : '#f8fafc';
      ctx.fillText(label, W * 0.5, H * 0.25);
      drawFlagCanvas(ctx, countryCode, W * 0.5 - 16, H * 0.35, 32, 20);
      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(W * 0.5 - 16, H * 0.35, 32, 20);
      ctx.restore();
    }

    // Quốc kỳ trên ngực trái (mặt trước +Z)
    drawFlagCanvas(ctx, countryCode, W * 0.86, H * 0.21, 26, 17);
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(W * 0.86, H * 0.21, 26, 17);
  });
  return tex;
}

function makeSkinTexture(skinHex) {
  const base = hexToCss(skinHex);
  const { tex } = makeCanvasTex(256, 256, (ctx, W, H) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, W, H);
    // Tạo chiều sâu cơ bắp tự nhiên (đùi trước, bắp tay, bóng gân & sắc ấm ở đầu gối/khuỷu)
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(90, 42, 22, 0.12)');
    g.addColorStop(0.24, 'rgba(255, 240, 225, 0.10)');
    g.addColorStop(0.55, 'rgba(210, 128, 92, 0.08)');
    g.addColorStop(0.84, 'rgba(110, 56, 30, 0.10)');
    g.addColorStop(1, 'rgba(85, 42, 22, 0.16)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // Dải highlight mặt trước cơ đùi/bắp chân & bóng hai bên giúp tay chân có khối thật
    const cyl = ctx.createLinearGradient(0, 0, W, 0);
    cyl.addColorStop(0, 'rgba(75, 36, 18, 0.11)');
    cyl.addColorStop(0.28, 'rgba(255, 245, 232, 0.09)');
    cyl.addColorStop(0.5, 'rgba(95, 48, 26, 0.06)');
    cyl.addColorStop(0.75, 'rgba(255, 242, 226, 0.08)');
    cyl.addColorStop(1, 'rgba(75, 36, 18, 0.11)');
    ctx.fillStyle = cyl;
    ctx.fillRect(0, 0, W, H);
    // Sắc ấm nhẹ tại vùng khớp tránh cảm giác nhựa
    const warm = ctx.createRadialGradient(W * 0.5, H * 0.92, 6, W * 0.5, H * 0.92, W * 0.42);
    warm.addColorStop(0, 'rgba(190, 92, 68, 0.12)');
    warm.addColorStop(1, 'rgba(190, 92, 68, 0)');
    ctx.fillStyle = warm;
    ctx.fillRect(0, 0, W, H);
  });
  return tex;
}

function makeShortsTexture(shortsHex, accentHex) {
  const base = hexToCss(shortsHex);
  const acc = hexToCss(accentHex);
  const { tex } = makeCanvasTex(256, 256, (ctx, W, H) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, W, H);
    // Sợi vải dệt & bóng nếp gấp quần thi đấu
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(255,255,255,0.08)');
    g.addColorStop(0.5, 'rgba(0,0,0,0.04)');
    g.addColorStop(1, 'rgba(0,0,0,0.22)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,255,255,0.025)';
    for (let y = 0; y < H; y += 5) ctx.fillRect(0, y, W, 1);
    // Sọc thể thao hai bên hông
    ctx.fillStyle = acc;
    ctx.globalAlpha = 0.72;
    ctx.fillRect(W * 0.22, 0, W * 0.032, H);
    ctx.fillRect(W * 0.75, 0, W * 0.032, H);
    ctx.globalAlpha = 1;
    // Đường chỉ gấu quần dưới
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(0, H * 0.91, W, 3);
  });
  return tex;
}

function makeCourtMicroMaps() {
  const { tex: bumpTex } = makeCanvasTex(512, 1024, (ctx, W, H) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, W, H);
    // Hạt nổi cao su Taraflex chống trượt
    for (let i = 0; i < 14000; i++) {
      const rx = Math.abs((Math.sin(i * 12.9898) * 43758.5453) % 1) * W;
      const ry = Math.abs((Math.sin(i * 78.233) * 19341.123) % 1) * H;
      const shade = i % 2 === 0 ? 156 : 104;
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      ctx.fillRect(rx, ry, 2, 2);
    }
    // Đường nối cuộn thảm lõm rất nhẹ
    ctx.fillStyle = '#5c5c5c';
    for (let r = 1; r < 4; r++) {
      ctx.fillRect(Math.round((W / 4) * r) - 1, 0, 2, H);
    }
  }, { linear: true });

  const { tex: roughTex } = makeCanvasTex(512, 1024, (ctx, W, H) => {
    ctx.fillStyle = '#8a8a8a'; // satin ~0.54
    ctx.fillRect(0, 0, W, H);
    // Vùng bóng đèn trần hơi mịn hơn, vùng vệt giày sần nhám nhẹ
    const g = ctx.createRadialGradient(W * 0.5, H * 0.5, 24, W * 0.5, H * 0.5, H * 0.44);
    g.addColorStop(0, '#626262'); // ~0.38 phản xạ mềm ánh đèn trần
    g.addColorStop(0.55, '#808080');
    g.addColorStop(1, '#a6a6a6');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // Sọc nhám vi mô theo cuộn PVC
    for (let i = 0; i < 3200; i++) {
      const rx = Math.abs((Math.sin(i * 39.3468) * 24634.6345) % 1) * W;
      const ry = Math.abs((Math.sin(i * 91.1731) * 51823.7291) % 1) * H;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)';
      ctx.fillRect(rx, ry, 4, 2);
    }
    // Đường nối cuộn thảm hơi mờ
    ctx.fillStyle = '#b4b4b4';
    for (let r = 1; r < 4; r++) ctx.fillRect(Math.round((W / 4) * r) - 1, 0, 2, H);
  }, { linear: true });
  return { bumpTex, roughTex };
}

function makeArenaFloorRoughMap() {
  const { tex } = makeCanvasTex(512, 512, (ctx, W, H) => {
    ctx.fillStyle = '#7f7f7f';
    ctx.fillRect(0, 0, W, H);
    const rg = ctx.createRadialGradient(W * 0.5, H * 0.5, 18, W * 0.5, H * 0.5, W * 0.48);
    rg.addColorStop(0, '#4f4f4f'); // phản xạ ánh đèn nhẹ quanh thảm chính
    rg.addColorStop(0.65, '#787878');
    rg.addColorStop(1, '#9c9c9c');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, W, H);
  }, { linear: true });
  return tex;
}

function makeSoftShadowTexture() {
  const { tex } = makeCanvasTex(128, 128, (ctx, W, H) => {
    ctx.clearRect(0, 0, W, H);
    const rg = ctx.createRadialGradient(W * 0.5, H * 0.5, W * 0.04, W * 0.5, H * 0.5, W * 0.48);
    rg.addColorStop(0, 'rgba(2, 16, 12, 0.58)');
    rg.addColorStop(0.45, 'rgba(2, 16, 12, 0.32)');
    rg.addColorStop(0.78, 'rgba(2, 16, 12, 0.08)');
    rg.addColorStop(1, 'rgba(2, 16, 12, 0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, W, H);
  });
  return tex;
}

function makeReachZoneTexture() {
  const { tex } = makeCanvasTex(512, 512, (ctx, W, H) => {
    const cx = W * 0.5;
    const cy = H * 0.5;
    // Scale 1.62m outer radius mapped to 244px
    const px = (m) => (m / 1.64) * 244;
    ctx.clearRect(0, 0, W, H);

    // Nền phát sáng mềm vùng tiếp xúc chuẩn
    const core = ctx.createRadialGradient(cx, cy, px(0.28), cx, cy, px(1.24));
    core.addColorStop(0, 'rgba(52, 211, 153, 0.04)');
    core.addColorStop(0.72, 'rgba(52, 211, 153, 0.14)');
    core.addColorStop(1, 'rgba(52, 211, 153, 0.28)');
    ctx.fillStyle = core;
    ctx.beginPath(); ctx.arc(cx, cy, px(1.24), 0, Math.PI * 2); ctx.fill();

    // Cung Thuận tay (phải +X) xanh ngọc lục bảo rực rỡ
    ctx.save();
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 10;
    ctx.shadowColor = '#34d399';
    ctx.shadowBlur = 14;
    ctx.beginPath(); ctx.arc(cx, cy, px(1.22), -Math.PI * 0.44, Math.PI * 0.44); ctx.stroke();
    ctx.restore();

    // Cung Trái tay (trái -X) xanh cyan điện sắc nét
    ctx.save();
    ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.beginPath();
    ctx.arc(cx, cy, px(1.48), Math.PI * 0.56, Math.PI * 1.44);
    ctx.arc(cx, cy, px(1.24), Math.PI * 1.44, Math.PI * 0.56, true);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 10;
    ctx.shadowColor = '#38bdf8';
    ctx.shadowBlur = 14;
    ctx.beginPath(); ctx.arc(cx, cy, px(1.22), Math.PI * 0.56, Math.PI * 1.44); ctx.stroke();
    ctx.restore();

    // Vạch chia độ radar thể thao quanh vòng chính
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      const major = i % 9 === 0;
      const r0 = px(major ? 1.07 : 1.14);
      const r1 = px(1.20);
      ctx.strokeStyle = major ? 'rgba(255,255,255,0.88)' : 'rgba(255,255,255,0.42)';
      ctx.lineWidth = major ? 4 : 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.stroke();
    }

    // Vòng nét đứt hổ phách vùng cứu cầu xa (1.56m)
    ctx.save();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.88)';
    ctx.lineWidth = 6;
    ctx.setLineDash([20, 14]);
    ctx.beginPath(); ctx.arc(cx, cy, px(1.54), 0, Math.PI * 2); ctx.stroke();
    ctx.restore();

    // 2 dấu hướng mũi trước/sau cực gọn
    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    ctx.beginPath();
    ctx.moveTo(cx, cy - px(1.36)); ctx.lineTo(cx - 10, cy - px(1.24)); ctx.lineTo(cx + 10, cy - px(1.24));
    ctx.closePath(); ctx.fill();

    // Chữ ký hiệu mảnh BH / FH giúp đọc nhanh phạm vi trái tay / thuận tay
    ctx.font = '800 22px "Be Vietnam Pro", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(125, 211, 252, 0.92)';
    ctx.fillText('BH', cx - px(1.36), cy);
    ctx.fillStyle = 'rgba(110, 231, 183, 0.92)';
    ctx.fillText('FH', cx + px(1.36), cy);
  });
  return tex;
}

/** Tạo hình chi trên/dưới liền khối có đường cong cơ bắp (bắp tay/đùi/bắp chân) chân thực. */
function makeSculptedLimbGeo(topR, midR, botR, len, segs = 16) {
  const pts = [
    new THREE.Vector2(0.004, 0.012),
    new THREE.Vector2(topR * 0.74, 0.005),
    new THREE.Vector2(topR * 0.98, -len * 0.05),
    new THREE.Vector2(topR * 1.04, -len * 0.16),
    new THREE.Vector2(midR * 1.08, -len * 0.32),
    new THREE.Vector2(midR * 1.04, -len * 0.44),
    new THREE.Vector2(lerp(midR, botR, 0.38), -len * 0.62),
    new THREE.Vector2(lerp(midR, botR, 0.72), -len * 0.76),
    new THREE.Vector2(botR * 1.02, -len * 0.88),
    new THREE.Vector2(botR * 0.92, -len * 0.96),
    new THREE.Vector2(botR * 0.64, -len - 0.005),
    new THREE.Vector2(0.004, -len - 0.012),
  ];
  const g = new THREE.LatheGeometry(pts, segs);
  g.computeVertexNormals();
  return g;
}

/** Ống tay áo / ống quần mở đầu giúp ôm sát cơ mà không tạo vệt viền tối cắt ngang da. */
function makeOpenCuffGeo(topR, botR, len, segs = 14) {
  const g = new THREE.CylinderGeometry(topR, botR, len, segs, 1, true);
  g.translate(0, -len / 2, 0);
  g.computeVertexNormals();
  return g;
}

function makeSculptedTorsoGeo() {
  const pts = [
    new THREE.Vector2(0.004, -0.025),
    new THREE.Vector2(0.118, -0.01),
    new THREE.Vector2(0.126, 0.06),
    new THREE.Vector2(0.122, 0.13),
    new THREE.Vector2(0.134, 0.21),
    new THREE.Vector2(0.156, 0.29),
    new THREE.Vector2(0.172, 0.36),
    new THREE.Vector2(0.178, 0.415),
    new THREE.Vector2(0.158, 0.456),
    new THREE.Vector2(0.096, 0.478),
    new THREE.Vector2(0.056, 0.486),
    new THREE.Vector2(0.004, 0.49),
  ];
  const g = new THREE.LatheGeometry(pts, 22);
  g.scale(1.19, 1.0, 0.70);
  g.computeVertexNormals();
  return g;
}

function makeSculptedPelvisGeo() {
  const pts = [
    new THREE.Vector2(0.004, -0.095),
    new THREE.Vector2(0.105, -0.088),
    new THREE.Vector2(0.136, -0.045),
    new THREE.Vector2(0.144, 0.01),
    new THREE.Vector2(0.138, 0.065),
    new THREE.Vector2(0.124, 0.095),
    new THREE.Vector2(0.004, 0.102),
  ];
  const g = new THREE.LatheGeometry(pts, 16);
  g.scale(1.14, 1.0, 0.78);
  g.computeVertexNormals();
  return g;
}

function makeSculptedShoeGroup(shoeMat, accentMat, soleMat) {
  const g = new THREE.Group();
  // Đế cao su non-marking (gum outsole) cong nhẹ, mặt đáy nằm tại y = -0.072
  const gumMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.78, metalness: 0.04 });
  const outsole = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.132, 6, 12), gumMat);
  outsole.rotation.x = Math.PI / 2;
  outsole.scale.set(1.07, 1.0, 0.22);
  outsole.position.set(0, -0.063, 0.048);
  outsole.castShadow = true;

  // Đệm midsole (Power Cushion / NitroLite)
  const midsole = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.128, 6, 10), soleMat);
  midsole.rotation.x = Math.PI / 2;
  midsole.scale.set(1.05, 1.0, 0.30);
  midsole.position.set(0, -0.050, 0.047);

  // Thân giày bo tròn phần mũi và cổ chân
  const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.118, 6, 12), shoeMat);
  upper.rotation.x = Math.PI / 2;
  upper.scale.set(1.0, 1.02, 0.68);
  upper.position.set(0, -0.032, 0.045);
  upper.castShadow = true;

  // Gót giày, kẹp ổn định gót (heel clip), mũi chống mài (toe-drag bumper) & dải dây giày nổi
  const heel = new THREE.Mesh(new THREE.SphereGeometry(0.046, 10, 8), shoeMat);
  heel.scale.set(0.96, 0.92, 1.0);
  heel.position.set(0, -0.028, -0.016);
  const heelClip = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.026, 0.042), accentMat);
  heelClip.position.set(0, -0.040, -0.034);
  const toeBumper = new THREE.Mesh(new THREE.SphereGeometry(0.039, 8, 8), soleMat);
  toeBumper.scale.set(1.02, 0.56, 0.85);
  toeBumper.position.set(0, -0.046, 0.116);
  const accent = new THREE.Mesh(new THREE.BoxGeometry(0.094, 0.016, 0.105), accentMat);
  accent.position.set(0, -0.036, 0.044);
  const lace = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.014, 0.072), accentMat);
  lace.position.set(0, -0.012, 0.056);
  lace.rotation.x = 0.24;
  g.add(outsole, midsole, upper, heel, heelClip, toeBumper, accent, lace);
  return g;
}

function makeSculptedHeadGroup(skinMat, faceMat, hairMat, bandMat, opts = {}) {
  const headGrp = new THREE.Group();
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.058, 0.11, 12), skinMat);
  neck.position.y = 0.02;
  neck.castShadow = true;

  // Hộp sọ bầu dục & khuôn mặt vẽ nét mắt/mũi/miệng hướng thẳng +Z
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.112, 20, 16), faceMat);
  head.scale.set(0.91, 1.07, 0.96);
  head.rotation.y = -Math.PI / 2;
  head.position.y = 0.145;
  head.castShadow = true;

  // Mũi 3D nhẹ & 2 tai hai bên
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 8), skinMat);
  nose.scale.set(0.85, 1.25, 1.45);
  nose.position.set(0, 0.135, 0.104);

  const earGeo = new THREE.SphereGeometry(0.022, 8, 8);
  const earL = new THREE.Mesh(earGeo, skinMat);
  earL.scale.set(0.46, 1.18, 0.85);
  earL.position.set(0.099, 0.142, -0.008);
  const earR = new THREE.Mesh(earGeo, skinMat);
  earR.scale.set(0.46, 1.18, 0.85);
  earR.position.set(-0.099, 0.142, -0.008);

  // Tóc nhiều lớp tạo độ phồng tự nhiên + mái vuốt thể thao
  const hairCrown = new THREE.Mesh(new THREE.SphereGeometry(0.116, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
  hairCrown.scale.set(0.94, 1.05, 0.98);
  hairCrown.position.set(0, 0.156, -0.008);
  const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.098, 12, 10), hairMat);
  hairBack.scale.set(0.96, 0.88, 0.72);
  hairBack.position.set(0, 0.142, -0.048);
  const hairFringe = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.095, 5, 8), hairMat);
  hairFringe.rotation.z = Math.PI / 2;
  hairFringe.rotation.y = 0.08;
  hairFringe.scale.set(0.85, 1.0, 0.72);
  hairFringe.position.set(0, 0.228, 0.068);

  headGrp.add(neck, head, nose, earL, earR, hairCrown, hairBack, hairFringe);

  if (opts.headband !== false && bandMat) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.106, 0.012, 6, 22), bandMat);
    band.rotation.x = Math.PI / 2 - 0.08;
    band.scale.set(0.95, 1.0, 1.0);
    band.position.set(0, 0.194, 0.002);
    headGrp.add(band);
  }
  if (opts.headset) {
    const hsMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.5, roughness: 0.35 });
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.116, 0.007, 6, 18, Math.PI), hsMat);
    arc.position.set(0, 0.16, -0.005);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.018, 10), hsMat);
    cup.rotation.z = Math.PI / 2;
    cup.position.set(-0.114, 0.142, -0.005);
    const mic = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.11, 6), hsMat);
    mic.rotation.x = Math.PI / 2;
    mic.rotation.z = -0.35;
    mic.position.set(-0.075, 0.112, 0.065);
    const foam = new THREE.Mesh(new THREE.SphereGeometry(0.009, 6, 6), hsMat);
    foam.position.set(-0.038, 0.112, 0.11);
    headGrp.add(arc, cup, mic, foam);
  }
  return headGrp;
}

function createPlayerRig(kit, countryCode = 'VN') {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.895;
  root.add(body);

  const skinTex = makeSkinTexture(kit.skin);
  const skinMat = new THREE.MeshPhysicalMaterial({ map: skinTex, roughness: 0.48, metalness: 0.0, clearcoat: 0.08, clearcoatRoughness: 0.65 });
  const faceTex = makeFaceTexture(kit.skin);
  const faceMat = new THREE.MeshPhysicalMaterial({ map: faceTex, roughness: 0.50, metalness: 0.0, clearcoat: 0.06, clearcoatRoughness: 0.68 });
  const jerseyTex = makeJerseyTexture(kit.shirt, kit.accent, getCountryCode3(countryCode));
  const shirtMat = new THREE.MeshStandardMaterial({ color: kit.shirt, roughness: 0.52 });
  const jerseyMat = new THREE.MeshStandardMaterial({ map: jerseyTex, roughness: 0.50 });
  const accentMat = new THREE.MeshStandardMaterial({ color: kit.accent, roughness: 0.44 });
  const shortsTex = makeShortsTexture(kit.shorts, kit.accent);
  const shortMat = new THREE.MeshStandardMaterial({ map: shortsTex, roughness: 0.58 });
  const sockMat = new THREE.MeshStandardMaterial({ color: kit.shoe, roughness: 0.54 });
  const shoeUpperMat = new THREE.MeshStandardMaterial({ color: kit.shoe, roughness: 0.34, metalness: 0.14 });
  const shoeAccentMat = new THREE.MeshStandardMaterial({ color: kit.accent, roughness: 0.30, metalness: 0.35, emissive: kit.accent, emissiveIntensity: 0.10 });
  const shoeSoleMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.72 });
  const hairMat = new THREE.MeshStandardMaterial({ color: kit.hair, roughness: 0.72 });
  const bandMat = new THREE.MeshStandardMaterial({ color: kit.band, roughness: 0.48 });

  // Khớp hông/chậu bo tròn liền khối (tách khỏi ngực để xoay hông dẫn trước vai)
  const pelvis = new THREE.Group();
  body.add(pelvis);
  const hips = new THREE.Mesh(makeSculptedPelvisGeo(), shortMat);
  hips.castShadow = true;
  pelvis.add(hips);
  const waistband = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.015, 6, 18), accentMat);
  waistband.rotation.x = Math.PI / 2;
  waistband.scale.set(1.13, 0.79, 1.0);
  waistband.position.y = 0.072;
  pelvis.add(waistband);

  // Thân áo V-taper liền khối in họa tiết thể thao + mã quốc gia phía sau lưng
  const torso = new THREE.Group();
  torso.position.y = 0.08;
  pelvis.add(torso);
  const torsoMesh = new THREE.Mesh(makeSculptedTorsoGeo(), jerseyMat);
  torsoMesh.castShadow = true;
  torso.add(torsoMesh);

  // Cơ cầu vai (trapezius collar) + cổ áo V-neck đội tuyển
  const trapGeo = new THREE.CylinderGeometry(0.056, 0.148, 0.085, 16);
  trapGeo.scale(1.18, 1.0, 0.74);
  const trapMesh = new THREE.Mesh(trapGeo, shirtMat);
  trapMesh.position.y = 0.468;
  const collarTrim = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.0085, 6, 16), accentMat);
  collarTrim.rotation.x = Math.PI / 2;
  collarTrim.scale.set(1.16, 0.90, 1.0);
  collarTrim.position.y = 0.494;
  torso.add(trapMesh, collarTrim);

  // Cổ, đầu, khuôn mặt, tai & tóc tạo hình người thật
  const headGrp = makeSculptedHeadGroup(skinMat, faceMat, hairMat, bandMat, { headband: true });
  headGrp.position.y = 0.52;
  torso.add(headGrp);

  const upperArmGeo = makeSculptedLimbGeo(0.052, 0.047, 0.036, 0.295, 14);
  const forearmGeo = makeSculptedLimbGeo(0.036, 0.034, 0.024, 0.268, 12);
  const lForearmGeo = makeSculptedLimbGeo(0.036, 0.033, 0.023, 0.258, 12);
  const sleeveGeo = makeOpenCuffGeo(0.062, 0.053, 0.135, 14);

  // Tay cầm vợt (giữ nguyên độ dài & pivot: rSh (-0.22,0.41,0), rElb (0,-0.28,0), racket (0,-0.26,0))
  const rSh = new THREE.Group();
  rSh.position.set(-0.22, 0.41, 0);
  torso.add(rSh);
  const rCap = new THREE.Mesh(new THREE.SphereGeometry(0.058, 14, 10), shirtMat);
  rCap.scale.set(1.06, 0.88, 0.90);
  rCap.position.set(0.012, -0.008, 0);
  rCap.castShadow = true;
  const rSleeve = new THREE.Mesh(sleeveGeo, shirtMat);
  rSleeve.position.y = -0.006;
  const rUp = new THREE.Mesh(upperArmGeo, skinMat);
  rUp.position.y = 0.012;
  rUp.castShadow = true;
  const rElb = new THREE.Group();
  rElb.position.y = -0.28;
  const rElbJoint = new THREE.Mesh(new THREE.SphereGeometry(0.031, 12, 8), skinMat);
  rElbJoint.scale.set(0.95, 1.08, 0.92);
  const rFore = new THREE.Mesh(forearmGeo, skinMat);
  rFore.position.y = 0.008;
  rFore.castShadow = true;
  const rWristBand = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.027, 0.032, 10), bandMat);
  rWristBand.position.y = -0.22;
  const rHand = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.032, 5, 8), skinMat);
  rHand.position.set(0, -0.262, 0.008);
  rHand.rotation.x = Math.PI / 2;
  const racket = createRacketRig(kit);
  racket.position.y = -0.26;
  const swoosh = new THREE.Mesh(
    new THREE.RingGeometry(0.12, 0.34, 18, 1, -Math.PI * 0.25, Math.PI * 0.92),
    new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
  );
  swoosh.position.set(0, 0.54, 0);
  swoosh.rotation.y = Math.PI / 2;
  racket.add(swoosh);
  rElb.add(rElbJoint, rFore, rWristBand, rHand, racket);
  rSh.add(rCap, rSleeve, rUp, rElb);

  // Tay trái (cân bằng: +x local)
  const lSh = new THREE.Group();
  lSh.position.set(0.22, 0.41, 0);
  torso.add(lSh);
  const lCap = new THREE.Mesh(new THREE.SphereGeometry(0.058, 14, 10), shirtMat);
  lCap.scale.set(1.06, 0.88, 0.90);
  lCap.position.set(-0.012, -0.008, 0);
  lCap.castShadow = true;
  const lSleeve = new THREE.Mesh(sleeveGeo, shirtMat);
  lSleeve.position.y = -0.006;
  const lUp = new THREE.Mesh(upperArmGeo, skinMat);
  lUp.position.y = 0.012;
  const lElb = new THREE.Group();
  lElb.position.y = -0.28;
  const lElbJoint = new THREE.Mesh(new THREE.SphereGeometry(0.031, 12, 8), skinMat);
  lElbJoint.scale.set(0.95, 1.08, 0.92);
  const lFore = new THREE.Mesh(lForearmGeo, skinMat);
  lFore.position.y = 0.008;
  const lHand = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.036, 5, 8), skinMat);
  lHand.position.set(0, -0.265, 0.008);
  lElb.add(lElbJoint, lFore, lHand);
  lSh.add(lCap, lSleeve, lUp, lElb);

  // Chân cơ bắp liền khối (giữ nguyên độ dài & pivot: hip y=-0.06, knee y=-0.42, ankle y=-0.34)
  const shortLegGeo = makeOpenCuffGeo(0.082, 0.072, 0.20, 14);
  const thighGeo = makeSculptedLimbGeo(0.073, 0.066, 0.048, 0.436, 14);
  const calfGeo = makeSculptedLimbGeo(0.047, 0.054, 0.033, 0.354, 14);
  const makeLeg = (sx) => {
    const hip = new THREE.Group();
    hip.position.set(sx * 0.1, -0.06, 0);
    const hipJoint = new THREE.Mesh(new THREE.SphereGeometry(0.064, 12, 8), shortMat);
    hipJoint.position.y = 0.01;
    const sLeg = new THREE.Mesh(shortLegGeo, shortMat);
    sLeg.position.y = -0.005;
    const thigh = new THREE.Mesh(thighGeo, skinMat);
    thigh.position.y = 0.014;
    thigh.castShadow = true;
    const knee = new THREE.Group();
    knee.position.y = -0.42;
    const kneeJoint = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 8), skinMat);
    kneeJoint.scale.set(0.92, 1.12, 0.94);
    const shin = new THREE.Mesh(calfGeo, skinMat);
    shin.position.y = 0.012;
    shin.castShadow = true;
    const ankle = new THREE.Group();
    ankle.position.y = -0.34;
    const ankleJoint = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), sockMat);
    const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.035, 0.088, 12), sockMat);
    sock.position.y = 0.018;
    const sockTrim = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.006, 5, 12), shoeAccentMat);
    sockTrim.rotation.x = Math.PI / 2;
    sockTrim.position.y = 0.056;
    const shoe = makeSculptedShoeGroup(shoeUpperMat, shoeAccentMat, shoeSoleMat);
    ankle.add(ankleJoint, sock, sockTrim, shoe);
    knee.add(kneeJoint, shin, ankle);
    hip.add(hipJoint, sLeg, thigh, knee);
    pelvis.add(hip);
    return { hip, knee, ankle };
  };
  const legR = makeLeg(-1); // Chân phải giải phẫu cùng bên tay cầm vợt (-X local)
  const legL = makeLeg(1);  // Chân trái không cầm vợt (+X local)

  // Bóng tiếp xúc mềm (radial gradient AO) dưới chân
  const blobTex = makeSoftShadowTexture();
  const blob = new THREE.Mesh(
    new THREE.PlaneGeometry(1.12, 1.12),
    new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, opacity: 0.78, depthWrite: false })
  );
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.008;

  // Thanh thể lực phát sáng dưới chân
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
    blob, stamBg, stamFill, swoosh,
    mats: {
      shirtMat, jerseyMat, accentMat, shortMat, skinMat, faceMat, hairMat, bandMat,
      sockMat, shoeUpperMat, shoeAccentMat, shoeSoleMat,
      racketMats: racket.userData.mats,
      swooshMat: swoosh.material,
    },
  };
  return holder;
}

function drawFlagCanvas(ctx, code, x, y, w, h) {
  const c = String(code || 'VN').toUpperCase();
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  if (c === 'VN') {
    ctx.fillStyle = '#da251d'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#ffff00';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? h * 0.34 : h * 0.14;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const px = x + w * 0.5 + Math.cos(a) * r;
      const py = y + h * 0.52 + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill();
  } else if (c === 'CN') {
    ctx.fillStyle = '#de2910'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#ffde00';
    ctx.beginPath(); ctx.arc(x + w * 0.24, y + h * 0.36, h * 0.18, 0, Math.PI * 2); ctx.fill();
    for (const [ox, oy] of [[0.42, 0.18], [0.49, 0.30], [0.48, 0.45], [0.40, 0.56]]) {
      ctx.beginPath(); ctx.arc(x + w * ox, y + h * oy, h * 0.06, 0, Math.PI * 2); ctx.fill();
    }
  } else if (c === 'MY') {
    ctx.fillStyle = '#ffffff'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#cc0001';
    for (let i = 0; i < 4; i++) ctx.fillRect(x, y + i * (h * 0.28), w, h * 0.14);
    ctx.fillStyle = '#010066'; ctx.fillRect(x, y, w * 0.5, h * 0.56);
    ctx.fillStyle = '#ffcc00'; ctx.beginPath(); ctx.arc(x + w * 0.22, y + h * 0.28, h * 0.16, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#010066'; ctx.beginPath(); ctx.arc(x + w * 0.26, y + h * 0.28, h * 0.13, 0, Math.PI * 2); ctx.fill();
  } else if (c === 'ID') {
    ctx.fillStyle = '#ce1126'; ctx.fillRect(x, y, w, h * 0.5);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(x, y + h * 0.5, w, h * 0.5);
  } else if (c === 'JP') {
    ctx.fillStyle = '#ffffff'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#bc002d'; ctx.beginPath(); ctx.arc(x + w * 0.5, y + h * 0.5, h * 0.30, 0, Math.PI * 2); ctx.fill();
  } else if (c === 'DK') {
    ctx.fillStyle = '#c60c30'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(x + w * 0.3, y, w * 0.12, h); ctx.fillRect(x, y + h * 0.41, w, h * 0.18);
  } else if (c === 'KR') {
    ctx.fillStyle = '#ffffff'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#cd2e3a'; ctx.beginPath(); ctx.arc(x + w * 0.5, y + h * 0.5, h * 0.25, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#0047a0'; ctx.beginPath(); ctx.arc(x + w * 0.5, y + h * 0.5, h * 0.25, 0, Math.PI); ctx.fill();
  } else if (c === 'TW') {
    ctx.fillStyle = '#fe0000'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#000095'; ctx.fillRect(x, y, w * 0.5, h * 0.5);
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x + w * 0.25, y + h * 0.25, h * 0.14, 0, Math.PI * 2); ctx.fill();
  } else if (c === 'TH') {
    ctx.fillStyle = '#a51931'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#f4f5f8'; ctx.fillRect(x, y + h * 0.165, w, h * 0.67);
    ctx.fillStyle = '#2d2a4a'; ctx.fillRect(x, y + h * 0.33, w, h * 0.34);
  } else if (c === 'IN') {
    ctx.fillStyle = '#ff9933'; ctx.fillRect(x, y, w, h / 3);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(x, y + h / 3, w, h / 3);
    ctx.fillStyle = '#138808'; ctx.fillRect(x, y + (h * 2) / 3, w, h / 3);
    ctx.fillStyle = '#000080'; ctx.beginPath(); ctx.arc(x + w * 0.5, y + h * 0.5, h * 0.11, 0, Math.PI * 2); ctx.fill();
  } else if (c === 'GB') {
    ctx.fillStyle = '#ffffff'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#cf142b'; ctx.fillRect(x + w * 0.43, y, w * 0.14, h); ctx.fillRect(x, y + h * 0.4, w, h * 0.2);
  } else if (c === 'FR') {
    ctx.fillStyle = '#002395'; ctx.fillRect(x, y, w / 3, h);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(x + w / 3, y, w / 3, h);
    ctx.fillStyle = '#ed2939'; ctx.fillRect(x + (w * 2) / 3, y, w / 3, h);
  } else if (c === 'SG') {
    ctx.fillStyle = '#ef3340'; ctx.fillRect(x, y, w, h * 0.5);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(x, y + h * 0.5, w, h * 0.5);
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x + w * 0.24, y + h * 0.25, h * 0.16, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ef3340'; ctx.beginPath(); ctx.arc(x + w * 0.29, y + h * 0.25, h * 0.14, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.fillStyle = '#334155'; ctx.fillRect(x, y, w, h);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(x, y, w, h);
  ctx.restore();
}

/** Tạo hình nhân viên lau sân giải PHUOC THANH (đồng phục xanh teal + hai tay nắm chặt cán cây lau sàn). */
function createMopperRig(skinHex = 0xe8bc98, hairHex = 0x1e293b) {
  const g = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.87;
  g.add(body);

  const skinMat = new THREE.MeshStandardMaterial({ color: skinHex, roughness: 0.58 });
  const faceMat = new THREE.MeshStandardMaterial({ map: makeFaceTexture(skinHex), roughness: 0.56 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairHex, roughness: 0.78 });
  const poloTex = makeJerseyTexture(0x0f766e, 0x5eead4, 'PT');
  const poloMat = new THREE.MeshStandardMaterial({ map: poloTex, roughness: 0.56 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.56 });
  const shortMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.72 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.78 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0x5eead4, roughness: 0.4 });
  const towelMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.88 });

  const pelvis = new THREE.Mesh(makeSculptedPelvisGeo(), shortMat);
  pelvis.castShadow = true;
  // Khăn trắng nhỏ kẹp bên hông đúng chuẩn nhân viên lau sân BWF
  const towel = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.19, 0.12), towelMat);
  towel.position.set(0.16, -0.05, 0.02);
  towel.rotation.z = 0.18;
  pelvis.add(towel);

  const torso = new THREE.Group();
  torso.position.y = 0.08;
  torso.rotation.x = 0.30;
  const torsoMesh = new THREE.Mesh(makeSculptedTorsoGeo(), poloMat);
  torsoMesh.scale.set(0.92, 0.94, 0.94);
  torsoMesh.castShadow = true;
  const headGrp = makeSculptedHeadGroup(skinMat, faceMat, hairMat, accentMat, { headband: false });
  headGrp.position.y = 0.5;
  torso.add(torsoMesh, headGrp);
  body.add(pelvis, torso);

  // Cây lau sàn đẩy bản rộng: cán nhôm nối thẳng từ khớp xoay trên đế lau (0, 0.055, 0.72) về sau tay (0, 1.15, 0.25)
  const mop = new THREE.Group();
  const handleMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.72, roughness: 0.26 });
  const gripMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 });
  const padMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.92 });
  const pFoot = new THREE.Vector3(0, 0.055, 0.72);
  const pTop = new THREE.Vector3(0, 1.24, 0.20);
  const shaftVec = new THREE.Vector3().subVectors(pTop, pFoot);
  const shaftLen = shaftVec.length();
  const shaftDir = shaftVec.clone().normalize();
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, shaftLen, 10), handleMat);
  handle.position.copy(pFoot).addScaledVector(shaftDir, shaftLen * 0.5);
  handle.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), shaftDir);
  handle.castShadow = true;
  const foamGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.16, 10), gripMat);
  foamGrip.position.copy(pTop).addScaledVector(shaftDir, -0.06);
  foamGrip.quaternion.copy(handle.quaternion);
  const swivel = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.055, 10), shirtMat);
  swivel.position.set(0, 0.052, 0.72);
  const clip = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.032, 0.10), shirtMat);
  clip.position.set(0, 0.042, 0.72);
  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.036, 0.19), padMat);
  pad.position.set(0, 0.018, 0.72);
  pad.castShadow = true;
  mop.add(handle, foamGrip, swivel, clip, pad);
  g.add(mop);

  // Giải vị trí vai → bàn tay bám chặt thẳng vào cán cây lau sàn (không bao giờ rời tay)
  g.updateMatrixWorld(true);
  const gripPoints = [
    pFoot.clone().addScaledVector(shaftDir, shaftLen * 0.92), // tay phải nắm cao
    pFoot.clone().addScaledVector(shaftDir, shaftLen * 0.80), // tay trái nắm dẫn hướng
  ];
  const uaGeo = makeSculptedLimbGeo(0.044, 0.040, 0.033, 0.27, 10);
  const faGeo = makeSculptedLimbGeo(0.033, 0.030, 0.023, 0.26, 8);
  const cuffGeo = makeOpenCuffGeo(0.054, 0.047, 0.11, 10);
  const vDown = new THREE.Vector3(0, -1, 0);
  const arms = [];
  for (let i = 0; i < 2; i++) {
    const side = i === 0 ? -1 : 1; // -1: phải, +1: trái
    const sh = new THREE.Group();
    sh.position.set(side * 0.19, 0.40, 0);
    torso.add(sh);
    torso.updateMatrixWorld(true);
    const shW = sh.getWorldPosition(new THREE.Vector3());
    const tgt = gripPoints[i];
    const toT = tgt.clone().sub(shW);
    const d = clamp(toT.length(), 0.18, 0.525);
    const uDir = toT.normalize();
    const L1 = 0.27, L2 = 0.26;
    const cosA = clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1);
    const alpha = Math.acos(cosA);
    const pole = new THREE.Vector3(side * 0.65, -0.45, -0.45);
    pole.addScaledVector(uDir, -pole.dot(uDir)).normalize();
    const uaW = uDir.clone().multiplyScalar(Math.cos(alpha)).addScaledVector(pole, Math.sin(alpha)).normalize();
    const tWQ = torso.getWorldQuaternion(new THREE.Quaternion());
    const uaL = uaW.clone().applyQuaternion(tWQ.clone().invert()).normalize();
    sh.quaternion.setFromUnitVectors(vDown, uaL);
    sh.add(
      new THREE.Mesh(new THREE.SphereGeometry(0.054, 10, 8), shirtMat),
      new THREE.Mesh(cuffGeo, shirtMat),
      new THREE.Mesh(uaGeo, skinMat)
    );
    const elb = new THREE.Group();
    elb.position.y = -0.27;
    sh.add(elb);
    sh.updateMatrixWorld(true);
    const eW = elb.getWorldPosition(new THREE.Vector3());
    const faW = tgt.clone().sub(eW).normalize();
    const sWQ = sh.getWorldQuaternion(new THREE.Quaternion());
    const faL = faW.applyQuaternion(sWQ.invert()).normalize();
    elb.quaternion.setFromUnitVectors(vDown, faL);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), skinMat);
    hand.position.y = -0.26;
    elb.add(
      new THREE.Mesh(new THREE.SphereGeometry(0.033, 8, 8), skinMat),
      new THREE.Mesh(faGeo, skinMat),
      hand
    );
    arms.push({ sh, elb });
  }

  const shortLegGeo = makeOpenCuffGeo(0.075, 0.068, 0.17, 10);
  const legGeo = makeSculptedLimbGeo(0.062, 0.058, 0.046, 0.39, 10);
  const calfGeo = makeSculptedLimbGeo(0.045, 0.048, 0.032, 0.34, 10);
  const mkLeg = (sx) => {
    const hip = new THREE.Group();
    hip.position.set(sx * 0.095, -0.05, 0);
    const sLeg = new THREE.Mesh(shortLegGeo, shortMat);
    sLeg.position.y = -0.005;
    const th = new THREE.Mesh(legGeo, skinMat);
    const kn = new THREE.Group();
    kn.position.y = -0.39;
    const kj = new THREE.Mesh(new THREE.SphereGeometry(0.046, 8, 8), skinMat);
    const sh = new THREE.Mesh(calfGeo, skinMat);
    const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.033, 0.08, 8), shoeMat);
    sock.position.y = -0.33;
    const shoe = makeSculptedShoeGroup(shoeMat, accentMat, soleMat);
    shoe.position.y = -0.35;
    kn.add(kj, sh, sock, shoe);
    hip.add(sLeg, th, kn);
    body.add(hip);
    return { hip, knee: kn };
  };
  const legR = mkLeg(-1);
  const legL = mkLeg(1);

  g.userData = { body, torso, legR, legL, mop, pad, arms };
  g.visible = false;
  return g;
}

/** Tạo hình trọng tài ngồi chuẩn BWF giống người thật (có mặt, tóc, tai nghe, bảng điểm, quần áo, giày). */
function createUmpireRig(opts = {}) {
  const g = new THREE.Group();
  const isMain = !!opts.isMain;
  const skinHex = opts.skinHex || 0xe6bc98;
  const skinMat = new THREE.MeshStandardMaterial({ color: skinHex, roughness: 0.58 });
  const faceMat = new THREE.MeshStandardMaterial({ map: makeFaceTexture(skinHex), roughness: 0.55 });
  const hairMat = new THREE.MeshStandardMaterial({ color: opts.hairHex || 0x1e293b, roughness: 0.75 });
  const poloTex = makeJerseyTexture(opts.poloHex || 0x1e293b, 0x38bdf8, 'PT');
  const poloMat = new THREE.MeshStandardMaterial({ map: poloTex, roughness: 0.56 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: opts.poloHex || 0x1e293b, roughness: 0.56 });
  const pantMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.68 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.45 });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.75 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });

  // Hông & thân áo polo cổ trắng
  const pelvis = new THREE.Mesh(makeSculptedPelvisGeo(), pantMat);
  pelvis.position.set(0, 0.02, -0.02);
  const torso = new THREE.Mesh(makeSculptedTorsoGeo(), poloMat);
  torso.scale.set(0.95, 0.96, 0.98);
  torso.position.set(0, 0.09, -0.03);
  torso.castShadow = true;
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.012, 6, 16), whiteMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.555, -0.03);

  // Đầu trọng tài + tai nghe + mic đàm thoại
  const headGrp = makeSculptedHeadGroup(skinMat, faceMat, hairMat, null, { headband: false, headset: isMain });
  headGrp.position.set(0, 0.59, -0.02);

  // Tay gập tự nhiên cầm máy tính bảng chấm điểm (hoặc đặt tay quan sát giao cầu)
  const uaGeo = makeSculptedLimbGeo(0.044, 0.041, 0.034, 0.25, 10);
  const faGeo = makeSculptedLimbGeo(0.033, 0.031, 0.024, 0.23, 10);
  for (const side of [-1, 1]) {
    const sh = new THREE.Group();
    sh.position.set(side * 0.195, 0.47, -0.03);
    sh.rotation.set(isMain ? -0.58 : -0.45, 0, side * 0.12);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 8), shirtMat);
    const ua = new THREE.Mesh(uaGeo, skinMat);
    const sl = new THREE.Mesh(makeOpenCuffGeo(0.055, 0.048, 0.12, 10), shirtMat);
    const elb = new THREE.Group();
    elb.position.y = -0.25;
    elb.rotation.set(isMain ? -0.95 : -1.05, side * 0.18, 0);
    const joint = new THREE.Mesh(new THREE.SphereGeometry(0.033, 8, 8), skinMat);
    const fa = new THREE.Mesh(faGeo, skinMat);
    const hand = new THREE.Mesh(new THREE.CapsuleGeometry(0.02, 0.028, 4, 6), skinMat);
    hand.position.set(0, -0.235, 0.008);
    elb.add(joint, fa, hand);
    sh.add(cap, sl, ua, elb);
    g.add(sh);
  }

  if (isMain) {
    const tablet = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.17, 0.016),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.4, roughness: 0.35 })
    );
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.21, 0.14),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85 })
    );
    screen.position.z = 0.009;
    tablet.add(screen);
    tablet.position.set(0, 0.21, 0.33);
    tablet.rotation.x = -0.95;
    g.add(tablet);
  }

  // Hai đùi ngồi vuông góc, đầu gối & ống quần + giày thể thao
  const thGeo = makeSculptedLimbGeo(0.068, 0.062, 0.05, 0.34, 10);
  const shGeo = makeSculptedLimbGeo(0.048, 0.046, 0.035, 0.36, 10);
  for (const side of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.092, 0.01, 0.02);
    hip.rotation.x = -Math.PI / 2 + 0.06;
    const th = new THREE.Mesh(thGeo, pantMat);
    const kn = new THREE.Group();
    kn.position.y = -0.34;
    kn.rotation.x = Math.PI / 2 - 0.06;
    const kj = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), pantMat);
    const shin = new THREE.Mesh(shGeo, pantMat);
    const shoe = makeSculptedShoeGroup(shoeMat, whiteMat, soleMat);
    shoe.position.y = -0.36;
    kn.add(kj, shin, shoe);
    hip.add(th, kn);
    g.add(hip);
  }

  g.add(pelvis, torso, collar, headGrp);
  g.userData = { headGrp };
  return g;
}

function createShuttleRig() {
  const g = new THREE.Group();
  const corkMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.55 });
  const bandMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.5 });
  const feathMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xe2e8f0, emissiveIntensity: 0.28, roughness: 0.45, side: THREE.DoubleSide });

  // Mặc định trục +y là hướng bay (cork hướng +y, váy hướng -y)
  const cork = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), corkMat);
  cork.position.y = 0.04;
  cork.castShadow = true;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.022, 12), bandMat);
  band.position.y = 0.026;
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.088, 0.13, 14, 1, true), feathMat);
  skirt.position.y = -0.045;
  g.add(cork, band, skirt);
  return g;
}

export class Renderer3D {
  constructor(canvas) {
    this.canvas = canvas;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x160a14);
    this.scene.fog = new THREE.FogExp2(0x1a0b15, 0.013);

    this.quality = 'smooth';
    this.arenaId = 'ptnex';
    this._arenaTexCache = new Map();
    this.camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 120);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(1.25, window.devicePixelRatio || 1));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;

    this.camPos = new THREE.Vector3(0, 10.6, 15.1);
    this.camLook = new THREE.Vector3(0, 0.15, 0);
    // Scratch vectors tái sử dụng để tránh GC gây giật lag
    this._vPos = new THREE.Vector3();
    this._vLook = new THREE.Vector3();
    this._vDir = new THREE.Vector3();
    this._vUp = new THREE.Vector3(0, 1, 0);
    this._vDown = new THREE.Vector3(0, -1, 0);
    this._vProj = new THREE.Vector3();
    this._vA = new THREE.Vector3();
    this._vB = new THREE.Vector3();
    this._vC = new THREE.Vector3();
    this._vD = new THREE.Vector3();
    this._vE = new THREE.Vector3();
    this._vF = new THREE.Vector3();
    this._vG = new THREE.Vector3();
    this._vPole = new THREE.Vector3();
    this._qA = new THREE.Quaternion();
    this._qB = new THREE.Quaternion();
    this._qC = new THREE.Quaternion();
    this._qInv = new THREE.Quaternion();
    this._mBasis = new THREE.Matrix4();
    this._lastKits = [null, null];
    this._lastEquip = [null, null];
    this._jerseyCache = new Map();
    this._faceCache = new Map();
    this._skinCache = new Map();
    this._shortsCache = new Map();
    this.umpireHead = null;
    this.sjHead = null;
    this.volumetricCones = [];
    this.lampMat = null;
    this.racketSpark = null;
    this.shoeWindMeshes = [];
    this.shoeLandRings = [];
    this._windCursor = 0;
    this._windAcc = 0;
    this.introActive = false;
    this.introTime = 0;
    this.introDur = 3.1;
    this.ceremonyActive = false;
    this.ceremonyTime = 0;
    this.ceremonyGroup = null;
    this.ceremonyRigs = [];
    this.ceremonyFlags = [];
    this.ceremonyConfetti = [];
    this.ceremonyTrophy = null;
    this.time = 0;
    this.lastScoreKey = '';
    this.maxTrail = 24;
    this._trailBuf = new Float32Array(this.maxTrail * 3);
    this._trailCount = 0;
    this.lastTrailReset = -1;
    this.projectedTexts = [];

    this.setupLights();
    this.buildArena();
    this.buildNet();
    this.buildProps();
    this.buildEntities();
    this.buildIndicators();

    window.addEventListener('resize', () => this.resize());
  }

  setQuality(mode = 'smooth') {
    const q = mode === 'high' ? 'high' : 'smooth';
    if (this.quality === q) return;
    this.quality = q;
    this.renderer.setPixelRatio(Math.min(q === 'high' ? 1.75 : 1.25, window.devicePixelRatio || 1));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    if (this.keyLight) {
      const sz = q === 'high' ? 1536 : 1024;
      this.keyLight.shadow.mapSize.set(sz, sz);
      if (this.keyLight.shadow.map) {
        this.keyLight.shadow.map.dispose();
        this.keyLight.shadow.map = null;
      }
    }
    this.renderer.shadowMap.type = q === 'high' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    this.renderer.shadowMap.needsUpdate = true;
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(this.quality === 'high' ? 1.75 : 1.25, window.devicePixelRatio || 1));
    this.renderer.setSize(w, h);
  }

  setupLights() {
    const hemi = new THREE.HemisphereLight(0xeef9ff, 0x3b0c19, 1.38);
    this.hemiLight = hemi;
    this.scene.add(hemi);

    // Đèn chính trên trần chuẩn nhà thi đấu giải Super 1000
    const key = new THREE.DirectionalLight(0xf8fafc, 2.0);
    key.position.set(3.2, 16, 7.5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 2;
    key.shadow.camera.far = 36;
    key.shadow.camera.left = -9.5;
    key.shadow.camera.right = 9.5;
    key.shadow.camera.top = 10.5;
    key.shadow.camera.bottom = -10.5;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.028;
    key.shadow.radius = 2.4;
    this.keyLight = key;
    this.scene.add(key);

    // Đèn phụ ấm + đèn viền cyan giúp khối cơ & nếp áo tách nền 3D sắc nét
    const fill = new THREE.DirectionalLight(0xffdfe5, 0.80);
    fill.position.set(-4.5, 9, 13);
    this.fillLight = fill;
    this.scene.add(fill);

    const rim = new THREE.DirectionalLight(0x7dd3fc, 0.78);
    rim.position.set(-6, 11, -11);
    this.rimLight = rim;
    this.scene.add(rim);
  }

  _getArenaTextures(arenaId) {
    const id = ARENA_THEMES[arenaId] ? arenaId : 'ptnex';
    if (this._arenaTexCache.has(id)) return this._arenaTexCache.get(id);
    const theme = ARENA_THEMES[id];
    const pack = {
      floorTex: makeCanvasTex(512, 512, (ctx, W, H) => drawArenaFloor(ctx, W, H, theme)).tex,
      mainTex: makeCanvasTex(1024, 2048, (ctx, w, h) => drawCourtTexture(ctx, w, h, true, theme)).tex,
      sideTex: makeCanvasTex(512, 1024, (ctx, w, h) => drawCourtTexture(ctx, w, h, false, theme)).tex,
      backdropTex: makeCanvasTex(1024, 512, (ctx, w, h) => drawBackdrop(ctx, w, h, theme)).tex,
    };
    this._arenaTexCache.set(id, pack);
    return pack;
  }

  setArena(arenaId) {
    const id = ARENA_THEMES[arenaId] ? arenaId : 'ptnex';
    const theme = ARENA_THEMES[id];
    const tex = this._getArenaTextures(id);
    this.arenaId = id;
    if (this.scene.background) this.scene.background.setHex(theme.bgHex);
    if (this.scene.fog) this.scene.fog.color.setHex(theme.fogHex);
    if (this.hemiLight) {
      this.hemiLight.color.setHex(theme.hemiSky);
      this.hemiLight.groundColor.setHex(theme.hemiGnd);
    }
    if (this.keyLight) this.keyLight.color.setHex(theme.keyHex);
    if (this.fillLight) this.fillLight.color.setHex(theme.fillHex);
    if (this.rimLight) this.rimLight.color.setHex(theme.rimHex);
    if (this.lampMat) this.lampMat.color.setHex(theme.lampHex);
    if (this.volumetricCones) {
      this.volumetricCones.forEach((c) => c.material.color.setHex(theme.coneHex));
    }
    if (this.floorMesh) {
      this.floorMesh.material.map = tex.floorTex;
      this.floorMesh.material.roughness = theme.woodFloor ? 0.30 : 0.44;
      this.floorMesh.material.clearcoat = theme.woodFloor ? 0.42 : 0.14;
      this.floorMesh.material.clearcoatRoughness = theme.woodFloor ? 0.24 : 0.48;
      this.floorMesh.material.needsUpdate = true;
    }
    if (this.mainCourtMesh) {
      this.mainCourtMesh.material.map = tex.mainTex;
      this.mainCourtMesh.material.needsUpdate = true;
    }
    if (this.sideCourtMat) {
      this.sideCourtMat.map = tex.sideTex;
      this.sideCourtMat.needsUpdate = true;
    }
    if (this.backdropMesh) {
      this.backdropMesh.material.map = tex.backdropTex;
      this.backdropMesh.material.emissiveMap = tex.backdropTex;
      this.backdropMesh.material.needsUpdate = true;
    }
    if (this.hallBackMesh) this.hallBackMesh.material.color.setHex(theme.hallBackHex);
    if (this.tierMat) this.tierMat.color.setHex(theme.tierHex);
    if (this.sbAccentMat) this.sbAccentMat.color.setHex(theme.accentHex);
    this.lastScoreKey = '';
  }

  buildArena() {
    const theme = ARENA_THEMES[this.arenaId] || ARENA_THEMES.ptnex;
    const initTex = this._getArenaTextures(theme.id);
    const floorRough = makeArenaFloorRoughMap();
    const floorMat = new THREE.MeshPhysicalMaterial({
      map: initTex.floorTex,
      roughnessMap: floorRough,
      roughness: 0.44,
      metalness: 0.10,
      clearcoat: 0.14,
      clearcoatRoughness: 0.48,
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(46, 36), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.floorMesh = floor;
    this.scene.add(floor);

    // Thảm sân chính PBR Taraflex PVC (bumpMap + roughnessMap + clearcoat satin)
    const padX = 0.75, padZ = 1.05;
    const courtW = PH.COURT_W + padX * 2;
    const courtL = PH.COURT_L + padZ * 2;
    const { bumpTex, roughTex } = makeCourtMicroMaps();
    const mainCourt = new THREE.Mesh(
      new THREE.PlaneGeometry(courtW, courtL),
      new THREE.MeshPhysicalMaterial({
        map: initTex.mainTex,
        bumpMap: bumpTex,
        bumpScale: 0.009,
        roughnessMap: roughTex,
        roughness: 0.46,
        metalness: 0.04,
        clearcoat: 0.22,
        clearcoatRoughness: 0.40,
      })
    );
    mainCourt.rotation.x = -Math.PI / 2;
    mainCourt.position.y = 0.004;
    mainCourt.receiveShadow = true;
    this.mainCourtMesh = mainCourt;
    this.scene.add(mainCourt);

    // 2 sân phụ hai bên
    const sideMat = new THREE.MeshStandardMaterial({ map: initTex.sideTex, roughness: 0.65, metalness: 0.02 });
    this.sideCourtMat = sideMat;
    for (const sx of [-11.4, 11.4]) {
      const sc = new THREE.Mesh(new THREE.PlaneGeometry(courtW, courtL), sideMat);
      sc.rotation.x = -Math.PI / 2;
      sc.position.set(sx, 0.002, 0);
      this.scene.add(sc);
    }

    // Bảng LED nhà tài trợ bao quanh sân
    const backSponsors = [
      { text: 'Telara', bg: '#b91c1c' },
      { text: 'NUSADAYA', bg: '#0f766e' },
      { text: 'BNR', bg: '#c2410c' },
      { text: 'BRK', bg: '#1d4ed8' },
      { text: 'mandara', bg: '#1e3a8a' },
      { text: 'BRK', bg: '#1d4ed8' },
      { text: 'mandara', bg: '#0f172a' },
      { text: 'Voltara', bg: '#0e7490', fg: '#bef264' },
    ];
    const sideSponsors = [
      { text: 'Miloka', bg: '#be123c' },
      { text: 'PT NEX', bg: '#0369a1' },
      { text: 'PHUOC THANH', bg: '#991b1b' },
      { text: 'BKS', bg: '#1d4ed8' },
      { text: 'PT NEX', bg: '#0284c7' },
      { text: 'Voltara', bg: '#0f766e', fg: '#bef264' },
    ];
    const bTex = makeCanvasTex(2048, 128, (ctx, w, h) => drawSponsorStrip(ctx, w, h, backSponsors)).tex;
    const sTex = makeCanvasTex(2048, 128, (ctx, w, h) => drawSponsorStrip(ctx, w, h, sideSponsors)).tex;

    const bezelMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.72, roughness: 0.28 });
    const backBoard = new THREE.Mesh(
      new THREE.BoxGeometry(11.86, 0.78, 0.16),
      new THREE.MeshStandardMaterial({ map: bTex, emissiveMap: bTex, emissive: 0xffffff, emissiveIntensity: 0.44, roughness: 0.34 })
    );
    backBoard.position.set(0, 0.39, -8.5);
    const backCap = new THREE.Mesh(new THREE.BoxGeometry(11.9, 0.045, 0.20), bezelMat);
    backCap.position.set(0, 0.79, -8.5);
    this.scene.add(backBoard, backCap);

    const sideMatLED = new THREE.MeshStandardMaterial({ map: sTex, emissiveMap: sTex, emissive: 0xffffff, emissiveIntensity: 0.42, roughness: 0.34 });
    for (const sx of [-5.85, 5.85]) {
      const sb = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.74, 16.84), sideMatLED);
      sb.position.set(sx, 0.37, 0.0);
      const scCap = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.045, 16.88), bezelMat);
      scCap.position.set(sx, 0.75, 0.0);
      this.scene.add(sb, scCap);
    }

    // Dàn giàn thép đèn pha nhà thi đấu + cáp treo + cụm LED floodlights + tia sáng volumetric nhẹ
    const trussMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.78, roughness: 0.32 });
    const lampMat = new THREE.MeshBasicMaterial({ color: theme.lampHex });
    this.lampMat = lampMat;
    this.volumetricCones = [];
    const coneGeo = new THREE.ConeGeometry(2.6, 8.8, 16, 1, true);
    for (const lz of [-9.5, -2.5, 4.4]) {
      const barTop = new THREE.Mesh(new THREE.BoxGeometry(22, 0.16, 0.22), trussMat);
      barTop.position.set(0, 8.95, lz);
      const barBot = new THREE.Mesh(new THREE.BoxGeometry(22, 0.16, 0.22), trussMat);
      barBot.position.set(0, 8.55, lz);
      this.scene.add(barTop, barBot);
      for (let bx = -10; bx <= 10; bx += 2.0) {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.08), trussMat);
        strut.position.set(bx, 8.75, lz);
        this.scene.add(strut);
      }
      for (const lx of [-6.5, -3.2, 0, 3.2, 6.5]) {
        const housing = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.14, 0.42), bezelMat);
        housing.position.set(lx, 8.46, lz);
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.07, 0.30), lampMat);
        lamp.position.set(lx, 8.39, lz);
        this.scene.add(housing, lamp);
        if (lz === -2.5) {
          const cMat = new THREE.MeshBasicMaterial({
            color: theme.coneHex,
            transparent: true,
            opacity: 0.035,
            depthWrite: false,
            side: THREE.DoubleSide,
            blending: THREE.AdditiveBlending,
          });
          const cone = new THREE.Mesh(coneGeo, cMat);
          cone.position.set(lx, 4.15, lz);
          this.scene.add(cone);
          this.volumetricCones.push(cone);
        }
      }
    }
    // Thanh dầm nối dọc trần nhà thi đấu + cáp treo
    for (const sx of [-9.5, 9.5]) {
      const sideRail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 16), trussMat);
      sideRail.position.set(sx, 8.85, -2.5);
      this.scene.add(sideRail);
    }

    // Phông nền giải đấu phía sau
    const backdrop = new THREE.Mesh(
      new THREE.PlaneGeometry(11.5, 4.1),
      new THREE.MeshStandardMaterial({ map: initTex.backdropTex, emissiveMap: initTex.backdropTex, emissive: 0xffffff, emissiveIntensity: 0.34, roughness: 0.58 })
    );
    backdrop.position.set(0, 2.45, -11.4);
    this.backdropMesh = backdrop;
    this.scene.add(backdrop);

    // Tường tối phía xa & khán đài
    const hallBack = new THREE.Mesh(
      new THREE.PlaneGeometry(46, 12),
      new THREE.MeshStandardMaterial({ color: theme.hallBackHex, roughness: 0.9 })
    );
    hallBack.position.set(0, 5.5, -13.2);
    this.hallBackMesh = hallBack;
    this.scene.add(hallBack);

    const tierMat = new THREE.MeshStandardMaterial({ color: theme.tierHex, roughness: 0.95 });
    this.tierMat = tierMat;
    for (let r = 0; r < 6; r++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(42, 0.55, 0.8), tierMat);
      step.position.set(0, 1.3 + r * 0.62, -12.0 - r * 0.55);
      this.scene.add(step);
    }

    // Lan can an toàn khán đài trước sân
    const railMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.72, roughness: 0.30 });
    const railBar = new THREE.Mesh(new THREE.BoxGeometry(36, 0.045, 0.045), railMat);
    railBar.position.set(0, 1.66, -11.52);
    this.scene.add(railBar);
    for (let px = -16; px <= 16; px += 3.2) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.62, 6), railMat);
      post.position.set(px, 1.35, -11.52);
      this.scene.add(post);
    }

    // Hàng rào bảo vệ + cụm máy quay truyền hình trên chân đế (Broadcast TV cameras)
    const camBodyMat = new THREE.MeshStandardMaterial({ color: 0x111827, metalness: 0.55, roughness: 0.38 });
    const lensMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.88, roughness: 0.16 });
    const tallyMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    for (const [cx, cz, yaw] of [[-5.15, -9.2, 0.42], [5.15, -9.2, -0.42]]) {
      const camGrp = new THREE.Group();
      camGrp.position.set(cx, 0, cz);
      camGrp.rotation.y = yaw;
      for (const [lx, lz] of [[-0.26, -0.22], [0.26, -0.22], [0, 0.28]]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.014, 1.24, 6), railMat);
        leg.position.set(lx * 0.55, 0.6, lz * 0.55);
        leg.rotation.set(-lz * 0.42, 0, lx * 0.42);
        camGrp.add(leg);
      }
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.48), camBodyMat);
      head.position.set(0, 1.24, 0);
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.072, 0.26, 12), lensMat);
      lens.rotation.x = Math.PI / 2;
      lens.position.set(0, 1.24, 0.32);
      const tally = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.035, 0.035), tallyMat);
      tally.position.set(0, 1.38, 0.18);
      camGrp.add(head, lens, tally);
      this.scene.add(camGrp);
    }

    // Khán giả bằng InstancedMesh + 2 cây cổ vũ hơi (thundersticks) đập "bịch bịch" theo nhịp reo hò
    const count = 240;
    const crowdGeo = new THREE.CapsuleGeometry(0.145, 0.25, 4, 6);
    const crowdMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x121218 });
    const crowd = new THREE.InstancedMesh(crowdGeo, crowdMat, count);
    const stickGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.44, 6);
    const stickMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x2a2a30 });
    const stickL = new THREE.InstancedMesh(stickGeo, stickMat, count);
    const stickR = new THREE.InstancedMesh(stickGeo, stickMat, count);
    crowd.frustumCulled = false;
    stickL.frustumCulled = false;
    stickR.frustumCulled = false;

    const dummy = new THREE.Object3D();
    const palette = [0x475569, 0x64748b, 0xb91c1c, 0x2563eb, 0x0d9488, 0x7c3aed, 0xeab308, 0xe11d48];
    const stickPalette = [0x53f2a3, 0xfacc15, 0xfb7185, 0x38bdf8, 0xfb923c, 0xf8fafc, 0xa78bfa];
    const col = new THREE.Color();
    this.crowdData = [];
    for (let i = 0; i < count; i++) {
      const row = i % 6;
      const sideX = ((i * 73) % 100) / 100 * 32 - 16;
      const cx = (Math.abs(sideX) < 5.6 && row < 4) ? (sideX < 0 ? sideX - 5.5 : sideX + 5.5) : sideX;
      const cy = 1.66 + row * 0.62;
      const cz = -11.95 - row * 0.55;
      const sc = 0.92 + ((i * 19) % 10) * 0.025;
      const hasSticks = (i % 4) !== 3; // ~75% cầm 2 cây cổ vũ hơi
      const phaseOff = ((i * 37) % 100) / 100 * Math.PI * 2;
      const swayDir = i % 2 === 0 ? 1 : -1;
      this.crowdData.push({ x: cx, y: cy, z: cz, scale: sc, phaseOff, hasSticks, swayDir });

      dummy.position.set(cx, cy, cz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      crowd.setMatrixAt(i, dummy.matrix);
      col.setHex(palette[(i * 13) % palette.length]);
      crowd.setColorAt(i, col);

      if (hasSticks) {
        col.setHex(stickPalette[(i * 7 + row) % stickPalette.length]);
        stickL.setColorAt(i, col);
        stickR.setColorAt(i, col);
        dummy.scale.setScalar(sc);
      } else {
        dummy.scale.setScalar(0);
      }
      dummy.position.set(cx - 0.19 * sc, cy + 0.16 * sc, cz + 0.1);
      dummy.updateMatrix();
      stickL.setMatrixAt(i, dummy.matrix);
      dummy.position.set(cx + 0.19 * sc, cy + 0.16 * sc, cz + 0.1);
      dummy.updateMatrix();
      stickR.setMatrixAt(i, dummy.matrix);
    }
    crowd.instanceMatrix.needsUpdate = true;
    stickL.instanceMatrix.needsUpdate = true;
    stickR.instanceMatrix.needsUpdate = true;
    if (crowd.instanceColor) crowd.instanceColor.needsUpdate = true;
    if (stickL.instanceColor) stickL.instanceColor.needsUpdate = true;
    if (stickR.instanceColor) stickR.instanceColor.needsUpdate = true;
    this.crowdMesh = crowd;
    this.stickLMesh = stickL;
    this.stickRMesh = stickR;
    this.crowdCount = count;
    this._crowdDummy = dummy;
    this.scene.add(crowd, stickL, stickR);
  }

  buildNet() {
    this.netGroup = new THREE.Group();
    const netTex = makeCanvasTex(1024, 160, drawNetTexture).tex;
    const netMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(PH.COURT_W + 0.06, 0.76, 16, 2),
      new THREE.MeshBasicMaterial({ map: netTex, transparent: true, opacity: 0.94, side: THREE.DoubleSide, depthWrite: false })
    );
    // Độ võng nhẹ tự nhiên ở giữa lưới (1.55m -> 1.524m)
    const pos = netMesh.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const frac = Math.min(1, Math.abs(x) / PH.HALF_W);
      const sag = (1 - frac * frac) * 0.026;
      pos.setY(i, pos.getY(i) - sag);
    }
    pos.needsUpdate = true;
    netMesh.position.set(0, PH.NET_H - 0.38, 0);
    this.netMesh = netMesh;
    this.netGroup.add(netMesh);

    // Thanh mép trắng trên cùng sắc nét
    const tapeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0xffffff, emissiveIntensity: 0.25, roughness: 0.4 });
    const tape = new THREE.Mesh(new THREE.BoxGeometry(PH.COURT_W + 0.08, 0.055, 0.022), tapeMat);
    tape.position.set(0, PH.NET_H - 0.02, 0);
    this.netGroup.add(tape);

    // Cột lưới xanh đậm & đế nặng
    const postMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, metalness: 0.45, roughness: 0.35 });
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7 });
    for (const sx of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, PH.NET_H + 0.04, 12), postMat);
      post.position.set(sx * (PH.HALF_W + 0.06), (PH.NET_H + 0.04) / 2, 0);
      post.castShadow = true;
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.22, 0.65), baseMat);
      base.position.set(sx * (PH.HALF_W + 0.28), 0.11, 0);
      base.castShadow = true;
      base.receiveShadow = true;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.045, 0.045), postMat);
      arm.position.set(sx * (PH.HALF_W + 0.18), 0.18, 0);
      this.netGroup.add(post, base, arm);
    }
    this.scene.add(this.netGroup);
  }

  buildProps() {
    const redMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.45 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65 });
    const blueMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.5 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xe6bc98, roughness: 0.65 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
    const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35 });

    // Ghế trọng tài chính (bên phải sân x = +4.45)
    const chair = new THREE.Group();
    chair.position.set(4.55, 0, 0);
    chair.rotation.y = -Math.PI / 2;
    for (const [lx, lz] of [[-0.36, -0.36], [0.36, -0.36], [-0.36, 0.36], [0.36, 0.36]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 1.55, 8), blueMat);
      leg.position.set(lx, 0.775, lz);
      leg.castShadow = true;
      chair.add(leg);
    }
    const plat = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.07, 0.86), redMat);
    plat.position.y = 1.48;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.08, 0.52), whiteMat);
    seat.position.set(0, 1.72, -0.06);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.48, 0.08), whiteMat);
    back.position.set(0, 1.98, -0.28);
    // Trọng tài chính tạo hình người thật (mặt, tóc, tai nghe đàm thoại, máy tính bảng chấm điểm)
    const footrest = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.045, 0.22), blueMat);
    footrest.position.set(0, 1.32, 0.36);
    const umpireRig = createUmpireRig({ isMain: true, skinHex: 0xe6bc98, hairHex: 0x1e293b, poloHex: 0x1e293b });
    umpireRig.position.set(0, 1.79, -0.02);
    this.umpireHead = umpireRig.userData.headGrp;
    // Bảng số sân "1" lớn phía trước tháp trọng tài (giống giải đấu quốc tế BWF)
    const courtNumTex = makeCanvasTex(256, 384, (ctx, W, H) => {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#dc2626');
      g.addColorStop(1, '#7f1d1d');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 10;
      ctx.strokeRect(12, 12, W - 24, H - 24);
      ctx.fillStyle = '#fde68a';
      ctx.font = '800 38px "Be Vietnam Pro", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('COURT', W / 2, 74);
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 220px "Be Vietnam Pro", system-ui, sans-serif';
      ctx.fillText('1', W / 2, 232);
    }).tex;
    const courtPanel = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 1.06, 0.08),
      new THREE.MeshStandardMaterial({ map: courtNumTex, roughness: 0.36, emissiveMap: courtNumTex, emissive: 0xffffff, emissiveIntensity: 0.14 })
    );
    courtPanel.position.set(0, 0.78, 0.36);
    const sideNumPanel = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 1.06, 0.68),
      new THREE.MeshStandardMaterial({ map: courtNumTex, roughness: 0.36, emissiveMap: courtNumTex, emissive: 0xffffff, emissiveIntensity: 0.14 })
    );
    sideNumPanel.position.set(-0.36, 0.78, 0);
    chair.add(plat, seat, back, footrest, courtPanel, sideNumPanel, umpireRig);
    this.scene.add(chair);

    // 3 Trọng tài biên (Line Judges) ngồi góc sân chuẩn giải đấu quốc tế như ảnh mẫu
    for (const [ljx, ljz, ljYaw] of [[4.25, -5.8, -Math.PI / 2], [4.25, 5.75, -Math.PI / 2], [-4.25, -5.8, Math.PI / 2]]) {
      const lj = new THREE.Group();
      lj.position.set(ljx, 0, ljz);
      lj.rotation.y = ljYaw;
      const lBase = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.38, 0.46), blueMat);
      lBase.position.y = 0.19;
      lBase.castShadow = true;
      const lBack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.38, 0.06), blueMat);
      lBack.position.set(0, 0.54, -0.20);
      const lRig = createUmpireRig({ isMain: false, skinHex: 0xe6bc98, hairHex: 0x0f172a, poloHex: 0x1e3a8a });
      lRig.scale.setScalar(0.92);
      lRig.position.set(0, 0.38, -0.02);
      lj.add(lBase, lBack, lRig);
      this.scene.add(lj);
    }

    // Ghế trọng tài giao cầu (bên trái sân x = -4.45) tạo hình người thật
    const sj = new THREE.Group();
    sj.position.set(-4.45, 0, 0);
    sj.rotation.y = Math.PI / 2;
    const sjBase = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.42, 0.56), darkMat);
    sjBase.position.y = 0.21;
    const sjBack = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.42, 0.07), darkMat);
    sjBack.position.set(0, 0.62, -0.25);
    const sjRig = createUmpireRig({ isMain: false, skinHex: 0xdfaf8c, hairHex: 0x0f172a, poloHex: 0x0f172a });
    sjRig.position.set(0, 0.45, -0.02);
    this.sjHead = sjRig.userData.headGrp;
    sj.add(sjBase, sjBack, sjRig);
    this.scene.add(sj);

    // 2 giá đựng ống cầu PT NEX S90 trong suốt bên trái sân — chứa đầy 12 quả cầu 3D giảm dần mỗi khi thay cầu
    this.tubeShuttles = [];
    const tubeMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe, transparent: true, opacity: 0.30, roughness: 0.2, metalness: 0.1,
      side: THREE.DoubleSide, depthWrite: false,
    });
    const tubeCollarMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.45 });
    const tubeZs = [1.75, 0.95]; // Rút hết ống trước (z=0.95, idx 6..11) rồi tới ống sau (z=1.75, idx 0..5)
    for (let ti = 0; ti < 2; ti++) {
      const tz = tubeZs[ti];
      const stand = new THREE.Group();
      stand.position.set(-3.95, 0, tz);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.06, 8), yellowMat);
      pole.position.y = 0.53;
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.04, 0.38), yellowMat);
      foot.position.y = 0.02;
      const baseCup = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.078, 0.06, 14), tubeCollarMat);
      baseCup.position.y = 1.07;
      const tubeBody = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.52, 16, 1, true), tubeMat);
      tubeBody.position.y = 1.35;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.008, 6, 18), yellowMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 1.61;
      for (let si = 0; si < 6; si++) {
        const sh = createShuttleRig();
        sh.scale.setScalar(0.84);
        sh.rotation.x = Math.PI;
        sh.position.set(0, 1.13 + si * 0.076, 0);
        stand.add(sh);
        this.tubeShuttles.push(sh);
      }
      stand.add(pole, foot, baseCup, tubeBody, rim);
      this.scene.add(stand);
    }
    this._lastShuttlesLeft = -1;

    // Các hộp đựng khăn màu đỏ dọc biên
    for (const [bx, bz] of [[-4.8, -4.1], [-4.8, 3.8], [4.8, -3.9], [4.8, 3.5]]) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.42, 0.92), redMat);
      box.position.set(bx, 0.21, bz);
      box.castShadow = true;
      box.receiveShadow = true;
      const inner = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.04, 0.8), darkMat);
      inner.position.set(bx, 0.43, bz);
      this.scene.add(box, inner);
    }

    // Túi vợt của VĐV bên phải
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.32, 0.88), blueMat);
    bag.position.set(4.15, 0.16, 2.8);
    bag.rotation.y = 0.18;
    bag.castShadow = true;
    const bagAccent = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.1, 0.52), whiteMat);
    bagAccent.position.set(4.15, 0.24, 2.8);
    bagAccent.rotation.y = 0.18;
    this.scene.add(bag, bagAccent);

    // Bảng điểm LED 3D cỡ lớn độ phân giải cao (1024x512, 3.15 x 1.54m) rõ nét từ mọi góc camera
    const sbPack = makeCanvasTex(1024, 512, (ctx, w, h) => {
      ctx.fillStyle = '#070d18';
      ctx.fillRect(0, 0, w, h);
    });
    sbPack.tex.anisotropy = Math.min(16, this.renderer.capabilities.getMaxAnisotropy?.() || 8);
    this.sb3dTex = sbPack.tex;
    this.sb3dCtx = sbPack.ctx;
    const sbGroup = new THREE.Group();
    sbGroup.position.set(3.35, 0, -7.75);
    sbGroup.rotation.y = -0.22;
    const legMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.68, roughness: 0.32 });
    const sbBase = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.10, 0.56), darkMat);
    sbBase.position.y = 0.05;
    sbBase.castShadow = true;
    for (const lx of [-0.78, 0.78]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.56, 0.13), legMat);
      leg.position.set(lx, 0.31, -0.02);
      leg.castShadow = true;
      sbGroup.add(leg);
    }
    const sbFrame = new THREE.Mesh(new THREE.BoxGeometry(3.26, 1.66, 0.16), darkMat);
    sbFrame.position.set(0, 1.16, -0.03);
    sbFrame.castShadow = true;
    const sbAccentMat = new THREE.MeshBasicMaterial({ color: 0x53f2a3 });
    this.sbAccentMat = sbAccentMat;
    const sbAccent = new THREE.Mesh(
      new THREE.BoxGeometry(3.16, 0.055, 0.19),
      sbAccentMat
    );
    sbAccent.position.set(0, 1.98, 0.01);
    const sbScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(3.12, 1.54),
      new THREE.MeshStandardMaterial({ map: this.sb3dTex, emissiveMap: this.sb3dTex, emissive: 0xffffff, emissiveIntensity: 0.78, roughness: 0.22 })
    );
    sbScreen.position.set(0, 1.16, 0.055);
    sbGroup.add(sbBase, sbFrame, sbAccent, sbScreen);
    this.scene.add(sbGroup);
  }

  updateScoreboard3D(game) {
    const c0 = getCountryCode3(game.players[0].country);
    const c1 = getCountryCode3(game.players[1].country);
    const fastest = Math.max(game.stats?.[0]?.fastest || 0, game.stats?.[1]?.fastest || 0);
    const csType = game.cutscene ? game.cutscene.type : '';
    const tr = game.training && game.training.active ? `${game.training.drillId}:${game.training.hits}/${game.training.attempts}` : '';
    const arenaTheme = ARENA_THEMES[this.arenaId] || ARENA_THEMES.ptnex;
    const key = `${this.arenaId}-${c0}-${c1}-${game.players[0].name}-${game.players[1].name}-${game.score[0]}-${game.score[1]}-${game.games[0]}-${game.games[1]}-${game.server.side}-${game.gameNo}-${game.rally}-${fastest}-${csType}-${tr}-${game.shuttlesLeft ?? 12}`;
    if (key === this.lastScoreKey) return;
    this.lastScoreKey = key;
    const ctx = this.sb3dCtx;
    const w = 1024, h = 512;

    // Nền bảng LED tương phản cao
    ctx.fillStyle = '#050b16';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#0d172a';
    ctx.fillRect(10, 10, w - 20, h - 20);

    // Thanh tiêu đề trên cùng theo sân thi đấu
    ctx.fillStyle = arenaTheme.sbHeader;
    ctx.fillRect(14, 14, w - 28, 76);
    ctx.fillStyle = arenaTheme.accentCss;
    ctx.fillRect(14, 88, w - 28, 5);
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = '900 30px "Be Vietnam Pro", system-ui, sans-serif';
    ctx.fillStyle = arenaTheme.accentCss;
    ctx.fillText(arenaTheme.sbTitle, 36, 52);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '800 28px "Be Vietnam Pro", system-ui, sans-serif';
    ctx.fillText(game.training?.active ? 'LUYỆN TẬP' : `VÁN ${game.gameNo}`, w * 0.64, 52);
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(808, 28, 178, 46);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 26px "Be Vietnam Pro", system-ui, sans-serif';
    ctx.fillText(arenaTheme.sbTag, 897, 52);

    // 2 hàng VĐV cỡ lớn siêu rõ: Cờ 76x50 + mã 3 ký tự 54px + tên họ ngắn + Số ván + Điểm 96px
    const shortName = (n) => {
      const parts = String(n || '').trim().split(/\s+/);
      const s = parts.length >= 2 ? `${parts[parts.length - 2]} ${parts[parts.length - 1]}` : parts[0] || '';
      return s.length > 14 ? `${s.slice(0, 13)}…` : s;
    };
    for (let i = 0; i < 2; i++) {
      const ry = i === 0 ? 106 : 268;
      const rh = 148;
      const isSrv = game.server.side === i;
      ctx.fillStyle = isSrv ? '#16294a' : '#0f1d35';
      ctx.fillRect(18, ry, w - 36, rh);
      if (isSrv) {
        ctx.fillStyle = '#53f2a3';
        ctx.fillRect(18, ry, 10, rh);
      }

      drawFlagCanvas(ctx, game.players[i].country, 42, ry + 48, 78, 52);
      ctx.textAlign = 'left';
      ctx.font = '900 54px "Be Vietnam Pro", system-ui, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(i === 0 ? c0 : c1, 140, ry + 56);
      ctx.font = '700 27px "Be Vietnam Pro", system-ui, sans-serif';
      ctx.fillStyle = '#bae6fd';
      ctx.fillText(shortName(game.players[i].name), 140, ry + 112);

      if (isSrv) {
        ctx.fillStyle = '#53f2a3';
        ctx.beginPath();
        ctx.moveTo(626, ry + 54);
        ctx.lineTo(656, ry + 74);
        ctx.lineTo(626, ry + 94);
        ctx.closePath();
        ctx.fill();
      }

      // Cột số ván thắng
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(674, ry + 20, 102, 108);
      ctx.textAlign = 'center';
      ctx.font = '900 56px "Be Vietnam Pro", system-ui, sans-serif';
      ctx.fillStyle = '#f1f5f9';
      ctx.fillText(String(game.games[i] || 0), 725, ry + 78);

      // Ô điểm số khổng lồ (96px) tương phản tuyệt đối
      ctx.fillStyle = i === 0 ? '#4ade80' : '#1e3a8a';
      ctx.fillRect(796, ry + 12, 192, 124);
      if (isSrv && i === 1) {
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 6;
        ctx.strokeRect(799, ry + 15, 186, 118);
      }
      ctx.font = '900 96px "Be Vietnam Pro", system-ui, sans-serif';
      ctx.fillStyle = i === 0 ? '#052e16' : '#ffffff';
      ctx.fillText(String(game.score[i] || 0), 892, ry + 78);
    }

    // Dòng ticker trạng thái trực tiếp phía dưới
    let tickerBg = '#0b1424';
    let tickerFg = '#cbd5e1';
    let tickerTxt = `RALLY ${game.rally || 0}  ·  ${fastest > 0 ? `MAX ${fastest} KM/H` : 'PT NEX S90'}  ·  ỐNG CẦU ${game.shuttlesLeft ?? 12}/12`;
    if (game.training?.active) {
      tickerBg = '#0f766e';
      tickerFg = '#ecfeff';
      tickerTxt = `LUYỆN TẬP HLV  ·  CHUẨN ${game.training.hits}/${game.training.attempts}  ·  CHUỖI ${game.training.streak}`;
    } else if (csType === 'mop') {
      tickerBg = '#0f766e';
      tickerFg = '#ecfeff';
      tickerTxt = 'LAU SÂN · COURT WIPING';
    } else if (csType === 'shuttle') {
      tickerBg = '#92400e';
      tickerFg = '#fef3c7';
      tickerTxt = `THAY CẦU MỚI · PT NEX S90 (${game.shuttlesLeft ?? 12}/12)`;
    } else if (game.isGamePoint && (game.isGamePoint(0) || game.isGamePoint(1))) {
      tickerBg = '#9a3412';
      tickerFg = '#fde68a';
      tickerTxt = `ĐIỂM QUYẾT ĐỊNH  ·  VÁN ${game.gameNo}`;
    }
    ctx.fillStyle = tickerBg;
    ctx.fillRect(18, 430, w - 36, 62);
    ctx.textAlign = 'center';
    ctx.font = '900 28px "Be Vietnam Pro", system-ui, sans-serif';
    ctx.fillStyle = tickerFg;
    ctx.fillText(tickerTxt, w / 2, 462);

    this.sb3dTex.needsUpdate = true;
  }

  updateShuttleTubes(count = 12) {
    if (!this.tubeShuttles || !this.tubeShuttles.length) return;
    const c = clamp(Math.round(count), 0, this.tubeShuttles.length);
    if (c === this._lastShuttlesLeft) return;
    this._lastShuttlesLeft = c;
    for (let i = 0; i < this.tubeShuttles.length; i++) {
      this.tubeShuttles[i].visible = i < c;
    }
  }

  buildEntities() {
    this.playerRigs = [
      createPlayerRig({ shirt: 0xe11d48, accent: 0xfecdd3, shorts: 0x0f172a, skin: 0xf1c29b, hair: 0x1e293b, shoe: 0xf8fafc, racket: 0xfb7185, grip: 0x111827, band: 0xf8fafc }, 'VN'),
      createPlayerRig({ shirt: 0x1d4ed8, accent: 0x93c5fd, shorts: 0x0f172a, skin: 0xe8b896, hair: 0x172554, shoe: 0xf8fafc, racket: 0x22d3ee, grip: 0x0e7490, band: 0xfacc15 }, 'CN'),
    ];
    this.scene.add(this.playerRigs[0], this.playerRigs[1]);

    this.shuttleRig = createShuttleRig();
    this.scene.add(this.shuttleRig);

    // Bóng đổ mềm dưới cầu
    this.shShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.11, 14),
      new THREE.MeshBasicMaterial({ color: 0x022c22, transparent: true, opacity: 0.42, depthWrite: false })
    );
    this.shShadow.rotation.x = -Math.PI / 2;
    this.shShadow.position.y = 0.012;
    this.scene.add(this.shShadow);

    // Vệt quỹ đạo cầu 3D (dùng Line + Tube đơn giản nhẹ)
    this.maxTrail = 28;
    const positions = new Float32Array(this.maxTrail * 3);
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.trailLine = new THREE.Line(
      geom,
      new THREE.LineBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.72 })
    );
    this.scene.add(this.trailLine);

    // 2 nhân viên lau sân giải PHUOC THANH + vệt bóng sàn khi lau
    this.moppers = [createMopperRig(0xe6bc98, 0x1e293b), createMopperRig(0xdfaf8c, 0x0f172a)];
    this.scene.add(this.moppers[0], this.moppers[1]);
    this.mopSheen = new THREE.Mesh(
      new THREE.CircleGeometry(0.92, 28),
      new THREE.MeshBasicMaterial({ color: 0x99f6e4, transparent: true, opacity: 0, depthWrite: false })
    );
    this.mopSheen.rotation.x = -Math.PI / 2;
    this.mopSheen.position.y = 0.015;
    this.mopSheen.visible = false;
    this.scene.add(this.mopSheen);

    // Đạo cụ cảnh thay cầu mới từ ống cầu vàng bên trái sân
    this.handoffShuttle = createShuttleRig();
    this.handoffShuttle.visible = false;
    this.scene.add(this.handoffShuttle);
    this.tubeGlow = new THREE.Mesh(
      new THREE.RingGeometry(0.11, 0.19, 20),
      new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
    );
    this.tubeGlow.rotation.x = -Math.PI / 2;
    this.tubeGlow.position.set(-3.95, 1.24, 0.95);
    this.tubeGlow.visible = false;
    this.scene.add(this.tubeGlow);
  }

  buildIndicators() {
    // Vòng ngắm xanh phía sân đối thủ
    this.aimRing = new THREE.Group();
    const outer = new THREE.Mesh(
      new THREE.RingGeometry(0.24, 0.30, 28),
      new THREE.MeshBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })
    );
    outer.rotation.x = -Math.PI / 2;
    const inner = new THREE.Mesh(
      new THREE.CircleGeometry(0.12, 20),
      new THREE.MeshBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false })
    );
    inner.rotation.x = -Math.PI / 2;
    this.aimRing.add(outer, inner);
    this.aimRing.position.y = 0.018;
    this.scene.add(this.aimRing);

    // Tia ngắm hướng cầu từ VĐV tới vòng ngắm (pre-allocated Float32Array, không cấp phát mỗi frame)
    this.aimLinePos = new Float32Array(6);
    const aimGeo = new THREE.BufferGeometry();
    aimGeo.setAttribute('position', new THREE.BufferAttribute(this.aimLinePos, 3));
    this.aimLine = new THREE.Line(
      aimGeo,
      new THREE.LineBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.58 })
    );
    this.aimLine.frustumCulled = false;
    this.aimLine.visible = false;
    this.scene.add(this.aimLine);

    // Vòng gợi ý điểm rơi sân mình
    this.predRing = new THREE.Mesh(
      new THREE.RingGeometry(0.26, 0.34, 28),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.82, side: THREE.DoubleSide, depthWrite: false })
    );
    this.predRing.rotation.x = -Math.PI / 2;
    this.predRing.position.y = 0.016;
    this.predRing.visible = false;
    this.scene.add(this.predRing);

    // Vòng điểm rơi sau khi cầu chạm đất (cho TRONG/NGOÀI & IRS)
    this.landMark = new THREE.Mesh(
      new THREE.RingGeometry(0.14, 0.24, 26),
      new THREE.MeshBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false })
    );
    this.landMark.rotation.x = -Math.PI / 2;
    this.landMark.position.y = 0.02;
    this.landMark.visible = false;
    this.scene.add(this.landMark);

    // Vòng sóng xung kích khi đập cầu
    this.impactRing = new THREE.Mesh(
      new THREE.RingGeometry(0.18, 0.25, 24),
      new THREE.MeshBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
    );
    this.scene.add(this.impactRing);

    // Vòng mục tiêu luyện tập cùng HLV (trên sân phía trên)
    this.trainTargetRing = new THREE.Group();
    const trOuter = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.68, 32),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })
    );
    trOuter.rotation.x = -Math.PI / 2;
    const trInner = new THREE.Mesh(
      new THREE.CircleGeometry(0.28, 24),
      new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false })
    );
    trInner.rotation.x = -Math.PI / 2;
    this.trainTargetRing.add(trOuter, trInner);
    this.trainTargetRing.position.y = 0.022;
    this.trainTargetRing.visible = false;
    this.scene.add(this.trainTargetRing);

    // Tia sáng nhỏ khi 2 mặt vợt chạm nhau đầu trận (Pre-match Racket Tap)
    this.racketSpark = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 14, 10),
      new THREE.MeshBasicMaterial({
        color: 0xe0f2fe, transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false,
      })
    );
    this.racketSpark.position.set(0, 1.74, 0);
    this.racketSpark.visible = false;
    this.scene.add(this.racketSpark);

    // Pool vệt gió nhẹ dưới gót chân cho giày thiên tốc độ (Aerus Z2 / S82III / Mirage Pro)
    this.shoeWindMeshes = [];
    const windGeo = new THREE.PlaneGeometry(0.14, 0.56);
    for (let i = 0; i < 10; i++) {
      const wm = new THREE.Mesh(
        windGeo,
        new THREE.MeshBasicMaterial({
          color: 0x7dd3fc, transparent: true, opacity: 0,
          side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
        })
      );
      wm.rotation.x = -Math.PI / 2;
      wm.visible = false;
      wm.userData = { life: 0, maxLife: 0.32, vx: 0, vz: 0 };
      this.scene.add(wm);
      this.shoeWindMeshes.push(wm);
    }

    // Vòng sóng nhỏ dưới sân khi tiếp đất sau cú nhảy đập cho giày thiên ổn định (Eclipsion Z3 / P9200 / Thunder Pro)
    this.shoeLandRings = [];
    const lRingGeo = new THREE.RingGeometry(0.16, 0.24, 24);
    for (let i = 0; i < 2; i++) {
      const lr = new THREE.Mesh(
        lRingGeo,
        new THREE.MeshBasicMaterial({
          color: 0xfde047, transparent: true, opacity: 0,
          side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
        })
      );
      lr.rotation.x = -Math.PI / 2;
      lr.position.y = 0.025;
      lr.visible = false;
      lr.userData = { life: 0, maxLife: 0.42, cooldown: 0 };
      this.scene.add(lr);
      this.shoeLandRings.push(lr);
    }

    // Ô/vòng phạm vi tiếp xúc cầu sắc nét kiểu radar thi đấu (BH xanh cyan, FH xanh ngọc, vòng với xa nét đứt hổ phách)
    this.reachZoneGrp = new THREE.Group();
    const rzTex = makeReachZoneTexture();
    const rzBaseMat = new THREE.MeshBasicMaterial({
      map: rzTex,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const rzDisc = new THREE.Mesh(new THREE.PlaneGeometry(3.32, 3.32), rzBaseMat);
    rzDisc.rotation.x = -Math.PI / 2;
    const rzPulse = new THREE.Mesh(
      new THREE.RingGeometry(1.16, 1.25, 48),
      new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    rzPulse.rotation.x = -Math.PI / 2;
    rzPulse.position.y = 0.002;
    const rzBackArc = new THREE.Mesh(
      new THREE.RingGeometry(1.22, 1.50, 28, 1, Math.PI * 0.56, Math.PI * 0.88),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    rzBackArc.rotation.x = -Math.PI / 2;
    rzBackArc.position.y = 0.003;
    const rzStretchRing = new THREE.Mesh(
      new THREE.RingGeometry(1.48, 1.59, 48),
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    rzStretchRing.rotation.x = -Math.PI / 2;
    rzStretchRing.position.y = 0.003;
    this.reachZoneGrp.add(rzDisc, rzPulse, rzBackArc, rzStretchRing);
    this.reachZoneGrp.position.y = 0.015;
    this.reachZoneGrp.visible = false;
    this.reachZoneGrp.userData = { rzDisc, rzPulse, rzBackArc, rzStretchRing };
    this.scene.add(this.reachZoneGrp);
  }

  applyKit(idx, kit, countryCode = 'VN') {
    const cc = String(countryCode || 'VN').toUpperCase();
    const code3 = getCountryCode3(cc);
    const nat = NATIONAL_KITS[cc] || NATIONAL_KITS.VN;
    if (idx === 0) this._player0Country = cc;
    const isSameCountryAway = idx === 1 && this._player0Country === cc;
    const shirtHex = isSameCountryAway ? 0xf8fafc : nat.shirt;
    const accentHex = isSameCountryAway ? nat.shirt : nat.accent;
    const shortsHex = isSameCountryAway ? nat.shorts : nat.shorts;
    const bandHex = isSameCountryAway ? nat.shirt : (nat.band || nat.accent);
    const cacheKey = `${shirtHex}-${accentHex}-${shortsHex}-${kit.skin}-${code3}-${cc}-${nat.pattern}`;
    if (this._lastKits[idx] === cacheKey) return;
    this._lastKits[idx] = cacheKey;
    const m = this.playerRigs[idx].userData.mats;
    m.shirtMat.color.setHex(shirtHex);
    m.accentMat.color.setHex(accentHex);
    m.shortMat.color.setHex(0xffffff);
    m.hairMat.color.setHex(kit.hair);
    m.bandMat.color.setHex(bandHex);
    if (m.shortMat) {
      const sk = `${shortsHex}-${accentHex}`;
      let st = this._shortsCache.get(sk);
      if (!st) {
        st = makeShortsTexture(shortsHex, accentHex);
        this._shortsCache.set(sk, st);
      }
      m.shortMat.map = st;
      m.shortMat.needsUpdate = true;
    }
    if (m.skinMat) {
      let skt = this._skinCache.get(kit.skin);
      if (!skt) {
        skt = makeSkinTexture(kit.skin);
        this._skinCache.set(kit.skin, skt);
      }
      m.skinMat.color.setHex(0xffffff);
      m.skinMat.map = skt;
      m.skinMat.needsUpdate = true;
    }
    if (m.jerseyMat) {
      const jk = `${shirtHex}-${accentHex}-${code3}-${cc}-${nat.pattern}`;
      let jt = this._jerseyCache.get(jk);
      if (!jt) {
        jt = makeJerseyTexture(shirtHex, accentHex, code3, cc, nat.pattern);
        this._jerseyCache.set(jk, jt);
      }
      m.jerseyMat.map = jt;
      m.jerseyMat.needsUpdate = true;
    }
    if (m.faceMat) {
      let ft = this._faceCache.get(kit.skin);
      if (!ft) {
        ft = makeFaceTexture(kit.skin);
        this._faceCache.set(kit.skin, ft);
      }
      m.faceMat.map = ft;
      m.faceMat.needsUpdate = true;
    }
  }

  applyEquipment(idx, racketId, shoeId) {
    const key = `${racketId || 'drivex12'}|${shoeId || 'pc65z4'}`;
    if (this._lastEquip[idx] === key) return;
    this._lastEquip[idx] = key;
    const m = this.playerRigs[idx]?.userData?.mats;
    if (!m) return;
    const rk = getRacket(racketId);
    const sh = getShoe(shoeId);
    if (m.racketMats && rk) {
      const rm = m.racketMats;
      rm.frameMatL.color.setHex(rk.frameL);
      rm.frameMatL.emissive.setHex(rk.frameL);
      rm.frameMatL.emissiveIntensity = 0.24;
      rm.frameMatR.color.setHex(rk.frameR);
      rm.frameMatR.emissive.setHex(rk.frameR);
      rm.frameMatR.emissiveIntensity = 0.24;
      rm.shaftMat.color.setHex(rk.shaft);
      rm.gripMat.color.setHex(rk.grip);
      rm.tJointMat.color.setHex(rk.accent);
    }
    if (m.swooshMat && rk) {
      const swCol = rk.vfx === 'power' ? 0xfb923c : rk.vfx === 'speed' ? 0x22d3ee : 0x5eead4;
      m.swooshMat.color.setHex(swCol);
    }
    if (sh) {
      if (m.shoeUpperMat) {
        m.shoeUpperMat.color.setHex(sh.upper);
        m.shoeUpperMat.emissive.setHex(sh.upper);
        m.shoeUpperMat.emissiveIntensity = sh.vfx === 'speed' ? 0.14 : 0.06;
      }
      if (m.shoeAccentMat) {
        m.shoeAccentMat.color.setHex(sh.accent);
        m.shoeAccentMat.emissive.setHex(sh.accent);
        m.shoeAccentMat.emissiveIntensity = 0.18;
      }
      if (m.shoeSoleMat) m.shoeSoleMat.color.setHex(sh.sole);
    }
  }

  startIntro() {
    this.introActive = true;
    this.introTime = 0;
    this.camPos.set(-16.4, 14.5, 15.3);
    this.camLook.set(0, 1.9, -2.2);
    this.camera.fov = 52;
    this.camera.updateProjectionMatrix();
    this.renderer.toneMappingExposure = 0.42;
  }

  skipIntro() {
    this.introActive = false;
    this.introTime = this.introDur;
    this.renderer.toneMappingExposure = 1.1;
    if (this.lampMat) this.lampMat.color.setHex(0xe0f2fe);
    for (let i = 0; i < this.volumetricCones.length; i++) {
      this.volumetricCones[i].material.opacity = 0.025;
    }
  }

  updateShoeVfx(game, dt) {
    if (!this.shoeWindMeshes || !this.shoeLandRings) return;
    // Cập nhật các vệt gió đang bay dưới gót giày speed
    for (let i = 0; i < this.shoeWindMeshes.length; i++) {
      const wm = this.shoeWindMeshes[i];
      const d = wm.userData;
      if (d.life <= 0) continue;
      d.life -= dt;
      if (d.life <= 0) {
        wm.visible = false;
        continue;
      }
      const r = d.life / d.maxLife;
      wm.position.x += d.vx * dt;
      wm.position.z += d.vz * dt;
      wm.material.opacity = r * 0.55;
      wm.scale.set(1 + (1 - r) * 0.5, 1 + (1 - r) * 0.7, 1);
    }
    this._windAcc += dt;
    const canSpawnWind = !game.replaying && !game.cutscene && this._windAcc >= 0.065;
    if (canSpawnWind) this._windAcc = 0;

    for (let i = 0; i < 2; i++) {
      const p = game.players[i];
      if (!p) continue;
      const sh = getShoe(p.shoeId);
      const speed = Math.hypot(p.vx || 0, p.vz || 0);
      if (canSpawnWind && sh && sh.vfx === 'speed' && p.onGround && speed > 3.55) {
        const wm = this.shoeWindMeshes[this._windCursor % this.shoeWindMeshes.length];
        this._windCursor++;
        wm.visible = true;
        wm.position.set(p.x + (Math.random() - 0.5) * 0.24, 0.04, p.z + (Math.random() - 0.5) * 0.18);
        wm.rotation.set(-Math.PI / 2, 0, Math.atan2(p.vx, p.vz));
        wm.material.color.setHex(sh.accent || 0x38bdf8);
        wm.material.opacity = 0.55;
        wm.scale.set(1, 1, 1);
        wm.userData.life = 0.30;
        wm.userData.maxLife = 0.30;
        wm.userData.vx = -p.vx * 0.25;
        wm.userData.vz = -p.vz * 0.25;
      }

      // Vòng sóng nhỏ khi tiếp đất sau cú nhảy đối với giày stability
      const lr = this.shoeLandRings[i];
      if (!lr) continue;
      if (lr.userData.cooldown > 0) lr.userData.cooldown -= dt;
      if (!game.replaying && !game.cutscene && sh && sh.vfx === 'stability' && (p.landT || 0) > 0.72 && lr.userData.cooldown <= 0) {
        lr.visible = true;
        lr.position.set(p.x, 0.025, p.z);
        lr.material.color.setHex(sh.accent || 0xfde047);
        lr.material.opacity = 0.78;
        lr.scale.setScalar(0.8);
        lr.userData.life = 0.42;
        lr.userData.maxLife = 0.42;
        lr.userData.cooldown = 0.48;
      }
      if (lr.userData.life > 0) {
        lr.userData.life -= dt;
        if (lr.userData.life <= 0) {
          lr.visible = false;
        } else {
          const r = lr.userData.life / lr.userData.maxLife;
          lr.scale.setScalar(0.8 + (1 - r) * 3.1);
          lr.material.opacity = r * 0.72;
        }
      }
    }
  }

  solveArmIK(rigHolder, u, sw, contact, launchDir, heightScale, ikW, faceW) {
    if (!contact || !Number.isFinite(contact.x) || !Number.isFinite(contact.y) || !Number.isFinite(contact.z)) return;
    if (ikW <= 0.001 && faceW <= 0.001) return;

    const L1 = 0.28 * heightScale;
    const L2 = 0.26 * heightScale;
    const L_HEAD = 0.54 * heightScale;
    const aimYaw = Number.isFinite(sw.aimYaw) ? clamp(sw.aimYaw, -0.95, 0.95) : 0;
    const shotKey = sw.shotKey || '';
    const fam = sw.fam || 'over';

    rigHolder.updateMatrixWorld(true);
    const shPos = u.rSh.getWorldPosition(this._vA);
    const toShX = contact.x - shPos.x;
    const toShY = contact.y - shPos.y;
    const toShZ = contact.z - shPos.z;
    const dTot = Math.hypot(toShX, toShY, toShZ);
    if (dTot < 0.05) return;
    const toShDir = this._vC.set(toShX / dTot, toShY / dTot, toShZ / dTot);

    // Trục +Z mặt vợt (pháp tuyến lưới) trùng khớp vector vận tốc rời vợt launchDir (hoặc aimYaw trước khi chạm cầu)
    const zAxis = this._vD;
    if (launchDir && Number.isFinite(launchDir.x) && Number.isFinite(launchDir.y) && Number.isFinite(launchDir.z)) {
      zAxis.set(launchDir.x, launchDir.y, launchDir.z);
      if (zAxis.lengthSq() > 1e-6) zAxis.normalize();
      else zAxis.set(0, 0, 1);
    } else {
      const impactUp = shotKey === 'clear' ? 0.5
        : shotKey === 'lift' ? 0.62
          : (shotKey === 'net' || shotKey === 'netCross') ? 0.32
            : (shotKey === 'smash' || shotKey === 'kill') ? -0.44
              : shotKey === 'drop' ? -0.08
                : 0.06;
      zAxis.set(Math.sin(aimYaw), impactUp, Math.cos(aimYaw)).normalize();
      u.root.getWorldQuaternion(this._qA);
      zAxis.applyQuaternion(this._qA);
    }

    // Trục +Y cán vợt vuông góc pháp tuyến zAxis và luôn hướng từ vai/cổ tay về phía quả cầu
    const yAxis = this._vE;
    const dotYZ = toShDir.dot(zAxis);
    yAxis.copy(toShDir).addScaledVector(zAxis, -dotYZ);
    if (yAxis.lengthSq() < 0.02) {
      const dUpZ = this._vUp.dot(zAxis);
      yAxis.copy(this._vUp).addScaledVector(zAxis, -dUpZ);
    }
    if (yAxis.lengthSq() < 1e-6) yAxis.set(0, 1, 0);
    else yAxis.normalize();

    // Trục +X khung vợt: X = Y × Z (hệ tọa độ tay phải, det = +1)
    const xAxis = this._vF.crossVectors(yAxis, zAxis);
    if (xAxis.lengthSq() < 1e-6) xAxis.set(1, 0, 0);
    else xAxis.normalize();
    yAxis.crossVectors(zAxis, xAxis).normalize();

    if (ikW > 0.001) {
      // Điểm cổ tay mục tiêu để tâm ngọt mặt vợt (0, 0.54, 0) chạm đúng (contact.x, y, z)
      const wristTgt = this._vG.set(
        contact.x - yAxis.x * L_HEAD,
        contact.y - yAxis.y * L_HEAD,
        contact.z - yAxis.z * L_HEAD
      );
      const toW = this._vB.copy(wristTgt).sub(shPos);
      const distW = toW.length();
      if (distW < 1e-4) toW.set(0, 0, 1);
      else toW.divideScalar(distW);
      const minReach = 0.14 * heightScale;
      const maxReach = L1 + L2 - 0.015 * heightScale;
      const distC = clamp(distW, minReach, maxReach);
      // Ghi đè wristTgt thành điểm cổ tay đã giới hạn theo chiều dài xương thực tế
      wristTgt.copy(shPos).addScaledVector(toW, distC);

      // Giải 2-bone IK bằng định lý cosin với vector cực khuỷu tay theo từng nhóm động tác
      const cosA = clamp((L1 * L1 + distC * distC - L2 * L2) / (2 * L1 * distC), -1, 1);
      const alpha = Math.acos(cosA);
      const pole = this._vPole;
      if (fam === 'over') pole.set(-0.38, 0.25, 0.88);
      else if (fam === 'forehand') pole.set(-0.88, -0.32, 0.34);
      else if (fam === 'backhand') pole.set(0.44, -0.32, 0.84);
      else pole.set(-0.22, -0.82, 0.52);

      u.torso.getWorldQuaternion(this._qB);
      pole.applyQuaternion(this._qB);
      const pDot = pole.dot(toW);
      pole.addScaledVector(toW, -pDot);
      if (pole.lengthSq() < 1e-6) pole.crossVectors(this._vUp, toW);
      if (pole.lengthSq() < 1e-6) pole.set(0, 0, 1);
      else pole.normalize();

      // Vector cánh tay trên mục tiêu trong hệ world -> đổi về local của torso
      const uaLocal = this._vB.copy(toW).multiplyScalar(Math.cos(alpha)).addScaledVector(pole, Math.sin(alpha)).normalize();
      this._qInv.copy(this._qB).invert();
      uaLocal.applyQuaternion(this._qInv).normalize();
      this._qA.setFromUnitVectors(this._vDown, uaLocal);
      u.rSh.quaternion.slerp(this._qA, ikW);
      u.rSh.updateMatrixWorld(true);

      // Hướng cẳng tay từ vị trí khuỷu thực tới wristTgt trong hệ local của rSh
      const elbPos = u.rElb.getWorldPosition(this._vA);
      const faLocal = this._vB.copy(wristTgt).sub(elbPos);
      if (faLocal.lengthSq() > 1e-6) {
        faLocal.normalize();
        u.rSh.getWorldQuaternion(this._qB);
        this._qInv.copy(this._qB).invert();
        faLocal.applyQuaternion(this._qInv).normalize();
        this._qA.setFromUnitVectors(this._vDown, faLocal);
        u.rElb.quaternion.slerp(this._qA, ikW);
        u.rElb.updateMatrixWorld(true);
      }
    }

    // Xoay vợt để mặt lưới hướng chuẩn xác theo zAxis (launchDir) và cán vợt theo yAxis
    const rBlend = Math.max(ikW, faceW);
    if (rBlend > 0.001) {
      this._mBasis.makeBasis(xAxis, yAxis, zAxis);
      this._qC.setFromRotationMatrix(this._mBasis);
      u.rElb.getWorldQuaternion(this._qB);
      this._qA.copy(this._qB).invert().multiply(this._qC);
      u.racket.quaternion.slerp(this._qA, rBlend);
    }
  }

  animatePlayerRig(rigHolder, state, dirZ, stamina, isHumanServeTarget, heightScale = 1.0, shuttlePos = null) {
    const u = rigHolder.userData;
    const sx = Number.isFinite(state.x) ? state.x : 0;
    const sy = Number.isFinite(state.y) ? state.y : 0;
    const sz = Number.isFinite(state.z) ? state.z : 0;
    const svx = Number.isFinite(state.vx) ? state.vx : 0;
    const svz = Number.isFinite(state.vz) ? state.vz : 0;
    const sGait = Number.isFinite(state.gait) ? state.gait : 0;
    const sLunge = Number.isFinite(state.lunge) ? clamp(state.lunge, 0, 1.15) : 0;
    const sLean = Number.isFinite(state.facingLean) ? state.facingLean : 0;
    const sLand = Number.isFinite(state.landT) ? clamp(state.landT, 0, 1) : 0;
    const sSplit = Number.isFinite(state.splitT) ? clamp(state.splitT, 0, 1) : 0;
    const rightX = -dirZ;
    rigHolder.position.set(sx, 0, sz);
    if (Math.abs(u.root.scale.y - heightScale) > 0.005) {
      u.root.scale.setScalar(heightScale);
    }

    // Phân loại bộ chân 6 góc sân BWF: chasse ngang / lùi xoay hông / lao lưới / bay nhảy
    const mv = clamp(Math.hypot(svx, svz) / 4.5, 0, 1);
    const isChasse = state.onGround && sLunge <= 0.08 && mv > 0.12 && Math.abs(svx) > Math.abs(svz) * 1.15;
    const isRetreat = state.onGround && sLunge <= 0.08 && mv > 0.15 && (svz * dirZ) < -0.55;
    const baseYaw = dirZ < 0 ? Math.PI : 0;
    const retreatPivot = isRetreat ? -0.55 : 0; // Lùi sau xoay ngang vai về phía tay thuận để đón cầu trên đầu
    const chasseYaw = isChasse ? -sLean * 0.35 : -sLean * 0.55;

    const splitHop = sSplit > 0 ? Math.sin(sSplit * Math.PI) * 0.075 : 0;
    const splitDip = sSplit > 0 ? (1 - sSplit) * sSplit * 0.14 : 0;
    const landDip = sLand > 0 ? Math.sin(sLand * Math.PI) * 0.16 : 0;

    u.root.position.y = sy + (state.onGround ? splitHop : 0);
    u.root.rotation.y = baseYaw + chasseYaw + retreatPivot;
    u.root.rotation.z = sLean * 0.18;

    // Tư thế thủ thấp chuẩn pro: bàn chân sát thảm khi đứng, hạ thấp trọng tâm khi split/lunge/hạ cánh
    const readySquat = 0.025;
    const bob = state.onGround
      ? -readySquat + Math.sin(this.time * 5.8) * 0.012 * (1 - mv) - Math.abs(Math.sin(sGait)) * (isChasse ? 0.055 : 0.042) * mv - sLunge * 0.31 - splitDip - landDip
      : 0.05;
    u.body.position.y = 0.895 + bob;
    let pelvisY = 0;
    let chestY = 0;
    u.torso.rotation.x = 0.22 + mv * 0.16 + sLunge * 0.46 + landDip * 0.52;

    const sw = state.sw || { active: false };
    const aimYaw = Number.isFinite(sw.aimYaw) ? clamp(sw.aimYaw, -0.95, 0.95) : 0;
    const shotKey = sw.shotKey || '';
    const jumpKind = sw.jumpKind || 'scissor';

    let rShX = -0.92, rShZ = 0.32, rElbX = -1.05, rElbY = 0;
    let rkX = -0.22, rkY = 0, rkZ = 0;
    let lShX = -0.48, lShZ = -0.46, lElbX = -0.62;
    let rAnkX = 0, rAnkZ = 0, lAnkX = 0, lAnkZ = 0;
    let swooOp = 0;
    let ikW = 0;
    let faceW = 0;

    // Chân giải phẫu đúng bên: legR (-X cùng bên tay vợt -> dang ngoài là âm -Z), legL (+X -> dang ngoài là dương +Z)
    const wideBase = 0.11 + sSplit * 0.11;
    let rHipZ = -wideBase;
    let lHipZ = wideBase;

    if (!state.onGround) {
      if (sw.active && sw.fam === 'over' && jumpKind === 'scissor') {
        // Đá kéo trên không (Scissor Kick) khi nhảy lùi/di chuyển
        if (sw.phase === 'wind') {
          const e = easeOutQ(sw.u);
          u.legR.hip.rotation.x = lerp(-0.1, 0.28, e);
          u.legR.knee.rotation.x = lerp(0.65, 1.25, e);
          u.legL.hip.rotation.x = lerp(-0.1, -0.28, e);
          u.legL.knee.rotation.x = lerp(0.6, 1.15, e);
          rAnkX = 0.58; lAnkX = 0.52;
        } else if (sw.phase === 'strike') {
          const e = easeInQ(sw.u);
          u.legR.hip.rotation.x = lerp(0.28, -0.72, e);
          u.legR.knee.rotation.x = lerp(1.25, 0.3, e);
          u.legL.hip.rotation.x = lerp(-0.28, 0.62, e);
          u.legL.knee.rotation.x = lerp(1.15, 0.26, e);
          rAnkX = 0.35; lAnkX = 0.65;
        } else {
          u.legR.hip.rotation.x = -0.42; u.legR.knee.rotation.x = 0.72;
          u.legL.hip.rotation.x = 0.36; u.legL.knee.rotation.x = 0.58;
          rAnkX = 0.42; lAnkX = 0.48;
        }
      } else {
        // China Jump / Jump-prep trên không: gập gối & duỗi mũi chân hướng xuống
        const tuck = sw.active && sw.phase === 'wind' ? easeOutQ(sw.u) : 0.48;
        u.legR.hip.rotation.x = -0.28 - tuck * 0.22;
        u.legR.knee.rotation.x = 0.78 + tuck * 0.52;
        u.legL.hip.rotation.x = -0.28 - tuck * 0.22;
        u.legL.knee.rotation.x = 0.78 + tuck * 0.52;
        rAnkX = 0.55;
        lAnkX = 0.55;
      }
      rHipZ = -0.15; lHipZ = 0.15;

      // Tư thế bật nhảy đón cầu (jump-prep) ngay cả trước khi vung vợt
      if (!sw.active) {
        u.torso.rotation.x = -0.16;
        pelvisY = -0.2;
        chestY = -0.24;
        rShX = -2.42; rShZ = 0.62; rElbX = -1.18; rElbY = -0.28;
        rkX = -0.45; rkY = -0.82;
        const shUp = shuttlePos && Number.isFinite(shuttlePos.y)
          ? clamp(-1.82 - (shuttlePos.y - 2.0) * 0.28, -2.55, -1.25)
          : -1.95;
        lShX = shUp; lShZ = -0.36; lElbX = -0.22;
      }
    } else if (sLunge > 0.08) {
      // Lao lưới chân thuận (racket leg = legR) gập sâu về trước, chân trái duỗi thẳng kéo mũi giày
      const lc = clamp(sLunge, 0, 1);
      u.legR.hip.rotation.x = -1.04 * sLunge - 0.14;
      u.legR.knee.rotation.x = 0.96 * sLunge + 0.18;
      u.legL.hip.rotation.x = 0.8 * sLunge;
      u.legL.knee.rotation.x = Math.max(0.14, 0.28 - 0.12 * sLunge);
      rAnkX = -0.22 * lc;
      lAnkX = 0.68 * lc;
      lAnkZ = 0.28 * lc;
      rHipZ = -0.14; lHipZ = 0.18;
      // Tay trái duỗi thẳng ra sau làm đối trọng giữ thăng bằng
      lShX = lerp(lShX, 0.92, lc);
      lShZ = lerp(lShZ, -0.62, lc);
      lElbX = lerp(lElbX, -0.16, lc);
    } else if (isChasse) {
      // Bước trượt ngang Chasse: hai chân mở - khép nhịp nhàng không bắt chéo
      const ch = (Math.sin(sGait * 1.15) * 0.5 + 0.5) * mv;
      rHipZ = -(0.12 + ch * 0.34);
      lHipZ = 0.12 + ch * 0.34;
      u.legR.hip.rotation.x = -0.32 - landDip * 0.4;
      u.legR.knee.rotation.x = 0.48 + ch * 0.18 + landDip * 0.9;
      u.legL.hip.rotation.x = -0.32 - landDip * 0.4;
      u.legL.knee.rotation.x = 0.48 + ch * 0.18 + landDip * 0.9;
      rAnkX = 0.14 * ch;
      lAnkX = 0.14 * ch;
    } else if (mv > 0.08) {
      const s = Math.sin(sGait) * mv * (isRetreat ? 0.62 : 0.74);
      u.legR.hip.rotation.x = s - 0.24 - landDip * 0.6;
      u.legR.knee.rotation.x = Math.max(0.32, -s * 0.72 + 0.44 + landDip * 1.1);
      u.legL.hip.rotation.x = -s - 0.24 - landDip * 0.6;
      u.legL.knee.rotation.x = Math.max(0.32, s * 0.72 + 0.44 + landDip * 1.1);
      // Đạp mũi chân (plantarflexion) ở chân sau khi đẩy bước
      rAnkX = clamp(Math.sin(sGait) * 0.38 * mv, -0.18, 0.38);
      lAnkX = clamp(-Math.sin(sGait) * 0.38 * mv, -0.18, 0.38);
    } else {
      const kneeBase = 0.34 + splitDip * 1.8 + landDip * 1.6;
      u.legR.hip.rotation.x = -kneeBase * 0.62;
      u.legR.knee.rotation.x = kneeBase;
      u.legL.hip.rotation.x = -kneeBase * 0.62;
      u.legL.knee.rotation.x = kneeBase;
      rAnkX = 0.28 * sSplit;
      lAnkX = 0.28 * sSplit;
    }
    u.legR.hip.rotation.z = rHipZ;
    u.legL.hip.rotation.z = lHipZ;
    u.legR.ankle.rotation.set(rAnkX, 0, rAnkZ);
    u.legL.ankle.rotation.set(lAnkX, 0, lAnkZ);

    // Chuỗi động lực học hông xoay dẫn trước vai (kinetic chain: -Y rút vai phải ra sau, +Y quất vai phải về trước)
    if (sw.active) {
      const { fam, phase, u: p } = sw;
      if (fam === 'over') {
        const isJump = !state.onGround;
        const isDrop = shotKey === 'drop';
        const isClear = shotKey === 'clear';
        const impactPitch = isClear ? -0.16 : isDrop ? 0.12 : 0.48;
        const sliceRoll = isDrop ? (aimYaw >= 0 ? 0.34 : -0.34) : 0;
        if (phase === 'wind') {
          const e = easeOutQ(p);
          rShX = lerp(-0.92, isJump ? -3.02 : -2.88, e);
          rShZ = lerp(0.32, 0.68, e);
          rElbX = lerp(-1.05, -1.25, e);
          rElbY = lerp(0, -0.35, e);
          rkY = lerp(0, -1.1 + aimYaw * 0.2, e);
          rkX = lerp(-0.22, -0.58, e);
          lShX = lerp(-0.48, isJump ? -2.25 : -1.85, e);
          lShZ = lerp(-0.46, -0.58, e);
          lElbX = lerp(-0.62, -0.15, e);
          pelvisY = lerp(0, (isJump ? -0.30 : -0.24) + aimYaw * 0.12, e);
          chestY = lerp(0, (isJump ? -0.44 : -0.36) + aimYaw * 0.12, e);
          u.torso.rotation.x -= (isJump ? 0.28 : 0.2) * e;
          ikW = 0.32 * easeInQ(p);
        } else if (phase === 'strike') {
          const e = easeInQ(p);
          const eHip = easeOutQ(p); // Hông quay mở trước vai!
          rShX = lerp(isJump ? -3.02 : -2.88, -1.35, e);
          rShZ = lerp(0.68, 0.08 - aimYaw * 0.25, e);
          rElbX = lerp(-1.25, -0.06, e);
          rElbY = lerp(-0.35, 0.35 + aimYaw * 0.35, e);
          rkY = lerp(-1.1, aimYaw * 0.95, e);
          rkX = lerp(-0.58, impactPitch, e);
          rkZ = lerp(0, sliceRoll, e);
          lShX = lerp(isJump ? -2.25 : -1.85, 0.35, e);
          lShZ = lerp(-0.58, -0.22, e);
          lElbX = lerp(-0.15, -0.95, e);
          pelvisY = lerp((isJump ? -0.30 : -0.24), (isJump ? 0.28 : 0.22) + aimYaw * 0.22, eHip);
          chestY = lerp((isJump ? -0.44 : -0.36), (isJump ? 0.24 : 0.18) + aimYaw * 0.2, e);
          u.torso.rotation.x += (isJump ? 0.42 : 0.26) * e;
          swooOp = isJump ? 0.68 : (isDrop ? 0.26 : 0.52);
          ikW = lerp(0.32, 1.0, eHip);
          faceW = sw.launchDir ? eHip : 0;
        } else if (phase === 'follow') {
          const e = easeOutC(p);
          rShX = lerp(-1.35, -0.28, e);
          rShZ = lerp(0.08 - aimYaw * 0.25, -0.52, e);
          rElbX = lerp(-0.06, -0.78, e);
          rElbY = lerp(0.35 + aimYaw * 0.35, 0.12, e);
          rkY = lerp(aimYaw * 0.95, aimYaw * 0.3, e);
          rkX = lerp(impactPitch, 0.14, e);
          rkZ = lerp(sliceRoll, 0, e);
          lShX = lerp(0.35, -0.15, e);
          pelvisY = lerp((isJump ? 0.28 : 0.22) + aimYaw * 0.22, 0.08, e);
          chestY = lerp((isJump ? 0.24 : 0.18) + aimYaw * 0.2, 0.05, e);
          swooOp = (isJump ? 0.44 : (isDrop ? 0.14 : 0.34)) * (1 - e);
          ikW = p < 0.28 ? 1.0 - p * 0.9 : Math.max(0, (1 - p) * 0.72);
          faceW = sw.launchDir ? (p < 0.35 ? 1.0 : Math.max(0, 1 - (p - 0.35) / 0.65)) : 0;
        } else {
          const e = easeInOut(p);
          rShX = lerp(-0.28, -0.92, e);
          rShZ = lerp(-0.52, 0.32, e);
          rElbX = lerp(-0.78, -1.05, e);
          rkX = lerp(0.14, -0.22, e);
          rkY = lerp(aimYaw * 0.3, 0, e);
          pelvisY = lerp(0.08, 0, e);
          chestY = lerp(0.05, 0, e);
        }
      } else if (fam === 'backOver') {
        // Đánh trái tay trên đầu (High Backhand / Backhand Smash / Clear): quay lưng dẫn khuỷu + xoay ngửa cẳng tay
        const isSmash = shotKey === 'smash';
        const isDrop = shotKey === 'drop';
        if (phase === 'wind') {
          const e = easeOutQ(p);
          rShX = lerp(-0.92, -1.85, e);
          rShZ = lerp(0.32, -0.92, e);
          rElbX = lerp(-1.05, -1.32, e);
          rElbY = lerp(0, 0.55, e);
          rkY = lerp(0, 1.18, e);
          rkX = lerp(-0.22, -0.52, e);
          lShX = lerp(-0.48, 0.25, e);
          lShZ = lerp(-0.46, -0.78, e);
          pelvisY = lerp(0, 0.44, e);
          chestY = lerp(0, 0.68, e);
          u.torso.rotation.x += 0.14 * e;
          ikW = 0.30 * easeInQ(p);
        } else if (phase === 'strike') {
          const e = easeInQ(p);
          const eHip = easeOutQ(p);
          rShX = lerp(-1.85, -2.28, e);
          rShZ = lerp(-0.92, 0.36, e);
          rElbX = lerp(-1.32, -0.10, e);
          rElbY = lerp(0.55, -0.58 + aimYaw * 0.3, e);
          rkY = lerp(1.18, -0.25 + aimYaw * 0.85, e);
          rkX = lerp(-0.52, isSmash ? 0.38 : isDrop ? 0.08 : -0.12, e);
          lShX = lerp(0.25, 0.72, e);
          pelvisY = lerp(0.44, -0.24, eHip);
          chestY = lerp(0.68, -0.12, eHip);
          swooOp = isSmash ? 0.56 : 0.36;
          ikW = lerp(0.30, 1.0, eHip);
          faceW = sw.launchDir ? eHip : 0;
        } else if (phase === 'follow') {
          const e = easeOutC(p);
          rShX = lerp(-2.28, -1.05, e);
          rShZ = lerp(0.36, 0.58, e);
          rElbX = lerp(-0.10, -0.78, e);
          rElbY = lerp(-0.58, -0.15, e);
          rkX = lerp(isSmash ? 0.38 : 0.0, -0.18, e);
          pelvisY = lerp(-0.24, 0, e);
          chestY = lerp(-0.12, 0, e);
          swooOp = 0.24 * (1 - e);
          ikW = p < 0.28 ? 1.0 - p * 0.9 : Math.max(0, (1 - p) * 0.65);
          faceW = sw.launchDir ? (p < 0.35 ? 1.0 : Math.max(0, 1 - (p - 0.35) / 0.65)) : 0;
        } else {
          const e = easeInOut(p);
          rShX = lerp(-1.05, -0.92, e);
          rShZ = lerp(0.58, 0.32, e);
          rElbX = lerp(-0.78, -1.05, e);
          rkY = lerp(aimYaw * 0.3, 0, e);
        }
      } else if (fam === 'forehand') {
        if (phase === 'wind') {
          const e = easeOutQ(p);
          rShX = lerp(-0.75, -0.35, e); rShZ = lerp(0.32, 1.48, e); rElbX = lerp(-0.9, -0.32, e);
          rElbY = lerp(0, -0.32, e); rkY = lerp(0, -0.88, e); rkX = -0.05;
          lShX = lerp(-0.48, -1.12, e); lShZ = lerp(-0.46, -0.68, e);
          pelvisY = (-0.24 + aimYaw * 0.1) * e;
          chestY = (-0.36 + aimYaw * 0.1) * e;
          ikW = 0.3 * easeInQ(p);
        } else if (phase === 'strike') {
          const e = easeInQ(p);
          const eHip = easeOutQ(p);
          rShX = lerp(-0.35, -1.42, e); rShZ = lerp(1.48, 0.24 - aimYaw * 0.3, e); rElbX = -0.08;
          rElbY = lerp(-0.32, 0.32 + aimYaw * 0.35, e);
          rkY = lerp(-0.88, aimYaw * 0.95, e); rkX = shotKey === 'kill' ? 0.36 : -0.05;
          lShX = lerp(-1.12, 0.22, e);
          pelvisY = lerp(-0.24, 0.24 + aimYaw * 0.22, eHip);
          chestY = lerp(-0.36, 0.20 + aimYaw * 0.18, e);
          swooOp = 0.5;
          ikW = lerp(0.3, 1.0, eHip);
          faceW = sw.launchDir ? eHip : 0;
        } else {
          const e = easeOutC(p);
          rShX = lerp(-1.42, -0.92, e); rShZ = lerp(0.24, 0.32, e); rElbX = lerp(-0.08, -1.05, e);
          rkY = lerp(aimYaw * 0.95, 0, e);
          pelvisY = lerp(0.24 + aimYaw * 0.22, 0, e);
          chestY = lerp(0.20 + aimYaw * 0.18, 0, e);
          swooOp = phase === 'follow' ? 0.26 * (1 - e) : 0;
          if (phase === 'follow') {
            ikW = p < 0.28 ? 1.0 - p * 0.9 : Math.max(0, (1 - p) * 0.65);
            faceW = sw.launchDir ? (p < 0.35 ? 1.0 : Math.max(0, 1 - (p - 0.35) / 0.65)) : 0;
          }
        }
      } else if (fam === 'backhand') {
        if (phase === 'wind') {
          const e = easeOutQ(p);
          rShX = lerp(-0.92, -1.45, e); rShZ = lerp(0.32, -1.08, e); rElbX = lerp(-1.05, -1.18, e);
          rElbY = lerp(0, 0.45, e); rkY = lerp(0, 1.15, e); rkX = lerp(-0.22, -0.42, e);
          lShX = lerp(-0.48, 0.42, e); lShZ = lerp(-0.46, -0.62, e);
          pelvisY = (0.32 + aimYaw * 0.1) * e;
          chestY = (0.48 + aimYaw * 0.1) * e;
          ikW = 0.28 * easeInQ(p);
        } else if (phase === 'strike') {
          const e = easeInQ(p);
          const eHip = easeOutQ(p);
          rShX = -1.45; rShZ = lerp(-1.08, 0.72 + aimYaw * 0.2, e); rElbX = lerp(-1.18, -0.06, e);
          rElbY = lerp(0.45, -0.4 + aimYaw * 0.35, e);
          rkY = lerp(1.15, aimYaw * 0.95, e); rkX = lerp(-0.42, shotKey === 'kill' ? 0.35 : 0.08, e);
          lShX = lerp(0.42, 0.65, e);
          pelvisY = lerp(0.32, -0.18 + aimYaw * 0.18, eHip);
          chestY = lerp(0.48, -0.16 + aimYaw * 0.18, e);
          swooOp = 0.5;
          ikW = lerp(0.28, 1.0, eHip);
          faceW = sw.launchDir ? eHip : 0;
        } else {
          const e = easeOutC(p);
          rShX = lerp(-1.45, -0.92, e); rShZ = lerp(0.72, 0.32, e); rElbX = lerp(-0.06, -1.05, e);
          rkX = lerp(0.08, -0.22, e); rkY = lerp(aimYaw * 0.95, 0, e);
          pelvisY = lerp(-0.18 + aimYaw * 0.18, 0, e);
          chestY = lerp(-0.16 + aimYaw * 0.18, 0, e);
          swooOp = phase === 'follow' ? 0.24 * (1 - e) : 0;
          if (phase === 'follow') {
            ikW = p < 0.28 ? 1.0 - p * 0.9 : Math.max(0, (1 - p) * 0.65);
            faceW = sw.launchDir ? (p < 0.35 ? 1.0 : Math.max(0, 1 - (p - 0.35) / 0.65)) : 0;
          }
        }
      } else {
        // under (giao cầu / nâng cầu / bỏ lưới & kéo lưới xoáy ngửa mặt vợt)
        const isNet = shotKey === 'net' || shotKey === 'netCross';
        const isBH = !!sw.backhand;
        const farLean = sw.farStretch ? 0.14 : 0;
        const netPitch = isNet ? -0.68 : -0.45;
        const netBrush = shotKey === 'netCross' ? (aimYaw >= 0 ? -0.42 : 0.42) : (isNet ? 0.14 : 0);
        if (phase === 'wind') {
          const e = easeOutQ(p);
          rShX = lerp(-0.62, isNet ? -0.32 : 0.52, e);
          rShZ = isBH ? lerp(0.32, -0.48, e) : rShZ;
          rElbX = isBH ? -0.48 : -0.22;
          rkX = lerp(-0.22, netPitch, e);
          rkY = lerp(0, isBH ? 0.72 : -aimYaw * 0.45, e);
          pelvisY = (isBH ? 0.18 : -0.14) * e;
          chestY = (isBH ? 0.24 : -0.16) * e;
          u.torso.rotation.x += farLean * e;
          ikW = 0.28 * easeInQ(p);
        } else if (phase === 'strike') {
          const e = easeInQ(p);
          const eHip = easeOutQ(p);
          rShX = lerp(isNet ? -0.32 : 0.52, isNet ? -1.18 : -1.32, e);
          rShZ = isBH ? lerp(-0.48, 0.18, e) : rShZ;
          rElbX = isBH ? lerp(-0.48, -0.12, e) : -0.18;
          rkX = netPitch;
          rkY = lerp(isBH ? 0.72 : -aimYaw * 0.45, (isBH ? -0.22 : 0) + aimYaw * 0.95, e);
          rkZ = lerp(0, netBrush, e);
          pelvisY = lerp(isBH ? 0.18 : -0.14, (isBH ? -0.10 : 0.12) + aimYaw * 0.16, eHip);
          chestY = lerp(isBH ? 0.24 : -0.16, (isBH ? -0.06 : 0.08) + aimYaw * 0.16, eHip);
          u.torso.rotation.x += farLean;
          swooOp = isNet ? 0.2 : 0.32;
          ikW = lerp(0.28, 1.0, eHip);
          faceW = sw.launchDir ? eHip : 0;
        } else if (phase === 'follow') {
          const e = easeOutC(p);
          rShX = lerp(-1.22, -1.04, e); rElbX = -0.45;
          rkY = lerp(aimYaw * 0.95, aimYaw * 0.25, e); rkZ = lerp(netBrush, 0, e);
          pelvisY = lerp(0.12 + aimYaw * 0.16, 0, e);
          chestY = lerp(0.08 + aimYaw * 0.16, 0, e);
          swooOp = 0.14 * (1 - e);
          ikW = p < 0.28 ? 1.0 - p * 0.9 : Math.max(0, (1 - p) * 0.6);
          faceW = sw.launchDir ? (p < 0.35 ? 1.0 : Math.max(0, 1 - (p - 0.35) / 0.65)) : 0;
        } else {
          const e = easeInOut(p);
          rShX = lerp(-1.04, -0.92, e); rElbX = -1.05; rkY = lerp(aimYaw * 0.25, 0, e);
        }
      }
    }

    u.pelvis.rotation.y = pelvisY;
    u.torso.rotation.y = chestY;
    u.rSh.rotation.set(rShX, 0, -rShZ);
    u.rElb.rotation.set(rElbX, rElbY, 0);
    u.racket.rotation.set(rkX + Math.PI / 2, rkY, rkZ);
    u.lSh.rotation.set(lShX, 0, -lShZ);
    u.lElb.rotation.x = lElbX;

    // Áp dụng 2-bone IK tay vợt & căn chỉnh pháp tuyến mặt vợt theo đúng hướng cầu rời vợt
    if (sw.active && sw.contact && (ikW > 0.001 || faceW > 0.001)) {
      this.solveArmIK(rigHolder, u, sw, sw.contact, sw.launchDir, heightScale, ikW, faceW);
    }

    // Đầu luôn dõi theo quả cầu 3D (dynamic head-to-shuttle tracking)
    if (shuttlePos && Number.isFinite(shuttlePos.y)) {
      const dsX = (shuttlePos.x - sx) * rightX;
      const dsZ = (shuttlePos.z - sz) * dirZ;
      const dsH = Math.hypot(dsX, dsZ);
      const dy = shuttlePos.y - (sy + 1.55 * heightScale);
      const hPitch = clamp(-Math.atan2(dy, Math.max(0.8, dsH)), -0.38, 0.15);
      const hYaw = clamp(Math.atan2(dsX, Math.max(1.0, dsZ)) * 0.55, -0.35, 0.35);
      u.headGrp.rotation.x = hPitch;
      u.headGrp.rotation.y = hYaw;
    } else {
      u.headGrp.rotation.set(0, 0, 0);
    }

    u.swoosh.material.opacity = swooOp;

    // Bóng đổ co giãn theo độ cao nhảy
    const bs = 1 / (1 + state.y * 0.7);
    u.blob.scale.setScalar(bs);
    u.blob.material.opacity = 0.36 * bs;

    // Thanh thể lực
    const sf = clamp(stamina / 100, 0.08, 1);
    u.stamFill.scale.x = sf;
    u.stamFill.position.x = -(1 - sf) * 0.31;
    u.stamFill.material.color.setHex(sf > 0.5 ? 0x4ade80 : sf > 0.25 ? 0xfacc15 : 0xf87171);
    u.stamBg.visible = !isHumanServeTarget;
  }

  updateCutsceneVisuals(game) {
    const cs = game.cutscene;
    if (!cs) {
      if (this.moppers) { this.moppers[0].visible = false; this.moppers[1].visible = false; }
      if (this.mopSheen) this.mopSheen.visible = false;
      if (this.handoffShuttle) this.handoffShuttle.visible = false;
      if (this.tubeGlow) this.tubeGlow.visible = false;
      if (this.racketSpark) this.racketSpark.visible = false;
      if (this.umpireHead) this.umpireHead.rotation.x = 0;
      if (this.shuttleRig) this.shuttleRig.visible = true;
      if (this.shShadow) this.shShadow.visible = true;
      return;
    }
    const u = clamp(cs.t / Math.max(0.01, cs.dur), 0, 1);
    if (cs.type === 'mop') {
      this.handoffShuttle.visible = false;
      this.tubeGlow.visible = false;
      this.shuttleRig.visible = true;
      this.shShadow.visible = true;
      this.mopSheen.visible = true;

      const zx = Number.isFinite(cs.zoneX) ? cs.zoneX : 0;
      const zz = Number.isFinite(cs.zoneZ) ? cs.zoneZ : 1.6;
      const passPos = [
        { side: -1, homeX: -4.45, workX0: clamp(zx - 1.35, -2.1, 0.4), workX1: clamp(zx + 0.55, -0.4, 2.0), z: clamp(zz - 0.55, -2.6, 2.6) },
        { side: 1, homeX: 4.45, workX0: clamp(zx + 1.35, -0.4, 2.1), workX1: clamp(zx - 0.55, -2.0, 0.4), z: clamp(zz + 0.65, -2.6, 2.6) },
      ];
      let sweepGlow = 0;
      for (let i = 0; i < 2; i++) {
        const m = this.moppers[i];
        const cfg = passPos[i];
        m.visible = true;
        let mx = cfg.homeX;
        let mz = cfg.z;
        let yaw = cfg.side < 0 ? Math.PI / 2 : -Math.PI / 2;
        let stride = 0;
        if (u < 0.22) {
          const e = easeOutQ(u / 0.22);
          mx = lerp(cfg.homeX, cfg.workX0, e);
          yaw = cfg.side < 0 ? Math.PI / 2 : -Math.PI / 2;
          stride = Math.sin(u * 48 + i * Math.PI) * 0.62;
          m.userData.torso.rotation.x = 0.28;
          m.userData.mop.position.z = 0;
        } else if (u <= 0.78) {
          const w = (u - 0.22) / 0.56;
          const wave = Math.sin(w * Math.PI * 3);
          const sweep = 0.5 - 0.5 * Math.cos(w * Math.PI * 2);
          mx = lerp(cfg.workX0, cfg.workX1, sweep);
          mz = cfg.z + wave * 0.36;
          yaw = (cfg.side < 0 ? Math.PI / 2 : -Math.PI / 2) + (w > 0.5 ? Math.PI : 0) + wave * 0.22;
          stride = Math.sin(w * 26 + i) * 0.30;
          const push = Math.sin(w * Math.PI * 6) * 0.04;
          m.userData.torso.rotation.x = 0.30 + push * 1.4;
          m.userData.mop.position.z = push * 0.4;
          sweepGlow = 0.26 * Math.sin(w * Math.PI);
        } else {
          const e = easeInOut((u - 0.78) / 0.22);
          mx = lerp(cfg.workX0, cfg.homeX, e);
          yaw = cfg.side < 0 ? -Math.PI / 2 : Math.PI / 2;
          stride = Math.sin(u * 48 + i * Math.PI) * 0.62;
          m.userData.torso.rotation.x = 0.28;
          m.userData.mop.position.z = 0;
        }
        m.position.set(mx, 0, mz);
        m.rotation.y = yaw;
        m.userData.body.position.y = 0.87 - Math.abs(stride) * 0.03;
        m.userData.legR.hip.rotation.x = stride;
        m.userData.legR.knee.rotation.x = Math.max(0.12, -stride * 0.6 + 0.16);
        m.userData.legL.hip.rotation.x = -stride;
        m.userData.legL.knee.rotation.x = Math.max(0.12, stride * 0.6 + 0.16);
      }
      this.mopSheen.position.set(zx, 0.015, zz);
      this.mopSheen.scale.set(1.25 + u * 0.5, 0.85 + Math.sin(u * Math.PI) * 0.35, 1);
      this.mopSheen.material.opacity = sweepGlow;
    } else if (cs.type === 'shuttle') {
      this.moppers[0].visible = false;
      this.moppers[1].visible = false;
      this.mopSheen.visible = false;
      this.shuttleRig.visible = false;
      this.shShadow.visible = false;
      this.handoffShuttle.visible = true;
      this.tubeGlow.visible = true;

      const srv = game.players[cs.serverSide] || game.server || game.players[0];
      const tx = srv.x - srv.rightX * 0.28;
      const ty = srv.y + 1.18 * (srv.heightScale || 1);
      const tz = srv.z + srv.dirZ * 0.36;
      const leftNow = game.shuttlesLeft ?? 12;
      const ox = -3.95;
      const oz = leftNow >= 6 ? 0.95 : 1.75;
      const slotInTube = leftNow >= 6 ? Math.min(5, leftNow - 6) : Math.min(5, leftNow);
      const oy = 1.15 + slotInTube * 0.076;
      this.tubeGlow.position.set(ox, 1.62, oz);

      let sx = ox, sy = oy, sz = oz;
      if (u < 0.30) {
        const e = easeOutC(u / 0.30);
        sy = lerp(oy, 1.72, e);
        this.tubeGlow.material.opacity = 0.45 + 0.35 * Math.sin(this.time * 14);
        this.tubeGlow.scale.setScalar(1.0 + e * 0.45);
        this.handoffShuttle.rotation.set(0, this.time * 4, 0);
      } else if (u <= 0.78) {
        const w = (u - 0.30) / 0.48;
        sx = lerp(ox, tx, w);
        sz = lerp(oz, tz, w);
        sy = lerp(1.72, ty, w) + Math.sin(w * Math.PI) * 0.92;
        this.tubeGlow.material.opacity = 0.35 * (1 - w);
        this.handoffShuttle.rotation.set(Math.PI * 0.45 * w, this.time * 6, 0);
      } else {
        const w = (u - 0.78) / 0.22;
        sx = tx; sz = tz;
        sy = ty + Math.abs(Math.sin(w * Math.PI * 2)) * 0.14 * (1 - w);
        this.tubeGlow.material.opacity = 0;
        this.handoffShuttle.rotation.set(Math.PI, 0, 0);
      }
      this.handoffShuttle.position.set(sx, sy, sz);
    } else if (cs.type === 'prematch') {
      this.moppers[0].visible = false;
      this.moppers[1].visible = false;
      this.mopSheen.visible = false;
      this.handoffShuttle.visible = false;
      this.tubeGlow.visible = false;
      this.shuttleRig.visible = false;
      this.shShadow.visible = false;

      let sparkAmt = 0;
      for (let i = 0; i < 2; i++) {
        const rig = this.playerRigs[i];
        const ru = rig.userData;
        const p = game.players[i];
        const hs = p.heightScale || 1;
        const baseZSign = i === 0 ? 1 : -1;
        const startX = i === 0 ? 0.85 : -0.85;
        const startZ = baseZSign * 2.55;
        const netX = i === 0 ? -0.10 : 0.10;
        const netZ = baseZSign * 0.86;
        const netYaw = i === 0 ? Math.PI : 0;

        let px = startX, pz = startZ, yaw = netYaw;
        let stride = 0, bobY = 0, torsoX = 0.08;
        let rShX = -0.88, rShZ = 0.18, rElbX = -0.95, rkX = 0.35, rkY = 0;
        let lShX = -0.25, lShZ = -0.22, lElbX = -0.4;

        if (u < 0.30) {
          const e = easeInOut(u / 0.30);
          px = lerp(startX, netX, e);
          pz = lerp(startZ, netZ, e);
          stride = Math.sin(u * 40 + i * Math.PI) * 0.56;
          bobY = Math.abs(Math.sin(u * 40)) * 0.03;
          rShX = -0.45 + stride * 0.18;
          lShX = -0.25 - stride * 0.25;
        } else if (u < 0.62) {
          const w = (u - 0.30) / 0.32;
          px = netX; pz = netZ; yaw = netYaw;
          const tap = Math.sin(w * Math.PI);
          torsoX = 0.10 + tap * 0.08;
          // Hai tay vươn mặt vợt chạm nhau phía trên lưới tại (0, 1.74, 0)
          rShX = -1.62 - tap * 0.18;
          rShZ = -0.16 * tap;
          rElbX = -0.26 + tap * 0.08;
          rkX = Math.PI - 0.16 - Math.PI / 2;
          rkY = 0.22;
          if (u >= 0.42 && u <= 0.56) {
            sparkAmt = Math.sin(((u - 0.42) / 0.14) * Math.PI);
          }
        } else if (u < 0.85) {
          const w = (u - 0.62) / 0.23;
          px = netX; pz = netZ;
          const turnAmt = w < 0.28 ? easeOutQ(w / 0.28) : w > 0.78 ? 1 - easeInOut((w - 0.78) / 0.22) : 1;
          const targetYaw = Math.PI / 2;
          yaw = i === 0 ? lerp(Math.PI, targetYaw, turnAmt) : lerp(0, targetYaw, turnAmt);
          const bow = Math.sin(w * Math.PI);
          torsoX = 0.08 + bow * 0.30;
          rShX = lerp(-0.88, -1.18, bow);
          rElbX = lerp(-0.85, -0.55, bow);
          rkX = lerp(0.35, -0.35, bow);
          if (this.umpireHead) {
            this.umpireHead.rotation.x = bow * 0.28;
          }
        } else {
          const e = easeInOut((u - 0.85) / 0.15);
          px = lerp(netX, startX, e);
          pz = lerp(netZ, startZ, e);
          yaw = i === 0 ? 0 : Math.PI;
          stride = Math.sin(u * 48 + i * Math.PI) * 0.5;
          if (this.umpireHead) this.umpireHead.rotation.x = 0;
        }

        rig.position.set(px, 0, pz);
        ru.root.scale.setScalar(hs);
        ru.root.position.y = bobY;
        ru.root.rotation.set(0, yaw, 0);
        ru.body.position.y = 0.895 - Math.abs(stride) * 0.025;
        ru.pelvis.rotation.y = 0;
        ru.torso.rotation.set(torsoX, 0, 0);
        ru.headGrp.rotation.set(u >= 0.62 && u < 0.85 ? 0.16 * Math.sin(((u - 0.62) / 0.23) * Math.PI) : 0, 0, 0);
        ru.rSh.rotation.set(rShX, 0, -rShZ);
        ru.rElb.rotation.set(rElbX, 0, 0);
        ru.racket.rotation.set(rkX + Math.PI / 2, rkY, 0);
        ru.lSh.rotation.set(lShX, 0, -lShZ);
        ru.lElb.rotation.x = lElbX;
        ru.legR.hip.rotation.set(stride, 0, -0.09);
        ru.legR.knee.rotation.x = Math.max(0.14, -stride * 0.55 + 0.16);
        ru.legL.hip.rotation.set(-stride, 0, 0.09);
        ru.legL.knee.rotation.x = Math.max(0.14, stride * 0.55 + 0.16);
        ru.swoosh.material.opacity = 0;
        ru.stamBg.visible = false;
      }
      if (this.racketSpark) {
        this.racketSpark.visible = sparkAmt > 0.02;
        if (sparkAmt > 0.02) {
          this.racketSpark.position.set(0, 1.74, 0);
          this.racketSpark.scale.setScalar(0.55 + sparkAmt * 1.45);
          this.racketSpark.material.opacity = sparkAmt * 0.95;
        }
      }
    } else if (cs.type === 'postmatch') {
      this.moppers[0].visible = false;
      this.moppers[1].visible = false;
      this.mopSheen.visible = false;
      this.handoffShuttle.visible = false;
      this.tubeGlow.visible = false;
      this.shuttleRig.visible = false;
      this.shShadow.visible = false;
      if (this.racketSpark) this.racketSpark.visible = false;

      const winSide = cs.winnerSide ?? 0;
      const postX = 3.55; // Đi vòng qua trụ lưới phải (3.05m), cách ghế trọng tài (4.55m)
      for (let i = 0; i < 2; i++) {
        const rig = this.playerRigs[i];
        const ru = rig.userData;
        const p = game.players[i];
        const hs = p.heightScale || 1;
        const baseZSign = i === 0 ? 1 : -1;
        const isWin = i === winSide;
        const startX = clamp(p.x, -2.5, 2.5);
        const startZ = baseZSign * clamp(Math.abs(p.z), 1.2, 4.2);
        const hugZ = baseZSign * 0.22;

        let px = startX, pz = startZ, yaw = i === 0 ? Math.PI : 0;
        let stride = 0, bobY = 0, torsoX = 0.08;
        let rShX = -0.85, rShZ = 0.2, rElbX = -0.9, rkX = 0.35;
        let lShX = -0.35, lShZ = -0.22, lElbX = -0.5;

        if (u < 0.30) {
          const w = u / 0.30;
          if (isWin) {
            // Người thắng giơ nắm đấm/vợt bật nhẹ ăn mừng
            bobY = Math.abs(Math.sin(w * Math.PI * 2)) * 0.16;
            rShX = -2.45 + Math.sin(w * Math.PI * 4) * 0.32;
            rElbX = -0.25;
            lShX = -2.25;
            lElbX = -0.45;
            torsoX = -0.08;
          } else {
            // Người thua cúi nhẹ vỗ tay
            torsoX = 0.14;
            rShX = -1.1; rElbX = -1.0;
            lShX = -1.05; lElbX = -1.0 + Math.sin(w * Math.PI * 6) * 0.18;
          }
        } else if (u < 0.58) {
          const e = easeInOut((u - 0.30) / 0.28);
          px = lerp(startX, postX, e);
          pz = lerp(startZ, hugZ, e);
          yaw = Math.atan2(postX - startX, hugZ - startZ);
          stride = Math.sin(u * 42 + i * Math.PI) * 0.54;
        } else if (u < 0.92) {
          const w = (u - 0.58) / 0.34;
          px = postX;
          pz = hugZ;
          yaw = i === 0 ? Math.PI : 0;
          const hugAmt = Math.sin(Math.min(1, w / 0.25) * (Math.PI / 2));
          const pat = Math.sin(w * Math.PI * 5) * (w > 0.2 ? 1 : 0);
          torsoX = 0.24 * hugAmt;
          // Ôm nhau thân thiện & vỗ vai
          rShX = lerp(-0.85, -1.32, hugAmt);
          rShZ = lerp(0.2, 0.38, hugAmt);
          rElbX = -0.92 - pat * 0.26;
          lShX = lerp(-0.35, -1.34, hugAmt);
          lShZ = lerp(-0.22, -0.38, hugAmt);
          lElbX = -0.92 + pat * 0.18;
          rkX = 0.85;
        } else {
          const e = easeOutQ((u - 0.92) / 0.08);
          px = postX;
          pz = lerp(hugZ, baseZSign * 0.72, e);
          yaw = i === 0 ? Math.PI : 0;
          torsoX = lerp(0.20, 0.06, e);
          rShX = -0.95; rElbX = -0.65;
        }

        rig.position.set(px, 0, pz);
        ru.root.scale.setScalar(hs);
        ru.root.position.y = bobY;
        ru.root.rotation.set(0, yaw, 0);
        ru.body.position.y = 0.895 - Math.abs(stride) * 0.02;
        ru.pelvis.rotation.y = 0;
        ru.torso.rotation.set(torsoX, 0, 0);
        ru.headGrp.rotation.set(u >= 0.58 && u < 0.92 ? 0.12 : 0, 0, 0);
        ru.rSh.rotation.set(rShX, 0, -rShZ);
        ru.rElb.rotation.set(rElbX, 0, 0);
        ru.racket.rotation.set(rkX + Math.PI / 2, 0, 0);
        ru.lSh.rotation.set(lShX, 0, -lShZ);
        ru.lElb.rotation.x = lElbX;
        ru.legR.hip.rotation.set(stride, 0, -0.08);
        ru.legR.knee.rotation.x = Math.max(0.12, -stride * 0.55 + 0.14);
        ru.legL.hip.rotation.set(-stride, 0, 0.08);
        ru.legL.knee.rotation.x = Math.max(0.12, stride * 0.55 + 0.14);
        ru.swoosh.material.opacity = 0;
        ru.stamBg.visible = false;
      }
    }
  }

  updateCamera(dt, game) {
    const localSide = game.online && game.online.active ? game.online.localSide : 0;
    const zSign = localSide === 0 ? 1 : -1;
    const pLocal = game.players[localSide] || game.players[0];
    const narrowBoost = Math.max(0, 1.62 - this.camera.aspect) * 18;
    const targetPos = this._vPos;
    const targetLook = this._vLook;
    let targetFov = 45;

    if (this.introActive) {
      this.introTime += dt;
      const p = clamp(this.introTime / Math.max(0.01, this.introDur), 0, 1);
      const e = easeInOut(p);
      // Camera fly-through từ trên khán đài quét xuống góc toàn cảnh sân đấu
      const ang = lerp(-0.82, 0.0, e);
      const rad = lerp(22.5, 15.1, e);
      targetPos.set(Math.sin(ang) * rad, lerp(14.5, 10.6, e), Math.cos(ang) * rad);
      targetLook.set(0, lerp(1.9, 0.15, e), lerp(-2.2, 0, e));
      targetFov = lerp(52, 45, e);
      // Đèn trần nhà thi đấu bật sáng dần kèm tia sáng volumetric nhẹ
      const glow = easeOutC(clamp((p - 0.08) / 0.72, 0, 1));
      this.renderer.toneMappingExposure = lerp(0.42, 1.10, glow);
      if (this.lampMat) {
        const lum = Math.round(lerp(60, 240, glow));
        this.lampMat.color.setRGB(lum / 255 * 0.9, lum / 255 * 0.96, lum / 255);
      }
      for (let i = 0; i < this.volumetricCones.length; i++) {
        this.volumetricCones[i].material.opacity = lerp(0.005, 0.075, Math.sin(clamp(p / 0.9, 0, 1) * Math.PI)) + glow * 0.02;
      }
      if (p >= 1) this.skipIntro();
    } else if (this.ceremonyActive) {
      const t = this.ceremonyTime;
      const e = easeOutC(clamp(t / 1.6, 0, 1));
      const ang = Math.sin(Math.max(0, t - 1.0) * 0.30) * 0.34;
      const rad = lerp(11.4, 5.9, e);
      targetPos.set(Math.sin(ang) * rad, lerp(6.6, 2.25, e), Math.cos(ang) * rad - 0.15);
      targetLook.set(0, 1.68, -0.45);
      targetFov = lerp(45, 40, e);
    } else if (game.cutscene && game.cutscene.type === 'prematch') {
      const cu = clamp(game.cutscene.t / Math.max(0.01, game.cutscene.dur), 0, 1);
      if (cu < 0.62) {
        // Cận cảnh 2 cây vợt đang cầm khi chạm vợt đầu trận
        targetPos.set(-2.35, 2.08, 2.25);
        targetLook.set(0, 1.56, 0);
        targetFov = 36;
      } else if (cu < 0.86) {
        // Pan sang trọng tài chính gật đầu ra hiệu bắt đầu
        targetPos.set(-2.8, 2.35, 3.6);
        targetLook.set(2.3, 1.72, 0);
        targetFov = 39;
      } else {
        targetPos.set(0, 10.6, zSign * 15.1);
        targetLook.set(0, 0.15, 0);
        targetFov = 45;
      }
    } else if (game.cutscene && game.cutscene.type === 'postmatch') {
      const cu = clamp(game.cutscene.t / Math.max(0.01, game.cutscene.dur), 0, 1);
      if (cu < 0.30) {
        const w = game.players[game.cutscene.winnerSide ?? 0] || game.players[0];
        targetPos.set(w.x * 0.4 + 2.8, 3.1, w.z + 4.4 * zSign);
        targetLook.set(w.x, 1.25, w.z);
        targetFov = 38;
      } else {
        const orb = (cu - 0.30) * 0.85;
        targetPos.set(3.55 - Math.cos(orb) * 3.4, 2.15, Math.sin(orb) * 2.8 + 2.2);
        targetLook.set(3.55, 1.25, 0);
        targetFov = 36;
      }
    } else if (game.cutscene && game.cutscene.type === 'mop') {
      const zz = Number.isFinite(game.cutscene.zoneZ) ? game.cutscene.zoneZ : 1.6;
      const zx = Number.isFinite(game.cutscene.zoneX) ? game.cutscene.zoneX : 0;
      targetPos.set(-5.6, 3.1, zz + 4.8);
      targetLook.set(zx * 0.35, 0.75, zz);
      targetFov = 39;
    } else if (game.cutscene && game.cutscene.type === 'shuttle') {
      const srv = game.players[game.cutscene.serverSide] || game.server || game.players[0];
      targetPos.set(-4.9, 2.7, srv.z + 3.6 * zSign);
      targetLook.set((srv.x - 3.95) * 0.45, 1.25, (srv.z + 0.95) * 0.5);
      targetFov = 38;
    } else if (game.irsActive && game.lastCall) {
      const c = game.lastCall;
      const sx = Math.sign(c.x || 1) * 1.4;
      const sz = c.z + (c.z < 0 ? 1.8 : -1.8);
      targetPos.set(c.x + sx, 1.35, sz);
      targetLook.set(c.x, 0.05, c.z);
      targetFov = 32;
    } else if (game.replaying) {
      const rf = game.getReplayFrame();
      const hl = game.replayHighlight;
      const ang = game.replayTime * (hl ? 0.52 : 0.65) + (hl ? 0.55 : 0);
      const radius = hl ? 8.8 : 9.8;
      const fx = rf ? clamp(rf.sx * 0.45, -2.0, 2.0) : 0;
      const fy = rf ? clamp(rf.sy * 0.45 + 0.55, 0.85, 2.2) : 1.0;
      const fz = rf ? clamp(rf.sz * 0.35, -2.8, 2.8) : 0;
      targetPos.set(Math.sin(ang) * radius + fx * 0.4, hl ? 4.4 : 5.2, Math.cos(ang) * radius * zSign + fz * 0.3);
      targetLook.set(fx, fy, fz);
      targetFov = hl ? 38 : 41;
    } else if (game.settings.camera === 'action') {
      targetPos.set(pLocal.x * 0.22, 8.8, zSign * 13.9);
      targetLook.set(pLocal.x * 0.1, 0.2, 0);
      targetFov = clamp(47 + narrowBoost, 47, 60);
    } else if (game.settings.camera === 'side') {
      targetPos.set(-15.2, 6.4, 0.6);
      targetLook.set(0, 0.9, 0);
      targetFov = clamp(42 + narrowBoost * 0.7, 42, 54);
    } else {
      targetPos.set(pLocal.x * 0.1, 10.6, zSign * 15.1);
      targetLook.set(pLocal.x * 0.04, 0.15, 0);
      targetFov = clamp(45 + narrowBoost, 45, 58);
    }

    const k = 1 - Math.exp(-dt * (game.irsActive ? 5.5 : game.replaying ? 4.0 : 3.2));
    this.camPos.lerp(targetPos, k);
    this.camLook.lerp(targetLook, k);

    const sh = game.fx.shake;
    const ox = sh ? (Math.random() - 0.5) * sh * 0.18 : 0;
    const oy = sh ? (Math.random() - 0.5) * sh * 0.18 : 0;

    this.camera.position.set(this.camPos.x + ox, this.camPos.y + oy, this.camPos.z);
    this.camera.lookAt(this.camLook);
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = lerp(this.camera.fov, targetFov, k);
      this.camera.updateProjectionMatrix();
    }
  }

  updateCrowdVisuals(game, dt) {
    if (!this.crowdMesh || !this.crowdData || !this.crowdData.length) return;
    const fxCrowd = game.fx && game.fx.crowd;
    const energy = fxCrowd ? clamp(fxCrowd.energy || 0.08, 0, 1) : 0.08;
    const mode = fxCrowd ? fxCrowd.mode : 'idle';
    const phase = fxCrowd ? (fxCrowd.phase || 0) : this.time * 4;
    const d = this._crowdDummy;
    const isTension = mode === 'tension';
    const isRoar = mode === 'roar';
    const isCheer = mode === 'cheer' || mode === 'gasp';
    const syncW = isTension ? 0.85 : isRoar ? 0.55 : isCheer ? 0.35 : 0.08;
    const clapAmp = energy > 0.22 ? clamp((energy - 0.12) * 1.15, 0, 1) : 0;

    for (let i = 0; i < this.crowdCount; i++) {
      const sp = this.crowdData[i];
      const waveOff = isRoar ? sp.x * 0.24 : 0;
      const localPhase = phase + sp.phaseOff * (1 - syncW) - waveOff;
      const sc = sp.scale;

      // Nhảy múa theo năng lượng reo hò (đập cầu hay / ghi điểm / highlight)
      const hopRaw = Math.sin(localPhase);
      const jumpY = energy > 0.22
        ? Math.max(0, hopRaw) * (isTension ? 0.08 : isRoar ? 0.40 : 0.28) * energy
        : Math.sin(this.time * 2.1 + sp.phaseOff) * 0.015;
      const danceTilt = (Math.sin(localPhase * 0.5) * sp.swayDir) * (0.04 + energy * 0.16);
      const bounceScY = 1 + Math.max(0, Math.sin(localPhase * 2)) * energy * 0.06;

      d.position.set(sp.x, sp.y + jumpY, sp.z);
      d.rotation.set(isTension ? Math.max(0, hopRaw) * 0.10 : 0, 0, danceTilt);
      d.scale.set(sc, sc * bounceScY, sc);
      d.updateMatrix();
      this.crowdMesh.setMatrixAt(i, d.matrix);

      if (!sp.hasSticks) continue;

      // Hai cây cổ vũ hơi (thundersticks) vung lên cao & đập "bịch bịch" chụm vào giữa đầu mỗi nhịp!
      const clapWave = Math.sin(localPhase);
      const clapSnap = Math.pow(Math.max(0, clapWave), 2.4); // 1 = đập chạm nhau, 0 = mở chữ V
      const raiseY = lerp(0.14, isTension ? 0.46 : 0.52, Math.max(clapAmp, isTension ? 0.72 : 0));
      const spreadX = lerp(0.21, 0.042, clapSnap * Math.max(clapAmp, isTension ? 0.85 : 0));
      const stickTilt = lerp(0.52, -0.14, clapSnap * Math.max(clapAmp, isTension ? 0.85 : 0));
      const fwdZ = sp.z + 0.11 + (clapSnap * 0.04 * energy);
      const sy = sp.y + jumpY + raiseY * sc;
      const swayX = Math.sin(localPhase * 0.5) * sp.swayDir * 0.04 * energy;

      // Cây trái
      d.position.set(sp.x - spreadX * sc + swayX, sy, fwdZ);
      d.rotation.set(0.18, 0, stickTilt + danceTilt * 0.5);
      d.scale.setScalar(sc * (0.95 + energy * 0.2));
      d.updateMatrix();
      this.stickLMesh.setMatrixAt(i, d.matrix);

      // Cây phải
      d.position.set(sp.x + spreadX * sc + swayX, sy, fwdZ);
      d.rotation.set(0.18, 0, -stickTilt + danceTilt * 0.5);
      d.scale.setScalar(sc * (0.95 + energy * 0.2));
      d.updateMatrix();
      this.stickRMesh.setMatrixAt(i, d.matrix);
    }
    this.crowdMesh.instanceMatrix.needsUpdate = true;
    this.stickLMesh.instanceMatrix.needsUpdate = true;
    this.stickRMesh.instanceMatrix.needsUpdate = true;
  }

  makeOnCourtPlaqueTex(numStr, accentHex = '#facc15') {
    const cv = document.createElement('canvas');
    cv.width = 256; cv.height = 256;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#09111f';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 14;
    ctx.strokeRect(14, 14, 228, 228);
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 3;
    ctx.strokeRect(28, 28, 200, 200);
    ctx.fillStyle = accentHex;
    ctx.font = '900 156px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(numStr), 128, 134);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  makeOnCourtFlagTex(countryCode) {
    const cv = document.createElement('canvas');
    cv.width = 256; cv.height = 170;
    const ctx = cv.getContext('2d');
    drawFlagCanvas(ctx, countryCode || 'VN', 0, 0, 256, 170);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 252, 166);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  buildOnCourtTrophy(awardKind = 'cup', tier = 'gold') {
    const g = new THREE.Group();
    const metalColor = tier === 'silver' ? 0xe2e8f0 : tier === 'bronze' ? 0xf59e0b : 0xfacc15;
    const metalMat = new THREE.MeshStandardMaterial({
      color: metalColor, metalness: 0.92, roughness: 0.16, emissive: metalColor, emissiveIntensity: 0.18,
    });
    if (awardKind === 'medal') {
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.036, 28), metalMat);
      disc.rotation.x = Math.PI / 2;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.016, 10, 28), new THREE.MeshStandardMaterial({ color: 0xfef08a, metalness: 0.95, roughness: 0.14 }));
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.068, 0), new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.85, roughness: 0.2 }));
      star.position.z = 0.022;
      const ribMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.65 });
      const ribL = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.28, 0.012), ribMat);
      ribL.position.set(-0.065, 0.24, 0); ribL.rotation.z = -0.34;
      const ribR = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.28, 0.012), ribMat);
      ribR.position.set(0.065, 0.24, 0); ribR.rotation.z = 0.34;
      g.add(disc, rim, star, ribL, ribR);
      return g;
    }
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.45 });
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.175, 0.09, 20), baseMat);
    plinth.position.y = 0.045;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.062, 0.16, 16), metalMat);
    stem.position.y = 0.165;
    const cupBody = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.085, 0.27, 24), metalMat);
    cupBody.position.y = 0.36;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.016, 10, 24), metalMat);
    rim.rotation.x = Math.PI / 2; rim.position.y = 0.495;
    const hGeo = new THREE.TorusGeometry(0.088, 0.014, 8, 18, Math.PI * 1.18);
    const hL = new THREE.Mesh(hGeo, metalMat);
    hL.position.set(-0.145, 0.375, 0); hL.rotation.z = Math.PI * 0.45;
    const hR = new THREE.Mesh(hGeo, metalMat);
    hR.position.set(0.145, 0.375, 0); hR.rotation.z = -Math.PI * 0.55; hR.rotation.y = Math.PI;
    g.add(plinth, stem, cupBody, rim, hL, hR);
    return g;
  }

  startOnCourtCeremony(ceremony, game) {
    this.stopOnCourtCeremony();
    if (!ceremony) return;

    const grp = new THREE.Group();
    grp.position.set(0, 0, -0.35);

    // Ẩn lưới, VĐV thi đấu, cầu và mọi vòng ngắm để sân đấu thành sân khấu lễ trao giải thật
    if (this.netGroup) this.netGroup.visible = false;
    if (this.playerRigs) this.playerRigs.forEach((r) => { if (r) r.visible = false; });
    if (this.shuttleRig) this.shuttleRig.visible = false;
    if (this.shShadow) this.shShadow.visible = false;
    if (this.trailLine) this.trailLine.visible = false;
    if (this.moppers) this.moppers.forEach((m) => { if (m) m.visible = false; });
    if (this.mopSheen) this.mopSheen.visible = false;
    if (this.handoffShuttle) this.handoffShuttle.visible = false;
    if (this.aimRing) this.aimRing.visible = false;
    if (this.aimLine) this.aimLine.visible = false;
    if (this.predRing) this.predRing.visible = false;
    if (this.landMark) this.landMark.visible = false;
    if (this.reachZoneGrp) this.reachZoneGrp.visible = false;
    if (this.trainTargetRing) this.trainTargetRing.visible = false;

    // Thảm đỏ-navy vinh quang + vòng sáng vàng đồng trên giữa sân thật
    const carpetMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.78, metalness: 0.12 });
    const carpet = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.025, 3.0), carpetMat);
    carpet.position.set(0, 0.014, -0.1);
    carpet.receiveShadow = true;
    const redRunner = new THREE.Mesh(
      new THREE.BoxGeometry(4.5, 0.028, 2.35),
      new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.74, metalness: 0.08 })
    );
    redRunner.position.set(0, 0.016, -0.1);
    redRunner.receiveShadow = true;
    const goldHalo = new THREE.Mesh(
      new THREE.RingGeometry(2.05, 2.22, 64),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
    );
    goldHalo.rotation.x = -Math.PI / 2;
    goldHalo.position.set(0, 0.022, 0.05);
    grp.add(carpet, redRunner, goldHalo);

    // Bục trao giải 3 bậc thật trên giữa sân
    const podiumSpecs = [
      { idx: 1, num: '2', x: -1.32, w: 1.18, h: 0.56, d: 1.06, topCol: 0xcbd5e1, hex: '#e2e8f0' },
      { idx: 0, num: '1', x: 0.0,   w: 1.28, h: 0.80, d: 1.12, topCol: 0xfacc15, hex: '#facc15' },
      { idx: 2, num: '3', x: 1.32,  w: 1.18, h: 0.42, d: 1.06, topCol: 0xd97706, hex: '#f59e0b' },
    ];
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x0b1220, roughness: 0.34, metalness: 0.42 });

    const podiumList = Array.isArray(ceremony.podium) ? ceremony.podium : [];
    const skinSwatches = [0xf1c29b, 0xe8b896, 0xdca580];
    const hairSwatches = [0x1e293b, 0x0f172a, 0x271c19];

    this.ceremonyRigs = [];
    this.ceremonyFlags = [];
    this.ceremonyConfetti = [];
    this.ceremonyTrophy = null;

    for (const st of podiumSpecs) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(st.w, st.h, st.d), bodyMat);
      box.position.set(st.x, st.h / 2, 0.15);
      box.castShadow = true;
      box.receiveShadow = true;
      const cap = new THREE.Mesh(
        new THREE.BoxGeometry(st.w + 0.06, 0.055, st.d + 0.06),
        new THREE.MeshStandardMaterial({ color: st.topCol, metalness: 0.78, roughness: 0.24, emissive: st.topCol, emissiveIntensity: 0.14 })
      );
      cap.position.set(st.x, st.h + 0.025, 0.15);
      const plaqueTex = this.makeOnCourtPlaqueTex(st.num, st.hex);
      const plaque = new THREE.Mesh(
        new THREE.PlaneGeometry(st.w * 0.56, Math.min(0.46, st.h * 0.72)),
        new THREE.MeshBasicMaterial({ map: plaqueTex })
      );
      plaque.position.set(st.x, st.h * 0.48, 0.15 + st.d / 2 + 0.008);
      grp.add(box, cap, plaque);

      // VĐV 3D người thật (dùng chung createPlayerRig & NATIONAL_KITS như trong trận!)
      const pInfo = podiumList[st.idx] || { name: `Hạng ${st.idx + 1}`, country: st.idx === 0 ? 'VN' : st.idx === 1 ? 'CN' : 'JP' };
      const cc = String(pInfo.country || 'VN').toUpperCase();
      const nat = NATIONAL_KITS[cc] || NATIONAL_KITS.VN;
      const rig = createPlayerRig({
        shirt: nat.shirt,
        accent: nat.accent,
        shorts: nat.shorts,
        skin: skinSwatches[st.idx] || 0xf1c29b,
        hair: hairSwatches[st.idx] || 0x1e293b,
        shoe: st.idx === 0 ? 0xfacc15 : 0xf8fafc,
        racket: nat.accent,
        grip: 0x111827,
        band: nat.band || nat.accent,
      }, cc);
      rig.position.set(st.x, st.h + 0.052, 0.15);
      // Mặt VĐV hướng về +Z phía camera truyền hình
      rig.userData.root.rotation.y = 0;
      rig.userData.stamBg.visible = false;
      rig.userData.blob.visible = false;
      rig.userData.racket.visible = false;
      rig.userData.swoosh.visible = false;

      // Gắn huy chương đeo cổ cho cả 3 VĐV
      const mColor = st.idx === 0 ? 0xfacc15 : st.idx === 1 ? 0xe2e8f0 : 0xf59e0b;
      const chestMedal = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.055, 0.014, 18),
        new THREE.MeshStandardMaterial({ color: mColor, metalness: 0.92, roughness: 0.16, emissive: mColor, emissiveIntensity: 0.2 })
      );
      chestMedal.rotation.x = Math.PI / 2;
      chestMedal.position.set(0, 0.26, 0.125);
      const ribMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.6 });
      const rl = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.22, 0.008), ribMat);
      rl.position.set(-0.036, 0.36, 0.118); rl.rotation.z = -0.32;
      const rr = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.22, 0.008), ribMat);
      rr.position.set(0.036, 0.36, 0.118); rr.rotation.z = 0.32;
      rig.userData.torso.add(chestMedal, rl, rr);

      grp.add(rig);
      this.ceremonyRigs.push({ rig, place: st.idx + 1, baseBodyY: rig.userData.body.position.y, phase: st.idx * 1.4 });

      // Cột cờ quốc gia phía sau bục (kéo cờ dần lên khi bắt đầu lễ trao giải)
      const poleX = st.idx === 0 ? 0 : st.idx === 1 ? -1.62 : 1.62;
      const poleH = st.idx === 0 ? 4.85 : 4.35;
      const poleMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.24 });
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.042, poleH, 12), poleMat);
      pole.position.set(poleX, poleH / 2, -1.62);
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.9, roughness: 0.2 }));
      finial.position.set(poleX, poleH + 0.04, -1.62);
      const pBase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.12, 16), bodyMat);
      pBase.position.set(poleX, 0.06, -1.62);

      const flagTex = this.makeOnCourtFlagTex(cc);
      const flagMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(1.12, 0.74, 8, 4),
        new THREE.MeshBasicMaterial({ map: flagTex, side: THREE.DoubleSide })
      );
      const targetY = st.idx === 0 ? 4.18 : st.idx === 1 ? 3.74 : 3.52;
      const startY = 1.65;
      flagMesh.position.set(poleX, startY, -1.56);
      grp.add(pole, finial, pBase, flagMesh);
      this.ceremonyFlags.push({ mesh: flagMesh, startY, targetY, idx: st.idx });
    }

    // Cúp Vô địch / Huy chương vàng xoay phía trên tay Vô địch (#1)
    const trophy = this.buildOnCourtTrophy(ceremony.awardKind || 'cup', ceremony.tier || 'gold');
    trophy.scale.setScalar(1.32);
    trophy.position.set(0, 2.74, 0.28);
    grp.add(trophy);
    this.ceremonyTrophy = { mesh: trophy, baseY: 2.74 };

    // Đèn spotlight rọi thẳng vào bục vinh quang & PointLight vàng ấm
    const spotGold = new THREE.PointLight(0xfde68a, 2.6, 12);
    spotGold.position.set(0, 4.2, 2.4);
    grp.add(spotGold);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a, transparent: true, opacity: 0.085, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    });
    for (const bx of [-1.32, 0, 1.32]) {
      const beam = new THREE.Mesh(new THREE.ConeGeometry(bx === 0 ? 1.45 : 1.05, 7.6, 20, 1, true), beamMat);
      beam.position.set(bx, 3.85, 0.15);
      grp.add(beam);
    }

    // 140 mảnh pháo giấy confetti bay phủ khắp sân khấu trung tâm
    const confColors = [0xfacc15, 0x53f2a3, 0x38bdf8, 0xf43f5e, 0xa855f7, 0xffffff];
    const confGeo = new THREE.PlaneGeometry(0.11, 0.06);
    for (let i = 0; i < 140; i++) {
      const m = new THREE.Mesh(
        confGeo,
        new THREE.MeshBasicMaterial({ color: confColors[i % confColors.length], side: THREE.DoubleSide })
      );
      const x = (Math.random() - 0.5) * 8.4;
      const y = 0.5 + Math.random() * 5.2;
      const z = (Math.random() - 0.5) * 5.0;
      m.position.set(x, y, z);
      m.userData = {
        vx: (Math.random() - 0.5) * 0.65,
        vy: -0.65 - Math.random() * 0.85,
        vz: (Math.random() - 0.5) * 0.55,
        rx: (Math.random() - 0.5) * 6,
        ry: (Math.random() - 0.5) * 6,
        sway: Math.random() * Math.PI * 2,
      };
      grp.add(m);
      this.ceremonyConfetti.push(m);
    }

    this.scene.add(grp);
    this.ceremonyGroup = grp;
    this.ceremonyActive = true;
    this.ceremonyTime = 0;
    this.renderer.toneMappingExposure = 1.18;

    if (game && game.fx && game.fx.crowd) {
      game.fx.crowd.mode = 'roar';
      game.fx.crowd.energy = 1.0;
    }
  }

  stopOnCourtCeremony() {
    this.ceremonyActive = false;
    this.ceremonyTime = 0;
    if (this.ceremonyGroup) {
      this.scene.remove(this.ceremonyGroup);
      this.ceremonyGroup.traverse((obj) => {
        if (obj.geometry && typeof obj.geometry.dispose === 'function') obj.geometry.dispose();
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const mt of mats) {
            if (mt.map && typeof mt.map.dispose === 'function') mt.map.dispose();
            if (typeof mt.dispose === 'function') mt.dispose();
          }
        }
      });
      this.ceremonyGroup = null;
    }
    this.ceremonyRigs = [];
    this.ceremonyFlags = [];
    this.ceremonyConfetti = [];
    this.ceremonyTrophy = null;
    if (this.netGroup) this.netGroup.visible = true;
    if (this.playerRigs) this.playerRigs.forEach((r) => { if (r) r.visible = true; });
    if (this.shuttleRig) this.shuttleRig.visible = true;
    if (this.renderer) this.renderer.toneMappingExposure = 1.10;
  }

  updateCeremonyVisuals(dt, game) {
    this.ceremonyTime += dt;
    const t = this.ceremonyTime;

    if (game && game.fx && game.fx.crowd) {
      game.fx.crowd.mode = 'roar';
      game.fx.crowd.energy = 0.95;
      game.fx.crowd.phase = (game.fx.crowd.phase || 0) + dt * 11;
    }

    // Hoạt ảnh 3 VĐV 3D người thật ăn mừng trên bục
    for (const item of this.ceremonyRigs) {
      const u = item.rig.userData;
      const p = t * 3.4 + item.phase;
      if (item.place === 1) {
        // Vô địch: giơ 2 tay chữ V cao trên đầu, nhảy ăn mừng nhẹ
        const bounce = Math.abs(Math.sin(t * 4.2)) * 0.055;
        u.body.position.y = item.baseBodyY + bounce;
        u.torso.rotation.x = -0.06 + Math.sin(t * 4.2) * 0.03;
        u.headGrp.rotation.x = -0.14;
        u.headGrp.rotation.y = Math.sin(t * 1.4) * 0.16;
        u.rSh.rotation.set(0.22, 0, -2.72 + Math.sin(t * 5.0) * 0.08);
        u.lSh.rotation.set(0.22, 0, 2.72 - Math.sin(t * 5.0) * 0.08);
        u.rElb.rotation.set(0.08, 0, 0.24);
        u.lElb.rotation.set(0.08, 0, -0.24);
      } else {
        // Hạng 2 & 3: đứng hiên ngang, vẫy tay & gật đầu chào khán giả
        u.body.position.y = item.baseBodyY + Math.sin(p) * 0.015;
        u.torso.rotation.x = 0.0;
        u.headGrp.rotation.y = Math.sin(t * 1.6 + item.phase) * 0.22;
        u.rSh.rotation.set(0.18, 0, -2.35 + Math.sin(t * 4.6 + item.phase) * 0.18);
        u.lSh.rotation.set(0.08, 0, 0.26);
        u.rElb.rotation.set(0.05, 0, 0.18);
        u.lElb.rotation.set(-0.35, 0, -0.1);
      }
    }

    // Xoay & nhún chiếc Cúp / Huy chương vàng
    if (this.ceremonyTrophy) {
      this.ceremonyTrophy.mesh.rotation.y = t * 1.85;
      this.ceremonyTrophy.mesh.position.y = this.ceremonyTrophy.baseY + Math.sin(t * 3.8) * 0.065;
    }

    // Kéo 3 lá cờ quốc gia lên đỉnh cột + bay phấp phới
    const hoist = easeOutC(clamp(t / 2.4, 0, 1));
    for (const f of this.ceremonyFlags) {
      f.mesh.position.y = lerp(f.startY, f.targetY, hoist);
      f.mesh.rotation.y = Math.sin(t * 3.1 + f.idx * 1.2) * 0.14;
      f.mesh.rotation.z = Math.sin(t * 2.4 + f.idx) * 0.03;
    }

    // Mưa pháo giấy confetti khắp sân khấu
    for (const c of this.ceremonyConfetti) {
      const d = c.userData;
      c.position.x += (d.vx + Math.sin(t * 2.2 + d.sway) * 0.32) * dt;
      c.position.y += d.vy * dt;
      c.position.z += d.vz * dt;
      c.rotation.x += d.rx * dt;
      c.rotation.y += d.ry * dt;
      if (c.position.y < 0.06) {
        c.position.set((Math.random() - 0.5) * 8.4, 5.2 + Math.random() * 0.8, (Math.random() - 0.5) * 5.0);
      }
    }
  }

  render(game, dt) {
    this.time += dt;
    if (this.ceremonyActive) {
      this.updateCeremonyVisuals(dt, game);
      this.updateCrowdVisuals(game, dt);
      this.updateCamera(dt, game);
      this.renderer.render(this.scene, this.camera);
      this.projectedTexts.length = 0;
      return;
    }
    this.applyKit(0, game.players[0].kit, game.players[0].country);
    this.applyKit(1, game.players[1].kit, game.players[1].country);
    this.applyEquipment(0, game.players[0].racketId, game.players[0].shoeId);
    this.applyEquipment(1, game.players[1].racketId, game.players[1].shoeId);
    this.updateScoreboard3D(game);
    this.updateShuttleTubes(game.shuttlesLeft ?? 12);
    this.updateCrowdVisuals(game, dt);
    this.updateShoeVfx(game, dt);
    const rf = game.getReplayFrame();
    const lookZ = rf ? rf.sz : game.shuttle.z;
    if (this.umpireHead && Number.isFinite(lookZ)) {
      this.umpireHead.rotation.y = lerp(this.umpireHead.rotation.y, clamp(lookZ / 7.5, -0.55, 0.55), clamp(dt * 8, 0, 1));
    }
    if (this.sjHead && Number.isFinite(lookZ)) {
      this.sjHead.rotation.y = lerp(this.sjHead.rotation.y, clamp(-lookZ / 7.5, -0.55, 0.55), clamp(dt * 8, 0, 1));
    }
    const localSide = game.online && game.online.active ? game.online.localSide : 0;

    if (this.lastTrailReset !== game.fx.trailReset) {
      this.lastTrailReset = game.fx.trailReset;
      this._trailCount = 0;
    }

    if (rf) {
      const shR = { x: rf.sx, y: rf.sy, z: rf.sz };
      this.animatePlayerRig(this.playerRigs[0], rf.p0, -1, game.players[0].stamina, false, game.players[0].heightScale, shR);
      this.animatePlayerRig(this.playerRigs[1], rf.p1, 1, game.players[1].stamina, false, game.players[1].heightScale, shR);
      this.updateShuttleVisual(rf.sx, rf.sy, rf.sz, rf.ox, rf.oy, rf.oz, rf.inFlight, rf.speed ?? 16, rf.shot || '');
    } else {
      const shLive = game.shuttle;
      for (let i = 0; i < 2; i++) {
        const p = game.players[i];
        this.animatePlayerRig(this.playerRigs[i], {
          x: p.x, y: p.y, z: p.z, vx: p.vx, vy: p.vy, vz: p.vz,
          gait: p.gait, lunge: p.lunge, facingLean: p.facingLean, onGround: p.onGround,
          landT: p.landT, splitT: p.splitT,
          sw: p.getSwingState(),
        }, p.dirZ, p.stamina, false, p.heightScale, shLive);
      }
      const s = game.shuttle;
      const spd = Math.hypot(s.vx, s.vy, s.vz);
      this.updateShuttleVisual(s.x, s.y, s.z, s.ox, s.oy, s.oz, s.inFlight, spd, game.lastShot || '');
    }

    const wob = Math.sin(this.time * 42) * game.fx.netWobble * 0.045;
    this.netMesh.position.z = wob;
    this.updateCutsceneVisuals(game);

    const showAim = !game.demo && !game.replaying && !game.irsActive && !game.cutscene && game.state === 'rally';
    const aimHeld = !!game.input.heldSwing;
    this.aimRing.visible = showAim;
    if (showAim) {
      this.aimRing.position.set(game.aimX, 0.018, game.aimZ);
      const baseSc = aimHeld ? 1.22 : 0.92;
      this.aimRing.scale.setScalar(baseSc + Math.sin(this.time * (aimHeld ? 11 : 7)) * 0.1);
      const col = aimHeld ? 0xfde047 : 0x4ade80;
      this.aimRing.children[0].material.color.setHex(col);
      this.aimRing.children[1].material.color.setHex(col);
    }
    const showAimLine = showAim && (aimHeld || Math.abs(game.input.moveX) > 0.15);
    this.aimLine.visible = showAimLine;
    if (showAimLine) {
      const lp = game.players[localSide];
      const arr = this.aimLinePos;
      arr[0] = lp.x; arr[1] = 0.06; arr[2] = lp.z;
      arr[3] = game.aimX; arr[4] = 0.06; arr[5] = game.aimZ;
      this.aimLine.geometry.attributes.position.needsUpdate = true;
      this.aimLine.material.color.setHex(aimHeld ? 0xfde047 : 0x4ade80);
      this.aimLine.material.opacity = aimHeld ? 0.85 : 0.45;
    }

    const comingToMe = game.path && (localSide === 0 ? game.path.landZ > -0.1 : game.path.landZ < 0.1);
    const showPred = !game.demo && game.settings.hint && !game.replaying && game.state === 'rally' &&
      game.shuttle.inFlight && !game.shuttle.netted && game.lastHitter !== game.players[localSide] && comingToMe;
    this.predRing.visible = showPred;
    if (showPred) {
      const inC = Math.abs(game.path.landX) <= PH.SINGLES_HALF_W && Math.abs(game.path.landZ) <= PH.HALF_L;
      this.predRing.position.set(game.path.landX, 0.016, game.path.landZ);
      this.predRing.material.color.setHex(inC ? 0xfacc15 : 0xf87171);
      this.predRing.scale.setScalar(0.88 + Math.sin(this.time * 10) * 0.12);
    }

    if (game.fx.marks.length) {
      const m = game.fx.marks[game.fx.marks.length - 1];
      this.landMark.visible = true;
      this.landMark.position.set(m.x, 0.02, m.z);
      this.landMark.material.color.setHex(m.ok ? 0x4ade80 : 0xf87171);
      this.landMark.material.opacity = clamp(m.life / 0.8, 0, 0.95);
    } else {
      this.landMark.visible = false;
    }

    if (game.fx.rings.length) {
      const r = game.fx.rings[game.fx.rings.length - 1];
      this.impactRing.position.set(r.x, r.y, r.z);
      this.impactRing.lookAt(this.camera.position);
      this.impactRing.scale.setScalar(1 + r.r * 2.5);
      this.impactRing.material.opacity = clamp(r.life / r.max, 0, 0.85);
    } else {
      this.impactRing.material.opacity = 0;
    }

    if (this.trainTargetRing) {
      const tgt = game.training?.active ? game.training.target : null;
      this.trainTargetRing.visible = !!tgt;
      if (tgt) {
        this.trainTargetRing.position.set(tgt.x, 0.022, tgt.z);
        const rad = tgt.r || 1.1;
        this.trainTargetRing.scale.setScalar((rad / 0.62) * (0.94 + Math.sin(this.time * 6) * 0.06));
      }
    }

    // Cập nhật ô phạm vi tiếp xúc cầu dưới chân người chơi (radar BH cyan / FH xanh ngọc / với xa vàng hổ phách)
    if (this.reachZoneGrp) {
      const showRZ = !game.demo && game.settings.reachZone !== false && !game.cutscene && !game.replaying;
      this.reachZoneGrp.visible = showRZ;
      if (showRZ) {
        const lp = game.players[localSide];
        const hs = lp.heightScale || 1;
        const { rzDisc, rzPulse, rzBackArc, rzStretchRing } = this.reachZoneGrp.userData;
        this.reachZoneGrp.position.set(lp.x, 0.015, lp.z);
        this.reachZoneGrp.scale.setScalar(hs);
        this.reachZoneGrp.rotation.y = localSide === 0 ? 0 : Math.PI;
        const s = game.shuttle;
        const coming = s.inFlight && !s.netted && game.lastHitter !== lp;
        const dx = s.x - lp.x;
        const dz = s.z - lp.z;
        const dist = Math.hypot(dx, dz) / hs;
        const lx = dx * lp.rightX;
        const wave = 0.5 + 0.5 * Math.sin(this.time * 8.5);
        if (coming && dist <= 1.25) {
          const isBH = lx < -0.18;
          rzDisc.material.opacity = 0.90 + wave * 0.10;
          rzPulse.material.color.setHex(isBH ? 0x38bdf8 : 0x34d399);
          rzPulse.material.opacity = 0.55 + wave * 0.35;
          rzPulse.scale.setScalar(0.96 + wave * 0.06);
          rzBackArc.material.opacity = isBH ? 0.55 + wave * 0.28 : 0.0;
          rzStretchRing.material.opacity = 0.0;
        } else if (coming && dist <= 1.62) {
          rzDisc.material.opacity = 0.86;
          rzPulse.material.color.setHex(0xfbbf24);
          rzPulse.material.opacity = 0.45 + wave * 0.25;
          rzPulse.scale.setScalar(1.0);
          rzBackArc.material.opacity = lx < -0.18 ? 0.45 : 0.0;
          rzStretchRing.material.opacity = 0.55 + wave * 0.35;
        } else {
          rzDisc.material.opacity = 0.72;
          rzPulse.material.color.setHex(0x34d399);
          rzPulse.material.opacity = 0.20 + wave * 0.12;
          rzPulse.scale.setScalar(0.98 + wave * 0.02);
          rzBackArc.material.opacity = 0.0;
          rzStretchRing.material.opacity = 0.08;
        }
      }
    }

    this.updateCamera(dt, game);
    this.renderer.render(this.scene, this.camera);

    const texts = this.projectedTexts;
    texts.length = 0;
    const fxList = game.fx.texts;
    if (fxList.length) {
      const v = this._vProj;
      const w = window.innerWidth;
      const h = window.innerHeight;
      for (let i = 0; i < fxList.length; i++) {
        const t = fxList[i];
        v.set(t.x, t.y, t.z).project(this.camera);
        if (v.z > 1) continue;
        texts.push({
          x: (v.x * 0.5 + 0.5) * w,
          y: (-v.y * 0.5 + 0.5) * h,
          str: t.str,
          color: t.color,
          alpha: clamp((t.life / t.max) * 2, 0, 1),
        });
      }
    }
  }

  updateShuttleVisual(x, y, z, ox, oy, oz, inFlight, speed, shotKey = '') {
    this.shuttleRig.position.set(x, Math.max(0.03, y), z);
    this._vDir.set(ox || 0, oy || -1, oz || 0).normalize();
    this.shuttleRig.quaternion.setFromUnitVectors(this._vUp, this._vDir);

    const s = 1 / (1 + y * 0.38);
    this.shShadow.position.set(x, 0.012, z);
    this.shShadow.scale.setScalar(s + 0.25);
    this.shShadow.material.opacity = 0.42 * s;

    const attr = this.trailLine.geometry.attributes.position;
    const arr = attr.array;
    if (inFlight) {
      if (this._trailCount < this.maxTrail) {
        const o = this._trailCount * 3;
        arr[o] = x; arr[o + 1] = y; arr[o + 2] = z;
        this._trailCount++;
      } else {
        arr.copyWithin(0, 3, this.maxTrail * 3);
        const o = (this.maxTrail - 1) * 3;
        arr[o] = x; arr[o + 1] = y; arr[o + 2] = z;
      }
      if (shotKey === 'netCross') {
        this.trailLine.material.color.setHex(0x5eead4);
        this.trailLine.material.opacity = 0.85;
      } else if (shotKey === 'drive') {
        this.trailLine.material.color.setHex(0x38bdf8);
        this.trailLine.material.opacity = 0.88;
      } else if (speed > 34) {
        this.trailLine.material.color.setHex(0xfb923c);
        this.trailLine.material.opacity = 0.88;
      } else {
        this.trailLine.material.color.setHex(0xfef9c3);
        this.trailLine.material.opacity = 0.56;
      }
      this.trailLine.geometry.setDrawRange(0, this._trailCount);
      attr.needsUpdate = true;
    } else if (this._trailCount > 0) {
      this._trailCount = Math.max(0, this._trailCount - 1);
      this.trailLine.geometry.setDrawRange(0, this._trailCount);
      attr.needsUpdate = true;
    }
  }
}
