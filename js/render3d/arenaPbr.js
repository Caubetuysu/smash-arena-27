'use strict';
import * as THREE from '../../vendor/three/three.module.js';

/* ============================================================
   Arena PBR & Hiệu ứng Sân đấu chuẩn BWF (Smash Arena 27 · v43)
   - PBR normalMap & roughnessMap cho thảm sân Taraflex PVC
   - Shader nón sáng volumetric mềm mại (Fresnel + vertical falloff)
   - Bảng LED A-board chạy vòng vô tận bằng UV offset (0 chi phí vẽ)
   - Hệ thống lưới cầu lông chuẩn BWF có rung sóng lan theo điểm chạm
   - Đèn flash máy ảnh khán đài (THREE.Points + AdditiveBlending)
   ============================================================ */

function fastHash2D(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = ((h ^ (h >> 13)) * 1274126177) | 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

export function makeCourtPbrMaps(maxAnisotropy = 8) {
  const aniso = Math.max(1, maxAnisotropy || 8);

  // 1) Normal map hạt nhám cao su chống trượt (1024×1024, tileable)
  const nSize = 1024;
  const nCv = document.createElement('canvas');
  nCv.width = nSize;
  nCv.height = nSize;
  const nCtx = nCv.getContext('2d');
  const nImg = nCtx.createImageData(nSize, nSize);
  const data = nImg.data;
  const heights = new Float32Array(nSize * nSize);

  for (let y = 0; y < nSize; y++) {
    const wy = y * nSize;
    for (let x = 0; x < nSize; x++) {
      // Pebble micro-grain (2×2 cell blending for subtle rounded rubber dimples)
      const cx = x >> 1;
      const cy = y >> 1;
      const fx = (x & 1) * 0.5 + 0.25;
      const fy = (y & 1) * 0.5 + 0.25;
      const baseNoise = fastHash2D(cx & 511, cy & 511);
      const fine = fastHash2D(x, y) * 0.25;
      const dimple = Math.sin(fx * Math.PI) * Math.sin(fy * Math.PI) * 0.35;
      // Vertical roll groove faintly aligned along Z
      const groove = (x % 256 < 2) ? -0.45 : 0.0;
      heights[wy + x] = baseNoise * 0.55 + fine + dimple * baseNoise + groove;
    }
  }

  const strength = 2.0;
  for (let y = 0; y < nSize; y++) {
    const yUp = ((y - 1) & (nSize - 1)) * nSize;
    const yDn = ((y + 1) & (nSize - 1)) * nSize;
    const wy = y * nSize;
    for (let x = 0; x < nSize; x++) {
      const xLt = (x - 1) & (nSize - 1);
      const xRt = (x + 1) & (nSize - 1);
      const dx = (heights[wy + xRt] - heights[wy + xLt]) * strength;
      const dy = (heights[yDn + x] - heights[yUp + x]) * strength;
      const dz = 1.0;
      const invLen = 1.0 / Math.hypot(dx, dy, dz);
      const o = (wy + x) * 4;
      data[o] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      data[o + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      data[o + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      data[o + 3] = 255;
    }
  }
  nCtx.putImageData(nImg, 0, 0);

  const normalMap = new THREE.CanvasTexture(nCv);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(3, 6);
  normalMap.anisotropy = aniso;

  // 2) Roughness map (1024×2048): cao su nền ~0.48–0.55, giữa sân/vùng giao cầu bóng mờ hơn (~0.37–0.42)
  const rW = 1024;
  const rH = 2048;
  const rCv = document.createElement('canvas');
  rCv.width = rW;
  rCv.height = rH;
  const rCtx = rCv.getContext('2d');
  rCtx.fillStyle = '#858585'; // ~0.52 base matte rubber
  rCtx.fillRect(0, 0, rW, rH);

  // Subtle ambient wear across center court & service boxes from shoe polish
  const centerGlow = rCtx.createRadialGradient(rW * 0.5, rH * 0.5, rW * 0.06, rW * 0.5, rH * 0.5, rH * 0.44);
  centerGlow.addColorStop(0, '#626262'); // ~0.38 satin sheen
  centerGlow.addColorStop(0.55, '#767676');
  centerGlow.addColorStop(1, '#8f8f8f'); // ~0.56 outer apron
  rCtx.fillStyle = centerGlow;
  rCtx.fillRect(0, 0, rW, rH);

  // Near & far base/service footwork burnishing zones
  for (const cy of [rH * 0.27, rH * 0.73]) {
    const zg = rCtx.createRadialGradient(rW * 0.5, cy, 20, rW * 0.5, cy, rW * 0.42);
    zg.addColorStop(0, 'rgba(92, 92, 92, 0.55)'); // ~0.36
    zg.addColorStop(1, 'rgba(130, 130, 130, 0)');
    rCtx.fillStyle = zg;
    rCtx.fillRect(0, cy - rW * 0.45, rW, rW * 0.9);
  }

  // Fine directional vinyl grain
  for (let i = 0; i < 6000; i++) {
    const rx = fastHash2D(i, 17) * rW;
    const ry = fastHash2D(i, 53) * rH;
    rCtx.fillStyle = (i & 1) === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)';
    rCtx.fillRect(rx, ry, 5, 2);
  }

  // Subtle shoe scuff streaks near center & mid-court
  rCtx.lineWidth = 3;
  for (let i = 0; i < 42; i++) {
    const sx = rW * (0.20 + fastHash2D(i, 101) * 0.60);
    const sy = rH * (0.16 + fastHash2D(i, 131) * 0.68);
    const dx = (fastHash2D(i, 163) - 0.5) * 44;
    const dy = (fastHash2D(i, 197) - 0.5) * 58;
    rCtx.strokeStyle = i % 3 === 0 ? 'rgba(84,84,84,0.28)' : 'rgba(165,165,165,0.20)';
    rCtx.beginPath();
    rCtx.moveTo(sx, sy);
    rCtx.quadraticCurveTo(sx + dx * 0.5 + 8, sy + dy * 0.5, sx + dx, sy + dy);
    rCtx.stroke();
  }

  // Matte seam lines between the 4 Taraflex rolls
  rCtx.fillStyle = '#b8b8b8';
  for (let r = 1; r < 4; r++) {
    rCtx.fillRect(Math.round((rW / 4) * r) - 2, 0, 4, rH);
  }

  const roughnessMap = new THREE.CanvasTexture(rCv);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = aniso;

  return { normalMap, roughnessMap };
}

export function makeVolumetricConeMaterial(colorHex) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex ?? 0xbae6fd) },
      uOpacity: { value: 0.085 },
    },
    vertexShader: /* glsl */`
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */`
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vec3 n = normalize(vNormalView);
        vec3 v = normalize(vViewPos);
        float edge = pow(abs(dot(n, v)), 1.65);
        float vert = smoothstep(0.0, 0.45, vUv.y) * smoothstep(1.0, 0.88, vUv.y);
        float alpha = uOpacity * edge * vert;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
}

