'use strict';
import * as THREE from '../vendor/three/three.module.js';
import { getRacket, getShoe } from './equipment.js?v=37';

/* ============================================================
   3D Dream Locker Room & 3D Championship Podium Ceremony (v35)
   - LockerRoom3D: Phòng trưng bày 3D chuẩn pro badminton player:
     • Sàn gỗ sồi ấm, vách acoustic xám đậm, đèn LED cyan/gold
     • Giá treo tường trưng bày TẤT CẢ vợt đang sở hữu đúng phối màu
     • Bục xoay đèn chiếu tâm điểm cho cây vợt đang trang bị
     • Kệ kính đèn hắt cho TẤT CẢ đôi giày đang sở hữu
     • Tủ kính Cúp & Huy chương trưng bày mọi danh hiệu đã đạt được
     • Kéo chuột xoay góc nhìn + 4 camera preset mượt mà
     • Dừng RAF tự động khi rời màn Tủ đồ để giữ 60 FPS khi đấu
   - PodiumScene3D: Bục trao giải 3 bậc 1–2–3 + Cúp / Huy chương 3D + confetti
   ============================================================ */

function lerp(a, b, t) { return a + (b - a) * t; }

function makeWoodFloorTex() {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 512;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#5c3c24';
  ctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 32) {
    const shade = ((y / 32) % 3) * 8 - 8;
    ctx.fillStyle = `rgb(${98 + shade},${64 + Math.round(shade * 0.7)},${38 + Math.round(shade * 0.4)})`;
    ctx.fillRect(0, y, 512, 30);
    ctx.fillStyle = 'rgba(20,10,4,0.35)';
    ctx.fillRect(0, y + 30, 512, 2);
    const offset = ((y / 32) * 147) % 256;
    ctx.fillRect(offset, y, 2, 32);
    ctx.fillRect((offset + 256) % 512, y, 2, 32);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  return tex;
}

function makeWallPanelTex() {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 256;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 512, 256);
  for (let x = 0; x < 512; x += 24) {
    ctx.fillStyle = x % 48 === 0 ? '#152036' : '#111b2e';
    ctx.fillRect(x + 2, 0, 18, 256);
    ctx.fillStyle = 'rgba(2,6,23,0.75)';
    ctx.fillRect(x, 0, 2, 256);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  return tex;
}

function makeRacketMesh(racketData, scale = 1) {
  const g = new THREE.Group();
  const rk = racketData || getRacket('drivex12');
  const frameL = new THREE.MeshStandardMaterial({ color: rk.frameL ?? 0x38bdf8, metalness: 0.65, roughness: 0.25 });
  const frameR = new THREE.MeshStandardMaterial({ color: rk.frameR ?? 0x38bdf8, metalness: 0.65, roughness: 0.25 });
  const shaftM = new THREE.MeshStandardMaterial({ color: rk.shaft ?? 0x1e293b, metalness: 0.6, roughness: 0.3 });
  const gripM = new THREE.MeshStandardMaterial({ color: rk.grip ?? 0xe2e8f0, roughness: 0.85 });

  // Cán cầm + nút đáy + cổ côn
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.24, 10), gripM);
  grip.position.y = -0.34;
  g.add(grip);
  const butt = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.025, 0.024, 10), frameL);
  butt.position.y = -0.465;
  g.add(butt);
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.022, 0.06, 10), shaftM);
  cone.position.y = -0.19;
  g.add(cone);

  // Thân vợt + khớp chữ T
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.01, 0.34, 8), shaftM);
  shaft.position.y = 0.01;
  g.add(shaft);
  const tjoint = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.032, 0.022), frameL);
  tjoint.position.y = 0.19;
  g.add(tjoint);

  // Khung oval 2 nửa màu đặc trưng
  const head = new THREE.Group();
  head.position.y = 0.35;
  const leftArc = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.013, 8, 22, Math.PI), frameL);
  leftArc.rotation.z = Math.PI * 0.5;
  leftArc.scale.set(1.16, 0.88, 1);
  head.add(leftArc);
  const rightArc = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.013, 8, 22, Math.PI), frameR);
  rightArc.rotation.z = -Math.PI * 0.5;
  rightArc.scale.set(1.16, 0.88, 1);
  head.add(rightArc);

  // Lưới đan mảnh
  const strMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.58 });
  for (let i = -3; i <= 3; i++) {
    const x = i * 0.032;
    const h = 0.29 * Math.sqrt(Math.max(0.1, 1 - (x / 0.13) ** 2));
    const v = new THREE.Mesh(new THREE.BoxGeometry(0.003, h, 0.003), strMat);
    v.position.x = x;
    head.add(v);
  }
  for (let j = -3; j <= 3; j++) {
    const y = j * 0.036;
    const w = 0.245 * Math.sqrt(Math.max(0.1, 1 - (y / 0.165) ** 2));
    const hbar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.003, 0.003), strMat);
    hbar.position.y = y;
    head.add(hbar);
  }
  g.add(head);
  g.scale.setScalar(scale);
  return g;
}

