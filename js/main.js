'use strict';
import { PH, clamp } from './physics.js?v=50';
import { Game3D, SPEEDS, getContextualShots, TRAIN_DRILLS, TRAIN_DRILL_MAP, TRICK_SHOTS, TRICK_SHOT_MAP } from './game.js?v=50';
import { Renderer3D, ARENA_THEMES, QUALITY_PRESETS, normalizeQuality } from './render3d.js?v=50';
import { Sound } from './audio.js?v=50';
import { Commentary } from './commentary.js?v=50';
import { BOT_LIST, BOT_ROSTER, DIFF_TIERS } from './ai.js?v=50';
import { OnlineClient, defaultWsUrl, isStaticHost } from './net.js?v=50';
import {
  COUNTRIES,
  getCountryInfo,
  STAT_KEYS,
  STAT_MIN,
  STAT_MAX,
  STAT_BUDGET,
  STAT_META,
  STAT_PRESETS,
  stepCost,
  pointsRemaining,
  canIncrement,
  normalizeStats,
  computeEffectiveStats,
  findMatchingPreset,
  summarizeProfile,
  computeRealisticMetrics,
  renderRadarSVG,
} from './stats.js?v=50';
import {
  RACKETS,
  SHOES,
  BOT_LOADOUTS,
  STARTER_COINS,
  STARTER_OWNED_RACKETS,
  STARTER_OWNED_SHOES,
  getRacket,
  getShoe,
  hexIntToCss,
} from './equipment.js?v=50';
import {
  TOURNAMENT_MODES,
  TOURNAMENT_MODE_MAP,
  REGIONS,
  createTournament,
  getNextPlayerMatch,
  recordPlayerMatchResult,
  getTournamentSummary,
} from './tournament.js?v=50';
import {
  SHOT_CAT_META,
  analyzeOpponentStyle,
  renderShotMapSVG,
} from './analysis.js?v=50';
import {
  loadCareer,
  saveCareer,
  getRankTier,
  computeBwfRanking,
  BWF_TOP_N,
  BWF_WINDOW_WEEKS,
  TOURN_TIER_LABELS,
  getTournamentPlacePts,
  loadLocalBotRankings,
  saveLocalBotRankings,
  loadPendingBotTournaments,
  savePendingBotTournaments,
  applyTournamentBotResults,
  recordBotMatch,
  recordOnlineMatch,
  recordTournamentAward,
  buildGlobalLeaderboard,
  buildOnlineLeaderboard,
  exportCareerCode,
  importCareerCode,
} from './ranking.js?v=50';
import { LockerRoom3D, PodiumScene3D } from './locker3d.js?v=50';

/* ============================================================
   Smash Arena 27 — Controller tối ưu FPS (dirty-checked HUD)
   - 8 tay vợt Bot + 4 mức độ khó cân bằng thể lực
   - Kéo lưới (U), Tạt cầu (O), Thay cầu <90% (T) & tự thay <50%
   - Virtual joystick trên la bàn Ngắm (kéo chạm cho điện thoại/laptop)
   ============================================================ */
const $ = (id) => document.getElementById(id);
const STORAGE_KEY = 'smash_arena_27_settings_v3';

const REASON_LABELS = {
  in: 'Trong sân',
  out: 'Ra ngoài biên',
  net: 'Chạm lưới / Không qua',
  serveOut: 'Giao bóng ra ngoài',
  serveShort: 'Giao ngắn chưa tới vạch',
  serveFault: 'Giao sai ô chéo',
};

const CAM_LABELS = { broadcast: 'TV', action: 'Gần', side: 'Ngang' };
const CAM_ORDER = ['broadcast', 'action', 'side'];

const dom = {
  canvas: $('game'),
  fxCanvas: $('fxCanvas'),
  hud: $('hud'),
  menu: $('menu'),
  help: $('help'),
  helpBookStage: $('helpBookStage'),
  helpBookSpread: $('helpBookSpread'),
  helpBookCounter: $('helpBookCounter'),
  btnHelpPrev: $('btnHelpPrev'),
  btnHelpNext: $('btnHelpNext'),
  btnHelpBookRestart: $('btnHelpBookRestart'),
  pause: $('pause'),
  over: $('over'),
  highlightsModal: $('highlightsModal'),
  serveLabel: $('serveLabel'),
  sbGame: $('sbGame'),
  sbTag: $('sbTag'),
  onlinePill: $('onlinePill'),
  rowP0: $('rowP0'),
  rowP1: $('rowP1'),
  flag0: $('flag0'),
  flag1: $('flag1'),
  code0: $('code0'),
  code1: $('code1'),
  name0: $('name0'),
  name1: $('name1'),
  stamBar0: $('stamBar0'),
  stamBar1: $('stamBar1'),
  irs0: $('irs0'),
  irs1: $('irs1'),
  games0: $('games0'),
  games1: $('games1'),
  score0: $('score0'),
  score1: $('score1'),
  serveHeightVal: $('serveHeightVal'),
  broadcastCard: document.querySelector('.broadcast-card'),
  wearModel: $('wearModel'),
  wearPct: $('wearPct'),
  wearFill: $('wearFill'),
  btnChangeShuttle: $('btnChangeShuttle'),
  btnShuttleQuick: $('btnShuttleQuick'),
  quickWearPct: $('quickWearPct'),
  trainHud: $('trainHud'),
  selTrainDrillLive: $('selTrainDrillLive'),
  btnExitTrain: $('btnExitTrain'),
  trHits: $('trHits'),
  trStreak: $('trStreak'),
  trMaxKmh: $('trMaxKmh'),
  trLastCharge: $('trLastCharge'),
  trMsg: $('trMsg'),
  trTrickPrompt: $('trTrickPrompt'),
  trickPopBadge: $('trickPopBadge'),
  powerGauge: $('powerGauge'),
  powerGaugeLbl: $('powerGaugeLbl'),
  powerGaugePct: $('powerGaugePct'),
  powerGaugeFill: $('powerGaugeFill'),
  pauseNotice: $('pauseNotice'),
  rallyN: $('rallyN'),
  btnHighlights: $('btnHighlights'),
  hlCount: $('hlCount'),
  shotMapSvg: $('shotMapSvg'),
  shotAnalysisBox: $('shotAnalysisBox'),
  shotMapSideFilters: $('shotMapSideFilters'),
  shotMapTypeFilters: $('shotMapTypeFilters'),
  btnCloseHighlights: $('btnCloseHighlights'),
  btnCloseHighlights2: $('btnCloseHighlights2'),
  shotSpeedPill: $('shotSpeedPill'),
  sspType: $('sspType'),
  sspMax: $('sspMax'),
  sspVal: $('sspVal'),
  sspHitter: $('sspHitter'),
  btnReplay: $('btnReplay'),
  btnScout: $('btnScout'),
  btnCamera: $('btnCamera'),
  btnPause: $('btnPause'),
  scoutCard: $('scoutCard'),
  btnCloseScout: $('btnCloseScout'),
  scoutYouName: $('scoutYouName'),
  scoutOppName: $('scoutOppName'),
  scoutRadar: $('scoutRadar'),
  scoutArchetype: $('scoutArchetype'),
  scoutStrength: $('scoutStrength'),
  scoutWeakness: $('scoutWeakness'),
  btnOpenStats: $('btnOpenStats'),
  attrSummaryLine: $('attrSummaryLine'),
  statsModal: $('statsModal'),
  statsBudgetPill: $('statsBudgetPill'),
  statsRemain: $('statsRemain'),
  btnPresetPrev: $('btnPresetPrev'),
  btnPresetNext: $('btnPresetNext'),
  presetIndex: $('presetIndex'),
  presetName: $('presetName'),
  presetTag: $('presetTag'),
  statsRadar: $('statsRadar'),
  statsSummary: $('statsSummary'),
  statsMetrics: $('statsMetrics'),
  statsRows: $('statsRows'),
  btnStatsReset: $('btnStatsReset'),
  btnStatsSave: $('btnStatsSave'),
  aimRadar: $('aimRadar'),
  dirU: $('dirU'),
  dirD: $('dirD'),
  dirL: $('dirL'),
  dirR: $('dirR'),
  radarDot: $('radarDot'),
  btnJump: $('btnJump'),
  btnActAttack: $('btnActAttack'),
  icoAttack: $('icoAttack'),
  lblAttack: $('lblAttack'),
  btnActMid: $('btnActMid'),
  icoMid: $('icoMid'),
  lblMid: $('lblMid'),
  btnActSoft: $('btnActSoft'),
  icoSoft: $('icoSoft'),
  lblSoft: $('lblSoft'),
  btnServeMain: $('btnServeMain'),
  icoMain: $('icoMain'),
  mainBtnLabel: $('mainBtnLabel'),
  serveChargeArc: $('serveChargeArc'),
  bottomHint: $('bottomHint'),
  replayBanner: $('replayBanner'),
  replayBadge: $('replayBadge'),
  replaySpeed: $('replaySpeed'),
  replayTitle: $('replayTitle'),
  btnSkipReplay: $('btnSkipReplay'),
  cutsceneBanner: $('cutsceneBanner'),
  cutsceneIcon: $('cutsceneIcon'),
  cutsceneBadge: $('cutsceneBadge'),
  cutsceneSub: $('cutsceneSub'),
  btnSkipCutscene: $('btnSkipCutscene'),
  irsPrompt: $('irsPrompt'),
  irsOverlay: $('irsOverlay'),
  irsStatus: $('irsStatus'),
  irsSub: $('irsSub'),
  toast: $('toast'),
  menuViewHub: $('menuViewHub'),
  menuViewAI: $('menuViewAI'),
  menuViewTrain: $('menuViewTrain'),
  menuViewOnline: $('menuViewOnline'),
  menuViewSettings: $('menuViewSettings'),
  hubFlag: $('hubFlag'),
  hubName: $('hubName'),
  hubSub: $('hubSub'),
  btnHubProfileEdit: $('btnHubProfileEdit'),
  btnHubAI: $('btnHubAI'),
  btnHubTrain: $('btnHubTrain'),
  btnHubOnline: $('btnHubOnline'),
  btnHubSettings: $('btnHubSettings'),
  drillGrid: $('drillGrid'),
  btnStartTrain: $('btnStartTrain'),
  botGrid: $('botGrid'),
  inpName: $('inpName'),
  selCountry: $('selCountry'),
  myFlagPreview: $('myFlagPreview'),
  inpWsUrl: $('inpWsUrl'),
  netDot: $('netDot'),
  netStatus: $('netStatus'),
  netPing: $('netPing'),
  btnReconnect: $('btnReconnect'),
  onlineIdle: $('onlineIdle'),
  btnQuickMatch: $('btnQuickMatch'),
  btnCreateRoom: $('btnCreateRoom'),
  inpRoomCode: $('inpRoomCode'),
  btnJoinRoom: $('btnJoinRoom'),
  roomCodeBox: $('roomCodeBox'),
  roomBoxLabel: $('roomBoxLabel'),
  roomCodeText: $('roomCodeText'),
  btnCopyCode: $('btnCopyCode'),
  btnCancelRoom: $('btnCancelRoom'),
  onlineError: $('onlineError'),
  optAutoHL: $('optAutoHL'),
  optHint: $('optHint'),
  optAssist: $('optAssist'),
  optSound: $('optSound'),
  btnPlay: $('btnPlay'),
  btnHelp: $('btnHelp'),
  btnResume: $('btnResume'),
  btnPauseHighlights: $('btnPauseHighlights'),
  btnRestart: $('btnRestart'),
  btnPauseHelp: $('btnPauseHelp'),
  btnMenu: $('btnMenu'),
  btnAgain: $('btnAgain'),
  btnOverHighlights: $('btnOverHighlights'),
  btnOverMenu: $('btnOverMenu'),
  overIcon: $('overIcon'),
  overTitle: $('overTitle'),
  overScores: $('overScores'),
  overStats: $('overStats'),
  overReward: $('overReward'),
  introOverlay: $('introOverlay'),
  vsBanner: $('vsBanner'),
  vsFlag0: $('vsFlag0'),
  vsFlag1: $('vsFlag1'),
  vsCode0: $('vsCode0'),
  vsCode1: $('vsCode1'),
  vsName0: $('vsName0'),
  vsName1: $('vsName1'),
  vsGear0: $('vsGear0'),
  vsGear1: $('vsGear1'),
  hudGearPill: $('hudGearPill'),
  hgpRacketSw: $('hgpRacketSw'),
  hgpRacketName: $('hgpRacketName'),
  hgpShoeSw: $('hgpShoeSw'),
  hgpShoeName: $('hgpShoeName'),
  coinBalance: $('coinBalance'),
  hubRacketSw: $('hubRacketSw'),
  hubRacketName: $('hubRacketName'),
  hubShoeSw: $('hubShoeSw'),
  hubShoeName: $('hubShoeName'),
  menuViewShop: $('menuViewShop'),
  menuViewLoadout: $('menuViewLoadout'),
  shopGrid: $('shopGrid'),
  shopFilters: $('shopFilters'),
  shopBrandFilters: $('shopBrandFilters'),
  shopInspector: $('shopInspector'),
  botFilters: $('botFilters'),
  intervalModal: $('intervalModal'),
  intervalBadge: $('intervalBadge'),
  intervalTitle: $('intervalTitle'),
  intervalScore: $('intervalScore'),
  intervalSub: $('intervalSub'),
  intervalRackets: $('intervalRackets'),
  btnIntervalResume: $('btnIntervalResume'),
  aiPreviewCard: $('aiPreviewCard'),
  loadoutEquip: $('loadoutEquip'),
  loadoutOwnedRackets: $('loadoutOwnedRackets'),
  loadoutOwnedShoes: $('loadoutOwnedShoes'),
  loadoutRadar: $('loadoutRadar'),
  loadoutBars: $('loadoutBars'),
  btnLoadoutTune: $('btnLoadoutTune'),
  btnLoadoutToShop: $('btnLoadoutToShop'),
  fpsBadge: $('fpsBadge'),
  menuPanel: $('menuPanel'),
  btnHubTournament: $('btnHubTournament'),
  menuViewTournament: $('menuViewTournament'),
  tournCreate: $('tournCreate'),
  tournActive: $('tournActive'),
  inpTournName: $('inpTournName'),
  tournModeGrid: $('tournModeGrid'),
  tournDiff: $('tournDiff'),
  tournPoints: $('tournPoints'),
  tournGames: $('tournGames'),
  tournRegionWrap: $('tournRegionWrap'),
  tournRegion: $('tournRegion'),
  lockerCanvas: $('lockerCanvas'),
  lockerCamBar: $('lockerCamBar'),
  trophyVaultStrip: $('trophyVaultStrip'),
  trophyCount: $('trophyCount'),
  menuViewRanking: $('menuViewRanking'),
  rankingTabs: $('rankingTabs'),
  rankingHero: $('rankingHero'),
  rankingBody: $('rankingBody'),
  ceremonyModal: $('ceremonyModal'),
  ceremonyBadge: $('ceremonyBadge'),
  ceremonyTitle: $('ceremonyTitle'),
  ceremonySub: $('ceremonySub'),
  ceremonyPts: $('ceremonyPts'),
  ceremonyPtsSub: $('ceremonyPtsSub'),
  podiumCanvas: $('podiumCanvas'),
  ceremonyPodiumBadges: $('ceremonyPodiumBadges'),
  btnCeremonyVault: $('btnCeremonyVault'),
  btnCeremonyClose: $('btnCeremonyClose'),
  optOnlineAssist: $('optOnlineAssist'),
  onlineAssistBadge: $('onlineAssistBadge'),
  btnSyncRank: $('btnSyncRank'),
  rankSyncStatus: $('rankSyncStatus'),
  btnCreateTourn: $('btnCreateTourn'),
  btnNewTourn: $('btnNewTourn'),
  btnResetTourn: $('btnResetTourn'),
  tournHeader: $('tournHeader'),
  tournBoard: $('tournBoard'),
  btnPlayTournMatch: $('btnPlayTournMatch'),
  btnOverTournament: $('btnOverTournament'),
  setPreviewBox: $('setPreviewBox'),
  setTabControl: $('setTabControl'),
  setTabDisplay: $('setTabDisplay'),
  setTabAudio: $('setTabAudio'),
  setTabSystem: $('setTabSystem'),
  optReachZone: $('optReachZone'),
  optShowFps: $('optShowFps'),
  optCutscenes: $('optCutscenes'),
  optCrowdAudio: $('optCrowdAudio'),
  optCommentary: $('optCommentary'),
  optVibrate: $('optVibrate'),
  commTicker: $('commTicker'),
  commTickerText: $('commTickerText'),
  btnResetSettings: $('btnResetSettings'),
  actionCluster: document.querySelector('.action-cluster'),
};

const fxCtx = dom.fxCanvas.getContext('2d');
let lastScores = [0, 0];
let toastTimer = null;
let helpReturn = 'menu';
let hlReturn = 'play';
let serveHoldStart = 0;
let serveHolding = false;
let lastOnlineMatchMeta = null;
let netSendAcc = 0;
let game = null;
let joyActive = false;
let joyX = 0;
let joyY = 0;
let draftStats = { ...STAT_PRESETS[0].stats };
let presetCursor = 0;
let scoutTimer = null;
let heldShotSlot = null;
let lastSentMoveX = 0;
let lastSentMoveZ = 0;
let lastInputPushAt = 0;
let selectedDrillId = 'smash';
let shopTab = 'racket';
let shopFilter = 'all';
let shopBrand = 'all';
let botFilter = 'all';
let selectedShopId = null;
let introDone = false;
let introTimers = [];
let vsTimer = null;
const TOURN_STORAGE_KEY = 'smash_arena_27_tournament_v1';
let activeTourn = null;
let tournDraftMode = 'knockout';
let tournDraftRegion = 'SEA';
let wtGroupTab = 'A';
let career = null;
let onlineRankList = [];
let localBotStore = loadLocalBotRankings();
let serverBotRankMap = null;
let pendingBotTourns = loadPendingBotTournaments();
let flushingBotTourns = false;
let rankingTab = 'global';
let lockerRoom = null;
let podiumScene = null;
let pendingCeremony = null;
let pendingCeremonyPts = 0;
let pendingCeremonyNet = null;
let savedArenaBeforeTourn = null;
let tournDraftDiff = 'normal';
let tournDraftPoints = 11;
let tournDraftGames = 1;
let inTournamentMatch = false;
let activeSetTab = 'control';
let fpsFrames = 0;
let fpsLastAt = performance.now();
let commTimer = null;
let shotMapSide = 'opp';
let shotMapType = 'all';
let sspPopTimer = null;
const pressedSlots = new Set();
let lastSlotPress = { slot: '', at: -9999 };
let trickPopTimer = null;

const SHOT_BADGE_LABELS = {
  smash: 'SMASH',
  kill: 'KILL',
  netCross: 'NET CROSS',
  net: 'NET SHOT',
  drop: 'DROP',
  drive: 'DRIVE',
  push: 'PUSH',
  clear: 'CLEAR',
  lift: 'LIFT',
};

function updateShotSpeedWidget(g, hitter, shotKey, speed) {
  if (!dom.shotSpeedPill || !g || g.demo) return;
  const kmh = Math.round((speed || 0) * 3.6);
  if (kmh <= 0) return;
  const peak = Math.max(kmh, g.rallyMaxKmh || 0, g.stats?.[0]?.fastest || 0, g.stats?.[1]?.fastest || 0);
  if (dom.sspType) dom.sspType.textContent = SHOT_BADGE_LABELS[shotKey] || String(shotKey || 'SHOT').toUpperCase();
  if (dom.sspVal) dom.sspVal.textContent = String(kmh);
  if (dom.sspMax) dom.sspMax.textContent = `Max ${peak}`;
  if (dom.sspHitter) dom.sspHitter.textContent = hitter?.name || '—';
  dom.shotSpeedPill.classList.toggle('hot', kmh >= 220);
  dom.shotSpeedPill.classList.remove('hidden');
  dom.shotSpeedPill.classList.add('pop');
  clearTimeout(sspPopTimer);
  sspPopTimer = setTimeout(() => dom.shotSpeedPill?.classList.remove('pop'), 150);
}

function resetShotSpeedWidget() {
  if (!dom.shotSpeedPill) return;
  dom.shotSpeedPill.classList.add('hidden');
  dom.shotSpeedPill.classList.remove('hot', 'pop');
  if (dom.sspVal) dom.sspVal.textContent = '0';
  if (dom.sspMax) dom.sspMax.textContent = 'Max —';
  if (dom.sspHitter) dom.sspHitter.textContent = '—';
}

function showCommTicker(text, priority = 2) {
  if (!dom.commTicker || !dom.commTickerText) return;
  dom.commTickerText.textContent = `🎙️ ${text}`;
  dom.commTicker.classList.toggle('hot', priority >= 3);
  dom.commTicker.classList.remove('hidden');
  clearTimeout(commTimer);
  commTimer = setTimeout(() => {
    if (dom.commTicker) dom.commTicker.classList.add('hidden');
  }, priority >= 3 ? 2800 : 2200);
}
Commentary.onSpeak = showCommTicker;

const ACT_ICONS = {
  smash: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M13 2L3 14h8l-1 8 10-12h-8l1-8z"/></svg>',
  drive: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12h16"/><path d="M14 7l5 5-5 5"/></svg>',
  drop: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v10"/><path d="M8 11l4 4 4-4"/><path d="M6 19h12"/></svg>',
  netCross: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M4 17c4-8 10-8 16-10"/><path d="M16 5l4 2-2 4"/></svg>',
  lift: '<svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M17 14l-5-5-5 5"/><path d="M17 19l-5-5-5 5"/></svg>',
  serve: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none"><path d="M8 16l3 3 9-9-6-6-6 12z" fill="#052e16"/><circle cx="6.5" cy="18.5" r="3" fill="#064e3b"/></svg>',
};

let currentCtx = {
  attack: { intent: 'attack', label: 'Đập cầu',  icon: 'smash', theme: 'orange' },
  mid:    { intent: 'drive',  label: 'Tạt cầu',  icon: 'drive', theme: 'cyan' },
  soft:   { intent: 'soft',   label: 'Bỏ nhỏ',   icon: 'drop',  theme: 'violet' },
  main:   { intent: 'high',   label: 'Giao cầu', icon: 'serve', theme: 'mint' },
};

// Cache dirty-check để tránh ghi DOM mỗi frame
const hudCache = {
  ctxSig: '',
  hintKey: '',
  rally: -1,
  onlineText: '',
  replaySpeed: '',
  irsVisible: false,
  arrowMask: -1,
  radarTf: '',
  serveDash: '314',
  stam0: -1,
  stam1: -1,
  fxEmpty: true,
  powerVis: false,
  powerPct: -1,
  powerLbl: '',
};

const held = { left: false, right: false, up: false, down: false };

