'use strict';
import {
  PH,
  clamp,
  lerp,
  randn,
  netHeightAt,
  wearToDragMul,
  isInSingles,
  checkServeBox,
  closestBoundaryDist,
  stepShuttle3D,
  simulate3D,
  solveShot3D,
} from './physics.js?v=53';
import { Player3D, KITS, SW } from './player.js?v=53';
import { AIController3D, BOT_ROSTER, DIFF_TIERS } from './ai.js?v=53';
import { Sound } from './audio.js?v=53';
import { computePlayerMods, computeEffectiveStats, normalizeStats, STAT_PRESETS } from './stats.js?v=53';
import { getRacket, getShoe, BOT_LOADOUTS, STARTER_COINS, STARTER_OWNED_RACKETS, STARTER_OWNED_SHOES } from './equipment.js?v=53';

export const TRAIN_DRILLS = [
  { id: 'smash', name: 'Đập cầu & Nhảy đập', icon: '⚡', desc: 'HLV nâng cầu cao để bạn căn nhảy đập & gồng % lực xuống 2 góc sân.' },
  { id: 'net', name: 'Bỏ nhỏ & Kéo lưới', icon: '🪶', desc: 'HLV mớm cầu sát lưới để tập bỏ nhỏ, bỏ lưới và kéo lưới chéo.' },
  { id: 'drive', name: 'Tạt cầu phản xạ', icon: '↔️', desc: 'HLV tạt nhanh ngang người để rèn phản xạ tay & tốc độ tạt cầu.' },
  { id: 'clear', name: 'Phông cầu cuối sân', icon: '↗️', desc: 'HLV đẩy cầu trung sân giúp luyện phông sâu sát vạch cuối.' },
  { id: 'serve', name: 'Giao cầu chuẩn BWF', icon: '🎯', desc: 'Luyện giao ngắn/nhanh/cao hợp lệ dưới 1,15 m đúng ô chéo.' },
  { id: 'defense', name: 'Phòng thủ đập cầu', icon: '🛡️', desc: 'HLV đập mạnh vào thân để tập thủ bền, kê lưới & nâng cầu sâu.' },
  { id: 'trick', name: 'Trick Shot (Combo 2 nút)', icon: '🎭', desc: 'Luyện 4 combo lừa cầu chuẩn ShopVNB: K+L, J+L, L+Space, K+J theo tình huống.' },
];
export const TRAIN_DRILL_MAP = Object.fromEntries(TRAIN_DRILLS.map((d) => [d.id, d]));

/* Kỹ thuật Trick Shots (nghiên cứu chuẩn ShopVNB):
   - Bản chất: giả động tác rồi đổi hướng/nhịp cổ tay vào phút chót (thuận tay & trái tay).
   - Hiệu quả: lừa đối thủ lỡ nhịp (deception), nhưng nếu lạm dụng liên tục sẽ bị "bắt bài". */
export const TRICK_SHOTS = [
  {
    id: 'trickHoldDrop',
    combo: ['attack', 'soft'],
    keys: 'K + L',
    label: 'Giả đập bỏ nhỏ 2 nhịp',
    short: 'Giả đập bỏ nhỏ',
    baseKey: 'drop',
    deception: 0.26,
    tip: 'Vung vợt giống đập cầu rồi khựng cổ tay thả sát lưới chéo góc.',
  },
  {
    id: 'trickFlickPush',
    combo: ['mid', 'soft'],
    keys: 'J + L',
    label: 'Giả bỏ nhỏ đẩy lừa sâu',
    short: 'Đẩy lừa sâu',
    baseKey: 'push',
    deception: 0.24,
    tip: 'Giả sủi nhẹ sát lưới rồi bật cổ tay đẩy phẳng nhanh ra góc cuối trống.',
  },
  {
    id: 'trickSpinNet',
    combo: ['soft', 'main'],
    keys: 'L + Space',
    label: 'Kéo lưới xoáy lừa hướng',
    short: 'Kéo lưới xoáy',
    baseKey: 'netCross',
    deception: 0.28,
    tip: 'Ngón cái tì cạnh vát (trái tay) hoặc mặt lớn (thuận tay), kéo chéo sát mép lưới.',
  },
  {
    id: 'trickSliceCross',
    combo: ['attack', 'mid'],
    keys: 'K + J',
    label: 'Chặt cầu lừa biên',
    short: 'Chặt lừa biên',
    baseKey: 'drop',
    deception: 0.25,
    tip: 'Giả phông/đập thẳng rồi chém ngang cổ tay đưa cầu cắt chéo sát vạch biên.',
  },
];
export const TRICK_SHOT_MAP = Object.fromEntries(TRICK_SHOTS.map((t) => [t.id, t]));

/* ============================================================
   Logic trận đấu 3D chuẩn BWF:
   - Kéo lưới (netCross), Tạt cầu (drive), Đập/Phông/Nâng/Bỏ nhỏ/Chặn lưới
   - 8 tay vợt Bot với độ khó công bằng (Tập chơi / Dễ / Vừa / Khó) & độ mỏi
   - Thay cầu 2 ngưỡng: <90% bấm/ấn T yêu cầu thay, <50% tự động thay
   - Highlight tự động, IRS Hawk-Eye, đồng bộ Online 1v1
   ============================================================ */
export const SPEEDS = { slow: 0.7, normal: 0.86, fast: 1.0 };

export const SHOTS = {
  clear:      { angles: [50, 46, 54, 42, 60, 38], v: 70, clear: 0.25, wear: 1.15, label: 'Phông cầu' },
  lift:       { angles: [58, 64, 52, 70, 46],     v: 70, clear: 0.30, wear: 1.05, label: 'Nâng cầu' },
  drive:      { angles: [3, 6, 0, 10, 14, 18],    v: 49, clear: 0.055, wear: 1.45, label: 'Tạt cầu' },
  push:       { angles: [6, 11, 2, 16, 22, 28],   v: 33, clear: 0.07, wear: 0.90, label: 'Đẩy cầu' },
  drop:       { angles: [2, 8, -4, 14, 20, 26],   v: 26, clear: 0.075, wear: 0.75, label: 'Bỏ nhỏ' },
  net:        { angles: [44, 34, 54, 24, 64, 72], v: 16.5, clear: 0.05, wear: 0.65, label: 'Bỏ lưới' },
  netCross:   { angles: [36, 28, 44, 22, 52, 60], v: 18.5, clear: 0.045, wear: 0.85, label: 'Kéo lưới' },
  smash:      { speed: 53, clear: 0.07,           wear: 2.65, label: 'Đập cầu' },
  kill:       { speed: 40, clear: 0.05,           wear: 2.00, label: 'Chặn lưới' },
  serveHigh:  { angles: [60, 56, 64, 52],         v: 68, clear: 0.65, wear: 0.70, label: 'Giao cao' },
  serveShort: { angles: [22, 27, 17, 32, 37],     v: 19, clear: 0.05, wear: 0.55, label: 'Giao ngắn' },
  serveFlick: { angles: [34, 38, 30, 42],         v: 58, clear: 0.18, wear: 0.85, label: 'Giao nhanh' },
};

/**
 * Chọn nhãn, icon, màu sắc & intent phù hợp theo tình huống thực tế trên sân
 * cho cụm 4 nút kỹ năng tinh gọn: attack (K), mid (J), soft (L), main (Space).
 */
export function getContextualShots(game, side = 0, moveX = 0) {
  const p = game.players[side] || game.players[0];
  const sh = game.shuttle;

  if (game.state === 'serve' && game.server && game.server.side === side) {
    return {
      attack: { intent: 'attack', label: 'Giao nhanh', icon: 'drive', theme: 'cyan' },
      mid:    { intent: 'high',   label: 'Giao cao',   icon: 'lift',  theme: 'blue' },
      soft:   { intent: 'soft',   label: 'Giao ngắn',  icon: 'drop',  theme: 'violet' },
      main:   { intent: 'high',   label: 'Giao cầu',   icon: 'serve', theme: 'mint' },
    };
  }

  const comingToMe = !!(
    game.state === 'rally' &&
    sh &&
    sh.inFlight &&
    !sh.netted &&
    game.lastHitter !== p &&
    p.ownSide(sh.z)
  );
  const nearNet = Math.abs(p.z) < 2.95 || (comingToMe && Math.abs(sh.z) < 2.65);
  const highBall = comingToMe ? sh.y > 1.85 : Math.abs(p.z) >= 3.2;
  const sidePull = Math.abs(moveX) > 0.25 || Math.abs(p.x) > 0.7;

  let attack, mid, soft, main;

  if (nearNet) {
    attack = comingToMe && sh.y > PH.NET_H + 0.12
      ? { intent: 'attack', label: 'Chặn lưới', icon: 'smash', theme: 'orange' }
      : { intent: 'drive',  label: 'Đẩy sâu',   icon: 'drive', theme: 'cyan' };
    mid = { intent: 'drive', label: 'Tạt cầu', icon: 'drive', theme: 'cyan' };
    soft = sidePull
      ? { intent: 'netCross', label: 'Kéo lưới', icon: 'netCross', theme: 'teal' }
      : { intent: 'soft',     label: 'Bỏ lưới',  icon: 'drop',     theme: 'teal' };
    main = { intent: 'high', label: 'Nâng cầu', icon: 'lift', theme: 'mint' };
  } else {
    attack = highBall
      ? { intent: 'attack', label: 'Đập cầu', icon: 'smash', theme: 'orange' }
      : { intent: 'drive',  label: 'Tạt cầu', icon: 'drive', theme: 'cyan' };
    mid = highBall
      ? { intent: 'drive', label: 'Tạt cầu',  icon: 'drive', theme: 'cyan' }
      : { intent: 'high',  label: 'Nâng cầu', icon: 'lift',  theme: 'blue' };
    soft = { intent: 'soft', label: 'Bỏ nhỏ',    icon: 'drop', theme: 'violet' };
    main = { intent: 'high', label: 'Phông cầu', icon: 'lift', theme: 'mint' };
  }

  return { attack, mid, soft, main };
}

export class Game3D {
  constructor(ui = {}) {
    this.ui = ui;
    this.settings = {
      playerName: 'Trần Minh Khoa',
      playerCountry: 'VN',
      diff: 'easy',
      botId: 'lindan',
      points: 21,
      games: 1,
      speed: 'normal',
      quality: 'medium',
      hint: true,
      sound: true,
      assist: false,
      autoHighlight: true,
      camera: 'broadcast',
      arena: 'ptnex',
      reachZone: true,
      showFps: false,
      cutscenes: true,
      crowdAudio: true,
      vibrate: false,
      joyMode: 'fixed',
      btnLayout: 'default',
      playerStats: { ...STAT_PRESETS[0].stats },
      racketId: 'drivex12',
      shoeId: 'pc65z4',
      coins: STARTER_COINS,
      ownedRackets: [...STARTER_OWNED_RACKETS],
      ownedShoes: [...STARTER_OWNED_SHOES],
    };
    this.pendingMatchOver = false;
    this.lastMatchReward = 0;
    this.lastHitAt = 0;
    this.players = [
      new Player3D(0, { name: this.settings.playerName, country: 'VN', kit: KITS.red, maxSpeed: 5.65 }),
      new Player3D(1, { name: BOT_ROSTER.lindan.name, country: BOT_ROSTER.lindan.country, kit: BOT_ROSTER.lindan.kit }),
    ];
    this.players[0].athleteId = 'player';
    this.players[1].athleteId = 'lindan';
    this.ai = [
      new AIController3D(this.players[0], 'normal', 'lcw'),
      new AIController3D(this.players[1], 'easy', 'lindan'),
    ];
    this.shuttle = {
      x: 0, y: 1.1, z: 2.3,
      vx: 0, vy: 0, vz: 0,
      ox: 0, oy: -1, oz: 0,
      flipT: 0,
      inFlight: false, held: true, dropping: false, netted: false, cord: false, landed: false,
    };
    this.shuttleModel = 'PT NEX S90';
    this.shuttleWear = 100;
    this.shuttlesLeft = 12;
    this.pendingShuttleRequest = false;
    this.lastHitChargePct = 65;
    this.serveHeight = 1.082;
    this.aimX = 0;
    this.aimZ = -4.2;
    this.fx = {
      rings: [], marks: [], texts: [], shake: 0, shakeX: 0, shakeZ: 0, hitStop: 0, miniHawk: null,
      netWobble: 0, netHitX: 0, trailReset: 0,
      crowd: { energy: 0.08, timer: 0, mode: 'idle', bpm: 132, phase: 0 },
    };
    this._squeakTrack = [{ vx: 0, vz: 0, cd: 0 }, { vx: 0, vz: 0, cd: 0 }];
    this.input = {
      moveX: 0, moveZ: 0, jump: false, swing: null, swingAge: 0, heldSwing: null,
      chargePct: 0.65, chargeActive: false, chargeStart: 0,
    };
    this.time = 0;
    this.paused = false;

    this.online = {
      active: false,
      isHost: false,
      localSide: 0,
      roomCode: '',
      pingMs: 0,
      opponentStats: null,
      remoteTarget: null,
      lastSnapAt: 0,
      localSwingLockUntil: 0,
      pauseLeft: [3, 3],
      pausedBy: -1,
      pausedByName: '',
      syncedReplay: false,
      remoteInput: { moveX: 0, moveZ: 0, jump: false, swing: null, swingAge: 0, heldSwing: null, aimX: 0, aimZ: 4.1, chargePct: 0.65 },
    };

    this.training = {
      active: false,
      drillId: 'smash',
      attempts: 0,
      hits: 0,
      streak: 0,
      bestStreak: 0,
      maxKmh: 0,
      feedTimer: 0,
      target: null,
      waitingReturn: false,
      lastMsg: '',
    };

    this.replayFrames = [];
    this.lastRallyFrames = [];
    this.highlights = [];
    this.shotLog = [];
    this.lastLaunchAim = null;
    this.nextHighlightId = 1;
    this.replayAcc = 0;
    this.replaying = false;
    this.replayTime = 0;
    this.replayClip = null;
    this.replayHighlight = false;
    this.replaySpeedNow = 0.5;
    this.replayFromAuto = false;
    this.reelQueue = [];
    this.pendingAutoHighlight = null;
    this.autoHighlightTimer = 0;
    this.resetRallyStats();

    this.irs = [2, 2];
    this.canChallenge = false;
    this.challengeTimer = 0;
    this.irsActive = false;
    this.irsTimer = 0;
    this.lastCall = null;

    this.cutscene = null;
    this.sweatCounter = 0;
    this.rallyEffort = 0;
    this.lastEffortZone = { x: 0, z: 1.8 };
    this.pendingMop = false;

    this.newMatch(true);
  }

  isHuman(p) {
    if (this.demo) return false;
    if (this.online.active) return true;
    return p === this.players[0];
  }
  isLocalHuman(p) {
    if (this.demo) return false;
    const side = this.online.active ? this.online.localSide : 0;
    return p.side === side;
  }
  other(p) { return this.players[1 - p.side]; }
  get wearMul() { return wearToDragMul(this.shuttleWear); }
  get tier() { return DIFF_TIERS[this.settings.diff] || DIFF_TIERS.easy; }
  sfx(name, v) { Sound.play(name, v); }

  triggerCrowd(mode = 'cheer', intensity = 0.85, dur = 2.0) {
    if (!this.fx.crowd) {
      this.fx.crowd = { energy: 0.08, timer: 0, mode: 'idle', bpm: 132, phase: 0 };
    }
    const c = this.fx.crowd;
    const bpmMap = { tension: 124, gasp: 150, cheer: 144, roar: 172 };
    const rank = { idle: 0, tension: 1, gasp: 2, cheer: 3, roar: 4 };
    if ((rank[mode] || 0) >= (rank[c.mode] || 0) || c.timer <= 0.1) {
      c.mode = mode;
      c.bpm = bpmMap[mode] || 140;
    }
    c.timer = Math.max(c.timer, dur);
    c.energy = Math.max(c.energy, clamp(intensity, 0.15, 1.0));
  }

  updateCrowdFx(dt) {
    if (!this.fx.crowd) return;
    const c = this.fx.crowd;
    c.phase += dt * ((c.bpm || 132) / 60) * Math.PI * 2;
    if (c.timer > 0) {
      c.timer = Math.max(0, c.timer - dt);
      if (c.timer === 0) c.mode = 'idle';
    } else {
      c.energy = Math.max(0.08, c.energy - dt * 0.45);
      if (c.energy <= 0.14) c.mode = 'idle';
    }
  }

  resetRallyStats() {
    this.rallyMaxSpeed = 0;
    this.rallyMaxKmh = 0;
    this.rallyJumpSmash = false;
    this.rallyNetCord = false;
    this.rallyHadDrop = false;
    this.rallyHadNetCross = false;
    this.rallyHadDrive = false;
    this.rallyPeakIdx = 0;
    this.rallyPeakShot = '';
    this.rallyLastShot = '';
    this.rallyEffort = 0;
  }