function drawLedRibbon(ctx, W, H, items, accentCss) {
  ctx.fillStyle = '#070d18';
  ctx.fillRect(0, 0, W, H);
  const bw = W / items.length;
  items.forEach((it, i) => {
    const x = i * bw;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x + 2, 0, bw - 4, H);
    ctx.clip();

    const g = ctx.createLinearGradient(x, 0, x, H);
    g.addColorStop(0, it.bg);
    g.addColorStop(0.5, it.bg2 || it.bg);
    g.addColorStop(1, '#09111f');
    ctx.fillStyle = g;
    ctx.fillRect(x + 2, 0, bw - 4, H);

    // Subtle LED scanline sheen
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(x + 2, 6, bw - 4, H * 0.16);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    for (let sy = 10; sy < H; sy += 8) {
      ctx.fillRect(x + 2, sy, bw - 4, 2);
    }

    // Luminous top/bottom accent strips
    ctx.fillStyle = it.strip || accentCss || '#53f2a3';
    ctx.fillRect(x + 2, 0, bw - 4, 6);
    ctx.fillRect(x + 2, H - 6, bw - 4, 6);

    ctx.fillStyle = it.fg || '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 ${Math.round(H * 0.34)}px "Be Vietnam Pro", system-ui, sans-serif`;
    ctx.fillText(it.text, x + bw / 2, H * 0.52, bw - 26);
    ctx.restore();
  });
}

