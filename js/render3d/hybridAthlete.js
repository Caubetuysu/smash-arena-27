'use strict';
import * as THREE from '../../vendor/three/three.module.js';
import { GLTFLoader } from '../../vendor/three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from '../../vendor/three/addons/loaders/DRACOLoader.js';
import * as SkeletonUtils from '../../vendor/three/addons/utils/SkeletonUtils.js';
import { getRacket, getShoe } from '../equipment.js?v=50';
import { createProRacketMesh, createProShoeMesh } from './equipment3d.js?v=50';

/* ============================================================
   Bộ nạp Hybrid GLB + DRACO & Retargeter Xương Chuẩn Humanoid (v47)
   - Không phát sinh lỗi 404 khi chưa có file .glb (đọc /api/models hoặc manifest.json)
   - Retarget mọi khung xương Mixamo / Ready Player Me / Blender sang chuyển động
     cầu lông thời gian thực (bao gồm 2-bone IK, pronation & cutscene) khi GLB chưa có clip
   - Tự động gắn vợt (căn khớp chính xác mặt vợt & gập ngón tay cầm cán), nhuộm màu áo đấu
     đội tuyển và tránh chồng 2 đôi giày khi GLB đã có sẵn giày
   ============================================================ */

export const ATHLETE_ANIM_STATES = [
  'Idle_Ready',
  'Split_Step',
  'Run_4Dir',
  'Lunge_Front',
  'Serve_Low',
  'Serve_High',
  'Forehand_Clear',
  'Backhand_Drive',
  'Net_Drop',
  'Jump_Smash',
  'Walk_Entrance',
  'Racket_Tap',
  'Post_Match_Hug',
  'Victory',
];

const ANIM_ALIASES = {
  Idle_Ready: ['idle_ready', 'idle', 'ready', 'stance', 'breathing idle'],
  Split_Step: ['split_step', 'splitstep', 'split', 'hop', 'jump_ready'],
  Run_4Dir: ['run_4dir', 'run', 'jog', 'sprint', 'strafe', 'fast run'],
  Lunge_Front: ['lunge_front', 'lunge', 'reach', 'stretch', 'slide'],
  Serve_Low: ['serve_low', 'low_serve', 'serve_short', 'backhand_serve'],
  Serve_High: ['serve_high', 'high_serve', 'serve', 'long_serve'],
  Forehand_Clear: ['forehand_clear', 'clear', 'overhead', 'forehand', 'swing'],
  Backhand_Drive: ['backhand_drive', 'drive', 'backhand', 'flat_hit'],
  Net_Drop: ['net_drop', 'drop', 'net', 'netshot', 'dink'],
  Jump_Smash: ['jump_smash', 'smash', 'jump_hit', 'spike', 'attack'],
  Walk_Entrance: ['walk_entrance', 'walk', 'entrance', 'walking', 'strut'],
  Racket_Tap: ['racket_tap', 'greet', 'greeting', 'wave', 'bow', 'salute'],
  Post_Match_Hug: ['post_match_hug', 'hug', 'handshake', 'embrace', 'respect'],
  Victory: ['victory', 'celebrate', 'cheer', 'win', 'fistpump', 'champion'],
};