  applyProfile() {
    if (this.online.active) return;
    const bot = BOT_ROSTER[this.settings.botId] || BOT_ROSTER.lindan;
    const tier = DIFF_TIERS[this.settings.diff] || DIFF_TIERS.easy;
    this.settings.playerStats = normalizeStats(this.settings.playerStats || STAT_PRESETS[0].stats);
    const racket = getRacket(this.settings.racketId);
    const shoe = getShoe(this.settings.shoeId);
    const eff = computeEffectiveStats(this.settings.playerStats, racket, shoe);
    const mods = this.demo
      ? { speedMul: 1, accelMul: 1, jumpMul: 1, powerMul: 1, swingSpeedMul: 1, controlSigma: 0, staminaDrainMul: 1 }
      : computePlayerMods(eff.total);

    this.players[0].name = this.demo ? 'Lee Chong Wei' : (this.settings.playerName || 'Trần Minh Khoa');
    this.players[0].country = this.demo ? 'MY' : (this.settings.playerCountry || 'VN');
    this.players[0].athleteId = this.demo ? 'lcw' : 'player';
    this.players[0].kit = KITS.red;
    this.players[0].racketId = racket.id;
    this.players[0].shoeId = shoe.id;
    this.players[0].heightScale = 1.0;
    this.players[0].maxSpeed = this.demo ? 5.2 : tier.humanSpeed * mods.speedMul;
    this.players[0].accel = 32 * mods.accelMul;
    this.players[0].jumpMul = mods.jumpMul;
    this.players[0].powerMul = mods.powerMul;
    this.players[0].swingSpeedMul = mods.swingSpeedMul;
    this.players[0].controlSigma = mods.controlSigma;
    this.players[0].staminaDrainMul = 0.85 * mods.staminaDrainMul;

    const botLoadout = BOT_LOADOUTS[bot.id] || { racketId: 'astrox100zz', shoeId: 'pc65z4' };
    const botEff = computeEffectiveStats(normalizeStats(bot.stats), getRacket(botLoadout.racketId), getShoe(botLoadout.shoeId));
    const botMods = this.demo ? null : computePlayerMods(botEff.total);
    this.players[1].name = bot.name;
    this.players[1].country = bot.country;
    this.players[1].athleteId = bot.id || this.settings.botId || 'lindan';
    this.players[1].kit = bot.kit;
    this.players[1].racketId = botLoadout.racketId;
    this.players[1].shoeId = botLoadout.shoeId;
    this.players[1].accel = botMods ? 30 * botMods.accelMul : 30;
    this.players[1].jumpMul = (bot.jump ? 1.03 : 0.96) * (botMods ? botMods.jumpMul : 1.0);
    this.players[1].powerMul = botMods ? botMods.powerMul : 1.0;
    this.players[1].swingSpeedMul = botMods ? botMods.swingSpeedMul : 1.0;
    this.players[1].controlSigma = botMods ? botMods.controlSigma : 0.0;

    this.ai[0].setConfig(this.demo ? 'normal' : 'hard', 'lcw', { applyToPlayer: this.demo });
    this.ai[1].setConfig(this.demo ? 'normal' : this.settings.diff, this.settings.botId, { mods: botMods });
  }

  buyEquipment(type, id) {
    const isRacket = type === 'racket';
    const item = isRacket ? getRacket(id) : getShoe(id);
    if (!item || item.id !== id) return { ok: false, reason: 'invalid' };
    const listKey = isRacket ? 'ownedRackets' : 'ownedShoes';
    if (!Array.isArray(this.settings[listKey])) {
      this.settings[listKey] = isRacket ? [...STARTER_OWNED_RACKETS] : [...STARTER_OWNED_SHOES];
    }
    if (this.settings[listKey].includes(id)) {
      this.equipEquipment(type, id);
      return { ok: true, reason: 'already_owned', item };
    }
    const coins = Number.isFinite(this.settings.coins) ? this.settings.coins : STARTER_COINS;
    if (coins < item.price) return { ok: false, reason: 'coins', need: item.price - coins, item };
    this.settings.coins = coins - item.price;
    this.settings[listKey].push(id);
    this.equipEquipment(type, id);
    this.sfx('buy');
    return { ok: true, reason: 'bought', coins: this.settings.coins, item };
  }

  equipEquipment(type, id) {
    const isRacket = type === 'racket';
    const item = isRacket ? getRacket(id) : getShoe(id);
    if (!item || item.id !== id) return false;
    const listKey = isRacket ? 'ownedRackets' : 'ownedShoes';
    const owned = Array.isArray(this.settings[listKey]) ? this.settings[listKey] : [];
    if (!owned.includes(id) && item.price > 0) return false;
    if (isRacket) this.settings.racketId = id;
    else this.settings.shoeId = id;
    this.applyProfile();
    return true;
  }

  newMatch(demo = false, opts = {}) {
    this.online.active = false;
    this.online.isHost = false;
    this.online.localSide = 0;
    this.online.roomCode = '';
    this.online.pauseLeft = [3, 3];
    this.online.pausedBy = -1;
    this.online.pausedByName = '';
    this.online.syncedReplay = false;
    this.training.active = false;
    this.training.target = null;
    this.pendingMatchOver = false;
    this.lastMatchReward = 0;
    this.demo = demo;
    this.resetMatchState(demo ? (Math.random() < 0.5 ? 0 : 1) : 0);
    if (!demo && opts.skipPreMatch !== true) {
      this.startCutscene('prematch');
    }
  }

  startTraining(drillId = 'smash') {
    this.online.active = false;
    this.online.isHost = false;
    this.online.localSide = 0;
    this.online.roomCode = '';
    this.demo = false;
    this.paused = false;
    const valid = TRAIN_DRILL_MAP[drillId] ? drillId : 'smash';
    const firstPrompt = valid === 'trick' ? TRICK_SHOTS[0] : null;
    this.training = {
      active: true,
      drillId: valid,
      attempts: 0,
      hits: 0,
      streak: 0,
      bestStreak: 0,
      maxKmh: 0,
      feedTimer: 0.7,
      target: this._pickTrainingTarget(valid),
      trickPrompt: firstPrompt ? { trickId: firstPrompt.id, keys: firstPrompt.keys, label: firstPrompt.short, tip: firstPrompt.tip } : null,
      lastTrickMatched: false,
      waitingReturn: false,
      lastMsg: firstPrompt ? `Bài kế: ${firstPrompt.short} (${firstPrompt.keys})` : 'Sẵn sàng! HLV chuẩn bị mớm cầu',
    };
    this.resetMatchState(valid === 'serve' ? 0 : 1);
    this.players[0].athleteId = 'player';
    this.players[1].name = 'HLV Quốc Gia';
    this.players[1].country = 'VN';
    this.players[1].athleteId = 'coach';
    this.players[1].kit = KITS.gold;
    this.players[1].maxSpeed = 4.5;
    this.players[1].staminaDrainMul = 0;
    this.players[1].stamina = 100;
    this.players[0].stamina = 100;
    this.players[0].locked = false;
    this.players[1].locked = true;
    this.players[0].reset(0, valid === 'serve' ? PH.SHORT_Z + 0.34 : 3.2, true);
    this.players[1].reset(0, -3.2, true);
    if (valid !== 'serve') {
      this.state = 'serve';
      this.serving = false;
      this.server = this.players[1];
      this.attachShuttle();
    } else {
      this.state = 'serve';
      this.serving = false;
      this.server = this.players[0];
      this.players[0].x = 1.08;
      this.players[0].z = PH.SHORT_Z + 0.34;
      this.players[0].locked = true;
      this.attachShuttle();
    }
    this.ui.onTraining && this.ui.onTraining(this, 'start');
    this.ui.onScore && this.ui.onScore(this);
  }

  setTrainingDrill(drillId) {
    if (!this.training.active) return;
    this.startTraining(drillId);
  }

  stopTraining() {
    this.training.active = false;
    this.training.target = null;
  }

  _pickTrainingTarget(drillId) {
    const sideX = Math.random() < 0.5 ? -1 : 1;
    if (drillId === 'smash') return { x: sideX * (1.55 + Math.random() * 0.55), z: -3.2 - Math.random() * 1.4, r: 1.05 };
    if (drillId === 'net') return { x: sideX * (1.25 + Math.random() * 0.7), z: -0.95 - Math.random() * 0.55, r: 0.92 };
    if (drillId === 'drive') return { x: sideX * (1.2 + Math.random() * 0.7), z: -4.1 - Math.random() * 1.1, r: 1.15 };
    if (drillId === 'clear') return { x: sideX * (1.0 + Math.random() * 0.8), z: -5.85 - Math.random() * 0.5, r: 1.15 };
    if (drillId === 'serve') {
      const even = (this.training.attempts % 2) === 0;
      return { x: even ? -1.15 : 1.15, z: -2.45, r: 1.05 };
    }
    if (drillId === 'trick') {
      const idx = (this.training.attempts || 0) % TRICK_SHOTS.length;
      const trk = TRICK_SHOTS[idx];
      if (trk.id === 'trickHoldDrop') return { x: sideX * 1.45, z: -1.45, r: 1.15 };
      if (trk.id === 'trickFlickPush') return { x: sideX * 1.55, z: -5.35, r: 1.25 };
      if (trk.id === 'trickSpinNet') return { x: sideX * 1.75, z: -0.95, r: 1.1 };
      return { x: sideX * 1.9, z: -2.2, r: 1.18 };
    }
    return { x: sideX * 0.9, z: -4.4, r: 1.35 };
  }

  feedCoachShuttle() {
    const tr = this.training;
    if (!tr.active) return;
    const coach = this.players[1];
    const p0 = this.players[0];
    const id = tr.drillId;
    tr.target = this._pickTrainingTarget(id);
    tr.lastTrickMatched = false;
    if (id === 'serve') {
      this.score[0] = (tr.attempts % 2);
      this.server = p0;
      this.state = 'serve';
      this.serving = false;
      p0.reset((tr.attempts % 2 === 0 ? 1.08 : -1.08), PH.SHORT_Z + 0.34, true);
      p0.locked = true;
      coach.reset((tr.attempts % 2 === 0 ? -1.15 : 1.15), -3.3, true);
      Object.assign(this.shuttle, { held: true, inFlight: false, dropping: false, netted: false, cord: false, landed: false, vx: 0, vy: 0, vz: 0 });
      this.attachShuttle();
      tr.waitingReturn = false;
      this.ui.onTraining && this.ui.onTraining(this, 'feed');
      return;
    }

    p0.locked = false;
    p0.stamina = 100;
    coach.stamina = 100;
    let trkNow = null;
    if (id === 'trick') {
      trkNow = TRICK_SHOTS[(tr.attempts || 0) % TRICK_SHOTS.length];
      tr.trickPrompt = { trickId: trkNow.id, keys: trkNow.keys, label: trkNow.short, tip: trkNow.tip };
    } else {
      tr.trickPrompt = null;
    }
    const isNetTrick = !!(trkNow && (trkNow.id === 'trickFlickPush' || trkNow.id === 'trickSpinNet'));
    coach.reset(clamp((Math.random() - 0.5) * 1.4, -0.9, 0.9), (id === 'net' || isNetTrick) ? -1.6 : id === 'drive' ? -2.8 : -3.4, true);
    let key = 'lift', tx = 0, tz = 3.2, jump = false;
    if (id === 'smash') {
      key = 'lift';
      tx = (Math.random() - 0.5) * 2.2;
      tz = 3.2 + Math.random() * 1.4;
      p0.reset(0, 3.6, true);
    } else if (id === 'trick' && trkNow) {
      if (isNetTrick) {
        key = 'drop';
        tx = (Math.random() < 0.5 ? -1 : 1) * 0.85;
        tz = 1.05 + Math.random() * 0.4;
        p0.reset(0, 2.25, true);
      } else {
        key = 'lift';
        tx = (Math.random() - 0.5) * 1.6;
        tz = 3.3 + Math.random() * 0.9;
        p0.reset(0, 3.5, true);
      }
    } else if (id === 'net') {
      key = 'drop';
      tx = (Math.random() < 0.5 ? -1 : 1) * (0.95 + Math.random() * 0.7);
      tz = 0.95 + Math.random() * 0.55;
      p0.reset(0, 2.3, true);
    } else if (id === 'drive') {
      key = 'drive';
      tx = (Math.random() < 0.5 ? -1 : 1) * (0.65 + Math.random() * 0.9);
      tz = 3.2 + Math.random() * 0.8;
      p0.reset(0, 3.2, true);
    } else if (id === 'clear') {
      key = 'clear';
      tx = (Math.random() - 0.5) * 2.1;
      tz = 5.0 + Math.random() * 0.9;
      p0.reset(0, 4.4, true);
    } else if (id === 'defense') {
      key = 'smash';
      tx = (Math.random() - 0.5) * 2.0;
      tz = 3.6 + Math.random() * 0.9;
      jump = true;
      p0.reset(0, 4.1, true);
    }
    this.isServeShot = false;
    this.state = 'rally';
    this.serving = false;
    this.rally = 0;
    this.lastHitter = coach;
    coach.startSwing(id === 'defense' ? 'attack' : id === 'drive' ? 'drive' : 'high', null, false, this.wearMul, 0.78);
    this.launch(coach, key, coach.x - 0.2, id === 'defense' ? 2.45 : 1.35, coach.z + 0.35, tx, tz, 0.92, 0.08, jump);
    this.shuttleWear = 100;
    tr.waitingReturn = false;
    tr.lastMsg = trkNow ? `Ấn ${trkNow.keys}: ${trkNow.short}` : `Đón cầu bài ${TRAIN_DRILL_MAP[id].name}`;
    this.sfx(id === 'defense' ? 'smash' : 'hit', 0.65);
    this.ui.onTraining && this.ui.onTraining(this, 'feed');
  }

  startOnlineMatch({ isHost, localSide, roomCode, opponent, settings }) {
    this.demo = false;
    this.training.active = false;
    this.training.target = null;
    this.online.active = true;
    this.online.isHost = !!isHost;
    this.online.localSide = localSide === 1 ? 1 : 0;
    this.online.roomCode = roomCode || '';
    this.online.opponentStats = opponent?.stats ? normalizeStats(opponent.stats) : { ...STAT_PRESETS[0].stats };
    this.online.opponentElo = Math.max(100, Number(opponent?.elo) || 1000);
    this.online.assist = [false, false];
    this.online.assist[this.online.localSide] = !!this.settings.assist;
    this.online.assist[1 - this.online.localSide] = !!opponent?.assist;
    this.online.remoteTarget = null;
    this.online.lastSnapAt = 0;
    this.online.localSwingLockUntil = 0;
    this.online.pauseLeft = [3, 3];
    this.online.pausedBy = -1;
    this.online.pausedByName = '';
    this.online.syncedReplay = false;
    this.online.remoteInput = { moveX: 0, moveZ: 0, jump: false, swing: null, swingAge: 0, heldSwing: null, aimX: 0, aimZ: 4.1, chargePct: 0.65 };

    if (settings) {
      if (settings.points === 11 || settings.points === 21) this.settings.points = settings.points;
      if (settings.games === 1 || settings.games === 3) this.settings.games = settings.games;
      if (SPEEDS[settings.speed]) this.settings.speed = settings.speed;
    }

    const me = { name: this.settings.playerName || 'Trần Minh Khoa', country: this.settings.playerCountry || 'VN' };
    const opp = opponent || { name: 'Đối thủ Online', country: 'VN' };
    const p0Info = this.online.localSide === 0 ? me : opp;
    const p1Info = this.online.localSide === 1 ? me : opp;

    this.players[0].name = p0Info.name;
    this.players[0].country = p0Info.country || 'VN';
    this.players[0].athleteId = this.online.localSide === 0 ? 'player' : 'online_opp';
    this.players[0].kit = KITS.red;
    this.players[0].maxSpeed = 5.5;
    this.players[0].heightScale = 1.0;
    this.players[0].powerMul = 1.0;
    this.players[0].controlSigma = 0.0;
    this.players[0].jumpMul = 1.0;

    this.players[1].name = p1Info.name;
    this.players[1].country = p1Info.country || 'VN';
    this.players[1].athleteId = this.online.localSide === 1 ? 'player' : 'online_opp';
    this.players[1].kit = KITS.blue;
    this.players[1].maxSpeed = 5.5;
    this.players[1].heightScale = 1.0;
    this.players[1].powerMul = 1.0;
    this.players[1].controlSigma = 0.0;
    this.players[1].jumpMul = 1.0;

    this.aimX = 0;
    this.aimZ = this.online.localSide === 0 ? -4.1 : 4.1;
    this.resetMatchState(0);
  }

  leaveOnlineMatch() {
    this.online.active = false;
    this.online.isHost = false;
    this.online.localSide = 0;
    this.online.roomCode = '';
  }

  resetMatchState(serverIdx = 0) {
    this.score = [0, 0];
    this.games = [0, 0];
    this.irs = [2, 2];
    this.gameNo = 1;
    this.gameScores = [];
    this.stats = [0, 1].map(() => ({ smash: 0, fastest: 0, winners: 0, errors: 0, shots: 0 }));
    this.longest = 0;
    this.matchOver = false;
    this.pendingNewGame = false;
    this.shuttleWear = 100;
    this.shuttlesLeft = 12;
    this.pendingShuttleRequest = false;
    this.serveHeight = 1.082;
    this.replaying = false;
    this.replayClip = null;
    this.replayHighlight = false;
    this.reelQueue = [];
    this.pendingAutoHighlight = null;
    this.lastRallyFrames = [];
    this.highlights = [];
    this.shotLog = [];
    this.lastLaunchAim = null;
    this.nextHighlightId = 1;
    this.irsActive = false;
    this.canChallenge = false;
    this.lastCall = null;
    this.cutscene = null;
    this.sweatCounter = 0;
    this.rallyEffort = 0;
    this.lastEffortZone = { x: 0, z: 1.8 };
    this.pendingMop = false;
    this.intervalUsed = false;
    this.intervalActive = false;
    this.intervalReason = '';
    this.trickMemory = [{ count: 0, normalRun: 0, lastAt: -20 }, { count: 0, normalRun: 0, lastAt: -20 }];
    this.lastTrick = null;
    this.fx.crowd = { energy: 0.08, timer: 0, mode: 'idle', bpm: 132, phase: 0 };
    this.ui.onCutscene && this.ui.onCutscene(this, null);
    this.applyProfile();
    this.players[0].stamina = 100;
    this.players[1].stamina = 100;
    this.server = this.players[serverIdx] || this.players[0];
    this.input.swing = null;
    this.input.moveX = 0;
    this.input.moveZ = 0;
    this.ui.onHighlights && this.ui.onHighlights(this, null);
    this.setupServe();
  }

