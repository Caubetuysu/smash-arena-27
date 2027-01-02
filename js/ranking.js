'use strict';
import { BOT_LIST, BOT_ROSTER } from './ai.js?v=52';

/* ============================================================
   Hệ thống Hồ sơ Sự nghiệp, Cúp/Huy chương & BXH Toàn cầu (v41)
   - Chuẩn cơ chế BWF World Ranking (badmintonpeak.com):
     + Cửa sổ trượt 52 tuần (BWF_WINDOW_WEEKS = 52).
     + Tổng 10 kết quả có điểm cao nhất (BWF_TOP_N = 10).
     + Thang điểm chính thức: Olympic/Worlds 14,500 · Finals 14,000
       · Super 1000 12,000 · Super 750 11,000 · Super 500 9,200 · Super 300 7,000.
   - Lưu cố định dưới khóa `smash_arena_27_career_v1` (KHÔNG đổi tên
     khi update các phiên bản sau để bảo toàn điểm & cúp người chơi).
   - Chống farm điểm Bot dễ bằng cơ chế giảm dần sau 5 trận/ngày.
   ============================================================ */

export const CAREER_STORAGE_KEY = 'smash_arena_27_career_v1';
export const CAREER_SCHEMA_VERSION = 2;
export const BWF_WINDOW_WEEKS = 52;
export const BWF_WINDOW_MS = BWF_WINDOW_WEEKS * 7 * 24 * 60 * 60 * 1000;
export const BWF_TOP_N = 10;

// Điểm BWF chuẩn mô phỏng (giữ ổn định cho dàn 22 tuyển thủ quốc tế & Việt Nam)
export const PRO_RANK_SEEDS = {
  shiyuqi: 102400,
  axelsen: 99800,
  anseyoung: 98900,
  kunlavut: 94200,
  andersantonsen: 92800,
  lindan: 91600,
  jonatanchristie: 90100,
  lcw: 89400,
  chenyufei: 88200,
  kodainaraoka: 86700,
  leeziijia: 85300,
  anthonyginting: 84100,
  ctc: 82600,
  lohkeanyew: 81400,
  tty: 79800,
  momota: 78500,
  zsw: 77200,
  lyd: 75800,
  nguyenthuylinh: 71400,
  nguyentienminh: 67200,
  leducphat: 62500,
  nguyenhaidang: 56900,
};

// Thang điểm BWF World Ranking chính thức [Vô địch (1st), Á quân (2nd), Hạng 3-4 (SF), Hạng 5-8 (QF/Bảng 3), Hạng 9-16 (R16/Bảng 4)]
export const TOURN_RANK_PTS = {
  regional:  [7000, 5950, 4900, 3850, 2750],    // Super 300
  seagames:  [9200, 7800, 6420, 5040, 3600],    // Super 500 / ASEAN Games
  ladder:    [11000, 9350, 7700, 6050, 4320],   // Super 750 Grand Slam
  knockout:  [12000, 10200, 8400, 6600, 4800],  // Super 1000
  worldtour: [14000, 12000, 10000, 7500, 6000], // BWF World Tour Finals
  worlds:    [14500, 12500, 10500, 8200, 6000], // BWF World Championships (Grade 1)
  olympic:   [14500, 12500, 11500, 8200, 6000], // Olympic Games (Grade 1 + Bronze playoff)
};

export function getTournamentPlacePts(modeId, place) {
  const table = TOURN_RANK_PTS[modeId] || TOURN_RANK_PTS.knockout;
  const p = Math.max(1, Math.round(Number(place) || 9));
  if (p === 1) return table[0];
  if (p === 2) return table[1];
  if (p <= 4) return table[2];
  if (p <= 8) return table[3];
  return table[4];
}

export const BOT_RANK_STORAGE_KEY = 'smash_arena_27_bot_ranks_v1';
export const PENDING_BOT_TOURN_KEY = 'smash_arena_27_pending_bot_tourn_v1';
export const BOT_SEED_WEIGHTS = [1.14, 1.10, 1.07, 1.04, 1.01, 0.99, 0.96, 0.93, 0.90, 0.86];