export function createLedBoardTextures(theme, maxAnisotropy = 8) {
  const aniso = Math.max(1, maxAnisotropy || 8);
  const bCv = document.createElement('canvas');
  bCv.width = 2048;
  bCv.height = 128;
  const bCtx = bCv.getContext('2d');

  const sCv = document.createElement('canvas');
  sCv.width = 2048;
  sCv.height = 128;
  const sCtx = sCv.getContext('2d');

  const backTex = new THREE.CanvasTexture(bCv);
  backTex.colorSpace = THREE.SRGBColorSpace;
  backTex.wrapS = THREE.RepeatWrapping;
  backTex.wrapT = THREE.ClampToEdgeWrapping;
  backTex.anisotropy = aniso;

  const sideTex = new THREE.CanvasTexture(sCv);
  sideTex.colorSpace = THREE.SRGBColorSpace;
  sideTex.wrapS = THREE.RepeatWrapping;
  sideTex.wrapT = THREE.ClampToEdgeWrapping;
  sideTex.anisotropy = aniso;

  function redraw(th) {
    const t = th || theme || {};
    const accent = t.accentCss || '#53f2a3';
    const backItems = [
      { text: 'SMASH ARENA 27', bg: '#0f172a', bg2: '#134e4a', fg: '#f8fafc', strip: accent },
      { text: t.endLogo || 'PHUOC THANH', bg: '#991b1b', bg2: '#450a0a', fg: '#fde68a', strip: accent },
      { text: 'PT NEX PRO', bg: '#0369a1', bg2: '#0c4a6e', fg: '#e0f2fe', strip: '#38bdf8' },
      { text: 'BWF WORLD TOUR', bg: '#1e3a8a', bg2: '#0f172a', fg: '#ffffff', strip: '#facc15' },
      { text: 'SMASH ARENA 27', bg: '#0f172a', bg2: '#1d4ed8', fg: '#53f2a3', strip: accent },
      { text: t.sbTag || 'S1000', bg: '#0f766e', bg2: '#064e3b', fg: '#bef264', strip: '#fde047' },
      { text: 'VOLTARA', bg: '#0e7490', bg2: '#083344', fg: '#bef264', strip: '#38bdf8' },
      { text: 'NUSADAYA', bg: '#be123c', bg2: '#4c0519', fg: '#ffffff', strip: accent },
    ];
    const sideItems = [
      { text: 'SMASH ARENA 27', bg: '#0f172a', bg2: '#0e7490', fg: '#f8fafc', strip: accent },
      { text: t.endLogo || 'PHUOC THANH', bg: '#991b1b', bg2: '#450a0a', fg: '#fde68a', strip: '#fde047' },
      { text: 'PT NEX', bg: '#0284c7', bg2: '#0c4a6e', fg: '#ffffff', strip: accent },
      { text: 'MILOKA', bg: '#be123c', bg2: '#881337', fg: '#ffffff', strip: '#fb7185' },
      { text: 'SMASH ARENA 27', bg: '#1e293b', bg2: '#0f766e', fg: '#53f2a3', strip: accent },
      { text: 'VOLTARA', bg: '#0f766e', bg2: '#042f2e', fg: '#bef264', strip: '#38bdf8' },
    ];
    drawLedRibbon(bCtx, 2048, 128, backItems, accent);
    drawLedRibbon(sCtx, 2048, 128, sideItems, accent);
    backTex.needsUpdate = true;
    sideTex.needsUpdate = true;
  }

  redraw(theme);
  return { backTex, sideTex, redraw };
}

function drawCrispNetTexture(ctx, W, H) {
  ctx.clearRect(0, 0, W, H);
  // Subtle dark cord tint backing for legibility against bright floor
  ctx.fillStyle = 'rgba(12, 18, 28, 0.14)';
  ctx.fillRect(0, 0, W, H);

  // Crisp square mesh cells (~16x16 px grid)
  const stepX = 16;
  const stepY = 16;
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.72)';
  ctx.lineWidth = 2.0;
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

  // White woven top hem + stitched shadow line
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, W, 20);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
  ctx.fillRect(0, 20, W, 3);

  // Side & bottom reinforcement tapes
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 0, 12, H);
  ctx.fillRect(W - 12, 0, 12, H);
  ctx.fillRect(0, H - 10, W, 10);
}