function makeShoeMesh(shoeData, scale = 1) {
  const g = new THREE.Group();
  const sh = shoeData || getShoe('pc65z4');
  const upperM = new THREE.MeshStandardMaterial({ color: sh.upper ?? 0xf1f5f9, roughness: 0.55 });
  const soleM = new THREE.MeshStandardMaterial({ color: sh.sole ?? 0xe2e8f0, roughness: 0.72 });
  const accM = new THREE.MeshStandardMaterial({ color: sh.accent ?? 0x38bdf8, metalness: 0.25, roughness: 0.4 });
  const gumM = new THREE.MeshStandardMaterial({ color: 0xca8a04, roughness: 0.85 });

  // Đế ngoài gum-rubber + đế giữa
  const gum = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.018, 0.13), gumM);
  gum.position.set(0.01, 0.009, 0);
  g.add(gum);
  const sole = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.04, 0.125), soleM);
  sole.position.set(0.005, 0.035, 0);
  g.add(sole);

  // Thân giày + mũi + cổ giày
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, 0.115), upperM);
  body.position.set(-0.02, 0.09, 0);
  g.add(body);
  const toe = new THREE.Mesh(new THREE.SphereGeometry(0.062, 12, 10), upperM);
  toe.scale.set(1.3, 0.72, 0.94);
  toe.position.set(0.11, 0.075, 0);
  g.add(toe);
  const ankle = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.06, 0.09, 10), accM);
  ankle.position.set(-0.08, 0.135, 0);
  g.add(ankle);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.022, 0.122), accM);
  stripe.position.set(0.0, 0.092, 0);
  stripe.rotation.z = -0.22;
  g.add(stripe);

  g.scale.setScalar(scale);
  return g;
}

function makeTrophyMesh(award) {
  const g = new THREE.Group();
  const tier = award?.tier || 'gold';
  const hex = tier === 'gold' ? 0xfacc15 : tier === 'silver' ? 0xe2e8f0 : 0xd97706;
  const em = tier === 'gold' ? 0x713f12 : tier === 'silver' ? 0x334155 : 0x451a03;
  const metalM = new THREE.MeshStandardMaterial({ color: hex, metalness: 0.88, roughness: 0.18, emissive: em, emissiveIntensity: 0.25 });
  const baseM = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.4 });
  const ribbonM = new THREE.MeshStandardMaterial({
    color: award?.modeId === 'olympic' ? 0x2563eb : award?.modeId === 'seagames' ? 0xdc2626 : 0x10b981,
    roughness: 0.65,
  });

  if (award?.awardKind === 'medal') {
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.026, 20), metalM);
    disc.rotation.x = Math.PI * 0.5;
    disc.position.y = 0.2;
    g.add(disc);
    const ribL = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.24, 0.012), ribbonM);
    ribL.position.set(-0.04, 0.38, 0);
    ribL.rotation.z = -0.2;
    g.add(ribL);
    const ribR = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.24, 0.012), ribbonM);
    ribR.position.set(0.04, 0.38, 0);
    ribR.rotation.z = 0.2;
    g.add(ribR);
    const stand = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 0.12), baseM);
    stand.position.y = 0.015;
    g.add(stand);
    return g;
  }

  // Cúp vô địch 3D (hoặc Cúp + Huy chương)
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.18), baseM);
  base.position.y = 0.04;
  g.add(base);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.05, 0.18, 12), metalM);
  stem.position.y = 0.16;
  g.add(stem);
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.055, 0.22, 18), metalM);
  bowl.position.y = 0.35;
  g.add(bowl);
  const handleL = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.012, 8, 14, Math.PI), metalM);
  handleL.position.set(-0.11, 0.36, 0);
  handleL.rotation.z = Math.PI * 0.5;
  g.add(handleL);
  const handleR = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.012, 8, 14, Math.PI), metalM);
  handleR.position.set(0.11, 0.36, 0);
  handleR.rotation.z = -Math.PI * 0.5;
  g.add(handleR);

  if (award?.awardKind === 'cup_and_medal') {
    const med = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.018, 16), metalM);
    med.rotation.x = Math.PI * 0.5;
    med.position.set(0.14, 0.1, 0.12);
    g.add(med);
  }
  return g;
}