function resizeFx() {
  const dpr = Math.min(1.5, window.devicePixelRatio || 1);
  dom.fxCanvas.width = Math.round(window.innerWidth * dpr);
  dom.fxCanvas.height = Math.round(window.innerHeight * dpr);
  fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
resizeFx();
window.addEventListener('resize', resizeFx);

function bumpScore(el) {
  el.classList.remove('bump');
  void el.offsetWidth;
  el.classList.add('bump');
}

function showToast(title, sub, cls = '', dur = 1500) {
  clearTimeout(toastTimer);
  dom.toast.innerHTML = sub ? `${title}<small>${sub}</small>` : title;
  dom.toast.className = `toast show ${cls}`.trim();
  toastTimer = setTimeout(() => dom.toast.classList.remove('show'), dur);
}

function hideToast() {
  clearTimeout(toastTimer);
  dom.toast.classList.remove('show');
}

function renderIrsDots(el, count) {
  el.innerHTML = [0, 1].map((i) => `<i class="${i < count ? '' : 'used'}"></i>`).join('');
}

function updateWearUI(g) {
  if (!g) return;
  const pct = Math.round(g.shuttleWear);
  if (dom.wearModel) dom.wearModel.textContent = `PT NEX S90 · ${g.shuttlesLeft ?? 12}/12`;
  dom.wearPct.textContent = `${pct}%`;
  dom.wearFill.style.width = `${pct}%`;
  dom.wearFill.style.background = pct > 60 ? '#53f2a3' : pct >= 50 ? '#facc15' : '#f87171';

  const canReq = pct < 90;
  const pending = !!g.pendingShuttleRequest;
  dom.btnChangeShuttle.disabled = !canReq && !pending;
  dom.btnChangeShuttle.classList.toggle('pending', pending);
  dom.btnChangeShuttle.textContent = pending ? 'Đã hẹn' : 'Thay cầu';

  const showQuick = !g.demo && !g.training?.active && canReq;
  dom.btnShuttleQuick.classList.toggle('hidden', !showQuick);
  if (showQuick) {
    dom.quickWearPct.textContent = `${pct}%`;
    dom.btnShuttleQuick.classList.toggle('warn', !pending && pct < 65);
    dom.btnShuttleQuick.classList.toggle('pending', pending);
    dom.btnShuttleQuick.querySelector('span').innerHTML = pending
      ? '✓ Đã hẹn thay cầu sau pha này'
      : `🏸 Yêu cầu thay cầu (<b>${pct}%</b>)`;
  }
}

function renderAIPreview(botId) {
  if (!dom.aiPreviewCard || !game) return;
  const b = BOT_ROSTER[botId] || BOT_LIST[0];
  if (!b) return;
  const c = getCountryInfo(b.country);
  const lo = BOT_LOADOUTS[b.id] || { racketId: 'drivex12', shoeId: 'pc65z4' };
  const brk = getRacket(lo.racketId);
  const bsh = getShoe(lo.shoeId);
  const yrk = getRacket(game.settings.racketId);
  const ysh = getShoe(game.settings.shoeId);
  const yEff = computeEffectiveStats(normalizeStats(game.settings.playerStats || STAT_PRESETS[0].stats), yrk, ysh);
  const bEff = computeEffectiveStats(normalizeStats(b.stats || STAT_PRESETS[0].stats), brk, bsh);
  const radar = renderRadarSVG(yEff.total, bEff.total, {
    size: 184,
    colorA: '#53f2a3',
    fillA: 'rgba(83,242,163,0.28)',
    colorB: '#fb923c',
    fillB: 'rgba(251,146,60,0.24)',
  });
  dom.aiPreviewCard.innerHTML = `
    <div class="aip-head">
      <span class="flag">${c.flag}</span>
      <div>
        <div class="aip-name">${b.name}</div>
        <div class="aip-meta">${c.name} (${c.code3}) · ${b.group}</div>
      </div>
    </div>
    <div class="aip-radar-row">
      <div>
        ${radar}
        <div class="aip-legend">
          <span style="color:#53f2a3">● Bạn</span>
          <span style="color:#fb923c">● ${b.name}</span>
        </div>
      </div>
      <div class="aip-gear-list">
        <div class="aip-gear-item">
          <img class="aip-gear-img" src="${brk.img}" alt="${shortGearName(brk.name)}" loading="lazy">
          <div><small>Vợt đối thủ</small><b>${shortGearName(brk.name)}</b></div>
        </div>
        <div class="aip-gear-item">
          <img class="aip-gear-img" src="${bsh.img}" alt="${shortGearName(bsh.name)}" loading="lazy">
          <div><small>Giày đối thủ</small><b>${shortGearName(bsh.name)}</b></div>
        </div>
      </div>
    </div>`;
}

const BOT_FILTERS = [
  { id: 'all', lbl: `Tất cả (${BOT_LIST.length})` },
  { id: 'VN', lbl: '🇻🇳 VN (4)' },
  { id: 'attack', lbl: '⚡ Tấn công' },
  { id: 'control', lbl: '◎ Kiểm soát' },
  { id: 'defense', lbl: '🛡 Thủ' },
  { id: 'speed', lbl: '💨 Tốc độ' },
];

function botGroupKey(group = '') {
  if (/Tấn công/i.test(group)) return 'attack';
  if (/Kiểm soát/i.test(group)) return 'control';
  if (/Phòng thủ/i.test(group)) return 'defense';
  return 'speed';
}

function botAccent(group = '') {
  const k = botGroupKey(group);
  return k === 'attack' ? '#fb923c' : k === 'control' ? '#53f2a3' : k === 'defense' ? '#38bdf8' : '#facc15';
}

function calcOvr(stats) {
  const vals = STAT_KEYS.map((k) => Number(stats?.[k]) || 75);
  return Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
}

function renderBotGrid() {
  const curId = game ? game.settings.botId : 'lindan';
  if (dom.botFilters) {
    dom.botFilters.innerHTML = BOT_FILTERS.map((f) => `<button type="button" class="bf-pill${botFilter === f.id ? ' on' : ''}" data-bfilter="${f.id}">${f.lbl}</button>`).join('');
    dom.botFilters.querySelectorAll('[data-bfilter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        Sound.init(); Sound.play('click');
        botFilter = btn.dataset.bfilter || 'all';
        renderBotGrid();
      });
    });
  }
  const filtered = BOT_LIST.filter((b) => {
    if (botFilter === 'all') return true;
    if (botFilter === 'VN') return b.country === 'VN';
    return botGroupKey(b.group) === botFilter;
  });
  dom.botGrid.innerHTML = filtered.map((b) => {
    const c = getCountryInfo(b.country);
    const s = b.stats || {};
    const ovr = calcOvr(s);
    const acc = botAccent(b.group);
    const bar = (lbl, v, col) => `<div class="bms"><span>${lbl}<em>${v}</em></span><i><u style="width:${clamp(v - 50, 12, 100) * 2}%;background:${col}"></u></i></div>`;
    return `
    <button type="button" class="bot-card pro-card${b.id === curId ? ' on' : ''}" data-bot="${b.id}" style="--accent:${acc}" title="${b.name} — ${c.name} (${c.code3})">
      <div class="bc-pro-top">
        <div class="bc-pro-id">
          <span class="flag">${c.flag}</span>
          <div class="bc-pro-names">
            <b>${b.name}</b>
            <small>${c.code3} · ${b.group.split(' / ')[0].split(' – ')[0]}</small>
          </div>
        </div>
        <span class="bc-ovr">${ovr}</span>
      </div>
      <div class="bc-mini-stats">
        ${bar('SMH', s.power || 75, '#fb923c')}
        ${bar('SPD', s.speed || 75, '#38bdf8')}
        ${bar('CTL', s.control || 75, '#53f2a3')}
      </div>
    </button>`;
  }).join('');

  dom.botGrid.querySelectorAll('.bot-card').forEach((card) => {
    card.addEventListener('click', () => {
      Sound.init();
      Sound.play('click');
      const id = card.dataset.bot;
      game.settings.botId = id;
      dom.botGrid.querySelectorAll('.bot-card').forEach((c) => c.classList.toggle('on', c === card));
      renderAIPreview(id);
      game.applyProfile();
      saveSettings();
    });
  });
  renderAIPreview(curId);
}

const DRILL_META = {
  smash:   { stars: '★★★', kpi: 'SMASH · KM/H', short: 'Nhảy đập & gồng lực góc sâu' },
  net:     { stars: '★★☆', kpi: 'NET · XOÁY',   short: 'Bỏ nhỏ & kéo lưới sát mép' },
  drive:   { stars: '★★☆', kpi: 'DRIVE · TỐC',  short: 'Phản tạt phẳng ngang người' },
  clear:   { stars: '★☆☆', kpi: 'CLEAR · SÂU',  short: 'Phông bổng sát vạch cuối sân' },
  serve:   { stars: '★☆☆', kpi: 'BWF < 1.15m',  short: 'Giao ngắn, nhanh & cao chuẩn ô' },
  defense: { stars: '★★★', kpi: 'DEF · BỀN',    short: 'Đỡ smash sát thân & kê lưới' },
  trick:   { stars: '★★★', kpi: 'COMBO 2 NÚT',  short: 'Giả đập, đẩy lừa, kéo xoáy, chặt biên' },
};

function renderDrillGrid() {
  if (dom.drillGrid) {
    dom.drillGrid.innerHTML = TRAIN_DRILLS.map((d) => {
      const m = DRILL_META[d.id] || { stars: '★★☆', kpi: 'PRO DRILL', short: d.desc };
      return `
      <button type="button" class="drill-card pro-drill${d.id === selectedDrillId ? ' on' : ''}" data-drill="${d.id}">
        <div class="dp-head">
          <div class="dp-medal">${d.icon}</div>
          <div class="dp-meta">
            <b>${d.name}</b>
            <span class="dp-stars">${m.stars}</span>
          </div>
        </div>
        <div class="dp-short">${m.short}</div>
        <div class="dp-foot"><span class="dp-kpi">${m.kpi}</span></div>
      </button>`;
    }).join('');
    dom.drillGrid.querySelectorAll('.drill-card').forEach((card) => {
      card.addEventListener('click', () => {
        Sound.init();
        Sound.play('click');
        selectedDrillId = card.dataset.drill;
        dom.drillGrid.querySelectorAll('.drill-card').forEach((c) => c.classList.toggle('on', c === card));
      });
    });
  }
  if (dom.selTrainDrillLive) {
    dom.selTrainDrillLive.innerHTML = TRAIN_DRILLS.map((d) => `<option value="${d.id}">${d.icon} ${d.name}</option>`).join('');
    dom.selTrainDrillLive.value = selectedDrillId;
  }
}

function updateTrainHUD(g) {
  if (!g || !g.training?.active) return;
  const tr = g.training;
  if (dom.trHits) dom.trHits.textContent = `${tr.hits}/${tr.attempts}`;
  if (dom.trStreak) dom.trStreak.textContent = String(tr.streak);
  if (dom.trMaxKmh) dom.trMaxKmh.textContent = String(tr.maxKmh);
  if (dom.trLastCharge) dom.trLastCharge.textContent = g.lastHitChargePct ? `${g.lastHitChargePct}%` : '—';
  if (dom.trMsg) dom.trMsg.textContent = tr.lastMsg || '';
  if (dom.trTrickPrompt) {
    if (tr.trickPrompt && tr.drillId === 'trick') {
      dom.trTrickPrompt.innerHTML = `🎭 Combo gợi ý: <b>${tr.trickPrompt.keys}</b> — ${tr.trickPrompt.label}`;
      dom.trTrickPrompt.classList.remove('hidden');
    } else {
      dom.trTrickPrompt.classList.add('hidden');
    }
  }
  if (dom.selTrainDrillLive && dom.selTrainDrillLive.value !== tr.drillId) {
    dom.selTrainDrillLive.value = tr.drillId;
  }
}

function renderHighlightsList(g = null) {
  const targetGame = g || game;
  const log = (targetGame && Array.isArray(targetGame.shotLog)) ? targetGame.shotLog : [];
  if (dom.hlCount) dom.hlCount.textContent = String(log.length);
  const localSide = targetGame?.online?.active ? targetGame.online.localSide : 0;
  const oppSide = 1 - localSide;
  const oppName = targetGame?.players?.[oppSide]?.name || 'Đối thủ';

  if (dom.shotMapSideFilters) {
    dom.shotMapSideFilters.querySelectorAll('[data-sm-side]').forEach((b) => {
      b.classList.toggle('on', b.dataset.smSide === shotMapSide);
    });
  }
  if (dom.shotMapTypeFilters) {
    dom.shotMapTypeFilters.querySelectorAll('[data-sm-type]').forEach((b) => {
      b.classList.toggle('on', b.dataset.smType === shotMapType);
    });
  }
  if (dom.shotMapSvg) {
    dom.shotMapSvg.innerHTML = renderShotMapSVG(log, shotMapSide, shotMapType, oppSide);
  }
  if (dom.shotAnalysisBox) {
    const a = analyzeOpponentStyle(log, oppSide);
    const bars = ['smash', 'net', 'drive', 'clear'].map((cat) => {
      const m = SHOT_CAT_META[cat];
      return `
        <div class="sa-bar-row">
          <div class="sa-bar-top">
            <span>${m.label}</span>
            <span style="color:${m.color}">${a.pcts[cat]}% (${a.counts[cat]})</span>
          </div>
          <div class="sa-bar-track"><i style="width:${a.pcts[cat]}%;background:${m.color}"></i></div>
        </div>`;
    }).join('');
    dom.shotAnalysisBox.innerHTML = `
      <div class="sa-verdict" style="border-color:${a.styleColor}88">
        <span class="sa-badge" style="background:${a.styleColor}">${a.styleBadge}</span>
        <div class="sa-title">${oppName}: ${a.styleTitle}</div>
        <div class="sa-summary">${a.styleSummary}</div>
      </div>
      <div class="sa-kpis">
        <div class="sa-kpi"><small>Tổng cú</small><b>${a.total}</b></div>
        <div class="sa-kpi"><small>Đỉnh tốc độ</small><b>${a.maxKmh || '—'} km/h</b></div>
        <div class="sa-kpi"><small>Đánh chéo</small><b>${a.crossPct}%</b></div>
        <div class="sa-kpi"><small>Vùng ưa thích</small><b style="font-size:12.5px">${a.favZone}</b></div>
      </div>
      <div class="sa-bars">${bars}</div>
      <div class="sa-tips">
        <div class="sa-tips-head">💡 Gợi ý khắc chế chiến thuật</div>
        ${a.counterTips.map((t) => `<div class="sa-tip-item">• ${t}</div>`).join('')}
      </div>`;
  }
}

// ---------------- Online Client ----------------
const online = new OnlineClient({
  onStatus(state, info) {
    dom.netDot.className = 'net-dot';
    if (state === 'connected') {
      dom.netDot.classList.add('ok');
      const regionLabel = info && info.includes('smash-arena-27-sg')
        ? 'Đã kết nối · Singapore'
        : info && (info.includes('localhost') || info.includes('127.0.0.1'))
          ? 'Đã kết nối · Local'
          : 'Đã kết nối máy chủ';
      dom.netStatus.textContent = regionLabel;
      dom.onlineError.textContent = '';
      syncCareerToServer();
    } else if (state === 'connecting') {
      dom.netDot.classList.add('wait');
      dom.netStatus.textContent = info && info.includes('.onrender.com')
        ? 'Đang kết nối máy chủ (nếu server ngủ có thể mất ~20–30s)...'
        : 'Đang kết nối...';
      dom.netPing.textContent = '';
    } else if (state === 'error') {
      dom.netDot.classList.add('err');
      dom.netStatus.textContent = info || 'Lỗi kết nối';
      dom.netPing.textContent = '';
      if (isStaticHost() && !dom.inpWsUrl.value.trim()) {
        dom.onlineError.textContent = 'Chưa kết nối được máy chủ Online (server Render miễn phí có thể đang khởi động lại, hãy chờ 15–30s rồi bấm Kết nối lại).';
      }
    } else {
      dom.netStatus.textContent = 'Chưa kết nối';
      dom.netPing.textContent = '';
      if (isStaticHost() && !dom.inpWsUrl.value.trim()) {
        dom.onlineError.textContent = 'Chưa kết nối được máy chủ Online (server Render miễn phí có thể đang khởi động lại, hãy chờ 15–30s rồi bấm Kết nối lại).';
      }
      showLobbyIdle();
    }
  },
  onPing(ms) {
    dom.netPing.textContent = `${ms} ms`;
    if (game) game.online.pingMs = ms;
  },
  onRoomCreated(msg) {
    dom.onlineError.textContent = '';
    dom.onlineIdle.classList.add('hidden');
    dom.roomCodeBox.classList.remove('hidden');
    dom.roomBoxLabel.textContent = 'Đang chờ đối thủ vào phòng...';
    dom.roomCodeText.textContent = msg.code;
  },
  onQueued() {
    dom.onlineError.textContent = '';
    dom.onlineIdle.classList.add('hidden');
    dom.roomCodeBox.classList.remove('hidden');
    dom.roomBoxLabel.textContent = 'Đang tìm đối thủ ghép nhanh...';
    dom.roomCodeText.textContent = 'QUEUE';
  },
  onLeft() { showLobbyIdle(); },
  onLeaderboard(list, bots) {
    onlineRankList = Array.isArray(list) ? list : [];
    if (Array.isArray(bots) && bots.length > 0) applyServerBotList(bots);
    else if (dom.menuViewRanking && !dom.menuViewRanking.classList.contains('hidden')) renderRankingView();
  },
  onBotLeaderboard(bots) {
    if (Array.isArray(bots) && bots.length > 0) applyServerBotList(bots);
  },
  onMatchStart(msg) {
    lastOnlineMatchMeta = msg;
    startOnlineGame(msg);
  },
  onOpponentLeft() {
    if (game && game.online.active) {
      showToast('Đối thủ đã rời trận', 'Quay về menu chính', 'bad', 2000);
      goMenu();
    } else showLobbyIdle();
  },
  onInput(data) {
    if (game && game.online.active && game.online.isHost) game.setRemoteInput(data);
  },
  onState(data) {
    if (game && game.online.active && !game.online.isHost) game.applyNetState(data);
  },
  onEvent(ev, data) {
    if (game && game.online.active) game.applyNetEvent(ev, data);
  },
  onRematchWaiting(msg) {
    showToast(`${msg.name || 'Đối thủ'} muốn đấu lại!`, 'Bấm Chơi lại để xác nhận', 'gold', 2400);
  },
  onRematchStart() {
    if (lastOnlineMatchMeta) startOnlineGame(lastOnlineMatchMeta);
  },
  onError(message) {
    dom.onlineError.textContent = message;
  },
});

function showLobbyIdle() {
  dom.onlineIdle.classList.remove('hidden');
  dom.roomCodeBox.classList.add('hidden');
}

const ui = {
  onScore(g) {
    const c0 = getCountryInfo(g.players[0].country);
    const c1 = getCountryInfo(g.players[1].country);
    dom.name0.textContent = g.players[0].name;
    dom.name1.textContent = g.players[1].name;
    dom.flag0.innerHTML = c0.flag;
    dom.flag1.innerHTML = c1.flag;
    dom.flag0.title = `${c0.name} (${c0.code3})`;
    dom.flag1.title = `${c1.name} (${c1.code3})`;
    if (dom.code0) dom.code0.textContent = c0.code3;
    if (dom.code1) dom.code1.textContent = c1.code3;

    dom.score0.textContent = g.score[0];
    dom.score1.textContent = g.score[1];
    if (g.score[0] > lastScores[0]) bumpScore(dom.score0);
    if (g.score[1] > lastScores[1]) bumpScore(dom.score1);
    lastScores = [g.score[0], g.score[1]];

    dom.games0.textContent = g.games[0];
    dom.games1.textContent = g.games[1];
    dom.sbGame.textContent = `Ván ${g.gameNo}`;
    dom.rowP0.classList.toggle('serving', g.server.side === 0);
    dom.rowP1.classList.toggle('serving', g.server.side === 1);

    const localSide = g.online.active ? g.online.localSide : 0;
    dom.serveLabel.textContent = g.server.side === localSide ? 'Bạn giao cầu' : 'Đối thủ giao cầu';

    renderIrsDots(dom.irs0, g.irs[0]);
    renderIrsDots(dom.irs1, g.irs[1]);

    const gp0 = g.isGamePoint(0);
    const gp1 = g.isGamePoint(1);
    const need = g.demo ? 1 : Math.ceil(g.settings.games / 2);
    const mp0 = gp0 && g.games[0] + 1 >= need;
    const mp1 = gp1 && g.games[1] + 1 >= need;
    let tag = '';
    if (mp0 || mp1) tag = 'ĐIỂM TRẬN';
    else if (gp0 || gp1) tag = 'ĐIỂM VÁN';
    else if (g.score[0] >= g.settings.points - 1 && g.score[0] === g.score[1]) tag = 'ĐỀU';
    dom.sbTag.textContent = tag;
    dom.rallyN.textContent = g.rally;
    hudCache.rally = g.rally;
    updateWearUI(g);
  },

  onServe(g, h) {
    dom.serveHeightVal.textContent = `${h.toFixed(3)} m`;
    dom.serveHeightVal.classList.toggle('fault', h > PH.SERVE_LIMIT);
  },

  onShuttle(g, changed, mode) {
    updateWearUI(g);
    if (g.demo) return;
    if (changed && mode === 'auto') {
      showToast('Độ mòn dưới 50%!', 'Tự động thay cầu mới PT NEX S90 (100%)', 'gold', 1800);
    } else if (changed) {
      showToast('Đã thay cầu mới!', 'PT NEX S90 · Độ mòn 100%', 'good', 1300);
    } else if (mode === 'pending') {
      showToast('Đã nhận yêu cầu thay cầu', 'Sẽ thay ngay sau pha cầu này', 'gold', 1500);
    } else if (mode === 'fresh') {
      showToast('Cầu vẫn còn mới (≥ 90%)', 'Có thể yêu cầu thay khi dưới 90%', '', 1300);
    }
  },

  onShot(g, hitter, shotKey, speed, trickMeta = null) {
    if (hudCache.rally !== g.rally) {
      hudCache.rally = g.rally;
      dom.rallyN.textContent = g.rally;
    }
    if (g.settings.vibrate && !g.demo && hitter && g.isLocalHuman(hitter)) {
      try { navigator.vibrate?.(16); } catch (e) {}
    }
    if (trickMeta && !g.demo) showTrickPop(trickMeta);
    updateShotSpeedWidget(g, hitter, shotKey, speed);
    if (dom.hlCount && Array.isArray(g.shotLog)) dom.hlCount.textContent = String(g.shotLog.length);
    Commentary.onShot(g, hitter, shotKey, speed);
    if (g.training?.active) updateTrainHUD(g);
  },

  onPoint(g, winner, reason, gameWon, matchWon) {
    if (g.demo) return;
    const localSide = g.online.active ? g.online.localSide : 0;
    const youWon = winner.side === localSide;
    const sub = REASON_LABELS[reason] || '';
    if (matchWon) showToast(youWon ? 'Vô địch trận đấu!' : 'Trận đấu kết thúc', sub, youWon ? 'gold' : 'bad', 2200);
    else if (gameWon) showToast(youWon ? `Thắng ván ${g.gameNo}!` : `Thua ván ${g.gameNo}`, sub, youWon ? 'gold' : 'bad', 2000);
    else showToast(youWon ? 'Bạn ghi điểm!' : `${winner.name} ghi điểm`, sub, youWon ? 'good' : 'bad', 1400);
    Commentary.onPoint(g, winner, reason, gameWon, matchWon);
  },

  onHighlights(g) {
    renderHighlightsList(g);
  },

  onReplay(g, active, meta = {}) {
    dom.replayBanner.classList.toggle('hidden', !active);
    if (!active) {
      if (meta.synced && !meta.natural && meta.skippedBy) {
        showToast(`${meta.skippedBy} đã bỏ qua Highlight`, 'Tiếp tục trận đấu!', 'gold', 1500);
      }
      if (g.state === 'over') {
        dom.hud.classList.add('hidden');
        dom.over.classList.remove('hidden');
      }
      return;
    }
    const clip = meta.clip;
    dom.replayBanner.classList.toggle('is-highlight', !!clip);
    const syncTag = meta.synced ? ' · ĐỒNG BỘ 2 NGƯỜI' : '';
    if (clip) {
      dom.replayBadge.textContent = `HIGHLIGHT · ${clip.badge}`;
      dom.replayTitle.textContent = clip.title;
      dom.replaySpeed.textContent = `SLOW-MO${syncTag}`;
    } else {
      dom.replayBadge.textContent = 'XEM LẠI';
      dom.replayTitle.textContent = 'Pha cầu vừa đánh';
      dom.replaySpeed.textContent = `0.5×${syncTag}`;
    }
  },

  onTraining(g) {
    updateTrainHUD(g);
  },

  onOnlinePause(g, active, side, byName, pauseLeft) {
    const localSide = g.online.localSide;
    const mineLeft = pauseLeft?.[localSide] ?? 0;
    const actorLeft = pauseLeft?.[side] ?? 0;
    if (active) {
      clearInput();
      dom.pause.classList.remove('hidden');
      if (dom.pauseNotice) {
        dom.pauseNotice.textContent = side === localSide
          ? `Bạn đã tạm dừng trận đấu (còn ${mineLeft}/3 lượt).`
          : `${byName} đã tạm dừng trận đấu (còn ${actorLeft}/3 lượt).`;
        dom.pauseNotice.classList.remove('hidden');
      }
      if (side !== localSide) {
        showToast(`${byName} đã tạm dừng trận đấu`, `Cả hai bên cùng tạm dừng · Bạn còn ${mineLeft}/3 lượt`, 'gold', 2400);
      }
    } else {
      dom.pause.classList.add('hidden');
      if (dom.pauseNotice) dom.pauseNotice.classList.add('hidden');
      showToast(`${byName} đã tiếp tục trận đấu`, 'Trận đấu tiếp tục ngay!', 'good', 1400);
    }
  },

  onOnlineAssist(g, side, enabled, fromRemote) {
    updateOnlineAssistBadge(g);
    if (fromRemote && g.online.active && side !== g.online.localSide) {
      const oppName = g.players[side]?.name || 'Đối thủ';
      showToast(
        enabled ? `Lưu ý: ${oppName} đang bật Hỗ trợ di chuyển` : `${oppName} đã tắt Hỗ trợ di chuyển`,
        enabled ? 'Minh bạch công khai trong phòng đấu Online' : 'Chuyển về tự điều khiển 100%',
        enabled ? 'gold' : 'good',
        2600,
      );
    }
  },

  onCutscene(g, cs) {
    if (!dom.cutsceneBanner) return;
    if (!cs) {
      dom.cutsceneBanner.classList.add('hidden');
      return;
    }
    const isShuttle = cs.type === 'shuttle';
    const isPre = cs.type === 'prematch';
    const isPost = cs.type === 'postmatch';
    dom.cutsceneBanner.classList.toggle('is-shuttle', isShuttle);
    dom.cutsceneBanner.classList.toggle('is-prematch', isPre);
    dom.cutsceneBanner.classList.toggle('is-postmatch', isPost);
    if (isPre) {
      dom.cutsceneIcon.textContent = '🤝';
      dom.cutsceneBadge.textContent = 'NGHI THỨC ĐẦU TRẬN · CHÀO SÂN';
      dom.cutsceneSub.textContent = 'Hai tay vợt chạm vợt & chào trọng tài chính';
    } else if (isPost) {
      dom.cutsceneIcon.textContent = '🏆';
      dom.cutsceneBadge.textContent = 'TINH THẦN THỂ THAO · SPORTSMANSHIP';
      dom.cutsceneSub.textContent = 'Hai tay vợt ôm nhau thân thiện trước khi nhận thưởng';
    } else {
      dom.cutsceneIcon.textContent = isShuttle ? '🏸' : '🧹';
      dom.cutsceneBadge.textContent = isShuttle ? 'THAY CẦU MỚI · PT NEX S90' : 'LAU SÂN · COURT WIPING';
      dom.cutsceneSub.textContent = isShuttle
        ? (cs.mode === 'auto' ? 'Tự động thay cầu mới (100%)' : 'Nhân viên sân đưa cầu mới cho tay vợt giao bóng')
        : 'Hồi phục +12 thể lực sau loạt cầu dài cường độ cao';
    }
    dom.cutsceneBanner.classList.remove('hidden');
  },

  onIRS(g, phase, call) {
    if (phase === 'start') {
      dom.irsPrompt.classList.add('hidden');
      dom.irsOverlay.classList.remove('hidden');
      dom.irsStatus.className = 'irs-status';
      dom.irsStatus.textContent = 'ĐANG PHÂN TÍCH...';
      dom.irsSub.textContent = `Khoảng cách tới biên: ${(call.dist * 100).toFixed(1)} cm`;
    } else if (phase === 'overturn') {
      const isIn = call.trueReason === 'in';
      dom.irsStatus.className = `irs-status ${isIn ? 'in' : 'out'}`;
      dom.irsStatus.textContent = isIn ? 'TRONG SÂN · ĐẢO NGƯỢC!' : 'NGOÀI SÂN · ĐẢO NGƯỢC!';
      dom.irsSub.textContent = 'Bạn được giữ lại lượt khiếu nại IRS';
      setTimeout(() => dom.irsOverlay.classList.add('hidden'), 1500);
    } else {
      const isIn = call.trueReason === 'in';
      dom.irsStatus.className = `irs-status ${isIn ? 'in' : 'out'}`;
      dom.irsStatus.textContent = isIn ? 'TRONG SÂN · GIỮ NGUYÊN' : 'NGOÀI SÂN · GIỮ NGUYÊN';
      dom.irsSub.textContent = `Còn lại ${g.irs[0]} quyền khiếu nại IRS`;
      setTimeout(() => dom.irsOverlay.classList.add('hidden'), 1500);
    }
  },

  onNetEvent(event, data) {
    if (game && game.online.active) online.sendEvent(event, data);
  },

  onNetAction(action) {
    if (game && game.online.active && !game.online.isHost) online.sendInput({ action });
  },

  onInterval(g, active, reason) {
    if (active) openIntervalModal(g, reason);
    else closeIntervalModal();
  },

  onGearSwap(g, racketId) {
    const rk = getRacket(racketId);
    updateGearUI();
    renderLoadout();
    saveSettings();
    showToast(`Đã đổi vợt: ${shortGearName(rk.name)}`, `${rk.style} · Cập nhật ngay trên 3D`, 'good', 1500);
  },

  onMatchOver(g) {
    dom.hud.classList.add('hidden');
    dom.pause.classList.add('hidden');
    dom.replayBanner.classList.add('hidden');
    dom.irsPrompt.classList.add('hidden');
    dom.over.classList.remove('hidden');

    const localSide = g.online.active ? g.online.localSide : 0;
    const youWon = g.matchWinner && g.matchWinner.side === localSide;
    dom.overIcon.textContent = youWon ? '🏆' : '💪';
    dom.overTitle.textContent = youWon ? 'Bạn vô địch!' : `${g.matchWinner ? g.matchWinner.name : 'Đối thủ'} thắng`;
    dom.overScores.textContent = g.gameScores.map((s) => `${s[0]} – ${s[1]}`).join(' · ');
    let tournBonus = 0;
    let tournNote = '';
    let rankNote = '';
    pendingCeremony = null;
    pendingCeremonyPts = 0;
    pendingCeremonyNet = null;
    if (!career) career = loadCareer(g.settings.playerName, g.settings.playerCountry);
    career.name = g.settings.playerName || career.name;
    career.country = g.settings.playerCountry || career.country;

    if (inTournamentMatch && activeTourn && !g.online.active) {
      inTournamentMatch = false;
      const tr = recordPlayerMatchResult(activeTourn, youWon, dom.overScores.textContent);
      tournBonus = tr.bonusCoins || 0;
      if (tournBonus > 0) g.settings.coins = (g.settings.coins || 0) + tournBonus;
      const mr = recordBotMatch(career, {
        won: youWon,
        diff: g.settings.diff,
        botId: g.settings.botId,
        botName: g.players[1]?.name || '',
        scoreStr: dom.overScores.textContent,
      });
      let awardPts = 0;
      let awardNet = 0;
      if (tr.ceremony) {
        const aw = recordTournamentAward(career, tr.ceremony);
        awardPts = aw.ptsDelta || 0;
        awardNet = aw.netDelta ?? awardPts;
        pendingCeremony = tr.ceremony;
        pendingCeremonyPts = awardPts;
        pendingCeremonyNet = awardNet;
      }
      const totalEarned = mr.ptsDelta + awardPts;
      const totalNet = (mr.netDelta ?? mr.ptsDelta) + awardNet;
      rankNote = totalNet < totalEarned
        ? ` · +${totalEarned.toLocaleString('en-US')} BWF (+${totalNet.toLocaleString('en-US')} vào Top 10)`
        : ` · +${totalEarned.toLocaleString('en-US')} BWF`;
      if (tr.event === 'champion') {
        dom.overIcon.textContent = '👑';
        dom.overTitle.textContent = `Vô địch ${activeTourn.name}!`;
        tournNote = ` · Thưởng Vô địch +${tournBonus.toLocaleString('en-US')}`;
      } else if (tr.event === 'advance') {
        tournNote = ` · Tiến vào ${tr.roundLabel} (+${tournBonus})`;
      } else if (tr.event === 'eliminated') {
        tournNote = ` · Dừng bước tại ${tr.roundLabel}`;
      }
      if (Array.isArray(tr.botResults) && tr.botResults.length > 0) {
        const report = {
          tournId: activeTourn.id,
          modeId: activeTourn.mode,
          eventName: activeTourn.name,
          tierTag: TOURN_TIER_LABELS[activeTourn.mode] || 'TOURN',
          createdBy: career.playerId,
          at: Date.now(),
          results: tr.botResults,
        };
        const localRes = applyTournamentBotResults(localBotStore, report);
        if (localRes.applied) saveLocalBotRankings(localBotStore);
        const deltaMap = new Map((localRes.deltas || []).map((d) => [d.botId, d]));
        activeTourn.botBwfSummary = {
          totalBots: tr.botResults.length,
          top: tr.botResults.slice(0, 3).map((r) => {
            const b = BOT_ROSTER[r.botId];
            const d = deltaMap.get(r.botId);
            return {
              botId: r.botId,
              name: b?.name || r.botId,
              country: b?.country || 'VN',
              place: r.place,
              rawPts: d?.rawPts ?? getTournamentPlacePts(activeTourn.mode, r.place),
              netDelta: d?.netDelta ?? 0,
            };
          }),
        };
        if (!pendingBotTourns.some((p) => p.tournId === report.tournId)) {
          pendingBotTourns.push(report);
          savePendingBotTournaments(pendingBotTourns);
        }
        syncTournamentBotsToServer(report);
        tournNote += ` · ${tr.botResults.length} Bot đã nhận điểm BWF`;
        showToast('Đã cộng điểm BWF cho Bot!', `${tr.botResults.length} tuyển thủ Bot trong giải đã được đồng bộ BXH toàn cầu`, 'gold', 2100);
      }
      saveTournament();
      if (dom.btnOverTournament) dom.btnOverTournament.classList.remove('hidden');
    } else if (g.online.active) {
      const oppName = g.players[1 - localSide]?.name || 'Đối thủ Online';
      const mr = recordOnlineMatch(career, { won: youWon, oppName, oppElo: g.online.opponentElo || 1000, scoreStr: dom.overScores.textContent });
      const eSign = mr.eloDelta >= 0 ? `+${mr.eloDelta}` : String(mr.eloDelta);
      const netNote = mr.netDelta < mr.ptsDelta ? ` (+${mr.netDelta} Top 10)` : '';
      rankNote = ` · +${mr.ptsDelta} BWF${netNote} (${eSign} ELO)`;
      if (dom.btnOverTournament) dom.btnOverTournament.classList.add('hidden');
    } else if (!g.training?.active && !g.demo) {
      const mr = recordBotMatch(career, {
        won: youWon,
        diff: g.settings.diff,
        botId: g.settings.botId,
        botName: g.players[1]?.name || '',
        scoreStr: dom.overScores.textContent,
      });
      const netNote = mr.netDelta < mr.ptsDelta ? ` (+${mr.netDelta} Top 10)` : '';
      rankNote = ` · +${mr.ptsDelta} BWF${netNote}${mr.capped ? ' (chống farm)' : ''}`;
      if (dom.btnOverTournament) dom.btnOverTournament.classList.add('hidden');
    } else if (dom.btnOverTournament) {
      dom.btnOverTournament.classList.add('hidden');
    }
    saveCareer(career);
    syncCareerToServer();
    if (dom.overReward) {
      const rw = (g.lastMatchReward || 0) + tournBonus;
      dom.overReward.textContent = `+${rw.toLocaleString('en-US')} PT Coin${tournNote}${rankNote} · Tổng: ${(g.settings.coins || 0).toLocaleString('en-US')}`;
      dom.overReward.classList.toggle('hidden', rw <= 0 && !rankNote);
    }
    if (pendingCeremony) {
      dom.over.classList.add('hidden');
      try { Sound.play('cheer'); } catch (e) {}
      openCeremonyModal(pendingCeremony, pendingCeremonyPts, pendingCeremonyNet);
    } else {
      dom.over.classList.remove('hidden');
    }
    updateCoinUI();
    saveSettings();
    dom.btnOverHighlights.classList.toggle('hidden', !g.shotLog || g.shotLog.length === 0);

    const s0 = g.stats[0];
    const s1 = g.stats[1];
    const rows = [
      ['Điểm thắng', s0.winners, s1.winners],
      ['Cú đập cầu', s0.smash, s1.smash],
      ['Tốc độ tối đa (km/h)', s0.fastest || '—', s1.fastest || '—'],
      ['Lỗi đánh', s0.errors, s1.errors],
      ['Tổng cú đánh', s0.shots, s1.shots],
      ['Chuỗi dài nhất', g.longest, '—'],
    ];
    dom.overStats.innerHTML = [
      `<div class="h">Chỉ số</div><div class="h v b">${g.players[0].name}</div><div class="h v r">${g.players[1].name}</div>`,
      ...rows.map(([label, v0, v1]) => `<div>${label}</div><div class="v b">${v0}</div><div class="v r">${v1}</div>`),
    ].join('');
  },
};