export function makeBotSeedResults(seedPts) {
  const total = Math.max(0, Math.round(Number(seedPts) || 0));
  const items = BOT_SEED_WEIGHTS.map((w, idx) => ({
    id: `seed_${idx}`,
    modeId: 'seed',
    eventName: 'Điểm nền BWF Pro',
    tierTag: 'SEED',
    place: 0,
    pts: Math.round((total * w) / 10),
    at: 0,
    isSeed: true,
  }));
  const sum = items.reduce((s, r) => s + r.pts, 0);
  items[0].pts += total - sum;
  return items;
}

export function createDefaultBotEntry(botId) {
  if (!Object.prototype.hasOwnProperty.call(PRO_RANK_SEEDS, botId)) return null;
  const seedPts = PRO_RANK_SEEDS[botId];
  return {
    botId,
    rankPts: seedPts,
    elo: Math.round(1350 + (seedPts - 55000) / 85),
    trophies: seedPts >= 95000 ? 6 : seedPts >= 88000 ? 4 : seedPts >= 80000 ? 2 : 1,
    wins: Math.round(seedPts / 2100),
    losses: Math.max(4, Math.round((108000 - seedPts) / 3800)),
    tournamentsPlayed: 0,
    bwfResults: makeBotSeedResults(seedPts),
    updatedAt: 0,
  };
}

export function computeBotBwfRanking(entry, now = Date.now()) {
  if (!entry || typeof entry !== 'object') return 0;
  const list = Array.isArray(entry.bwfResults) ? entry.bwfResults : [];
  const active = list.filter((r) => {
    if (!r || !Number.isFinite(Number(r.pts)) || Number(r.pts) <= 0) return false;
    if (r.isSeed) return true;
    const at = Number.isFinite(Number(r.at)) ? Number(r.at) : now;
    return now - at <= BWF_WINDOW_MS;
  });
  active.sort((a, b) => (Number(b.pts) || 0) - (Number(a.pts) || 0) || (Number(b.at) || 0) - (Number(a.at) || 0));
  const top10 = active.slice(0, BWF_TOP_N);
  const totalPts = top10.reduce((sum, r) => sum + Math.round(Number(r.pts)), 0);
  entry.rankPts = totalPts;
  entry.elo = Math.round(1350 + (totalPts - 55000) / 85);
  return totalPts;
}

export function loadLocalBotRankings() {
  const bots = {};
  for (const botId of Object.keys(PRO_RANK_SEEDS)) {
    bots[botId] = createDefaultBotEntry(botId);
  }
  let processedIds = [];
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(BOT_RANK_STORAGE_KEY) || 'null');
    if (raw && typeof raw === 'object') {
      if (Array.isArray(raw.processedIds)) {
        processedIds = raw.processedIds.filter((id) => typeof id === 'string' && id.length > 0).slice(-500);
      }
      if (raw.bots && typeof raw.bots === 'object') {
        for (const botId of Object.keys(PRO_RANK_SEEDS)) {
          const saved = raw.bots[botId];
          if (!saved || typeof saved !== 'object') continue;
          const base = createDefaultBotEntry(botId);
          const num = (v, fb = 0) => (Number.isFinite(Number(v)) ? Math.max(0, Math.round(Number(v))) : fb);
          const results = Array.isArray(saved.bwfResults) && saved.bwfResults.length > 0
            ? saved.bwfResults.filter((r) => r && Number.isFinite(Number(r.pts)) && Number(r.pts) > 0)
            : base.bwfResults;
          const entry = {
            botId,
            rankPts: num(saved.rankPts, base.rankPts),
            elo: Math.max(100, num(saved.elo, base.elo)),
            trophies: num(saved.trophies, base.trophies),
            wins: num(saved.wins, base.wins),
            losses: num(saved.losses, base.losses),
            tournamentsPlayed: num(saved.tournamentsPlayed, 0),
            bwfResults: results,
            updatedAt: num(saved.updatedAt, 0),
          };
          computeBotBwfRanking(entry);
          bots[botId] = entry;
        }
      }
    }
  } catch (e) {}
  return { bots, processedIds };
}

export function saveLocalBotRankings(store) {
  if (!store || typeof store !== 'object') return;
  try {
    globalThis.localStorage?.setItem(BOT_RANK_STORAGE_KEY, JSON.stringify(store));
  } catch (e) {}
}