const BONE_PATTERNS = {
  Hips: /^(mixamorig[:_]?)?(hips|pelvis|root)(?:_\d+)*$/i,
  Spine: /^(mixamorig[:_]?)?(spine|spine[_.]?01)(?:_\d+)*$/i,
  Spine1: /^(mixamorig[:_]?)?(spine1|spine[_.]?02)(?:_\d+)*$/i,
  Spine2: /^(mixamorig[:_]?)?(spine2|spine[_.]?03|chest)(?:_\d+)*$/i,
  Neck: /^(mixamorig[:_]?)?neck([_.]?01)?(?:_\d+)*$/i,
  Head: /^(mixamorig[:_]?)?head(?:_\d+)*$/i,
  LeftShoulder: /^(mixamorig[:_]?)?(leftshoulder|clavicle[_.]?l|shoulder[_.]?l)(?:_\d+)*$/i,
  LeftArm: /^(mixamorig[:_]?)?(leftarm|upper[_.]?arm[_.]?l|upperarm[_.]?l)(?:_\d+)*$/i,
  LeftForeArm: /^(mixamorig[:_]?)?(leftforearm|forearm[_.]?l|lower[_.]?arm[_.]?l)(?:_\d+)*$/i,
  LeftHand: /^(mixamorig[:_]?)?(lefthand|hand[_.]?l|l[_.]?hand|wrist[_.]?l)(?:_\d+)*$/i,
  RightShoulder: /^(mixamorig[:_]?)?(rightshoulder|clavicle[_.]?r|shoulder[_.]?r)(?:_\d+)*$/i,
  RightArm: /^(mixamorig[:_]?)?(rightarm|upper[_.]?arm[_.]?r|upperarm[_.]?r)(?:_\d+)*$/i,
  RightForeArm: /^(mixamorig[:_]?)?(rightforearm|forearm[_.]?r|lower[_.]?arm[_.]?r)(?:_\d+)*$/i,
  RightHand: /^(mixamorig[:_]?)?(righthand|hand[_.]?r|r[_.]?hand|wrist[_.]?r)(?:_\d+)*$/i,
  LeftUpLeg: /^(mixamorig[:_]?)?(leftupleg|thigh[_.]?l|up[_.]?leg[_.]?l)(?:_\d+)*$/i,
  LeftLeg: /^(mixamorig[:_]?)?(leftleg|shin[_.]?l|calf[_.]?l|lower[_.]?leg[_.]?l)(?:_\d+)*$/i,
  LeftFoot: /^(mixamorig[:_]?)?(leftfoot|foot[_.]?l|l[_.]?foot|ankle[_.]?l)(?:_\d+)*$/i,
  RightUpLeg: /^(mixamorig[:_]?)?(rightupleg|thigh[_.]?r|up[_.]?leg[_.]?r)(?:_\d+)*$/i,
  RightLeg: /^(mixamorig[:_]?)?(rightleg|shin[_.]?r|calf[_.]?r|lower[_.]?leg[_.]?r)(?:_\d+)*$/i,
  RightFoot: /^(mixamorig[:_]?)?(rightfoot|foot[_.]?r|r[_.]?foot|ankle[_.]?r)(?:_\d+)*$/i,
};

const LIMB_CHILD_MAP = {
  RightArm: 'RightForeArm',
  RightForeArm: 'RightHand',
  RightHand: null, // uses RightHandMiddle1 if present
  LeftArm: 'LeftForeArm',
  LeftForeArm: 'LeftHand',
  RightUpLeg: 'RightLeg',
  RightLeg: 'RightFoot',
  LeftUpLeg: 'LeftLeg',
  LeftLeg: 'LeftFoot',
};

const DOWN_VEC = new THREE.Vector3(0, -1, 0);
const IDENTITY_Q = new THREE.Quaternion();

let _manifestPromise = null;
let _gltfLoader = null;
const _gltfCache = new Map();

function isStaticHost() {
  if (typeof window === 'undefined') return true;
  return window.location.hostname.endsWith('github.io') || window.location.protocol === 'file:';
}

function getSharedLoader() {
  if (_gltfLoader) return _gltfLoader;
  const loader = new GLTFLoader();
  try {
    const draco = new DRACOLoader();
    draco.setDecoderPath('./vendor/three/addons/libs/draco/gltf/');
    loader.setDRACOLoader(draco);
  } catch (e) {}
  _gltfLoader = loader;
  return loader;
}

export function discoverModelManifest() {
  if (_manifestPromise) return _manifestPromise;
  _manifestPromise = (async () => {
    const empty = { athletes: { player: null, opponent: null }, rackets: {}, shoes: {} };
    if (typeof fetch !== 'function') return empty;
    if (!isStaticHost()) {
      try {
        const res = await fetch('/api/models', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          if (data && typeof data === 'object') {
            return {
              athletes: {
                player: data.athletes?.player || null,
                opponent: data.athletes?.opponent || null,
              },
              rackets: data.rackets && typeof data.rackets === 'object' ? data.rackets : {},
              shoes: data.shoes && typeof data.shoes === 'object' ? data.shoes : {},
            };
          }
        }
      } catch (e) {}
    }
    try {
      const res = await fetch('assets/models/manifest.json', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (data && typeof data === 'object') {
          return {
            athletes: {
              player: data.athletes?.player || null,
              opponent: data.athletes?.opponent || null,
            },
            rackets: data.rackets && typeof data.rackets === 'object' ? data.rackets : {},
            shoes: data.shoes && typeof data.shoes === 'object' ? data.shoes : {},
          };
        }
      }
    } catch (e) {}
    return empty;
  })();
  return _manifestPromise;
}

export function loadGlbModel(url) {
  if (!url) return Promise.resolve(null);
  if (_gltfCache.has(url)) return _gltfCache.get(url);
  const loader = getSharedLoader();
  const promise = new Promise((resolve) => {
    loader.load(
      url,
      (gltf) => resolve(gltf || null),
      undefined,
      () => resolve(null)
    );
  });
  _gltfCache.set(url, promise);
  return promise;
}