game = new Game3D(ui);
const renderer = new Renderer3D(dom.canvas);

// ---------------- Lưu / đọc cài đặt ----------------
function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    if (saved.playerName) game.settings.playerName = String(saved.playerName).slice(0, 22);
    if (saved.playerCountry) game.settings.playerCountry = getCountryInfo(saved.playerCountry).code;
    if (DIFF_TIERS[saved.diff]) game.settings.diff = saved.diff;
    if (BOT_ROSTER[saved.botId]) game.settings.botId = saved.botId;
    if (saved.points === 11 || saved.points === 21) game.settings.points = saved.points;
    if (saved.games === 1 || saved.games === 3) game.settings.games = saved.games;
    if (SPEEDS[saved.speed]) game.settings.speed = saved.speed;
    if (saved.quality) game.settings.quality = normalizeQuality(saved.quality);
    if (CAM_ORDER.includes(saved.camera)) game.settings.camera = saved.camera;
    if (saved.arena && ARENA_THEMES[saved.arena]) game.settings.arena = saved.arena;
    if (typeof saved.hint === 'boolean') game.settings.hint = saved.hint;
    if (typeof saved.assist === 'boolean') game.settings.assist = saved.assist;
    if (typeof saved.sound === 'boolean') game.settings.sound = saved.sound;
    if (typeof saved.autoHighlight === 'boolean') game.settings.autoHighlight = saved.autoHighlight;
    if (typeof saved.reachZone === 'boolean') game.settings.reachZone = saved.reachZone;
    if (typeof saved.showFps === 'boolean') game.settings.showFps = saved.showFps;
    if (typeof saved.cutscenes === 'boolean') game.settings.cutscenes = saved.cutscenes;
    if (typeof saved.crowdAudio === 'boolean') game.settings.crowdAudio = saved.crowdAudio;
    if (typeof saved.commentary === 'boolean') game.settings.commentary = saved.commentary;
    if (typeof saved.vibrate === 'boolean') game.settings.vibrate = saved.vibrate;
    if (saved.joyMode === 'fixed' || saved.joyMode === 'float') game.settings.joyMode = saved.joyMode;
    if (saved.btnLayout === 'default' || saved.btnLayout === 'wide') game.settings.btnLayout = saved.btnLayout;
    if (saved.playerStats) game.settings.playerStats = normalizeStats(saved.playerStats);
    if (typeof saved.coins === 'number' && Number.isFinite(saved.coins) && saved.coins >= 0) {
      game.settings.coins = Math.round(saved.coins);
    }
    if (Array.isArray(saved.ownedRackets) && saved.ownedRackets.length) {
      game.settings.ownedRackets = [...new Set([...STARTER_OWNED_RACKETS, ...saved.ownedRackets.filter((id) => RACKETS.some((r) => r.id === id))])];
    }
    if (Array.isArray(saved.ownedShoes) && saved.ownedShoes.length) {
      game.settings.ownedShoes = [...new Set([...STARTER_OWNED_SHOES, ...saved.ownedShoes.filter((id) => SHOES.some((s) => s.id === id))])];
    }
    if (saved.racketId && RACKETS.some((r) => r.id === saved.racketId) && game.settings.ownedRackets.includes(saved.racketId)) {
      game.settings.racketId = saved.racketId;
    }
    if (saved.shoeId && SHOES.some((s) => s.id === saved.shoeId) && game.settings.ownedShoes.includes(saved.shoeId)) {
      game.settings.shoeId = saved.shoeId;
    }
    if (saved.wsUrl && !String(saved.wsUrl).includes('github.io') && !String(saved.wsUrl).includes('smash-arena-27-ws.onrender.com')) {
      dom.inpWsUrl.value = saved.wsUrl;
    }
  } catch (e) {}
}

function updateAttrSummary() {
  if (!game) return;
  const s = normalizeStats(game.settings.playerStats || STAT_PRESETS[0].stats);
  const match = findMatchingPreset(s);
  const label = match.preset ? match.preset.name : 'Tùy chỉnh riêng';
  const nums = STAT_KEYS.map((k) => s[k]).join('/');
  dom.attrSummaryLine.textContent = `${label} · ${nums}`;
}

function saveSettings() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...game.settings, wsUrl: dom.inpWsUrl.value.trim() }));
  } catch (e) {}
}

function syncCountryUI() {
  const c = getCountryInfo(game.settings.playerCountry);
  if (dom.selCountry) dom.selCountry.value = c.code;
  if (dom.myFlagPreview) {
    dom.myFlagPreview.innerHTML = c.flag;
    dom.myFlagPreview.title = `${c.name} (${c.code3})`;
  }
}

function syncHubProfile() {
  if (!game) return;
  const c = getCountryInfo(game.settings.playerCountry);
  const s = normalizeStats(game.settings.playerStats || STAT_PRESETS[0].stats);
  const match = findMatchingPreset(s);
  const presetLabel = match.preset ? match.preset.name : 'Tùy chỉnh riêng';
  if (dom.hubFlag) {
    dom.hubFlag.innerHTML = c.flag;
    dom.hubFlag.title = `${c.name} (${c.code3})`;
  }
  if (dom.hubName) dom.hubName.textContent = game.settings.playerName || 'Trần Minh Khoa';
  if (dom.hubSub) dom.hubSub.textContent = `${c.name} (${c.code3}) · ${presetLabel}`;
}

function syncSettingsUI() {
  dom.inpName.value = game.settings.playerName;
  syncCountryUI();
  document.querySelectorAll('.seg[data-key]').forEach((seg) => {
    const val = String(game.settings[seg.dataset.key]);
    seg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === val));
  });
  dom.optAutoHL.checked = !!game.settings.autoHighlight;
  dom.optHint.checked = !!game.settings.hint;
  dom.optAssist.checked = !!game.settings.assist;
  if (dom.optOnlineAssist) dom.optOnlineAssist.checked = !!game.settings.assist;
  dom.optSound.checked = !!game.settings.sound;
  if (dom.optReachZone) dom.optReachZone.checked = game.settings.reachZone !== false;
  if (dom.optShowFps) dom.optShowFps.checked = !!game.settings.showFps;
  if (dom.optCutscenes) dom.optCutscenes.checked = game.settings.cutscenes !== false;
  if (dom.optCrowdAudio) dom.optCrowdAudio.checked = game.settings.crowdAudio !== false;
  if (dom.optCommentary) dom.optCommentary.checked = game.settings.commentary !== false;
  if (dom.optVibrate) dom.optVibrate.checked = !!game.settings.vibrate;
  Sound.enabled = !!game.settings.sound;
  Sound.crowdEnabled = game.settings.crowdAudio !== false;
  Commentary.enabled = game.settings.commentary !== false;
  Commentary.soundEnabled = !!game.settings.sound;
  if (dom.actionCluster) dom.actionCluster.classList.toggle('layout-wide', game.settings.btnLayout === 'wide');
  if (dom.fpsBadge) dom.fpsBadge.classList.toggle('hidden', !game.settings.showFps);
  renderer.setQuality(game.settings.quality);
  renderer.setArena(game.settings.arena || 'ptnex');
  updateAttrSummary();
  syncHubProfile();
  updateCoinUI();
  updateGearUI();
  renderSetPreview(activeSetTab);
}

function renderSetPreview(tab = activeSetTab) {
  if (!dom.setPreviewBox) return;
  if (tab === 'control') {
    const modeLbl = game.settings.joyMode === 'float' ? 'LINH HOẠT' : 'CỐ ĐỊNH';
    const layLbl = game.settings.btnLayout === 'wide' ? 'BỐ TRÍ RỘNG' : 'BỐ TRÍ MẶC ĐỊNH';
    dom.setPreviewBox.innerHTML = `
      <svg viewBox="0 0 180 112" width="176" height="110" fill="none">
        <rect x="6" y="8" width="168" height="96" rx="14" fill="rgba(15,23,42,.8)" stroke="rgba(83,242,163,.45)" stroke-width="1.5"/>
        <circle cx="48" cy="66" r="24" fill="rgba(83,242,163,.1)" stroke="#53f2a3" stroke-dasharray="4 3" stroke-width="1.4"/>
        <circle cx="48" cy="66" r="7" fill="#53f2a3"/>
        <circle cx="${game.settings.btnLayout === 'wide' ? 124 : 132}" cy="44" r="10" fill="rgba(251,146,60,.25)" stroke="#fb923c" stroke-width="1.5"/>
        <circle cx="${game.settings.btnLayout === 'wide' ? 104 : 114}" cy="64" r="9.5" fill="rgba(56,189,248,.25)" stroke="#38bdf8" stroke-width="1.5"/>
        <circle cx="${game.settings.btnLayout === 'wide' ? 142 : 146}" cy="74" r="13" fill="rgba(83,242,163,.78)" stroke="#bbf7d0" stroke-width="1.5"/>
        <text x="48" y="30" text-anchor="middle" fill="#7dd3fc" font-size="8" font-weight="800">${modeLbl}</text>
      </svg>
      <b>${layLbl}</b>
      <p>Hỗ trợ di chuyển thông minh giữ vị trí trước sân khi đối thủ có thể kéo lưới / bỏ nhỏ.</p>`;
  } else if (tab === 'display') {
    const camName = { broadcast: 'TRUYỀN HÌNH (TV)', action: 'GẦN (ACTION)', side: 'NGANG SÂN' }[game.settings.camera] || 'TV';
    const ar = ARENA_THEMES[game.settings.arena] || ARENA_THEMES.ptnex;
    dom.setPreviewBox.innerHTML = `
      <svg viewBox="0 0 180 112" width="176" height="110" fill="none">
        <rect x="6" y="10" width="168" height="92" rx="10" fill="${ar.floorBase}"/>
        <polygon points="34,26 146,26 164,96 16,96" fill="${ar.courtMid}" stroke="#f8fafc" stroke-width="1.6"/>
        <line x1="25" y1="60" x2="155" y2="60" stroke="#ffffff" stroke-width="2" stroke-dasharray="3 2"/>
        <line x1="90" y1="26" x2="90" y2="96" stroke="rgba(255,255,255,.55)" stroke-width="1"/>
        ${game.settings.reachZone !== false ? '<circle cx="90" cy="79" r="13" fill="rgba(74,222,128,.28)" stroke="#4ade80" stroke-width="1.5"/><circle cx="90" cy="79" r="17" stroke="#facc15" stroke-width="1" stroke-dasharray="3 2"/>' : ''}
        <circle cx="90" cy="100" r="5" fill="#38bdf8"/>
      </svg>
      <b>SÂN: ${ar.name} · ${camName}</b>
      <p>${ar.sub} · Đồ họa: ${QUALITY_PRESETS[normalizeQuality(game.settings.quality)]?.label || 'Vừa'}</p>`;
  } else if (tab === 'audio') {
    dom.setPreviewBox.innerHTML = `
      <svg viewBox="0 0 180 112" width="176" height="110" fill="none">
        <rect x="6" y="14" width="168" height="84" rx="12" fill="rgba(15,23,42,.78)" stroke="rgba(56,189,248,.35)"/>
        <path d="M18 56 Q34 ${game.settings.sound ? 24 : 54} 48 56 T78 56 T108 56 T138 56 T162 56" stroke="#53f2a3" stroke-width="2.6" stroke-linecap="round"/>
        <path d="M18 56 Q34 ${game.settings.crowdAudio !== false && game.settings.sound ? 88 : 58} 48 56 T78 56 T108 56 T138 56 T162 56" stroke="#38bdf8" stroke-width="2" stroke-linecap="round"/>
      </svg>
      <b>${game.settings.sound ? (game.settings.commentary !== false ? 'BLV TIẾNG ANH BWF + KHÁN ĐÀI' : 'CHỈ TIẾNG SÂN') : 'ĐANG TẮT TIẾNG'}</b>
      <p>Bình luận viên tiếng Anh liền mạch chuẩn BWF TV, tiếng đập vợt &amp; 240 khán giả cổ vũ.</p>`;
  } else {
    dom.setPreviewBox.innerHTML = `
      <svg viewBox="0 0 180 112" width="176" height="110" fill="none">
        <circle cx="90" cy="48" r="28" fill="rgba(83,242,163,.12)" stroke="#53f2a3" stroke-width="2"/>
        <path d="M78 48l8 8 18-18" stroke="#53f2a3" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
        <text x="90" y="96" text-anchor="middle" fill="#7dd3fc" font-size="11" font-weight="800">SMASH ARENA 27 · v50</text>
      </svg>
      <b>HỒ SƠ &amp; LƯU TRỮ</b>
      <p>Cài đặt, sân thi đấu, Vợt/Giày, PT Coin và tiến độ Giải đấu được lưu tự động.</p>`;
  }
}

function showSetTab(tab = 'control') {
  activeSetTab = ['control', 'display', 'audio', 'system'].includes(tab) ? tab : 'control';
  document.querySelectorAll('.set-tab').forEach((b) => b.classList.toggle('on', b.dataset.setTab === activeSetTab));
  if (dom.setTabControl) dom.setTabControl.classList.toggle('hidden', activeSetTab !== 'control');
  if (dom.setTabDisplay) dom.setTabDisplay.classList.toggle('hidden', activeSetTab !== 'display');
  if (dom.setTabAudio) dom.setTabAudio.classList.toggle('hidden', activeSetTab !== 'audio');
  if (dom.setTabSystem) dom.setTabSystem.classList.toggle('hidden', activeSetTab !== 'system');
  renderSetPreview(activeSetTab);
}

function loadTournament() {
  try {
    const raw = JSON.parse(localStorage.getItem(TOURN_STORAGE_KEY) || 'null');
    if (raw && raw.id && raw.mode) activeTourn = raw;
  } catch (e) {}
}

function saveTournament() {
  try {
    if (activeTourn) localStorage.setItem(TOURN_STORAGE_KEY, JSON.stringify(activeTourn));
    else localStorage.removeItem(TOURN_STORAGE_KEY);
  } catch (e) {}
}

function renderTournModeGrid() {
  if (!dom.tournModeGrid) return;
  dom.tournModeGrid.innerHTML = TOURNAMENT_MODES.map((m) => `
    <button type="button" class="tourn-mode-card${tournDraftMode === m.id ? ' on' : ''}" data-tmode="${m.id}">
      <span class="tm-ico">${m.icon}</span>
      <span class="tm-name">${m.short}</span>
      <span class="tm-desc">${m.desc}</span>
      <span class="tm-tier">${m.tierTag || 'BWF'} · ${m.awardType === 'medal' ? 'HUY CHƯƠNG' : m.awardType === 'cup_and_medal' ? 'CÚP & HCV' : 'CÚP'}</span>
    </button>`).join('');
  if (dom.tournRegionWrap) dom.tournRegionWrap.classList.toggle('hidden', tournDraftMode !== 'regional');
  dom.tournModeGrid.querySelectorAll('[data-tmode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      Sound.init(); Sound.play('click');
      tournDraftMode = btn.dataset.tmode;
      const modeDef = TOURNAMENT_MODE_MAP[tournDraftMode];
      if (dom.inpTournName && modeDef) {
        if (tournDraftMode === 'seagames') dom.inpTournName.value = 'SEA GAMES 2027 · ASEAN';
        else if (tournDraftMode === 'olympic') dom.inpTournName.value = 'OLYMPIC GAMES 2027';
        else if (tournDraftMode === 'worlds') dom.inpTournName.value = 'BWF WORLD CHAMPS 2027';
        else if (tournDraftMode === 'regional') dom.inpTournName.value = `KHU VỰC ${REGIONS[tournDraftRegion]?.label?.toUpperCase() || 'ĐNÁ'}`;
        else dom.inpTournName.value = 'PHUOC THANH OPEN 2027';
      }
      renderTournModeGrid();
    });
  });
}