export function createNetSystem(PH) {
  const netGroup = new THREE.Group();
  const cv = document.createElement('canvas');
  cv.width = 1024;
  cv.height = 192;
  drawCrispNetTexture(cv.getContext('2d'), 1024, 192);
  const netTex = new THREE.CanvasTexture(cv);
  netTex.colorSpace = THREE.SRGBColorSpace;
  netTex.anisotropy = 8;

  // High-subdivision net plane with exact BWF sag (1.55m -> 1.524m)
  const netGeo = new THREE.PlaneGeometry(PH.COURT_W + 0.06, 0.76, 48, 8);
  const nPos = netGeo.attributes.position;
  for (let i = 0; i < nPos.count; i++) {
    const x = nPos.getX(i);
    const frac = Math.min(1, Math.abs(x) / PH.HALF_W);
    const sag = (1 - frac * frac) * (PH.NET_H - PH.NET_H_CENTER);
    nPos.setY(i, nPos.getY(i) - sag);
  }
  nPos.needsUpdate = true;
  netGeo.computeVertexNormals();

  const netRestY = new Float32Array(nPos.count);
  const netRestZ = new Float32Array(nPos.count);
  for (let i = 0; i < nPos.count; i++) {
    netRestY[i] = nPos.getY(i);
    netRestZ[i] = nPos.getZ(i);
  }

  const netMesh = new THREE.Mesh(
    netGeo,
    new THREE.MeshStandardMaterial({
      map: netTex,
      transparent: true,
      alphaTest: 0.04,
      opacity: 0.96,
      roughness: 0.72,
      metalness: 0.04,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  netMesh.position.set(0, PH.NET_H - 0.38, 0);
  netGroup.add(netMesh);

  // Curved white top tape following the exact same BWF sag curve
  const tapeGeo = new THREE.BoxGeometry(PH.COURT_W + 0.08, 0.056, 0.022, 48, 1, 1);
  const tPos = tapeGeo.attributes.position;
  for (let i = 0; i < tPos.count; i++) {
    const x = tPos.getX(i);
    const frac = Math.min(1, Math.abs(x) / PH.HALF_W);
    const sag = (1 - frac * frac) * (PH.NET_H - PH.NET_H_CENTER);
    tPos.setY(i, tPos.getY(i) - sag);
  }
  tPos.needsUpdate = true;
  tapeGeo.computeVertexNormals();

  const tapeRestY = new Float32Array(tPos.count);
  const tapeRestZ = new Float32Array(tPos.count);
  for (let i = 0; i < tPos.count; i++) {
    tapeRestY[i] = tPos.getY(i);
    tapeRestZ[i] = tPos.getZ(i);
  }

  const tapeMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xffffff,
    emissiveIntensity: 0.22,
    roughness: 0.42,
    metalness: 0.02,
  });
  const tapeMesh = new THREE.Mesh(tapeGeo, tapeMat);
  tapeMesh.position.set(0, PH.NET_H - 0.028, 0);
  netGroup.add(tapeMesh);

  // Posts, heavy weighted bases & tension arms
  const postMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, metalness: 0.55, roughness: 0.30 });
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.65, metalness: 0.25 });
  for (const sx of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, PH.NET_H + 0.04, 14), postMat);
    post.position.set(sx * (PH.HALF_W + 0.06), (PH.NET_H + 0.04) / 2, 0);
    post.castShadow = true;
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.22, 0.65), baseMat);
    base.position.set(sx * (PH.HALF_W + 0.28), 0.11, 0);
    base.castShadow = true;
    base.receiveShadow = true;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.045, 0.045), postMat);
    arm.position.set(sx * (PH.HALF_W + 0.18), 0.18, 0);
    netGroup.add(post, base, arm);
  }

  let wasDeformed = false;
  function update(time, wobble = 0, hitX = 0) {
    const w = Number.isFinite(wobble) ? wobble : 0;
    if (w > 0.001) {
      const hx = Number.isFinite(hitX) ? Math.max(-PH.HALF_W, Math.min(PH.HALF_W, hitX)) : 0;
      const amp = 0.055 * w;
      for (let i = 0; i < nPos.count; i++) {
        const x = nPos.getX(i);
        const ax = Math.abs(x);
        const pin = ax >= PH.HALF_W ? 0 : Math.max(0, 1 - ax / PH.HALF_W);
        const dx = Math.abs(x - hx);
        const env = Math.exp(-dx * 0.75) * Math.min(1, pin * 4.0);
        const wave = Math.sin(time * 42 - dx * 4.2);
        const yNorm = Math.max(0, Math.min(1, (netRestY[i] + 0.38) / 0.76));
        nPos.setZ(i, netRestZ[i] + amp * env * (0.28 + 0.72 * yNorm) * wave);
        nPos.setY(i, netRestY[i] - Math.abs(wave) * amp * 0.22 * env * yNorm);
      }
      nPos.needsUpdate = true;

      for (let i = 0; i < tPos.count; i++) {
        const x = tPos.getX(i);
        const ax = Math.abs(x);
        const pin = ax >= PH.HALF_W ? 0 : Math.max(0, 1 - ax / PH.HALF_W);
        const dx = Math.abs(x - hx);
        const env = Math.exp(-dx * 0.75) * Math.min(1, pin * 4.0);
        const wave = Math.sin(time * 42 - dx * 4.2);
        tPos.setZ(i, tapeRestZ[i] + amp * env * wave);
        tPos.setY(i, tapeRestY[i] - Math.abs(wave) * amp * 0.22 * env);
      }
      tPos.needsUpdate = true;
      wasDeformed = true;
    } else if (wasDeformed) {
      for (let i = 0; i < nPos.count; i++) {
        nPos.setY(i, netRestY[i]);
        nPos.setZ(i, netRestZ[i]);
      }
      nPos.needsUpdate = true;
      for (let i = 0; i < tPos.count; i++) {
        tPos.setY(i, tapeRestY[i]);
        tPos.setZ(i, tapeRestZ[i]);
      }
      tPos.needsUpdate = true;
      wasDeformed = false;
    }
  }

  return { netGroup, netMesh, tapeMesh, update };
}