export function resolveAthleteAnimState(state = {}, extra = {}) {
  if (extra.isVictory) return 'Victory';
  const cs = String(extra.cutsceneType || '').toLowerCase();
  if (cs === 'victory' || cs === 'ceremony') return 'Victory';
  if (cs === 'hug' || cs === 'postmatch' || cs === 'handshake') return 'Post_Match_Hug';
  if (cs === 'greeting' || cs === 'tap' || cs === 'intro_greet' || cs === 'prematch') return 'Racket_Tap';
  if (cs === 'entrance' || cs === 'walk' || cs === 'mop') return 'Walk_Entrance';

  const sw = state.sw;
  if (sw && sw.active) {
    const sk = String(sw.shotKey || '').toLowerCase();
    const fam = String(sw.fam || '').toLowerCase();
    if (sk === 'smash' || (!state.onGround && fam === 'over')) return 'Jump_Smash';
    if (sk === 'servehigh' || (fam === 'under' && state.isServe && sk !== 'servelow')) return 'Serve_High';
    if (sk === 'servelow') return 'Serve_Low';
    if (sk === 'net' || sk === 'netcross' || sk === 'drop') return 'Net_Drop';
    if (fam === 'backhand' || fam === 'backover' || sk === 'drive') return 'Backhand_Drive';
    if (fam === 'over' || fam === 'forehand') return 'Forehand_Clear';
    return 'Forehand_Clear';
  }

  if ((state.lunge || 0) > 0.25) return 'Lunge_Front';
  if ((state.splitT || 0) > 0.05) return 'Split_Step';
  if (Math.hypot(state.vx || 0, state.vz || 0) > 0.55) return 'Run_4Dir';
  return 'Idle_Ready';
}

function findMatchingClip(clips, targetState) {
  if (!Array.isArray(clips) || clips.length === 0) return null;
  const exact = clips.find((c) => c.name === targetState);
  if (exact) return exact;
  const lower = targetState.toLowerCase();
  const ci = clips.find((c) => c.name.toLowerCase() === lower);
  if (ci) return ci;
  const aliases = ANIM_ALIASES[targetState] || [lower];
  for (const alias of aliases) {
    const found = clips.find((c) => c.name.toLowerCase().includes(alias));
    if (found) return found;
  }
  return null;
}

export function findHumanoidBones(root) {
  const bones = {};
  const fingerBones = {};
  const fingerRx = /^(mixamorig[:_]?)?RightHand(Thumb|Index|Middle|Ring|Pinky)([1-4])(?:_\d+)*$/i;
  root.traverse((obj) => {
    if (!obj || !obj.name || obj.isMesh) return;
    for (const [key, rx] of Object.entries(BONE_PATTERNS)) {
      if (!bones[key] && rx.test(obj.name)) {
        // Tránh node gốc tên "root" bị nhận nhầm làm Hips
        if (key === 'Hips' && /^root(?:_\d+)*$/i.test(obj.name)) continue;
        bones[key] = obj;
      }
    }
    const fm = obj.name.match(fingerRx);
    if (fm) {
      fingerBones[`${fm[2]}${fm[3]}`] = obj;
    }
  });
  return { bones, fingerBones };
}

function curlRightHandFingers(fingerBones, curlSign = 1) {
  const groups = {
    Index: [0.68, 0.92, 0.58],
    Middle: [0.74, 0.98, 0.62],
    Ring: [0.76, 0.96, 0.60],
    Pinky: [0.78, 0.92, 0.55],
  };
  const qCurl = new THREE.Quaternion();
  const ax = new THREE.Vector3(1, 0, 0);
  for (const [name, angles] of Object.entries(groups)) {
    for (let i = 0; i < 3; i++) {
      const b = fingerBones[`${name}${i + 1}`];
      if (!b) continue;
      qCurl.setFromAxisAngle(ax, angles[i] * curlSign);
      b.quaternion.multiply(qCurl);
    }
  }
  const thumbAngles = [0.28, 0.42, 0.34];
  const tAx = new THREE.Vector3(0, 0, 1);
  for (let i = 0; i < 3; i++) {
    const b = fingerBones[`Thumb${i + 1}`];
    if (!b) continue;
    qCurl.setFromAxisAngle(tAx, thumbAngles[i] * -curlSign);
    b.quaternion.multiply(qCurl);
  }
}