function renderTournamentView(forceCreate = false) {
  if (!dom.tournCreate || !dom.tournActive) return;
  const showCreate = forceCreate || !activeTourn;
  dom.tournCreate.classList.toggle('hidden', !showCreate);
  dom.tournActive.classList.toggle('hidden', showCreate);
  if (showCreate) {
    renderTournModeGrid();
    return;
  }
  const t = activeTourn;
  const sum = getTournamentSummary(t);
  const pillCls = t.status === 'champion' ? 'done' : t.status === 'eliminated' ? 'out' : '';
  const pillTxt = t.status === 'champion' ? 'Vô địch 👑' : t.status === 'eliminated' ? 'Kết thúc' : 'Đang diễn ra';
  dom.tournHeader.innerHTML = `
    <div><b>${t.name}</b><small>${sum.modeLabel} · ${sum.nextLabel}</small></div>
    <span class="tourn-pill ${pillCls}">${pillTxt}</span>`;

  if (Array.isArray(t.rounds)) {
    const renderCard = (m, isFinal = false) => {
      if (!m) {
        return `<div class="br-match${isFinal ? ' final-card' : ''}">
          <div class="br-row"><span class="flag" style="opacity:.25"></span><span class="nm" style="color:#64748b">TBD</span><span class="br-sc">—</span></div>
          <div class="br-row"><span class="flag" style="opacity:.25"></span><span class="nm" style="color:#64748b">TBD</span><span class="br-sc">—</span></div>
        </div>`;
      }
      const mine = m.a.isPlayer || m.b.isPlayer;
      const aW = m.winnerId === m.a.id;
      const bW = m.winnerId === m.b.id;
      const ca = getCountryInfo(m.a.country);
      const cb = getCountryInfo(m.b.country);
      const scParts = m.scoreStr ? m.scoreStr.split('·')[0].split('–').map((s) => s.trim()) : ['', ''];
      return `<div class="br-match${mine ? ' mine' : ''}${isFinal ? ' final-card' : ''}">
        <div class="br-row${aW ? ' win' : ''}${m.a.isPlayer ? ' me' : ''}"><span class="flag">${ca.flag}</span><span class="nm">${m.a.name}</span><span class="br-sc">${scParts[0] || (aW ? 'W' : '—')}</span></div>
        <div class="br-row${bW ? ' win' : ''}${m.b.isPlayer ? ' me' : ''}"><span class="flag">${cb.flag}</span><span class="nm">${m.b.name}</span><span class="br-sc">${scParts[1] || (bW ? 'W' : '—')}</span></div>
      </div>`;
    };
    const rounds = Array.isArray(t.rounds) ? t.rounds : [];
    const totalRds = rounds.length;
    const isFour = totalRds >= 4;
    const champName = t.status === 'champion' ? t.player.name : (t.status === 'eliminated' && t.championId ? (BOT_ROSTER[t.championId]?.name || '') : '');
    const colsHtml = rounds.map((rd, rIdx) => {
      const isFinal = rIdx === totalRds - 1;
      const expected = 1 << (totalRds - 1 - rIdx);
      const list = rd.matches || [];
      const label = isFinal ? 'Chung kết' : `${rd.name} (${expected * 2})`;
      const cards = Array.from({ length: expected }, (_, i) => renderCard(list[i], isFinal)).join('');
      const trophy = isFinal ? `<div class="br-trophy-box"><span>🏆</span><b>${champName || 'NHÀ VÔ ĐỊCH'}</b></div>` : '';
      return `<div class="br-col${isFinal ? ' final' : ''}"><div class="br-col-head">${label}</div><div class="br-col-list">${cards}${trophy}</div></div>`;
    }).join('');
    dom.tournBoard.innerHTML = `<div class="bracket-grid${isFour ? ' cols-4' : ''}">${colsHtml}</div>`;
  } else if (t.mode === 'worldtour') {
    const hasB = Array.isArray(t.standingsB) && Array.isArray(t.fixturesB);
    const activeTab = hasB ? wtGroupTab : 'A';
    const tabsHtml = hasB
      ? `<div class="wt-tabs">
          <button type="button" class="wt-tab${activeTab === 'A' ? ' on' : ''}" data-wt-tab="A">Bảng A (Bạn)</button>
          <button type="button" class="wt-tab${activeTab === 'B' ? ' on' : ''}" data-wt-tab="B">Bảng B</button>
        </div>`
      : '';
    const rows = activeTab === 'B' && hasB ? t.standingsB : t.standings;
    const tbl = `<table class="tr-table"><thead><tr><th>Tay vợt</th><th>T</th><th>W-L</th><th>HS</th><th>Đ</th></tr></thead><tbody>` +
      rows.map((s, idx) => {
        const q = idx < 2 ? '<span class="tr-q-badge">Q</span>' : '';
        return `<tr class="${s.isPlayer ? 'me' : ''}"><td><span class="flag" style="width:18px;height:12px;vertical-align:middle;margin-right:6px">${getCountryInfo(s.country).flag}</span>${s.name}${q}</td><td>${s.played}</td><td>${s.won}-${s.lost}</td><td>${s.diff >= 0 ? `+${s.diff}` : s.diff}</td><td><b>${s.pts}</b></td></tr>`;
      }).join('') +
      `</tbody></table>`;

    let koHtml = '';
    if (Array.isArray(t.semiMatches) && t.semiMatches.length) {
      koHtml += `<div class="tr-round-lbl">Bán kết World Tour (Top 2 mỗi bảng)</div><div class="wt-ko-grid">` +
        t.semiMatches.map((m) => {
          const mine = m.a.isPlayer || m.b.isPlayer;
          return `<div class="tr-match${mine ? ' mine' : ''}"><span>${m.a.name} vs ${m.b.name}</span><span class="sc">${m.scoreStr || 'Sắp đấu'}</span></div>`;
        }).join('') + `</div>`;
    }
    if (t.finalMatch) {
      koHtml += `<div class="tr-round-lbl">Chung kết World Tour</div><div class="tr-match mine"><span>${t.finalMatch.a.name} vs ${t.finalMatch.b.name}</span><span class="sc">${t.finalMatch.scoreStr || 'Sắp đấu'}</span></div>`;
    }

    const fixList = activeTab === 'B' && hasB
      ? t.fixturesB
      : t.fixtures.filter((f) => f.a.isPlayer || f.b.isPlayer);
    const fixHead = activeTab === 'B' && hasB ? 'Lịch đấu Bảng B' : 'Lịch của bạn';
    const nextFix = fixList.map((f) => {
      if (activeTab === 'B' && hasB) {
        return `<div class="tr-match"><span>Lượt ${f.round}: <span class="flag" style="width:16px;height:11px;vertical-align:middle;margin:0 4px">${getCountryInfo(f.a.country).flag}</span>${f.a.name} vs ${f.b.name}</span><span class="sc">${f.scoreStr || 'Chờ lượt'}</span></div>`;
      }
      const opp = f.a.isPlayer ? f.b : f.a;
      return `<div class="tr-match mine"><span>Lượt ${f.round}: <span class="flag" style="width:18px;height:12px;vertical-align:middle;margin:0 4px">${getCountryInfo(opp.country).flag}</span>${opp.name}</span><span class="sc">${f.scoreStr || 'Chưa đấu'}</span></div>`;
    }).join('');
    dom.tournBoard.innerHTML = tabsHtml + tbl + koHtml + `<div class="tr-round-lbl">${fixHead}</div>` + nextFix;
    dom.tournBoard.querySelectorAll('[data-wt-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        Sound.init(); Sound.play('click');
        wtGroupTab = btn.dataset.wtTab || 'A';
        renderTournamentView(false);
      });
    });
  } else {
    const clearedCnt = t.stages.filter((s) => s.cleared).length;
    const head = `<div class="tr-ladder-head"><span>LEO THÁP GRAND SLAM</span><b>Tiến độ: ${clearedCnt}/${t.stages.length} tầng</b></div>`;
    dom.tournBoard.innerHTML = head + `<div class="tr-ladder">` + t.stages.map((st, idx) => {
      const cls = st.cleared ? 'ok' : (t.status === 'active' && idx === t.stageIdx ? 'cur' : '');
      const bc = getCountryInfo(st.bot.country);
      return `<div class="tr-stage ${cls}">
        <span class="tr-stage-num">${st.title}</span>
        <span><span class="flag" style="width:18px;height:12px;vertical-align:middle;margin-right:6px">${bc.flag}</span>${st.bot.name} <small style="color:#94a3b8">(${st.diff})</small></span>
        <span class="tr-stage-rw">+${st.reward}</span>
        <span class="sc">${st.cleared ? '✓' : (st.scoreStr || '—')}</span>
      </div>`;
    }).join('') + `</div>`;
  }
  if ((t.status === 'champion' || t.status === 'eliminated') && t.botBwfSummary && Array.isArray(t.botBwfSummary.top) && t.botBwfSummary.top.length > 0) {
    const topBadges = t.botBwfSummary.top.map((b) => {
      const fl = getCountryInfo(b.country).flag;
      const netTxt = b.netDelta > 0 ? ` (+${b.netDelta.toLocaleString('en-US')} Top 10)` : '';
      return `<span><span class="flag" style="width:14px;height:10px;vertical-align:middle;margin-right:3px">${fl}</span><b>${b.name}</b> #${b.place}: +${(b.rawPts || 0).toLocaleString('en-US')} BWF${netTxt}</span>`;
    }).join(' · ');
    dom.tournBoard.innerHTML += `<div class="bwf-rule-banner" style="margin-top:10px">
      <span>⚖️ <b>Công bằng BWF</b>: Tất cả <b>${t.botBwfSummary.totalBots} Bot</b> tham gia giải đều đã nhận điểm BWF · ${topBadges}</span>
      <span class="bwf-slot-note">Đã tính BXH</span>
    </div>`;
  }
  const nxt = getNextPlayerMatch(t);
  dom.btnPlayTournMatch.classList.toggle('hidden', !nxt);
  if (nxt) dom.btnPlayTournMatch.innerHTML = `Đấu ${nxt.roundLabel} (vs ${nxt.oppName}) <span>▶</span>`;
}

function startTournamentMatch() {
  const nxt = getNextPlayerMatch(activeTourn);
  if (!nxt) return;
  game.settings.botId = nxt.botId;
  game.settings.diff = nxt.diff;
  game.settings.points = nxt.points;
  game.settings.games = nxt.games;
  if (nxt.arena && ARENA_THEMES[nxt.arena]) {
    if (savedArenaBeforeTourn === null) savedArenaBeforeTourn = game.settings.arena;
    renderer.setArena(nxt.arena);
  }
  inTournamentMatch = true;
  startMatch();
}

function racketSwatchBg(rk) {
  return `linear-gradient(135deg, ${hexIntToCss(rk.frameL)} 48%, ${hexIntToCss(rk.frameR)} 52%)`;
}

function shoeSwatchBg(sh) {
  return `linear-gradient(135deg, ${hexIntToCss(sh.upper)} 56%, ${hexIntToCss(sh.accent)} 58%)`;
}

function shortGearName(name) {
  return String(name || '')
    .replace(/^Yonex Power Cushion\s+/i, '')
    .replace(/^Yonex\s+/i, '')
    .replace(/^Victor Thruster\s+/i, '')
    .replace(/^Victor\s+/i, '')
    .replace(/^Li-Ning\s+/i, '')
    .replace(/\s*\(Gen 3\)/i, '')
    .replace(/\s*\(BOA\)/i, '')
    .replace(/\s*\(NitroLite\)/i, '')
    .trim();
}

function updateCoinUI() {
  if (!game || !dom.coinBalance) return;
  dom.coinBalance.textContent = (game.settings.coins || 0).toLocaleString('en-US');
}

function updateGearUI() {
  if (!game) return;
  const rk = getRacket(game.settings.racketId);
  const sh = getShoe(game.settings.shoeId);
  const rkBg = racketSwatchBg(rk);
  const shBg = shoeSwatchBg(sh);
  if (dom.hubRacketSw) dom.hubRacketSw.style.background = rkBg;
  if (dom.hubRacketName) dom.hubRacketName.textContent = shortGearName(rk.name);
  if (dom.hubShoeSw) dom.hubShoeSw.style.background = shBg;
  if (dom.hubShoeName) dom.hubShoeName.textContent = shortGearName(sh.name);
  if (dom.hgpRacketSw) dom.hgpRacketSw.style.background = rkBg;
  if (dom.hgpRacketName) dom.hgpRacketName.textContent = shortGearName(rk.name);
  if (dom.hgpShoeSw) dom.hgpShoeSw.style.background = shBg;
  if (dom.hgpShoeName) dom.hgpShoeName.textContent = shortGearName(sh.name);
}

const STAT_SHORT_LABEL = {
  power: 'Power',
  swingSpeed: 'Swing',
  control: 'Control',
  speed: 'Speed',
  stamina: 'Stamina',
  stability: 'Stab',
};

const SHOP_FILTERS = {
  racket: [
    { id: 'all', lbl: 'Tất cả' },
    { id: 'power', lbl: 'Tấn công' },
    { id: 'speed', lbl: 'Tốc độ' },
    { id: 'control', lbl: 'Kiểm soát' },
  ],
  shoe: [
    { id: 'all', lbl: 'Tất cả' },
    { id: 'balanced', lbl: 'Toàn diện' },
    { id: 'speed', lbl: 'Tốc độ' },
    { id: 'stability', lbl: 'Ổn định' },
  ],
};

function performShopAction(act, type, id) {
  if (act === 'buy') {
    const res = game.buyEquipment(type, id);
    if (!res.ok) {
      Sound.play('click');
      showToast(res.reason === 'coins' ? 'Chưa đủ PT Coin!' : 'Không thể mua', 'Thi đấu thêm để nhận thưởng PT Coin', 'bad', 1600);
      return;
    }
    const eq = type === 'shoe' ? getShoe(id) : getRacket(id);
    showToast('Mua & Trang bị thành công!', `${eq.name} đã cập nhật lên 3D`, 'gold', 1700);
  } else if (act === 'equip') {
    const res = game.equipEquipment(type, id);
    if (!res) return;
    Sound.play('click');
    const eq = type === 'shoe' ? getShoe(id) : getRacket(id);
    showToast('Đã thay trang bị!', `${eq.name} hiển thị ngay trên sân`, 'good', 1400);
  }
  updateCoinUI();
  updateGearUI();
  renderShop(shopTab, shopFilter);
  renderLoadout();
  renderAIPreview(game.settings.botId);
  saveSettings();
}

function renderShopInspector(item, type) {
  if (!dom.shopInspector || !item || !game) return;
  const ownedList = type === 'shoe' ? (game.settings.ownedShoes || STARTER_OWNED_SHOES) : (game.settings.ownedRackets || STARTER_OWNED_RACKETS);
  const equippedId = type === 'shoe' ? game.settings.shoeId : game.settings.racketId;
  const owned = ownedList.includes(item.id);
  const equipped = equippedId === item.id;
  const base = normalizeStats(game.settings.playerStats || STAT_PRESETS[0].stats);
  const otherRk = type === 'racket' ? item : getRacket(game.settings.racketId);
  const otherSh = type === 'shoe' ? item : getShoe(game.settings.shoeId);
  const previewEff = computeEffectiveStats(base, otherRk, otherSh);
  const btnCls = equipped ? 'on' : owned ? 'eq' : 'buy';
  const btnTxt = equipped ? 'Đang trang bị ✓' : owned ? 'Trang bị ngay' : `Mua ngay · ${item.price.toLocaleString('en-US')} PT Coin`;
  const act = equipped ? 'none' : owned ? 'equip' : 'buy';

  const barsHtml = STAT_KEYS.map((k) => {
    const d = (item.stats && item.stats[k]) || 0;
    const t = previewEff.total[k];
    const b = clamp(base[k], 0, 100);
    const dw = clamp(Math.abs(d), 0, 100);
    const dLeft = d >= 0 ? Math.min(100, b) : Math.max(0, b - dw);
    const baseDraw = d >= 0 ? b : Math.max(0, b - dw);
    const dBadge = d > 0 ? `<span class="lb-delta-pos">+${d}</span>` : d < 0 ? `<span class="lb-delta-neg">${d}</span>` : '';
    return `
      <div class="lb-row">
        <div class="lb-top"><span class="lb-name">${STAT_META[k].icon} ${STAT_META[k].label}</span><span class="lb-nums">${dBadge}<b>${t}</b></span></div>
        <div class="lb-track">
          <div class="lb-seg base" style="left:0;width:${baseDraw}%"></div>
          ${d !== 0 ? `<div class="lb-seg ${d > 0 ? 'pos' : 'neg'}" style="left:${dLeft}%;width:${Math.min(dw, 100 - dLeft)}%"></div>` : ''}
        </div>
      </div>`;
  }).join('');

  dom.shopInspector.innerHTML = `
    <div class="insp-stage vfx-${item.vfx || 'control'}">
      <img src="${item.img}" alt="${item.name}">
    </div>
    <div>
      <div class="insp-brand">${item.brand} · ${type === 'shoe' ? 'GIÀY CẦU LÔNG' : 'VỢT CẦU LÔNG'}</div>
      <div class="insp-name">${item.name}</div>
    </div>
    <div class="insp-desc">${item.desc || item.style}</div>
    <div class="insp-meta-row">
      <span class="insp-tag">${item.style}</span>
      <span class="insp-tag">${item.colorLabel}</span>
      <span class="insp-tag vfx">✨ ${item.vfxLabel}</span>
    </div>
    <div class="insp-bars">${barsHtml}</div>
    <button type="button" class="btn cta-lg shop-btn ${btnCls}" data-insp-action="${act}" ${equipped ? 'disabled' : ''}>${btnTxt}</button>`;

  const cta = dom.shopInspector.querySelector('[data-insp-action]');
  if (cta) {
    cta.addEventListener('click', () => {
      Sound.init();
      performShopAction(act, type, item.id);
    });
  }
}

const SHOP_BRANDS = [
  { id: 'all', lbl: 'Mọi hãng' },
  { id: 'Yonex', lbl: 'Yonex' },
  { id: 'Victor', lbl: 'Victor' },
  { id: 'Li-Ning', lbl: 'Li-Ning' },
];

function renderShop(tab = shopTab, filter = shopFilter, brand = shopBrand) {
  if (tab !== shopTab) {
    shopFilter = 'all';
    shopBrand = 'all';
    selectedShopId = null;
  } else {
    shopFilter = filter || 'all';
    shopBrand = brand || 'all';
  }
  shopTab = tab === 'shoe' ? 'shoe' : 'racket';
  document.querySelectorAll('.shop-tab').forEach((b) => b.classList.toggle('on', b.dataset.shopTab === shopTab));
  if (!dom.shopGrid) return;

  if (dom.shopFilters) {
    const fList = SHOP_FILTERS[shopTab] || SHOP_FILTERS.racket;
    dom.shopFilters.innerHTML = fList.map((f) => `<button type="button" class="shop-filter${shopFilter === f.id ? ' on' : ''}" data-sfilter="${f.id}">${f.lbl}</button>`).join('');
    dom.shopFilters.querySelectorAll('[data-sfilter]').forEach((b) => {
      b.addEventListener('click', () => {
        Sound.init(); Sound.play('click');
        renderShop(shopTab, b.dataset.sfilter || 'all', shopBrand);
      });
    });
  }

  if (dom.shopBrandFilters) {
    dom.shopBrandFilters.innerHTML = SHOP_BRANDS.map((br) => `<button type="button" class="shop-filter${shopBrand === br.id ? ' on' : ''}" data-sbrand="${br.id}">${br.lbl}</button>`).join('');
    dom.shopBrandFilters.querySelectorAll('[data-sbrand]').forEach((b) => {
      b.addEventListener('click', () => {
        Sound.init(); Sound.play('click');
        renderShop(shopTab, shopFilter, b.dataset.sbrand || 'all');
      });
    });
  }

  const fullList = shopTab === 'shoe' ? SHOES : RACKETS;
  const list = fullList.filter((it) => {
    const okVfx = shopFilter === 'all' || it.vfx === shopFilter;
    const okBrand = shopBrand === 'all' || String(it.brand || '').toLowerCase() === shopBrand.toLowerCase();
    return okVfx && okBrand;
  });
  const ownedList = shopTab === 'shoe' ? (game.settings.ownedShoes || STARTER_OWNED_SHOES) : (game.settings.ownedRackets || STARTER_OWNED_RACKETS);
  const equippedId = shopTab === 'shoe' ? game.settings.shoeId : game.settings.racketId;
  if (!selectedShopId || !list.some((it) => it.id === selectedShopId)) {
    selectedShopId = list.some((it) => it.id === equippedId) ? equippedId : (list[0]?.id || fullList[0]?.id);
  }
  const activeItem = fullList.find((it) => it.id === selectedShopId) || fullList[0];

  dom.shopGrid.innerHTML = list.map((item) => {
    const owned = ownedList.includes(item.id);
    const equipped = equippedId === item.id;
    const selected = item.id === selectedShopId;
    const swBg = shopTab === 'shoe' ? shoeSwatchBg(item) : racketSwatchBg(item);
    const deltas = Object.entries(item.stats || {}).map(([k, v]) => {
      const cls = v >= 0 ? 'pos' : 'neg';
      const sign = v >= 0 ? '+' : '';
      return `<span class="delta-chip ${cls}">${sign}${v} ${STAT_SHORT_LABEL[k] || k}</span>`;
    }).join('');
    const badgeHtml = equipped
      ? '<span class="shop-badge-pill eq">ĐANG DÙNG</span>'
      : owned
        ? '<span class="shop-badge-pill own">SỞ HỮU</span>'
        : '';
    const btnCls = equipped ? 'on' : owned ? 'eq' : 'buy';
    const btnTxt = equipped ? 'Đang dùng ✓' : owned ? 'Trang bị' : `${item.price.toLocaleString('en-US')}`;
    return `
      <div class="shop-card${equipped ? ' equipped' : ''}${selected ? ' selected' : ''}" data-shop-select="${item.id}">
        <div class="shop-photo-stage vfx-${item.vfx || 'control'}">
          <img class="shop-photo-img" src="${item.img}" alt="${item.name}" loading="lazy">
          ${badgeHtml}
          <span class="shop-swatch-dot" style="background:${swBg}"></span>
        </div>
        <div class="shop-title-wrap">
          <div class="shop-brand">${item.brand}</div>
          <div class="shop-name">${shortGearName(item.name)}</div>
          <div class="shop-style">${item.style}</div>
        </div>
        <div class="shop-deltas">${deltas}</div>
        <div class="shop-foot">
          <span class="shop-price${owned ? ' owned' : ''}">${owned ? 'Đã có' : `${item.price.toLocaleString('en-US')} PT`}</span>
          <button type="button" class="shop-btn ${btnCls}" data-shop-action="${equipped ? 'none' : owned ? 'equip' : 'buy'}" data-shop-type="${shopTab}" data-shop-id="${item.id}" ${equipped ? 'disabled' : ''}>${btnTxt}</button>
        </div>
      </div>`;
  }).join('');

  dom.shopGrid.querySelectorAll('[data-shop-select]').forEach((card) => {
    card.addEventListener('click', (e) => {
      if (e.target.closest('[data-shop-action]')) return;
      Sound.init(); Sound.play('click');
      selectedShopId = card.dataset.shopSelect;
      dom.shopGrid.querySelectorAll('.shop-card').forEach((c) => c.classList.toggle('selected', c === card));
      const it = fullList.find((x) => x.id === selectedShopId);
      if (it) renderShopInspector(it, shopTab);
    });
  });

  dom.shopGrid.querySelectorAll('[data-shop-action]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      Sound.init();
      selectedShopId = btn.dataset.shopId;
      performShopAction(btn.dataset.shopAction, btn.dataset.shopType, btn.dataset.shopId);
    });
  });

  renderShopInspector(activeItem, shopTab);
}

