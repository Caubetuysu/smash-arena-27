'use strict';
import * as THREE from '../vendor/three/three.module.js';
import { RoomEnvironment } from '../vendor/three/addons/environments/RoomEnvironment.js';
import { getRacket, getShoe } from './equipment.js?v=54';
import { createProRacketMesh, createProShoeMesh } from './render3d/equipment3d.js?v=54';
import { tryLoadEquipmentGlb } from './render3d/hybridAthlete.js?v=54';
import { loadHdriEnvironment } from './render3d/pipeline.js?v=54';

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
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.16;
      this.ok = true;
    } catch (e) {
      this.ok = false;
      return;
    }

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x090f1d);
    this.scene.fog = new THREE.Fog(0x090f1d, 9, 18);

    // RoomEnvironment IBL tức thì + nâng cấp bất đồng bộ sang Photo Studio HDRI (CC0 Poly Haven)
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const envScene = new RoomEnvironment();
      this._envRT = pmrem.fromScene(envScene, 0.04);
      this.scene.environment = this._envRT.texture;
      if ('environmentIntensity' in this.scene) this.scene.environmentIntensity = 0.88;
      envScene.dispose?.();
      pmrem.dispose();
    } catch (e) {}
    loadHdriEnvironment(this.renderer, this.scene, 'assets/env/photo_studio_01_1k.hdr', (rt) => {
      try { this._envRT?.dispose?.(); } catch (e) {}
      this._envRT = rt;
    });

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
    // Ánh sáng studio 3 điểm (Key + Fill + Rim) kết hợp RoomEnvironment IBL
    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x2b1d12, 0.65);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff8ee, 2.2);
    key.position.set(3.2, 4.6, 4.5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 14;
    key.shadow.camera.left = -4.5;
    key.shadow.camera.right = 4.5;
    key.shadow.camera.top = 4.0;
    key.shadow.camera.bottom = -1.5;
    key.shadow.bias = -0.0005;
    key.shadow.radius = 2.6;
    this.scene.add(key);

    const fill = new THREE.DirectionalLight(0xcce7ff, 0.95);
    fill.position.set(-3.8, 2.8, 3.6);
    this.scene.add(fill);

    const rim = new THREE.DirectionalLight(0x7dd3fc, 1.85);
    rim.position.set(0.4, 3.6, -2.8);
    this.scene.add(rim);

    // Đèn chiếu tâm điểm bục vợt hero + ánh vàng tủ cúp
    const heroSpot = new THREE.SpotLight(0xffffff, 6.5, 9, Math.PI / 5, 0.55, 1.2);
    heroSpot.position.set(0, 3.6, 1.8);
    heroSpot.target.position.set(0, 1.25, 0.35);
    this.scene.add(heroSpot, heroSpot.target);

    const goldL = new THREE.PointLight(0xfacc15, 2.6, 8);
    goldL.position.set(2.4, 2.3, -0.2);
    this.scene.add(goldL);

    // Sàn gỗ + thảm trung tâm (nâng cấp bất đồng bộ sang WoodFloor001 PBR CC0 ambientCG)
    const floorMat = new THREE.MeshStandardMaterial({
      map: makeWoodFloorTex(),
      roughness: 0.48,
      metalness: 0.10,
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(11, 8), floorMat);
    floor.rotation.x = -Math.PI * 0.5;
    floor.receiveShadow = true;
    this.scene.add(floor);
    try {
      const texL = new THREE.TextureLoader();
      const maxAniso = this.renderer.capabilities?.getMaxAnisotropy?.() || 8;
      const woodPack = { map: null, normalMap: null, roughnessMap: null, pending: 3 };
      const applyWood = () => {
        if (woodPack.pending > 0 || !woodPack.map || !woodPack.normalMap || !woodPack.roughnessMap) return;
        floorMat.map = woodPack.map;
        floorMat.normalMap = woodPack.normalMap;
        floorMat.normalScale = new THREE.Vector2(0.42, 0.42);
        floorMat.roughnessMap = woodPack.roughnessMap;
        floorMat.color.setHex(0xa67c52);
        floorMat.roughness = 0.68;
        floorMat.needsUpdate = true;
      };
      const loadMap = (key, file, isColor) => {
        texL.load(
          `assets/textures/wood/${file}`,
          (t) => {
            t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
            t.wrapS = t.wrapT = THREE.RepeatWrapping;
            t.repeat.set(4, 3);
            t.anisotropy = Math.min(8, maxAniso);
            woodPack[key] = t;
            woodPack.pending--;
            applyWood();
          },
          undefined,
          () => { woodPack.pending--; }
        );
      };
      loadMap('map', 'WoodFloor001_1K-JPG_Color.jpg', true);
      loadMap('normalMap', 'WoodFloor001_1K-JPG_NormalGL.jpg', false);
      loadMap('roughnessMap', 'WoodFloor001_1K-JPG_Roughness.jpg', false);
    } catch (e) {}
    const rug = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 0.018, 2.5),
      new THREE.MeshStandardMaterial({ color: 0x0b3b38, roughness: 0.88 }),
    );
    rug.position.set(0, 0.009, 0.15);
    rug.receiveShadow = true;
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
      sh.receiveShadow = true;
      this.scene.add(sh);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.02, 0.02), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
      strip.position.set(0, 0.6 + i * 0.56, -1.24);
      this.scene.add(strip);
    }

    // Bục xoay trưng bày cây vợt đang cầm phía trước giữa
    const ped = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.52, 0.55, 28),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.28, metalness: 0.58 }),
    );
    ped.position.set(0, 0.275, 0.35);
    ped.castShadow = true;
    ped.receiveShadow = true;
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

    // 1. Vợt đang trang bị trên bục xoay chính giữa (đồng nhất 100% với model cầm tay trên sân)
    const heroRk = createProRacketMesh(getRacket(racketId), { scale: 1.72, centerY: true, castShadow: true });
    heroRk.position.set(0, 1.38, 0.35);
    heroRk.rotation.z = -0.2;
    this.heroGroup.add(heroRk);
    tryLoadEquipmentGlb('rackets', racketId, heroRk);

    // 2. Giá treo tường: tối đa 10 cây vợt xếp 2 hàng gọn đẹp
    const showRk = ownedRackets.slice(0, 10);
    showRk.forEach((id, i) => {
      const m = createProRacketMesh(getRacket(id), { scale: 0.92, centerY: true, castShadow: true });
      const col = i % 5;
      const row = Math.floor(i / 5);
      m.position.set(-3.35 + col * 0.6, row === 0 ? 1.88 : 1.08, -1.62);
      if (id === racketId) m.position.z = -1.48;
      this.racketGroup.add(m);
      tryLoadEquipmentGlb('rackets', id, m);
    });

    // 3. Kệ giày kính giữa phòng: tối đa 8 đôi xếp 2 tầng (đồng nhất 100% với giày mang dưới chân)
    const showSh = ownedShoes.slice(0, 8);
    showSh.forEach((id, i) => {
      const m = createProShoeMesh(getShoe(id), { scale: id === shoeId ? 1.28 : 1.08, displayMode: true });
      const col = i % 4;
      const row = Math.floor(i / 4);
      m.position.set(-0.62 + col * 0.42, 0.648 + row * 0.56, -1.48);
      m.rotation.y = -0.35;
      this.shoeGroup.add(m);
      tryLoadEquipmentGlb('shoes', id, m);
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

const PODIUM_KITS = {
  VN: { shirt: 0xdc2626, accent: 0xfacc15, shorts: 0x7f1d1d },
  CN: { shirt: 0xdc2626, accent: 0xfde047, shorts: 0x111827 },
  MY: { shirt: 0xfacc15, accent: 0x111827, shorts: 0x0f172a },
  ID: { shirt: 0xef4444, accent: 0xf8fafc, shorts: 0x111827 },
  JP: { shirt: 0xe11d48, accent: 0xf8fafc, shorts: 0x0f172a },
  DK: { shirt: 0xc8102e, accent: 0xf8fafc, shorts: 0x7f1d1d },
  KR: { shirt: 0xf8fafc, accent: 0x1d4ed8, shorts: 0x0f172a },
  TW: { shirt: 0x1d4ed8, accent: 0xef4444, shorts: 0x0f172a },
  TH: { shirt: 0x1e3a8a, accent: 0xef4444, shorts: 0x0f172a },
  IN: { shirt: 0x2563eb, accent: 0xf97316, shorts: 0x0f172a },
  GB: { shirt: 0x1e3a8a, accent: 0xdc2626, shorts: 0x0f172a },
  FR: { shirt: 0x1d4ed8, accent: 0xef4444, shorts: 0x0f172a },
  SG: { shirt: 0xef4444, accent: 0xf8fafc, shorts: 0x7f1d1d },
};

const ARENA_CEREMONY_BG = {
  olympic:  { bg: 0x1a1036, glow: 0xa855f7, ring: 0xfacc15 },
  seagames: { bg: 0x2b0c16, glow: 0xef4444, ring: 0xfde047 },
  worlds:   { bg: 0x220a14, glow: 0xbe123c, ring: 0xfbbf24 },
  regional: { bg: 0x0b2238, glow: 0x0ea5e9, ring: 0x7dd3fc },
  wtf:      { bg: 0x14110b, glow: 0xd97706, ring: 0xfbbf24 },
  default:  { bg: 0x0c1e24, glow: 0x10b981, ring: 0xfacc15 },
};

function makePodiumPlaqueTex(num, accentHex) {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 192;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 256, 192);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 236, 172);
  ctx.fillStyle = accentHex;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 124px system-ui, sans-serif';
  ctx.fillText(String(num), 128, 102);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeFlagBannerTex(code = 'VN') {
  const c = String(code || 'VN').toUpperCase();
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 160;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(0, 0, 256, 160);
  if (c === 'VN') {
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
      const b = a + Math.PI / 5;
      ctx.lineTo(128 + Math.cos(a) * 44, 80 + Math.sin(a) * 44);
      ctx.lineTo(128 + Math.cos(b) * 18, 80 + Math.sin(b) * 18);
    }
    ctx.closePath(); ctx.fill();
  } else if (c === 'JP') {
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 256, 160);
    ctx.fillStyle = '#bc002d'; ctx.beginPath(); ctx.arc(128, 80, 44, 0, Math.PI * 2); ctx.fill();
  } else if (c === 'DK') {
    ctx.fillStyle = '#c8102e'; ctx.fillRect(0, 0, 256, 160);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(72, 0, 28, 160); ctx.fillRect(0, 66, 256, 28);
  } else if (c === 'KR') {
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 256, 160);
    ctx.fillStyle = '#cd2e3a'; ctx.beginPath(); ctx.arc(128, 80, 38, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#0047a0'; ctx.beginPath(); ctx.arc(128, 80, 38, 0, Math.PI); ctx.fill();
  } else if (c === 'ID' || c === 'SG') {
    ctx.fillStyle = '#ef4444'; ctx.fillRect(0, 0, 256, 80);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 80, 256, 80);
    if (c === 'SG') {
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(54, 40, 22, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(62, 40, 18, 0, Math.PI * 2); ctx.fill();
    }
  } else if (c === 'TH') {
    ctx.fillStyle = '#ef4444'; ctx.fillRect(0, 0, 256, 160);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 26, 256, 108);
    ctx.fillStyle = '#1e3a8a'; ctx.fillRect(0, 52, 256, 56);
  } else if (c === 'MY') {
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#cc0001' : '#ffffff';
      ctx.fillRect(0, i * 20, 256, 20);
    }
    ctx.fillStyle = '#010066'; ctx.fillRect(0, 0, 128, 80);
    ctx.fillStyle = '#ffcc00'; ctx.beginPath(); ctx.arc(54, 40, 20, 0, Math.PI * 2); ctx.fill();
  } else if (c === 'CN') {
    ctx.fillStyle = '#de2910'; ctx.fillRect(0, 0, 256, 160);
    ctx.fillStyle = '#ffde00'; ctx.beginPath(); ctx.arc(48, 46, 20, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(82, 22, 6, 0, Math.PI * 2); ctx.arc(92, 38, 6, 0, Math.PI * 2); ctx.arc(82, 58, 6, 0, Math.PI * 2); ctx.fill();
  } else if (c === 'FR') {
    ctx.fillStyle = '#0055a4'; ctx.fillRect(0, 0, 86, 160);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(86, 0, 84, 160);
    ctx.fillStyle = '#ef4135'; ctx.fillRect(170, 0, 86, 160);
  } else if (c === 'IN') {
    ctx.fillStyle = '#ff9933'; ctx.fillRect(0, 0, 256, 54);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 54, 256, 52);
    ctx.fillStyle = '#138808'; ctx.fillRect(0, 106, 256, 54);
    ctx.strokeStyle = '#000080'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(128, 80, 18, 0, Math.PI * 2); ctx.stroke();
  } else if (c === 'TW') {
    ctx.fillStyle = '#fe0000'; ctx.fillRect(0, 0, 256, 160);
    ctx.fillStyle = '#000095'; ctx.fillRect(0, 0, 128, 80);
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(64, 40, 18, 0, Math.PI * 2); ctx.fill();
  } else if (c === 'GB') {
    ctx.fillStyle = '#012169'; ctx.fillRect(0, 0, 256, 160);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 26; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(256, 160); ctx.moveTo(256, 0); ctx.lineTo(0, 160); ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.fillRect(108, 0, 40, 160); ctx.fillRect(0, 60, 256, 40);
    ctx.fillStyle = '#c8102e'; ctx.fillRect(116, 0, 24, 160); ctx.fillRect(0, 68, 256, 24);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makePodiumAthlete(entry, place = 1, award = null) {
  const g = new THREE.Group();
  const kit = PODIUM_KITS[String(entry?.country || 'VN').toUpperCase()] || PODIUM_KITS.VN;
  const skinM = new THREE.MeshStandardMaterial({ color: 0xf1c29b, roughness: 0.65 });
  const shirtM = new THREE.MeshStandardMaterial({ color: kit.shirt, roughness: 0.45 });
  const accM = new THREE.MeshStandardMaterial({ color: kit.accent, roughness: 0.4 });
  const shortsM = new THREE.MeshStandardMaterial({ color: kit.shorts, roughness: 0.6 });
  const hairM = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.75 });
  const shoeM = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });

  // Chân & giày
  for (const sx of [-0.11, 0.11]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.052, 0.44, 10), skinM);
    leg.position.set(sx, 0.24, 0);
    g.add(leg);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.07, 0.2), shoeM);
    shoe.position.set(sx, 0.035, 0.03);
    g.add(shoe);
  }
  // Quần + thân áo quốc gia + sọc ngực
  const shorts = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.2), shortsM);
  shorts.position.y = 0.52;
  g.add(shorts);
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.44, 0.22), shirtM);
  torso.position.y = 0.82;
  g.add(torso);
  const sash = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.07, 0.23), accM);
  sash.position.y = 0.87;
  g.add(sash);
  // Đầu & tóc
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.135, 14, 12), skinM);
  head.position.y = 1.22;
  g.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), hairM);
  hair.position.set(0, 1.24, -0.01);
  g.add(hair);

  // Tay: #1 giơ cao ăn mừng chữ V cầm Cúp/Huy chương; #2/#3 giơ tay vỗ tay/chào
  const armL = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.038, 0.44, 8), skinM);
  const armR = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.038, 0.44, 8), skinM);
  if (place === 1) {
    armL.position.set(-0.27, 1.18, 0.02); armL.rotation.z = 0.42;
    armR.position.set(0.27, 1.18, 0.02); armR.rotation.z = -0.42;
    const cup = makeTrophyMesh(award || { awardKind: 'cup', tier: 'gold' });
    cup.scale.setScalar(1.18);
    cup.position.set(0, 1.38, 0.08);
    cup.name = 'heldAward';
    g.add(cup);
  } else {
    armL.position.set(-0.24, 0.84, 0.08); armL.rotation.z = 0.2; armL.rotation.x = -0.45;
    armR.position.set(0.24, 0.84, 0.08); armR.rotation.z = -0.2; armR.rotation.x = -0.45;
    // Đeo huy chương trước ngực cho hạng 2 / hạng 3
    const mCol = place === 2 ? 0xe2e8f0 : 0xd97706;
    const med = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.065, 0.02, 16),
      new THREE.MeshStandardMaterial({ color: mCol, metalness: 0.85, roughness: 0.2 }),
    );
    med.rotation.x = Math.PI * 0.5;
    med.position.set(0, 0.86, 0.13);
    g.add(med);
  }
  g.add(armL, armR);
  return g;
}