  serveCourt() {
    return this.score[this.server.side] % 2 === 0 ? 'phải' : 'trái';
  }

  startCutscene(type, meta = {}) {
    if (this.demo || this.online.active || this.replaying || this.irsActive) return false;
    if (this.settings.cutscenes === false) {
      if (type === 'postmatch' && this.pendingMatchOver) {
        this.pendingMatchOver = false;
        this.state = 'over';
        this.ui.onMatchOver && this.ui.onMatchOver(this);
      }
      return false;
    }
    if (type === 'shuttle') {
      this.cutscene = {
        type: 'shuttle',
        t: 0,
        dur: 2.15,
        mode: meta.mode || 'requested',
        serverSide: meta.serverSide ?? this.server.side,
      };
      this.sfx('click');
    } else if (type === 'mop') {
      this.cutscene = {
        type: 'mop',
        t: 0,
        dur: 2.65,
        zoneX: clamp(meta.zoneX || 0, -1.6, 1.6),
        zoneZ: clamp(meta.zoneZ || 1.6, -2.6, 2.6),
      };
      this.sfx('click');
    } else if (type === 'prematch') {
      this.cutscene = {
        type: 'prematch',
        t: 0,
        dur: 4.2,
        tapped: false,
      };
      this.triggerCrowd('cheer', 0.62, 3.0);
    } else if (type === 'postmatch') {
      this.cutscene = {
        type: 'postmatch',
        t: 0,
        dur: 4.2,
        winnerSide: meta.winnerSide ?? 0,
        patted: false,
      };
      this.triggerCrowd('roar', 1.0, 4.5);
    } else {
      return false;
    }
    this.ui.onCutscene && this.ui.onCutscene(this, this.cutscene);
    return true;
  }

  stopCutscene() {
    if (!this.cutscene) return;
    const endedType = this.cutscene.type;
    this.cutscene = null;
    this.ui.onCutscene && this.ui.onCutscene(this, null);
    if (endedType === 'postmatch' && this.pendingMatchOver) {
      this.pendingMatchOver = false;
      this.state = 'over';
      this.ui.onMatchOver && this.ui.onMatchOver(this);
    }
  }

  skipCutscene() {
    this.stopCutscene();
  }

  consumeShuttleTube() {
    if (this.shuttlesLeft <= 1) this.shuttlesLeft = 12;
    else this.shuttlesLeft--;
  }

  setupServe() {
    // Tự động thay cầu khi độ mòn < 50% hoặc khi người chơi đã bấm yêu cầu lúc đang rally (< 90%)
    let changedShuttleMode = null;
    if (this.shuttleWear < 50) {
      this.shuttleWear = 100;
      this.consumeShuttleTube();
      this.pendingShuttleRequest = false;
      changedShuttleMode = 'auto';
      this.sfx('click');
      this.ui.onShuttle && this.ui.onShuttle(this, true, 'auto');
      if (this.online.active && this.online.isHost) {
        this.ui.onNetEvent && this.ui.onNetEvent('shuttle', { changed: true, wear: 100, shuttlesLeft: this.shuttlesLeft, mode: 'auto' });
      }
    } else if (this.pendingShuttleRequest) {
      this.shuttleWear = 100;
      this.consumeShuttleTube();
      this.pendingShuttleRequest = false;
      changedShuttleMode = 'requested';
      this.sfx('click');
      this.ui.onShuttle && this.ui.onShuttle(this, true, 'requested');
      if (this.online.active && this.online.isHost) {
        this.ui.onNetEvent && this.ui.onNetEvent('shuttle', { changed: true, wear: 100, shuttlesLeft: this.shuttlesLeft, mode: 'requested' });
      }
    }

    const s = this.server;
    const r = this.other(s);
    const even = this.score[s.side] % 2 === 0;
    const sX = s.rightX * (even ? 1.08 : -1.08);
    const rX = -sX;
    const sZ = s.side === 0 ? PH.SHORT_Z + 0.34 : -(PH.SHORT_Z + 0.34);
    const rZ = -sZ * 1.65;

    // Hồi một phần thể lực giữa các pha (không hồi đầy 100% để bot thực sự đuối sau rally dài!)
    s.recoverBetweenPoints(26);
    r.recoverBetweenPoints(26);

    s.reset(sX, sZ, false);
    r.reset(rX, rZ, false);
    s.locked = true;
    r.locked = true;
    s.holding = true;

    Object.assign(this.shuttle, {
      held: true, inFlight: false, dropping: false, netted: false, cord: false, landed: false,
      vx: 0, vy: 0, vz: 0, ox: 0, oy: -1, oz: 0, flipT: 0,
    });
    this.fx.miniHawk = null;
    this.fx.hitStop = 0;
    this._squeakTrack[0].vx = 0; this._squeakTrack[0].vz = 0; this._squeakTrack[0].cd = 0;
    this._squeakTrack[1].vx = 0; this._squeakTrack[1].vz = 0; this._squeakTrack[1].cd = 0;
    this.state = 'serve';
    this.serving = false;
    this.serveTimer = 0.85 + Math.random() * 0.55;
    this.rally = 0;
    this.lastHitter = null;
    this.lastShot = null;
    this.path = null;
    this.isServeShot = false;
    this.canChallenge = false;
    this.irsActive = false;
    this.pendingAutoHighlight = null;
    this.replayFrames = [];
    this.resetRallyStats();
    this.fx.trailReset++;
    this.attachShuttle();
    this.ai.forEach((a) => a.reset());
    this.ui.onScore && this.ui.onScore(this);
    if (!this.demo && !this.online.active) {
      if (changedShuttleMode) {
        this.pendingMop = false;
        this.startCutscene('shuttle', { mode: changedShuttleMode, serverSide: this.server.side });
      } else if (this.pendingMop) {
        this.pendingMop = false;
        this.players[0].recoverBetweenPoints(12);
        this.players[1].recoverBetweenPoints(12);
        this.startCutscene('mop', { zoneX: this.lastEffortZone.x, zoneZ: this.lastEffortZone.z });
      }
    }
    if (!this.demo && (this.isGamePoint(0) || this.isGamePoint(1) || (this.score[0] >= this.settings.points - 1 && this.score[1] >= this.settings.points - 1))) {
      this.sfx('crowd_tension');
      this.triggerCrowd('tension', 0.58, 2.2);
    }
  }

  attachShuttle() {
    const p = this.server;
    this.shuttle.x = p.x - p.rightX * 0.28;
    this.shuttle.y = p.y + 1.18 * (p.heightScale || 1);
    this.shuttle.z = p.z + p.dirZ * 0.36;
    this.shuttle.ox = 0;
    this.shuttle.oy = -1;
    this.shuttle.oz = 0;
  }

  requestChangeShuttle() {
    if (this.shuttleWear >= 90) {
      this.ui.onShuttle && this.ui.onShuttle(this, false, 'fresh');
      return { ok: false, reason: 'fresh' };
    }
    if (this.online.active && !this.online.isHost) {
      this.ui.onNetAction && this.ui.onNetAction('change_shuttle');
      return { ok: true, reason: 'sent' };
    }
    if (this.state === 'rally') {
      this.pendingShuttleRequest = true;
      this.sfx('click');
      this.ui.onShuttle && this.ui.onShuttle(this, false, 'pending');
      return { ok: true, reason: 'pending' };
    }
    this.shuttleWear = 100;
    this.consumeShuttleTube();
    this.pendingShuttleRequest = false;
    this.sfx('click');
    this.ui.onShuttle && this.ui.onShuttle(this, true, 'requested');
    if (this.online.active && this.online.isHost) {
      this.ui.onNetEvent && this.ui.onNetEvent('shuttle', { changed: true, wear: 100, shuttlesLeft: this.shuttlesLeft, mode: 'requested' });
    } else if (!this.demo && !this.online.active && !this.training.active) {
      this.startCutscene('shuttle', { mode: 'requested', serverSide: this.server.side });
    }
    return { ok: true, reason: 'changed' };
  }

  changeShuttle() {
    return this.requestChangeShuttle().ok;
  }

  requestSwing(p, intent, charge = 0.65) {
    if (this.replaying || this.irsActive || this.cutscene) return false;
    if (this.state === 'serve') {
      if (p !== this.server) return true;
      if (this.serving) return false;
      if (!p.startSwing(intent, null, true, this.wearMul, charge)) return false;
      this.serving = true;
      this.serveIntent = intent;
      p.holding = false;
      Object.assign(this.shuttle, {
        held: false,
        dropping: true,
        x: p.x + p.rightX * 0.18,
        y: p.y + 1.12,
        z: p.z + p.dirZ * 0.46,
        vx: 0, vy: 0, vz: 0,
      });
      return true;
    }
    if (this.state !== 'rally') return true;
    const sh = this.shuttle;
    const target = sh.inFlight && this.lastHitter !== p && !sh.netted ? sh : null;
    // Cho phép nâng cấp cú vung vừa khởi động (<= 120ms, chưa chạm cầu) thành Combo Trick Shot 2 nút
    if (p.swing && !p.swing.hit && p.swing.t <= 0.12 && TRICK_SHOT_MAP[intent] && !TRICK_SHOT_MAP[p.swing.intent]) {
      p.swing = null;
    }
    return p.startSwing(intent, target, false, this.wearMul, charge);
  }

  updateLocalAim(dt) {
    const side = this.online.active ? this.online.localSide : 0;
    const p = this.players[side];
    const holding = !!this.input.heldSwing;
    const hasSteer = Math.abs(this.input.moveX) > 0.1;
    const targetX = hasSteer
      ? clamp(this.input.moveX * 2.38, -2.42, 2.42)
      : (holding ? 0 : clamp(p.x * -0.18, -2.35, 2.35));
    let targetZ;
    if (side === 0) {
      targetZ = this.input.moveZ < -0.1 ? clamp(-4.1 + this.input.moveZ * 2.0, -6.1, -1.2)
        : this.input.moveZ > 0.1 ? clamp(-4.1 + this.input.moveZ * 2.9, -6.1, -1.2)
          : -4.1;
    } else {
      targetZ = this.input.moveZ > 0.1 ? clamp(4.1 + this.input.moveZ * 2.0, 1.2, 6.1)
        : this.input.moveZ < -0.1 ? clamp(4.1 + this.input.moveZ * 2.9, 1.2, 6.1)
          : 4.1;
    }
    const k = 1 - Math.exp(-dt * (holding ? 18 : 9));
    this.aimX = lerp(this.aimX, targetX, k);
    this.aimZ = lerp(this.aimZ, targetZ, k);
  }

  controlHuman(dt) {
    const p = this.players[0];
    const inp = this.input;
    this.updateLocalAim(dt);
    // Tính % lực tăng dần khi đè giữ bất kỳ nút kỹ năng nào trong rally
    if (inp.heldSwing && this.state === 'rally') {
      if (!inp.chargeActive) {
        inp.chargeActive = true;
        inp.chargeStart = this.time;
      }
      inp.chargePct = clamp(0.55 + (this.time - inp.chargeStart) * 0.82, 0.55, 1.0);
    } else if (!inp.heldSwing && !inp.swing) {
      inp.chargeActive = false;
      inp.chargePct = 0.65;
    }
    // Hold-to-Aim + Smart Assist: khi giữ nút đánh hoặc bật Hỗ trợ lúc không bấm phím -> tự chạy tối ưu.
    // Khi bật Hỗ trợ và đang bấm hướng thủ công, pha trộn nhẹ 28% theo hướng đón cầu (không chống lại hướng ngược).
    const moveMag = Math.hypot(inp.moveX, inp.moveZ);
    const incomingToMe = this.lastHitter !== p && !!this.path;
    const assistOn = this.online.active ? !!this.online.assist?.[0] : !!this.settings.assist;
    const fullAssist = this.state === 'rally' && (
      !!inp.heldSwing || (assistOn && moveMag < 0.05)
    );
    const blendAssist = this.state === 'rally' &&
      !fullAssist && assistOn && moveMag >= 0.05 && incomingToMe;
    if (fullAssist) {
      if (inp.heldSwing && incomingToMe) {
        this.ai[0].react = 0;
        if (!this.ai[0].plan) this.ai[0].needPlan = true;
      }
      this.ai[0].update(dt, this, true);
    } else if (blendAssist) {
      const mx = inp.moveX;
      const mz = inp.moveZ;
      this.ai[0].update(dt, this, true);
      const ax = p.moveX;
      const az = p.moveZ;
      const aMag = Math.hypot(ax, az);
      if (aMag > 0.05) {
        const dot = (mx / moveMag) * (ax / aMag) + (mz / moveMag) * (az / aMag);
        if (dot > 0.15) {
          p.moveX = clamp(mx * 0.72 + ax * 0.28, -1, 1);
          p.moveZ = clamp(mz * 0.72 + az * 0.28, -1, 1);
        } else {
          p.moveX = mx;
          p.moveZ = mz;
        }
      } else {
        p.moveX = mx;
        p.moveZ = mz;
      }
    } else {
      p.moveX = inp.moveX;
      p.moveZ = inp.moveZ;
    }
    if (inp.jump) {
      p.wantJump = true;
      inp.jump = false;
    }
    if (inp.swing) {
      if (this.requestSwing(p, inp.swing, inp.chargePct)) inp.swing = null;
      else if ((inp.swingAge += dt) > 0.2) inp.swing = null;
    } else if (inp.heldSwing && this.state === 'rally' && !p.swing) {
      const sh = this.shuttle;
      if (sh.inFlight && this.lastHitter !== p && !sh.netted) {
        const plan = p.planContact3D(sh, this.wearMul);
        if (plan && plan.t <= 0.26) this.requestSwing(p, inp.heldSwing, inp.chargePct);
      }
    }
    // Xem trước góc xoay mặt vợt, tích lực thêm & theo dõi điểm tiếp xúc cầu 3D
    if (p.swing && !p.swing.hit) {
      const dxL = (this.aimX - p.x) * p.rightX;
      const dzL = (this.aimZ - p.z) * p.dirZ;
      p.swing.aimYaw = clamp(Math.atan2(dxL, Math.max(0.6, dzL)), -0.95, 0.95);
      if (inp.heldSwing) p.swing.charge = Math.max(p.swing.charge || 0.65, inp.chargePct);
      const sh = this.shuttle;
      if (this.state === 'rally' && sh.inFlight && this.lastHitter !== p && !sh.netted) {
        p.swing.contact = { x: sh.x, y: sh.y, z: sh.z };
      }
    }
  }

  controlRemoteGuest(dt) {
    const p = this.players[1];
    const r = this.online.remoteInput;
    const mx = clamp(r.moveX || 0, -1, 1);
    const mz = clamp(r.moveZ || 0, -1, 1);
    const moveMag = Math.hypot(mx, mz);
    const incomingToMe = this.lastHitter !== p && !!this.path;
    const gAssist = !!this.online.assist?.[1];
    const fullAssist = this.state === 'rally' && (
      !!r.heldSwing || (gAssist && moveMag < 0.05)
    );
    const blendAssist = this.state === 'rally' &&
      !fullAssist && gAssist && moveMag >= 0.05 && incomingToMe;
    if (fullAssist) {
      if (incomingToMe && this.path) {
        this.ai[1].react = 0;
        if (!this.ai[1].plan) this.ai[1].needPlan = true;
      }
      this.ai[1].update(dt, this, true);
    } else if (blendAssist) {
      this.ai[1].update(dt, this, true);
      const ax = p.moveX;
      const az = p.moveZ;
      const aMag = Math.hypot(ax, az);
      if (aMag > 0.05) {
        const dot = (mx / moveMag) * (ax / aMag) + (mz / moveMag) * (az / aMag);
        if (dot > 0.15) {
          p.moveX = clamp(mx * 0.72 + ax * 0.28, -1, 1);
          p.moveZ = clamp(mz * 0.72 + az * 0.28, -1, 1);
        } else {
          p.moveX = mx;
          p.moveZ = mz;
        }
      } else {
        p.moveX = mx;
        p.moveZ = mz;
      }
    } else {
      p.moveX = mx;
      p.moveZ = mz;
    }
    if (r.jump) {
      p.wantJump = true;
      r.jump = false;
    }
    const rCh = clamp(Number.isFinite(r.chargePct) ? r.chargePct : 0.65, 0.55, 1.0);
    if (r.swing) {
      if (this.requestSwing(p, r.swing, rCh)) r.swing = null;
      else if ((r.swingAge += dt) > 0.30) r.swing = null;
    } else if (r.heldSwing && this.state === 'rally' && !p.swing) {
      const sh = this.shuttle;
      if (sh.inFlight && this.lastHitter !== p && !sh.netted) {
        const plan = p.planContact3D(sh, this.wearMul);
        if (plan && plan.t <= 0.26) this.requestSwing(p, r.heldSwing, rCh);
      }
    }
    if (p.swing && !p.swing.hit && r.heldSwing) {
      p.swing.charge = Math.max(p.swing.charge || 0.65, rCh);
    }
  }