function renderLoadout() {
  if (!game) return;
  const rk = getRacket(game.settings.racketId);
  const sh = getShoe(game.settings.shoeId);
  const base = normalizeStats(game.settings.playerStats || STAT_PRESETS[0].stats);
  const eff = computeEffectiveStats(base, rk, sh);

  if (dom.loadoutEquip) {
    dom.loadoutEquip.innerHTML = `
      <div class="le-card-lg">
        <img class="le-photo" src="${rk.img}" alt="${rk.name}">
        <div><small style="color:#53f2a3;font-weight:900;font-size:11px;letter-spacing:.08em">VỢT 3D ĐANG DÙNG</small><b style="display:block;font-size:18px;color:#f8fafc;margin:2px 0">${rk.name}</b><span style="font-size:12.5px;color:#cbd5e1">${rk.style} · ${rk.vfxLabel}</span></div>
      </div>
      <div class="le-card-lg">
        <img class="le-photo" src="${sh.img}" alt="${sh.name}">
        <div><small style="color:#38bdf8;font-weight:900;font-size:11px;letter-spacing:.08em">GIÀY 3D ĐANG DÙNG</small><b style="display:block;font-size:18px;color:#f8fafc;margin:2px 0">${sh.name}</b><span style="font-size:12.5px;color:#cbd5e1">${sh.style} · ${sh.vfxLabel}</span></div>
      </div>`;
  }
  const ownRk = game.settings.ownedRackets || STARTER_OWNED_RACKETS;
  const ownSh = game.settings.ownedShoes || STARTER_OWNED_SHOES;
  if (dom.loadoutOwnedRackets) {
    dom.loadoutOwnedRackets.innerHTML = RACKETS.filter((r) => ownRk.includes(r.id)).map((r) => `
      <button type="button" class="owned-chip${r.id === rk.id ? ' on' : ''}" data-quick-eq="racket" data-eq-id="${r.id}">
        <img src="${r.img}" alt="${shortGearName(r.name)}">${shortGearName(r.name)}
      </button>`).join('');
  }
  if (dom.loadoutOwnedShoes) {
    dom.loadoutOwnedShoes.innerHTML = SHOES.filter((s) => ownSh.includes(s.id)).map((s) => `
      <button type="button" class="owned-chip${s.id === sh.id ? ' on' : ''}" data-quick-eq="shoe" data-eq-id="${s.id}">
        <img src="${s.img}" alt="${shortGearName(s.name)}">${shortGearName(s.name)}
      </button>`).join('');
  }
  document.querySelectorAll('[data-quick-eq]').forEach((btn) => {
    btn.addEventListener('click', () => {
      Sound.init(); Sound.play('click');
      performShopAction('equip', btn.dataset.quickEq, btn.dataset.eqId);
    });
  });

  if (dom.loadoutRadar) {
    dom.loadoutRadar.innerHTML = renderRadarSVG(eff.total, base, {
      size: 148,
      colorA: '#53f2a3',
      fillA: 'rgba(83,242,163,0.30)',
      colorB: '#38bdf8',
      fillB: 'rgba(56,189,248,0.14)',
    });
  }
  const trophies = (career && Array.isArray(career.trophies)) ? career.trophies : [];
  if (dom.trophyCount) dom.trophyCount.textContent = String(trophies.length);
  if (dom.trophyVaultStrip) {
    dom.trophyVaultStrip.innerHTML = trophies.length
      ? trophies.slice(0, 18).map((aw) => {
          const ico = aw.awardKind === 'medal'
            ? (aw.tier === 'gold' ? '🥇' : aw.tier === 'silver' ? '🥈' : '🥉')
            : (aw.tier === 'gold' ? '🏆' : aw.tier === 'silver' ? '🥈' : '🥉');
          return `<span class="tv-chip ${aw.tier || 'gold'}" title="${aw.eventName}">${ico} ${aw.title} · ${aw.eventName}</span>`;
        }).join('')
      : '<span class="tv-empty">Chưa có danh hiệu. Vô địch hoặc lọt Top 3 Giải đấu để trưng bày Cúp / Huy chương tại tủ kính 3D!</span>';
  }
  syncLockerRoom();
  if (dom.loadoutBars) {
    dom.loadoutBars.innerHTML = STAT_KEYS.map((k) => {
      const b = base[k];
      const t = eff.total[k];
      const d = eff.delta[k];
      const bPct = clamp(b, 0, 100);
      const dWidth = clamp(Math.abs(d), 0, 100);
      const dLeft = d >= 0 ? Math.min(100, bPct) : Math.max(0, bPct - dWidth);
      const baseDraw = d >= 0 ? bPct : Math.max(0, bPct - dWidth);
      const deltaHtml = d > 0
        ? `<span class="lb-delta-pos">+${d}</span>`
        : d < 0
          ? `<span class="lb-delta-neg">${d}</span>`
          : '';
      return `
        <div class="lb-row">
          <div class="lb-top">
            <span class="lb-name">${STAT_META[k].icon} ${STAT_META[k].label}</span>
            <span class="lb-nums">${deltaHtml}<b>${t}</b></span>
          </div>
          <div class="lb-track">
            <div class="lb-seg base" style="left:0;width:${baseDraw}%"></div>
            ${d !== 0 ? `<div class="lb-seg ${d > 0 ? 'pos' : 'neg'}" style="left:${dLeft}%;width:${Math.min(dWidth, 100 - dLeft)}%"></div>` : ''}
          </div>
        </div>`;
    }).join('');
  }
}

// ---------------- v35/v37: Sự nghiệp bền vững, Phòng 3D, BXH & Minh bạch Assist ----------------
function updateOnlineAssistBadge(g) {
  if (!dom.onlineAssistBadge) return;
  if (!g || !g.online?.active) {
    dom.onlineAssistBadge.classList.add('hidden');
    return;
  }
  const ls = g.online.localSide === 1 ? 1 : 0;
  const meOn = !!g.online.assist?.[ls];
  const oppOn = !!g.online.assist?.[1 - ls];
  if (!meOn && !oppOn) {
    dom.onlineAssistBadge.classList.add('hidden');
    return;
  }
  dom.onlineAssistBadge.textContent = meOn && oppOn
    ? '🤖 Cả 2 bật Hỗ trợ di chuyển'
    : oppOn
      ? '🤖 Đối thủ bật Hỗ trợ di chuyển'
      : '🤖 Bạn bật Hỗ trợ di chuyển';
  dom.onlineAssistBadge.classList.remove('hidden');
}

function getRankHttpBase() {
  const wsUrl = (dom.inpWsUrl?.value?.trim() || defaultWsUrl());
  return wsUrl.replace(/^wss:/i, 'https:').replace(/^ws:/i, 'http:').replace(/\/ws\/?$/i, '');
}

function setRankSyncUI(ok, text) {
  if (!dom.rankSyncStatus) return;
  dom.rankSyncStatus.textContent = text;
  dom.rankSyncStatus.classList.toggle('ok', !!ok);
}

function careerPayload() {
  if (!career) return null;
  career.name = game?.settings?.playerName || career.name;
  career.country = game?.settings?.playerCountry || career.country;
  return {
    playerId: career.playerId,
    name: career.name,
    country: career.country,
    rankPts: career.rankPts,
    elo: career.elo,
    trophies: (career.trophies || []).length,
    wins: (career.botWins || 0) + (career.onlineWins || 0),
    losses: (career.botLosses || 0) + (career.onlineLosses || 0),
    onlineWins: career.onlineWins || 0,
    onlineLosses: career.onlineLosses || 0,
  };
}

function applyServerBotList(botsArr) {
  if (!Array.isArray(botsArr) || botsArr.length === 0) return;
  const map = {};
  for (const item of botsArr) {
    if (item && typeof item.botId === 'string') map[item.botId] = item;
  }
  serverBotRankMap = map;
  if (dom.menuViewRanking && !dom.menuViewRanking.classList.contains('hidden')) renderRankingView();
}

function getEffectiveBotRankMap() {
  return serverBotRankMap || localBotStore.bots;
}

async function syncTournamentBotsToServer(report) {
  if (!report || !report.tournId) return false;
  if (online.connected) online.syncTournamentBots(report);
  try {
    const res = await fetch(`${getRankHttpBase()}/api/leaderboard/tournament`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(report),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    pendingBotTourns = pendingBotTourns.filter((p) => p.tournId !== report.tournId);
    savePendingBotTournaments(pendingBotTourns);
    if (data && Array.isArray(data.bots)) applyServerBotList(data.bots);
    return true;
  } catch (e) {
    return false;
  }
}

async function flushPendingBotTournaments() {
  if (flushingBotTourns || !Array.isArray(pendingBotTourns) || pendingBotTourns.length === 0) return;
  flushingBotTourns = true;
  try {
    const queue = pendingBotTourns.slice();
    for (const report of queue) {
      const ok = await syncTournamentBotsToServer(report);
      if (!ok) break;
    }
  } finally {
    flushingBotTourns = false;
  }
}

async function syncCareerToServer(showNotice = false) {
  const payload = careerPayload();
  if (!payload) return false;
  if (online.connected) online.syncRank(payload);
  setRankSyncUI(false, 'Đang đồng bộ...');
  try {
    const res = await fetch(`${getRankHttpBase()}/api/leaderboard`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (data && Array.isArray(data.list)) {
      onlineRankList = data.list;
      if (Array.isArray(data.bots) && data.bots.length > 0) applyServerBotList(data.bots);
      else if (dom.menuViewRanking && !dom.menuViewRanking.classList.contains('hidden')) renderRankingView();
    }
    flushPendingBotTournaments();
    setRankSyncUI(true, 'Đã đồng bộ toàn cầu ✓');
    if (showNotice) showToast('Đã đồng bộ BXH Toàn cầu!', `${payload.name} · ${payload.rankPts.toLocaleString('en-US')} BWF · ELO ${payload.elo}`, 'good', 1700);
    return true;
  } catch (e) {
    setRankSyncUI(false, 'Lưu cục bộ (server đang ngủ)');
    if (showNotice) showToast('Chưa đồng bộ được server', 'Đã giữ nguyên hồ sơ cục bộ, thử lại sau ít giây', 'bad', 1800);
    return false;
  }
}

async function fetchServerLeaderboard() {
  try {
    const res = await fetch(`${getRankHttpBase()}/api/leaderboard`, { cache: 'no-store' });
    if (!res.ok) return;
    const data = await res.json();
    if (data && Array.isArray(data.list)) {
      onlineRankList = data.list;
      setRankSyncUI(true, `Đã đồng bộ (${data.list.length} VĐV)`);
      if (Array.isArray(data.bots) && data.bots.length > 0) applyServerBotList(data.bots);
      else if (dom.menuViewRanking && !dom.menuViewRanking.classList.contains('hidden')) renderRankingView();
    }
    flushPendingBotTournaments();
  } catch (e) {
    setRankSyncUI(false, 'Lưu cục bộ');
  }
}

function ensureLockerRoom() {
  if (lockerRoom || !dom.lockerCanvas) return lockerRoom;
  lockerRoom = new LockerRoom3D(dom.lockerCanvas);
  return lockerRoom;
}

function syncLockerRoom() {
  if (!lockerRoom || !lockerRoom.ok || !game) return;
  lockerRoom.setData({
    ownedRackets: game.settings.ownedRackets || STARTER_OWNED_RACKETS,
    ownedShoes: game.settings.ownedShoes || STARTER_OWNED_SHOES,
    racketId: game.settings.racketId,
    shoeId: game.settings.shoeId,
    trophies: (career && Array.isArray(career.trophies)) ? career.trophies : [],
  });
}

function openCeremonyModal(ceremony, ptsDelta = 0, netDelta = null) {
  if (!dom.ceremonyModal || !ceremony) return;
  const isMedal = ceremony.awardKind === 'medal';
  if (dom.ceremonyBadge) dom.ceremonyBadge.textContent = isMedal ? 'TRAO HUY CHƯƠNG · TRỰC TIẾP TRÊN SÂN ĐẤU' : 'TRAO CÚP VÔ ĐỊCH · TRỰC TIẾP TRÊN SÂN ĐẤU';
  if (dom.ceremonyTitle) dom.ceremonyTitle.textContent = ceremony.title || 'Vô địch';
  if (dom.ceremonySub) dom.ceremonySub.textContent = ceremony.eventName || 'PHUOC THANH OPEN 2027';
  if (dom.ceremonyPts) dom.ceremonyPts.textContent = `+${(ptsDelta || 0).toLocaleString('en-US')} BWF`;
  if (dom.ceremonyPtsSub) {
    if (netDelta !== null && netDelta < ptsDelta) {
      dom.ceremonyPtsSub.textContent = netDelta > 0
        ? `+${netDelta.toLocaleString('en-US')} điểm thực cộng (thay slot Top 10)`
        : 'Không tăng tổng (dưới sàn Top 10 hiện tại)';
      dom.ceremonyPtsSub.classList.remove('hidden');
    } else {
      dom.ceremonyPtsSub.classList.add('hidden');
    }
  }
  if (dom.ceremonyPodiumBadges && Array.isArray(ceremony.podium)) {
    const p1 = ceremony.podium[0] || { name: '—', country: 'VN' };
    const p2 = ceremony.podium[1] || { name: '—', country: 'CN' };
    const p3 = ceremony.podium[2] || { name: '—', country: 'JP' };
    const card = (cls, medal, p) => {
      const c = getCountryInfo(p.country);
      return `<div class="pb-card ${cls}"><small>${medal}</small><b><span class="flag" style="width:16px;height:11px;vertical-align:middle;margin-right:4px">${c.flag}</span>${p.name}</b></div>`;
    };
    dom.ceremonyPodiumBadges.innerHTML = card('p2', '🥈 HẠNG 2', p2) + card('p1', '🥇 HẠNG 1', p1) + card('p3', '🥉 HẠNG 3', p3);
  }
  // Ẩn HUD trận đấu để sân khấu lễ trao giải 3D hiện trọn màn hình kiểu truyền hình BWF
  if (dom.hud) dom.hud.classList.add('hidden');
  if (dom.menu) dom.menu.classList.add('hidden');
  if (dom.over) dom.over.classList.add('hidden');
  dom.ceremonyModal.classList.remove('hidden');
  if (ceremony.arena && renderer && typeof renderer.setArena === 'function') {
    renderer.setArena(ceremony.arena);
  }
  if (renderer && typeof renderer.startOnCourtCeremony === 'function') {
    renderer.startOnCourtCeremony(ceremony, game);
  }
}

function closeCeremonyModal(showOver = false) {
  if (dom.ceremonyModal) dom.ceremonyModal.classList.add('hidden');
  if (podiumScene) podiumScene.stop();
  if (renderer && typeof renderer.stopOnCourtCeremony === 'function') {
    renderer.stopOnCourtCeremony();
  }
  pendingCeremony = null;
  pendingCeremonyNet = null;
  if (showOver && game && game.state === 'over' && dom.over) {
    dom.over.classList.remove('hidden');
  }
}

function renderRankingView() {
  if (!dom.rankingHero || !dom.rankingBody) return;
  if (!career) career = loadCareer(game?.settings?.playerName, game?.settings?.playerCountry);
  career.name = game?.settings?.playerName || career.name;
  career.country = game?.settings?.playerCountry || career.country;

  const bwf = computeBwfRanking(career);
  const globalRows = buildGlobalLeaderboard(career, onlineRankList, getEffectiveBotRankMap());
  const myGlobal = globalRows.find((r) => r.isMe) || { rank: globalRows.length, tier: getRankTier(career.rankPts) };
  const myFlag = getCountryInfo(career.country).flag;
  const totalW = (career.botWins || 0) + (career.onlineWins || 0);
  const totalL = (career.botLosses || 0) + (career.onlineLosses || 0);

  dom.rankingHero.innerHTML = `
    <div class="rk-rank-num"><small>HẠNG TG</small>#${myGlobal.rank}</div>
    <div class="rk-hero-meta">
      <b><span class="flag" style="width:20px;height:13px;vertical-align:middle;margin-right:6px">${myFlag}</span>${career.name}</b>
      <small style="color:${myGlobal.tier.color}">${myGlobal.tier.name} · Hồ sơ vĩnh viễn (không mất khi update)</small>
    </div>
    <div class="rk-hero-kpis">
      <div class="rk-kpi"><small>Điểm BWF (Top ${bwf.top10.length}/${BWF_TOP_N})</small><b>${career.rankPts.toLocaleString('en-US')}</b></div>
      <div class="rk-kpi"><small>ELO Online</small><b>${career.elo}</b></div>
      <div class="rk-kpi"><small>W – L</small><b>${totalW} – ${totalL}</b></div>
      <div class="rk-kpi"><small>Cúp/HC</small><b>${(career.trophies || []).length}</b></div>
    </div>
    <div class="bwf-rule-banner" style="grid-column:1 / -1">
      <span>📏 Chuẩn <b>BWF World Ranking</b>: Tổng <b>${BWF_TOP_N} kết quả cao nhất</b> trong <b>${BWF_WINDOW_WEEKS} tuần trượt</b> (Olympic/Worlds 14,500 · Finals 14,000 · S1000 12,000 · S750 11,000 · S500 9,200 · S300 7,000) · Cả <b>người chơi &amp; Bot BWF Pro</b> đều nhận điểm công bằng từ mọi giải đấu toàn cầu.</span>
      <span class="bwf-slot-note ${bwf.top10.length >= BWF_TOP_N ? 'warn' : ''}">${bwf.top10.length >= BWF_TOP_N ? `Sàn Top 10: ${bwf.minTop10Pts.toLocaleString('en-US')}đ` : `Đang lấp ${bwf.top10.length}/${BWF_TOP_N} slot`}</span>
    </div>`;

  if (dom.rankingTabs) {
    dom.rankingTabs.querySelectorAll('[data-rktab]').forEach((b) => {
      b.classList.toggle('on', b.dataset.rktab === rankingTab);
    });
  }

  if (rankingTab === 'career') {
    const code = exportCareerCode(career);
    const top10Html = bwf.top10.length
      ? bwf.top10.map((r, i) => `
          <tr>
            <td><b>#${i + 1}</b></td>
            <td><span class="bwf-slot-note">${r.tierTag || 'MATCH'}</span></td>
            <td>${r.eventName || '—'}</td>
            <td>${r.place ? `Hạng ${r.place}` : '—'}</td>
            <td><b>${r.pts.toLocaleString('en-US')}</b></td>
            <td>Còn ${r.weeksLeft} tuần</td>
          </tr>`).join('')
      : '<tr><td colspan="6" style="text-align:center;color:#94a3b8;padding:14px">Chưa có kết quả tính điểm trong 52 tuần gần nhất.</td></tr>';
    const histHtml = (career.history || []).length
      ? career.history.slice(0, 12).map((h) => `
          <tr>
            <td>${h.kind === 'online' ? '🌐 Online' : h.kind === 'tourn' ? '🏆 Giải đấu' : '🤖 Bot'}</td>
            <td>${h.opp || '—'}</td>
            <td>${h.won ? '<b style="color:#53f2a3">Thắng</b>' : '<span style="color:#f87171">Thua</span>'}</td>
            <td>${h.scoreStr || '—'}</td>
            <td>+${(h.ptsDelta || 0).toLocaleString('en-US')} BWF${h.counted === false ? ' <small style="color:#94a3b8">(ngoài Top 10)</small>' : ''}${h.eloDelta ? ` (${h.eloDelta > 0 ? '+' : ''}${h.eloDelta} ELO)` : ''}</td>
          </tr>`).join('')
      : '<tr><td colspan="5" style="text-align:center;color:#94a3b8;padding:18px">Chưa có trận đấu nào được ghi nhận.</td></tr>';
    dom.rankingBody.innerHTML = `
      <div class="career-backup-box">
        <div class="owned-head">SAO LƯU &amp; KHÔI PHỤC HỒ SƠ (CHUYỂN MÁY / GIỮ VĨNH VIỄN)</div>
        <textarea id="inpCareerCode" class="career-code-input" spellcheck="false">${code}</textarea>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="mini-btn" id="btnCopyCareer">📋 Sao chép mã sao lưu</button>
          <button type="button" class="mini-btn" id="btnImportCareer">📥 Khôi phục từ mã</button>
        </div>
      </div>
      <div class="owned-head" style="margin:8px 0 6px">TOP ${BWF_TOP_N} KẾT QUẢ TÍNH ĐIỂM BWF (${BWF_WINDOW_WEEKS} TUẦN TRƯỢT · ${bwf.expiredCount} HẾT HẠN)</div>
      <table class="rank-table"><thead><tr><th>Slot</th><th>Cấp độ</th><th>Giải / Trận</th><th>Hạng</th><th>Điểm BWF</th><th>Thời hạn</th></tr></thead><tbody>${top10Html}</tbody></table>
      <div class="owned-head" style="margin:10px 0 6px">LỊCH SỬ GẦN ĐÂY</div>
      <table class="rank-table"><thead><tr><th>Chế độ</th><th>Đối thủ / Giải</th><th>KQ</th><th>Tỉ số</th><th>Điểm</th></tr></thead><tbody>${histHtml}</tbody></table>`;
    const btnCopy = document.getElementById('btnCopyCareer');
    const btnImp = document.getElementById('btnImportCareer');
    const inp = document.getElementById('inpCareerCode');
    if (btnCopy && inp) {
      btnCopy.addEventListener('click', () => {
        navigator.clipboard?.writeText(inp.value).catch(() => {});
        showToast('Đã sao chép mã hồ sơ!', 'Lưu giữ mã này để khôi phục điểm BWF & Cúp mọi lúc', 'good', 1800);
      });
    }
    if (btnImp && inp) {
      btnImp.addEventListener('click', () => {
        const parsed = importCareerCode(inp.value);
        if (!parsed) { showToast('Mã sao lưu không hợp lệ!', 'Mã phải bắt đầu bằng SA27:', 'bad', 1600); return; }
        career = parsed;
        saveCareer(career);
        syncCareerToServer();
        renderRankingView();
        renderLoadout();
        showToast('Khôi phục hồ sơ thành công!', `${career.rankPts.toLocaleString('en-US')} BWF · ${(career.trophies || []).length} danh hiệu`, 'gold', 1900);
      });
    }
    return;
  }

  const list = rankingTab === 'online' ? buildOnlineLeaderboard(career, onlineRankList) : globalRows;
  const bodyHtml = list.map((r) => {
    const fl = getCountryInfo(r.country).flag;
    const tag = r.isBot ? '<span class="rk-tag-bot">BWF PRO</span>' : (r.isMe ? '<span class="rk-tag-live">BẠN</span>' : '<span class="rk-tag-live">ONLINE</span>');
    return `<tr class="${r.isMe ? 'me' : ''}">
      <td><b>#${r.rank}</b></td>
      <td><span class="flag" style="width:18px;height:12px;vertical-align:middle;margin-right:6px">${fl}</span>${r.name}${tag}</td>
      <td><span style="color:${r.tier.color};font-weight:700">${r.tier.name}</span></td>
      <td>${r.wins}-${r.losses}</td>
      <td>${r.trophies}</td>
      <td><b>${rankingTab === 'online' ? r.elo : r.rankPts.toLocaleString('en-US')}</b></td>
    </tr>`;
  }).join('');
  dom.rankingBody.innerHTML = `<table class="rank-table"><thead><tr><th>Hạng</th><th>Tay vợt</th><th>Đẳng cấp</th><th>W-L</th><th>Cúp/HC</th><th>${rankingTab === 'online' ? 'ELO' : 'Điểm BWF'}</th></tr></thead><tbody>${bodyHtml}</tbody></table>`;
}

function hideVsBanner() {
  clearTimeout(vsTimer);
  vsTimer = null;
  if (dom.vsBanner) dom.vsBanner.classList.add('hidden');
}

function showVsBanner(g) {
  if (!dom.vsBanner) return;
  hideVsBanner();
  const p0 = g.players[0];
  const p1 = g.players[1];
  const c0 = getCountryInfo(p0.country);
  const c1 = getCountryInfo(p1.country);
  const rk0 = getRacket(p0.racketId);
  const sh0 = getShoe(p0.shoeId);
  const rk1 = getRacket(p1.racketId);
  const sh1 = getShoe(p1.shoeId);
  dom.vsFlag0.innerHTML = c0.flag;
  dom.vsCode0.textContent = c0.code3;
  dom.vsName0.textContent = p0.name;
  dom.vsGear0.innerHTML = `
    <span class="vs-gear-row"><span class="hgp-swatch split" style="background:${racketSwatchBg(rk0)}"></span>${shortGearName(rk0.name)}</span>
    <span class="vs-gear-row"><span class="hgp-swatch" style="background:${shoeSwatchBg(sh0)}"></span>${shortGearName(sh0.name)}</span>`;
  dom.vsFlag1.innerHTML = c1.flag;
  dom.vsCode1.textContent = c1.code3;
  dom.vsName1.textContent = p1.name;
  dom.vsGear1.innerHTML = `
    <span class="vs-gear-row">${shortGearName(rk1.name)}<span class="hgp-swatch split" style="background:${racketSwatchBg(rk1)}"></span></span>
    <span class="vs-gear-row">${shortGearName(sh1.name)}<span class="hgp-swatch" style="background:${shoeSwatchBg(sh1)}"></span></span>`;
  dom.vsBanner.classList.remove('hidden');
  vsTimer = setTimeout(hideVsBanner, 2150);
}

function finishIntro() {
  if (introDone) return;
  introDone = true;
  introTimers.forEach((id) => clearTimeout(id));
  introTimers = [];
  renderer.skipIntro();
  if (dom.introOverlay) {
    dom.introOverlay.classList.add('is-shrinking');
    dom.introOverlay.classList.add('is-done');
    setTimeout(() => dom.introOverlay.classList.add('hidden'), 520);
  }
  dom.menu.classList.remove('menu-waiting');
  dom.menu.classList.add('menu-enter');
}

function runIntroSequence() {
  if (!dom.introOverlay || initialMenuView !== 'hub') {
    finishIntro();
    return;
  }
  renderer.startIntro();
  Sound.play('intro_whoosh');
  introTimers.push(setTimeout(() => {
    if (!introDone && dom.introOverlay) dom.introOverlay.classList.add('is-shrinking');
  }, 2400));
  introTimers.push(setTimeout(finishIntro, 3050));
}

if (dom.selCountry) {
  dom.selCountry.innerHTML = COUNTRIES.map((c) => `<option value="${c.code}">${c.name} (${c.code3})</option>`).join('');
}
loadSettings();
career = loadCareer(game.settings.playerName, game.settings.playerCountry);
setTimeout(() => syncCareerToServer(false), 900);
// Đọc tham số URL ?ws=wss://...&room=CODE để chia sẻ link đấu Online 1v1
let initialMenuView = 'hub';
try {
  const params = new URLSearchParams(window.location.search);
  const wsParam = params.get('ws');
  const roomParam = params.get('room');
  if (wsParam) {
    dom.inpWsUrl.value = wsParam.trim();
    saveSettings();
  }
  if (roomParam) {
    dom.inpRoomCode.value = roomParam.trim().toUpperCase();
    initialMenuView = 'online';
  }
} catch (e) {}
syncSettingsUI();
loadTournament();
renderBotGrid();
renderDrillGrid();
renderTournModeGrid();
renderTournamentView();
renderShop('racket');
renderLoadout();
showSetTab('control');
game.applyProfile();
ui.onScore(game);
renderHighlightsList(game);
runIntroSequence();

dom.inpWsUrl.placeholder = defaultWsUrl();
dom.inpName.addEventListener('input', () => {
  game.settings.playerName = dom.inpName.value.trim() || 'Trần Minh Khoa';
  online.setProfile(game.settings.playerName, game.settings.playerCountry || 'VN');
  syncHubProfile();
  saveSettings();
});
if (dom.selCountry) {
  dom.selCountry.addEventListener('change', () => {
    Sound.init();
    Sound.play('click');
    game.settings.playerCountry = getCountryInfo(dom.selCountry.value).code;
    syncCountryUI();
    syncHubProfile();
    game.applyProfile();
    ui.onScore(game);
    online.setProfile(game.settings.playerName, game.settings.playerCountry);
    saveSettings();
  });
}
dom.inpWsUrl.addEventListener('change', saveSettings);

document.querySelectorAll('.seg[data-key] button').forEach((btn) => {
  btn.addEventListener('click', () => {
    Sound.init();
    Sound.play('click');
    const seg = btn.closest('.seg');
    const key = seg.dataset.key;
    const v = btn.dataset.v;
    game.settings[key] = key === 'points' || key === 'games' ? parseInt(v, 10) : v;
    seg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === btn));
    if (key === 'diff') game.applyProfile();
    if (key === 'quality') renderer.setQuality(v);
    if (key === 'arena') {
      document.querySelectorAll(`.seg[data-key="arena"] button`).forEach((b) => b.classList.toggle('on', b.dataset.v === v));
      renderer.setArena(v);
      const ar = ARENA_THEMES[v];
      if (ar) showToast(`Đấu trường: ${ar.name}`, ar.sub, 'gold', 1300);
    }
    if (key === 'btnLayout' && dom.actionCluster) dom.actionCluster.classList.toggle('layout-wide', v === 'wide');
    renderSetPreview(activeSetTab);
    saveSettings();
  });
});