export function loadPendingBotTournaments() {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(PENDING_BOT_TOURN_KEY) || '[]');
    return Array.isArray(raw) ? raw.filter((r) => r && typeof r.tournId === 'string' && Array.isArray(r.results)).slice(-20) : [];
  } catch (e) {
    return [];
  }
}

export function savePendingBotTournaments(list) {
  const clean = Array.isArray(list) ? list.slice(-20) : [];
  try {
    globalThis.localStorage?.setItem(PENDING_BOT_TOURN_KEY, JSON.stringify(clean));
  } catch (e) {}
}

export function applyTournamentBotResults(store, report, now = Date.now()) {
  if (!store || typeof store !== 'object' || !report || typeof report !== 'object') {
    return { applied: false, deltas: [] };
  }
  const tournId = String(report.tournId || '').trim();
  if (!tournId || !Array.isArray(report.results)) {
    return { applied: false, deltas: [] };
  }
  if (!store.bots || typeof store.bots !== 'object') store.bots = {};
  if (!Array.isArray(store.processedIds)) store.processedIds = [];
  if (store.processedIds.includes(tournId)) {
    return { applied: false, deltas: [] };
  }

  const modeId = TOURN_RANK_PTS[report.modeId] ? report.modeId : 'knockout';
  const eventName = String(report.eventName || 'Giải đấu').slice(0, 36);
  const tierTag = String(report.tierTag || TOURN_TIER_LABELS[modeId] || 'TOURN').slice(0, 16);
  const at = Number.isFinite(Number(report.at)) ? Number(report.at) : now;
  const seenBots = new Set();
  const deltas = [];

  for (const item of report.results) {
    if (!item || typeof item.botId !== 'string') continue;
    const botId = item.botId;
    if (!Object.prototype.hasOwnProperty.call(PRO_RANK_SEEDS, botId) || seenBots.has(botId)) continue;
    seenBots.add(botId);

    if (!store.bots[botId]) {
      store.bots[botId] = createDefaultBotEntry(botId);
    }
    const entry = store.bots[botId];
    if (!Array.isArray(entry.bwfResults) || entry.bwfResults.length === 0) {
      entry.bwfResults = makeBotSeedResults(PRO_RANK_SEEDS[botId]);
    }
    const before = computeBotBwfRanking(entry, now);
    const place = Math.max(1, Math.round(Number(item.place) || 9));
    const rawPts = getTournamentPlacePts(modeId, place);

    entry.bwfResults.push({
      id: `${tournId}_${botId}`,
      modeId,
      eventName,
      tierTag,
      place,
      pts: rawPts,
      at,
      isSeed: false,
    });

    const seeds = entry.bwfResults.filter((r) => r && r.isSeed);
    const nonSeeds = entry.bwfResults
      .filter((r) => r && !r.isSeed && now - (Number(r.at) || now) <= BWF_WINDOW_MS)
      .sort((a, b) => (Number(b.pts) || 0) - (Number(a.pts) || 0) || (Number(b.at) || 0) - (Number(a.at) || 0))
      .slice(0, 30);
    entry.bwfResults = [...seeds, ...nonSeeds];

    const after = computeBotBwfRanking(entry, now);
    entry.wins = (entry.wins || 0) + Math.max(0, Math.round(Number(item.wins) || 0));
    entry.losses = (entry.losses || 0) + Math.max(0, Math.round(Number(item.losses) || 0));
    entry.tournamentsPlayed = (entry.tournamentsPlayed || 0) + 1;
    if (item.trophy || place <= 3) entry.trophies = (entry.trophies || 0) + 1;
    entry.updatedAt = now;

    deltas.push({
      botId,
      place,
      rawPts,
      netDelta: Math.max(0, after - before),
      rankPts: after,
    });
  }

  store.processedIds.push(tournId);
  if (store.processedIds.length > 500) {
    store.processedIds = store.processedIds.slice(-500);
  }
  return { applied: true, deltas };
}

// Điểm trận đấu đơn lẻ theo độ khó Bot
export const BOT_MATCH_PTS = {
  beginner: { win: 60,  loss: 12 },
  easy:     { win: 130, loss: 25 },
  normal:   { win: 260, loss: 50 },
  hard:     { win: 480, loss: 90 },
};