  setRemoteInput(data = {}) {
    const r = this.online.remoteInput;
    if (typeof data.moveX === 'number') r.moveX = clamp(data.moveX, -1, 1);
    if (typeof data.moveZ === 'number') r.moveZ = clamp(data.moveZ, -1, 1);
    if (typeof data.aimX === 'number') r.aimX = clamp(data.aimX, -2.5, 2.5);
    if (typeof data.aimZ === 'number') r.aimZ = clamp(data.aimZ, 0.6, 6.5);
    if (typeof data.chargePct === 'number') r.chargePct = clamp(data.chargePct, 0.5, 1.0);
    if ('heldSwing' in data) r.heldSwing = data.heldSwing || null;
    if (data.jump) r.jump = true;
    if (data.swing) { r.swing = data.swing; r.swingAge = 0; }
    if (data.action === 'change_shuttle') this.requestChangeShuttle();
  }

  update(dt) {
    if (this.replaying) {
      this.updateCrowdFx(dt);
      const frames = this.replayClip ? this.replayClip.frames : this.lastRallyFrames;
      if (!frames || !frames.length) {
        this.stopReplay();
        return;
      }
      let spd = 0.5;
      if (this.replayClip) {
        const curIdx = this.replayTime * 30;
        const dPeak = Math.abs(curIdx - this.replayClip.peakIdx);
        if (this.replayClip.isMatchPoint) spd = dPeak < 18 ? 0.35 : 0.55;
        else spd = dPeak < 14 ? 0.36 : 0.78;
      }
      this.replaySpeedNow = spd;
      this.replayTime += dt * spd;
      if (this.replayTime >= frames.length / 30) {
        if (this.reelQueue.length > 0) this.playClipInternal(this.reelQueue.shift(), false, true);
        else this.stopReplay(false, '', true);
      }
      return;
    }

    if (this.online.active && !this.online.isHost) {
      this.time += dt;
      this.updateLocalAim(dt);
      const inp = this.input;
      if (inp.heldSwing && this.state === 'rally') {
        if (!inp.chargeActive) {
          inp.chargeActive = true;
          inp.chargeStart = this.time;
        }
        inp.chargePct = clamp(0.55 + (this.time - inp.chargeStart) * 0.82, 0.55, 1.0);
      } else if (!inp.heldSwing && !inp.swing) {
        inp.chargeActive = false;
        inp.chargePct = 0.65;
      }

      // Client-side prediction cho Guest (players[1]) để di chuyển phản hồi 0 ms
      const p1 = this.players[1];
      if (this.state === 'rally') {
        p1.locked = false;
        p1.moveX = this.input.moveX;
        p1.moveZ = this.input.moveZ;
        if (this.input.jump) {
          p1.wantJump = true;
          this.input.jump = false;
        }
        p1.update(dt);
      } else if (p1.swing) {
        p1.swing.t += dt;
        if (p1.swing.t > p1.swing.tc + SW.FOLLOW + SW.RECOVER) p1.swing = null;
      }

      // Nội suy mượt cho đối thủ Host (players[0]) theo vận tốc & mục tiêu snapshot mới nhất
      const rt = this.online.remoteTarget;
      const p0 = this.players[0];
      if (rt) {
        rt.x = clamp(rt.x + rt.vx * dt, p0.minX, p0.maxX);
        rt.z = clamp(rt.z + rt.vz * dt, p0.minZ, p0.maxZ);
        const k = 1 - Math.exp(-dt * 18);
        p0.x = lerp(p0.x, rt.x, k);
        p0.y = lerp(p0.y, rt.y, k);
        p0.z = lerp(p0.z, rt.z, k);
        p0.vx = rt.vx; p0.vy = rt.vy; p0.vz = rt.vz;
        p0.gait = lerp(p0.gait, rt.gait, k);
        p0.lunge = lerp(p0.lunge, rt.lunge, k);
        p0.facingLean = lerp(p0.facingLean, rt.facingLean, k);
        p0.onGround = rt.onGround;
        if (p0.swing) p0.swing.t += dt;
      }

      // Ngoại suy cầu 1.0x chuẩn vật lý để không bị giật/kéo lùi 35% giữa các gói tin
      const s = this.shuttle;
      if (s.inFlight && !s.netted) {
        stepShuttle3D(s, dt, this.wearMul);
        this.orient(dt, s.vx, s.vy, s.vz);
      }
      if (this.state === 'rally' || this.serving) {
        this.replayAcc += dt;
        if (this.replayAcc >= 1 / 30) {
          this.replayAcc = 0;
          this.recordFrame();
        }
      }
      this.updateFx(dt);
      return;
    }

    this.time += dt;
    if (this.cutscene) {
      this.cutscene.t += dt;
      const u = clamp(this.cutscene.t / Math.max(0.01, this.cutscene.dur), 0, 1);
      if (this.cutscene.type === 'prematch' && !this.cutscene.tapped && u >= 0.45) {
        this.cutscene.tapped = true;
        this.sfx('racket_tap');
      } else if (this.cutscene.type === 'postmatch' && !this.cutscene.patted && u >= 0.68) {
        this.cutscene.patted = true;
        this.sfx('hug_pat');
      }
      this.updateFx(dt);
      if (this.cutscene.t >= this.cutscene.dur) this.stopCutscene();
      return;
    }
    if (this.irsActive) {
      this.irsTimer -= dt;
      if (this.irsTimer <= 0) this.resolveIRS();
      this.updateFx(dt);
      return;
    }

    if (this.demo) {
      this.ai[0].update(dt, this);
      this.ai[1].update(dt, this);
    } else if (this.training.active) {
      this.controlHuman(dt);
      const tr = this.training;
      if (tr.drillId === 'serve') {
        if (this.state === 'point') {
          tr.feedTimer -= dt;
          if (tr.feedTimer <= 0) this.feedCoachShuttle();
        }
      } else {
        if (this.state === 'serve' || this.state === 'point') {
          tr.feedTimer -= dt;
          if (tr.feedTimer <= 0) this.feedCoachShuttle();
        }
      }
    } else if (this.online.active) {
      this.controlHuman(dt);
      this.controlRemoteGuest(dt);
    } else {
      this.controlHuman(dt);
      this.ai[1].update(dt, this);
    }

    if (this.state === 'serve' && !this.serving && !this.isHuman(this.server) && !this.training.active) {
      this.serveTimer -= dt;
      if (this.serveTimer <= 0) {
        const r = Math.random();
        this.requestSwing(this.server, r < 0.55 ? 'soft' : r < 0.88 ? 'high' : 'attack');
      }
    }

    for (const p of this.players) p.update(dt);
    this.updateShuttle(dt);
    this.checkHits();

    if (this.state === 'rally') {
      const p0 = this.players[0];
      const p1 = this.players[1];
      const sp0 = Math.hypot(p0.vx, p0.vz);
      const sp1 = Math.hypot(p1.vx, p1.vz);
      this.rallyEffort += (sp0 + sp1) * dt + (p0.lunge > 0.45 ? 1.5 * dt : 0) + (p1.lunge > 0.45 ? 1.5 * dt : 0);
      if (p0.lunge > 0.45 || sp0 > sp1 + 0.6) {
        this.lastEffortZone = { x: clamp(p0.x, -1.6, 1.6), z: clamp(p0.z * 0.65, -2.5, 2.5) };
      } else if (p1.lunge > 0.45 || sp1 > sp0 + 0.6) {
        this.lastEffortZone = { x: clamp(p1.x, -1.6, 1.6), z: clamp(p1.z * 0.65, -2.5, 2.5) };
      }
      // Tiếng rít đế giày cao su trên thảm khi rướn cứu cầu hoặc đổi hướng gấp
      for (let i = 0; i < 2; i++) {
        const pl = this.players[i];
        const tr = this._squeakTrack[i];
        tr.cd = Math.max(0, tr.cd - dt);
        const curSp = Math.hypot(pl.vx, pl.vz);
        const prevSp = Math.hypot(tr.vx, tr.vz);
        if (pl.onGround && tr.cd <= 0 && !this.demo) {
          const dot = prevSp > 1.0 && curSp > 0.8 ? (tr.vx * pl.vx + tr.vz * pl.vz) / (prevSp * curSp) : 1;
          const dv = Math.hypot(pl.vx - tr.vx, pl.vz - tr.vz);
          const sharpCut = dot < -0.45 && dv > 3.2;
          const deepLunge = pl.lunge > 0.42 && curSp > 0.85;
          if (sharpCut || deepLunge) {
            const intensity = clamp((sharpCut ? dv / 5.5 : pl.lunge) * 0.95, 0.55, 1.25);
            this.sfx('squeak', intensity);
            tr.cd = 0.30 + Math.random() * 0.14;
          }
        }
        const ak = Math.min(1, dt * 7);
        tr.vx = lerp(tr.vx, pl.vx, ak);
        tr.vz = lerp(tr.vz, pl.vz, ak);
      }
    }

    if (this.state === 'rally' || this.serving || (this.state === 'point' && this.pointTimer > 0.7)) {
      this.replayAcc += dt;
      if (this.replayAcc >= 1 / 30) {
        this.replayAcc = 0;
        this.recordFrame();
      }
    }

    if (this.state === 'point' && !this.training.active) {
      if (this.pendingAutoHighlight && !this.irsActive) {
        this.autoHighlightTimer -= dt;
        if (this.autoHighlightTimer <= 0) {
          const clip = this.pendingAutoHighlight;
          this.pendingAutoHighlight = null;
          if (!this.online.active || this.online.isHost) {
            this.startReplay(clip, { auto: true, synced: this.online.active && this.online.isHost });
          }
          return;
        }
      }
      if (this.canChallenge) {
        this.challengeTimer -= dt;
        if (this.challengeTimer <= 0) this.canChallenge = false;
      }
      this.pointTimer -= dt;
      if (this.pointTimer <= 0) this.nextPoint();
    }
    this.updateFx(dt);
  }

  recordFrame() {
    const snapP = (p) => ({
      x: p.x, y: p.y, z: p.z, vx: p.vx, vy: p.vy, vz: p.vz,
      gait: p.gait, lunge: p.lunge, facingLean: p.facingLean, onGround: p.onGround,
      landT: p.landT, splitT: p.splitT, footMode: p.footMode || 'ready',
      sw: p.getSwingState(),
    });
    const spd = Math.hypot(this.shuttle.vx, this.shuttle.vy, this.shuttle.vz);
    this.replayFrames.push({
      sx: this.shuttle.x, sy: this.shuttle.y, sz: this.shuttle.z,
      ox: this.shuttle.ox, oy: this.shuttle.oy, oz: this.shuttle.oz,
      inFlight: this.shuttle.inFlight,
      speed: spd,
      shot: this.lastShot || '',
      p0: snapP(this.players[0]),
      p1: snapP(this.players[1]),
    });
    if (this.replayFrames.length > 210) this.replayFrames.shift();
  }

  getReplayFrame() {
    if (!this.replaying) return null;
    const frames = this.replayClip ? this.replayClip.frames : this.lastRallyFrames;
    if (!frames || !frames.length) return null;
    const idx = clamp(Math.floor(this.replayTime * 30), 0, frames.length - 1);
    return frames[idx];
  }

  evaluateHighlight(winner, reason, gameWon, matchWon, dist) {
    if (this.replayFrames.length < 12) return null;
    let rating = 0;
    let badge = '';
    let title = '';

    if (matchWon) {
      rating += 52;
      badge = 'MATCH POINT';
      title = `${winner.name} kết thúc trận đấu`;
    } else if (gameWon) {
      rating += 38;
      badge = 'GAME POINT';
      title = `${winner.name} giành ván ${this.gameNo}`;
    }

    if (this.rallyJumpSmash && reason === 'in') {
      rating += 62;
      badge = 'NHẢY ĐẬP';
      title = `Nhảy đập sấm sét ${this.rallyMaxKmh} km/h`;
    } else if (this.rallyMaxKmh >= 245 && reason === 'in') {
      rating += 50;
      if (!badge || badge === 'GAME POINT') {
        badge = 'SIÊU ĐẬP';
        title = `Cú đập uy lực ${this.rallyMaxKmh} km/h`;
      }
    } else if (this.rallyMaxKmh >= 210 && reason === 'in') {
      rating += 24;
    }

    if (this.rally >= 10) {
      rating += 52;
      if (!badge || rating < 95) {
        badge = 'SIÊU RALLY';
        title = `Chuỗi ${this.rally} chạm mãn nhãn`;
      }
    } else if (this.rally >= 6) {
      rating += 28;
      if (!badge) {
        badge = 'RALLY DÀI';
        title = `Chuỗi ${this.rally} chạm gay cấn`;
      }
    }

    if (this.rallyNetCord) {
      rating += 42;
      if (!badge) {
        badge = 'CHẠM LƯỚI';
        title = 'Cầu chạm mép lưới ngoạn mục';
      }
    }

    if (this.rallyHadNetCross && reason === 'in') {
      rating += 38;
      if (!badge) {
        badge = 'KÉO LƯỚI';
        title = 'Pha kéo lưới xoáy chéo hiểm hóc';
      }
    } else if (this.rallyHadDrive && reason === 'in' && this.rallyMaxKmh >= 150) {
      rating += 32;
      if (!badge) {
        badge = 'TẠT CẦU';
        title = `Pha tạt cầu tốc độ ${this.rallyMaxKmh} km/h`;
      }
    } else if (this.rallyHadDrop && reason === 'in' && this.rally >= 4) {
      rating += 32;
      if (!badge) {
        badge = 'KỸ THUẬT';
        title = 'Pha bỏ nhỏ / bỏ lưới ghi điểm';
      }
    }

    if (reason === 'in' && dist <= 0.22) {
      rating += 35;
      if (!badge) {
        badge = 'SÁT BIÊN';
        title = `Đường cầu sát biên (${(dist * 100).toFixed(0)} cm)`;
      }
    }

    if (this.rally >= 5 && reason === 'in' && rating < 46) {
      rating += 22;
      if (!badge) {
        badge = 'PHA HAY';
        title = `Pha ghi điểm ${this.rally} chạm của ${winner.name}`;
      }
    }

    if (rating < 46) return null;
    if (!badge) badge = 'HIGHLIGHT';
    if (!title) title = `${winner.name} ghi điểm (${this.rally} chạm)`;

    const raw = this.replayFrames;
    const maxLen = 180;
    const trimStart = Math.max(0, raw.length - maxLen);
    const frames = raw.slice(trimStart);
    const peakIdx = clamp(this.rallyPeakIdx - trimStart, 0, Math.max(0, frames.length - 1));

    const clip = {
      id: this.nextHighlightId++,
      badge,
      title,
      subtitle: `Ván ${this.gameNo} · Tỉ số ${this.score[0]}–${this.score[1]} · ${this.rally} chạm${this.rallyMaxKmh >= 120 ? ` · ${this.rallyMaxKmh} km/h` : ''}`,
      rating,
      score: [...this.score],
      gameNo: this.gameNo,
      rally: this.rally,
      maxKmh: this.rallyMaxKmh,
      winnerName: winner.name,
      winnerSide: winner.side,
      frames,
      peakIdx,
    };

    if (!this.demo) {
      this.highlights.push(clip);
      if (this.highlights.length > 12) {
        let minIdx = 0;
        for (let i = 1; i < this.highlights.length - 1; i++) {
          if (this.highlights[i].rating < this.highlights[minIdx].rating) minIdx = i;
        }
        this.highlights.splice(minIdx, 1);
      }
      this.ui.onHighlights && this.ui.onHighlights(this, clip);
    }
    return clip;
  }

  playClipInternal(clip, auto = false, inReel = false, synced = false) {
    this.replaying = true;
    this.replayTime = 0;
    this.replayClip = clip || null;
    this.replayHighlight = !!clip;
    this.replayFromAuto = !!auto;
    this.online.syncedReplay = !!(synced && this.online.active);
    this.replaySpeedNow = clip ? 0.78 : 0.5;
    this.fx.trailReset++;
    if (clip && !this.demo) {
      this.sfx(clip.rating >= 75 ? 'crowd_roar' : 'crowd_cheer', 0.72);
      this.triggerCrowd('roar', 0.95, 3.2);
    }
    this.ui.onReplay && this.ui.onReplay(this, true, { clip, auto, inReel, synced: this.online.syncedReplay });
  }

  startReplay(clip = null, opts = {}) {
    if (this.irsActive) return false;
    if (this.online.active && !opts.fromRemote && !this.online.isHost) {
      // Guest yêu cầu Host bật chế độ xem lại đồng bộ cho cả 2
      if (this.state === 'point' || this.state === 'serve') {
        this.ui.onNetEvent && this.ui.onNetEvent('replay_req', { by: this.settings.playerName || 'Đối thủ' });
        return true;
      }
      return false;
    }
    const targetClip = clip || null;
    const frames = targetClip ? targetClip.frames : this.lastRallyFrames;
    if (!frames || frames.length < 10) return false;
    this.reelQueue = [];
    this.pendingAutoHighlight = null;
    if (!opts.auto) this.sfx('click');
    const synced = !!(opts.synced || (this.online.active && (this.state === 'point' || this.state === 'serve')));
    this.playClipInternal(targetClip, !!opts.auto, false, synced);
    if (synced && this.online.active && this.online.isHost && !opts.fromRemote) {
      this.ui.onNetEvent && this.ui.onNetEvent('replay_start', {
        badge: targetClip ? targetClip.badge : 'XEM LẠI',
        title: targetClip ? targetClip.title : 'Pha cầu vừa đánh',
        rating: targetClip ? targetClip.rating : 0,
        peakIdx: targetClip ? targetClip.peakIdx : Math.floor(frames.length * 0.5),
        auto: !!opts.auto,
      });
    }
    return true;
  }