export function buildHumanoidRetargeter(model, modelScale = 1) {
  model.updateMatrixWorld(true);
  const { bones, fingerBones } = findHumanoidBones(model);

  const qModelW = new THREE.Quaternion();
  model.getWorldQuaternion(qModelW);
  const qModelInv = qModelW.clone().invert();

  const records = {};
  const currentW = {};
  const tmpW = new THREE.Quaternion();
  const pA = new THREE.Vector3();
  const pB = new THREE.Vector3();
  const dBind = new THREE.Vector3();
  const qDown = new THREE.Quaternion();

  const allKeys = Object.keys(BONE_PATTERNS);
  for (const key of allKeys) {
    const bone = bones[key];
    if (!bone) continue;
    bone.getWorldQuaternion(tmpW);
    const qBindW = qModelInv.clone().multiply(tmpW);
    let qRefW = qBindW.clone();

    if (key in LIMB_CHILD_MAP) {
      const childKey = LIMB_CHILD_MAP[key];
      const childBone = childKey ? bones[childKey] : (fingerBones.Middle1 || bone.children?.[0] || null);
      if (childBone) {
        bone.getWorldPosition(pA);
        childBone.getWorldPosition(pB);
        model.worldToLocal(pA);
        model.worldToLocal(pB);
        dBind.subVectors(pB, pA);
        if (dBind.lengthSq() > 1e-6) {
          dBind.normalize();
          qDown.setFromUnitVectors(dBind, DOWN_VEC);
          qRefW = qDown.clone().multiply(qBindW);
        }
      }
    }

    let parentBindWInv = new THREE.Quaternion();
    if (bone.parent) {
      bone.parent.getWorldQuaternion(tmpW);
      parentBindWInv = qModelInv.clone().multiply(tmpW).invert();
    }

    records[key] = {
      bone,
      qBindW,
      qRefW,
      restLocalQ: bone.quaternion.clone(),
      parentBindWInv,
    };
    currentW[key] = qBindW.clone();
  }

  // Ghi nhận vị trí nghỉ của Hips và hệ số tỉ lệ cha để đẩy lên/xuống chuẩn mét
  const hipsRestPos = bones.Hips ? bones.Hips.position.clone() : new THREE.Vector3();
  let hipsParentScaleY = modelScale || 1;
  if (bones.Hips?.parent) {
    const ps = new THREE.Vector3();
    bones.Hips.parent.getWorldScale(ps);
    if (ps.y > 0.0001) hipsParentScaleY = ps.y;
  }

  // Xác định vị trí đặt cán vợt nằm gọn trong lòng bàn tay phải (~0.085m dọc bàn tay)
  let handWorldScaleY = modelScale || 1;
  const racketLocalOffset = new THREE.Vector3(0, 0.085 / Math.max(0.001, handWorldScaleY), 0);
  if (bones.RightHand) {
    const hs = new THREE.Vector3();
    bones.RightHand.getWorldScale(hs);
    if (hs.y > 0.0001) handWorldScaleY = hs.y;
    const mid = fingerBones.Middle1 || bones.RightHand.children?.[0];
    if (mid) {
      const pH = new THREE.Vector3();
      const pM = new THREE.Vector3();
      bones.RightHand.getWorldPosition(pH);
      mid.getWorldPosition(pM);
      const localMid = bones.RightHand.worldToLocal(pM.clone());
      const distW = pH.distanceTo(pM);
      if (localMid.lengthSq() > 1e-6 && distW > 1e-4) {
        localMid.normalize().multiplyScalar(0.085 / handWorldScaleY);
        racketLocalOffset.copy(localMid);
      }
    } else {
      racketLocalOffset.set(0, 0.085 / handWorldScaleY, 0);
    }
  }

  // Gập nhẹ các ngón tay phải ôm lấy cán vợt
  if (Object.keys(fingerBones).length > 0) {
    curlRightHandFingers(fingerBones, 1);
  }

  // Scratch objects (zero allocation mỗi frame)
  const qSp = new THREE.Quaternion();
  const qSp1 = new THREE.Quaternion();
  const qChest = new THREE.Quaternion();
  const qNk = new THREE.Quaternion();
  const qArm = new THREE.Quaternion();
  const qFA = new THREE.Quaternion();
  const qLArm = new THREE.Quaternion();
  const qLFA = new THREE.Quaternion();
  const qRTh = new THREE.Quaternion();
  const qRShn = new THREE.Quaternion();
  const qRFt = new THREE.Quaternion();
  const qLTh = new THREE.Quaternion();
  const qLShn = new THREE.Quaternion();
  const qLFt = new THREE.Quaternion();
  const qRacketChar = new THREE.Quaternion();
  const qTargetW = new THREE.Quaternion();
  const qParentInv = new THREE.Quaternion();
  const qTmp = new THREE.Quaternion();

  function applyBone(key, qProcChar, parentKey = null) {
    const rec = records[key];
    if (!rec) return;
    qTargetW.multiplyQuaternions(qProcChar, rec.qRefW);
    if (parentKey && currentW[parentKey]) {
      qParentInv.copy(currentW[parentKey]).invert();
    } else {
      qParentInv.copy(rec.parentBindWInv);
    }
    rec.bone.quaternion.multiplyQuaternions(qParentInv, qTargetW);
    currentW[key].copy(qTargetW);
  }

  function passThrough(key, parentKey) {
    const rec = records[key];
    if (!rec) return;
    rec.bone.quaternion.copy(rec.restLocalQ);
    if (parentKey && currentW[parentKey]) {
      currentW[key].multiplyQuaternions(currentW[parentKey], rec.restLocalQ);
    }
  }

  function syncFromProcedural(ru, racketHolder = null) {
    if (!ru || !ru.pelvis || !ru.torso) return;
    const qPelvis = ru.pelvis.quaternion;
    const qTorso = ru.torso.quaternion;
    const qHead = ru.headGrp ? ru.headGrp.quaternion : IDENTITY_Q;

    // 1. Hông & cột sống (chia đều 35% Spine, 35% Spine1, 30% Spine2)
    applyBone('Hips', qPelvis, null);
    if (bones.Hips && ru.body) {
      bones.Hips.position.y = hipsRestPos.y + ((ru.body.position.y || 0.895) - 0.895) / hipsParentScaleY;
    }

    let spineParent = records.Hips ? 'Hips' : null;
    if (records.Spine) {
      qSp.copy(IDENTITY_Q).slerp(qTorso, 0.35);
      qTmp.multiplyQuaternions(qPelvis, qSp);
      applyBone('Spine', qTmp, spineParent);
      spineParent = 'Spine';
    }
    if (records.Spine1) {
      qSp1.copy(IDENTITY_Q).slerp(qTorso, 0.70);
      qTmp.multiplyQuaternions(qPelvis, qSp1);
      applyBone('Spine1', qTmp, spineParent);
      spineParent = 'Spine1';
    }
    qChest.multiplyQuaternions(qPelvis, qTorso);
    if (records.Spine2) {
      applyBone('Spine2', qChest, spineParent);
      spineParent = 'Spine2';
    }

    // 2. Cổ & đầu (35% Neck, 65% Head)
    if (records.Neck) {
      qNk.copy(IDENTITY_Q).slerp(qHead, 0.35);
      qTmp.multiplyQuaternions(qChest, qNk);
      applyBone('Neck', qTmp, spineParent);
    }
    if (records.Head) {
      qTmp.multiplyQuaternions(qChest, qHead);
      applyBone('Head', qTmp, records.Neck ? 'Neck' : spineParent);
    }

    // 3. Tay phải cầm vợt (qua clavicle RightShoulder nếu có)
    if (records.RightShoulder) passThrough('RightShoulder', spineParent);
    const rArmParent = records.RightShoulder ? 'RightShoulder' : spineParent;
    if (ru.rSh) {
      qArm.multiplyQuaternions(qChest, ru.rSh.quaternion);
      applyBone('RightArm', qArm, rArmParent);
    } else {
      qArm.copy(qChest);
    }
    if (ru.rElb) {
      qFA.multiplyQuaternions(qArm, ru.rElb.quaternion);
      applyBone('RightForeArm', qFA, records.RightArm ? 'RightArm' : rArmParent);
    } else {
      qFA.copy(qArm);
    }
    if (records.RightHand) {
      applyBone('RightHand', qFA, records.RightForeArm ? 'RightForeArm' : rArmParent);
    }

    // Khóa góc mặt vợt trong lòng bàn tay khớp chính xác 2-bone IK & pronation của ru.racket
    if (racketHolder && ru.racket && currentW.RightHand) {
      qRacketChar.multiplyQuaternions(qFA, ru.racket.quaternion);
      qParentInv.copy(currentW.RightHand).invert();
      racketHolder.quaternion.multiplyQuaternions(qParentInv, qRacketChar);
    }

    // 4. Tay trái cân bằng
    if (records.LeftShoulder) passThrough('LeftShoulder', spineParent);
    const lArmParent = records.LeftShoulder ? 'LeftShoulder' : spineParent;
    if (ru.lSh) {
      qLArm.multiplyQuaternions(qChest, ru.lSh.quaternion);
      applyBone('LeftArm', qLArm, lArmParent);
    } else {
      qLArm.copy(qChest);
    }
    if (ru.lElb) {
      qLFA.multiplyQuaternions(qLArm, ru.lElb.quaternion);
      applyBone('LeftForeArm', qLFA, records.LeftArm ? 'LeftArm' : lArmParent);
    }

    // 5. Hai chân (hông -> gối -> cổ chân phẳng mặt sân)
    const legParent = records.Hips ? 'Hips' : null;
    if (ru.legR?.hip) {
      qRTh.multiplyQuaternions(qPelvis, ru.legR.hip.quaternion);
      applyBone('RightUpLeg', qRTh, legParent);
      if (ru.legR.knee) {
        qRShn.multiplyQuaternions(qRTh, ru.legR.knee.quaternion);
        applyBone('RightLeg', qRShn, records.RightUpLeg ? 'RightUpLeg' : legParent);
        if (ru.legR.ankle && records.RightFoot) {
          qRFt.multiplyQuaternions(qRShn, ru.legR.ankle.quaternion);
          applyBone('RightFoot', qRFt, records.RightLeg ? 'RightLeg' : legParent);
        }
      }
    }
    if (ru.legL?.hip) {
      qLTh.multiplyQuaternions(qPelvis, ru.legL.hip.quaternion);
      applyBone('LeftUpLeg', qLTh, legParent);
      if (ru.legL.knee) {
        qLShn.multiplyQuaternions(qLTh, ru.legL.knee.quaternion);
        applyBone('LeftLeg', qLShn, records.LeftUpLeg ? 'LeftUpLeg' : legParent);
        if (ru.legL.ankle && records.LeftFoot) {
          qLFt.multiplyQuaternions(qLShn, ru.legL.ankle.quaternion);
          applyBone('LeftFoot', qLFt, records.LeftLeg ? 'LeftLeg' : legParent);
        }
      }
    }
  }

  return {
    bones,
    records,
    handWorldScaleY,
    racketLocalOffset,
    syncFromProcedural,
  };
}

