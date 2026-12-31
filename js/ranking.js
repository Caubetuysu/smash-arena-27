'use strict';
import { BOT_LIST, BOT_ROSTER } from './ai.js?v=38';

/* ============================================================
   Hệ thống Hồ sơ Sự nghiệp, Cúp/Huy chương & BXH Toàn cầu (v35)
   - Lưu cố định dưới khóa `smash_arena_27_career_v1` (KHÔNG đổi tên
     khi update các phiên bản sau để bảo toàn điểm & cúp người chơi).
   - Chỉ nâng cấp schema tiến (forward-only) qua normalizeCareer().
   - Tính điểm BWF theo thành tích Bot, Online (ELO K=32) & Giải đấu.
   - Chống farm điểm Bot dễ bằng cơ chế giảm dần sau 5 trận/ngày.
   ============================================================ */

export const CAREER_STORAGE_KEY = 'smash_arena_27_career_v1';
export const CAREER_SCHEMA_VERSION = 1;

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

// Thưởng điểm BWF theo thứ hạng giải đấu [Vô địch (1st), Á quân (2nd), Hạng 3 (3rd)]
export const TOURN_RANK_PTS = {
  regional:  [1800, 1100, 600],
  seagames:  [2800, 1800, 1000],
  knockout:  [5500, 3400, 1800],
  worldtour: [6500, 4000, 2200],
  ladder:    [7500, 4200, 2200],
  worlds:    [10000, 6500, 3800],
  olympic:   [12000, 8000, 4800],
};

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
    dailyBot: { date: todayKey(), beginnerWins: 0 },
    history: [],  // tối đa 25 trận gần nhất
    updatedAt: Date.now(),
  };
}

export function normalizeCareer(raw, fallbackName = 'Trần Minh Khoa', fallbackCountry = 'VN') {
  const base = createDefaultCareer(fallbackName, fallbackCountry);
  if (!raw || typeof raw !== 'object') return base;
  const num = (v, fb = 0) => (Number.isFinite(Number(v)) ? Math.max(0, Number(v)) : fb);
  return {
    schema: CAREER_SCHEMA_VERSION,
    playerId: typeof raw.playerId === 'string' && raw.playerId.length >= 4 ? raw.playerId : base.playerId,
    name: String(raw.name || base.name).trim().slice(0, 22) || base.name,
    country: String(raw.country || base.country).toUpperCase().slice(0, 3) || 'VN',
    rankPts: Math.round(num(raw.rankPts, 0)),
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
    dailyBot: (raw.dailyBot && typeof raw.dailyBot.date === 'string')
      ? { date: raw.dailyBot.date, beginnerWins: Math.round(num(raw.dailyBot.beginnerWins, 0)) }
      : base.dailyBot,
    history: Array.isArray(raw.history) ? raw.history.slice(0, 25) : [],
    updatedAt: num(raw.updatedAt, Date.now()),
  };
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

  profile.rankPts = Math.max(0, (profile.rankPts || 0) + ptsDelta);
  if (won) {
    profile.botWins++;
    profile.streak++;
    if (profile.streak > profile.bestStreak) profile.bestStreak = profile.streak;
  } else {
    profile.botLosses++;
    profile.streak = 0;
  }
  pushHistory(profile, { kind: 'bot', opp, diff, won, scoreStr, ptsDelta });
  profile.updatedAt = Date.now();
  return { ptsDelta, eloDelta: 0, capped, totalPts: profile.rankPts };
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
  profile.rankPts = Math.max(0, (profile.rankPts || 0) + ptsDelta);

  if (won) {
    profile.onlineWins++;
    profile.streak++;
    if (profile.streak > profile.bestStreak) profile.bestStreak = profile.streak;
  } else {
    profile.onlineLosses++;
    profile.streak = 0;
  }
  pushHistory(profile, { kind: 'online', opp: oppName, won, scoreStr, ptsDelta, eloDelta });
  profile.updatedAt = Date.now();
  return { ptsDelta, eloDelta, totalPts: profile.rankPts, elo: profile.elo };
}

export function recordTournamentAward(profile, ceremony) {
  if (!profile || !ceremony) return { ptsDelta: 0, saved: false };
  const place = Math.min(3, Math.max(1, Number(ceremony.place) || 1));
  const table = TOURN_RANK_PTS[ceremony.modeId] || TOURN_RANK_PTS.knockout;
  const ptsDelta = table[place - 1] || 500;
  profile.rankPts = Math.max(0, (profile.rankPts || 0) + ptsDelta);
  if (place === 1) profile.tournamentsWon++;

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
  pushHistory(profile, { kind: 'tourn', opp: award.eventName, won: place === 1, scoreStr: award.title, ptsDelta });
  profile.updatedAt = Date.now();
  return { ptsDelta, award, totalPts: profile.rankPts };
}

export function buildGlobalLeaderboard(profile, onlineList = []) {
  const rows = [];
  const seen = new Set();

  // Dàn 22 tuyển thủ chuẩn BWF
  for (const b of BOT_LIST) {
    const pts = PRO_RANK_SEEDS[b.id] || 60000;
    rows.push({
      id: `bot_${b.id}`,
      name: b.name,
      country: b.country,
      rankPts: pts,
      elo: Math.round(1350 + (pts - 55000) / 85),
      trophies: pts >= 95000 ? 6 : pts >= 88000 ? 4 : pts >= 80000 ? 2 : 1,
      wins: Math.round(pts / 2100),
      losses: Math.max(4, Math.round((108000 - pts) / 3800)),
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