dom.optAutoHL.addEventListener('change', () => { Sound.init(); game.settings.autoHighlight = dom.optAutoHL.checked; renderSetPreview(activeSetTab); saveSettings(); });
dom.optHint.addEventListener('change', () => { Sound.init(); game.settings.hint = dom.optHint.checked; renderSetPreview(activeSetTab); saveSettings(); });
function applyAssistSetting(enabled) {
  const flag = !!enabled;
  game.settings.assist = flag;
  if (dom.optAssist) dom.optAssist.checked = flag;
  if (dom.optOnlineAssist) dom.optOnlineAssist.checked = flag;
  online.setProfile(game.settings.playerName, game.settings.playerCountry || 'VN', { assist: flag, elo: career?.elo || 1000 });
  if (game.online.active) game.setOnlineAssist(game.online.localSide, flag, false);
  renderSetPreview(activeSetTab);
  saveSettings();
}
dom.optAssist.addEventListener('change', () => { Sound.init(); applyAssistSetting(dom.optAssist.checked); });
if (dom.optOnlineAssist) {
  dom.optOnlineAssist.addEventListener('change', () => {
    Sound.init(); Sound.play('click');
    applyAssistSetting(dom.optOnlineAssist.checked);
    showToast(
      dom.optOnlineAssist.checked ? 'Đã bật Hỗ trợ di chuyển (Online)' : 'Đã tắt Hỗ trợ di chuyển (Online)',
      dom.optOnlineAssist.checked ? 'Đối thủ sẽ nhận thông báo công khai trong trận' : 'Chế độ tự điều khiển 100%',
      dom.optOnlineAssist.checked ? 'gold' : 'good',
      1700,
    );
  });
}
if (dom.btnSyncRank) {
  dom.btnSyncRank.addEventListener('click', () => {
    Sound.init(); Sound.play('click');
    syncCareerToServer(true);
  });
}
dom.optSound.addEventListener('change', () => {
  Sound.init();
  game.settings.sound = dom.optSound.checked;
  Sound.enabled = game.settings.sound;
  Commentary.soundEnabled = game.settings.sound;
  if (!Sound.enabled) Commentary.stop();
  renderSetPreview(activeSetTab);
  saveSettings();
  if (Sound.enabled) Sound.play('click');
});
if (dom.optReachZone) dom.optReachZone.addEventListener('change', () => { Sound.init(); game.settings.reachZone = dom.optReachZone.checked; renderSetPreview(activeSetTab); saveSettings(); });
if (dom.optShowFps) dom.optShowFps.addEventListener('change', () => {
  Sound.init();
  game.settings.showFps = dom.optShowFps.checked;
  if (dom.fpsBadge) dom.fpsBadge.classList.toggle('hidden', !game.settings.showFps);
  renderSetPreview(activeSetTab);
  saveSettings();
});
if (dom.optCutscenes) dom.optCutscenes.addEventListener('change', () => { Sound.init(); game.settings.cutscenes = dom.optCutscenes.checked; renderSetPreview(activeSetTab); saveSettings(); });
if (dom.optCrowdAudio) dom.optCrowdAudio.addEventListener('change', () => {
  Sound.init();
  game.settings.crowdAudio = dom.optCrowdAudio.checked;
  Sound.crowdEnabled = game.settings.crowdAudio;
  renderSetPreview(activeSetTab);
  saveSettings();
});
if (dom.optCommentary) dom.optCommentary.addEventListener('change', () => {
  Sound.init();
  Commentary.init();
  game.settings.commentary = dom.optCommentary.checked;
  Commentary.enabled = game.settings.commentary;
  if (!Commentary.enabled) {
    Commentary.stop();
    if (dom.commTicker) dom.commTicker.classList.add('hidden');
  } else {
    Commentary.speak('English BWF commentary is live!', 3, 'test');
  }
  renderSetPreview(activeSetTab);
  saveSettings();
});
if (dom.optVibrate) dom.optVibrate.addEventListener('change', () => { Sound.init(); game.settings.vibrate = dom.optVibrate.checked; renderSetPreview(activeSetTab); saveSettings(); });
if (dom.btnResetSettings) dom.btnResetSettings.addEventListener('click', () => {
  Sound.init(); Sound.play('click');
  Object.assign(game.settings, {
    quality: 'medium', camera: 'broadcast', arena: 'ptnex', hint: true, assist: false, autoHighlight: true,
    sound: true, reachZone: true, showFps: false, cutscenes: true, crowdAudio: true, commentary: true,
    vibrate: false, joyMode: 'fixed', btnLayout: 'default',
  });
  syncSettingsUI();
  saveSettings();
  showToast('Đã khôi phục cài đặt mặc định', '', 'good', 1200);
});
document.querySelectorAll('.set-tab').forEach((btn) => {
  btn.addEventListener('click', () => {
    Sound.init(); Sound.play('click');
    showSetTab(btn.dataset.setTab || 'control');
  });
});

// ---------------- Điều hướng Menu Hub & Quick Nav Liquid Glass ----------------
const MENU_VIEWS = {
  hub: 'menuViewHub',
  tournament: 'menuViewTournament',
  shop: 'menuViewShop',
  loadout: 'menuViewLoadout',
  ranking: 'menuViewRanking',
  ai: 'menuViewAI',
  train: 'menuViewTrain',
  online: 'menuViewOnline',
  settings: 'menuViewSettings',
};
function showMenuView(view = 'hub') {
  const target = MENU_VIEWS[view] ? view : 'hub';
  for (const [k, domKey] of Object.entries(MENU_VIEWS)) {
    if (dom[domKey]) dom[domKey].classList.toggle('hidden', k !== target);
  }
  const isHome = target === 'hub';
  if (dom.menu) {
    dom.menu.classList.toggle('is-home', isHome);
    dom.menu.classList.toggle('is-subview', !isHome);
  }
  if (dom.menuPanel) dom.menuPanel.classList.toggle('is-settings', target === 'settings');
  document.querySelectorAll('.qnav-btn').forEach((b) => b.classList.toggle('on', b.dataset.qnav === target));
  if (target === 'ai') renderAIPreview(game.settings.botId);
  if (target === 'tournament') renderTournamentView();
  if (target === 'shop') renderShop(shopTab, shopFilter);
  if (target === 'loadout') {
    ensureLockerRoom();
    renderLoadout();
    lockerRoom?.start();
    setTimeout(() => lockerRoom?.resize(), 30);
  } else {
    lockerRoom?.stop();
  }
  if (target === 'ranking') {
    renderRankingView();
    syncCareerToServer(false);
  }
  if (target === 'settings') showSetTab(activeSetTab);
  if (target === 'online' && !online.connected && !online.connecting) {
    online.setProfile(game.settings.playerName, game.settings.playerCountry || 'VN', { assist: !!game.settings.assist, elo: career?.elo || 1000 });
    online.connect(dom.inpWsUrl.value.trim() || defaultWsUrl());
  }
}
showMenuView(initialMenuView);

const b27Items = document.querySelectorAll('.b27-item');
b27Items.forEach((item) => {
  const setActive = () => b27Items.forEach((x) => x.classList.toggle('active', x === item));
  item.addEventListener('pointerenter', setActive);
  item.addEventListener('focus', setActive);
});

if (dom.btnHubTournament) dom.btnHubTournament.addEventListener('click', () => { Sound.init(); Sound.play('click'); showMenuView('tournament'); });
const bindTournSeg = (el, setter) => {
  if (!el) return;
  el.querySelectorAll('button').forEach((b) => {
    b.addEventListener('click', () => {
      Sound.init(); Sound.play('click');
      el.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
      setter(b.dataset.tv);
    });
  });
};
bindTournSeg(dom.tournDiff, (v) => { tournDraftDiff = v; });
bindTournSeg(dom.tournPoints, (v) => { tournDraftPoints = parseInt(v, 10) || 11; });
bindTournSeg(dom.tournGames, (v) => { tournDraftGames = parseInt(v, 10) || 1; });
bindTournSeg(dom.tournRegion, (v) => {
  tournDraftRegion = v;
  if (tournDraftMode === 'regional' && dom.inpTournName) {
    dom.inpTournName.value = `KHU VỰC ${REGIONS[v]?.label?.toUpperCase() || 'ĐNÁ'}`;
  }
});
if (dom.btnCreateTourn) dom.btnCreateTourn.addEventListener('click', () => {
  Sound.init(); Sound.play('click');
  activeTourn = createTournament({
    mode: tournDraftMode,
    region: tournDraftRegion,
    name: dom.inpTournName?.value || 'PHUOC THANH OPEN 2027',
    diff: tournDraftDiff,
    points: tournDraftPoints,
    games: tournDraftGames,
    playerName: game.settings.playerName,
    playerCountry: game.settings.playerCountry,
  });
  saveTournament();
  renderTournamentView(false);
  showToast(`Đã tạo giải: ${activeTourn.name}`, 'Sẵn sàng thi đấu vòng đầu!', 'gold', 1500);
});
if (dom.lockerCamBar) {
  dom.lockerCamBar.querySelectorAll('[data-lcam]').forEach((b) => {
    b.addEventListener('click', () => {
      Sound.init(); Sound.play('click');
      dom.lockerCamBar.querySelectorAll('[data-lcam]').forEach((x) => x.classList.toggle('on', x === b));
      ensureLockerRoom();
      lockerRoom?.setPreset(b.dataset.lcam || 'overview');
    });
  });
}
if (dom.rankingTabs) {
  dom.rankingTabs.querySelectorAll('[data-rktab]').forEach((b) => {
    b.addEventListener('click', () => {
      Sound.init(); Sound.play('click');
      rankingTab = b.dataset.rktab || 'global';
      renderRankingView();
    });
  });
}
if (dom.btnCeremonyClose) dom.btnCeremonyClose.addEventListener('click', () => { Sound.init(); Sound.play('click'); closeCeremonyModal(true); });
if (dom.btnCeremonyVault) dom.btnCeremonyVault.addEventListener('click', () => {
  Sound.init(); Sound.play('click');
  closeCeremonyModal(false);
  goMenu();
  showMenuView('loadout');
  if (dom.lockerCamBar) {
    dom.lockerCamBar.querySelectorAll('[data-lcam]').forEach((x) => x.classList.toggle('on', x.dataset.lcam === 'trophies'));
  }
  lockerRoom?.setPreset('trophies');
});
window.addEventListener('resize', () => { lockerRoom?.resize(); });
if (dom.btnNewTourn) dom.btnNewTourn.addEventListener('click', () => { Sound.init(); Sound.play('click'); renderTournamentView(true); });
if (dom.btnResetTourn) dom.btnResetTourn.addEventListener('click', () => { Sound.init(); Sound.play('click'); renderTournamentView(true); });
if (dom.btnPlayTournMatch) dom.btnPlayTournMatch.addEventListener('click', startTournamentMatch);
if (dom.btnOverTournament) dom.btnOverTournament.addEventListener('click', () => {
  goMenu();
  showMenuView('tournament');
});

document.querySelectorAll('[data-qnav]').forEach((btn) => {
  btn.addEventListener('click', () => {
    Sound.init(); Sound.play('click');
    showMenuView(btn.dataset.qnav || 'hub');
  });
});
  document.querySelectorAll('.shop-tab').forEach((btn) => {
  btn.addEventListener('click', () => {
    Sound.init(); Sound.play('click');
    renderShop(btn.dataset.shopTab || 'racket');
    if (dom.shopGrid) dom.shopGrid.scrollTop = 0;
  });
});
if (dom.btnLoadoutTune) dom.btnLoadoutTune.addEventListener('click', openStatsModal);
if (dom.btnLoadoutToShop) dom.btnLoadoutToShop.addEventListener('click', () => { Sound.init(); Sound.play('click'); showMenuView('shop'); });
if (dom.introOverlay) dom.introOverlay.addEventListener('click', () => { Sound.init(); finishIntro(); });
if (dom.vsBanner) dom.vsBanner.addEventListener('click', hideVsBanner);

if (dom.btnHubAI) dom.btnHubAI.addEventListener('click', () => { Sound.init(); Sound.play('click'); showMenuView('ai'); });
if (dom.btnHubTrain) dom.btnHubTrain.addEventListener('click', () => { Sound.init(); Sound.play('click'); renderDrillGrid(); showMenuView('train'); });
if (dom.btnHubOnline) dom.btnHubOnline.addEventListener('click', () => { Sound.init(); Sound.play('click'); showMenuView('online'); });
if (dom.btnHubSettings) dom.btnHubSettings.addEventListener('click', () => { Sound.init(); Sound.play('click'); showMenuView('settings'); });
if (dom.btnHubProfileEdit) dom.btnHubProfileEdit.addEventListener('click', () => { Sound.init(); Sound.play('click'); showMenuView('settings'); });
document.querySelectorAll('[data-menu-back]').forEach((el) => {
  el.addEventListener('click', () => { Sound.init(); Sound.play('click'); showMenuView(el.dataset.menuBack || 'hub'); });
});

dom.btnReconnect.addEventListener('click', () => {
  Sound.init();
  Sound.play('click');
  online.setProfile(game.settings.playerName, game.settings.playerCountry || 'VN', { assist: !!game.settings.assist, elo: career?.elo || 1000 });
  online.connect(dom.inpWsUrl.value.trim() || defaultWsUrl());
});

dom.btnCreateRoom.addEventListener('click', () => {
  Sound.init(); Sound.play('click');
  if (!online.connected) { online.connect(dom.inpWsUrl.value.trim() || defaultWsUrl()); dom.onlineError.textContent = 'Đang kết nối server, vui lòng bấm lại.'; return; }
  online.createRoom({ name: game.settings.playerName, country: game.settings.playerCountry || 'VN', assist: !!game.settings.assist, elo: career?.elo || 1000 }, {
    points: game.settings.points, games: game.settings.games, speed: game.settings.speed,
  });
});

dom.btnQuickMatch.addEventListener('click', () => {
  Sound.init(); Sound.play('click');
  if (!online.connected) { online.connect(dom.inpWsUrl.value.trim() || defaultWsUrl()); dom.onlineError.textContent = 'Đang kết nối server, vui lòng bấm lại.'; return; }
  online.quickMatch({ name: game.settings.playerName, country: game.settings.playerCountry || 'VN', assist: !!game.settings.assist, elo: career?.elo || 1000 }, {
    points: game.settings.points, games: game.settings.games, speed: game.settings.speed,
  });
});

dom.btnJoinRoom.addEventListener('click', () => {
  Sound.init(); Sound.play('click');
  const code = dom.inpRoomCode.value.trim().toUpperCase();
  if (!code) { dom.onlineError.textContent = 'Vui lòng nhập mã phòng.'; return; }
  if (!online.connected) { online.connect(dom.inpWsUrl.value.trim() || defaultWsUrl()); dom.onlineError.textContent = 'Đang kết nối server, vui lòng bấm lại.'; return; }
  online.joinRoom(code, { name: game.settings.playerName, country: game.settings.playerCountry || 'VN', assist: !!game.settings.assist, elo: career?.elo || 1000 });
});

dom.btnCopyCode.addEventListener('click', () => {
  const code = dom.roomCodeText.textContent.trim();
  if (!code || code === 'QUEUE') return;
  navigator.clipboard?.writeText(code).catch(() => {});
  showToast(`Đã sao chép mã: ${code}`, 'Gửi mã này cho bạn bè để vào phòng', 'good', 1600);
});

dom.btnCancelRoom.addEventListener('click', () => { Sound.init(); online.leaveRoom(); showLobbyIdle(); });

// ---------------- Modal thuộc tính 5 chỉ số & Radar đối thủ ----------------
function renderStatsModal() {
  const remain = pointsRemaining(draftStats);
  dom.statsRemain.textContent = String(remain);
  dom.statsBudgetPill.classList.toggle('low', remain <= 3);

  const match = findMatchingPreset(draftStats);
  if (match.preset) {
    presetCursor = match.index;
    dom.presetIndex.textContent = `KIỂU DÁNG ${String(match.index + 1).padStart(2, '0')} / ${String(STAT_PRESETS.length).padStart(2, '0')}`;
    dom.presetName.textContent = match.preset.name;
    dom.presetTag.textContent = match.preset.tag;
  } else {
    dom.presetIndex.textContent = 'CẤU HÌNH TỰ DO';
    dom.presetName.textContent = 'Tùy chỉnh riêng';
    dom.presetTag.textContent = 'Phân bố điểm theo sở thích cá nhân';
  }

  dom.statsRadar.innerHTML = renderRadarSVG(draftStats, null, { size: 224, colorA: '#53f2a3', fillA: 'rgba(83,242,163,0.30)' });
  const sum = summarizeProfile(draftStats);
  dom.statsSummary.innerHTML = `Thiên hướng: <b>${sum.archetype}</b><br>Mạnh: ${sum.strength} · Yếu: ${sum.weakness}`;
  if (dom.statsMetrics) {
    const m = computeRealisticMetrics(draftStats);
    dom.statsMetrics.innerHTML = [
      ['Chạy sân', `${m.sprintMs} m/s`],
      ['Đập max', `${m.maxSmashKmh} km/h`],
      ['Bật nhảy', `${m.jumpCm} cm`],
      ['Sai số', `±${m.errorCm} cm`],
      ['Phản xạ', `${m.reactionMs} ms`],
      ['Sức bền', `${m.endurancePct}%`],
    ].map(([lbl, val]) => `<div class="metric-chip"><small>${lbl}</small><b>${val}</b></div>`).join('');
  }

  dom.statsRows.innerHTML = STAT_KEYS.map((k) => {
    const meta = STAT_META[k];
    const val = draftStats[k];
    const filled = Math.round(((val - STAT_MIN) / (STAT_MAX - STAT_MIN)) * 15);
    const segs = Array.from({ length: 15 }, (_, i) => {
      if (i >= filled) return '<i></i>';
      const cls = i >= 10 ? 'on-high' : i >= 5 ? 'on-mid' : 'on-low';
      return `<i class="${cls}"></i>`;
    }).join('');
    const plusCost = stepCost(val);
    const canSub = val > STAT_MIN;
    const canAdd = canIncrement(draftStats, k);
    return `
      <div class="stat-row">
        <div class="stat-label-wrap">
          <span class="stat-ico" style="color:${meta.color}">${meta.icon}</span>
          <div>
            <div class="stat-label">${meta.label}</div>
            <div class="stat-sub">${meta.desc}</div>
          </div>
        </div>
        <div class="stat-segs">${segs}</div>
        <div class="stat-val" style="color:${val >= 90 ? '#fde047' : '#f8fafc'}">${val}</div>
        <div class="stat-ctrl">
          <span class="stat-cost-pill" title="Chi phí nâng +1 điểm">+${plusCost}đ</span>
          <button type="button" class="stat-btn" data-stat-op="sub" data-stat-key="${k}" ${canSub ? '' : 'disabled'} aria-label="Giảm ${meta.label}">−</button>
          <button type="button" class="stat-btn" data-stat-op="add" data-stat-key="${k}" ${canAdd ? '' : 'disabled'} title="Tốn ${plusCost} điểm" aria-label="Tăng ${meta.label}">+</button>
        </div>
      </div>`;
  }).join('');

  dom.statsRows.querySelectorAll('.stat-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      Sound.init();
      Sound.play('click');
      const k = btn.dataset.statKey;
      const op = btn.dataset.statOp;
      if (op === 'sub' && draftStats[k] > STAT_MIN) draftStats[k]--;
      else if (op === 'add' && canIncrement(draftStats, k)) draftStats[k]++;
      renderStatsModal();
    });
  });
}

function openStatsModal() {
  Sound.init();
  Sound.play('click');
  draftStats = normalizeStats(game.settings.playerStats || STAT_PRESETS[0].stats);
  renderStatsModal();
  dom.statsModal.classList.remove('hidden');
}

function closeStatsModal() {
  dom.statsModal.classList.add('hidden');
}

function cyclePreset(delta) {
  Sound.init();
  Sound.play('click');
  presetCursor = (presetCursor + delta + STAT_PRESETS.length) % STAT_PRESETS.length;
  draftStats = { ...STAT_PRESETS[presetCursor].stats };
  renderStatsModal();
}

function hideScoutCard() {
  clearTimeout(scoutTimer);
  scoutTimer = null;
  dom.scoutCard.classList.add('hidden');
}

function showScoutCard(autoCloseMs = 0) {
  clearTimeout(scoutTimer);
  const myBase = normalizeStats(game.settings.playerStats || STAT_PRESETS[0].stats);
  const myStats = computeEffectiveStats(myBase, getRacket(game.settings.racketId), getShoe(game.settings.shoeId)).total;
  const oppBot = BOT_ROSTER[game.settings.botId] || BOT_ROSTER.lindan;
  const oppLoad = BOT_LOADOUTS[oppBot.id] || { racketId: 'drivex12', shoeId: 'pc65z4' };
  const oppStats = game.online.active
    ? normalizeStats(game.online.opponentStats || STAT_PRESETS[0].stats)
    : computeEffectiveStats(normalizeStats(oppBot.stats), getRacket(oppLoad.racketId), getShoe(oppLoad.shoeId)).total;
  const oppName = game.online.active
    ? (game.players[1 - game.online.localSide]?.name || 'Đối thủ')
    : oppBot.name;
  const oppSum = summarizeProfile(oppStats);

  const myC = getCountryInfo(game.settings.playerCountry);
  const oppCode = game.online.active
    ? (game.players[1 - game.online.localSide]?.country || 'VN')
    : (BOT_ROSTER[game.settings.botId] || BOT_ROSTER.lindan).country;
  const oppC = getCountryInfo(oppCode);
  dom.scoutYouName.innerHTML = `<span class="flag" title="${myC.name}">${myC.flag}</span>${game.settings.playerName || 'Bạn'} <small>(${myC.code3})</small>`;
  dom.scoutOppName.innerHTML = `<span class="flag" title="${oppC.name}">${oppC.flag}</span>${oppName} <small>(${oppC.code3})</small>`;
  dom.scoutRadar.innerHTML = renderRadarSVG(myStats, oppStats, {
    size: 224,
    colorA: '#53f2a3',
    fillA: 'rgba(83,242,163,0.28)',
    colorB: '#fb923c',
    fillB: 'rgba(251,146,60,0.24)',
  });
  dom.scoutArchetype.textContent = oppSum.archetype;
  dom.scoutStrength.textContent = oppSum.strength;
  dom.scoutWeakness.textContent = oppSum.weakness;
  dom.scoutCard.classList.remove('hidden');

  if (autoCloseMs > 0) {
    scoutTimer = setTimeout(hideScoutCard, autoCloseMs);
  }
}

dom.btnOpenStats.addEventListener('click', openStatsModal);
dom.btnPresetPrev.addEventListener('click', () => cyclePreset(-1));
dom.btnPresetNext.addEventListener('click', () => cyclePreset(1));
dom.btnStatsReset.addEventListener('click', () => {
  Sound.init(); Sound.play('click');
  draftStats = { ...STAT_PRESETS[0].stats };
  renderStatsModal();
});
dom.btnStatsSave.addEventListener('click', () => {
  Sound.init(); Sound.play('click');
  game.settings.playerStats = normalizeStats(draftStats);
  game.applyProfile();
  updateAttrSummary();
  syncHubProfile();
  renderLoadout();
  saveSettings();
  closeStatsModal();
  showToast('Đã lưu bộ chỉ số!', dom.attrSummaryLine.textContent, 'good', 1500);
});
dom.btnCloseScout.addEventListener('click', (e) => { e.stopPropagation(); hideScoutCard(); });
dom.scoutCard.addEventListener('click', hideScoutCard);
dom.btnScout.addEventListener('click', () => {
  Sound.init(); Sound.play('click');
  if (dom.scoutCard.classList.contains('hidden')) showScoutCard(0);
  else hideScoutCard();
});

// ---------------- Điều hướng màn hình ----------------
function clearInput() {
  held.left = held.right = held.up = held.down = false;
  joyActive = false; joyX = 0; joyY = 0;
  serveHolding = false;
  heldShotSlot = null;
  pressedSlots.clear();
  lastSlotPress = { slot: '', at: -9999 };
  game.input.moveX = 0;
  game.input.moveZ = 0;
  game.input.heldSwing = null;
  game.input.chargeActive = false;
  game.input.chargePct = 0.65;
  dom.serveChargeArc.style.strokeDashoffset = '314';
  hudCache.serveDash = '314';
  if (dom.powerGauge) dom.powerGauge.classList.add('hidden');
  hudCache.powerVis = false;
}