export async function tryLoadEquipmentGlb(kind, id, targetGroup) {
  if (!kind || !id || !targetGroup) return false;
  const manifest = await discoverModelManifest();
  const url = manifest?.[kind]?.[id];
  if (!url) return false;
  const gltf = await loadGlbModel(url);
  if (!gltf || !gltf.scene) return false;

  const model = gltf.scene.clone(true);
  model.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      if (obj.material && 'envMapIntensity' in obj.material) {
        obj.material.envMapIntensity = 1.15;
      }
    }
  });

  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  if (kind === 'rackets') {
    const targetH = 0.68;
    const maxDim = Math.max(size.x, size.y, size.z, 0.001);
    const sc = targetH / maxDim;
    model.scale.setScalar(sc);
    model.position.set(-center.x * sc, (-box.min.y - 0.045) * sc, -center.z * sc);
  } else {
    const targetL = 0.27;
    const maxDim = Math.max(size.x, size.y, size.z, 0.001);
    const sc = targetL / maxDim;
    model.scale.setScalar(sc);
    model.position.set(-center.x * sc, -box.min.y * sc - 0.072, -center.z * sc + 0.03);
  }

  const host = targetGroup.userData?.visualRoot || targetGroup;
  for (const child of host.children) {
    if (!child.userData?.isGlbEquip) child.visible = false;
  }
  model.userData.isGlbEquip = true;
  host.add(model);
  return true;
}