  startHighlightReel(startIdx = 0) {
    if (!this.highlights.length || this.irsActive) return false;
    const list = this.highlights.slice(startIdx);
    if (!list.length) return false;
    const first = list.shift();
    this.reelQueue = list;
    this.pendingAutoHighlight = null;
    this.sfx('click');
    this.playClipInternal(first, false, true, false);
    return true;
  }

  stopReplay(fromRemote = false, skippedBy = '', natural = false) {
    if (!this.replaying) return;
    const wasAuto = this.replayFromAuto;
    const wasSynced = this.online.syncedReplay;
    this.replaying = false;
    this.replayClip = null;
    this.replayHighlight = false;
    this.replayFromAuto = false;
    this.online.syncedReplay = false;
    this.reelQueue = [];
    this.fx.trailReset++;
    if (wasAuto && this.state === 'point') {
      this.pointTimer = Math.min(this.pointTimer, 0.35);
    }
    if (wasSynced && this.online.active && !fromRemote) {
      this.ui.onNetEvent && this.ui.onNetEvent('replay_skip', {
        by: natural ? '' : (skippedBy || this.settings.playerName || 'Đối thủ'),
        natural: !!natural,
      });
    }
    this.ui.onReplay && this.ui.onReplay(this, false, { skippedBy, fromRemote, synced: wasSynced, natural: !!natural });
  }

  requestOnlinePause(side, byName) {
    if (!this.online.active) return { ok: false, reason: 'offline' };
    if (this.state !== 'serve' || this.serving) return { ok: false, reason: 'in_rally' };
    if ((this.online.pauseLeft[side] || 0) <= 0) return { ok: false, reason: 'limit' };
    this.online.pauseLeft[side] = Math.max(0, this.online.pauseLeft[side] - 1);
    this.online.pausedBy = side;
    this.online.pausedByName = byName || this.players[side]?.name || 'Đối thủ';
    this.paused = true;
    this.ui.onOnlinePause && this.ui.onOnlinePause(this, true, side, this.online.pausedByName, [...this.online.pauseLeft]);
    this.ui.onNetEvent && this.ui.onNetEvent('pause_start', {
      side, byName: this.online.pausedByName, pauseLeft: [...this.online.pauseLeft],
    });
    return { ok: true, remaining: this.online.pauseLeft[side] };
  }

  requestOnlineResume(side, byName) {
    if (!this.online.active) return { ok: false };
    this.paused = false;
    this.online.pausedBy = -1;
    this.online.pausedByName = '';
    const nm = byName || this.players[side]?.name || 'Đối thủ';
    this.ui.onOnlinePause && this.ui.onOnlinePause(this, false, side, nm, [...this.online.pauseLeft]);
    this.ui.onNetEvent && this.ui.onNetEvent('pause_resume', { side, byName: nm });
    return { ok: true };
  }

  checkHits() {
    for (const p of this.players) {
      const sw = p.swing;
      if (!sw || sw.hit || sw.missed) continue;
      if (!sw.whoosh && sw.t >= sw.tc - Math.min(SW.STRIKE, sw.tc * 0.6)) {
        sw.whoosh = true;
        this.sfx('whoosh', sw.fam === 'over' ? 1 : 0.6);
      }
      if (sw.serve) {
        if (sw.t >= sw.tc && this.state === 'serve') {
          sw.hit = true;
          this.doServe(p);
        }
        continue;
      }
      const sh = this.shuttle;
      if (this.state !== 'rally' || !sh.inFlight || this.lastHitter === p || sh.netted || !p.ownSide(sh.z)) continue;
      // Liên tục bám theo vị trí thực của quả cầu để IK tay đưa tâm vợt chạm đúng cầu
      sw.contact = { x: sh.x, y: sh.y, z: sh.z };
      // Trợ lực tầm với & timing cho người chơi ở mức Tập chơi / Dễ
      const bonus = !this.online.active && this.isLocalHuman(p) ? (this.tier.humanHitBonus || 0) : 0;
      if (sw.t < sw.tc - (0.085 + bonus * 0.08)) continue;
      if (sw.t > sw.tc + (0.075 + bonus * 0.08)) {
        sw.missed = true;
        continue;
      }
      const hs = p.heightScale || 1;
      const horiz = Math.hypot(p.x - sh.x, p.z - sh.z);
      const dy = Math.abs(sh.y - (p.y + 1.38 * hs));
      const rp = p.getRacketWorldPos();
      const rd = Math.hypot(rp.x - sh.x, rp.y - sh.y, rp.z - sh.z);
      const fatReach = clamp(0.88 + 0.12 * ((p.stamina ?? 100) / 100), 0.88, 1.0);
      const maxRd = (0.98 * hs) * fatReach + bonus * 0.5;
      const maxH = (1.48 * hs) * fatReach + bonus * 0.55;
      if (rd < maxRd || (horiz < maxH && dy < 1.62 * hs + bonus * 0.35 && sh.y <= p.y + 3.04 * hs)) {
        sw.reachRatio = clamp(horiz / (maxH || 1), 0, 1.15);
        sw.farStretch = horiz > 1.16 * hs * fatReach;
        sw.hit = true;
        this.doHit(p, sw, Math.min(rd, horiz * 0.65));
      }
    }
  }

  doServe(p) {
    const key = { high: 'serveHigh', soft: 'serveShort', attack: 'serveFlick', drive: 'serveFlick', netCross: 'serveShort' }[this.serveIntent] || 'serveShort';
    const baseH = key === 'serveShort' ? 1.072 : key === 'serveFlick' ? 1.118 : 1.088;
    this.serveHeight = clamp(baseH + randn() * 0.022, 1.02, 1.142);

    const s = this.shuttle;
    s.y = this.serveHeight;
    const even = this.score[p.side] % 2 === 0;
    const targetXSign = p.side === 0 ? (even ? -1 : 1) : (even ? 1 : -1);
    const receiverSign = p.side === 0 ? -1 : 1;
    let tx, tz;
    if (key === 'serveShort') {
      tx = targetXSign * (0.5 + Math.random() * 0.55);
      tz = receiverSign * (PH.SHORT_Z + 0.34 + Math.random() * 0.42);
    } else if (key === 'serveFlick') {
      tx = targetXSign * (1.1 + Math.random() * 0.95);
      tz = receiverSign * (PH.LONG_D_Z - 0.15 + Math.random() * 0.45);
    } else {
      tx = targetXSign * (0.7 + Math.random() * 0.9);
      tz = receiverSign * (PH.HALF_L - 0.55 + Math.random() * 0.3);
    }
    const sigma = this.isHuman(p) ? 0.08 : this.ai[p.side].lv.sigma * 0.25;
    this.launch(p, key, s.x, s.y, s.z, tx, tz, 0.94, sigma, false);
    if (p.swing) {
      p.swing.contact = { x: s.x, y: s.y, z: s.z };
      const lSpd = Math.hypot(s.vx, s.vy, s.vz) || 1;
      p.swing.launchDir = { x: s.vx / lSpd, y: s.vy / lSpd, z: s.vz / lSpd };
      p.swing.shotKey = key;
    }
    this.state = 'rally';
    this.serving = false;
    this.isServeShot = true;
    this.serverScoreSnapshot = this.score[p.side];
    this.players.forEach((pl) => { pl.locked = false; });
    this.sfx('hit', 0.35);
    this.ui.onServe && this.ui.onServe(this, this.serveHeight);
    if (this.online.active && this.online.isHost) {
      this.ui.onNetEvent && this.ui.onNetEvent('serve', { height: this.serveHeight });
    }
  }