function renderIntervalModal(g, reason = g?.intervalReason || 'midgame') {
  if (!dom.intervalModal || !g) return;
  const isBetween = reason === 'between_games';
  if (dom.intervalBadge) dom.intervalBadge.textContent = isBetween ? `HẾT VÁN ${Math.max(1, g.gameNo - 1)}` : 'GIỮA HIỆP';
  if (dom.intervalTitle) dom.intervalTitle.textContent = isBetween ? 'Nghỉ giữa ván & Đổi vợt' : 'Đổi vợt & Hồi sức';
  if (dom.intervalSub) {
    dom.intervalSub.textContent = isBetween
      ? `Hồi 100% thể lực · Tỉ số ván ${g.games[0]} – ${g.games[1]} · Đổi nhanh vợt cho ván ${g.gameNo}`
      : 'Hồi +18 thể lực · Chọn nhanh cây vợt đang sở hữu (giữ nguyên tỉ số)';
  }
  if (dom.intervalScore) {
    dom.intervalScore.textContent = isBetween ? `${g.games[0]} – ${g.games[1]}` : `${g.score[0]} – ${g.score[1]}`;
  }
  if (!dom.intervalRackets) return;
  const owned = g.settings.ownedRackets || STARTER_OWNED_RACKETS;
  const eqId = g.players[0]?.racketId || g.settings.racketId;
  const rackets = RACKETS.filter((r) => owned.includes(r.id));
  dom.intervalRackets.innerHTML = rackets.map((r) => {
    const on = r.id === eqId;
    const deltas = Object.entries(r.stats || {}).map(([k, v]) => {
      const sign = v >= 0 ? '+' : '';
      return `<span class="delta-chip ${v >= 0 ? 'pos' : 'neg'}">${sign}${v} ${STAT_SHORT_LABEL[k] || k}</span>`;
    }).join('');
    return `
      <button type="button" class="ir-card${on ? ' on' : ''}" data-ir-racket="${r.id}">
        <img src="${r.img}" alt="${shortGearName(r.name)}">
        <b>${shortGearName(r.name)}</b>
        <div class="shop-deltas">${deltas}</div>
        <small style="color:${on ? '#53f2a3' : '#94a3b8'};font-weight:800;font-size:10.5px">${on ? 'Đang cầm ✓' : 'Bấm để đổi'}</small>
      </button>`;
  }).join('');
  dom.intervalRackets.querySelectorAll('[data-ir-racket]').forEach((btn) => {
    btn.addEventListener('click', () => {
      Sound.init(); Sound.play('click');
      const id = btn.dataset.irRacket;
      if (g.swapRacketMidMatch(id)) renderIntervalModal(g, reason);
    });
  });
}

function openIntervalModal(g, reason) {
  if (!dom.intervalModal) return;
  clearInput();
  renderIntervalModal(g, reason);
  dom.intervalModal.classList.remove('hidden');
}

function closeIntervalModal() {
  if (dom.intervalModal) dom.intervalModal.classList.add('hidden');
}

function startMatch() {
  Sound.init();
  Sound.play('click');
  Commentary.init();
  Commentary.stop();
  hideToast();
  clearInput();
  closeIntervalModal();
  closeCeremonyModal();
  lockerRoom?.stop();
  if (!inTournamentMatch && savedArenaBeforeTourn !== null) {
    renderer.setArena(savedArenaBeforeTourn);
    savedArenaBeforeTourn = null;
  }
  if (game.online.active) online.leaveRoom();
  game.settings.playerName = dom.inpName.value.trim() || 'Trần Minh Khoa';
  saveSettings();
  lastScores = [0, 0];
  game.paused = false;
  if (dom.cutsceneBanner) dom.cutsceneBanner.classList.add('hidden');
  resetShotSpeedWidget();
  game.newMatch(false);
  dom.menu.classList.add('hidden');
  dom.statsModal.classList.add('hidden');
  dom.help.classList.add('hidden');
  dom.pause.classList.add('hidden');
  if (dom.pauseNotice) dom.pauseNotice.classList.add('hidden');
  dom.over.classList.add('hidden');
  dom.highlightsModal.classList.add('hidden');
  dom.replayBanner.classList.add('hidden');
  if (dom.trainHud) dom.trainHud.classList.add('hidden');
  if (dom.broadcastCard) dom.broadcastCard.classList.remove('hidden');
  dom.irsOverlay.classList.add('hidden');
  dom.hud.classList.remove('hidden');
  dom.onlinePill.classList.add('hidden');
  if (dom.onlineAssistBadge) dom.onlineAssistBadge.classList.add('hidden');
  updateGearUI();
  ui.onScore(game);
  showVsBanner(game);
}

function startTrainingMatch(drillId = selectedDrillId) {
  Sound.init();
  Sound.play('click');
  hideToast();
  hideScoutCard();
  clearInput();
  closeIntervalModal();
  closeCeremonyModal();
  lockerRoom?.stop();
  if (game.online.active) online.leaveRoom();
  selectedDrillId = TRAIN_DRILL_MAP[drillId] ? drillId : 'smash';
  game.settings.playerName = dom.inpName.value.trim() || 'Trần Minh Khoa';
  saveSettings();
  lastScores = [0, 0];
  game.paused = false;
  resetShotSpeedWidget();
  game.startTraining(selectedDrillId);
  dom.menu.classList.add('hidden');
  dom.statsModal.classList.add('hidden');
  dom.help.classList.add('hidden');
  dom.pause.classList.add('hidden');
  if (dom.pauseNotice) dom.pauseNotice.classList.add('hidden');
  dom.over.classList.add('hidden');
  dom.highlightsModal.classList.add('hidden');
  dom.replayBanner.classList.add('hidden');
  if (dom.cutsceneBanner) dom.cutsceneBanner.classList.add('hidden');
  if (dom.broadcastCard) dom.broadcastCard.classList.add('hidden');
  if (dom.btnShuttleQuick) dom.btnShuttleQuick.classList.add('hidden');
  dom.onlinePill.classList.add('hidden');
  if (dom.onlineAssistBadge) dom.onlineAssistBadge.classList.add('hidden');
  dom.irsOverlay.classList.add('hidden');
  dom.hud.classList.remove('hidden');
  if (dom.trainHud) dom.trainHud.classList.remove('hidden');
  updateTrainHUD(game);
  showToast(`Luyện tập: ${TRAIN_DRILL_MAP[selectedDrillId].name}`, 'Đè giữ nút đánh để tăng % lực!', 'gold', 2000);
}

function startOnlineGame(msg) {
  Sound.init();
  Sound.play('whistle');
  hideToast();
  clearInput();
  closeIntervalModal();
  closeCeremonyModal();
  lockerRoom?.stop();
  if (!inTournamentMatch && savedArenaBeforeTourn !== null) {
    renderer.setArena(savedArenaBeforeTourn);
    savedArenaBeforeTourn = null;
  }
  lastScores = [0, 0];
  game.paused = false;
  resetShotSpeedWidget();
  game.settings.playerName = dom.inpName.value.trim() || 'Trần Minh Khoa';
  game.startOnlineMatch({
    isHost: msg.isHost,
    localSide: msg.localSide,
    roomCode: msg.code,
    opponent: msg.opponent,
    settings: msg.settings,
  });
  showLobbyIdle();
  dom.menu.classList.add('hidden');
  dom.statsModal.classList.add('hidden');
  dom.help.classList.add('hidden');
  dom.pause.classList.add('hidden');
  if (dom.pauseNotice) dom.pauseNotice.classList.add('hidden');
  dom.over.classList.add('hidden');
  dom.highlightsModal.classList.add('hidden');
  dom.replayBanner.classList.add('hidden');
  if (dom.cutsceneBanner) dom.cutsceneBanner.classList.add('hidden');
  if (dom.trainHud) dom.trainHud.classList.add('hidden');
  if (dom.broadcastCard) dom.broadcastCard.classList.remove('hidden');
  dom.irsOverlay.classList.add('hidden');
  dom.hud.classList.remove('hidden');
  dom.onlinePill.classList.remove('hidden');
  updateOnlineAssistBadge(game);
  const oppAssistTxt = msg.opponent?.assist ? ` · ⚠️ ${msg.opponent.name || 'Đối thủ'} bật Hỗ trợ di chuyển` : '';
  showToast('Bắt đầu trận đấu Online!', `Phòng ${msg.code} · Đối thủ: ${msg.opponent?.name || 'Online'}${oppAssistTxt}`, msg.opponent?.assist ? 'gold' : 'gold', msg.opponent?.assist ? 3200 : 2000);
  ui.onScore(game);
  showScoutCard(3400);
}

function goMenu() {
  Sound.init();
  Sound.play('click');
  Commentary.stop();
  resetShotSpeedWidget();
  if (dom.commTicker) dom.commTicker.classList.add('hidden');
  hideToast();
  hideScoutCard();
  hideVsBanner();
  closeStatsModal();
  closeIntervalModal();
  closeCeremonyModal();
  clearInput();
  if (game.online.active) online.leaveRoom();
  inTournamentMatch = false;
  if (savedArenaBeforeTourn !== null) {
    renderer.setArena(savedArenaBeforeTourn);
    savedArenaBeforeTourn = null;
  }
  game.stopTraining();
  game.paused = false;
  lastScores = [0, 0];
  game.newMatch(true);
  dom.hud.classList.add('hidden');
  dom.pause.classList.add('hidden');
  if (dom.pauseNotice) dom.pauseNotice.classList.add('hidden');
  dom.over.classList.add('hidden');
  dom.help.classList.add('hidden');
  dom.highlightsModal.classList.add('hidden');
  dom.replayBanner.classList.add('hidden');
  if (dom.cutsceneBanner) dom.cutsceneBanner.classList.add('hidden');
  if (dom.trainHud) dom.trainHud.classList.add('hidden');
  if (dom.broadcastCard) dom.broadcastCard.classList.remove('hidden');
  dom.irsPrompt.classList.add('hidden');
  dom.irsOverlay.classList.add('hidden');
  dom.onlinePill.classList.add('hidden');
  if (dom.onlineAssistBadge) dom.onlineAssistBadge.classList.add('hidden');
  dom.btnShuttleQuick.classList.add('hidden');
  syncHubProfile();
  updateCoinUI();
  updateGearUI();
  renderLoadout();
  showMenuView('hub');
  dom.menu.classList.remove('hidden');
  showLobbyIdle();
}

function togglePause() {
  if (game.demo || game.state === 'over') return;
  Sound.init();
  Sound.play('click');
  if (game.online.active) {
    const side = game.online.localSide;
    const myName = game.settings.playerName || game.players[side]?.name || 'Bạn';
    if (game.paused) {
      game.requestOnlineResume(side, myName);
      return;
    }
    if (game.state !== 'serve' || game.serving) {
      showToast('Chỉ được tạm dừng khi cầm cầu!', 'Đợi hết pha cầu hiện tại rồi bấm dừng', 'bad', 1600);
      return;
    }
    if ((game.online.pauseLeft[side] || 0) <= 0) {
      showToast('Đã hết 3 lượt tạm dừng!', 'Mỗi người chơi chỉ được dừng tối đa 3 lần', 'bad', 1800);
      return;
    }
    if (game.online.isHost) {
      game.requestOnlinePause(0, myName);
    } else {
      online.sendEvent('pause_req', { byName: myName });
      showToast('Đang đồng bộ tạm dừng...', '', 'gold', 900);
    }
    return;
  }
  game.paused = !game.paused;
  dom.pause.classList.toggle('hidden', !game.paused);
  if (dom.pauseNotice) dom.pauseNotice.classList.add('hidden');
  if (game.paused) {
    clearInput();
    Commentary.stop();
  }
}

function cycleCamera() {
  Sound.init();
  Sound.play('click');
  const i = CAM_ORDER.indexOf(game.settings.camera);
  game.settings.camera = CAM_ORDER[(i + 1) % CAM_ORDER.length];
  saveSettings();
  syncSettingsUI();
  showToast(`Góc camera: ${CAM_LABELS[game.settings.camera]}`, '', '', 900);
}

function openHighlights(from = 'play') {
  Sound.init();
  Sound.play('click');
  hlReturn = from;
  renderHighlightsList(game);
  dom.pause.classList.add('hidden');
  dom.highlightsModal.classList.remove('hidden');
  if (!game.online.active && from === 'play') game.paused = true;
}

function closeHighlights() {
  Sound.init();
  Sound.play('click');
  dom.highlightsModal.classList.add('hidden');
  if (hlReturn === 'pause') dom.pause.classList.remove('hidden');
  else if (hlReturn === 'over') dom.over.classList.remove('hidden');
  else if (!game.online.active && !game.demo && game.state !== 'over') game.paused = false;
}

// ===== 3D FLIPPING GUIDE BOOK CONTROLLER (v41) =====
const HELP_BOOK_TOTAL_SHEETS = 4;
const HELP_BOOK_MOBILE_PAGES = 8;
let helpBookSheet = 0;
let helpBookMobilePage = 0;
let helpBookFlipTimer = null;
let helpBookAutoOpenTimer = null;
let helpBookSwipeX = null;

function isHelpBookMobile() {
  return window.innerWidth <= 760;
}

function getHelpBookCounterText() {
  if (isHelpBookMobile()) {
    if (helpBookMobilePage === 0) return 'Bìa trước';
    if (helpBookMobilePage >= HELP_BOOK_MOBILE_PAGES - 1) return 'Bìa sau';
    return `Trang ${helpBookMobilePage} / 6`;
  }
  if (helpBookSheet === 0) return 'Bìa trước';
  if (helpBookSheet === 1) return 'Trang 1–2 / 6';
  if (helpBookSheet === 2) return 'Trang 3–4 / 6';
  if (helpBookSheet === 3) return 'Trang 5–6 / 6';
  return 'Bìa sau';
}

function renderHelpBook(animateDir = 0, playAudio = false) {
  const spread = dom.helpBookSpread;
  if (!spread) return;
  const mobile = isHelpBookMobile();
  const sheets = spread.querySelectorAll('.book-sheet[data-sheet]');
  const faces = spread.querySelectorAll('.book-face[data-mpage]');

  spread.dataset.state = String(helpBookSheet);

  if (mobile) {
    faces.forEach((face) => {
      const p = Number(face.dataset.mpage);
      const active = p === helpBookMobilePage;
      face.classList.remove('flip-in-next', 'flip-in-prev');
      face.classList.toggle('mobile-active', active);
      if (active && animateDir !== 0) {
        // Trigger reflow so the flip-in keyframe replays reliably
        void face.offsetWidth;
        face.classList.add(animateDir > 0 ? 'flip-in-next' : 'flip-in-prev');
      }
    });
    if (dom.btnHelpPrev) dom.btnHelpPrev.disabled = helpBookMobilePage <= 0;
    if (dom.btnHelpNext) dom.btnHelpNext.disabled = helpBookMobilePage >= HELP_BOOK_MOBILE_PAGES - 1;
  } else {
    faces.forEach((face) => face.classList.remove('mobile-active', 'flip-in-next', 'flip-in-prev'));
    sheets.forEach((sheet, idx) => {
      const flipped = idx < helpBookSheet;
      sheet.classList.toggle('flipped', flipped);
      sheet.style.zIndex = String(flipped ? idx + 1 : HELP_BOOK_TOTAL_SHEETS - idx);
    });
    if (dom.btnHelpPrev) dom.btnHelpPrev.disabled = helpBookSheet <= 0;
    if (dom.btnHelpNext) dom.btnHelpNext.disabled = helpBookSheet >= HELP_BOOK_TOTAL_SHEETS;
  }

  if (dom.helpBookCounter) dom.helpBookCounter.textContent = getHelpBookCounterText();

  document.querySelectorAll('.book-chap-pill[data-goto-sheet]').forEach((btn) => {
    const target = Number(btn.dataset.gotoSheet);
    btn.classList.toggle('active', target === helpBookSheet);
  });

  if (playAudio) Sound.play('page_flip');
}

function goHelpBookSheet(targetSheet, playAudio = true) {
  if (helpBookAutoOpenTimer) {
    clearTimeout(helpBookAutoOpenTimer);
    helpBookAutoOpenTimer = null;
  }
  const clamped = clamp(Math.round(targetSheet), 0, HELP_BOOK_TOTAL_SHEETS);
  const prevSheet = helpBookSheet;
  const dir = clamped === prevSheet ? 0 : (clamped > prevSheet ? 1 : -1);

  if (!isHelpBookMobile() && clamped !== prevSheet && dom.helpBookSpread) {
    const sheets = dom.helpBookSpread.querySelectorAll('.book-sheet[data-sheet]');
    const lo = Math.min(prevSheet, clamped);
    const hi = Math.max(prevSheet, clamped);
    sheets.forEach((s, idx) => {
      if (idx >= lo && idx < hi) s.classList.add('flipping');
    });
    if (helpBookFlipTimer) clearTimeout(helpBookFlipTimer);
    helpBookFlipTimer = setTimeout(() => {
      sheets.forEach((s) => s.classList.remove('flipping'));
      helpBookFlipTimer = null;
    }, 740);
  }

  helpBookSheet = clamped;
  helpBookMobilePage = clamped === 0 ? 0 : clamped === HELP_BOOK_TOTAL_SHEETS ? HELP_BOOK_MOBILE_PAGES - 1 : (clamped * 2 - 1);
  renderHelpBook(dir, playAudio && dir !== 0);
}

function flipHelpBook(delta) {
  if (helpBookAutoOpenTimer) {
    clearTimeout(helpBookAutoOpenTimer);
    helpBookAutoOpenTimer = null;
  }
  if (isHelpBookMobile()) {
    const next = clamp(helpBookMobilePage + delta, 0, HELP_BOOK_MOBILE_PAGES - 1);
    if (next === helpBookMobilePage) return;
    helpBookMobilePage = next;
    helpBookSheet = next === 0 ? 0 : next >= HELP_BOOK_MOBILE_PAGES - 1 ? HELP_BOOK_TOTAL_SHEETS : Math.ceil(next / 2);
    renderHelpBook(delta > 0 ? 1 : -1, true);
    return;
  }
  goHelpBookSheet(helpBookSheet + delta, true);
}

function openHelp(from) {
  Sound.init();
  Sound.play('click');
  helpReturn = from;
  dom.menu.classList.add('hidden');
  dom.pause.classList.add('hidden');
  dom.help.classList.remove('hidden');

  if (helpBookAutoOpenTimer) {
    clearTimeout(helpBookAutoOpenTimer);
    helpBookAutoOpenTimer = null;
  }
  helpBookSheet = 0;
  helpBookMobilePage = 0;
  renderHelpBook(0, false);

  // Hiệu ứng mở bìa sách 3D tự động lật sang Trang 1–2
  helpBookAutoOpenTimer = setTimeout(() => {
    helpBookAutoOpenTimer = null;
    if (!dom.help.classList.contains('hidden')) {
      goHelpBookSheet(1, true);
    }
  }, 180);
}

function closeHelp() {
  Sound.init();
  Sound.play('click');
  if (helpBookAutoOpenTimer) {
    clearTimeout(helpBookAutoOpenTimer);
    helpBookAutoOpenTimer = null;
  }
  if (helpBookFlipTimer) {
    clearTimeout(helpBookFlipTimer);
    helpBookFlipTimer = null;
  }
  dom.help.classList.add('hidden');
  if (helpReturn === 'pause' && !game.demo && (game.paused || game.online.active)) dom.pause.classList.remove('hidden');
  else dom.menu.classList.remove('hidden');
}

dom.btnPlay.addEventListener('click', () => { inTournamentMatch = false; startMatch(); });
if (dom.btnStartTrain) dom.btnStartTrain.addEventListener('click', () => startTrainingMatch(selectedDrillId));
if (dom.selTrainDrillLive) {
  dom.selTrainDrillLive.addEventListener('change', () => {
    Sound.init(); Sound.play('click');
    selectedDrillId = dom.selTrainDrillLive.value;
    game.setTrainingDrill(selectedDrillId);
    updateTrainHUD(game);
    showToast(`Đổi bài tập: ${TRAIN_DRILL_MAP[selectedDrillId]?.name || selectedDrillId}`, '', 'gold', 1200);
  });
}
if (dom.btnExitTrain) dom.btnExitTrain.addEventListener('click', goMenu);
dom.btnRestart.addEventListener('click', () => {
  if (game.online.active) { online.requestRematch(); showToast('Đã gửi yêu cầu đấu lại', 'Đang chờ đối thủ...', 'gold', 1500); return; }
  if (game.training?.active) { startTrainingMatch(game.training.drillId); return; }
  startMatch();
});
dom.btnAgain.addEventListener('click', () => {
  if (game.online.active) { online.requestRematch(); showToast('Đã gửi yêu cầu đấu lại', 'Đang chờ đối thủ...', 'gold', 1500); return; }
  startMatch();
});
dom.btnPause.addEventListener('click', togglePause);
dom.btnResume.addEventListener('click', togglePause);
if (dom.btnIntervalResume) {
  dom.btnIntervalResume.addEventListener('click', () => {
    Sound.init(); Sound.play('click');
    game.resumeFromInterval();
  });
}
dom.btnMenu.addEventListener('click', goMenu);
dom.btnOverMenu.addEventListener('click', goMenu);
dom.btnCamera.addEventListener('click', cycleCamera);
dom.btnHighlights.addEventListener('click', () => openHighlights('play'));
dom.btnPauseHighlights.addEventListener('click', () => openHighlights('pause'));
dom.btnOverHighlights.addEventListener('click', () => { dom.over.classList.add('hidden'); openHighlights('over'); });
dom.btnCloseHighlights.addEventListener('click', closeHighlights);
dom.btnCloseHighlights2.addEventListener('click', closeHighlights);
if (dom.shotMapSideFilters) {
  dom.shotMapSideFilters.querySelectorAll('[data-sm-side]').forEach((btn) => {
    btn.addEventListener('click', () => {
      Sound.init(); Sound.play('click');
      shotMapSide = btn.dataset.smSide || 'opp';
      renderHighlightsList(game);
    });
  });
}
if (dom.shotMapTypeFilters) {
  dom.shotMapTypeFilters.querySelectorAll('[data-sm-type]').forEach((btn) => {
    btn.addEventListener('click', () => {
      Sound.init(); Sound.play('click');
      shotMapType = btn.dataset.smType || 'all';
      renderHighlightsList(game);
    });
  });
}
dom.btnSkipReplay.addEventListener('click', () => game.stopReplay());
if (dom.btnSkipCutscene) dom.btnSkipCutscene.addEventListener('click', () => game.skipCutscene());
dom.btnChangeShuttle.addEventListener('click', () => { Sound.init(); game.requestChangeShuttle(); });
dom.btnShuttleQuick.addEventListener('click', () => { Sound.init(); game.requestChangeShuttle(); });
dom.btnReplay.addEventListener('click', () => {
  Sound.init();
  if (game.replaying) game.stopReplay();
  else if (!game.startReplay()) showToast('Chưa có pha cầu để xem lại', '', '', 1100);
});
dom.irsPrompt.addEventListener('click', () => { Sound.init(); game.requestIRS(); });
dom.btnHelp.addEventListener('click', () => openHelp('menu'));
dom.btnPauseHelp.addEventListener('click', () => openHelp('pause'));
document.querySelectorAll('[data-close="help"]').forEach((el) => el.addEventListener('click', closeHelp));
if (dom.btnHelpPrev) dom.btnHelpPrev.addEventListener('click', () => { Sound.init(); flipHelpBook(-1); });
if (dom.btnHelpNext) dom.btnHelpNext.addEventListener('click', () => { Sound.init(); flipHelpBook(1); });
if (dom.btnHelpBookRestart) dom.btnHelpBookRestart.addEventListener('click', (e) => { e.stopPropagation(); Sound.init(); goHelpBookSheet(0, true); });
document.querySelectorAll('#help [data-goto-sheet]').forEach((btn) => {
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    Sound.init();
    goHelpBookSheet(Number(btn.dataset.gotoSheet), true);
  });
});
if (dom.helpBookSpread) {
  dom.helpBookSpread.querySelectorAll('.book-sheet[data-sheet]').forEach((sheet) => {
    sheet.addEventListener('click', (e) => {
      if (e.target.closest('button, [data-goto-sheet], [data-close="help"], #btnHelpBookRestart')) return;
      Sound.init();
      if (isHelpBookMobile()) {
        const rect = dom.helpBookStage.getBoundingClientRect();
        const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
        flipHelpBook(relX < 0.35 ? -1 : 1);
      } else {
        const idx = Number(sheet.dataset.sheet);
        if (sheet.classList.contains('flipped')) goHelpBookSheet(idx, true);
        else goHelpBookSheet(idx + 1, true);
      }
    });
  });
}
if (dom.helpBookStage) {
  dom.helpBookStage.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    helpBookSwipeX = e.clientX;
  });
  dom.helpBookStage.addEventListener('pointerup', (e) => {
    if (helpBookSwipeX === null) return;
    const dx = e.clientX - helpBookSwipeX;
    helpBookSwipeX = null;
    if (Math.abs(dx) > 42) {
      Sound.init();
      flipHelpBook(dx < 0 ? 1 : -1);
    }
  });
  dom.helpBookStage.addEventListener('pointercancel', () => { helpBookSwipeX = null; });
}
window.addEventListener('resize', () => {
  if (dom.help && !dom.help.classList.contains('hidden')) renderHelpBook(0, false);
});

// ---------------- Điều khiển bàn phím & chạm (Laptop + Điện thoại) ----------------
const unlockAudio = () => Sound.init();
window.addEventListener('pointerdown', unlockAudio, { once: true });
window.addEventListener('keydown', unlockAudio, { once: true });