const RANK_TIERS = [
  { id: 'legend',   name: 'Huyền thoại BWF', min: 90000, color: '#fde047' },
  { id: 'master',   name: 'Cao thủ Super 1000', min: 60000, color: '#38bdf8' },
  { id: 'pro',      name: 'Tuyển thủ Quốc tế', min: 35000, color: '#53f2a3' },
  { id: 'national', name: 'Tuyển thủ Quốc gia', min: 15000, color: '#a78bfa' },
  { id: 'club',     name: 'Bán chuyên', min: 5000, color: '#fb923c' },
  { id: 'rookie',   name: 'Tân binh', min: 0, color: '#94a3b8' },
];

export function getRankTier(pts = 0) {
  const p = Math.max(0, Number(pts) || 0);
  return RANK_TIERS.find((t) => p >= t.min) || RANK_TIERS[RANK_TIERS.length - 1];
}

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function makePlayerId() {
  return `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function createDefaultCareer(name = 'Trần Minh Khoa', country = 'VN') {
  return {
    schema: CAREER_SCHEMA_VERSION,
    playerId: makePlayerId(),
    name: String(name || 'Trần Minh Khoa').trim().slice(0, 22) || 'Trần Minh Khoa',
    country: String(country || 'VN').toUpperCase(),
    rankPts: 0,
    elo: 1000,
    botWins: 0,
    botLosses: 0,
    onlineWins: 0,
    onlineLosses: 0,
    streak: 0,
    bestStreak: 0,
    tournamentsWon: 0,
    trophies: [], // [{ id, modeId, eventName, title, awardKind, tier, place, arena, earnedAt }]
    bwfResults: [], // [{ id, kind, modeId, eventName, tierTag, place, pts, at }] (52-week rolling Top 10)
    dailyBot: { date: todayKey(), beginnerWins: 0 },
    history: [],  // tối đa 25 trận gần nhất
    updatedAt: Date.now(),
  };
}

export function computeBwfRanking(profile, now = Date.now()) {
  const list = Array.isArray(profile?.bwfResults) ? profile.bwfResults : [];
  const active = [];
  let expiredCount = 0;
  for (const r of list) {
    if (!r || !Number.isFinite(Number(r.pts)) || Number(r.pts) <= 0) continue;
    const at = Number.isFinite(Number(r.at)) ? Number(r.at) : now;
    if (now - at <= BWF_WINDOW_MS) {
      active.push({
        ...r,
        pts: Math.round(Number(r.pts)),
        at,
        weeksLeft: Math.max(1, Math.ceil((BWF_WINDOW_MS - Math.max(0, now - at)) / (7 * 86400000))),
      });
    } else {
      expiredCount++;
    }
  }
  active.sort((a, b) => b.pts - a.pts || b.at - a.at);
  const top10 = active.slice(0, BWF_TOP_N);
  const totalPts = top10.reduce((sum, r) => sum + r.pts, 0);
  const minTop10Pts = top10.length >= BWF_TOP_N ? top10[BWF_TOP_N - 1].pts : 0;
  if (profile) profile.rankPts = totalPts;
  return {
    totalPts,
    top10,
    activeCount: active.length,
    expiredCount,
    minTop10Pts,
    windowWeeks: BWF_WINDOW_WEEKS,
    maxSlots: BWF_TOP_N,
  };
}

function addBwfResult(profile, entry, now = Date.now()) {
  if (!Array.isArray(profile.bwfResults)) profile.bwfResults = [];
  const before = computeBwfRanking(profile, now).totalPts;
  const pts = Math.max(0, Math.round(Number(entry.pts) || 0));
  const item = {
    id: entry.id || `bwf_${now.toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    kind: entry.kind || 'bot',
    modeId: entry.modeId || 'bot',
    eventName: String(entry.eventName || 'Trận đấu').slice(0, 36),
    tierTag: String(entry.tierTag || 'MATCH').slice(0, 16),
    place: Number(entry.place) || 0,
    pts,
    at: Number.isFinite(Number(entry.at)) ? Number(entry.at) : now,
  };
  profile.bwfResults.push(item);
  // Ưu tiên giữ các kết quả còn hạn 52 tuần, tối đa 60 bản ghi
  const fresh = profile.bwfResults.filter((r) => r && now - (Number(r.at) || now) <= BWF_WINDOW_MS);
  const expired = profile.bwfResults.filter((r) => r && now - (Number(r.at) || now) > BWF_WINDOW_MS);
  fresh.sort((a, b) => (Number(b.pts) || 0) - (Number(a.pts) || 0) || (Number(b.at) || 0) - (Number(a.at) || 0));
  profile.bwfResults = [...fresh, ...expired].slice(0, 60);

  const after = computeBwfRanking(profile, now);
  const netDelta = Math.max(0, after.totalPts - before);
  const counted = after.top10.some((r) => r.id === item.id);
  return {
    rawPts: pts,
    netDelta,
    counted,
    totalPts: after.totalPts,
    minTop10Pts: after.minTop10Pts,
    activeSlots: after.top10.length,
  };
}