  doHit(p, sw, d) {
    const sh = this.shuttle;
    const fam = sw.fam;
    const intent = sw.intent;
    const timingQ = clamp(1 - Math.abs(sw.t - sw.tc) / 0.095, 0.25, 1);
    const farStretch = !!sw.farStretch;
    const isBackhand = !!sw.backhand || fam === 'backOver' || fam === 'backhand';
    let q = clamp(1 - d / 1.25, 0, 1) * 0.65 + timingQ * 0.35;
    if (farStretch) q *= 0.84;
    const human = this.isHuman(p);
    const distNet = Math.abs(sh.z);
    let sigma;
    if (human) {
      sigma = Math.max(0.02, 0.035 + (1 - q) * 0.16 + (p.controlSigma || 0) + (farStretch ? 0.04 : 0));
    } else {
      const aiCtrl = this.ai[p.side];
      const shortSigMul = distNet < 3.0
        ? (aiCtrl.level === 'hard' ? 0.35 : aiCtrl.level === 'normal' ? 0.58 : aiCtrl.level === 'easy' ? 0.85 : 1.0)
        : 1.0;
      sigma = aiCtrl.lv.sigma * (1.12 - q * 0.32) * shortSigMul;
    }
    const H = sh.y;

    const trkSpec = TRICK_SHOT_MAP[intent] || null;
    if (trkSpec && (farStretch || (p.stamina ?? 100) < 25)) {
      sigma *= 1.28; // ShopVNB: trick shot sai tư thế/đuối sức dễ out hoặc treo cầu
    }
    const memArr = this.trickMemory || [{ count: 0, normalRun: 0, lastAt: -20 }, { count: 0, normalRun: 0, lastAt: -20 }];
    const mem = memArr[p.side] || { count: 0, normalRun: 0, lastAt: -20 };
    let trickMeta = null;
    if (trkSpec) {
      if (this.time - mem.lastAt > 12 || mem.normalRun >= 2) mem.count = 0;
      mem.count++;
      mem.normalRun = 0;
      mem.lastAt = this.time;
      const mul = mem.count === 1 ? 1.0 : mem.count === 2 ? 0.55 : 0.15;
      const readByOpp = mem.count >= 3;
      trickMeta = {
        id: trkSpec.id,
        label: trkSpec.short,
        keys: trkSpec.keys,
        side: p.side,
        deception: trkSpec.deception * mul,
        mul,
        readByOpp,
        count: mem.count,
        at: this.time,
      };
      this.lastTrick = trickMeta;
      if (this.training?.active && p.side === 0 && this.training.trickPrompt?.trickId === trkSpec.id) {
        this.training.lastTrickMatched = true;
      }
    } else {
      mem.normalRun++;
      if (mem.normalRun >= 2) mem.count = 0;
    }

    let key;
    if (trkSpec) {
      if (trkSpec.id === 'trickHoldDrop') key = 'drop';
      else if (trkSpec.id === 'trickFlickPush') key = distNet < 3.4 ? 'push' : 'drive';
      else if (trkSpec.id === 'trickSpinNet') key = distNet < 3.6 ? 'netCross' : 'drop';
      else key = distNet < 2.2 ? 'netCross' : 'drop';
    } else if (intent === 'netCross') {
      key = distNet < 3.4 ? 'netCross' : 'drop';
    } else if (intent === 'drive') {
      if (H > PH.NET_H + 0.22 && distNet < 2.2) key = 'kill';
      else if (H < 1.05 && distNet < 2.7) key = 'push';
      else key = 'drive';
    } else if (fam === 'over' || fam === 'backOver') {
      key = intent === 'attack' && H > 1.85 ? 'smash' : intent === 'soft' ? 'drop' : 'clear';
    } else if (fam === 'forehand' || fam === 'backhand') {
      if (intent === 'attack') key = H > PH.NET_H + 0.18 && distNet < 2.2 ? 'kill' : 'drive';
      else if (intent === 'soft') {
        const pushSide = this.isLocalHuman(p) ? this.input.moveX : (this.online.active && p.side === 1 ? this.online.remoteInput.moveX : 0);
        key = distNet < 2.7 && Math.abs(pushSide) > 0.3 ? 'netCross' : (distNet < 2.3 ? 'net' : 'drop');
      } else key = 'clear';
    } else {
      if (intent === 'attack') key = H > PH.NET_H + 0.12 && distNet < 1.9 ? 'kill' : 'push';
      else if (intent === 'soft') {
        const pushSide = this.isLocalHuman(p) ? this.input.moveX : (this.online.active && p.side === 1 ? this.online.remoteInput.moveX : 0);
        key = distNet < 2.8 && Math.abs(pushSide) > 0.3 ? 'netCross' : (distNet < 2.6 ? 'net' : 'drop');
      } else key = 'lift';
    }

    // Logic vật lý thực tế cho pha với cầu xa: không thể tung smash tối đa khi mất trụ
    let downgradedFar = false;
    if (farStretch && key === 'smash' && (H < 2.02 || (sw.reachRatio || 0) > 0.88)) {
      key = distNet < 3.6 ? 'drive' : 'clear';
      downgradedFar = true;
    }

    let tx, tz;
    if (this.online.active && p.side === 1) {
      const r = this.online.remoteInput;
      tx = Math.abs(r.moveX || 0) > 0.12 ? clamp(r.moveX * 2.28, -2.38, 2.38) : r.aimX;
      if (key === 'netCross') {
        tx = Math.abs(r.moveX || 0) > 0.18
          ? clamp(Math.sign(r.moveX) * (1.85 + Math.random() * 0.42), -2.35, 2.35)
          : -(sh.x >= 0 ? 1 : -1) * (1.75 + Math.random() * 0.55);
        tz = 0.72 + Math.random() * 0.45;
      } else if (key === 'clear' || key === 'lift') tz = clamp(r.aimZ > 3 ? r.aimZ : 5.85, 4.6, 6.4);
      else if (key === 'smash') tz = clamp(3.35 + ((r.moveZ || 0) * 1.45), 1.9, 5.5);
      else if (key === 'kill') tz = 2.4;
      else if (key === 'drive' || key === 'push') tz = clamp(4.7 + ((r.moveZ || 0) * 0.75), 3.4, 5.6);
      else if (key === 'drop') tz = 1.75;
      else tz = 0.95;
    } else if (human) {
      // Đè phím đánh + đè hướng: khóa góc ngang/sâu chính xác theo tâm ngắm & phím hướng
      tx = Math.abs(this.input.moveX) > 0.1 ? clamp(this.input.moveX * 2.38, -2.42, 2.42) : this.aimX;
      if (key === 'netCross') {
        const steerX = Math.abs(this.input.moveX) > 0.15
          ? Math.sign(this.input.moveX)
          : -(Math.abs(sh.x) > 0.35 ? Math.sign(sh.x) : 1);
        tx = clamp(steerX * (1.92 + Math.random() * 0.36), -2.38, 2.38);
        tz = -0.68 - Math.random() * 0.44;
      } else if (key === 'clear' || key === 'lift') tz = clamp(this.aimZ < -3 ? this.aimZ : -5.9, -6.4, -4.6);
      else if (key === 'smash') tz = clamp(-3.35 + (this.input.moveZ * 1.55), -5.6, -1.85);
      else if (key === 'kill') tz = clamp(-2.4 + (this.input.moveZ * 0.65), -3.2, -1.65);
      else if (key === 'drive' || key === 'push') tz = clamp(-4.7 + (this.input.moveZ * 0.85), -5.7, -3.3);
      else if (key === 'drop') tz = clamp(-1.75 + (this.input.moveZ * 0.45), -2.45, -1.15);
      else tz = clamp(-0.95 + (this.input.moveZ * 0.25), -1.4, -0.62);
    } else {
      const tgt = this.ai[p.side].chooseTarget(this, key);
      tx = tgt.tx;
      tz = tgt.tz;
    }

    // Mục tiêu lừa cầu chiến thuật: ưu tiên góc ngược hướng đứng đối thủ (hoặc theo phím lái của người chơi)
    if (trkSpec) {
      const opp = this.other(p);
      const sideSign = p.side === 0 ? -1 : 1;
      const steer = human ? this.input.moveX : (this.online.active && p.side === 1 ? (this.online.remoteInput.moveX || 0) : 0);
      const openSign = Math.abs(steer) > 0.18
        ? Math.sign(steer)
        : (Math.abs(opp.x) > 0.25 ? -Math.sign(opp.x) : (sh.x >= 0 ? -1 : 1));
      if (this.training?.active && this.training.target && p.side === 0) {
        tx = clamp(this.training.target.x, -2.28, 2.28);
        tz = clamp(this.training.target.z, -6.2, -0.78);
      } else if (trkSpec.id === 'trickHoldDrop') {
        tx = clamp(openSign * (1.42 + Math.random() * 0.45), -2.25, 2.25);
        tz = sideSign * (1.28 + Math.random() * 0.42);
      } else if (trkSpec.id === 'trickFlickPush') {
        tx = clamp(openSign * (1.45 + Math.random() * 0.52), -2.28, 2.28);
        tz = sideSign * (5.25 + Math.random() * 0.72);
      } else if (trkSpec.id === 'trickSpinNet') {
        tx = clamp(openSign * (1.72 + Math.random() * 0.42), -2.26, 2.26);
        tz = sideSign * (0.78 + Math.random() * 0.36);
      } else {
        tx = clamp(openSign * (1.92 + Math.random() * 0.3), -2.28, 2.28);
        tz = sideSign * (1.95 + Math.random() * 0.65);
      }
    }

    const jump = !p.onGround && (fam === 'over' || fam === 'backOver');
    let charge = clamp(Number.isFinite(sw.charge) ? sw.charge : 0.65, 0.5, 1.0);
    if (farStretch) charge = Math.min(charge, 0.74);
    else if (fam === 'backOver') charge = Math.min(charge, 0.84);
    const chDelta = charge - 0.65;
    if (human || (this.online.active && p.side === 1)) {
      if (key === 'clear' || key === 'lift') {
        tz = p.side === 0 ? clamp(tz - chDelta * 1.45, -6.5, -4.3) : clamp(tz + chDelta * 1.45, 4.3, 6.5);
      } else if (key === 'drive' || key === 'push') {
        tz = p.side === 0 ? clamp(tz - chDelta * 1.25, -6.1, -3.1) : clamp(tz + chDelta * 1.25, 3.1, 6.1);
      }
    }
    if (this.isLocalHuman(p)) this.lastHitChargePct = Math.round(charge * 100);
    // Ghi lại góc đánh ngang thực tế, tên cú đánh & kiểu nhảy để mặt vợt khớp 100% hướng cầu bay
    const dxLocal = (tx - sh.x) * p.rightX;
    const dzLocal = (tz - sh.z) * p.dirZ;
    sw.aimYaw = clamp(Math.atan2(dxLocal, Math.max(0.6, dzLocal)), -0.95, 0.95);
    sw.shotKey = key;
    sw.jumpKind = Math.hypot(p.vx, p.vz) > 1.3 ? 'scissor' : 'china';
    this.isServeShot = false;
    this.lastHitAt = this.time;
    const launchZ = p.side === 0 ? Math.max(0.04, sh.z) : Math.min(-0.04, sh.z);
    const speed = this.launch(p, key, sh.x, sh.y, launchZ, tx, tz, q, sigma, jump, charge);
    // Khóa điểm tiếp xúc 3D thực tế & vector hướng bay để mặt vợt trùng tuyệt đối phương tiếp tuyến cầu rời vợt
    sw.contact = { x: sh.x, y: sh.y, z: sh.z };
    const lSpd = Math.hypot(sh.vx, sh.vy, sh.vz) || 1;
    sw.launchDir = { x: sh.vx / lSpd, y: sh.vy / lSpd, z: sh.vz / lSpd };
    let modTag = '';
    let modColor = '#facc15';
    if (!this.demo && (downgradedFar || farStretch)) {
      modTag = 'Cứu cầu xa';
      modColor = '#facc15';
    } else if (!this.demo && fam === 'backOver') {
      modTag = key === 'smash' ? 'Đập trái tay' : 'Trái tay';
      modColor = '#38bdf8';
    } else if (!this.demo && isBackhand && (key === 'drive' || key === 'netCross')) {
      modTag = 'Trái tay';
      modColor = '#7dd3fc';
    }

    const kmh = Math.round(speed * 3.6);
    if (!this.demo && !this.training.active) {
      const landed = this.lastLaunchAim || { x: tx, z: tz };
      this.shotLog.push({
        side: p.side,
        x0: +sh.x.toFixed(2),
        z0: +launchZ.toFixed(2),
        x1: +landed.x.toFixed(2),
        z1: +landed.z.toFixed(2),
        key,
        kmh,
        rally: this.rally,
        far: !!farStretch,
        bh: !!isBackhand,
        jump: !!jump,
      });
      if (this.shotLog.length > 240) this.shotLog.shift();
    }
    if (this.training.active && p.side === 0) {
      this.training.waitingReturn = true;
      if (kmh > this.training.maxKmh) this.training.maxKmh = kmh;
    }
    const chLabel = charge >= 0.84 ? ` · ${Math.round(charge * 100)}%` : '';
    if (kmh > this.rallyMaxKmh) {
      this.rallyMaxKmh = kmh;
      this.rallyMaxSpeed = speed;
      this.rallyPeakIdx = this.replayFrames.length;
      this.rallyPeakShot = key;
    }
    if (jump && (key === 'smash' || key === 'kill')) {
      this.rallyJumpSmash = true;
      this.rallyPeakIdx = this.replayFrames.length;
      this.rallyPeakShot = key;
    }
    if (key === 'netCross') {
      this.rallyHadNetCross = true;
      this.rallyPeakIdx = this.replayFrames.length;
    } else if (key === 'drive') {
      this.rallyHadDrive = true;
    } else if ((key === 'net' || key === 'drop') && distNet < 2.2) {
      this.rallyHadDrop = true;
    }
    this.rallyLastShot = key;

    const st = this.stats[p.side];
    st.shots++;
    const isSmash = key === 'smash' || key === 'kill';
    if (isSmash) {
      st.smash++;
      st.fastest = Math.max(st.fastest, kmh);
      const smashInt = clamp((kmh - 170) / 140, 0.85, 1.38);
      this.sfx('smash', smashInt);
      if (!this.demo && (jump || kmh >= 235)) {
        this.sfx('crowd_gasp', 1.1);
        this.triggerCrowd('gasp', 0.85, 1.5);
      }
      const shk = jump ? 0.95 : 0.65;
      this.fx.shake = Math.max(this.fx.shake, shk);
      this.fx.shakeX = (sh.vx / lSpd) * shk;
      this.fx.shakeZ = (sh.vz / lSpd) * shk;
      this.fx.hitStop = Math.max(this.fx.hitStop || 0, jump ? 0.042 : 0.034);
      this.fx.rings.push({ x: sh.x, y: sh.y, z: sh.z, r: 0.14, life: 0.45, max: 0.45, color: jump ? '#fb923c' : '#fde68a' });
      const smashTxt = modTag === 'Đập trái tay'
        ? `Đập trái tay ${kmh} km/h${chLabel}`
        : `${modTag ? `${modTag} · ` : ''}${jump ? 'NHẢY ĐẬP ' : ''}${kmh} km/h${chLabel}`;
      this.fx.texts.push({ x: sh.x, y: sh.y + 0.5, z: sh.z, str: smashTxt, color: modTag === 'Đập trái tay' ? '#38bdf8' : '#fb923c', life: 1.0, max: 1.0 });
    } else if (key === 'netCross') {
      this.sfx('soft', 0.45);
      const netTxt = `${modTag ? `${modTag} · ` : ''}Kéo lưới!${chLabel}`;
      this.fx.texts.push({ x: sh.x, y: sh.y + 0.46, z: sh.z, str: netTxt, color: modTag === 'Cứu cầu xa' ? '#facc15' : '#5eead4', life: 0.88, max: 0.88 });
    } else if (key === 'drive') {
      this.sfx('drive', clamp(kmh / 240, 0.7, 1.2));
      if (q > 0.78) {
        this.fx.hitStop = Math.max(this.fx.hitStop || 0, 0.028);
        this.fx.rings.push({ x: sh.x, y: sh.y, z: sh.z, r: 0.11, life: 0.34, max: 0.34, color: '#38bdf8' });
      }
      const drvTxt = `${modTag ? `${modTag} · ` : ''}Tạt cầu ${kmh} km/h${chLabel}`;
      this.fx.texts.push({ x: sh.x, y: sh.y + 0.46, z: sh.z, str: drvTxt, color: modTag === 'Cứu cầu xa' ? '#facc15' : '#38bdf8', life: 0.88, max: 0.88 });
    } else {
      const power = key === 'clear' || key === 'lift' ? clamp(kmh / 240, 0.55, 0.90) : clamp(kmh / 180, 0.28, 0.55);
      this.sfx(key === 'clear' || key === 'lift' || key === 'push' ? 'hit' : 'soft', power);
      if (q > 0.78 && (key === 'clear' || key === 'lift' || key === 'push')) {
        this.fx.hitStop = Math.max(this.fx.hitStop || 0, 0.028);
        this.fx.rings.push({ x: sh.x, y: sh.y, z: sh.z, r: 0.10, life: 0.32, max: 0.32, color: '#a7f3d0' });
      }
      if (this.isLocalHuman(p)) {
        const lbl = q > 0.74 ? ['Hoàn hảo!', '#4ade80'] : q > 0.46 ? ['Tốt', '#fde68a'] : ['Vội', '#cbd5e1'];
        const txt = modTag ? `${modTag} · ${lbl[0]}${chLabel}` : `${lbl[0]}${chLabel}`;
        this.fx.texts.push({ x: p.x, y: p.y + 2.35, z: p.z, str: txt, color: modTag ? modColor : lbl[1], life: 0.78, max: 0.78 });
      } else if (modTag) {
        this.fx.texts.push({ x: sh.x, y: sh.y + 0.44, z: sh.z, str: `${modTag}!`, color: modColor, life: 0.72, max: 0.72 });
      }
    }
    if (!this.demo && (this.rally === 8 || this.rally === 12 || this.rally === 16)) {
      this.sfx('crowd_gasp', 0.9);
      this.triggerCrowd('gasp', 0.78, 1.6);
    }
    if (trickMeta) {
      this.fx.rings.push({ x: sh.x, y: sh.y, z: sh.z, r: 0.16, life: 0.52, max: 0.52, color: trickMeta.readByOpp ? '#f87171' : '#c084fc' });
      const trkTxt = trickMeta.readByOpp
        ? `${trickMeta.label} · Bị bắt bài!`
        : trickMeta.mul < 0.8
          ? `${trickMeta.label} · Cảnh giác!`
          : `🎭 ${trickMeta.label}!`;
      this.fx.texts.push({ x: sh.x, y: sh.y + 0.56, z: sh.z, str: trkTxt, color: trickMeta.readByOpp ? '#f87171' : '#e879f9', life: 1.05, max: 1.05 });
      if (!this.demo && !trickMeta.readByOpp && trickMeta.mul >= 0.8) {
        this.sfx('crowd_gasp', 0.95);
        this.triggerCrowd('gasp', 0.82, 1.45);
      }
      this.rallyHadNetCross = true;
      this.rallyPeakIdx = this.replayFrames.length;
    }
    this.ui.onShot && this.ui.onShot(this, p, key, speed, trickMeta);
    if (this.online.active && this.online.isHost) {
      this.ui.onNetEvent && this.ui.onNetEvent('shot', { side: p.side, key, speed, kmh, jump, x: sh.x, y: sh.y, z: sh.z, q });
    }
  }

  launch(p, key, x0, y0, z0, tx, tz, q, sigma, jump, charge = 0.65) {
    const spec = SHOTS[key];
    const aiCtrl = this.ai[p.side];
    const aiLevel = aiCtrl.level;
    const isAiNetPro = !this.isHuman(p) && (key === 'net' || key === 'netCross') &&
      (aiLevel === 'hard' || aiLevel === 'normal');
    const isAiSmashIn = !this.isHuman(p) && (key === 'smash' || key === 'kill') &&
      (aiLevel === 'hard' || aiLevel === 'normal') &&
      !aiCtrl.stretched && (p.stamina ?? 100) > 50 &&
      Math.abs(tx) <= PH.SINGLES_HALF_W && Math.abs(tz) <= PH.HALF_L;
    const jitScale = isAiNetPro ? (aiLevel === 'hard' ? 0.35 : 0.65)
      : isAiSmashIn ? (aiLevel === 'hard' ? 0.42 : 0.68)
        : 1.0;
    const jitterX = randn() * sigma * 0.42 * jitScale;
    const jitterZ = randn() * sigma * 0.58 * jitScale;
    let aimX = clamp(tx + jitterX, -3.2, 3.2);
    if (isAiNetPro && Math.abs(tx) <= PH.SINGLES_HALF_W) {
      aimX = clamp(aimX, -PH.SINGLES_HALF_W + 0.08, PH.SINGLES_HALF_W - 0.08);
    } else if (isAiSmashIn) {
      aimX = clamp(aimX, -PH.SINGLES_HALF_W + 0.10, PH.SINGLES_HALF_W - 0.10);
    }
    const minNetZ = isAiNetPro ? 0.68 : 0.52;
    let aimZ = p.side === 0 ? clamp(tz + jitterZ, -7.25, -minNetZ) : clamp(tz + jitterZ, minNetZ, 7.25);
    if (isAiSmashIn) {
      aimZ = p.side === 0 ? clamp(aimZ, -PH.HALF_L + 0.25, -minNetZ) : clamp(aimZ, minNetZ, PH.HALF_L - 0.25);
    }
    this.lastLaunchAim = { x: aimX, z: aimZ };

    const qPower = clamp(q * (p.powerMul || 1.0), 0.25, 1.15);
    const sol = solveShot3D(x0, y0, z0, aimX, aimZ, spec, this.wearMul, qPower, jump, charge);
    const err = 1 - q;
    let sc = 1 + randn() * err * (isAiNetPro ? (aiLevel === 'hard' ? 0.004 : 0.010) : isAiSmashIn ? (aiLevel === 'hard' ? 0.006 : 0.012) : 0.02);
    if (isAiNetPro && sol.clear < 0.08) sc = Math.max(0.996, sc);
    const vx = sol.vx * sc;
    const vy = sol.vy * sc;
    const vz = sol.vz * sc;

    const lSpd0 = Math.hypot(vx, vy, vz) || 1;
    let ox0 = -(vx / lSpd0) * 0.62 + 0.32;
    let oy0 = -(vy / lSpd0) * 0.45 + 0.48;
    let oz0 = -(vz / lSpd0) * 0.62;
    const om0 = Math.hypot(ox0, oy0, oz0) || 1;
    ox0 /= om0; oy0 /= om0; oz0 /= om0;
    Object.assign(this.shuttle, {
      x: x0, y: y0, z: z0,
      vx, vy, vz,
      ox: ox0, oy: oy0, oz: oz0,
      flipT: 0.115,
      inFlight: true, held: false, dropping: false, netted: false, cord: false, landed: false,
    });
    const prevWear = this.shuttleWear;
    this.shuttleWear = Math.max(15, this.shuttleWear - (spec.wear || 0.8));
    this.lastHitter = p;
    this.rally++;
    this.lastShot = key;
    this.recomputePath();
    this.other(p).triggerSplitStep();
    this.ai.forEach((a) => a.onHit(a.p === p, this));
    if (Math.floor(prevWear) !== Math.floor(this.shuttleWear)) {
      this.ui.onShuttle && this.ui.onShuttle(this, false, 'wear');
    }
    return Math.hypot(vx, vy, vz);
  }

  recomputePath() {
    const s = this.shuttle;
    const r = simulate3D(s.x, s.y, s.z, s.vx, s.vy, s.vz, this.wearMul, 7, true);
    r.t0 = this.time;
    this.path = r;
  }

  orient(dt, vx, vy, vz) {
    const m = Math.hypot(vx, vy, vz);
    if (m < 0.02) return;
    const tx = vx / m, ty = vy / m, tz = vz / m;
    const s = this.shuttle;
    if (s.flipT > 0) {
      s.flipT = Math.max(0, s.flipT - dt);
      const u = 1 - s.flipT / 0.115;
      const k = Math.min(1, dt * (28 + u * 18));
      const wob = Math.sin(u * Math.PI * 3.0) * (1 - u) * 0.24;
      s.ox = lerp(s.ox, tx - tz * wob, k);
      s.oy = lerp(s.oy, ty + (1 - u) * 0.18, k);
      s.oz = lerp(s.oz, tz + tx * wob, k);
    } else {
      const k = Math.min(1, dt * 16);
      s.ox = lerp(s.ox, tx, k);
      s.oy = lerp(s.oy, ty, k);
      s.oz = lerp(s.oz, tz, k);
    }
    const om = Math.hypot(s.ox, s.oy, s.oz) || 1;
    s.ox /= om; s.oy /= om; s.oz /= om;
  }

  updateShuttle(dt) {
    const s = this.shuttle;
    if (s.held) { this.attachShuttle(); return; }
    if (s.dropping) { s.vy -= PH.G * dt; s.y = Math.max(0.5, s.y + s.vy * dt); return; }
    if (!s.inFlight) return;

    const px = s.x, py = s.y, pz = s.z;
    stepShuttle3D(s, dt, this.wearMul);

    if (!s.netted && pz !== s.z && pz * s.z <= 0) {
      const fr = (0 - pz) / (s.z - pz);
      const xc = px + (s.x - px) * fr;
      const yc = py + (s.y - py) * fr;
      const nh = netHeightAt(xc);
      if (Math.abs(xc) <= PH.HALF_W + 0.08 && yc < nh && yc > 0) {
        if (yc > nh - 0.05 && !s.cord) {
          s.cord = true;
          s.vx *= 0.35;
          s.vz *= 0.32;
          s.vy = Math.abs(s.vy) * 0.25 + 0.65;
          s.y = nh + 0.02;
          this.rallyNetCord = true;
          this.rallyPeakIdx = this.replayFrames.length;
          this.sfx('net');
          if (!this.demo) {
            this.sfx('crowd_gasp', 0.95);
            this.triggerCrowd('gasp', 0.82, 1.5);
          }
          this.fx.netWobble = 1.0;
          this.fx.netHitX = xc;
          this.fx.texts.push({ x: xc, y: 2.15, z: 0, str: 'Chạm mép lưới!', color: '#e2e8f0', life: 0.9, max: 0.9 });
          this.recomputePath();
          this.ai.forEach((a) => { if (a.p !== this.lastHitter) a.onReplan(); });
        } else {
          s.netted = true;
          s.z = pz;
          s.vz = -s.vz * 0.14;
          s.vx *= 0.25;
          s.vy *= 0.22;
          this.sfx('net');
          this.fx.netWobble = 1.35;
          this.fx.netHitX = xc;
        }
      }
    }
    this.orient(dt, s.vx, s.vy, s.vz);
    if (s.y <= 0) {
      s.y = 0;
      this.onLand();
    }
  }