export function attachHybridAthlete(rigHolder, role = 'player', opts = {}) {
  const ctrl = {
    ready: false,
    role,
    currentState: 'Idle_Ready',
    mixer: null,
    actions: {},
    activeAction: null,
    model: null,
    retargeter: null,
    racketHolder: null,
    racketMesh: null,
    shoeMeshes: [],
    topMats: [],
    bottomMats: [],
    footwearMats: [],
    syncFromProcedural(ru) {
      if (!this.ready || !this.retargeter) return;
      this.retargeter.syncFromProcedural(ru, this.racketHolder);
    },
    update(dt, state, extra = {}, ru = null) {
      if (!this.ready) return;
      const nextState = resolveAthleteAnimState(state, extra);
      const nextAction = this.actions[nextState] || null;
      if (this.mixer && nextAction) {
        if (nextState !== this.currentState) {
          const isOneShot = ['Serve_Low', 'Serve_High', 'Forehand_Clear', 'Backhand_Drive', 'Net_Drop', 'Jump_Smash', 'Racket_Tap'].includes(nextState);
          nextAction.reset();
          if (isOneShot) {
            nextAction.setLoop(THREE.LoopOnce, 1);
            nextAction.clampWhenFinished = true;
          } else {
            nextAction.setLoop(THREE.LoopRepeat, Infinity);
            nextAction.clampWhenFinished = false;
          }
          if (this.activeAction && this.activeAction !== nextAction) {
            nextAction.crossFadeFrom(this.activeAction, isOneShot ? 0.12 : 0.22, true);
          }
          nextAction.play();
          this.activeAction = nextAction;
          this.currentState = nextState;
        }
        this.mixer.update(Math.min(0.05, Math.max(0.001, dt || 0.016)));
        return;
      }
      // Không có clip nướng cho trạng thái này -> retarget trực tiếp từ procedural rig
      if (this.activeAction) {
        this.activeAction.stop();
        this.activeAction = null;
      }
      this.currentState = nextState;
      if (ru && this.retargeter) {
        this.retargeter.syncFromProcedural(ru, this.racketHolder);
      }
    },
    applyKit(kitInfo) {
      if (!kitInfo) return;
      const shirtColor = new THREE.Color(kitInfo.shirtHex ?? 0xe11d48);
      const shortsColor = new THREE.Color(kitInfo.shortsHex ?? 0x0f172a);
      const brighten = shirtColor.clone().lerp(new THREE.Color(0xffffff), 0.14);
      for (const m of this.topMats) {
        if (!m.color) continue;
        m.color.copy(brighten);
        if (m.emissive) {
          m.emissive.copy(shirtColor);
          m.emissiveIntensity = 0.08;
        }
        m.needsUpdate = true;
      }
      for (const m of this.bottomMats) {
        if (!m.color) continue;
        m.color.copy(shortsColor).lerp(new THREE.Color(0x94a3b8), 0.18);
        m.needsUpdate = true;
      }
    },
    applyEquipment(racketId, shoeId) {
      if (this.racketMesh?.userData?.applyRacket) {
        this.racketMesh.userData.applyRacket(getRacket(racketId));
        tryLoadEquipmentGlb('rackets', racketId, this.racketMesh);
      }
      const sh = getShoe(shoeId);
      if (this.footwearMats.length > 0 && sh) {
        const upperHex = sh.upper ?? sh.accent ?? 0xf8fafc;
        const col = new THREE.Color(upperHex).lerp(new THREE.Color(0xffffff), 0.12);
        for (const m of this.footwearMats) {
          if (m.color) m.color.copy(col);
          m.needsUpdate = true;
        }
      } else {
        for (const sm of this.shoeMeshes) {
          sm?.userData?.applyShoe?.(sh);
          tryLoadEquipmentGlb('shoes', shoeId, sm);
        }
      }
    },
    setVisible(flag) {
      if (this.model) this.model.visible = !!flag;
    },
  };

  if (rigHolder?.userData) {
    rigHolder.userData.glbCtrl = ctrl;
  }

  (async () => {
    const manifest = await discoverModelManifest();
    const url = manifest?.athletes?.[role];
    if (!url) return;
    const gltf = await loadGlbModel(url);
    if (!gltf || !gltf.scene || !rigHolder?.userData?.root) return;

    const model = SkeletonUtils.clone(gltf.scene);
    const clonedMatCache = new Map();
    const topMats = [];
    const bottomMats = [];
    const footwearMats = [];
    let hasBuiltInFootwear = false;

    model.traverse((obj) => {
      if (!obj.isMesh) return;
      obj.castShadow = true;
      obj.receiveShadow = true;
      obj.frustumCulled = false;
      const origMats = Array.isArray(obj.material) ? obj.material : [obj.material];
      const nextMats = origMats.map((mt) => {
        if (!mt) return mt;
        let cl = clonedMatCache.get(mt);
        if (!cl) {
          cl = mt.clone();
          if ('envMapIntensity' in cl) cl.envMapIntensity = 1.05;
          clonedMatCache.set(mt, cl);
        }
        const tag = `${obj.name || ''} ${cl.name || ''}`;
        if (/outfit_top|shirt|jersey|torso_cloth|t0163_0mat/i.test(tag)) {
          if (!topMats.includes(cl)) topMats.push(cl);
        } else if (/outfit_bottom|shorts|pants|t0162_0mat/i.test(tag)) {
          if (!bottomMats.includes(cl)) bottomMats.push(cl);
        } else if (/footwear|shoe|sneaker|t0167_0mat/i.test(tag)) {
          hasBuiltInFootwear = true;
          if (!footwearMats.includes(cl)) footwearMats.push(cl);
        }
        return cl;
      });
      obj.material = Array.isArray(obj.material) ? nextMats : nextMats[0];
    });

    // Cập nhật ma trận xương sau SkeletonUtils.clone trước khi đo Box3 (tránh size = 0.0002 trên model FBX 0.01×)
    model.updateMatrixWorld(true);
    model.traverse((obj) => {
      if (obj.isSkinnedMesh) {
        obj.skeleton?.update?.();
        obj.computeBoundingBox?.();
      }
    });

    // Chuẩn hóa chiều cao ~1.78m, căn giữa X/Z và đứng chạm mặt sân y = 0
    const box = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    const sc = size.y > 0.0005 ? 1.78 / size.y : 1.0;
    model.scale.setScalar(sc);
    model.position.set(-center.x * sc, -box.min.y * sc, -center.z * sc);
    model.updateMatrixWorld(true);

    // Xây dựng retargeter trước khi gắn vợt (ghi nhận đúng bind pose)
    const retargeter = buildHumanoidRetargeter(model, sc);
    // Nếu chưa nhận diện được giày qua tên vật liệu nhưng mesh kéo xuống thấp dưới cổ chân -> coi như đã có sẵn giày
    if (!hasBuiltInFootwear && retargeter.bones.LeftFoot) {
      model.updateMatrixWorld(true);
      const footWP = new THREE.Vector3();
      retargeter.bones.LeftFoot.getWorldPosition(footWP);
      const normBox = new THREE.Box3().setFromObject(model);
      if (footWP.y - normBox.min.y >= 0.05) hasBuiltInFootwear = true;
    }
    const initRkId = rigHolder.userData._pendingEquip?.racketId || opts.racketId || 'drivex12';
    const initShId = rigHolder.userData._pendingEquip?.shoeId || opts.shoeId || 'pc65z4';

    let racketHolder = null;
    if (retargeter.bones.RightHand) {
      racketHolder = new THREE.Group();
      racketHolder.name = 'GlbRacketHolder';
      const invHandSc = 1 / Math.max(0.001, retargeter.handWorldScaleY);
      racketHolder.scale.setScalar(invHandSc);
      racketHolder.position.copy(retargeter.racketLocalOffset);
      const rkMesh = createProRacketMesh(getRacket(initRkId), { castShadow: true });
      racketHolder.add(rkMesh);
      retargeter.bones.RightHand.add(racketHolder);
      ctrl.racketHolder = racketHolder;
      ctrl.racketMesh = rkMesh;
      tryLoadEquipmentGlb('rackets', initRkId, rkMesh);
    }

    if (!hasBuiltInFootwear) {
      for (const key of ['LeftFoot', 'RightFoot']) {
        if (retargeter.bones[key]) {
          const shMesh = createProShoeMesh(getShoe(initShId));
          retargeter.bones[key].add(shMesh);
          ctrl.shoeMeshes.push(shMesh);
          tryLoadEquipmentGlb('shoes', initShId, shMesh);
        }
      }
    }

    const mixer = new THREE.AnimationMixer(model);
    const clips = Array.isArray(gltf.animations) ? gltf.animations : [];
    for (const st of ATHLETE_ANIM_STATES) {
      const clip = findMatchingClip(clips, st);
      if (clip) ctrl.actions[st] = mixer.clipAction(clip);
    }
    if (ctrl.actions.Idle_Ready) {
      ctrl.actions.Idle_Ready.play();
      ctrl.activeAction = ctrl.actions.Idle_Ready;
    }

    rigHolder.userData.root.add(model);
    if (rigHolder.userData.body) rigHolder.userData.body.visible = false;

    ctrl.model = model;
    ctrl.mixer = mixer;
    ctrl.retargeter = retargeter;
    ctrl.topMats = topMats;
    ctrl.bottomMats = bottomMats;
    ctrl.footwearMats = footwearMats;
    ctrl.ready = true;

    // Áp ngay màu áo & trang bị chờ (nếu applyKit/applyEquipment được gọi trước khi GLB tải xong)
    if (rigHolder.userData._pendingKit) ctrl.applyKit(rigHolder.userData._pendingKit);
    ctrl.applyEquipment(initRkId, initShId);
    retargeter.syncFromProcedural(rigHolder.userData, racketHolder);
  })();

  return ctrl;
}