const CAM_PRESETS = {
  overview: { pos: [0, 2.35, 6.2],   look: [0, 1.35, -0.8] },
  rackets:  { pos: [-2.1, 1.85, 3.0], look: [-2.1, 1.62, -1.6] },
  shoes:    { pos: [0.0, 1.35, 2.95], look: [0.0, 0.85, -1.4] },
  trophies: { pos: [2.25, 1.82, 2.95], look: [2.25, 1.48, -1.5] },
};

export class LockerRoom3D {
  constructor(canvas) {
    this.canvas = canvas;
    this.ok = false;
    this.running = false;
    this.rafId = 0;
    this.time = 0;
    this.preset = 'overview';
    this.yawOff = 0;
    this.pitchOff = 0;
    this.dragging = false;
    this.lastX = 0;
    this.lastY = 0;
    this.camPos = new THREE.Vector3(...CAM_PRESETS.overview.pos);
    this.camLook = new THREE.Vector3(...CAM_PRESETS.overview.look);
    this.dataKey = '';

    try {
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'low-power' });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
      this.renderer.shadowMap.enabled = false;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.15;
      this.ok = true;
    } catch (e) {
      this.ok = false;
      return;
    }

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x090f1d);
    this.scene.fog = new THREE.Fog(0x090f1d, 9, 18);
    this.camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 40);

    this.racketGroup = new THREE.Group();
    this.shoeGroup = new THREE.Group();
    this.trophyGroup = new THREE.Group();
    this.heroGroup = new THREE.Group();

    this.buildRoom();
    this.scene.add(this.racketGroup, this.shoeGroup, this.trophyGroup, this.heroGroup);

    this.bindInput();
    this.resize();
  }

  buildRoom() {
    // Ánh sáng studio ấm - lạnh chuẩn phòng trưng bày lông thủ
    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x2b1d12, 0.9);
    this.scene.add(hemi);
    const key = new THREE.DirectionalLight(0xffffff, 1.4);
    key.position.set(2.5, 4.8, 5.0);
    this.scene.add(key);
    const cyanL = new THREE.PointLight(0x38bdf8, 2.2, 8);
    cyanL.position.set(-2.3, 2.4, -0.3);
    this.scene.add(cyanL);
    const goldL = new THREE.PointLight(0xfacc15, 2.4, 8);
    goldL.position.set(2.4, 2.3, -0.2);
    this.scene.add(goldL);
    const mintL = new THREE.PointLight(0x53f2a3, 1.4, 6);
    mintL.position.set(0, 1.8, 1.2);
    this.scene.add(mintL);

    // Sàn gỗ + thảm trung tâm
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(11, 8),
      new THREE.MeshStandardMaterial({ map: makeWoodFloorTex(), roughness: 0.55, metalness: 0.08 }),
    );
    floor.rotation.x = -Math.PI * 0.5;
    this.scene.add(floor);
    const rug = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 0.018, 2.5),
      new THREE.MeshStandardMaterial({ color: 0x0b3b38, roughness: 0.9 }),
    );
    rug.position.set(0, 0.009, 0.15);
    this.scene.add(rug);

    // Vách sau + dải LED trang trí
    const backWall = new THREE.Mesh(
      new THREE.BoxGeometry(10.5, 3.8, 0.2),
      new THREE.MeshStandardMaterial({ map: makeWallPanelTex(), roughness: 0.72 }),
    );
    backWall.position.set(0, 1.9, -1.9);
    this.scene.add(backWall);

    const ledTop = new THREE.Mesh(
      new THREE.BoxGeometry(8.6, 0.06, 0.06),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
    );
    ledTop.position.set(0, 3.05, -1.78);
    this.scene.add(ledTop);
    const ledBot = new THREE.Mesh(
      new THREE.BoxGeometry(8.6, 0.04, 0.05),
      new THREE.MeshBasicMaterial({ color: 0x53f2a3 }),
    );
    ledBot.position.set(0, 0.22, -1.78);
    this.scene.add(ledBot);

    // Khung bảng giá treo vợt bên trái
    const rackBack = new THREE.Mesh(
      new THREE.BoxGeometry(3.15, 1.85, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x0b1220, roughness: 0.4, metalness: 0.35 }),
    );
    rackBack.position.set(-2.15, 1.68, -1.75);
    this.scene.add(rackBack);
    const rackRail = new THREE.Mesh(
      new THREE.BoxGeometry(2.95, 0.06, 0.16),
      new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.3 }),
    );
    rackRail.position.set(-2.15, 2.25, -1.68);
    this.scene.add(rackRail);

    // Kệ giày kính giữa phòng
    const shelfMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.25, metalness: 0.55 });
    for (let i = 0; i < 2; i++) {
      const sh = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.05, 0.58), shelfMat);
      sh.position.set(0, 0.62 + i * 0.56, -1.52);
      this.scene.add(sh);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.02, 0.02), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
      strip.position.set(0, 0.6 + i * 0.56, -1.24);
      this.scene.add(strip);
    }

    // Bục xoay trưng bày cây vợt đang cầm phía trước giữa
    const ped = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.52, 0.55, 28),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.32, metalness: 0.5 }),
    );
    ped.position.set(0, 0.275, 0.35);
    this.scene.add(ped);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.47, 0.015, 10, 36),
      new THREE.MeshBasicMaterial({ color: 0x53f2a3 }),
    );
    ring.rotation.x = Math.PI * 0.5;
    ring.position.set(0, 0.555, 0.35);
    this.scene.add(ring);

    // Tủ kính Cúp & Huy chương bên phải
    const cabBack = new THREE.Mesh(
      new THREE.BoxGeometry(2.65, 2.25, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x1a1510, roughness: 0.45, metalness: 0.3 }),
    );
    cabBack.position.set(2.3, 1.52, -1.75);
    this.scene.add(cabBack);
    const woodShelf = new THREE.MeshStandardMaterial({ color: 0x292524, roughness: 0.35, metalness: 0.55 });
    for (let row = 0; row < 3; row++) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.05, 0.56), woodShelf);
      s.position.set(2.3, 0.72 + row * 0.62, -1.48);
      this.scene.add(s);
      const gl = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.018, 0.02), new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
      gl.position.set(2.3, 0.7 + row * 0.62, -1.21);
      this.scene.add(gl);
    }
    const glassMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.08, side: THREE.DoubleSide });
    const glassFront = new THREE.Mesh(new THREE.PlaneGeometry(2.55, 2.2), glassMat);
    glassFront.position.set(2.3, 1.52, -1.2);
    this.scene.add(glassFront);
  }

  bindInput() {
    this.canvas.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
    });
    window.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      this.yawOff = Math.max(-0.9, Math.min(0.9, this.yawOff + (e.clientX - this.lastX) * 0.006));
      this.pitchOff = Math.max(-0.32, Math.min(0.32, this.pitchOff + (e.clientY - this.lastY) * 0.004));
      this.lastX = e.clientX;
      this.lastY = e.clientY;
    });
    window.addEventListener('pointerup', () => { this.dragging = false; });
  }

  setPreset(preset) {
    this.preset = CAM_PRESETS[preset] ? preset : 'overview';
    this.yawOff = 0;
    this.pitchOff = 0;
  }

  setData({ ownedRackets = [], ownedShoes = [], racketId = 'drivex12', shoeId = 'pc65z4', trophies = [] } = {}) {
    if (!this.ok) return;
    const key = `${ownedRackets.join(',')}|${ownedShoes.join(',')}|${racketId}|${shoeId}|${trophies.map((t) => t.id).join(',')}`;
    if (key === this.dataKey) return;
    this.dataKey = key;

    const clearGroup = (grp) => { while (grp.children.length) grp.remove(grp.children[0]); };
    clearGroup(this.racketGroup);
    clearGroup(this.shoeGroup);
    clearGroup(this.trophyGroup);
    clearGroup(this.heroGroup);

    // 1. Vợt đang trang bị trên bục xoay chính giữa
    const heroRk = makeRacketMesh(getRacket(racketId), 1.45);
    heroRk.position.set(0, 1.38, 0.35);
    heroRk.rotation.z = -0.2;
    this.heroGroup.add(heroRk);

    // 2. Giá treo tường: tối đa 10 cây vợt xếp 2 hàng gọn đẹp
    const showRk = ownedRackets.slice(0, 10);
    showRk.forEach((id, i) => {
      const m = makeRacketMesh(getRacket(id), 0.78);
      const col = i % 5;
      const row = Math.floor(i / 5);
      m.position.set(-3.35 + col * 0.6, row === 0 ? 1.88 : 1.08, -1.62);
      if (id === racketId) m.position.z = -1.48;
      this.racketGroup.add(m);
    });

    // 3. Kệ giày kính giữa phòng: tối đa 8 đôi xếp 2 tầng
    const showSh = ownedShoes.slice(0, 8);
    showSh.forEach((id, i) => {
      const m = makeShoeMesh(getShoe(id), id === shoeId ? 1.15 : 0.96);
      const col = i % 4;
      const row = Math.floor(i / 4);
      m.position.set(-0.62 + col * 0.42, 0.65 + row * 0.56, -1.48);
      m.rotation.y = -0.35;
      this.shoeGroup.add(m);
    });

    // 4. Tủ kính Cúp & Huy chương: tối đa 12 danh hiệu trên 3 tầng kệ
    const showTr = trophies.slice(0, 12);
    showTr.forEach((aw, i) => {
      const m = makeTrophyMesh(aw);
      const col = i % 4;
      const row = Math.floor(i / 4);
      m.scale.setScalar(0.95);
      m.position.set(1.42 + col * 0.58, 0.75 + row * 0.62, -1.48);
      this.trophyGroup.add(m);
    });
  }

  resize() {
    if (!this.ok || !this.canvas) return;
    const w = Math.max(240, this.canvas.clientWidth || this.canvas.parentElement?.clientWidth || 640);
    const h = Math.max(180, this.canvas.clientHeight || this.canvas.parentElement?.clientHeight || 360);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  start() {
    if (!this.ok || this.running) return;
    this.running = true;
    this.resize();
    let prev = performance.now();
    const tick = (now) => {
      if (!this.running) return;
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      this.time += dt;

      // Xoay nhẹ cây vợt hero trên bục đèn chiếu
      if (this.heroGroup.children[0]) {
        this.heroGroup.children[0].rotation.y = this.time * 0.85;
        this.heroGroup.children[0].position.y = 1.38 + Math.sin(this.time * 1.9) * 0.04;
      }
      // Chuyển động nhẹ lấp lánh cúp huy chương
      for (let i = 0; i < this.trophyGroup.children.length; i++) {
        this.trophyGroup.children[i].rotation.y = Math.sin(this.time * 0.9 + i * 0.7) * 0.25;
      }

      const tgt = CAM_PRESETS[this.preset] || CAM_PRESETS.overview;
      const tPos = new THREE.Vector3(
        tgt.pos[0] + Math.sin(this.yawOff) * 1.65,
        tgt.pos[1] + this.pitchOff * 1.2,
        tgt.pos[2] - (1 - Math.cos(this.yawOff)) * 0.45,
      );
      const tLook = new THREE.Vector3(...tgt.look);
      this.camPos.lerp(tPos, 1 - Math.exp(-dt * 5.2));
      this.camLook.lerp(tLook, 1 - Math.exp(-dt * 5.2));
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);

      this.renderer.render(this.scene, this.camera);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stop() {
    this.running = false;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.rafId = 0;
  }
}

export class PodiumScene3D {
  constructor(canvas) {
    this.canvas = canvas;
    this.ok = false;
    this.running = false;
    this.rafId = 0;
    this.time = 0;
    this.awardGrp = new THREE.Group();
    this.confetti = [];

    try {
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'low-power' });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.ok = true;
    } catch (e) {
      this.ok = false;
      return;
    }

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b1020);
    this.camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 30);
    this.camera.position.set(0, 2.25, 5.4);
    this.camera.lookAt(0, 1.15, 0);

    this.scene.add(new THREE.HemisphereLight(0xfef9c3, 0x0f172a, 1.0));
    const spot = new THREE.DirectionalLight(0xffffff, 1.7);
    spot.position.set(1.5, 5.5, 4.0);
    this.scene.add(spot);
    const goldPt = new THREE.PointLight(0xfacc15, 3.0, 9);
    goldPt.position.set(0, 2.8, 1.0);
    this.scene.add(goldPt);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 10),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.4 }),
    );
    floor.rotation.x = -Math.PI * 0.5;
    this.scene.add(floor);

    // Bục trao giải 3 bậc: Trái (#2), Giữa (#1), Phải (#3)
    const steps = [
      { x: 0,    h: 1.05, col: 0xfacc15 },
      { x: -1.35, h: 0.72, col: 0xcbd5e1 },
      { x: 1.35,  h: 0.52, col: 0xd97706 },
    ];
    for (const s of steps) {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(1.18, s.h, 0.96),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.45 }),
      );
      box.position.set(s.x, s.h * 0.5, 0);
      this.scene.add(box);
      const cap = new THREE.Mesh(
        new THREE.BoxGeometry(1.22, 0.08, 1.0),
        new THREE.MeshStandardMaterial({ color: s.col, metalness: 0.78, roughness: 0.22 }),
      );
      cap.position.set(s.x, s.h + 0.04, 0);
      this.scene.add(cap);
    }

    // Confetti bay chúc mừng
    const cGeo = new THREE.BoxGeometry(0.06, 0.06, 0.015);
    const cCols = [0xfacc15, 0x53f2a3, 0x38bdf8, 0xf87171, 0xf8fafc];
    for (let i = 0; i < 65; i++) {
      const mesh = new THREE.Mesh(cGeo, new THREE.MeshBasicMaterial({ color: cCols[i % cCols.length] }));
      mesh.position.set((Math.random() - 0.5) * 6.5, Math.random() * 4.2 + 0.4, (Math.random() - 0.5) * 2.5);
      mesh.userData = { vy: 0.55 + Math.random() * 0.65, spin: (Math.random() - 0.5) * 4 };
      this.confetti.push(mesh);
      this.scene.add(mesh);
    }

    this.scene.add(this.awardGrp);
  }

  show(ceremony) {
    if (!this.ok) return;
    while (this.awardGrp.children.length) this.awardGrp.remove(this.awardGrp.children[0]);
    const mesh = makeTrophyMesh(ceremony || { awardKind: 'cup', tier: 'gold' });
    const place = ceremony?.place || 1;
    const tx = place === 1 ? 0 : place === 2 ? -1.35 : 1.35;
    const ty = place === 1 ? 1.25 : place === 2 ? 0.92 : 0.72;
    mesh.scale.setScalar(2.15);
    mesh.position.set(tx, ty, 0);
    this.awardGrp.add(mesh);

    const w = Math.max(240, this.canvas.clientWidth || 620);
    const h = Math.max(160, this.canvas.clientHeight || 260);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();

    if (this.running) return;
    this.running = true;
    let prev = performance.now();
    const tick = (now) => {
      if (!this.running) return;
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      this.time += dt;
      if (this.awardGrp.children[0]) {
        this.awardGrp.children[0].rotation.y = this.time * 1.15;
        this.awardGrp.children[0].position.y = ty + Math.sin(this.time * 2.2) * 0.08;
      }
      for (const c of this.confetti) {
        c.position.y -= c.userData.vy * dt;
        c.rotation.x += c.userData.spin * dt;
        c.rotation.y += c.userData.spin * 0.7 * dt;
        if (c.position.y < 0.05) c.position.y = 4.2 + Math.random() * 0.5;
      }
      this.camera.position.x = Math.sin(this.time * 0.35) * 0.55;
      this.camera.lookAt(0, 1.15, 0);
      this.renderer.render(this.scene, this.camera);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stop() {
    this.running = false;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.rafId = 0;
  }
}
