'use strict';
import * as THREE from '../../vendor/three/three.module.js';
import { clamp, lerp } from '../physics.js?v=53';

/* ============================================================
   Hiệu ứng cầu lông 3D chuẩn "Badminton 27" (Smash Arena 27 · v46)
   - Dải lụa motion trail 3D hướng camera (trắng lụa -> HDR vàng/cam/đỏ khi Smash)
   - Vòng sóng xung kích kép (dual-ring shockwave) khi Perfect / Jump Smash
   - Đánh dấu Mini Hawk-Eye phát sáng + cột quét laser sát vạch biên
   - Không cấp phát bộ nhớ động mỗi frame (pre-allocated TypedArrays)
   ============================================================ */

export function createShuttleRibbonTrail(scene, maxPts = 28) {
  const spine = new Float32Array(maxPts * 3);
  const posArr = new Float32Array(maxPts * 2 * 3);
  const colArr = new Float32Array(maxPts * 2 * 3);
  const indices = new Uint16Array((maxPts - 1) * 6);

  for (let i = 0; i < maxPts - 1; i++) {
    const v = i * 2;
    const o = i * 6;
    indices[o] = v;
    indices[o + 1] = v + 1;
    indices[o + 2] = v + 2;
    indices[o + 3] = v + 1;
    indices[o + 4] = v + 3;
    indices[o + 5] = v + 2;
  }

  const geom = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(posArr, 3);
  const colAttr = new THREE.BufferAttribute(colArr, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  colAttr.setUsage(THREE.DynamicDrawUsage);
  geom.setAttribute('position', posAttr);
  geom.setAttribute('color', colAttr);
  geom.setIndex(new THREE.BufferAttribute(indices, 1));
  geom.setDrawRange(0, 0);

  const mat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.88,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });

  const mesh = new THREE.Mesh(geom, mat);
  mesh.frustumCulled = false;
  mesh.visible = false;
  scene.add(mesh);

  // Scratch vectors & colors (zero GC)
  const pCur = new THREE.Vector3();
  const pPrev = new THREE.Vector3();
  const pNext = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const toCam = new THREE.Vector3();
  const side = new THREE.Vector3();
  const fallbackUp = new THREE.Vector3(0, 1, 0);

  const cHead = new THREE.Color();
  const cMid = new THREE.Color();
  const cTail = new THREE.Color();
  const cWork = new THREE.Color();

  let count = 0;

  function reset() {
    count = 0;
    geom.setDrawRange(0, 0);
    mesh.visible = false;
  }

  function update(x, y, z, inFlight, speed = 0, shotKey = '', camera = null) {
    if (inFlight) {
      if (count > 0) {
        const lastO = (count - 1) * 3;
        const dx = x - spine[lastO];
        const dy = y - spine[lastO + 1];
        const dz = z - spine[lastO + 2];
        if (dx * dx + dy * dy + dz * dz >= 0.0001) {
          if (count < maxPts) {
            const o = count * 3;
            spine[o] = x;
            spine[o + 1] = y;
            spine[o + 2] = z;
            count++;
          } else {
            spine.copyWithin(0, 3, maxPts * 3);
            const o = (maxPts - 1) * 3;
            spine[o] = x;
            spine[o + 1] = y;
            spine[o + 2] = z;
          }
        }
      } else {
        spine[0] = x;
        spine[1] = y;
        spine[2] = z;
        count = 1;
      }
    } else if (count > 0) {
      count = Math.max(0, count - 1);
      if (count > 0) spine.copyWithin(0, 3, (count + 1) * 3);
    }

    if (count < 2) {
      mesh.visible = false;
      geom.setDrawRange(0, 0);
      return;
    }

    // Chọn bảng màu & bề rộng dải lụa theo cú đánh / vận tốc cầu
    const isSmash = speed > 32 || shotKey === 'smash' || shotKey === 'kill';
    let halfWidth = 0.022;
    let hdrGain = 0.62;
    if (isSmash) {
      const boost = clamp((speed - 30) / 22, 0, 1);
      halfWidth = lerp(0.036, 0.0525, boost);
      hdrGain = lerp(2.55, 3.25, boost);
      cHead.setHex(0xfef08a);
      cMid.setHex(0xfb923c);
      cTail.setHex(0xf43f5e);
    } else if (shotKey === 'drive') {
      halfWidth = 0.034;
      hdrGain = 0.96;
      cHead.setHex(0xe0f2fe);
      cMid.setHex(0x38bdf8);
      cTail.setHex(0x0284c7);
    } else if (shotKey === 'netCross') {
      halfWidth = 0.027;
      hdrGain = 0.78;
      cHead.setHex(0xccfbf1);
      cMid.setHex(0x5eead4);
      cTail.setHex(0x0f766e);
    } else {
      halfWidth = 0.022;
      hdrGain = 0.62;
      cHead.setHex(0xf8fafc);
      cMid.setHex(0xe2e8f0);
      cTail.setHex(0x94a3b8);
    }

    const camPos = camera ? camera.position : null;
    const denom = Math.max(1, count - 1);

    for (let i = 0; i < count; i++) {
      const io = i * 3;
      pCur.set(spine[io], spine[io + 1], spine[io + 2]);

      if (i === 0) {
        pNext.set(spine[3], spine[4], spine[5]);
        tangent.subVectors(pNext, pCur);
      } else if (i === count - 1) {
        pPrev.set(spine[(i - 1) * 3], spine[(i - 1) * 3 + 1], spine[(i - 1) * 3 + 2]);
        tangent.subVectors(pCur, pPrev);
      } else {
        pPrev.set(spine[(i - 1) * 3], spine[(i - 1) * 3 + 1], spine[(i - 1) * 3 + 2]);
        pNext.set(spine[(i + 1) * 3], spine[(i + 1) * 3 + 1], spine[(i + 1) * 3 + 2]);
        tangent.subVectors(pNext, pPrev);
      }

      if (tangent.lengthSq() < 1e-8) tangent.set(0, 1, 0);
      else tangent.normalize();

      if (camPos) toCam.subVectors(camPos, pCur);
      else toCam.set(0, 0, 1);

      side.crossVectors(tangent, toCam);
      if (side.lengthSq() < 1e-8) side.crossVectors(tangent, fallbackUp);
      if (side.lengthSq() < 1e-8) side.set(1, 0, 0);
      side.normalize();

      const u = i / denom; // 0 = đuôi, 1 = đầu cầu
      const w = halfWidth * Math.pow(u, 0.72);
      const sx = side.x * w;
      const sy = side.y * w;
      const sz = side.z * w;

      const vo = i * 6;
      posArr[vo] = pCur.x + sx;
      posArr[vo + 1] = pCur.y + sy;
      posArr[vo + 2] = pCur.z + sz;
      posArr[vo + 3] = pCur.x - sx;
      posArr[vo + 4] = pCur.y - sy;
      posArr[vo + 5] = pCur.z - sz;

      // Màu chuyển sắc mượt từ đuôi tới đầu kèm fade alpha giả lập qua độ sáng Additive
      if (u < 0.5) cWork.copy(cTail).lerp(cMid, u * 2);
      else cWork.copy(cMid).lerp(cHead, (u - 0.5) * 2);
      const fade = Math.pow(u, 1.35) * hdrGain;
      const r = cWork.r * fade;
      const g = cWork.g * fade;
      const b = cWork.b * fade;

      colArr[vo] = r;
      colArr[vo + 1] = g;
      colArr[vo + 2] = b;
      colArr[vo + 3] = r;
      colArr[vo + 4] = g;
      colArr[vo + 5] = b;
    }

    mesh.visible = true;
    geom.setDrawRange(0, (count - 1) * 6);
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
  }

  function dispose() {
    scene.remove(mesh);
    geom.dispose();
    mat.dispose();
  }

  return { mesh, reset, update, dispose };
}

