'use strict';
import * as THREE from '../../vendor/three/three.module.js';
import { GLTFLoader } from '../../vendor/three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from '../../vendor/three/addons/loaders/DRACOLoader.js';
import { MeshoptDecoder } from '../../vendor/three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from '../../vendor/three/addons/utils/SkeletonUtils.js';
import { getRacket, getShoe } from '../equipment.js?v=54';
import { createProRacketMesh, createProShoeMesh } from './equipment3d.js?v=54';
import { isFemaleAthleteName } from './athleteMesh.js?v=54';

const FEMALE_BOT_IDS = new Set(['tty', 'anseyoung', 'chenyufei', 'nguyenthuylinh']);

/* Hồ sơ nhận diện riêng cho đủ 22 VĐV BWF + người chơi + HLV (màu tóc, da, vóc dáng, băng đô, áo đấu đặc trưng) */
export const ATHLETE_LIKENESS = {
  player:          { build: [1.00, 1.00, 1.00] },
  coach:           { hairHex: 0x1e293b, shirtHex: 0x0f766e, shortsHex: 0x0f172a, build: [1.03, 1.00, 1.03] },
  lindan:          { hairHex: 0x14161a, shirtHex: 0x18181b, shortsHex: 0x111827, headband: 0xfacc15, build: [1.04, 1.01, 1.03] },
  lcw:             { hairHex: 0x14161a, skinTint: 0xf5e2d0, shirtHex: 0x111827, shortsHex: 0x0f172a, build: [0.95, 0.97, 0.95] },
  axelsen:         { hairHex: 0xd4b483, skinTint: 0xfaf0e6, shirtHex: 0xf8fafc, shortsHex: 0xc60c30, headband: 0xffffff, build: [0.99, 1.07, 0.99] },
  momota:          { hairHex: 0x1c1917, shirtHex: 0xf8fafc, shortsHex: 0x0f172a, build: [0.97, 0.98, 0.97] },
  ctc:             { hairHex: 0x14161a, shirtHex: 0x1d4ed8, shortsHex: 0x0f172a, headband: 0xf8fafc, build: [1.03, 1.02, 1.03] },
  tty:             { hairHex: 0x1c1917, shirtHex: 0x1d4ed8, shortsHex: 0x0f172a, headband: 0xf8fafc, build: [0.96, 0.94, 0.96] },
  lyd:             { hairHex: 0x1c1917, shirtHex: 0x0f172a, shortsHex: 0x1e293b, build: [1.02, 1.01, 1.02] },
  zsw:             { hairHex: 0x14161a, shirtHex: 0x9f1239, shortsHex: 0x111827, build: [0.98, 0.99, 0.98] },
  shiyuqi:         { hairHex: 0x14161a, shirtHex: 0x1e293b, shortsHex: 0x0f172a, build: [1.01, 1.02, 1.01] },
  anthonyginting:  { hairHex: 0x14161a, skinTint: 0xebd0ba, shirtHex: 0xf8fafc, shortsHex: 0xb91c1c, build: [0.95, 0.95, 0.95] },
  jonatanchristie: { hairHex: 0x14161a, skinTint: 0xedd3be, shirtHex: 0x0f766e, shortsHex: 0x0f172a, build: [1.06, 1.01, 1.05] },
  kunlavut:        { hairHex: 0x14161a, skinTint: 0xecd2be, shirtHex: 0x1e3a8a, shortsHex: 0x0f172a, build: [1.00, 0.99, 1.00] },
  anseyoung:       { hairHex: 0x1c1917, skinTint: 0xfff5ee, shirtHex: 0x0f172a, shortsHex: 0x0f172a, build: [0.97, 0.97, 0.97] },
  chenyufei:       { hairHex: 0x1c1917, skinTint: 0xfff5ee, shirtHex: 0xb91c1c, shortsHex: 0x111827, build: [0.98, 0.98, 0.98] },
  andersantonsen:  { hairHex: 0x9c7a54, skinTint: 0xfaf0e6, shirtHex: 0xf8fafc, shortsHex: 0x0f172a, build: [1.01, 1.04, 1.01] },
  kodainaraoka:    { hairHex: 0x18181b, shirtHex: 0xe2e8f0, shortsHex: 0x1e293b, build: [0.97, 0.96, 0.97] },
  leeziijia:       { hairHex: 0x14161a, shirtHex: 0xca8a04, shortsHex: 0x0f172a, build: [1.04, 1.05, 1.04] },
  lohkeanyew:      { hairHex: 0x14161a, shirtHex: 0x0284c7, shortsHex: 0x0f172a, build: [0.98, 0.99, 0.98] },
  nguyentienminh:  { hairHex: 0x14161a, shirtHex: 0xf8fafc, shortsHex: 0x7f1d1d, headband: 0xfacc15, build: [0.96, 0.95, 0.96] },
  nguyenthuylinh:  { hairHex: 0x1c1917, skinTint: 0xfff5ee, shirtHex: 0xf8fafc, shortsHex: 0x7f1d1d, build: [0.95, 0.95, 0.95] },
  leducphat:       { hairHex: 0x14161a, shirtHex: 0x1e3a8a, shortsHex: 0x0f172a, build: [1.03, 1.04, 1.03] },
  nguyenhaidang:   { hairHex: 0x14161a, shirtHex: 0x334155, shortsHex: 0x0f172a, build: [0.95, 0.96, 0.95] },
};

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
  Spine: /^(mixamorig[:_]?)?(spine(?:_\d+)*|spine\.0?1)$/i,
  Spine1: /^(mixamorig[:_]?)?(spine1(?:_\d+)*|spine\.02|spine_02(?:_\d+)*)$/i,
  Spine2: /^(mixamorig[:_]?)?(spine2(?:_\d+)*|spine\.03|spine_03(?:_\d+)*|chest(?:_\d+)*)$/i,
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
let _mocapPromise = null;
let _mocapLib = null;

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
  try {
    if (MeshoptDecoder) loader.setMeshoptDecoder(MeshoptDecoder);
  } catch (e) {}
  _gltfLoader = loader;
  return loader;
}