  onLand() {
    const s = this.shuttle;
    s.inFlight = false;
    s.landed = true;
    s.vx = 0; s.vy = 0; s.vz = 0;
    this.shuttleWear = Math.max(15, this.shuttleWear - 0.45);
    this.sfx('land');

    const hitter = this.lastHitter;
    if (!hitter) return;
    const x = s.x;
    const z = s.z;
    if (this.training.active) {
      const tr = this.training;
      tr.attempts++;
      const t = tr.target;
      let ok = false;
      if (hitter.side === 0 && !s.netted && z < 0) {
        if (tr.drillId === 'serve') {
          const box = checkServeBox(x, z, 0, this.serverScoreSnapshot || 0);
          ok = box === 'in' && this.serveHeight <= PH.SERVE_LIMIT;
        } else if (tr.drillId === 'defense' || tr.drillId === 'drive') {
          ok = isInSingles(x, z);
        } else if (t) {
          const distT = Math.hypot(x - t.x, z - t.z);
          ok = isInSingles(x, z) && distT <= (t.r + 0.55);
        } else {
          ok = isInSingles(x, z);
        }
      }
      if (ok) {
        tr.hits++;
        tr.streak++;
        tr.bestStreak = Math.max(tr.bestStreak, tr.streak);
        if (tr.drillId === 'trick') {
          tr.lastMsg = tr.lastTrickMatched
            ? `Hoàn hảo! Đúng Trick Shot ${tr.trickPrompt?.label || ''}`
            : 'Trúng đích! Thử bấm đúng combo 2 nút được gợi ý';
        } else {
          tr.lastMsg = tr.drillId === 'serve' ? 'Giao cầu hợp lệ chuẩn BWF!' : 'Chuẩn mục tiêu!';
        }
        this.sfx('cheer', 0.75);
        this.triggerCrowd('cheer', 0.68, 1.4);
        this.fx.texts.push({ x, y: 1.4, z, str: tr.lastTrickMatched ? '🎭 TRICK SHOT CHUẨN!' : '🎯 CHUẨN MỤC TIÊU!', color: tr.lastTrickMatched ? '#e879f9' : '#4ade80', life: 1.0, max: 1.0 });
      } else {
        tr.streak = 0;
        tr.lastMsg = hitter.side !== 0 ? 'Chưa chạm cầu — cố gắng đón sớm hơn!' : (s.netted ? 'Cầu chạm lưới' : 'Lệch mục tiêu — thử căn hướng lại!');
        this.fx.texts.push({ x, y: 1.3, z, str: hitter.side !== 0 ? 'Lỡ cầu' : 'Chưa trúng vùng', color: '#facc15', life: 0.9, max: 0.9 });
      }
      this.fx.marks.push({ x, z, ok, life: 1.2 });
      this.state = 'point';
      tr.feedTimer = 1.05;
      tr.waitingReturn = false;
      this.ui.onTraining && this.ui.onTraining(this, ok ? 'hit' : 'miss');
      return;
    }
    const opp = this.other(hitter);
    const dist = closestBoundaryDist(x, z, this.isServeShot, hitter.side, this.serverScoreSnapshot || 0);

    let trueWinner, trueReason;
    if (s.netted || (hitter.side === 0 ? z > 0 : z < 0)) {
      trueWinner = opp;
      trueReason = 'net';
    } else if (this.isServeShot) {
      const box = checkServeBox(x, z, hitter.side, this.serverScoreSnapshot || 0);
      if (box === 'in') { trueWinner = hitter; trueReason = 'in'; }
      else { trueWinner = opp; trueReason = box; }
    } else if (isInSingles(x, z)) {
      trueWinner = hitter;
      trueReason = 'in';
    } else {
      trueWinner = opp;
      trueReason = 'out';
    }

    let calledWinner = trueWinner;
    let calledReason = trueReason;
    const canIRS = !this.demo && !this.online.active && trueReason !== 'net' && dist <= 0.36;
    if (canIRS && this.irs[0] > 0 && trueWinner.side === 0 && dist <= 0.14 && Math.random() < 0.38) {
      calledWinner = this.players[1];
      calledReason = trueReason === 'in' ? 'out' : 'in';
    }

    this.lastCall = {
      x, z, dist,
      trueWinner, trueReason,
      calledWinner, calledReason,
      overturned: calledWinner !== trueWinner,
      prevScore: [...this.score],
      prevServer: this.server,
    };

    this.endRally(calledWinner, calledReason, x, z, canIRS && calledWinner.side === 1 && this.irs[0] > 0, dist);
  }

  endRally(winner, reason, x, z, offerIRS, dist = 1) {
    if (this.state !== 'rally') return;
    this.state = 'point';
    this.pointTimer = offerIRS ? 3.5 : 1.75;
    this.canChallenge = !!offerIRS;
    this.challengeTimer = offerIRS ? 3.2 : 0;

    this.lastRallyFrames = this.replayFrames.slice();
    const hitter = this.lastHitter;
    const wasClutch = this.isClutchScore(this.score[0], this.score[1]);
    this.score[winner.side]++;
    if (reason === 'in') this.stats[winner.side].winners++;
    else if (hitter) this.stats[hitter.side].errors++;
    this.longest = Math.max(this.longest, this.rally);
    this.fx.marks.push({ x, z, ok: reason === 'in', life: offerIRS ? 4.0 : 2.1 });
    this.server = winner;

    const { gameWon, matchWon } = this.checkWin(winner);
    if (!this.demo && !this.online.active && !matchWon) {
      if (this.rally >= 6 || this.rallyEffort >= 16) this.sweatCounter++;
      if (this.sweatCounter >= 2 || this.rally >= 11 || this.rallyEffort >= 28) {
        this.pendingMop = true;
        this.sweatCounter = 0;
      }
    }
    const clip = this.evaluateHighlight(winner, reason, gameWon, matchWon, dist);

    if (gameWon) this.pointTimer = offerIRS ? 3.8 : 2.4;
    // Mini Hawk-Eye cho các pha cầu sát biên (<= 14cm) không bật IRS toàn màn hình
    if (!this.demo && !this.online.active && !offerIRS && reason !== 'net' && dist <= 0.14) {
      const isInCall = reason === 'in';
      this.fx.miniHawk = { x, z, isIn: isInCall, dist, t: 0, dur: 1.35 };
      this.pointTimer = Math.max(this.pointTimer, 1.85);
      this.fx.texts.push({
        x, y: 0.92, z,
        str: isInCall ? 'HAWK-EYE: IN' : 'HAWK-EYE: OUT',
        color: isInCall ? '#4ade80' : '#f87171',
        life: 1.35, max: 1.35,
      });
    }
    if (matchWon && !this.demo && !this.online.active && !this.training.active && !offerIRS && this.lastRallyFrames.length >= 12) {
      const mpFrames = clip ? clip.frames : this.lastRallyFrames.slice(-180);
      const mpPeak = clip ? clip.peakIdx : Math.max(0, mpFrames.length - 18);
      this.pendingAutoHighlight = {
        id: clip ? clip.id : this.nextHighlightId++,
        badge: 'MATCH POINT · 0.35x',
        title: 'Pha ghi điểm quyết định!',
        subtitle: `Ván ${this.gameNo} · ${this.score[0]}–${this.score[1]}`,
        rating: Math.max(96, clip ? clip.rating : 96),
        score: [...this.score],
        gameNo: this.gameNo,
        rally: this.rally,
        maxKmh: this.rallyMaxKmh,
        winnerName: winner.name,
        winnerSide: winner.side,
        frames: mpFrames,
        peakIdx: clamp(mpPeak, 0, Math.max(0, mpFrames.length - 1)),
        isMatchPoint: true,
      };
      this.autoHighlightTimer = 1.05;
      this.pointTimer = Math.max(this.pointTimer, 2.2);
    } else if (!this.demo && this.settings.autoHighlight && !offerIRS && !matchWon && clip && clip.rating >= 62 && (!this.online.active || this.online.isHost)) {
      this.pendingAutoHighlight = clip;
      this.autoHighlightTimer = gameWon ? 1.45 : 1.05;
      this.pointTimer = Math.max(this.pointTimer, 2.2);
    }

    let crowdTier = 'point';
    if (matchWon) crowdTier = 'roar_match';
    else if (gameWon) crowdTier = 'roar_game';
    else if (wasClutch || (clip && clip.rating >= 72)) crowdTier = 'roar';
    else if (clip && clip.rating >= 46) crowdTier = 'cheer';
    else if (reason === 'in') crowdTier = 'base';

    if (!this.demo) {
      if (crowdTier === 'roar_match') { this.sfx('crowd_roar', 1.35); this.triggerCrowd('roar', 1.0, 3.8); }
      else if (crowdTier === 'roar_game') { this.sfx('crowd_roar', 1.15); this.triggerCrowd('roar', 1.0, 3.5); }
      else if (crowdTier === 'roar') { this.sfx('crowd_roar', 1.0); this.triggerCrowd('roar', 1.0, 3.5); }
      else if (crowdTier === 'cheer') { this.sfx('crowd_cheer', 1.0); this.triggerCrowd('cheer', 0.88, 2.4); }
      else if (crowdTier === 'base') { this.sfx('cheer', 0.85); this.triggerCrowd('cheer', 0.68, 1.7); }
      else this.sfx('point');
    } else {
      this.sfx('point');
    }
    this.ui.onPoint && this.ui.onPoint(this, winner, reason, gameWon, matchWon);
    this.ui.onScore && this.ui.onScore(this);
    if (this.online.active && this.online.isHost) {
      this.ui.onNetEvent && this.ui.onNetEvent('point', {
        winnerSide: winner.side, reason, x, z, gameWon, matchWon, crowdTier,
        score: [...this.score], games: [...this.games], stats: this.stats, longest: this.longest,
      });
    }
  }

  checkWin(winner) {
    const T = this.settings.points;
    const cap = T === 21 ? 30 : 15;
    const a = this.score[winner.side];
    const b = this.score[1 - winner.side];
    const gameWon = (a >= T && a - b >= 2) || a >= cap;
    let matchWon = false;
    if (gameWon) {
      this.pendingWinner = winner;
      const need = this.demo ? 1 : Math.ceil(this.settings.games / 2);
      if (this.games[winner.side] + 1 >= need) matchWon = true;
    }
    return { gameWon, matchWon };
  }

  requestIRS() {
    if (!this.canChallenge || this.irsActive || this.irs[0] <= 0 || !this.lastCall) return false;
    this.canChallenge = false;
    this.pendingAutoHighlight = null;
    this.irsActive = true;
    this.irsTimer = 2.6;
    this.sfx('hawk');
    this.ui.onIRS && this.ui.onIRS(this, 'start', this.lastCall);
    return true;
  }

  resolveIRS() {
    this.irsActive = false;
    const c = this.lastCall;
    if (!c) return;
    if (c.overturned) {
      this.score = [...c.prevScore];
      this.score[c.trueWinner.side]++;
      this.server = c.trueWinner;
      this.fx.marks.push({ x: c.x, z: c.z, ok: c.trueReason === 'in', life: 2.2 });
      this.sfx('crowd_roar', 1.1);
      this.triggerCrowd('roar', 1.0, 2.8);
      this.ui.onIRS && this.ui.onIRS(this, 'overturn', c);
    } else {
      this.irs[0] = Math.max(0, this.irs[0] - 1);
      this.ui.onIRS && this.ui.onIRS(this, 'upheld', c);
    }
    this.pointTimer = 1.4;
    this.ui.onScore && this.ui.onScore(this);
  }

  nextPoint() {
    const T = this.settings.points;
    const cap = T === 21 ? 30 : 15;
    const w = this.server;
    const a = this.score[w.side];
    const b = this.score[1 - w.side];
    const gameWon = (a >= T && a - b >= 2) || a >= cap;
    if (gameWon) {
      this.games[w.side]++;
      this.gameScores.push([...this.score]);
      const need = this.demo ? 1 : Math.ceil(this.settings.games / 2);
      this.sfx('whistle');
      if (this.games[w.side] >= need) {
        this.matchOver = true;
        this.matchWinner = w;
        if (this.demo) this.newMatch(true);
        else {
          const localSide = this.online.active ? this.online.localSide : 0;
          const youWon = w.side === localSide;
          const winMap = { beginner: 250, easy: 350, normal: 500, hard: 750 };
          const reward = youWon ? (this.online.active ? 600 : (winMap[this.settings.diff] || 350)) : 150;
          this.lastMatchReward = reward;
          this.settings.coins = (Number.isFinite(this.settings.coins) ? this.settings.coins : STARTER_COINS) + reward;
          if (!this.online.active && !this.training.active) {
            this.pendingMatchOver = true;
            this.startCutscene('postmatch', { winnerSide: w.side });
          } else {
            this.state = 'over';
            this.ui.onMatchOver && this.ui.onMatchOver(this);
            if (this.online.active && this.online.isHost) {
              this.ui.onNetEvent && this.ui.onNetEvent('match_over', {
                winnerSide: w.side, gameScores: this.gameScores, stats: this.stats, longest: this.longest,
              });
            }
          }
        }
        return;
      }
      this.score = [0, 0];
      this.irs = [2, 2];
      this.gameNo++;
      this.intervalUsed = false;
      this.players[0].stamina = 100;
      this.players[1].stamina = 100;
      this.setupServe();
      this.openInterval('between_games');
      return;
    }
    this.setupServe();
    const halfPt = T === 21 ? 11 : 6;
    if (!this.demo && !this.online.active && !this.training.active &&
      this.settings.games === 1 && !this.intervalUsed &&
      Math.max(this.score[0], this.score[1]) >= halfPt) {
      this.openInterval('midgame');
    }
  }

  openInterval(reason = 'midgame') {
    if (this.demo || this.online.active || this.training.active || this.intervalActive) return false;
    this.intervalActive = true;
    this.intervalReason = reason;
    if (reason === 'midgame') this.intervalUsed = true;
    this.cutscene = null;
    this.paused = true;
    if (reason === 'between_games') {
      this.players[0].stamina = 100;
      this.players[1].stamina = 100;
    } else {
      this.players[0].recoverBetweenPoints(18);
      this.players[1].recoverBetweenPoints(18);
    }
    this.ui.onCutscene && this.ui.onCutscene(this, null);
    this.ui.onInterval && this.ui.onInterval(this, true, reason);
    return true;
  }

  resumeFromInterval() {
    if (!this.intervalActive) return false;
    this.intervalActive = false;
    this.intervalReason = '';
    this.paused = false;
    this.ui.onInterval && this.ui.onInterval(this, false, '');
    return true;
  }

  swapRacketMidMatch(racketId) {
    const ok = this.equipEquipment('racket', racketId);
    if (!ok) return false;
    this.ui.onGearSwap && this.ui.onGearSwap(this, racketId);
    return true;
  }

  isGamePoint(side) {
    const T = this.settings.points;
    const cap = T === 21 ? 30 : 15;
    const a = this.score[side] + 1;
    const b = this.score[1 - side];
    return (a >= T && a - b >= 2) || a >= cap;
  }

  isClutchScore(scoreA, scoreB) {
    const T = this.settings.points;
    return Math.max(scoreA, scoreB) >= T - 1 || (scoreA >= T - 2 && scoreB >= T - 2);
  }

  // ---------------- Đồng bộ mạng Online ----------------
  getNetState() {
    const serP = (p) => ({
      x: +p.x.toFixed(3), y: +p.y.toFixed(3), z: +p.z.toFixed(3),
      vx: +p.vx.toFixed(2), vy: +p.vy.toFixed(2), vz: +p.vz.toFixed(2),
      st: Math.round(p.stamina),
      g: +p.gait.toFixed(2),
      l: +p.lunge.toFixed(2),
      fl: +p.facingLean.toFixed(2),
      og: p.onGround ? 1 : 0,
      sw: p.swing ? {
        fam: p.swing.fam, t: +p.swing.t.toFixed(3), tc: +p.swing.tc.toFixed(3), sideSign: p.swing.sideSign,
        ay: +(p.swing.aimYaw || 0).toFixed(2), sk: p.swing.shotKey || '', jk: p.swing.jumpKind || 'scissor',
        ct: p.swing.contact && Number.isFinite(p.swing.contact.x)
          ? [+p.swing.contact.x.toFixed(2), +p.swing.contact.y.toFixed(2), +p.swing.contact.z.toFixed(2)]
          : null,
        ld: p.swing.launchDir && Number.isFinite(p.swing.launchDir.x)
          ? [+p.swing.launchDir.x.toFixed(2), +p.swing.launchDir.y.toFixed(2), +p.swing.launchDir.z.toFixed(2)]
          : null,
      } : null,
    });
    const s = this.shuttle;
    return {
      t: +this.time.toFixed(3),
      st: this.state,
      srv: this.server.side,
      sving: this.serving ? 1 : 0,
      r: this.rally,
      ls: this.lastShot || '',
      lh: this.lastHitter ? this.lastHitter.side : -1,
      sc: [...this.score],
      gm: [...this.games],
      gn: this.gameNo,
      w: +this.shuttleWear.toFixed(1),
      sl: this.shuttlesLeft,
      sh: +this.serveHeight.toFixed(3),
      p: [serP(this.players[0]), serP(this.players[1])],
      b: {
        x: +s.x.toFixed(3), y: +s.y.toFixed(3), z: +s.z.toFixed(3),
        vx: +s.vx.toFixed(2), vy: +s.vy.toFixed(2), vz: +s.vz.toFixed(2),
        ox: +s.ox.toFixed(2), oy: +s.oy.toFixed(2), oz: +s.oz.toFixed(2),
        f: s.inFlight ? 1 : 0, h: s.held ? 1 : 0, d: s.dropping ? 1 : 0, n: s.netted ? 1 : 0,
      },
      lp: this.path ? { lx: +this.path.landX.toFixed(2), lz: +this.path.landZ.toFixed(2) } : null,
      nw: +this.fx.netWobble.toFixed(2),
      nx: +(this.fx.netHitX || 0).toFixed(2),
      as: this.online.assist ? [this.online.assist[0] ? 1 : 0, this.online.assist[1] ? 1 : 0] : [0, 0],
    };
  }