export function createImpactShockwave(scene) {
  const group = new THREE.Group();
  const outerGeo = new THREE.RingGeometry(0.16, 0.22, 32);
  const outerMat = new THREE.MeshBasicMaterial({
    color: 0xfde68a,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const outerRing = new THREE.Mesh(outerGeo, outerMat);

  const innerGeo = new THREE.RingGeometry(0.05, 0.13, 24);
  const innerMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const innerGlow = new THREE.Mesh(innerGeo, innerMat);
  innerGlow.position.z = 0.004;

  // Kenney CC0 VFX sprites (nạp bất đồng bộ an toàn, không lỗi nếu thiếu file)
  const texLoader = new THREE.TextureLoader();
  let starTex = null;
  let slashTex = null;
  const starGeo = new THREE.PlaneGeometry(0.68, 0.68);
  const starMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const starMesh = new THREE.Mesh(starGeo, starMat);
  starMesh.position.z = 0.012;
  starMesh.visible = false;

  const slashGeo = new THREE.PlaneGeometry(1.05, 1.05);
  const slashMat = new THREE.MeshBasicMaterial({
    color: 0xfb923c,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const slashMesh = new THREE.Mesh(slashGeo, slashMat);
  slashMesh.position.z = 0.018;
  slashMesh.visible = false;

  try {
    texLoader.load(
      'assets/vfx/magic_04.png',
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        starTex = tex;
        starMat.map = tex;
        starMat.needsUpdate = true;
        starMesh.visible = true;
      },
      undefined,
      () => {}
    );
    texLoader.load(
      'assets/vfx/slash_01.png',
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        slashTex = tex;
        slashMat.map = tex;
        slashMat.needsUpdate = true;
        slashMesh.visible = true;
      },
      undefined,
      () => {}
    );
  } catch (e) {}

  group.add(outerRing, innerGlow, starMesh, slashMesh);
  group.visible = false;
  scene.add(group);

  const workColor = new THREE.Color();

  function update(rings, camera) {
    if (!rings || !rings.length) {
      group.visible = false;
      outerMat.opacity = 0;
      innerMat.opacity = 0;
      starMat.opacity = 0;
      slashMat.opacity = 0;
      return;
    }
    const r = rings[rings.length - 1];
    const t = clamp(r.life / Math.max(0.01, r.max), 0, 1);
    const expand = 1 - t;

    group.visible = true;
    group.position.set(r.x, r.y, r.z);
    if (camera) group.lookAt(camera.position);

    workColor.set(r.color || '#fde68a').multiplyScalar(2.55);
    outerMat.color.copy(workColor);
    outerMat.opacity = t * t * 0.9;
    outerRing.scale.setScalar(0.85 + r.r * 2.8);

    innerMat.color.setHex(0xffffff).multiplyScalar(1.25);
    innerMat.opacity = Math.max(0, t * t * 0.72 * (1 - expand * 0.65));
    innerGlow.scale.setScalar(0.55 + expand * 1.45);

    if (starTex) {
      starMat.color.set(r.color || '#fde68a').multiplyScalar(2.25);
      starMat.opacity = t * t * 0.88;
      starMesh.scale.setScalar(0.45 + expand * 1.65);
      starMesh.rotation.z = expand * 0.65;
    }
    if (slashTex) {
      slashMat.color.set(r.color || '#fb923c').multiplyScalar(2.40);
      slashMat.opacity = t * t * 0.82;
      slashMesh.scale.setScalar(0.65 + expand * 1.30);
      slashMesh.rotation.z = expand * 1.35 - 0.55;
    }
  }

  function dispose() {
    scene.remove(group);
    outerGeo.dispose();
    outerMat.dispose();
    innerGeo.dispose();
    innerMat.dispose();
    starGeo.dispose();
    starMat.dispose();
    slashGeo.dispose();
    slashMat.dispose();
    starTex?.dispose?.();
    slashTex?.dispose?.();
  }

  return { group, update, dispose };
}

export function createHawkEyeMarker(scene) {
  const group = new THREE.Group();

  const outerGeo = new THREE.RingGeometry(0.14, 0.21, 36);
  const outerMat = new THREE.MeshBasicMaterial({
    color: 0x4ade80,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const outerRing = new THREE.Mesh(outerGeo, outerMat);
  outerRing.rotation.x = -Math.PI / 2;
  outerRing.position.y = 0.026;

  const pulseGeo = new THREE.RingGeometry(0.22, 0.28, 36);
  const pulseMat = new THREE.MeshBasicMaterial({
    color: 0x4ade80,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const pulseRing = new THREE.Mesh(pulseGeo, pulseMat);
  pulseRing.rotation.x = -Math.PI / 2;
  pulseRing.position.y = 0.028;

  const dotGeo = new THREE.CircleGeometry(0.062, 24);
  const dotMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const dot = new THREE.Mesh(dotGeo, dotMat);
  dot.rotation.x = -Math.PI / 2;
  dot.position.y = 0.03;

  const beamGeo = new THREE.CylinderGeometry(0.026, 0.058, 1.85, 16, 1, true);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0x4ade80,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.position.y = 0.925;

  group.add(outerRing, pulseRing, dot, beam);
  group.visible = false;
  scene.add(group);

  const workCol = new THREE.Color();

  function update(game, time = 0) {
    let x = 0, z = 0, isIn = true, alpha = 0;
    const mh = game?.fx?.miniHawk;
    if (mh) {
      x = mh.x;
      z = mh.z;
      isIn = !!mh.isIn;
      const u = clamp(mh.t / Math.max(0.01, mh.dur), 0, 1);
      alpha = u < 0.14 ? u / 0.14 : clamp((1 - u) / 0.28, 0, 1);
    } else if (game?.irsActive && game?.lastCall) {
      x = game.lastCall.x;
      z = game.lastCall.z;
      isIn = game.lastCall.trueReason === 'in';
      alpha = 1;
    } else {
      group.visible = false;
      return;
    }

    const hex = isIn ? 0x4ade80 : 0xf87171;
    workCol.setHex(hex).multiplyScalar(1.32);
    const wave = (time * 1.9) % 1;

    group.visible = true;
    group.position.set(x, 0, z);

    outerMat.color.copy(workCol);
    outerMat.opacity = alpha * 0.92;

    pulseMat.color.copy(workCol);
    pulseMat.opacity = alpha * (1 - wave) * 0.65;
    pulseRing.scale.setScalar(0.8 + wave * 1.95);

    dotMat.color.setHex(0xffffff).multiplyScalar(1.18);
    dotMat.opacity = alpha * 0.85;

    beamMat.color.copy(workCol);
    beamMat.opacity = alpha * (0.20 + 0.08 * Math.sin(time * 12));
    beam.scale.set(1, 0.92 + 0.08 * Math.sin(time * 6), 1);
  }

  function dispose() {
    scene.remove(group);
    outerGeo.dispose();
    outerMat.dispose();
    pulseGeo.dispose();
    pulseMat.dispose();
    dotGeo.dispose();
    dotMat.dispose();
    beamGeo.dispose();
    beamMat.dispose();
  }

  return { group, update, dispose };
}