export function loadMocapLibrary() {
  if (_mocapLib) return Promise.resolve(_mocapLib);
  if (_mocapPromise) return _mocapPromise;
  _mocapPromise = (async () => {
    if (typeof fetch !== 'function') return null;
    try {
      const res = await fetch('assets/models/animations/badminton_mocap.json', { cache: 'force-cache' });
      if (!res.ok) return null;
      const data = await res.json();
      if (!data || !data.clips) return null;
      _mocapLib = data;
      return data;
    } catch (e) {
      return null;
    }
  })();
  return _mocapPromise;
}

const _mocapQ0 = new THREE.Quaternion();
const _mocapQ1 = new THREE.Quaternion();

export function sampleMocapFrame(clip, timeSec, outBoneQuats, loop = true) {
  if (!clip || !clip.bones || !clip.frames) return 0;
  const dur = Math.max(0.001, clip.dur || 1);
  const t = loop ? (((timeSec % dur) + dur) % dur) : Math.max(0, Math.min(dur, timeSec));
  const fMax = clip.frames - 1;
  const fPos = (t / dur) * fMax;
  const i0 = Math.min(fMax, Math.floor(fPos));
  const i1 = Math.min(fMax, i0 + 1);
  const alpha = fPos - i0;
  const o0 = i0 * 4;
  const o1 = i1 * 4;

  for (const key of Object.keys(clip.bones)) {
    const arr = clip.bones[key];
    let out = outBoneQuats[key];
    if (!out) {
      out = new THREE.Quaternion();
      outBoneQuats[key] = out;
    }
    _mocapQ0.set(arr[o0], arr[o0 + 1], arr[o0 + 2], arr[o0 + 3]);
    _mocapQ1.set(arr[o1], arr[o1 + 1], arr[o1 + 2], arr[o1 + 3]);
    out.slerpQuaternions(_mocapQ0, _mocapQ1, alpha);
  }
  const dy0 = clip.dy?.[i0] || 0;
  const dy1 = clip.dy?.[i1] || 0;
  return dy0 + (dy1 - dy0) * alpha;
}

function normalizeManifest(data) {
  const a = data?.athletes || {};
  const rawById = a.byId && typeof a.byId === 'object' ? a.byId : {};
  const byId = {};
  for (const [k, v] of Object.entries(rawById)) {
    if (v) byId[String(k).trim().toLowerCase()] = v;
  }
  const player = a.player || null;
  const opponent = a.opponent || null;
  const male = a.male || player || null;
  const female = a.female || opponent || null;
  return {
    athletes: { player, opponent, male, female, byId },
    rackets: data?.rackets && typeof data.rackets === 'object' ? data.rackets : {},
    shoes: data?.shoes && typeof data.shoes === 'object' ? data.shoes : {},
  };
}

export function discoverModelManifest() {
  if (_manifestPromise) return _manifestPromise;
  _manifestPromise = (async () => {
    const empty = normalizeManifest(null);
    if (typeof fetch !== 'function') return empty;
    if (!isStaticHost()) {
      try {
        const res = await fetch('/api/models', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          if (data && typeof data === 'object') return normalizeManifest(data);
        }
      } catch (e) {}
    }
    try {
      const res = await fetch('assets/models/manifest.json', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (data && typeof data === 'object') return normalizeManifest(data);
      }
    } catch (e) {}
    return empty;
  })();
  return _manifestPromise;
}