export function normalizeCareer(raw, fallbackName = 'Trần Minh Khoa', fallbackCountry = 'VN') {
  const base = createDefaultCareer(fallbackName, fallbackCountry);
  if (!raw || typeof raw !== 'object') return base;
  const num = (v, fb = 0) => (Number.isFinite(Number(v)) ? Math.max(0, Number(v)) : fb);
  const updatedAt = num(raw.updatedAt, Date.now());
  const legacyPts = Math.round(num(raw.rankPts, 0));
  let bwfResults = Array.isArray(raw.bwfResults)
    ? raw.bwfResults
      .filter((r) => r && Number.isFinite(Number(r.pts)) && Number(r.pts) > 0)
      .slice(0, 60)
      .map((r) => ({
        id: typeof r.id === 'string' && r.id ? r.id : `bwf_${Math.random().toString(36).slice(2, 8)}`,
        kind: r.kind || 'bot',
        modeId: r.modeId || 'bot',
        eventName: String(r.eventName || 'Trận đấu').slice(0, 36),
        tierTag: String(r.tierTag || 'MATCH').slice(0, 16),
        place: Math.round(num(r.place, 0)),
        pts: Math.round(num(r.pts, 0)),
        at: num(r.at, updatedAt),
      }))
    : [];
  // Di trú an toàn từ hồ sơ v35-v40 sang cơ chế Top 10 / 52 tuần (không mất điểm cũ)
  if (bwfResults.length === 0 && legacyPts > 0) {
    bwfResults = [{
      id: 'legacy_seed',
      kind: 'legacy',
      modeId: 'legacy',
      eventName: 'Điểm tích lũy trước v41',
      tierTag: 'LEGACY',
      place: 0,
      pts: legacyPts,
      at: updatedAt,
    }];
  }
  const out = {
    schema: CAREER_SCHEMA_VERSION,
    playerId: typeof raw.playerId === 'string' && raw.playerId.length >= 4 ? raw.playerId : base.playerId,
    name: String(raw.name || base.name).trim().slice(0, 22) || base.name,
    country: String(raw.country || base.country).toUpperCase().slice(0, 3) || 'VN',
    rankPts: legacyPts,
    elo: Math.max(100, Math.round(num(raw.elo, 1000))),
    botWins: Math.round(num(raw.botWins, 0)),
    botLosses: Math.round(num(raw.botLosses, 0)),
    onlineWins: Math.round(num(raw.onlineWins, 0)),
    onlineLosses: Math.round(num(raw.onlineLosses, 0)),
    streak: Math.round(num(raw.streak, 0)),
    bestStreak: Math.round(num(raw.bestStreak, 0)),
    tournamentsWon: Math.round(num(raw.tournamentsWon, 0)),
    trophies: Array.isArray(raw.trophies)
      ? raw.trophies.filter((t) => t && t.id && t.title).slice(0, 120)
      : [],
    bwfResults,
    dailyBot: (raw.dailyBot && typeof raw.dailyBot.date === 'string')
      ? { date: raw.dailyBot.date, beginnerWins: Math.round(num(raw.dailyBot.beginnerWins, 0)) }
      : base.dailyBot,
    history: Array.isArray(raw.history) ? raw.history.slice(0, 25) : [],
    updatedAt,
  };
  if (out.bwfResults.length > 0) computeBwfRanking(out);
  return out;
}

export function loadCareer(name = 'Trần Minh Khoa', country = 'VN') {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(CAREER_STORAGE_KEY) || 'null');
    return normalizeCareer(raw, name, country);
  } catch (e) {
    return createDefaultCareer(name, country);
  }
}