function makeFlashSpriteTex() {
  const cv = document.createElement('canvas');
  cv.width = 64;
  cv.height = 64;
  const ctx = cv.getContext('2d');
  const cx = 32;
  const cy = 32;
  const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, 30);
  rg.addColorStop(0, 'rgba(255,255,255,1)');
  rg.addColorStop(0.22, 'rgba(240,249,255,0.85)');
  rg.addColorStop(0.55, 'rgba(186,230,253,0.18)');
  rg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = rg;
  ctx.fillRect(0, 0, 64, 64);

  // Subtle 4-point starburst glint
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.fillRect(cx - 1.5, 4, 3, 56);
  ctx.fillRect(4, cy - 1.5, 56, 3);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCameraFlashSystem(crowdData, scene) {
  const count = 28;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const life = new Float32Array(count);
  const maxLife = new Float32Array(count);
  const cooldown = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    positions[i * 3 + 1] = -999; // parked hidden below floor
    cooldown[i] = Math.random() * 2.5;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.PointsMaterial({
    size: 0.78,
    map: makeFlashSpriteTex(),
    vertexColors: true,
    transparent: true,
    opacity: 1.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
    toneMapped: false,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  scene.add(points);

  let enabled = true;

  function triggerSlot(i) {
    if (!Array.isArray(crowdData) || crowdData.length === 0) return;
    const sp = crowdData[Math.floor(Math.random() * crowdData.length)];
    positions[i * 3] = sp.x + (Math.random() - 0.5) * 0.25;
    positions[i * 3 + 1] = sp.y + 0.36 * (sp.scale || 1) + Math.random() * 0.2;
    positions[i * 3 + 2] = sp.z + 0.22;
    life[i] = 0.09 + Math.random() * 0.08;
    maxLife[i] = life[i];
  }

  return {
    points,
    setEnabled(flag) {
      enabled = !!flag;
      points.visible = enabled;
    },
    update(dt, fxCrowd, isEnabled = true) {
      const on = enabled && !!isEnabled;
      points.visible = on;
      if (!on || !Array.isArray(crowdData) || crowdData.length === 0) return;

      const mode = fxCrowd?.mode || 'idle';
      const energy = fxCrowd ? Math.max(0, Math.min(1, fxCrowd.energy || 0.08)) : 0.08;
      const excited = mode === 'roar' || mode === 'cheer' || mode === 'gasp';
      const triggerRate = excited ? (3.5 + energy * 14.0) : 0.9; // flashes/sec across all slots
      const prob = Math.min(0.45, (triggerRate * dt) / count);

      let dirty = false;
      for (let i = 0; i < count; i++) {
        if (life[i] > 0) {
          life[i] -= dt;
          dirty = true;
          if (life[i] <= 0) {
            positions[i * 3 + 1] = -999;
            colors[i * 3] = 0;
            colors[i * 3 + 1] = 0;
            colors[i * 3 + 2] = 0;
            cooldown[i] = 0.25 + Math.random() * (excited ? 0.9 : 3.2);
          } else {
            const t = life[i] / maxLife[i];
            // Sharp pop & quick decay, HDR peak >1.0 to catch subtle Bloom
            const b = Math.sin(t * Math.PI) * 1.65;
            colors[i * 3] = b;
            colors[i * 3 + 1] = b * 0.98;
            colors[i * 3 + 2] = b * 1.04;
          }
        } else {
          cooldown[i] -= dt;
          if (cooldown[i] <= 0 && Math.random() < prob) {
            triggerSlot(i);
            dirty = true;
          }
        }
      }
      if (dirty) {
        geo.attributes.position.needsUpdate = true;
        geo.attributes.color.needsUpdate = true;
      }
    },
  };
}