function updateMove() {
  const flip = game.online.active && game.online.localSide === 1 ? -1 : 1;
  const kx = (held.right ? 1 : 0) - (held.left ? 1 : 0);
  const ky = (held.down ? 1 : 0) - (held.up ? 1 : 0);
  const nx = clamp((joyActive ? joyX : kx) * flip, -1, 1);
  const nz = clamp((joyActive ? joyY : ky) * flip, -1, 1);
  const changed = Math.abs(nx - lastSentMoveX) > 0.04 || Math.abs(nz - lastSentMoveZ) > 0.04;
  game.input.moveX = nx;
  game.input.moveZ = nz;
  if (game.online.active && !game.online.isHost && changed) {
    const now = performance.now();
    // Phím bấm gửi ngay lập tức; joystick kéo liên tục giới hạn tối đa 45Hz
    if (!joyActive || now - lastInputPushAt >= 22) {
      lastInputPushAt = now;
      lastSentMoveX = nx;
      lastSentMoveZ = nz;
      sendGuestEventInput();
    }
  }
}

// Virtual Joystick trên la bàn Ngắm (dùng cảm ứng / kéo chuột)
function updateJoystickFromEvent(e) {
  const rect = dom.aimRadar.getBoundingClientRect();
  const cx = rect.left + rect.width * 0.5;
  const cy = rect.top + rect.height * 0.5;
  const r = rect.width * 0.42;
  let dx = (e.clientX - cx) / r;
  let dy = (e.clientY - cy) / r;
  const m = Math.hypot(dx, dy);
  if (m > 1) { dx /= m; dy /= m; }
  joyX = Math.abs(dx) < 0.12 ? 0 : dx;
  joyY = Math.abs(dy) < 0.12 ? 0 : dy;
  updateMove();
}
dom.aimRadar.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  Sound.init();
  joyActive = true;
  dom.aimRadar.setPointerCapture?.(e.pointerId);
  updateJoystickFromEvent(e);
});
dom.aimRadar.addEventListener('pointermove', (e) => {
  if (!joyActive) return;
  updateJoystickFromEvent(e);
});
const endJoy = () => {
  if (!joyActive) return;
  joyActive = false; joyX = 0; joyY = 0;
  updateMove();
};
dom.aimRadar.addEventListener('pointerup', endJoy);
dom.aimRadar.addEventListener('pointercancel', endJoy);

function sendGuestEventInput(extra = {}) {
  if (game.online.active && !game.online.isHost) {
    online.sendInput({
      moveX: game.input.moveX,
      moveZ: game.input.moveZ,
      aimX: +game.aimX.toFixed(2),
      aimZ: +game.aimZ.toFixed(2),
      heldSwing: game.input.heldSwing,
      chargePct: +(game.input.chargePct || 0.65).toFixed(2),
      ...extra,
    });
  }
}

function setHeldSwing(intent, slot = null) {
  heldShotSlot = slot;
  game.input.heldSwing = intent || null;
  if (game.online.active && !game.online.isHost) sendGuestEventInput({ heldSwing: game.input.heldSwing });
}

function clearHeldSwing(slot = null) {
  if (slot && heldShotSlot && heldShotSlot !== slot) return;
  heldShotSlot = null;
  if (game.input.heldSwing) {
    game.input.heldSwing = null;
    if (game.online.active && !game.online.isHost) sendGuestEventInput({ heldSwing: null });
  }
}

function queueSwing(intent) {
  if (game.replaying) { game.stopReplay(); return; }
  if (game.online.active && !game.online.isHost) {
    // Hiển thị động tác vung vợt tức thì (optimistic local swing) trong khi gửi gói lên Host
    const p1 = game.players[1];
    if (p1 && game.state === 'rally' && !p1.swing) {
      const sh = game.shuttle;
      const target = sh.inFlight && game.lastHitter !== p1 && !sh.netted ? sh : null;
      p1.startSwing(intent, target, false, game.wearMul, game.input.chargePct || 0.65);
      game.online.localSwingLockUntil = game.time + 0.16;
    }
    sendGuestEventInput({ swing: intent });
    return;
  }
  game.input.swing = intent;
  game.input.swingAge = 0;
}

function queueJump() {
  if (game.online.active && !game.online.isHost) {
    game.input.jump = true; // Phản hồi bật nhảy cục bộ tức thì
    sendGuestEventInput({ jump: true });
    return;
  }
  game.input.jump = true;
}

function flashBtn(el) {
  el.classList.add('active');
  setTimeout(() => el.classList.remove('active'), 110);
}

function showTrickPop(trickMeta) {
  if (!dom.trickPopBadge || !trickMeta) return;
  clearTimeout(trickPopTimer);
  const warn = !!trickMeta.readByOpp;
  dom.trickPopBadge.classList.toggle('warn', warn);
  dom.trickPopBadge.textContent = warn
    ? `⚠️ ${trickMeta.label} (${trickMeta.keys}) · Bị bắt bài!`
    : trickMeta.mul < 0.8
      ? `🎭 ${trickMeta.label} (${trickMeta.keys}) · Cảnh giác!`
      : `🎭 ${trickMeta.label} (${trickMeta.keys})!`;
  dom.trickPopBadge.classList.remove('hidden');
  trickPopTimer = setTimeout(() => { dom.trickPopBadge?.classList.add('hidden'); }, 1400);
}

function tryTrickChord(slot) {
  if (game.state !== 'rally') return null;
  const now = performance.now();
  let partner = '';
  for (const s of pressedSlots) {
    if (s !== slot) { partner = s; break; }
  }
  if (!partner && lastSlotPress.slot && lastSlotPress.slot !== slot && now - lastSlotPress.at <= 115) {
    partner = lastSlotPress.slot;
  }
  pressedSlots.add(slot);
  lastSlotPress = { slot, at: now };
  if (!partner) return null;
  const match = TRICK_SHOTS.find((t) => (
    (t.combo[0] === slot && t.combo[1] === partner) ||
    (t.combo[0] === partner && t.combo[1] === slot)
  ));
  if (!match) return null;
  const btnMap = { attack: dom.btnActAttack, mid: dom.btnActMid, soft: dom.btnActSoft, main: dom.btnServeMain };
  if (btnMap[slot]) flashBtn(btnMap[slot]);
  if (btnMap[partner]) flashBtn(btnMap[partner]);
  pressedSlots.clear();
  lastSlotPress = { slot: '', at: -9999 };
  queueSwing(match.id);
  return match;
}

function startMainPress() {
  if (!dom.scoutCard.classList.contains('hidden')) { hideScoutCard(); return; }
  if (game.replaying) { game.stopReplay(); return; }
  const localSide = game.online.active ? game.online.localSide : 0;
  if (game.state === 'serve' && game.server.side === localSide && !game.serving) {
    serveHolding = true;
    serveHoldStart = performance.now();
    dom.btnServeMain.classList.add('active');
  } else {
    if (tryTrickChord('main')) return;
    flashBtn(dom.btnServeMain);
    setHeldSwing(currentCtx.main.intent, 'main');
    queueSwing(currentCtx.main.intent);
  }
}

function endMainPress() {
  dom.btnServeMain.classList.remove('active');
  pressedSlots.delete('main');
  clearHeldSwing('main');
  if (!serveHolding) return;
  const dur = (performance.now() - serveHoldStart) / 1000;
  serveHolding = false;
  dom.serveChargeArc.style.strokeDashoffset = '314';
  hudCache.serveDash = '314';
  if (dur >= 0.45) queueSwing('high');
  else if (dur >= 0.2) queueSwing('attack');
  else queueSwing('soft');
}

function triggerContextual(slot, hold = false) {
  if (!dom.scoutCard.classList.contains('hidden')) hideScoutCard();
  if (tryTrickChord(slot)) return;
  const localSide = game.online.active ? game.online.localSide : 0;
  const rawMoveX = joyActive ? joyX : ((held.right ? 1 : 0) - (held.left ? 1 : 0));
  currentCtx = getContextualShots(game, localSide, rawMoveX);
  const spec = currentCtx[slot];
  if (!spec) return;
  if (slot === 'attack') flashBtn(dom.btnActAttack);
  else if (slot === 'mid') flashBtn(dom.btnActMid);
  else if (slot === 'soft') flashBtn(dom.btnActSoft);
  else flashBtn(dom.btnServeMain);
  if (hold) setHeldSwing(spec.intent, slot);
  queueSwing(spec.intent);
}

dom.btnJump.addEventListener('pointerdown', (e) => { e.preventDefault(); Sound.init(); flashBtn(dom.btnJump); queueJump(); });
dom.btnActAttack.addEventListener('pointerdown', (e) => { e.preventDefault(); Sound.init(); triggerContextual('attack', true); });
dom.btnActMid.addEventListener('pointerdown', (e) => { e.preventDefault(); Sound.init(); triggerContextual('mid', true); });
dom.btnActSoft.addEventListener('pointerdown', (e) => { e.preventDefault(); Sound.init(); triggerContextual('soft', true); });
dom.btnServeMain.addEventListener('pointerdown', (e) => { e.preventDefault(); Sound.init(); startMainPress(); });
window.addEventListener('pointerup', () => { pressedSlots.clear(); endMainPress(); clearHeldSwing(); });
window.addEventListener('pointercancel', () => { pressedSlots.clear(); endMainPress(); clearHeldSwing(); });

window.addEventListener('keydown', (e) => {
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();

  if (dom.help && !dom.help.classList.contains('hidden')) {
    if (e.repeat) return;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') { Sound.init(); flipHelpBook(1); return; }
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') { Sound.init(); flipHelpBook(-1); return; }
    if (e.code === 'Escape' || e.code === 'KeyP') { closeHelp(); return; }
    return;
  }

  if (e.code === 'KeyA' || e.code === 'ArrowLeft') { held.left = true; updateMove(); return; }
  if (e.code === 'KeyD' || e.code === 'ArrowRight') { held.right = true; updateMove(); return; }
  if (e.code === 'KeyW' || e.code === 'ArrowUp') { held.up = true; updateMove(); return; }
  if (e.code === 'KeyS' || e.code === 'ArrowDown') { held.down = true; updateMove(); return; }
  if (e.repeat) return;

  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (!introDone) finishIntro();
    else if (dom.ceremonyModal && !dom.ceremonyModal.classList.contains('hidden')) closeCeremonyModal(true);
    else if (game.intervalActive) game.resumeFromInterval();
    else if (dom.vsBanner && !dom.vsBanner.classList.contains('hidden')) hideVsBanner();
    else if (!dom.statsModal.classList.contains('hidden')) closeStatsModal();
    else if (!dom.scoutCard.classList.contains('hidden')) hideScoutCard();
    else if (!dom.help.classList.contains('hidden')) closeHelp();
    else if (!dom.highlightsModal.classList.contains('hidden')) closeHighlights();
    else if (game.replaying) game.stopReplay();
    else if (game.cutscene) game.skipCutscene();
    else if (!game.demo && game.state !== 'over') togglePause();
    return;
  }
  if (!introDone && e.code === 'Space') { finishIntro(); return; }
  if (dom.ceremonyModal && !dom.ceremonyModal.classList.contains('hidden') && e.code === 'Space') { Sound.init(); Sound.play('click'); closeCeremonyModal(true); return; }
  if (game.intervalActive && e.code === 'Space') { Sound.init(); Sound.play('click'); game.resumeFromInterval(); return; }
  if (dom.vsBanner && !dom.vsBanner.classList.contains('hidden') && e.code === 'Space') { hideVsBanner(); return; }
  if (game.replaying && e.code === 'Space') { game.stopReplay(); return; }
  if (game.cutscene && e.code === 'Space') { game.skipCutscene(); return; }
  if (game.demo || game.state === 'over') return;
  if (e.code === 'KeyV') {
    if (dom.scoutCard.classList.contains('hidden')) showScoutCard(0);
    else hideScoutCard();
    return;
  }
  if (e.code === 'KeyC') { cycleCamera(); return; }
  if (e.code === 'KeyT') { game.requestChangeShuttle(); return; }
  if (e.code === 'KeyH') {
    if (!dom.highlightsModal.classList.contains('hidden')) closeHighlights();
    else openHighlights('play');
    return;
  }
  if (e.code === 'KeyR') {
    if (game.replaying) game.stopReplay();
    else if (!game.startReplay()) showToast('Chưa có pha cầu để xem lại', '', '', 1100);
    return;
  }
  if (e.code === 'KeyI') { game.requestIRS(); return; }
  if (game.paused) return;

  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') { flashBtn(dom.btnJump); queueJump(); }
  else if (e.code === 'Space') startMainPress();
  else if (e.code === 'KeyJ') triggerContextual('mid', true);
  else if (e.code === 'KeyK') triggerContextual('attack', true);
  else if (e.code === 'KeyL') triggerContextual('soft', true);
  else if (e.code === 'KeyU') { flashBtn(dom.btnActSoft); setHeldSwing('netCross', 'soft'); queueSwing('netCross'); }
  else if (e.code === 'KeyO') { flashBtn(dom.btnActMid); setHeldSwing('drive', 'mid'); queueSwing('drive'); }
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'KeyA' || e.code === 'ArrowLeft') { held.left = false; updateMove(); }
  if (e.code === 'KeyD' || e.code === 'ArrowRight') { held.right = false; updateMove(); }
  if (e.code === 'KeyW' || e.code === 'ArrowUp') { held.up = false; updateMove(); }
  if (e.code === 'KeyS' || e.code === 'ArrowDown') { held.down = false; updateMove(); }
  if (e.code === 'Space') endMainPress();
  if (e.code === 'KeyJ' || e.code === 'KeyO') { pressedSlots.delete('mid'); clearHeldSwing('mid'); }
  if (e.code === 'KeyK') { pressedSlots.delete('attack'); clearHeldSwing('attack'); }
  if (e.code === 'KeyL' || e.code === 'KeyU') { pressedSlots.delete('soft'); clearHeldSwing('soft'); }
});

window.addEventListener('blur', clearInput);

// ---------------- Vòng lặp chính (dirty-checked DOM) ----------------
let acc = 0;
let lastT = performance.now();
const MAX_STEPS = 8;

function drawFxTexts() {
  // Ẩn chữ nổi che tầm nhìn trên sân đấu (thay thế bằng Bình luận viên giọng nói + ticker nhỏ gọn sát mép trên)
  if (!game || !game.settings.floatText) {
    if (!hudCache.fxEmpty) {
      fxCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      hudCache.fxEmpty = true;
    }
    return;
  }
  const list = renderer.projectedTexts;
  if (!list.length) {
    if (!hudCache.fxEmpty) {
      fxCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      hudCache.fxEmpty = true;
    }
    return;
  }
  hudCache.fxEmpty = false;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  fxCtx.clearRect(0, 0, vw, vh);
  fxCtx.textAlign = 'center';
  fxCtx.textBaseline = 'middle';
  fxCtx.font = '800 15px "Be Vietnam Pro", system-ui, sans-serif';

  // Khử chồng chéo nhãn theo màn hình (cả khi có sự kiện đồng thời như Chạm mép lưới + Kéo lưới)
  const placed = [];
  for (let i = 0; i < list.length; i++) {
    const t = list[i];
    const tw = Math.ceil(fxCtx.measureText(t.str).width);
    const boxW = tw + 20;
    const boxH = 26;
    let sx = Math.max(boxW * 0.5 + 8, Math.min(vw - boxW * 0.5 - 8, t.x));
    let sy = Math.max(boxH * 0.5 + 8, Math.min(vh - boxH * 0.5 - 8, t.y));
    let guard = 0;
    while (guard < 8) {
      let collided = false;
      for (let j = 0; j < placed.length; j++) {
        const p = placed[j];
        if (Math.abs(sx - p.sx) < (boxW + p.boxW) * 0.5 + 6 && Math.abs(sy - p.sy) < 30) {
          collided = true;
          sy -= 32;
          break;
        }
      }
      if (!collided || sy < boxH + 8) break;
      guard++;
    }
    placed.push({ sx, sy, boxW, boxH, t });
  }

  for (let i = 0; i < placed.length; i++) {
    const { sx, sy, boxW, boxH, t } = placed[i];
    const x0 = sx - boxW / 2;
    const y0 = sy - boxH / 2;
    const r = boxH / 2;
    fxCtx.save();
    fxCtx.globalAlpha = t.alpha;
    fxCtx.beginPath();
    fxCtx.roundRect(x0, y0, boxW, boxH, r);
    fxCtx.fillStyle = 'rgba(5, 13, 24, 0.78)';
    fxCtx.fill();
    fxCtx.lineWidth = 1.5;
    fxCtx.strokeStyle = t.color || 'rgba(255,255,255,0.45)';
    fxCtx.stroke();
    fxCtx.fillStyle = t.color || '#f8fafc';
    fxCtx.fillText(t.str, sx, sy + 0.5);
    fxCtx.restore();
  }
}

function updateDynamicHUD() {
  const localSide = game.online.active ? game.online.localSide : 0;

  // Mũi tên la bàn (dirty check bằng bitmask)
  const mask = (held.left || joyX < -0.25 ? 1 : 0) |
    (held.right || joyX > 0.25 ? 2 : 0) |
    (held.up || joyY < -0.25 ? 4 : 0) |
    (held.down || joyY > 0.25 ? 8 : 0);
  if (mask !== hudCache.arrowMask) {
    hudCache.arrowMask = mask;
    dom.dirL.classList.toggle('on', !!(mask & 1));
    dom.dirR.classList.toggle('on', !!(mask & 2));
    dom.dirU.classList.toggle('on', !!(mask & 4));
    dom.dirD.classList.toggle('on', !!(mask & 8));
  }

  const rx = Math.round(clamp((localSide === 0 ? game.aimX : -game.aimX) / 2.35, -1, 1) * 32);
  const ry = Math.round(clamp((localSide === 0 ? game.aimZ + 3.9 : 3.9 - game.aimZ) / 2.5, -1, 1) * 32);
  const tf = `translate(${rx}px, ${ry}px)`;
  if (tf !== hudCache.radarTf) {
    hudCache.radarTf = tf;
    dom.radarDot.style.transform = tf;
  }

  // Thanh thể lực 2 tay vợt trên bảng điểm (thấy rõ bot đuối sức!)
  const s0 = Math.round(game.players[0].stamina);
  if (s0 !== hudCache.stam0) {
    hudCache.stam0 = s0;
    dom.stamBar0.style.width = `${s0}%`;
    dom.stamBar0.style.background = s0 > 55 ? '#4ade80' : s0 > 30 ? '#facc15' : '#f87171';
  }
  const s1 = Math.round(game.players[1].stamina);
  if (s1 !== hudCache.stam1) {
    hudCache.stam1 = s1;
    dom.stamBar1.style.width = `${s1}%`;
    dom.stamBar1.style.background = s1 > 55 ? '#4ade80' : s1 > 30 ? '#facc15' : '#f87171';
  }

  // Cập nhật 4 nút kỹ năng tự thích ứng theo vị trí & độ cao cầu (dirty-checked)
  const rawMoveX = joyActive ? joyX : ((held.right ? 1 : 0) - (held.left ? 1 : 0));
  const ctx = getContextualShots(game, localSide, rawMoveX);
  currentCtx = ctx;
  const ctxSig = `${ctx.attack.label}|${ctx.attack.theme}|${ctx.mid.label}|${ctx.mid.theme}|${ctx.soft.label}|${ctx.soft.theme}|${ctx.main.label}|${ctx.main.icon}`;
  if (ctxSig !== hudCache.ctxSig) {
    hudCache.ctxSig = ctxSig;
    dom.lblAttack.textContent = ctx.attack.label;
    dom.icoAttack.innerHTML = ACT_ICONS[ctx.attack.icon] || ACT_ICONS.smash;
    dom.btnActAttack.className = `act-btn attack theme-${ctx.attack.theme}`;

    dom.lblMid.textContent = ctx.mid.label;
    dom.icoMid.innerHTML = ACT_ICONS[ctx.mid.icon] || ACT_ICONS.drive;
    dom.btnActMid.className = `act-btn mid theme-${ctx.mid.theme}`;

    dom.lblSoft.textContent = ctx.soft.label;
    dom.icoSoft.innerHTML = ACT_ICONS[ctx.soft.icon] || ACT_ICONS.drop;
    dom.btnActSoft.className = `act-btn soft theme-${ctx.soft.theme}`;

    dom.mainBtnLabel.textContent = ctx.main.label;
    dom.icoMain.innerHTML = ACT_ICONS[ctx.main.icon] || ACT_ICONS.lift;
  }

  const isMyServe = !game.demo && game.state === 'serve' && game.server.side === localSide && !game.serving;
  const hintKey = isMyServe ? 'serve' : 'rally';
  if (hintKey !== hudCache.hintKey) {
    hudCache.hintKey = hintKey;
    dom.bottomHint.innerHTML = isMyServe
      ? 'Chạm <kbd>Space</kbd> giao ngắn · Giữ giao nhanh/cao · <kbd>K</kbd> Nhanh · <kbd>J</kbd> Cao · <kbd>L</kbd> Ngắn · <kbd>T</kbd> Thay cầu'
      : '<kbd>WASD</kbd> Di chuyển · <kbd>K</kbd> Đập/Chặn · <kbd>J</kbd> Tạt/Nâng · <kbd>L</kbd> Bỏ/Kéo · <kbd>Space</kbd> Phông · 🎭 Combo 2 nút: <kbd>K+L</kbd> <kbd>J+L</kbd> <kbd>L+Space</kbd> <kbd>K+J</kbd>';
  }

  if (serveHolding) {
    const dur = (performance.now() - serveHoldStart) / 1000;
    const dash = String(Math.round(314 * (1 - clamp(dur / 0.55, 0, 1))));
    if (dash !== hudCache.serveDash) {
      hudCache.serveDash = dash;
      dom.serveChargeArc.style.strokeDashoffset = dash;
    }
  }

  // Thanh đo % LỰC trực tiếp khi đè giữ bất kỳ nút kỹ năng nào trong rally
  const showPower = !game.demo && game.state === 'rally' && !!game.input.heldSwing;
  if (showPower !== hudCache.powerVis) {
    hudCache.powerVis = showPower;
    if (dom.powerGauge) dom.powerGauge.classList.toggle('hidden', !showPower);
  }
  if (showPower && dom.powerGauge) {
    const pct = Math.round(clamp(game.input.chargePct || 0.65, 0.55, 1.0) * 100);
    const lblMap = {
      attack: 'LỰC TẤN CÔNG',
      mid: 'LỰC TẠT / ĐIỀU',
      soft: 'LỰC KỸ THUẬT',
      main: 'LỰC PHÔNG / NÂNG',
    };
    const lbl = lblMap[heldShotSlot] || 'TÍCH LỰC ĐÁNH';
    if (pct !== hudCache.powerPct) {
      hudCache.powerPct = pct;
      if (dom.powerGaugeFill) dom.powerGaugeFill.style.width = `${pct}%`;
      if (dom.powerGaugePct) {
        dom.powerGaugePct.textContent = `${pct}%`;
        dom.powerGaugePct.style.color = pct >= 90 ? '#fb923c' : pct >= 75 ? '#facc15' : '#53f2a3';
      }
      dom.powerGauge.classList.toggle('hot', pct >= 88);
    }
    if (lbl !== hudCache.powerLbl) {
      hudCache.powerLbl = lbl;
      if (dom.powerGaugeLbl) dom.powerGaugeLbl.textContent = lbl;
    }
  }

  if (game.replaying) {
    const sp = `${game.replaySpeedNow.toFixed(1)}×${game.replaySpeedNow < 0.45 ? ' SLOW-MO' : ''}`;
    if (sp !== hudCache.replaySpeed) {
      hudCache.replaySpeed = sp;
      dom.replaySpeed.textContent = sp;
    }
  }

  if (game.online.active) {
    const ot = `ONLINE · ${game.online.roomCode}${game.online.pingMs ? ` · ${game.online.pingMs} ms` : ''}`;
    if (ot !== hudCache.onlineText) {
      hudCache.onlineText = ot;
      dom.onlinePill.textContent = ot;
    }
  }

  const irsVis = !!(game.canChallenge && !game.irsActive && !game.demo && !game.replaying);
  if (irsVis !== hudCache.irsVisible) {
    hudCache.irsVisible = irsVis;
    dom.irsPrompt.classList.toggle('hidden', !irsVis);
  }

  if (game.rally !== hudCache.rally) {
    hudCache.rally = game.rally;
    dom.rallyN.textContent = game.rally;
  }
}

function frame(now) {
  const rawDt = Math.min(0.05, Math.max(0, (now - lastT) / 1000));
  lastT = now;

  if (!game.paused && (game.state !== 'over' || game.replaying)) {
    const mul = SPEEDS[game.settings.speed] || SPEEDS.normal;
    acc += rawDt * mul;
    let steps = 0;
    while (acc >= PH.STEP && steps < MAX_STEPS) {
      game.update(PH.STEP);
      acc -= PH.STEP;
      steps++;
    }
    if (steps >= MAX_STEPS) acc = 0;

    if (game.online.active && !game.online.isHost) {
      netSendAcc += rawDt;
      if (netSendAcc >= 1 / 20) {
        netSendAcc = 0;
        lastSentMoveX = game.input.moveX;
        lastSentMoveZ = game.input.moveZ;
        sendGuestEventInput();
      }
    } else if (game.online.active && !game.replaying) {
      netSendAcc += rawDt;
      if (netSendAcc >= 1 / 45) {
        netSendAcc = 0;
        online.sendState(game.getNetState());
      }
    }
  }

  renderer.render(game, game.paused ? 0 : rawDt);
  drawFxTexts();
  if (!game.demo) updateDynamicHUD();
  if (game.settings.showFps && dom.fpsBadge) {
    fpsFrames++;
    if (now - fpsLastAt >= 400) {
      const fps = Math.round((fpsFrames * 1000) / Math.max(1, now - fpsLastAt));
      dom.fpsBadge.textContent = `${fps} FPS`;
      fpsFrames = 0;
      fpsLastAt = now;
    }
  }
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