export function saveCareer(profile) {
  if (!profile) return;
  profile.updatedAt = Date.now();
  try {
    globalThis.localStorage?.setItem(CAREER_STORAGE_KEY, JSON.stringify(profile));
  } catch (e) {}
}

function pushHistory(profile, entry) {
  if (!Array.isArray(profile.history)) profile.history = [];
  profile.history.unshift({ ...entry, at: Date.now() });
  if (profile.history.length > 25) profile.history.length = 25;
}

export function recordBotMatch(profile, { won = false, diff = 'normal', botId = 'lindan', botName = '', scoreStr = '' } = {}) {
  const tier = BOT_MATCH_PTS[diff] || BOT_MATCH_PTS.normal;
  const opp = botName || BOT_ROSTER[botId]?.name || 'Bot';
  const today = todayKey();
  if (!profile.dailyBot || profile.dailyBot.date !== today) {
    profile.dailyBot = { date: today, beginnerWins: 0 };
  }

  let ptsDelta = won ? tier.win : tier.loss;
  let capped = false;
  if (won && diff === 'beginner') {
    profile.dailyBot.beginnerWins++;
    if (profile.dailyBot.beginnerWins > 5) {
      ptsDelta = 15; // Giảm còn 15đ/trận sau 5 trận Tập chơi/ngày để chống farm điểm
      capped = true;
    }
  }
  if (won && diff === 'hard') ptsDelta += Math.min(120, profile.streak * 20);

  if (won) {
    profile.botWins++;
    profile.streak++;
    if (profile.streak > profile.bestStreak) profile.bestStreak = profile.streak;
  } else {
    profile.botLosses++;
    profile.streak = 0;
  }
  const bwf = addBwfResult(profile, {
    kind: 'bot',
    modeId: `bot_${diff}`,
    eventName: `vs ${opp}`,
    tierTag: diff === 'hard' ? 'BOT HARD' : diff === 'normal' ? 'BOT MED' : diff === 'easy' ? 'BOT EASY' : 'BOT NEW',
    place: won ? 1 : 2,
    pts: ptsDelta,
  });
  pushHistory(profile, { kind: 'bot', opp, diff, won, scoreStr, ptsDelta, netDelta: bwf.netDelta, counted: bwf.counted });
  profile.updatedAt = Date.now();
  return {
    ptsDelta,
    netDelta: bwf.netDelta,
    counted: bwf.counted,
    minTop10Pts: bwf.minTop10Pts,
    activeSlots: bwf.activeSlots,
    eloDelta: 0,
    capped,
    totalPts: bwf.totalPts,
  };
}

export function recordOnlineMatch(profile, { won = false, oppName = 'Đối thủ', oppElo = 1000, scoreStr = '' } = {}) {
  const myElo = Math.max(100, Number(profile.elo) || 1000);
  const foeElo = Math.max(100, Number(oppElo) || 1000);
  const expected = 1 / (1 + Math.pow(10, (foeElo - myElo) / 400));
  const K = 32;
  const eloDelta = Math.round(K * ((won ? 1 : 0) - expected));
  profile.elo = Math.max(100, myElo + eloDelta);

  const ptsDelta = won
    ? Math.max(320, Math.round(420 + (foeElo - myElo) * 0.35))
    : Math.max(60, 100);

  if (won) {
    profile.onlineWins++;
    profile.streak++;
    if (profile.streak > profile.bestStreak) profile.bestStreak = profile.streak;
  } else {
    profile.onlineLosses++;
    profile.streak = 0;
  }
  const bwf = addBwfResult(profile, {
    kind: 'online',
    modeId: 'online',
    eventName: `Online vs ${oppName}`,
    tierTag: 'ONLINE 1V1',
    place: won ? 1 : 2,
    pts: ptsDelta,
  });
  pushHistory(profile, { kind: 'online', opp: oppName, won, scoreStr, ptsDelta, netDelta: bwf.netDelta, counted: bwf.counted, eloDelta });
  profile.updatedAt = Date.now();
  return {
    ptsDelta,
    netDelta: bwf.netDelta,
    counted: bwf.counted,
    minTop10Pts: bwf.minTop10Pts,
    activeSlots: bwf.activeSlots,
    eloDelta,
    totalPts: bwf.totalPts,
    elo: profile.elo,
  };
}

