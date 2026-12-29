'use strict';
import * as THREE from '../vendor/three/three.module.js';
import { PH, clamp, lerp } from './physics.js?v=18';

/* ============================================================
   Bộ dựng 3D Three.js: Nhà thi đấu chuẩn BWF (Jakarta Senayan style)
   - Sân thảm xanh ngọc chuẩn quốc tế, sàn đỏ crimson, 2 sân phụ hai bên
   - Bảng LED nhà tài trợ phát sáng, phông sân khấu sau, khán đài InstancedMesh
   - Ghế trọng tài chính, ghế trọng tài giao cầu, giá ống cầu, hộp khăn, bảng điểm 3D sống
   - 2 VĐV 3D có khung xương động tác (over/forehand/backhand/under/jump/lunge) + vợt chi tiết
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

function drawCourtTexture(ctx, W, H, isMain = true) {
  // Nền ngoài viền teal đậm (apron: 0.7m mỗi cạnh X, 1.05m mỗi cạnh Z)
  const padX = 0.75;
  const padZ = 1.05;
  const totalW = PH.COURT_W + padX * 2;
  const totalL = PH.COURT_L + padZ * 2;
  const sx = (x) => ((x + totalW / 2) / totalW) * W;
  const sz = (z) => ((z + totalL / 2) / totalL) * H;

  ctx.fillStyle = isMain ? '#096d54' : '#085945';
  ctx.fillRect(0, 0, W, H);

  // Mặt thảm thi đấu
  const cx0 = sx(-PH.HALF_W), cz0 = sz(-PH.HALF_L);
  const cw = sx(PH.HALF_W) - cx0, ch = sz(PH.HALF_L) - cz0;
  const grad = ctx.createLinearGradient(0, cz0, 0, cz0 + ch);
  grad.addColorStop(0, isMain ? '#0b8566' : '#0a6d54');
  grad.addColorStop(0.5, isMain ? '#129e79' : '#0d7e61');
  grad.addColorStop(1, isMain ? '#0b8062' : '#0a6d54');
  ctx.fillStyle = grad;
  ctx.fillRect(cx0, cz0, cw, ch);

  // Hạt vinyl nhẹ tạo cảm giác thật
  ctx.fillStyle = 'rgba(255,255,255,0.022)';
  for (let i = 0; i < 420; i++) {
    const rx = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const ry = (Math.sin(i * 78.233) * 19341.123) % 1;
    ctx.fillRect(cx0 + Math.abs(rx) * cw, cz0 + Math.abs(ry) * ch, 12, 2);
  }

  // Vạch kẻ chuẩn BWF (0.04m)
  ctx.strokeStyle = 'rgba(248, 252, 250, 0.96)';
  ctx.lineWidth = Math.max(4, (0.048 / totalW) * W);
  const line = (x1, z1, x2, z2) => {
    ctx.beginPath();
    ctx.moveTo(sx(x1), sz(z1));
    ctx.lineTo(sx(x2), sz(z2));
    ctx.stroke();
  };

  // 4 đường biên dọc
  for (const x of [-PH.HALF_W, -PH.SINGLES_HALF_W, PH.SINGLES_HALF_W, PH.HALF_W]) {
    line(x, -PH.HALF_L, x, PH.HALF_L);
  }
  // 6 đường ngang
  for (const z of [-PH.HALF_L, -PH.LONG_D_Z, -PH.SHORT_Z, PH.SHORT_Z, PH.LONG_D_Z, PH.HALF_L]) {
    line(-PH.HALF_W, z, PH.HALF_W, z);
  }
  // Đường giữa ô giao cầu
  line(0, -PH.HALF_L, 0, -PH.SHORT_Z);
  line(0, PH.SHORT_Z, 0, PH.HALF_L);

  // Vạch lưới mờ dưới sàn
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 3;
  line(-PH.HALF_W - 0.15, 0, PH.HALF_W + 0.15, 0);

  if (isMain) {
    // Chữ nhà tài trợ cuối sân (apron)
    const drawEndLogos = (z) => {
      ctx.save();
      ctx.translate(W / 2, sz(z));
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `800 ${Math.round(H * 0.015)}px "Be Vietnam Pro", system-ui, sans-serif`;
      ctx.fillStyle = '#e0f2fe';
      ctx.fillText('JAKARTA SENAYAN', 0, 0);
      ctx.font = `800 ${Math.round(H * 0.0135)}px "Be Vietnam Pro", system-ui, sans-serif`;
      ctx.fillStyle = '#7dd3fc';
      ctx.fillText('SUNEX', -W * 0.35, 0);
      ctx.fillText('SUNEX', W * 0.35, 0);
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

function drawBackdrop(ctx, W, H) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#4f0c18');
  g.addColorStop(0.45, '#8c1627');
  g.addColorStop(1, '#3b0711');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Sọc chéo thể thao
  ctx.fillStyle = 'rgba(255,255,255,0.045)';
  for (let i = -2; i < 10; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 150, 0);
    ctx.lineTo(i * 150 + 70, 0);
    ctx.lineTo(i * 150 - 90, H);
    ctx.lineTo(i * 150 - 160, H);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#fef3c7';
  ctx.fillRect(W * 0.36, H * 0.15, W * 0.28, H * 0.015);
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 ${Math.round(H * 0.11)}px "Be Vietnam Pro", system-ui, sans-serif`;
  ctx.fillText('SMASH ARENA 2027', W / 2, H * 0.34);
  ctx.font = `800 ${Math.round(H * 0.19)}px "Be Vietnam Pro", system-ui, sans-serif`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText('JAKARTA SENAYAN', W / 2, H * 0.56);
  ctx.font = `700 ${Math.round(H * 0.08)}px "Be Vietnam Pro", system-ui, sans-serif`;
  ctx.fillStyle = '#fde68a';
  ctx.fillText('BWF CHAMPIONSHIP COURT', W / 2, H * 0.78);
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
  const gripMat = new THREE.MeshStandardMaterial({ color: kit.grip, roughness: 0.8 });
  const shaftMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.75, roughness: 0.25 });
  const frameMat = new THREE.MeshStandardMaterial({ color: kit.racket, metalness: 0.45, roughness: 0.3, emissive: kit.racket, emissiveIntensity: 0.12 });
  // Lưới đan vợt có hoa văn caro + logo mảnh giúp thấy rõ góc mặt vợt khi pronate/supinate
  const { tex: strTex } = makeCanvasTex(128, 128, (ctx, W, H) => {
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(248,250,252,0.72)';
    ctx.lineWidth = 2;
    for (let i = 10; i < W; i += 12) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, H); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(W, i); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(83,242,163,0.68)';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(W * 0.34, H * 0.56); ctx.lineTo(W * 0.5, H * 0.34); ctx.lineTo(W * 0.66, H * 0.56); ctx.stroke();
  });
  const strMat = new THREE.MeshBasicMaterial({ map: strTex, transparent: true, opacity: 0.85, side: THREE.DoubleSide });

  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.019, 0.18, 10), gripMat);
  grip.position.y = 0.05;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.009, 0.29, 8), shaftMat);
  shaft.position.y = 0.28;
  const head = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.012, 8, 24), frameMat);
  head.scale.set(0.86, 1.18, 0.72);
  head.position.y = 0.54;
  const strings = new THREE.Mesh(new THREE.CircleGeometry(0.108, 20), strMat);
  strings.scale.set(0.86, 1.18, 1);
  strings.position.y = 0.54;

  g.add(grip, shaft, head, strings);
  g.userData = { head };
  return g;
}

function createPlayerRig(kit) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.88;
  root.add(body);

  const skinMat = new THREE.MeshStandardMaterial({ color: kit.skin, roughness: 0.65 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: kit.shirt, roughness: 0.55 });
  const accentMat = new THREE.MeshStandardMaterial({ color: kit.accent, roughness: 0.45 });
  const shortMat = new THREE.MeshStandardMaterial({ color: kit.shorts, roughness: 0.65 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: kit.shoe, roughness: 0.4 });
  const hairMat = new THREE.MeshStandardMaterial({ color: kit.hair, roughness: 0.8 });
  const bandMat = new THREE.MeshStandardMaterial({ color: kit.band, roughness: 0.5 });

  // Quần / Hông
  const hips = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.2), shortMat);
  hips.castShadow = true;
  body.add(hips);

  // Thân áo
  const torso = new THREE.Group();
  torso.position.y = 0.08;
  body.add(torso);
  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.46, 0.21), shirtMat);
  chest.position.y = 0.23;
  chest.castShadow = true;
  torso.add(chest);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.055, 0.22), accentMat);
  stripe.position.y = 0.28;
  torso.add(stripe);

  // Cổ & đầu
  const headGrp = new THREE.Group();
  headGrp.position.y = 0.52;
  torso.add(headGrp);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.1, 10), skinMat);
  neck.position.y = 0.02;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 14), skinMat);
  head.position.y = 0.14;
  head.castShadow = true;
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.121, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.6), hairMat);
  hair.position.set(0, 0.155, -0.01);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.117, 0.013, 6, 18), bandMat);
  band.rotation.x = Math.PI / 2;
  band.position.y = 0.165;
  headGrp.add(neck, head, hair, band);

  // Tay cầm vợt (phải giải phẫu: -x local khi mặt quay về +z local)
  const rSh = new THREE.Group();
  rSh.position.set(-0.22, 0.41, 0);
  torso.add(rSh);
  const rSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.048, 0.13, 8), shirtMat);
  rSleeve.position.y = -0.05;
  const rUp = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.036, 0.28, 8), skinMat);
  rUp.position.y = -0.14;
  rUp.castShadow = true;
  const rElb = new THREE.Group();
  rElb.position.y = -0.28;
  const rFore = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.028, 0.26, 8), skinMat);
  rFore.position.y = -0.13;
  rFore.castShadow = true;
  const racket = createRacketRig(kit);
  racket.position.y = -0.26;
  rElb.add(rFore, racket);
  rSh.add(rSleeve, rUp, rElb);

  // Tay trái (cân bằng: +x local)
  const lSh = new THREE.Group();
  lSh.position.set(0.22, 0.41, 0);
  torso.add(lSh);
  const lSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.048, 0.13, 8), shirtMat);
  lSleeve.position.y = -0.05;
  const lUp = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.036, 0.28, 8), skinMat);
  lUp.position.y = -0.14;
  const lElb = new THREE.Group();
  lElb.position.y = -0.28;
  const lFore = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.028, 0.25, 8), skinMat);
  lFore.position.y = -0.125;
  lElb.add(lFore);
  lSh.add(lSleeve, lUp, lElb);

  // Chân
  const makeLeg = (sx) => {
    const hip = new THREE.Group();
    hip.position.set(sx * 0.1, -0.06, 0);
    const sLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.066, 0.2, 8), shortMat);
    sLeg.position.y = -0.1;
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.052, 0.42, 8), skinMat);
    thigh.position.y = -0.21;
    thigh.castShadow = true;
    const knee = new THREE.Group();
    knee.position.y = -0.42;
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.038, 0.36, 8), skinMat);
    shin.position.y = -0.18;
    shin.castShadow = true;
    const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.04, 0.14, 8), shoeMat);
    sock.position.y = -0.32;
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.07, 0.2), shoeMat);
    shoe.position.set(0, -0.4, 0.045);
    shoe.castShadow = true;
    knee.add(shin, sock, shoe);
    hip.add(sLeg, thigh, knee);
    body.add(hip);
    return { hip, knee };
  };
  const legR = makeLeg(-1); // Chân phải giải phẫu cùng bên tay cầm vợt (-X local)
  const legL = makeLeg(1);  // Chân trái không cầm vợt (+X local)

  // Bóng tròn sạch dưới chân
  const blob = new THREE.Mesh(
    new THREE.CircleGeometry(0.42, 22),
    new THREE.MeshBasicMaterial({ color: 0x021b14, transparent: true, opacity: 0.34, depthWrite: false })
  );
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.008;

  // Thanh thể lực phát sáng dưới chân (như ảnh tham chiếu)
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

  // Vệt vung vợt
  const swoosh = new THREE.Mesh(
    new THREE.RingGeometry(0.32, 0.56, 20, 1, 0, Math.PI * 0.85),
    new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
  );
  swoosh.position.set(-0.32, 1.55, 0.28);
  root.add(swoosh);

  const holder = new THREE.Group();
  holder.add(root, blob, stamBg);

  holder.userData = {
    root, body, torso, headGrp, rSh, rElb, lSh, lElb, racket, legR, legL,
    blob, stamBg, stamFill, swoosh,
    mats: { shirtMat, accentMat, shortMat, hairMat, bandMat, frameMat: racket.userData.head.material },
  };
  return holder;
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
    this._vProj = new THREE.Vector3();
    this._lastKits = [null, null];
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
    const hemi = new THREE.HemisphereLight(0xf0f9ff, 0x45121d, 1.3);
    this.scene.add(hemi);

    // Đèn chính trên trần: góc nghiêng gọn, normalBias lớn để không bị sọc bóng đen
    const key = new THREE.DirectionalLight(0xffffff, 1.85);
    key.position.set(3.2, 16, 7.5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 2;
    key.shadow.camera.far = 36;
    key.shadow.camera.left = -9.5;
    key.shadow.camera.right = 9.5;
    key.shadow.camera.top = 10.5;
    key.shadow.camera.bottom = -10.5;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.03;
    key.shadow.radius = 2.2;
    this.keyLight = key;
    this.scene.add(key);

    // Đèn phụ hai phía giúp VĐV gần không bị tối lưng
    const fill = new THREE.DirectionalLight(0xffe4e6, 0.72);
    fill.position.set(-4, 9, 13);
    this.scene.add(fill);

    const rim = new THREE.DirectionalLight(0xbae6fd, 0.65);
    rim.position.set(-6, 11, -11);
    this.scene.add(rim);
  }

  buildArena() {
    // Sàn đỏ crimson
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x901223, roughness: 0.62, metalness: 0.08 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(46, 36), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Thảm sân chính
    const padX = 0.75, padZ = 1.05;
    const courtW = PH.COURT_W + padX * 2;
    const courtL = PH.COURT_L + padZ * 2;
    const mainTex = makeCanvasTex(1024, 2048, (ctx, w, h) => drawCourtTexture(ctx, w, h, true)).tex;
    const mainCourt = new THREE.Mesh(
      new THREE.PlaneGeometry(courtW, courtL),
      new THREE.MeshStandardMaterial({ map: mainTex, roughness: 0.54, metalness: 0.04 })
    );
    mainCourt.rotation.x = -Math.PI / 2;
    mainCourt.position.y = 0.004;
    mainCourt.receiveShadow = true;
    this.scene.add(mainCourt);

    // 2 sân phụ hai bên
    const sideTex = makeCanvasTex(512, 1024, (ctx, w, h) => drawCourtTexture(ctx, w, h, false)).tex;
    const sideMat = new THREE.MeshStandardMaterial({ map: sideTex, roughness: 0.65, metalness: 0.02 });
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
      { text: 'Voltara', bg: '#0f766e', fg: '#bef264' },
      { text: 'Teh Sola', bg: '#dc2626' },
      { text: 'BKS', bg: '#1d4ed8' },
      { text: 'SUNEX', bg: '#0369a1' },
      { text: 'Teh Sola', bg: '#991b1b' },
    ];
    const bTex = makeCanvasTex(2048, 128, (ctx, w, h) => drawSponsorStrip(ctx, w, h, backSponsors)).tex;
    const sTex = makeCanvasTex(2048, 128, (ctx, w, h) => drawSponsorStrip(ctx, w, h, sideSponsors)).tex;

    const backBoard = new THREE.Mesh(
      new THREE.BoxGeometry(11.86, 0.78, 0.16),
      new THREE.MeshStandardMaterial({ map: bTex, emissiveMap: bTex, emissive: 0xffffff, emissiveIntensity: 0.42, roughness: 0.35 })
    );
    backBoard.position.set(0, 0.39, -8.5);
    this.scene.add(backBoard);

    const sideMatLED = new THREE.MeshStandardMaterial({ map: sTex, emissiveMap: sTex, emissive: 0xffffff, emissiveIntensity: 0.4, roughness: 0.35 });
    for (const sx of [-5.85, 5.85]) {
      const sb = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.74, 16.84), sideMatLED);
      sb.position.set(sx, 0.37, 0.0);
      this.scene.add(sb);
    }

    // Dàn đèn pha nhà thi đấu tạo chiều sâu trần sân
    const trussMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.6, roughness: 0.4 });
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
    for (const lz of [-9.5, -2.5]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(20, 0.18, 0.18), trussMat);
      bar.position.set(0, 8.6, lz);
      this.scene.add(bar);
      for (const lx of [-6.5, -3.2, 0, 3.2, 6.5]) {
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.12, 0.32), lampMat);
        lamp.position.set(lx, 8.48, lz);
        this.scene.add(lamp);
      }
    }

    // Phông nền giải đấu phía sau
    const bgWallTex = makeCanvasTex(1024, 512, drawBackdrop).tex;
    const backdrop = new THREE.Mesh(
      new THREE.PlaneGeometry(11.5, 4.1),
      new THREE.MeshStandardMaterial({ map: bgWallTex, emissiveMap: bgWallTex, emissive: 0xffffff, emissiveIntensity: 0.32, roughness: 0.6 })
    );
    backdrop.position.set(0, 2.45, -11.4);
    this.scene.add(backdrop);

    // Tường tối phía xa & khán đài
    const hallBack = new THREE.Mesh(
      new THREE.PlaneGeometry(46, 12),
      new THREE.MeshStandardMaterial({ color: 0x1e0b13, roughness: 0.9 })
    );
    hallBack.position.set(0, 5.5, -13.2);
    this.scene.add(hallBack);

    const tierMat = new THREE.MeshStandardMaterial({ color: 0x171a26, roughness: 0.95 });
    for (let r = 0; r < 6; r++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(42, 0.55, 0.8), tierMat);
      step.position.set(0, 1.3 + r * 0.62, -12.0 - r * 0.55);
      this.scene.add(step);
    }

    // Khán giả bằng InstancedMesh (nhanh, nhẹ)
    const count = 240;
    const crowdGeo = new THREE.CapsuleGeometry(0.13, 0.22, 4, 6);
    const crowdMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const crowd = new THREE.InstancedMesh(crowdGeo, crowdMat, count);
    const dummy = new THREE.Object3D();
    const palette = [0x334155, 0x475569, 0x991b1b, 0x1e3a8a, 0x0f766e, 0x6b21a8, 0xca8a04, 0x64748b];
    const col = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const row = i % 6;
      const sideX = ((i * 73) % 100) / 100 * 32 - 16;
      if (Math.abs(sideX) < 5.6 && row < 4) {
        dummy.position.set(sideX < 0 ? sideX - 5.5 : sideX + 5.5, 1.65 + row * 0.62, -11.95 - row * 0.55);
      } else {
        dummy.position.set(sideX, 1.65 + row * 0.62, -11.95 - row * 0.55);
      }
      dummy.scale.setScalar(0.9 + ((i * 19) % 10) * 0.025);
      dummy.updateMatrix();
      crowd.setMatrixAt(i, dummy.matrix);
      col.setHex(palette[(i * 13) % palette.length]);
      crowd.setColorAt(i, col);
    }
    crowd.instanceMatrix.needsUpdate = true;
    if (crowd.instanceColor) crowd.instanceColor.needsUpdate = true;
    this.scene.add(crowd);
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
    // Trọng tài ngồi
    const uTorso = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.46, 0.22), darkMat);
    uTorso.position.set(0, 2.0, -0.08);
    const uHead = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), skinMat);
    uHead.position.set(0, 2.38, -0.06);
    const uLegs = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.42), darkMat);
    uLegs.position.set(0, 1.78, 0.12);
    chair.add(plat, seat, back, uTorso, uHead, uLegs);
    this.scene.add(chair);

    // Ghế trọng tài giao cầu (bên trái sân x = -4.35)
    const sj = new THREE.Group();
    sj.position.set(-4.45, 0, 0);
    sj.rotation.y = Math.PI / 2;
    const sjBase = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.42, 0.75), darkMat);
    sjBase.position.y = 0.21;
    const sjTorso = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.46, 0.22), darkMat);
    sjTorso.position.set(0, 0.85, -0.04);
    const sjHead = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), skinMat);
    sjHead.position.set(0, 1.22, -0.04);
    sj.add(sjBase, sjTorso, sjHead);
    this.scene.add(sj);

    // 2 giá đựng ống cầu màu vàng bên trái
    for (const tz of [0.95, 1.75]) {
      const stand = new THREE.Group();
      stand.position.set(-3.95, 0, tz);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.15, 8), yellowMat);
      pole.position.y = 0.575;
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.04, 0.38), yellowMat);
      foot.position.y = 0.02;
      const holder = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.06, 0.22, 10), whiteMat);
      holder.position.y = 1.15;
      stand.add(pole, foot, holder);
      this.scene.add(stand);
    }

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

    // Bảng điểm số 3D ở góc cuối sân phải (có chân đế đặt gọn phía trước bảng LED)
    const sbPack = makeCanvasTex(320, 160, (ctx, w, h) => {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, w, h);
    });
    this.sb3dTex = sbPack.tex;
    this.sb3dCtx = sbPack.ctx;
    const sbGroup = new THREE.Group();
    sbGroup.position.set(3.25, 0, -7.55);
    sbGroup.rotation.y = -0.25;
    const sbStand = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.24, 0.35), darkMat);
    sbStand.position.y = 0.12;
    const sbMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.68, 0.86, 0.12),
      new THREE.MeshStandardMaterial({ map: this.sb3dTex, emissiveMap: this.sb3dTex, emissive: 0xffffff, emissiveIntensity: 0.55, roughness: 0.3 })
    );
    sbMesh.position.y = 0.65;
    sbGroup.add(sbStand, sbMesh);
    this.scene.add(sbGroup);
  }

  updateScoreboard3D(game) {
    const key = `${game.score[0]}-${game.score[1]}-${game.server.side}-${game.gameNo}`;
    if (key === this.lastScoreKey) return;
    this.lastScoreKey = key;
    const ctx = this.sb3dCtx;
    const w = 320, h = 160;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(8, 8, w - 16, h - 16);
    ctx.font = '700 22px "Be Vietnam Pro", system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f8fafc';
    ctx.fillText('VN', 28, 52);
    ctx.fillText(game.players[1].country || 'AI', 28, 108);
    ctx.fillStyle = '#4ade80';
    ctx.fillRect(216, 20, 84, 54);
    ctx.fillStyle = '#334155';
    ctx.fillRect(216, 86, 84, 54);
    ctx.textAlign = 'center';
    ctx.font = '900 38px "Be Vietnam Pro", system-ui, sans-serif';
    ctx.fillStyle = '#052e16';
    ctx.fillText(String(game.score[0]), 258, 49);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(game.score[1]), 258, 115);
    ctx.textAlign = 'left';
    if (game.server.side === 0) {
      ctx.fillStyle = '#4ade80';
      ctx.beginPath(); ctx.arc(194, 48, 7, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = '#facc15';
      ctx.beginPath(); ctx.arc(194, 112, 7, 0, Math.PI * 2); ctx.fill();
    }
    this.sb3dTex.needsUpdate = true;
  }

  buildEntities() {
    this.playerRigs = [
      createPlayerRig({ shirt: 0xe11d48, accent: 0xfecdd3, shorts: 0x0f172a, skin: 0xf1c29b, hair: 0x1e293b, shoe: 0xf8fafc, racket: 0xfb7185, grip: 0x111827, band: 0xf8fafc }),
      createPlayerRig({ shirt: 0x1d4ed8, accent: 0x93c5fd, shorts: 0x0f172a, skin: 0xe8b896, hair: 0x172554, shoe: 0xf8fafc, racket: 0x22d3ee, grip: 0x0e7490, band: 0xfacc15 }),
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
  }

  applyKit(idx, kit) {
    if (this._lastKits[idx] === kit) return;
    this._lastKits[idx] = kit;
    const m = this.playerRigs[idx].userData.mats;
    m.shirtMat.color.setHex(kit.shirt);
    m.accentMat.color.setHex(kit.accent);
    m.shortMat.color.setHex(kit.shorts);
    m.hairMat.color.setHex(kit.hair);
    m.bandMat.color.setHex(kit.band);
    m.frameMat.color.setHex(kit.racket);
    m.frameMat.emissive.setHex(kit.racket);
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

    // Tư thế thủ thấp chuẩn pro: trọng tâm thấp, chùng gối sẵn sàng bật
    const readySquat = 0.065;
    const bob = state.onGround
      ? -readySquat + Math.sin(this.time * 5.8) * 0.014 * (1 - mv) - Math.abs(Math.sin(sGait)) * (isChasse ? 0.065 : 0.05) * mv - sLunge * 0.31 - splitDip - landDip
      : 0.05;
    u.body.position.y = 0.88 + bob;
    u.torso.rotation.x = 0.22 + mv * 0.16 + sLunge * 0.46 + landDip * 0.52;
    u.torso.rotation.y = 0;

    const sw = state.sw || { active: false };
    const aimYaw = Number.isFinite(sw.aimYaw) ? clamp(sw.aimYaw, -0.95, 0.95) : 0;
    const shotKey = sw.shotKey || '';
    const jumpKind = sw.jumpKind || 'scissor';

    let rShX = -0.92, rShZ = 0.32, rElbX = -1.05, rElbY = 0;
    let rkX = -0.22, rkY = 0, rkZ = 0;
    let lShX = -0.48, lShZ = -0.46, lElbX = -0.62;
    let swooOp = 0;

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
        } else if (sw.phase === 'strike') {
          const e = easeInQ(sw.u);
          u.legR.hip.rotation.x = lerp(0.28, -0.72, e);
          u.legR.knee.rotation.x = lerp(1.25, 0.3, e);
          u.legL.hip.rotation.x = lerp(-0.28, 0.62, e);
          u.legL.knee.rotation.x = lerp(1.15, 0.26, e);
        } else {
          u.legR.hip.rotation.x = -0.42; u.legR.knee.rotation.x = 0.72;
          u.legL.hip.rotation.x = 0.36; u.legL.knee.rotation.x = 0.58;
        }
      } else {
        // China Jump (nhảy song song 2 chân vững chắc)
        const tuck = sw.active && sw.phase === 'wind' ? easeOutQ(sw.u) : 0.4;
        u.legR.hip.rotation.x = -0.26 - tuck * 0.18;
        u.legR.knee.rotation.x = 0.72 + tuck * 0.5;
        u.legL.hip.rotation.x = -0.26 - tuck * 0.18;
        u.legL.knee.rotation.x = 0.72 + tuck * 0.5;
      }
      rHipZ = -0.15; lHipZ = 0.15;
    } else if (sLunge > 0.08) {
      // Lao lưới chân thuận (racket leg = legR) gập sâu về trước, chân trái duỗi thẳng phía sau
      u.legR.hip.rotation.x = -1.04 * sLunge - 0.14;
      u.legR.knee.rotation.x = 0.96 * sLunge + 0.18;
      u.legL.hip.rotation.x = 0.8 * sLunge;
      u.legL.knee.rotation.x = Math.max(0.14, 0.28 - 0.12 * sLunge);
      rHipZ = -0.14; lHipZ = 0.18;
      // Tay trái duỗi thẳng ra sau làm đối trọng giữ thăng bằng
      lShX = lerp(lShX, 0.92, clamp(sLunge, 0, 1));
      lShZ = lerp(lShZ, -0.62, clamp(sLunge, 0, 1));
      lElbX = lerp(lElbX, -0.16, clamp(sLunge, 0, 1));
    } else if (isChasse) {
      // Bước trượt ngang Chasse: hai chân mở - khép nhịp nhàng không bắt chéo
      const ch = (Math.sin(sGait * 1.15) * 0.5 + 0.5) * mv;
      rHipZ = -(0.12 + ch * 0.34);
      lHipZ = 0.12 + ch * 0.34;
      u.legR.hip.rotation.x = -0.32 - landDip * 0.4;
      u.legR.knee.rotation.x = 0.48 + ch * 0.18 + landDip * 0.9;
      u.legL.hip.rotation.x = -0.32 - landDip * 0.4;
      u.legL.knee.rotation.x = 0.48 + ch * 0.18 + landDip * 0.9;
    } else if (mv > 0.08) {
      const s = Math.sin(sGait) * mv * (isRetreat ? 0.62 : 0.74);
      u.legR.hip.rotation.x = s - 0.24 - landDip * 0.6;
      u.legR.knee.rotation.x = Math.max(0.32, -s * 0.72 + 0.44 + landDip * 1.1);
      u.legL.hip.rotation.x = -s - 0.24 - landDip * 0.6;
      u.legL.knee.rotation.x = Math.max(0.32, s * 0.72 + 0.44 + landDip * 1.1);
    } else {
      const kneeBase = 0.38 + splitDip * 1.8 + landDip * 1.6;
      u.legR.hip.rotation.x = -kneeBase * 0.62;
      u.legR.knee.rotation.x = kneeBase;
      u.legL.hip.rotation.x = -kneeBase * 0.62;
      u.legL.knee.rotation.x = kneeBase;
    }
    u.legR.hip.rotation.z = rHipZ;
    u.legL.hip.rotation.z = lHipZ;

    // Tay & MẶT VỢT khớp chuỗi động lực học (xoay sấp pronation / xoay ngửa supination) theo đúng hướng aimYaw
    if (sw.active) {
      const { fam, phase, u: p } = sw;
      if (fam === 'over') {
        const isJump = !state.onGround;
        const isDrop = shotKey === 'drop';
        const isClear = shotKey === 'clear';
        const impactPitch = isClear ? -0.16 : isDrop ? 0.12 : 0.48; // Smash chúc xuống, Clear mở lên, Drop cắt nhẹ
        const sliceRoll = isDrop ? (aimYaw >= 0 ? 0.34 : -0.34) : 0;
        if (phase === 'wind') {
          const e = easeOutQ(p);
          rShX = lerp(-0.92, isJump ? -3.05 : -2.92, e);
          rShZ = lerp(0.32, 0.68, e);
          rElbX = lerp(-1.05, -1.25, e);
          // Vào cầu bằng cạnh vợt (edge-first) + slight supination chuẩn BWF
          rElbY = lerp(0, -0.35, e);
          rkY = lerp(0, -1.15 + aimYaw * 0.2, e);
          rkX = lerp(-0.22, -0.58, e);
          // Tay trái giơ cao ngắm thẳng quả cầu
          lShX = lerp(-0.48, isJump ? -2.25 : -1.85, e);
          lShZ = lerp(-0.46, -0.58, e);
          lElbX = lerp(-0.62, -0.15, e);
          u.torso.rotation.y = lerp(0, (isJump ? -0.78 : -0.62) + aimYaw * 0.22, e);
          u.torso.rotation.x -= (isJump ? 0.3 : 0.22) * e;
        } else if (phase === 'strike') {
          const e = easeInQ(p);
          // Xoay sấp cẳng tay bùng nổ (forearm pronation) ở khoảnh khắc chạm cầu để mặt vợt hướng thẳng về aimYaw
          rShX = lerp(isJump ? -3.05 : -2.92, -1.22, e);
          rShZ = lerp(0.68, 0.08 - aimYaw * 0.25, e);
          rElbX = lerp(-1.25, -0.06, e);
          rElbY = lerp(-0.35, 0.35 + aimYaw * 0.35, e);
          rkY = lerp(-1.15, aimYaw * 0.95, e);
          rkX = lerp(-0.58, impactPitch, e);
          rkZ = lerp(0, sliceRoll, e);
          lShX = lerp(isJump ? -2.25 : -1.85, 0.35, e);
          lShZ = lerp(-0.58, -0.22, e);
          lElbX = lerp(-0.15, -0.95, e);
          u.torso.rotation.y = lerp(isJump ? -0.78 : -0.62, (isJump ? 0.48 : 0.34) + aimYaw * 0.42, e);
          u.torso.rotation.x += (isJump ? 0.44 : 0.28) * e;
          swooOp = isJump ? 0.72 : (isDrop ? 0.28 : 0.56);
        } else if (phase === 'follow') {
          const e = easeOutC(p);
          rShX = lerp(-1.22, -0.28, e);
          rShZ = lerp(0.08 - aimYaw * 0.25, -0.52, e);
          rElbX = lerp(-0.06, -0.78, e);
          rElbY = lerp(0.35 + aimYaw * 0.35, 0.12, e);
          rkY = lerp(aimYaw * 0.95, aimYaw * 0.3, e);
          rkX = lerp(impactPitch, 0.14, e);
          rkZ = lerp(sliceRoll, 0, e);
          lShX = lerp(0.35, -0.15, e);
          u.torso.rotation.y = lerp((isJump ? 0.48 : 0.34) + aimYaw * 0.42, 0.12, e);
          swooOp = (isJump ? 0.46 : (isDrop ? 0.16 : 0.36)) * (1 - e);
        } else {
          const e = easeInOut(p);
          rShX = lerp(-0.28, -0.92, e);
          rShZ = lerp(-0.52, 0.32, e);
          rElbX = lerp(-0.78, -1.05, e);
          rkX = lerp(0.14, -0.22, e);
          rkY = lerp(aimYaw * 0.3, 0, e);
        }
      } else if (fam === 'forehand') {
        if (phase === 'wind') {
          const e = easeOutQ(p);
          rShX = lerp(-0.75, -0.35, e); rShZ = lerp(0.32, 1.48, e); rElbX = lerp(-0.9, -0.32, e);
          rElbY = lerp(0, -0.32, e); rkY = lerp(0, -0.88, e); rkX = -0.05;
          lShX = lerp(-0.48, -1.12, e); lShZ = lerp(-0.46, -0.68, e);
          u.torso.rotation.y = (-0.6 + aimYaw * 0.2) * e;
        } else if (phase === 'strike') {
          const e = easeInQ(p);
          rShX = lerp(-0.35, -1.42, e); rShZ = lerp(1.48, 0.24 - aimYaw * 0.3, e); rElbX = -0.08;
          rElbY = lerp(-0.32, 0.32 + aimYaw * 0.35, e);
          rkY = lerp(-0.88, aimYaw * 0.95, e); rkX = shotKey === 'kill' ? 0.36 : -0.05;
          lShX = lerp(-1.12, 0.22, e);
          u.torso.rotation.y = lerp(-0.6, 0.42 + aimYaw * 0.4, e);
          swooOp = 0.54;
        } else {
          const e = easeOutC(p);
          rShX = lerp(-1.42, -0.92, e); rShZ = lerp(0.24, 0.32, e); rElbX = lerp(-0.08, -1.05, e);
          rkY = lerp(aimYaw * 0.95, 0, e);
          u.torso.rotation.y = lerp(0.42 + aimYaw * 0.4, 0, e);
          swooOp = phase === 'follow' ? 0.28 * (1 - e) : 0;
        }
      } else if (fam === 'backhand') {
        if (phase === 'wind') {
          const e = easeOutQ(p);
          rShX = lerp(-0.92, -1.45, e); rShZ = lerp(0.32, -1.08, e); rElbX = lerp(-1.05, -1.18, e);
          rElbY = lerp(0, 0.45, e); rkY = lerp(0, 1.15, e); rkX = lerp(-0.22, -0.42, e);
          lShX = lerp(-0.48, 0.42, e); lShZ = lerp(-0.46, -0.62, e);
          u.torso.rotation.y = (0.86 + aimYaw * 0.2) * e;
        } else if (phase === 'strike') {
          const e = easeInQ(p);
          // Xoay ngửa cẳng tay (forearm supination) quất mặt trái tay hướng thẳng vào aimYaw
          rShX = -1.45; rShZ = lerp(-1.08, 0.72 + aimYaw * 0.2, e); rElbX = lerp(-1.18, -0.06, e);
          rElbY = lerp(0.45, -0.4 + aimYaw * 0.35, e);
          rkY = lerp(1.15, aimYaw * 0.95, e); rkX = lerp(-0.42, shotKey === 'kill' ? 0.35 : 0.08, e);
          lShX = lerp(0.42, 0.65, e);
          u.torso.rotation.y = lerp(0.86, -0.32 + aimYaw * 0.35, e);
          swooOp = 0.54;
        } else {
          const e = easeOutC(p);
          rShX = lerp(-1.45, -0.92, e); rShZ = lerp(0.72, 0.32, e); rElbX = lerp(-0.06, -1.05, e);
          rkX = lerp(0.08, -0.22, e); rkY = lerp(aimYaw * 0.95, 0, e);
          u.torso.rotation.y = lerp(-0.32 + aimYaw * 0.35, 0, e);
          swooOp = phase === 'follow' ? 0.26 * (1 - e) : 0;
        }
      } else {
        // under (giao cầu / nâng cầu / bỏ lưới & kéo lưới xoáy ngửa mặt vợt)
        const isNet = shotKey === 'net' || shotKey === 'netCross';
        const netPitch = isNet ? -0.68 : -0.45;
        const netBrush = shotKey === 'netCross' ? (aimYaw >= 0 ? -0.42 : 0.42) : (isNet ? 0.14 : 0);
        if (phase === 'wind') {
          const e = easeOutQ(p);
          rShX = lerp(-0.62, isNet ? -0.32 : 0.52, e); rElbX = -0.22;
          rkX = lerp(-0.22, netPitch, e); rkY = lerp(0, -aimYaw * 0.45, e);
          u.torso.rotation.y = -0.26 * e;
        } else if (phase === 'strike') {
          const e = easeInQ(p);
          rShX = lerp(isNet ? -0.32 : 0.52, isNet ? -1.18 : -1.32, e); rElbX = -0.18;
          rkX = netPitch; rkY = lerp(-aimYaw * 0.45, aimYaw * 0.95, e); rkZ = lerp(0, netBrush, e);
          u.torso.rotation.y = lerp(-0.26, 0.18 + aimYaw * 0.32, e);
          swooOp = isNet ? 0.22 : 0.34;
        } else if (phase === 'follow') {
          const e = easeOutC(p);
          rShX = lerp(-1.22, -1.04, e); rElbX = -0.45;
          rkY = lerp(aimYaw * 0.95, aimYaw * 0.25, e); rkZ = lerp(netBrush, 0, e);
          u.torso.rotation.y = lerp(0.18 + aimYaw * 0.32, 0, e);
          swooOp = 0.16 * (1 - e);
        } else {
          const e = easeInOut(p);
          rShX = lerp(-1.04, -0.92, e); rElbX = -1.05; rkY = lerp(aimYaw * 0.25, 0, e);
        }
      }
    }

    u.rSh.rotation.set(rShX, 0, -rShZ);
    u.rElb.rotation.set(rElbX, rElbY, 0);
    u.racket.rotation.set(rkX + Math.PI / 2, rkY, rkZ);
    u.lSh.rotation.set(lShX, 0, -lShZ);
    u.lElb.rotation.x = lElbX;
    u.torso.rotation.y = -u.torso.rotation.y;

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
    u.swoosh.rotation.z = this.time * 12;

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

  updateCamera(dt, game) {
    const localSide = game.online && game.online.active ? game.online.localSide : 0;
    const zSign = localSide === 0 ? 1 : -1;
    const pLocal = game.players[localSide] || game.players[0];
    const narrowBoost = Math.max(0, 1.62 - this.camera.aspect) * 18;
    const targetPos = this._vPos;
    const targetLook = this._vLook;
    let targetFov = 45;

    if (game.irsActive && game.lastCall) {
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

  render(game, dt) {
    this.time += dt;
    this.applyKit(0, game.players[0].kit);
    this.applyKit(1, game.players[1].kit);
    this.updateScoreboard3D(game);
    const localSide = game.online && game.online.active ? game.online.localSide : 0;

    if (this.lastTrailReset !== game.fx.trailReset) {
      this.lastTrailReset = game.fx.trailReset;
      this._trailCount = 0;
    }

    const rf = game.getReplayFrame();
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

    const showAim = !game.demo && !game.replaying && !game.irsActive && game.state === 'rally';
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