export function resolveAthleteModelUrl(manifest, { role = 'opponent', athleteId = '', playerName = '' } = {}) {
  const a = manifest?.athletes || {};
  const byId = a.byId || {};
  const id = String(athleteId || '').trim().toLowerCase();
  const isFemale = FEMALE_BOT_IDS.has(id) || isFemaleAthleteName(playerName);

  if (id && id !== 'player' && id !== 'online_opp' && byId[id]) {
    return byId[id];
  }
  if (role === 'player') {
    if (byId.player) return byId.player;
    if (isFemale && a.female) return a.female;
    return a.player || a.male || null;
  }
  if (isFemale) {
    return a.female || a.opponent || a.male || null;
  }
  return a.male || a.player || a.opponent || null;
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
  const used = new Set();
  const fingerBones = {};
  const fingerRx = /^(mixamorig[:_]?)?RightHand(Thumb|Index|Middle|Ring|Pinky)([1-4])(?:_\d+)*$/i;
  root.traverse((obj) => {
    if (!obj || !obj.name || obj.isMesh) return;
    for (const [key, rx] of Object.entries(BONE_PATTERNS)) {
      if (!bones[key] && !used.has(obj) && rx.test(obj.name)) {
        // Tránh node gốc tên "root" bị nhận nhầm làm Hips
        if (key === 'Hips' && /^root(?:_\d+)*$/i.test(obj.name)) continue;
        bones[key] = obj;
        used.add(obj);
        break;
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

    // Tích các xương trung gian không ánh xạ (vd: spine_04, spine_05, neck_02) giữa xương cha chuẩn và xương hiện tại
    const midQ = new THREE.Quaternion();
    let curAnc = bone.parent;
    const boneSetVals = new Set(Object.values(bones));
    while (curAnc && curAnc !== model && !boneSetVals.has(curAnc)) {
      midQ.premultiply(curAnc.quaternion);
      curAnc = curAnc.parent;
    }

    records[key] = {
      bone,
      qBindW,
      qRefW,
      restLocalQ: bone.quaternion.clone(),
      parentBindWInv,
      midQ,
    };
    currentW[key] = qBindW.clone();
  }

  // Ghi nhận vị trí nghỉ & vector trục +Y thế giới quy đổi về không gian cha của Hips (hỗ trợ cả Armature Z-up / scale 100×)
  const hipsRestPos = bones.Hips ? bones.Hips.position.clone() : new THREE.Vector3();
  const hipsUpLocal = new THREE.Vector3(0, 1 / Math.max(0.0001, modelScale || 1), 0);
  if (bones.Hips?.parent) {
    const pOrigin = new THREE.Vector3();
    const pUp = new THREE.Vector3(0, 1, 0);
    bones.Hips.getWorldPosition(pOrigin);
    pUp.add(pOrigin);
    bones.Hips.parent.worldToLocal(pOrigin);
    bones.Hips.parent.worldToLocal(pUp);
    hipsUpLocal.subVectors(pUp, pOrigin);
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
      qParentInv.multiplyQuaternions(currentW[parentKey], rec.midQ).invert();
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
      currentW[key].multiplyQuaternions(currentW[parentKey], rec.midQ).multiply(rec.restLocalQ);
    }
  }

  function syncFromProcedural(ru, racketHolder = null, mocapBlend = null) {
    if (!ru || !ru.pelvis || !ru.torso) return;
    const mp = mocapBlend?.pose || null;
    const legW = mp ? (mocapBlend.legW || 0) : 0;
    const torsoW = mp ? (mocapBlend.torsoW || 0) : 0;
    const lArmW = mp ? (mocapBlend.leftArmW || 0) : 0;
    const rArmW = mp ? (mocapBlend.rightArmW || 0) : 0;
    const dyW = mp ? (mocapBlend.dyW || 0) : 0;

    // 1. Hông & cột sống (chia đều 35% Spine, 35% Spine1, 30% Spine2)
    qTmp.copy(ru.pelvis.quaternion);
    if (mp && torsoW > 0.001 && mp.Hips) qTmp.slerp(mp.Hips, torsoW);
    const qPelvis = qTmp;
    const qTorso = ru.torso.quaternion;
    const qHead = ru.headGrp ? ru.headGrp.quaternion : IDENTITY_Q;

    applyBone('Hips', qPelvis, null);
    if (bones.Hips && ru.body) {
      let dy = (ru.body.position.y || 0.895) - 0.895;
      if (mp && dyW > 0.001 && typeof mocapBlend.dy === 'number') {
        dy += (mocapBlend.dy - dy) * dyW;
      }
      bones.Hips.position.copy(hipsRestPos).addScaledVector(hipsUpLocal, dy);
    }

    let spineParent = records.Hips ? 'Hips' : null;
    if (records.Spine) {
      qSp.copy(IDENTITY_Q).slerp(qTorso, 0.35);
      qSp.premultiply(qPelvis);
      if (mp && torsoW > 0.001 && mp.Spine) qSp.slerp(mp.Spine, torsoW);
      applyBone('Spine', qSp, spineParent);
      spineParent = 'Spine';
    }
    if (records.Spine1) {
      qSp1.copy(IDENTITY_Q).slerp(qTorso, 0.70);
      qSp1.premultiply(qPelvis);
      if (mp && torsoW > 0.001 && mp.Spine1) qSp1.slerp(mp.Spine1, torsoW);
      applyBone('Spine1', qSp1, spineParent);
      spineParent = 'Spine1';
    }
    qChest.multiplyQuaternions(ru.pelvis.quaternion, qTorso);
    if (mp && torsoW > 0.001 && mp.Spine2) qChest.slerp(mp.Spine2, torsoW);
    if (records.Spine2) {
      applyBone('Spine2', qChest, spineParent);
      spineParent = 'Spine2';
    }

    // 2. Cổ & đầu (giữ ánh mắt bám cầu khi hòa mocap)
    if (records.Neck) {
      qNk.copy(IDENTITY_Q).slerp(qHead, 0.35);
      qNk.premultiply(qChest);
      if (mp && torsoW > 0.001 && mp.Neck) qNk.slerp(mp.Neck, torsoW * 0.6);
      applyBone('Neck', qNk, spineParent);
    }
    if (records.Head) {
      qNk.multiplyQuaternions(qChest, qHead);
      if (mp && torsoW > 0.001 && mp.Head) qNk.slerp(mp.Head, torsoW * 0.4);
      applyBone('Head', qNk, records.Neck ? 'Neck' : spineParent);
    }

    // 3. Tay phải cầm vợt (qua clavicle RightShoulder nếu có — giữ IK tuyệt đối khi rArmW = 0)
    if (records.RightShoulder) passThrough('RightShoulder', spineParent);
    const rArmParent = records.RightShoulder ? 'RightShoulder' : spineParent;
    if (ru.rSh) {
      qArm.multiplyQuaternions(qChest, ru.rSh.quaternion);
      if (mp && rArmW > 0.001 && mp.RightArm) qArm.slerp(mp.RightArm, rArmW);
      applyBone('RightArm', qArm, rArmParent);
    } else {
      qArm.copy(qChest);
    }
    if (ru.rElb) {
      qFA.multiplyQuaternions(qArm, ru.rElb.quaternion);
      if (mp && rArmW > 0.001 && mp.RightForeArm) qFA.slerp(mp.RightForeArm, rArmW);
      applyBone('RightForeArm', qFA, records.RightArm ? 'RightArm' : rArmParent);
    } else {
      qFA.copy(qArm);
    }
    if (records.RightHand) {
      qNk.copy(qFA);
      if (mp && rArmW > 0.001 && mp.RightHand) qNk.slerp(mp.RightHand, rArmW);
      applyBone('RightHand', qNk, records.RightForeArm ? 'RightForeArm' : rArmParent);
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
      if (mp && lArmW > 0.001 && mp.LeftArm) qLArm.slerp(mp.LeftArm, lArmW);
      applyBone('LeftArm', qLArm, lArmParent);
    } else {
      qLArm.copy(qChest);
    }
    if (ru.lElb) {
      qLFA.multiplyQuaternions(qLArm, ru.lElb.quaternion);
      if (mp && lArmW > 0.001 && mp.LeftForeArm) qLFA.slerp(mp.LeftForeArm, lArmW);
      applyBone('LeftForeArm', qLFA, records.LeftArm ? 'LeftArm' : lArmParent);
    }

    // 5. Hai chân (hông -> gối -> cổ chân phẳng mặt sân)
    const legParent = records.Hips ? 'Hips' : null;
    if (ru.legR?.hip) {
      qRTh.multiplyQuaternions(ru.pelvis.quaternion, ru.legR.hip.quaternion);
      if (mp && legW > 0.001 && mp.RightUpLeg) qRTh.slerp(mp.RightUpLeg, legW);
      applyBone('RightUpLeg', qRTh, legParent);
      if (ru.legR.knee) {
        qRShn.multiplyQuaternions(qRTh, ru.legR.knee.quaternion);
        if (mp && legW > 0.001 && mp.RightLeg) qRShn.slerp(mp.RightLeg, legW);
        applyBone('RightLeg', qRShn, records.RightUpLeg ? 'RightUpLeg' : legParent);
        if (ru.legR.ankle && records.RightFoot) {
          qRFt.multiplyQuaternions(qRShn, ru.legR.ankle.quaternion);
          if (mp && legW > 0.001 && mp.RightFoot) qRFt.slerp(mp.RightFoot, legW);
          applyBone('RightFoot', qRFt, records.RightLeg ? 'RightLeg' : legParent);
        }
      }
    }
    if (ru.legL?.hip) {
      qLTh.multiplyQuaternions(ru.pelvis.quaternion, ru.legL.hip.quaternion);
      if (mp && legW > 0.001 && mp.LeftUpLeg) qLTh.slerp(mp.LeftUpLeg, legW);
      applyBone('LeftUpLeg', qLTh, legParent);
      if (ru.legL.knee) {
        qLShn.multiplyQuaternions(qLTh, ru.legL.knee.quaternion);
        if (mp && legW > 0.001 && mp.LeftLeg) qLShn.slerp(mp.LeftLeg, legW);
        applyBone('LeftLeg', qLShn, records.LeftUpLeg ? 'LeftUpLeg' : legParent);
        if (ru.legL.ankle && records.LeftFoot) {
          qLFt.multiplyQuaternions(qLShn, ru.legL.ankle.quaternion);
          if (mp && legW > 0.001 && mp.LeftFoot) qLFt.slerp(mp.LeftFoot, legW);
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
    activeUrl: null,
    _loadSeq: 0,
    _clonedMats: [],
    _mounted: false,
    _lastReqKey: '',
    currentState: 'Idle_Ready',
    mixer: null,
    actions: {},
    activeAction: null,
    model: null,
    retargeter: null,
    _mocapT: 0,
    _mocapFade: 0,
    _mocapPoseA: {},
    _mocapPoseB: {},
    _mocapPoseOut: {},
    racketHolder: null,
    racketMesh: null,
    shoeMeshes: [],
    topMats: [],
    bottomMats: [],
    footwearMats: [],
    hairMats: [],
    skinMats: [],
    headbandGrp: null,
    headbandMat: null,
    baseScale: 1,
    baseCenter: new THREE.Vector3(),
    baseMinY: 0,
    syncFromProcedural(ru, mocapBlend = null) {
      if (!this.ready || !this.retargeter) return;
      this.retargeter.syncFromProcedural(ru, this.racketHolder, mocapBlend);
    },
    _computeMocapBlend(dt, state, nextState) {
      if (!_mocapLib || !_mocapLib.clips) return null;
      const clips = _mocapLib.clips;
      const safeDt = Math.min(0.05, Math.max(0.001, dt || 0.016));
      const speed = Math.hypot(state?.vx || 0, state?.vz || 0);
      const isAirborne = state && state.onGround === false;
      const isSwing = !!(state?.sw && state.sw.active);

      let targetFade = 0;
      let legW = 0, torsoW = 0, leftArmW = 0, rightArmW = 0, dyW = 0;
      let dy = 0;
      let poseOut = null;

      if (isAirborne || nextState === 'Jump_Smash' || nextState === 'Racket_Tap' || nextState === 'Post_Match_Hug' || nextState === 'Victory') {
        targetFade = 0;
      } else if (nextState === 'Walk_Entrance' && clips.Walk_Fwd) {
        this._mocapT += safeDt * 1.05;
        dy = sampleMocapFrame(clips.Walk_Fwd, this._mocapT, this._mocapPoseOut, true);
        poseOut = this._mocapPoseOut;
        targetFade = 1;
        legW = 0.85; torsoW = 0.55; leftArmW = 0.65; rightArmW = 0.15; dyW = 0.70;
      } else if (nextState === 'Lunge_Front' && clips.Gym_Lunge) {
        this._mocapT += safeDt * 0.9;
        const lungePhase = Math.min(1.65, 0.45 + (state?.lunge || 0.4) * 1.1);
        dy = sampleMocapFrame(clips.Gym_Lunge, lungePhase, this._mocapPoseOut, false);
        poseOut = this._mocapPoseOut;
        targetFade = 1;
        legW = 0.48; torsoW = 0.25; leftArmW = 0.15; rightArmW = 0.0; dyW = 0.30;
      } else if (nextState === 'Run_4Dir' && clips.Run_Fwd && clips.Run_Bwd && clips.Run_Left && clips.Run_Right) {
        const rate = 0.82 + Math.min(0.65, speed * 0.16);
        this._mocapT += safeDt * rate;
        const yaw = (rigHolder?.userData?.root?.rotation?.y || 0) + (rigHolder?.rotation?.y || 0);
        const vx = state?.vx || 0;
        const vz = state?.vz || 0;
        const localFwd = vx * Math.sin(yaw) + vz * Math.cos(yaw);
        const localRight = -(vx * Math.cos(yaw) - vz * Math.sin(yaw));
        const absF = Math.abs(localFwd);
        const absR = Math.abs(localRight);
        const sum = absF + absR;
        const latMix = sum > 0.001 ? (absR / sum) : 0;

        const clipFB = localFwd >= 0 ? clips.Run_Fwd : clips.Run_Bwd;
        const clipLR = localRight >= 0 ? clips.Run_Right : clips.Run_Left;
        const dyA = sampleMocapFrame(clipFB, this._mocapT, this._mocapPoseA, true);
        const dyB = sampleMocapFrame(clipLR, this._mocapT, this._mocapPoseB, true);
        dy = dyA + (dyB - dyA) * latMix;

        poseOut = this._mocapPoseOut;
        for (const k of Object.keys(this._mocapPoseA)) {
          let o = poseOut[k];
          if (!o) {
            o = new THREE.Quaternion();
            poseOut[k] = o;
          }
          const qb = this._mocapPoseB[k];
          if (qb) o.slerpQuaternions(this._mocapPoseA[k], qb, latMix);
          else o.copy(this._mocapPoseA[k]);
        }

        const spScale = Math.min(1, Math.max(0.25, (speed - 0.55) / 2.65));
        targetFade = 1;
        legW = (isSwing ? 0.55 : 0.78) * (0.65 + 0.35 * spScale);
        torsoW = isSwing ? 0.15 : 0.35;
        leftArmW = isSwing ? 0.0 : 0.25;
        rightArmW = 0.0;
        dyW = isSwing ? 0.25 : 0.55;
      } else if (nextState === 'Idle_Ready' && clips.Idle) {
        this._mocapT += safeDt;
        dy = sampleMocapFrame(clips.Idle, this._mocapT, this._mocapPoseOut, true);
        poseOut = this._mocapPoseOut;
        targetFade = 1;
        legW = 0.45; torsoW = 0.35; leftArmW = 0.25; rightArmW = 0.0; dyW = 0.35;
      } else {
        targetFade = 0;
      }

      const blendRate = targetFade > this._mocapFade ? 10 : 12;
      this._mocapFade += (targetFade - this._mocapFade) * Math.min(1, safeDt * blendRate);
      if (!poseOut || this._mocapFade < 0.01) return null;
      const f = this._mocapFade;
      return {
        pose: poseOut,
        dy,
        legW: legW * f,
        torsoW: torsoW * f,
        leftArmW: leftArmW * f,
        rightArmW: rightArmW * f,
        dyW: dyW * f,
      };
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
      // Không có clip nướng cho trạng thái này -> retarget từ procedural rig + hòa mocap thật (nếu đã tải)
      if (this.activeAction) {
        this.activeAction.stop();
        this.activeAction = null;
      }
      this.currentState = nextState;
      if (ru && this.retargeter) {
        const mocapBlend = this._computeMocapBlend(dt, state, nextState);
        this.retargeter.syncFromProcedural(ru, this.racketHolder, mocapBlend);
      }
    },
    applyKit(kitInfo) {
      if (!kitInfo) return;
      const aid = String(kitInfo.athleteId || '').trim().toLowerCase();
      const prof = ATHLETE_LIKENESS[aid] || null;
      const shirtHex = prof?.shirtHex ?? kitInfo.shirtHex ?? 0xe11d48;
      const shortsHex = prof?.shortsHex ?? kitInfo.shortsHex ?? 0x0f172a;
      const shirtColor = new THREE.Color(shirtHex);
      const shortsColor = new THREE.Color(shortsHex);
      const isNearWhite = shirtColor.r > 0.90 && shirtColor.g > 0.90 && shirtColor.b > 0.90;
      const brighten = isNearWhite
        ? shirtColor.clone()
        : shirtColor.clone().lerp(new THREE.Color(0xffffff), 0.06);
      for (const m of this.topMats) {
        if (!m.color) continue;
        m.color.copy(brighten);
        if (m.emissive) {
          m.emissive.copy(shirtColor);
          m.emissiveIntensity = isNearWhite ? 0 : 0.05;
        }
        m.needsUpdate = true;
      }
      for (const m of this.bottomMats) {
        if (!m.color) continue;
        m.color.copy(shortsColor).lerp(new THREE.Color(0x94a3b8), 0.18);
        m.needsUpdate = true;
      }
      if (this.hairMats.length > 0 && prof?.hairHex != null) {
        const hc = new THREE.Color(prof.hairHex);
        for (const m of this.hairMats) {
          if (m.color) m.color.copy(hc);
          m.needsUpdate = true;
        }
      }
      if (this.skinMats.length > 0) {
        const scCol = new THREE.Color(prof?.skinTint ?? 0xffffff);
        for (const m of this.skinMats) {
          if (m.color) m.color.copy(scCol);
          m.needsUpdate = true;
        }
      }
      if (this.headbandGrp && this.headbandMat) {
        if (prof?.headband != null) {
          this.headbandGrp.visible = true;
          this.headbandMat.color.setHex(prof.headband);
          this.headbandMat.needsUpdate = true;
        } else {
          this.headbandGrp.visible = false;
        }
      }
      if (this.model && this._mounted) {
        const b = prof?.build || [1, 1, 1];
        const sc = this.baseScale || 1;
        this.model.scale.set(sc * b[0], sc * b[1], sc * b[2]);
        this.model.position.set(
          -this.baseCenter.x * sc * b[0],
          -this.baseMinY * sc * b[1],
          -this.baseCenter.z * sc * b[2]
        );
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
    setAthlete({ athleteId = '', playerName = '' } = {}) {
      const reqKey = `${role}|${String(athleteId || '').toLowerCase()}|${playerName || ''}`;
      if (reqKey === this._lastReqKey) return;
      this._lastReqKey = reqKey;
      const mySeq = ++this._loadSeq;
      (async () => {
        const manifest = await discoverModelManifest();
        if (mySeq !== this._loadSeq) return;
        const url = resolveAthleteModelUrl(manifest, { role, athleteId, playerName });
        await loadUrl(url, mySeq);
      })();
    },
  };

  function cleanupActiveModel() {
    if (ctrl.model && rigHolder?.userData?.root) {
      rigHolder.userData.root.remove(ctrl.model);
    }
    if (ctrl.mixer) {
      try { ctrl.mixer.stopAllAction(); } catch (e) {}
    }
    // Chỉ dispose bản clone vật liệu riêng — tuyệt đối không dispose geometry/texture dùng chung trong _gltfCache
    for (const mt of ctrl._clonedMats) {
      try { mt?.dispose?.(); } catch (e) {}
    }
    if (ctrl.headbandGrp) {
      ctrl.headbandGrp.traverse((o) => {
        if (o.geometry?.dispose) o.geometry.dispose();
        if (o.material?.dispose) o.material.dispose();
      });
      ctrl.headbandGrp.parent?.remove(ctrl.headbandGrp);
    }
    ctrl._clonedMats = [];
    ctrl.model = null;
    ctrl.mixer = null;
    ctrl.actions = {};
    ctrl.activeAction = null;
    ctrl.retargeter = null;
    ctrl.racketHolder = null;
    ctrl.racketMesh = null;
    ctrl.shoeMeshes = [];
    ctrl.topMats = [];
    ctrl.bottomMats = [];
    ctrl.footwearMats = [];
    ctrl.hairMats = [];
    ctrl.skinMats = [];
    ctrl.headbandGrp = null;
    ctrl.headbandMat = null;
    ctrl._mounted = false;
  }

  async function loadUrl(url, seq) {
    if (url === ctrl.activeUrl && ctrl._mounted) return;
    if (!url) {
      cleanupActiveModel();
      ctrl.activeUrl = null;
      ctrl.ready = false;
      if (rigHolder?.userData?.body) rigHolder.userData.body.visible = true;
      return;
    }

    const gltf = await loadGlbModel(url);
    if (seq !== ctrl._loadSeq) return;
    if (!gltf || !gltf.scene || !rigHolder?.userData?.root) {
      if (!ctrl._mounted && rigHolder?.userData?.body) rigHolder.userData.body.visible = true;
      return;
    }

    const model = SkeletonUtils.clone(gltf.scene);
    const clonedMatCache = new Map();
    const clonedMats = [];
    const topMats = [];
    const bottomMats = [];
    const footwearMats = [];
    const hairMats = [];
    const skinMats = [];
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
          clonedMats.push(cl);
        }
        const matName = String(cl.name || '');
        const tag = `${obj.name || ''} ${matName}`;
        // Không nhuộm vật liệu atlas đơn (Wolf3D_Avatar, Tripo AI) để tránh ám màu cả mặt/tóc/áo
        if (!/wolf3d_avatar|tripo_mat/i.test(matName)) {
          if (/outfit_top|shirt|jersey|torso_cloth|t0163_0mat/i.test(tag)) {
            if (!topMats.includes(cl)) topMats.push(cl);
          } else if (/outfit_bottom|shorts|pants|t0162_0mat/i.test(tag)) {
            if (!bottomMats.includes(cl)) bottomMats.push(cl);
          } else if (/footwear|shoe|sneaker|t0167_0mat/i.test(tag)) {
            hasBuiltInFootwear = true;
            if (!footwearMats.includes(cl)) footwearMats.push(cl);
          } else if (/wolf3d_hair|t0078_0mat|\bhair\b|ponytail/i.test(tag)) {
            if (!hairMats.includes(cl)) hairMats.push(cl);
          } else if (/wolf3d_skin|wolf3d_body|t0168_0mat|t0166_0mat|\bskin\b/i.test(tag)) {
            if (!skinMats.includes(cl)) skinMats.push(cl);
          }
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
    let racketMesh = null;
    if (retargeter.bones.RightHand) {
      racketHolder = new THREE.Group();
      racketHolder.name = 'GlbRacketHolder';
      const invHandSc = 1 / Math.max(0.001, retargeter.handWorldScaleY);
      racketHolder.scale.setScalar(invHandSc);
      racketHolder.position.copy(retargeter.racketLocalOffset);
      racketMesh = createProRacketMesh(getRacket(initRkId), { castShadow: true });
      racketHolder.add(racketMesh);
      retargeter.bones.RightHand.add(racketHolder);
      tryLoadEquipmentGlb('rackets', initRkId, racketMesh);
    }

    const shoeMeshes = [];
    if (!hasBuiltInFootwear) {
      for (const key of ['LeftFoot', 'RightFoot']) {
        if (retargeter.bones[key]) {
          const shMesh = createProShoeMesh(getShoe(initShId));
          retargeter.bones[key].add(shMesh);
          shoeMeshes.push(shMesh);
          tryLoadEquipmentGlb('shoes', initShId, shMesh);
        }
      }
    }

    let headbandGrp = null;
    let headbandMat = null;
    if (retargeter.bones.Head) {
      const hBone = retargeter.bones.Head;
      const hs = new THREE.Vector3();
      hBone.getWorldScale(hs);
      const invHeadSc = 1 / Math.max(0.001, hs.y);
      const qBindHeadInv = retargeter.records.Head.qBindW.clone().invert();
      headbandGrp = new THREE.Group();
      headbandGrp.name = 'AthleteHeadband';
      headbandGrp.scale.setScalar(invHeadSc);
      headbandGrp.quaternion.copy(qBindHeadInv);
      headbandGrp.position.copy(new THREE.Vector3(0, 0.112, 0.012).applyQuaternion(qBindHeadInv).multiplyScalar(invHeadSc));
      headbandMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72, metalness: 0.05 });
      const bandMesh = new THREE.Mesh(new THREE.TorusGeometry(0.086, 0.012, 8, 28), headbandMat);
      bandMesh.rotation.x = Math.PI / 2;
      bandMesh.scale.set(1.0, 1.0, 1.12);
      bandMesh.castShadow = true;
      headbandGrp.add(bandMesh);
      headbandGrp.visible = false;
      hBone.add(headbandGrp);
    }

    const mixer = new THREE.AnimationMixer(model);
    const clips = Array.isArray(gltf.animations) ? gltf.animations : [];
    const actions = {};
    let activeAction = null;
    for (const st of ATHLETE_ANIM_STATES) {
      const clip = findMatchingClip(clips, st);
      if (clip) actions[st] = mixer.clipAction(clip);
    }
    if (actions.Idle_Ready) {
      actions.Idle_Ready.play();
      activeAction = actions.Idle_Ready;
    }

    // Hoán đổi an toàn (tránh race condition & ghost mesh)
    if (seq !== ctrl._loadSeq) {
      for (const mt of clonedMats) {
        try { mt?.dispose?.(); } catch (e) {}
      }
      if (headbandGrp) {
        headbandGrp.traverse((o) => {
          if (o.geometry?.dispose) o.geometry.dispose();
          if (o.material?.dispose) o.material.dispose();
        });
      }
      return;
    }

    cleanupActiveModel();
    rigHolder.userData.root.add(model);
    if (rigHolder.userData.body) rigHolder.userData.body.visible = false;

    ctrl.model = model;
    ctrl.mixer = mixer;
    ctrl.actions = actions;
    ctrl.activeAction = activeAction;
    ctrl.retargeter = retargeter;
    ctrl.racketHolder = racketHolder;
    ctrl.racketMesh = racketMesh;
    ctrl.shoeMeshes = shoeMeshes;
    ctrl.topMats = topMats;
    ctrl.bottomMats = bottomMats;
    ctrl.footwearMats = footwearMats;
    ctrl.hairMats = hairMats;
    ctrl.skinMats = skinMats;
    ctrl.headbandGrp = headbandGrp;
    ctrl.headbandMat = headbandMat;
    ctrl.baseScale = sc;
    ctrl.baseCenter = center.clone();
    ctrl.baseMinY = box.min.y;
    ctrl._clonedMats = clonedMats;
    ctrl.activeUrl = url;
    ctrl.currentState = 'Idle_Ready';
    ctrl._mounted = true;
    ctrl.ready = true;

    if (rigHolder.userData._pendingKit) ctrl.applyKit(rigHolder.userData._pendingKit);
    ctrl.applyEquipment(initRkId, initShId);
    retargeter.syncFromProcedural(rigHolder.userData, racketHolder);
  }

  if (rigHolder?.userData) {
    rigHolder.userData.glbCtrl = ctrl;
  }

  loadMocapLibrary();

  ctrl.setAthlete({
    athleteId: opts.athleteId || (role === 'player' ? 'player' : 'lindan'),
    playerName: opts.playerName || '',
  });

  return ctrl;
}