export const TOURN_TIER_LABELS = {
  regional: 'SUPER 300',
  seagames: 'SUPER 500',
  ladder: 'SUPER 750',
  knockout: 'SUPER 1000',
  worldtour: 'FINALS',
  worlds: 'WORLDS',
  olympic: 'OLYMPIC',
};

export function recordTournamentAward(profile, ceremony) {
  if (!profile || !ceremony) return { ptsDelta: 0, netDelta: 0, counted: false, saved: false };
  const place = Math.min(3, Math.max(1, Number(ceremony.place) || 1));
  const table = TOURN_RANK_PTS[ceremony.modeId] || TOURN_RANK_PTS.knockout;
  const ptsDelta = table[place - 1] || 500;
  if (place === 1) profile.tournamentsWon++;

  const bwf = addBwfResult(profile, {
    kind: 'tourn',
    modeId: ceremony.modeId || 'knockout',
    eventName: ceremony.eventName || 'PHUOC THANH OPEN 2027',
    tierTag: TOURN_TIER_LABELS[ceremony.modeId] || 'TOURN',
    place,
    pts: ptsDelta,
  });

  const award = {
    id: `aw_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    modeId: ceremony.modeId || 'knockout',
    eventName: ceremony.eventName || 'PHUOC THANH OPEN 2027',
    title: ceremony.title || (place === 1 ? 'Vô địch' : place === 2 ? 'Á quân' : 'Hạng 3'),
    awardKind: ceremony.awardKind || 'cup', // 'cup' | 'medal' | 'cup_and_medal'
    tier: ceremony.tier || (place === 1 ? 'gold' : place === 2 ? 'silver' : 'bronze'),
    place,
    arena: ceremony.arena || 'ptnex',
    pts: ptsDelta,
    earnedAt: Date.now(),
  };
  if (!Array.isArray(profile.trophies)) profile.trophies = [];
  profile.trophies.unshift(award);
  pushHistory(profile, { kind: 'tourn', opp: award.eventName, won: place === 1, scoreStr: award.title, ptsDelta, netDelta: bwf.netDelta, counted: bwf.counted });
  profile.updatedAt = Date.now();
  return {
    ptsDelta,
    netDelta: bwf.netDelta,
    counted: bwf.counted,
    minTop10Pts: bwf.minTop10Pts,
    activeSlots: bwf.activeSlots,
    award,
    totalPts: bwf.totalPts,
  };
}

export function buildGlobalLeaderboard(profile, onlineList = [], botRankMap = null) {
  const rows = [];
  const seen = new Set();

  let botLookup = null;
  if (Array.isArray(botRankMap)) {
    botLookup = {};
    for (const item of botRankMap) {
      if (item && typeof item.botId === 'string') botLookup[item.botId] = item;
    }
  } else if (botRankMap && typeof botRankMap === 'object') {
    botLookup = botRankMap;
  }

  // Dàn 22 tuyển thủ chuẩn BWF (cập nhật động từ kết quả giải đấu toàn cầu)
  for (const b of BOT_LIST) {
    const seedPts = PRO_RANK_SEEDS[b.id] || 60000;
    const dyn = botLookup ? botLookup[b.id] : null;
    const pts = (dyn && Number.isFinite(Number(dyn.rankPts))) ? Math.max(0, Math.round(Number(dyn.rankPts))) : seedPts;
    const elo = (dyn && Number.isFinite(Number(dyn.elo))) ? Math.max(100, Math.round(Number(dyn.elo))) : Math.round(1350 + (pts - 55000) / 85);
    const trophies = (dyn && Number.isFinite(Number(dyn.trophies))) ? Math.max(0, Math.round(Number(dyn.trophies))) : (seedPts >= 95000 ? 6 : seedPts >= 88000 ? 4 : seedPts >= 80000 ? 2 : 1);
    const wins = (dyn && Number.isFinite(Number(dyn.wins))) ? Math.max(0, Math.round(Number(dyn.wins))) : Math.round(seedPts / 2100);
    const losses = (dyn && Number.isFinite(Number(dyn.losses))) ? Math.max(0, Math.round(Number(dyn.losses))) : Math.max(4, Math.round((108000 - seedPts) / 3800));
    rows.push({
      id: `bot_${b.id}`,
      botId: b.id,
      name: b.name,
      country: b.country,
      rankPts: pts,
      elo,
      trophies,
      wins,
      losses,
      isBot: true,
      isMe: false,
    });
  }

  // Người chơi Online đồng bộ từ máy chủ
  if (Array.isArray(onlineList)) {
    for (const p of onlineList) {
      if (!p || !p.playerId || p.playerId === profile?.playerId || seen.has(p.playerId)) continue;
      seen.add(p.playerId);
      rows.push({
        id: p.playerId,
        name: String(p.name || 'VĐV Online').slice(0, 22),
        country: p.country || 'VN',
        rankPts: Number(p.rankPts) || 0,
        elo: Number(p.elo) || 1000,
        trophies: Number(p.trophies) || 0,
        wins: Number(p.wins) || 0,
        losses: Number(p.losses) || 0,
        isBot: false,
        isMe: false,
      });
    }
  }

  // Hồ sơ người chơi hiện tại
  if (profile) {
    rows.push({
      id: profile.playerId,
      name: profile.name,
      country: profile.country,
      rankPts: Number(profile.rankPts) || 0,
      elo: Number(profile.elo) || 1000,
      trophies: Array.isArray(profile.trophies) ? profile.trophies.length : 0,
      wins: (profile.botWins || 0) + (profile.onlineWins || 0),
      losses: (profile.botLosses || 0) + (profile.onlineLosses || 0),
      isBot: false,
      isMe: true,
    });
  }

  rows.sort((a, b) => b.rankPts - a.rankPts || b.elo - a.elo || b.trophies - a.trophies || (a.isMe ? -1 : 1));
  return rows.map((r, i) => ({ ...r, rank: i + 1, tier: getRankTier(r.rankPts) }));
}

export function buildOnlineLeaderboard(profile, onlineList = []) {
  const rows = [];
  const seen = new Set();
  if (Array.isArray(onlineList)) {
    for (const p of onlineList) {
      if (!p || !p.playerId || p.playerId === profile?.playerId || seen.has(p.playerId)) continue;
      seen.add(p.playerId);
      rows.push({
        id: p.playerId,
        name: String(p.name || 'VĐV Online').slice(0, 22),
        country: p.country || 'VN',
        rankPts: Number(p.rankPts) || 0,
        elo: Number(p.elo) || 1000,
        trophies: Number(p.trophies) || 0,
        wins: Number(p.onlineWins ?? p.wins) || 0,
        losses: Number(p.onlineLosses ?? p.losses) || 0,
        isBot: false,
        isMe: false,
      });
    }
  }
  if (profile) {
    rows.push({
      id: profile.playerId,
      name: profile.name,
      country: profile.country,
      rankPts: Number(profile.rankPts) || 0,
      elo: Number(profile.elo) || 1000,
      trophies: Array.isArray(profile.trophies) ? profile.trophies.length : 0,
      wins: profile.onlineWins || 0,
      losses: profile.onlineLosses || 0,
      isBot: false,
      isMe: true,
    });
  }
  rows.sort((a, b) => b.elo - a.elo || b.rankPts - a.rankPts || (a.isMe ? -1 : 1));
  return rows.map((r, i) => ({ ...r, rank: i + 1, tier: getRankTier(r.rankPts) }));
}

export function exportCareerCode(profile) {
  const clean = normalizeCareer(profile);
  const json = JSON.stringify(clean);
  if (typeof btoa === 'function') {
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return `SA27:${btoa(bin)}`;
  }
  return `SA27:${Buffer.from(json, 'utf8').toString('base64')}`;
}

export function importCareerCode(code) {
  const s = String(code || '').trim();
  if (!s.startsWith('SA27:')) return null;
  const b64 = s.slice(5);
  try {
    let json = '';
    if (typeof atob === 'function') {
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      json = new TextDecoder().decode(bytes);
    } else {
      json = Buffer.from(b64, 'base64').toString('utf8');
    }
    const parsed = JSON.parse(json);
    if (!parsed || typeof parsed !== 'object' || typeof parsed.playerId !== 'string') return null;
    return normalizeCareer(parsed);
  } catch (e) {
    return null;
  }
}