  setOnlineAssist(side, enabled, fromRemote = false) {
    const idx = side === 1 ? 1 : 0;
    if (!Array.isArray(this.online.assist)) this.online.assist = [false, false];
    const flag = !!enabled;
    this.online.assist[idx] = flag;
    if (this.ui && typeof this.ui.onOnlineAssist === 'function') {
      this.ui.onOnlineAssist(this, idx, flag, fromRemote);
    }
    if (!fromRemote && this.online.active && this.ui && typeof this.ui.onNetEvent === 'function') {
      this.ui.onNetEvent('assist_sync', { side: idx, enabled: flag });
    }
    return true;
  }

  applyNetState(snap) {
    if (!snap || !this.online.active || this.online.isHost) return;
    const prevState = this.state;
    const prevRally = this.rally;
    const prevScore = `${this.score[0]}-${this.score[1]}-${this.gameNo}`;
    const prevWear = Math.round(this.shuttleWear);
    const halfRtt = clamp((this.online.pingMs || 0) / 2000, 0, 0.12);
    this.online.lastSnapAt = this.time;

    this.state = snap.st;
    this.server = this.players[snap.srv] || this.players[0];
    this.serving = !!snap.sving;
    this.rally = snap.r || 0;
    this.lastShot = snap.ls || '';
    this.lastHitter = snap.lh >= 0 ? this.players[snap.lh] : null;
    if (Array.isArray(snap.sc)) this.score = snap.sc;
    if (Array.isArray(snap.gm)) this.games = snap.gm;
    if (typeof snap.gn === 'number') this.gameNo = snap.gn;
    if (typeof snap.w === 'number') this.shuttleWear = snap.w;
    if (typeof snap.sl === 'number') this.shuttlesLeft = snap.sl;
    if (typeof snap.sh === 'number') this.serveHeight = snap.sh;
    if (typeof snap.nw === 'number') this.fx.netWobble = Math.max(this.fx.netWobble, snap.nw);
    if (typeof snap.nx === 'number' && snap.nw > 0.05) this.fx.netHitX = snap.nx;
    if (Array.isArray(snap.as) && snap.as.length >= 2) {
      const nextA = [!!snap.as[0], !!snap.as[1]];
      if (!Array.isArray(this.online.assist)) this.online.assist = [false, false];
      if (nextA[0] !== this.online.assist[0]) this.setOnlineAssist(0, nextA[0], true);
      if (nextA[1] !== this.online.assist[1]) this.setOnlineAssist(1, nextA[1], true);
    }

    const vecFromArr = (a) => (Array.isArray(a) && a.length === 3 && a.every(Number.isFinite) ? { x: a[0], y: a[1], z: a[2] } : null);
    const isTransition = snap.st !== prevState || snap.st === 'serve' || snap.st === 'point';

    // Host (players[0]): lưu mục tiêu để nội suy mượt trong update(dt)
    const sp0 = snap.p && snap.p[0];
    const p0 = this.players[0];
    if (sp0 && p0) {
      p0.stamina = sp0.st;
      const tgtX = clamp(sp0.x + sp0.vx * halfRtt * 0.5, p0.minX, p0.maxX);
      const tgtZ = clamp(sp0.z + sp0.vz * halfRtt * 0.5, p0.minZ, p0.maxZ);
      this.online.remoteTarget = {
        x: tgtX, y: sp0.y, z: tgtZ,
        vx: sp0.vx, vy: sp0.vy, vz: sp0.vz,
        gait: sp0.g, lunge: sp0.l, facingLean: sp0.fl, onGround: !!sp0.og,
      };
      if (isTransition || Math.hypot(p0.x - tgtX, p0.z - tgtZ) > 1.8) {
        p0.x = tgtX; p0.y = sp0.y; p0.z = tgtZ;
        p0.vx = sp0.vx; p0.vy = sp0.vy; p0.vz = sp0.vz;
        p0.gait = sp0.g; p0.lunge = sp0.l; p0.facingLean = sp0.fl; p0.onGround = !!sp0.og;
      }
      p0.swing = sp0.sw ? {
        fam: sp0.sw.fam, t: sp0.sw.t, tc: sp0.sw.tc, sideSign: sp0.sw.sideSign,
        aimYaw: Number.isFinite(sp0.sw.ay) ? sp0.sw.ay : 0,
        shotKey: sp0.sw.sk || '',
        jumpKind: sp0.sw.jk || 'scissor',
        contact: vecFromArr(sp0.sw.ct),
        launchDir: vecFromArr(sp0.sw.ld),
        lungeTarget: sp0.sw.fam === 'under' ? 0.55 : 0,
      } : null;
    }

    // Guest cục bộ (players[1]): hòa trộn nhẹ với dự đoán client (reconciliation mượt)
    const sp1 = snap.p && snap.p[1];
    const p1 = this.players[1];
    if (sp1 && p1) {
      p1.stamina = sp1.st;
      if (!Number.isFinite(p1.lunge)) p1.lunge = sp1.l || 0;
      const sx = clamp(sp1.x + sp1.vx * halfRtt, p1.minX, p1.maxX);
      const sz = clamp(sp1.z + sp1.vz * halfRtt, p1.minZ, p1.maxZ);
      const err = Math.hypot(p1.x - sx, p1.z - sz);
      if (isTransition || err >= 1.35) {
        p1.x = sx; p1.y = sp1.y; p1.z = sz;
        p1.vx = sp1.vx; p1.vy = sp1.vy; p1.vz = sp1.vz;
        p1.gait = sp1.g; p1.lunge = sp1.l; p1.facingLean = sp1.fl; p1.onGround = !!sp1.og;
      } else if (err > 0.04) {
        p1.x = lerp(p1.x, sx, 0.16);
        p1.z = lerp(p1.z, sz, 0.16);
        p1.y = lerp(p1.y, sp1.y, 0.25);
      }
      if (sp1.sw || this.time >= (this.online.localSwingLockUntil || 0)) {
        if (sp1.sw) {
          p1.swing = {
            fam: sp1.sw.fam, t: sp1.sw.t, tc: sp1.sw.tc, sideSign: sp1.sw.sideSign,
            aimYaw: Number.isFinite(sp1.sw.ay) ? sp1.sw.ay : 0,
            shotKey: sp1.sw.sk || '',
            jumpKind: sp1.sw.jk || 'scissor',
            contact: vecFromArr(sp1.sw.ct),
            launchDir: vecFromArr(sp1.sw.ld),
            lungeTarget: sp1.sw.fam === 'under' ? 0.55 : 0,
          };
        } else if (this.time >= (this.online.localSwingLockUntil || 0)) {
          p1.swing = null;
        }
      }
    }

    if (snap.b) {
      const b = snap.b;
      const shotChanged = this.rally !== prevRally;
      const s = this.shuttle;
      if (b.f && !b.n && !shotChanged && !isTransition && s.inFlight && !s.netted) {
        const sim = { x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz };
        let rem = Math.min(0.10, halfRtt);
        while (rem > 0.001) {
          const step = Math.min(rem, 1 / 90);
          stepShuttle3D(sim, step, this.wearMul);
          rem -= step;
        }
        const bErr = Math.hypot(s.x - sim.x, s.y - sim.y, s.z - sim.z);
        if (bErr < 0.85) {
          s.x = lerp(s.x, sim.x, 0.42);
          s.y = lerp(s.y, sim.y, 0.42);
          s.z = lerp(s.z, sim.z, 0.42);
          s.vx = lerp(s.vx, sim.vx, 0.55);
          s.vy = lerp(s.vy, sim.vy, 0.55);
          s.vz = lerp(s.vz, sim.vz, 0.55);
          s.ox = b.ox; s.oy = b.oy; s.oz = b.oz;
        } else {
          Object.assign(s, {
            x: sim.x, y: sim.y, z: sim.z,
            vx: sim.vx, vy: sim.vy, vz: sim.vz,
            ox: b.ox, oy: b.oy, oz: b.oz,
          });
        }
        s.inFlight = true; s.held = !!b.h; s.dropping = !!b.d; s.netted = !!b.n;
      } else {
        Object.assign(s, {
          x: b.x, y: b.y, z: b.z,
          vx: b.vx, vy: b.vy, vz: b.vz,
          ox: b.ox, oy: b.oy, oz: b.oz,
          inFlight: !!b.f, held: !!b.h, dropping: !!b.d, netted: !!b.n,
        });
      }
    }
    this.path = snap.lp ? { landX: snap.lp.lx, landZ: snap.lp.lz } : null;

    const newScore = `${this.score[0]}-${this.score[1]}-${this.gameNo}`;
    if (newScore !== prevScore || this.rally !== prevRally) {
      this.ui.onScore && this.ui.onScore(this);
    }
    if (Math.round(this.shuttleWear) !== prevWear) {
      this.ui.onShuttle && this.ui.onShuttle(this, false, 'wear');
    }
  }

  applyNetEvent(event, data = {}) {
    if (!this.online.active) return;
    // Sự kiện đồng bộ 2 chiều (Highlight & Tạm dừng trận đấu)
    if (event === 'replay_req' && this.online.isHost) {
      if ((this.state === 'point' || this.state === 'serve') && !this.replaying && this.lastRallyFrames.length >= 10) {
        this.startReplay(null, { synced: true });
      }
      return;
    }
    if (event === 'replay_start' && !this.online.isHost) {
      if (this.lastRallyFrames.length >= 10) {
        const localClip = data.badge && data.badge !== 'XEM LẠI' ? {
          id: 0,
          badge: data.badge,
          title: data.title || 'Pha cầu hay',
          rating: data.rating || 70,
          peakIdx: clamp(data.peakIdx || Math.floor(this.lastRallyFrames.length * 0.5), 0, this.lastRallyFrames.length - 1),
          frames: this.lastRallyFrames.slice(),
        } : null;
        this.playClipInternal(localClip, !!data.auto, false, true);
      }
      return;
    }
    if (event === 'replay_skip') {
      if (this.replaying) this.stopReplay(true, data.natural ? '' : (data.by || 'Đối thủ'), !!data.natural);
      return;
    }
    if (event === 'pause_req' && this.online.isHost) {
      this.requestOnlinePause(1, data.byName || this.players[1]?.name || 'Đối thủ');
      return;
    }
    if (event === 'pause_start' && !this.online.isHost) {
      if (Array.isArray(data.pauseLeft)) this.online.pauseLeft = data.pauseLeft;
      this.online.pausedBy = data.side ?? 0;
      this.online.pausedByName = data.byName || this.players[0]?.name || 'Đối thủ';
      this.paused = true;
      this.ui.onOnlinePause && this.ui.onOnlinePause(this, true, this.online.pausedBy, this.online.pausedByName, [...this.online.pauseLeft]);
      return;
    }
    if (event === 'pause_resume') {
      this.paused = false;
      this.online.pausedBy = -1;
      this.online.pausedByName = '';
      this.ui.onOnlinePause && this.ui.onOnlinePause(this, false, data.side ?? 0, data.byName || 'Đối thủ', [...this.online.pauseLeft]);
      return;
    }
    if (event === 'assist_sync') {
      this.setOnlineAssist(data.side === 1 ? 1 : 0, !!data.enabled, true);
      return;
    }
    if (this.online.isHost) return;
    if (event === 'serve') {
      this.sfx('hit', 0.35);
      this.serveHeight = data.height || this.serveHeight;
      this.ui.onServe && this.ui.onServe(this, this.serveHeight);
      this.replayFrames = [];
      this.resetRallyStats();
      this.fx.trailReset++;
    } else if (event === 'shot') {
      const isSmash = data.key === 'smash' || data.key === 'kill';
      if (isSmash) {
        this.sfx('smash');
        if (data.jump || data.kmh >= 235) this.triggerCrowd('gasp', 0.85, 1.5);
        this.fx.shake = Math.max(this.fx.shake, data.jump ? 0.95 : 0.65);
        this.fx.rings.push({ x: data.x, y: data.y, z: data.z, r: 0.14, life: 0.45, max: 0.45, color: '#fde68a' });
        this.fx.texts.push({ x: data.x, y: data.y + 0.5, z: data.z, str: `${data.jump ? 'NHẢY ĐẬP ' : ''}${data.kmh} km/h`, color: '#fb923c', life: 1.0, max: 1.0 });
        if (data.kmh > this.rallyMaxKmh) {
          this.rallyMaxKmh = data.kmh;
          this.rallyJumpSmash = !!data.jump;
          this.rallyPeakIdx = this.replayFrames.length;
        }
      } else if (data.key === 'netCross') {
        this.sfx('soft', 0.45);
        this.fx.texts.push({ x: data.x, y: data.y + 0.42, z: data.z, str: 'Kéo lưới!', color: '#5eead4', life: 0.85, max: 0.85 });
      } else if (data.key === 'drive') {
        this.sfx('hit', 0.85);
        this.fx.texts.push({ x: data.x, y: data.y + 0.42, z: data.z, str: `Tạt cầu ${data.kmh} km/h`, color: '#38bdf8', life: 0.85, max: 0.85 });
      } else {
        this.sfx(data.key === 'clear' || data.key === 'lift' ? 'hit' : 'soft', 0.55);
      }
      this.ui.onShot && this.ui.onShot(this, this.players[data.side], data.key, data.speed);
    } else if (event === 'point') {
      this.lastRallyFrames = this.replayFrames.slice();
      if (data.score) this.score = data.score;
      if (data.games) this.games = data.games;
      if (data.stats) this.stats = data.stats;
      if (typeof data.longest === 'number') this.longest = data.longest;
      this.fx.marks.push({ x: data.x || 0, z: data.z || 0, ok: data.reason === 'in', life: 2.1 });
      const winner = this.players[data.winnerSide] || this.players[0];
      this.evaluateHighlight(winner, data.reason, data.gameWon, data.matchWon, 1);
      const tier = data.crowdTier;
      if (tier === 'roar_match' || data.matchWon) { this.sfx('crowd_roar', 1.35); this.triggerCrowd('roar', 1.0, 3.8); }
      else if (tier === 'roar_game' || data.gameWon) { this.sfx('crowd_roar', 1.15); this.triggerCrowd('roar', 1.0, 3.5); }
      else if (tier === 'roar') { this.sfx('crowd_roar', 1.0); this.triggerCrowd('roar', 1.0, 3.5); }
      else if (tier === 'cheer') { this.sfx('crowd_cheer', 1.0); this.triggerCrowd('cheer', 0.88, 2.4); }
      else if (tier === 'base' || data.reason === 'in') { this.sfx('cheer', 0.85); this.triggerCrowd('cheer', 0.68, 1.7); }
      else this.sfx('point');
      this.ui.onPoint && this.ui.onPoint(this, winner, data.reason, data.gameWon, data.matchWon);
      this.ui.onScore && this.ui.onScore(this);
    } else if (event === 'shuttle') {
      this.shuttleWear = data.wear ?? 100;
      if (typeof data.shuttlesLeft === 'number') this.shuttlesLeft = data.shuttlesLeft;
      this.pendingShuttleRequest = false;
      this.ui.onShuttle && this.ui.onShuttle(this, !!data.changed, data.mode || 'requested');
    } else if (event === 'match_over') {
      this.state = 'over';
      this.matchOver = true;
      this.matchWinner = this.players[data.winnerSide] || this.players[0];
      this.gameScores = data.gameScores || this.gameScores;
      this.stats = data.stats || this.stats;
      this.longest = data.longest ?? this.longest;
      this.sfx('whistle');
      this.ui.onMatchOver && this.ui.onMatchOver(this);
    }
  }

  updateFx(dt) {
    const fx = this.fx;
    for (const r of fx.rings) { r.r += dt * 3.8; r.life -= dt; }
    fx.rings = fx.rings.filter((r) => r.life > 0);
    for (const m of fx.marks) m.life -= dt;
    fx.marks = fx.marks.filter((m) => m.life > 0);
    for (const t of fx.texts) { t.y += dt * 0.55; t.life -= dt; }
    fx.texts = fx.texts.filter((t) => t.life > 0);
    fx.shake = Math.max(0, fx.shake - dt * 3.2);
    fx.shakeX = fx.shakeX ? fx.shakeX * Math.max(0, 1 - dt * 7.5) : 0;
    fx.shakeZ = fx.shakeZ ? fx.shakeZ * Math.max(0, 1 - dt * 7.5) : 0;
    if (fx.miniHawk) {
      fx.miniHawk.t += dt;
      if (fx.miniHawk.t >= fx.miniHawk.dur) fx.miniHawk = null;
    }
    fx.netWobble = Math.max(0, fx.netWobble - dt * 2.5);
    this.updateCrowdFx(dt);
  }
}