export class PodiumScene3D {
  constructor(canvas) {
    this.canvas = canvas;
    this.ok = false;
    this.running = false;
    this.rafId = 0;
    this.time = 0;
    this.awardGrp = new THREE.Group();
    this.flagGrp = new THREE.Group();
    this.confetti = [];

    try {
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'low-power' });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.3;
      this.ok = true;
    } catch (e) {
      this.ok = false;
      return;
    }

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x1a1036);
    this.camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 35);
    this.camera.position.set(0, 2.35, 6.1);
    this.camera.lookAt(0, 1.4, 0);

    this.scene.add(new THREE.HemisphereLight(0xfef9c3, 0x1e1b4b, 1.35));
    const key = new THREE.DirectionalLight(0xffffff, 2.0);
    key.position.set(2.0, 6.0, 5.0);
    this.scene.add(key);
    this.glowPt = new THREE.PointLight(0xfacc15, 4.2, 12);
    this.glowPt.position.set(0, 3.6, 1.8);
    this.scene.add(this.glowPt);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 12),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.45 }),
    );
    floor.rotation.x = -Math.PI * 0.5;
    this.scene.add(floor);

    this.stageRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.35, 0.045, 10, 48),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 }),
    );
    this.stageRing.rotation.x = Math.PI * 0.5;
    this.stageRing.position.y = 0.03;
    this.scene.add(this.stageRing);

    // Bục trao giải 3 bậc có bảng số 1 - 2 - 3 rõ nét
    const steps = [
      { n: 1, x: 0,     h: 1.05, col: 0xfacc15, hex: '#facc15' },
      { n: 2, x: -1.35, h: 0.74, col: 0xe2e8f0, hex: '#e2e8f0' },
      { n: 3, x: 1.35,  h: 0.54, col: 0xd97706, hex: '#f59e0b' },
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
        new THREE.MeshStandardMaterial({ color: s.col, metalness: 0.8, roughness: 0.2 }),
      );
      cap.position.set(s.x, s.h + 0.04, 0);
      this.scene.add(cap);
      const plaque = new THREE.Mesh(
        new THREE.PlaneGeometry(0.62, Math.min(0.46, s.h * 0.72)),
        new THREE.MeshBasicMaterial({ map: makePodiumPlaqueTex(s.n, s.hex) }),
      );
      plaque.position.set(s.x, s.h * 0.52, 0.486);
      this.scene.add(plaque);
    }

    // Confetti bay chúc mừng
    const cGeo = new THREE.BoxGeometry(0.07, 0.07, 0.015);
    const cCols = [0xfacc15, 0x53f2a3, 0x38bdf8, 0xf87171, 0xf8fafc, 0xc084fc];
    for (let i = 0; i < 80; i++) {
      const mesh = new THREE.Mesh(cGeo, new THREE.MeshBasicMaterial({ color: cCols[i % cCols.length] }));
      mesh.position.set((Math.random() - 0.5) * 7.2, Math.random() * 4.5 + 0.3, (Math.random() - 0.5) * 2.8);
      mesh.userData = { vy: 0.6 + Math.random() * 0.7, spin: (Math.random() - 0.5) * 4.5 };
      this.confetti.push(mesh);
      this.scene.add(mesh);
    }

    this.scene.add(this.flagGrp, this.awardGrp);
  }

  resize() {
    if (!this.ok || !this.canvas) return;
    const w = Math.max(260, this.canvas.clientWidth || this.canvas.parentElement?.clientWidth || 660);
    const h = Math.max(200, this.canvas.clientHeight || this.canvas.parentElement?.clientHeight || 300);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  show(ceremony) {
    if (!this.ok) return;
    const pal = ARENA_CEREMONY_BG[ceremony?.arena] || ARENA_CEREMONY_BG.default;
    this.scene.background.setHex(pal.bg);
    this.glowPt.color.setHex(pal.glow);
    this.stageRing.material.color.setHex(pal.ring);

    while (this.awardGrp.children.length) this.awardGrp.remove(this.awardGrp.children[0]);
    while (this.flagGrp.children.length) this.flagGrp.remove(this.flagGrp.children[0]);

    const pod = Array.isArray(ceremony?.podium) && ceremony.podium.length >= 3
      ? ceremony.podium
      : [
          { name: 'Vô địch', country: 'VN' },
          { name: 'Á quân', country: 'KR' },
          { name: 'Hạng 3', country: 'JP' },
        ];
    const slots = [
      { idx: 0, place: 1, x: 0,     yTop: 1.13, flagH: 2.95 },
      { idx: 1, place: 2, x: -1.35, yTop: 0.82, flagH: 2.55 },
      { idx: 2, place: 3, x: 1.35,  yTop: 0.62, flagH: 2.35 },
    ];
    for (const s of slots) {
      const entry = pod[s.idx];
      const ath = makePodiumAthlete(entry, s.place, ceremony);
      ath.position.set(s.x, s.yTop, 0);
      ath.userData = { baseY: s.yTop, place: s.place };
      this.awardGrp.add(ath);

      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.02, 0.02, s.flagH + 0.35, 8),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.8, roughness: 0.25 }),
      );
      pole.position.set(s.x, (s.flagH + 0.35) * 0.5, -0.95);
      this.flagGrp.add(pole);
      const banner = new THREE.Mesh(
        new THREE.PlaneGeometry(0.95, 0.6),
        new THREE.MeshBasicMaterial({ map: makeFlagBannerTex(entry.country), side: THREE.DoubleSide }),
      );
      banner.position.set(s.x, s.flagH - 0.12, -0.92);
      this.flagGrp.add(banner);
    }

    this.resize();
    requestAnimationFrame(() => this.resize());

    if (this.running) return;
    this.running = true;
    let prev = performance.now();
    const tick = (now) => {
      if (!this.running) return;
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      this.time += dt;
      for (const ath of this.awardGrp.children) {
        if (ath.userData.place === 1) {
          ath.position.y = ath.userData.baseY + Math.abs(Math.sin(this.time * 3.1)) * 0.06;
          const held = ath.getObjectByName('heldAward');
          if (held) held.rotation.y = this.time * 1.4;
        } else {
          ath.position.y = ath.userData.baseY + Math.sin(this.time * 1.8 + ath.userData.place) * 0.015;
        }
      }
      for (const c of this.confetti) {
        c.position.y -= c.userData.vy * dt;
        c.rotation.x += c.userData.spin * dt;
        c.rotation.y += c.userData.spin * 0.7 * dt;
        if (c.position.y < 0.05) c.position.y = 4.4 + Math.random() * 0.5;
      }
      this.camera.position.x = Math.sin(this.time * 0.35) * 0.62;
      this.camera.lookAt(0, 1.4, 0);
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
