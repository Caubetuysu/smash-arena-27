'use strict';
import { BOT_LIST, BOT_ROSTER } from './ai.js?v=54';

/* ============================================================
   Hệ thống Tạo Giải Đấu & Nghi thức Trao giải (Smash Arena 27 v35)
   - 7 hệ thống giải chuẩn quốc tế kèm sân đấu & cúp/huy chương riêng:
     1. regional  (Giải Khu vực · 8 VĐV · 3 vòng · Huy chương · sân regional)
     2. seagames  (SEA Games · 8 VĐV · 3 vòng · Huy chương · sân seagames)
     3. knockout  (Super 1000 Knockout 16 · 4 vòng · Cúp · sân ptnex)
     4. worldtour (World Tour Finals · 2 Bảng × 4 VĐV · Cúp · sân wtf)
     5. olympic   (Olympic Games · 16 VĐV · 4 vòng · Huy chương · sân olympic)
     6. worlds    (Vô địch Thế giới · 16 VĐV · 4 vòng · Cúp & HCV · sân worlds)
     7. ladder    (Leo tháp Grand Slam · 10 tầng · Cúp · sân allengland)
   ============================================================ */

export const REGIONS = {
  SEA: { id: 'SEA', label: 'Đông Nam Á', codes: ['VN', 'MY', 'ID', 'TH', 'SG'] },
  ASIA: { id: 'ASIA', label: 'Châu Á', codes: ['VN', 'CN', 'JP', 'KR', 'TW', 'MY', 'ID', 'TH', 'SG', 'IN'] },
  EUROPE: { id: 'EUROPE', label: 'Châu Âu', codes: ['DK', 'GB', 'FR'] },
};

export const TOURNAMENT_MODES = [
  {
    id: 'regional',
    name: 'Giải Khu vực (8 VĐV)',
    short: 'Khu vực 8',
    icon: '🌏',
    desc: 'Chọn khu vực ĐNÁ / Châu Á / Châu Âu · 3 vòng tranh Huy chương.',
    arena: 'regional',
    awardType: 'medal',
    tierTag: 'SUPER 300',
    bonusChampion: 1200,
    bonusStage: 140,
  },
  {
    id: 'seagames',
    name: 'SEA Games (8 VĐV)',
    short: 'SEA Games',
    icon: '🥇',
    desc: 'Đại hội Đông Nam Á: VN, MY, ID, TH, SG tranh HCV trên sân đỏ-vàng.',
    arena: 'seagames',
    awardType: 'medal',
    tierTag: 'ASEAN GAMES',
    bonusChampion: 1800,
    bonusStage: 180,
  },
  {
    id: 'knockout',
    name: 'Super 1000 (16 VĐV)',
    short: 'Knockout 16',
    icon: '🏆',
    desc: 'Nhánh đấu 4 vòng: Vòng 16 → Tứ kết → Bán kết → Chung kết tranh Cúp.',
    arena: 'ptnex',
    awardType: 'cup',
    tierTag: 'SUPER 1000',
    bonusChampion: 2500,
    bonusStage: 220,
  },
  {
    id: 'worldtour',
    name: 'World Tour Finals (8 VĐV)',
    short: 'World Tour 8',
    icon: '🌍',
    desc: '2 bảng A/B vòng tròn 3 lượt, Top 2 mỗi bảng vào Bán kết & Chung kết!',
    arena: 'wtf',
    awardType: 'cup',
    tierTag: 'FINALS',
    bonusChampion: 2800,
    bonusStage: 260,
  },
  {
    id: 'olympic',
    name: 'Olympic Games (16 VĐV)',
    short: 'Olympic 16',
    icon: '🏅',
    desc: 'Thế vận hội 4 vòng tranh bộ Huy chương Vàng – Bạc – Đồng Olympic.',
    arena: 'olympic',
    awardType: 'medal',
    tierTag: 'OLYMPIC',
    bonusChampion: 4000,
    bonusStage: 320,
  },
  {
    id: 'worlds',
    name: 'Vô địch Thế giới (16 VĐV)',
    short: 'Thế giới 16',
    icon: '👑',
    desc: 'Giải BWF World Championships 4 vòng danh giá nhất hành tinh.',
    arena: 'worlds',
    awardType: 'cup_and_medal',
    tierTag: 'WORLDS',
    bonusChampion: 3800,
    bonusStage: 300,
  },
  {
    id: 'ladder',
    name: 'Leo tháp Grand Slam (10 tầng)',
    short: 'Leo tháp 10',
    icon: '🔥',
    desc: 'Chinh phục 10 cao thủ Việt Nam & thế giới từ Tập chơi → Khó → BOSS!',
    arena: 'allengland',
    awardType: 'cup',
    tierTag: 'GRAND SLAM',
    bonusChampion: 3200,
    bonusStage: 240,
  },
];

export const TOURNAMENT_MODE_MAP = Object.fromEntries(TOURNAMENT_MODES.map((m) => [m.id, m]));

function shuffle(arr) {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function botStrength(botId, diff) {
  const b = BOT_ROSTER[botId] || BOT_ROSTER.lindan;
  const s = b.stats || {};
  const avg = ((s.power || 80) + (s.swingSpeed || 80) + (s.control || 80) + (s.speed || 80) + (s.stamina || 80) + (s.stability || 80)) / 6;
  const dMul = diff === 'hard' ? 1.12 : diff === 'normal' ? 1.0 : diff === 'easy' ? 0.9 : 0.8;
  return avg * dMul + (Math.random() - 0.5) * 9;
}

function simBotMatch(idA, idB, diff, points) {
  const aWins = botStrength(idA, diff) >= botStrength(idB, diff);
  const loserPts = Math.max(8, Math.min(points - 2, Math.round(points * (0.48 + Math.random() * 0.36))));
  return {
    winnerId: aWins ? idA : idB,
    scoreStr: aWins ? `${points}–${loserPts}` : `${loserPts}–${points}`,
    diffPts: points - loserPts,
  };
}

function makeBotEntry(botId) {
  const b = BOT_ROSTER[botId] || BOT_ROSTER.lindan;
  return { id: b.id, name: b.name, country: b.country, isPlayer: false };
}

function makePlayerEntry(playerName, playerCountry) {
  return { id: 'player', name: playerName || 'Bạn', country: playerCountry || 'VN', isPlayer: true };
}

function makeGroupFixtures(group) {
  return [
    { round: 1, a: group[0], b: group[1], winnerId: null, scoreStr: '' },
    { round: 1, a: group[2], b: group[3], winnerId: null, scoreStr: '' },
    { round: 2, a: group[0], b: group[2], winnerId: null, scoreStr: '' },
    { round: 2, a: group[1], b: group[3], winnerId: null, scoreStr: '' },
    { round: 3, a: group[0], b: group[3], winnerId: null, scoreStr: '' },
    { round: 3, a: group[1], b: group[2], winnerId: null, scoreStr: '' },
  ];
}

function makeStandings(group) {
  return group.map((e) => ({
    id: e.id, name: e.name, country: e.country, isPlayer: e.isPlayer,
    played: 0, won: 0, lost: 0, diff: 0, pts: 0,
  }));
}

function updateStandingList(list, winnerId, loserId, diffPts) {
  const w = list.find((s) => s.id === winnerId);
  const l = list.find((s) => s.id === loserId);
  if (w) { w.played++; w.won++; w.pts += 3; w.diff += Math.abs(diffPts); }
  if (l) { l.played++; l.lost++; l.diff -= Math.abs(diffPts); }
}

function sortStandingList(list) {
  list.sort((a, b) => b.pts - a.pts || b.won - a.won || b.diff - a.diff || (a.isPlayer ? -1 : 1));
}

function isBracketMode(mode) {
  return ['regional', 'seagames', 'knockout', 'olympic', 'worlds'].includes(mode);
}

function finishRemainingBracket(t) {
  if (!t || !Array.isArray(t.rounds) || t.rounds.length === 0) return { champEntry: null, runnerEntry: null };
  for (let r = t.roundIdx; r < t.rounds.length; r++) {
    const rd = t.rounds[r];
    if (!rd) continue;
    if (r > t.roundIdx && (!Array.isArray(rd.matches) || rd.matches.length === 0)) {
      const prevRd = t.rounds[r - 1];
      const winners = (prevRd?.matches || []).map((x) => (x.winnerId === x.a.id ? x.a : x.b));
      rd.matches = [];
      for (let i = 0; i < winners.length; i += 2) {
        if (!winners[i] || !winners[i + 1]) continue;
        rd.matches.push({
          id: `r${r}_${i / 2}`,
          round: rd.name,
          a: winners[i],
          b: winners[i + 1],
          winnerId: null,
          scoreStr: '',
        });
      }
    }
    for (const m of rd.matches || []) {
      if (m.winnerId) continue;
      const sim = simBotMatch(m.a.id, m.b.id, t.diff, t.points);
      m.winnerId = sim.winnerId;
      m.scoreStr = sim.scoreStr;
    }
  }
  const finalRd = t.rounds[t.rounds.length - 1];
  const fm = finalRd?.matches?.[0];
  if (!fm || !fm.winnerId) return { champEntry: null, runnerEntry: null };
  const champEntry = fm.winnerId === fm.a.id ? fm.a : fm.b;
  const runnerEntry = fm.winnerId === fm.a.id ? fm.b : fm.a;
  t.championId = champEntry.id;
  return { champEntry, runnerEntry };
}

function finishRemainingWorldTour(t) {
  if (!t) return { champEntry: null, runnerEntry: null };
  const findEntry = (list, id) => (Array.isArray(list) ? list.find((e) => e.id === id) : null);
  const allEntries = [...(Array.isArray(t.group) ? t.group : []), ...(Array.isArray(t.groupB) ? t.groupB : [])];

  if (Array.isArray(t.standingsB) && Array.isArray(t.groupB)) {
    if (!Array.isArray(t.semiMatches) || t.semiMatches.length < 2) {
      const top2A = (t.standings || []).slice(0, 2);
      const top2B = t.standingsB.slice(0, 2);
      const a1 = findEntry(t.group, top2A[0]?.id);
      const a2 = findEntry(t.group, top2A[1]?.id);
      const b1 = findEntry(t.groupB, top2B[0]?.id);
      const b2 = findEntry(t.groupB, top2B[1]?.id);
      if (a1 && a2 && b1 && b2) {
        t.semiMatches = [
          { id: 'wt_sf0', a: a1, b: b2, winnerId: null, scoreStr: '' },
          { id: 'wt_sf1', a: b1, b: a2, winnerId: null, scoreStr: '' },
        ];
      }
    }
    for (const sm of t.semiMatches || []) {
      if (sm.winnerId) continue;
      const sim = simBotMatch(sm.a.id, sm.b.id, t.diff, t.points);
      sm.winnerId = sim.winnerId;
      sm.scoreStr = sim.scoreStr;
    }
    if ((!t.finalMatch || !t.finalMatch.winnerId) && Array.isArray(t.semiMatches) && t.semiMatches.length >= 2) {
      const w0 = t.semiMatches[0].winnerId === t.semiMatches[0].a.id ? t.semiMatches[0].a : t.semiMatches[0].b;
      const w1 = t.semiMatches[1].winnerId === t.semiMatches[1].a.id ? t.semiMatches[1].a : t.semiMatches[1].b;
      if (!t.finalMatch) {
        t.finalMatch = { a: w0, b: w1, winnerId: null, scoreStr: '' };
      }
    }
  } else if (!t.finalMatch) {
    const top2A = (t.standings || []).slice(0, 2);
    const eA = findEntry(allEntries, top2A[0]?.id);
    const eB = findEntry(allEntries, top2A[1]?.id);
    if (eA && eB) {
      t.finalMatch = { a: eA, b: eB, winnerId: null, scoreStr: '' };
    }
  }

  if (t.finalMatch && !t.finalMatch.winnerId) {
    const sim = simBotMatch(t.finalMatch.a.id, t.finalMatch.b.id, t.diff, t.points);
    t.finalMatch.winnerId = sim.winnerId;
    t.finalMatch.scoreStr = sim.scoreStr;
  }
  if (!t.finalMatch || !t.finalMatch.winnerId) return { champEntry: null, runnerEntry: null };
  const champEntry = t.finalMatch.winnerId === t.finalMatch.a.id ? t.finalMatch.a : t.finalMatch.b;
  const runnerEntry = t.finalMatch.winnerId === t.finalMatch.a.id ? t.finalMatch.b : t.finalMatch.a;
  t.championId = champEntry.id;
  return { champEntry, runnerEntry };
}

function isBotEntry(e) {
  return !!e && !e.isPlayer && e.id && e.id !== 'player';
}

function collectBracketBotResults(t) {
  const map = new Map();
  const ensure = (e) => {
    if (!isBotEntry(e)) return null;
    if (!map.has(e.id)) {
      map.set(e.id, { botId: e.id, place: 9, wins: 0, losses: 0, trophy: false });
    }
    return map.get(e.id);
  };
  const rounds = Array.isArray(t?.rounds) ? t.rounds : [];
  const totalRds = rounds.length;
  for (let rIdx = 0; rIdx < totalRds; rIdx++) {
    const rd = rounds[rIdx];
    const fromEnd = totalRds - 1 - rIdx;
    const loserPlace = fromEnd === 0 ? 2 : fromEnd === 1 ? 3 : fromEnd === 2 ? 5 : 9;
    for (const m of rd?.matches || []) {
      const aRec = ensure(m.a);
      const bRec = ensure(m.b);
      if (!m.winnerId) continue;
      const aWon = m.winnerId === m.a.id;
      if (aWon) {
        if (aRec) { aRec.wins++; if (fromEnd === 0) aRec.place = 1; }
        if (bRec) { bRec.losses++; bRec.place = Math.min(bRec.place, loserPlace); }
      } else {
        if (bRec) { bRec.wins++; if (fromEnd === 0) bRec.place = 1; }
        if (aRec) { aRec.losses++; aRec.place = Math.min(aRec.place, loserPlace); }
      }
    }
  }
  const list = Array.from(map.values()).map((r) => ({ ...r, trophy: r.place <= 3 }));
  list.sort((a, b) => a.place - b.place || b.wins - a.wins);
  return list;
}

function collectWorldTourBotResults(t) {
  const map = new Map();
  const ensure = (e) => {
    if (!isBotEntry(e)) return null;
    if (!map.has(e.id)) {
      map.set(e.id, { botId: e.id, place: 9, wins: 0, losses: 0, trophy: false });
    }
    return map.get(e.id);
  };
  for (const e of [...(t?.group || []), ...(t?.groupB || [])]) ensure(e);

  const countMatch = (m) => {
    if (!m || !m.winnerId) return;
    const aRec = ensure(m.a);
    const bRec = ensure(m.b);
    if (m.winnerId === m.a.id) {
      if (aRec) aRec.wins++;
      if (bRec) bRec.losses++;
    } else {
      if (bRec) bRec.wins++;
      if (aRec) aRec.losses++;
    }
  };
  for (const m of t?.fixtures || []) countMatch(m);
  for (const m of t?.fixturesB || []) countMatch(m);
  for (const m of t?.semiMatches || []) countMatch(m);
  if (t?.finalMatch) countMatch(t.finalMatch);

  const applyStandingPlaces = (standings) => {
    if (!Array.isArray(standings)) return;
    standings.forEach((s, idx) => {
      if (!isBotEntry(s)) return;
      const rec = map.get(s.id);
      if (!rec) return;
      if (idx === 2) rec.place = 5;
      else if (idx >= 3) rec.place = 9;
      else rec.place = Math.min(rec.place, 5);
    });
  };
  applyStandingPlaces(t?.standings);
  applyStandingPlaces(t?.standingsB);

  for (const m of t?.semiMatches || []) {
    if (!m?.winnerId) continue;
    const loser = m.winnerId === m.a.id ? m.b : m.a;
    if (isBotEntry(loser)) {
      const rec = ensure(loser);
      if (rec) rec.place = 3;
    }
  }
  if (t?.finalMatch?.winnerId) {
    const winner = t.finalMatch.winnerId === t.finalMatch.a.id ? t.finalMatch.a : t.finalMatch.b;
    const loser = t.finalMatch.winnerId === t.finalMatch.a.id ? t.finalMatch.b : t.finalMatch.a;
    if (isBotEntry(loser)) {
      const rec = ensure(loser);
      if (rec) rec.place = 2;
    }
    if (isBotEntry(winner)) {
      const rec = ensure(winner);
      if (rec) rec.place = 1;
    }
  }

  const list = Array.from(map.values()).map((r) => ({ ...r, trophy: r.place <= 3 }));
  list.sort((a, b) => a.place - b.place || b.wins - a.wins);
  return list;
}

function collectLadderBotResults(t) {
  const stages = Array.isArray(t?.stages) ? t.stages : [];
  if (stages.length === 0) return [];
  const isChamp = t.status === 'champion';
  const elimIdx = isChamp ? -1 : Math.min(stages.length - 1, Math.max(0, Number(t.stageIdx) || 0));

  const records = stages.map((st, idx) => {
    const botId = st.bot?.id;
    let wins = 0;
    let losses = 0;
    if (isChamp) {
      losses = 1;
    } else if (idx < elimIdx) {
      losses = 1;
    } else if (idx === elimIdx) {
      wins = 1;
    }
    return { botId, idx, place: 9, wins, losses, trophy: false };
  }).filter((r) => !!r.botId);

  if (isChamp) {
    const byTop = [...records].sort((a, b) => b.idx - a.idx);
    byTop.forEach((r, rankIdx) => {
      if (rankIdx === 0) r.place = 2;
      else if (rankIdx === 1) r.place = 3;
      else if (rankIdx <= 3) r.place = 5;
      else r.place = 9;
    });
  } else {
    const champRec = records.find((r) => r.idx === elimIdx);
    if (champRec) champRec.place = 1;
    const others = records.filter((r) => r.idx !== elimIdx).sort((a, b) => b.idx - a.idx);
    others.forEach((r, rankIdx) => {
      if (rankIdx === 0) r.place = 2;
      else if (rankIdx === 1) r.place = 3;
      else if (rankIdx <= 3) r.place = 5;
      else r.place = 9;
    });
  }

  const list = records.map(({ botId, place, wins, losses }) => ({
    botId,
    place,
    wins,
    losses,
    trophy: place <= 3,
  }));
  list.sort((a, b) => a.place - b.place || b.wins - a.wins);
  return list;
}

function pickBotsByRegion(allBots, count, regionId) {
  const reg = REGIONS[regionId];
  if (!reg) return allBots.slice(0, count);
  const preferred = allBots.filter((id) => reg.codes.includes(BOT_ROSTER[id]?.country));
  const others = allBots.filter((id) => !reg.codes.includes(BOT_ROSTER[id]?.country));
  return [...preferred, ...others].slice(0, count);
}

function buildCeremony(t, place, oppEntry, thirdEntry = null) {
  const modeInfo = TOURNAMENT_MODE_MAP[t.mode] || TOURNAMENT_MODES[2];
  const tier = place === 1 ? 'gold' : place === 2 ? 'silver' : 'bronze';
  const awardKind = modeInfo.awardType || 'cup';
  const isMedal = awardKind === 'medal';
  const labelMap = isMedal
    ? { gold: 'Huy chương Vàng', silver: 'Huy chương Bạc', bronze: 'Huy chương Đồng' }
    : awardKind === 'cup_and_medal'
      ? { gold: 'Cúp Vô địch & HCV', silver: 'Á quân & HCB', bronze: 'Hạng 3 & HCĐ' }
      : { gold: 'Cúp Vô địch', silver: 'Cúp Á quân', bronze: 'Cúp Hạng 3' };
  const playerSlot = { name: t.player.name, country: t.player.country, isPlayer: true };
  const oppSlot = oppEntry ? { name: oppEntry.name, country: oppEntry.country, isPlayer: false } : { name: 'Đối thủ', country: 'CN', isPlayer: false };
  const thirdSlot = thirdEntry ? { name: thirdEntry.name, country: thirdEntry.country, isPlayer: false } : { name: 'Top 3', country: 'JP', isPlayer: false };
  let podium;
  if (place === 1) podium = [playerSlot, oppSlot, thirdSlot];
  else if (place === 2) podium = [oppSlot, playerSlot, thirdSlot];
  else podium = [oppSlot, thirdSlot, playerSlot];
  return {
    place,
    tier,
    awardKind,
    title: labelMap[tier],
    eventName: t.name,
    modeId: t.mode,
    arena: t.arena || modeInfo.arena || 'ptnex',
    podium,
  };
}

export function createTournament(opts = {}) {
  const mode = TOURNAMENT_MODE_MAP[opts.mode] ? opts.mode : 'knockout';
  const modeInfo = TOURNAMENT_MODE_MAP[mode];
  const region = REGIONS[opts.region] ? opts.region : 'SEA';
  const defaultNames = {
    regional: `GIẢI KHU VỰC ${REGIONS[region].label.toUpperCase()}`,
    seagames: 'SEA GAMES 2027 · ASEAN',
    olympic: 'OLYMPIC GAMES 2027',
    worlds: 'BWF WORLD CHAMPS 2027',
    worldtour: 'WORLD TOUR FINALS 2027',
    ladder: 'GRAND SLAM LADDER 2027',
    knockout: 'PHUOC THANH OPEN 2027',
  };
  const name = String(opts.name || defaultNames[mode] || 'PHUOC THANH OPEN 2027').trim().slice(0, 32) || defaultNames[mode];
  const points = opts.points === 11 ? 11 : 21;
  const games = opts.games === 3 ? 3 : 1;
  const diff = ['beginner', 'easy', 'normal', 'hard'].includes(opts.diff) ? opts.diff : 'normal';
  const player = makePlayerEntry(opts.playerName, opts.playerCountry);
  const allBots = shuffle(BOT_LIST.map((b) => b.id));

  const base = {
    id: `t_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    mode,
    name,
    arena: modeInfo.arena || 'ptnex',
    awardType: modeInfo.awardType || 'cup',
    region: mode === 'regional' ? region : (mode === 'seagames' ? 'SEA' : null),
    points,
    games,
    diff,
    status: 'active', // 'active' | 'champion' | 'eliminated'
    championId: null,
    player,
    bonusClaimed: false,
    history: [],
    createdAt: Date.now(),
  };

  if (mode === 'regional' || mode === 'seagames') {
    const regKey = mode === 'seagames' ? 'SEA' : region;
    const bots7 = pickBotsByRegion(allBots, 7, regKey).map(makeBotEntry);
    const participants = [player, ...bots7];
    const qf = [];
    for (let i = 0; i < 8; i += 2) {
      qf.push({ id: `qf_${i / 2}`, round: 'Tứ kết', a: participants[i], b: participants[i + 1], winnerId: null, scoreStr: '' });
    }
    return {
      ...base,
      roundIdx: 0, // 0=QF, 1=SF, 2=F
      rounds: [
        { name: 'Tứ kết', matches: qf },
        { name: 'Bán kết', matches: [] },
        { name: 'Chung kết', matches: [] },
      ],
    };
  }

  if (isBracketMode(mode)) {
    const bots15 = allBots.slice(0, 15).map(makeBotEntry);
    const participants = [player, ...bots15];
    const r16 = [];
    for (let i = 0; i < 16; i += 2) {
      r16.push({ id: `r16_${i / 2}`, round: 'Vòng 16', a: participants[i], b: participants[i + 1], winnerId: null, scoreStr: '' });
    }
    return {
      ...base,
      roundIdx: 0, // 0=R16, 1=QF, 2=SF, 3=F
      rounds: [
        { name: 'Vòng 16', matches: r16 },
        { name: 'Tứ kết', matches: [] },
        { name: 'Bán kết', matches: [] },
        { name: 'Chung kết', matches: [] },
      ],
    };
  }

  if (mode === 'worldtour') {
    const bots7 = allBots.slice(0, 7).map(makeBotEntry);
    const groupA = [player, bots7[0], bots7[1], bots7[2]];
    const groupB = [bots7[3], bots7[4], bots7[5], bots7[6]];
    return {
      ...base,
      phase: 'group', // 'group' | 'semi' | 'final'
      group: groupA,
      groupB,
      standings: makeStandings(groupA),
      standingsB: makeStandings(groupB),
      fixtures: makeGroupFixtures(groupA),
      fixturesB: makeGroupFixtures(groupB),
      semiMatches: [],
      finalMatch: null,
    };
  }

  // ladder: 10 tầng tăng dần từ cao thủ Việt Nam → Quốc tế → BOSS
  const ladderIds = [
    'nguyenhaidang',
    'leducphat',
    'nguyenthuylinh',
    'nguyentienminh',
    'kodainaraoka',
    'anthonyginting',
    'momota',
    'anseyoung',
    'axelsen',
    'lindan',
  ];
  const ladderDiffs = ['beginner', 'beginner', 'easy', 'easy', 'normal', 'normal', 'normal', 'hard', 'hard', 'hard'];
  const stages = ladderIds.map((botId, idx) => ({
    stage: idx + 1,
    title: idx === ladderIds.length - 1 ? `Tầng ${ladderIds.length} · BOSS` : `Tầng ${idx + 1}`,
    diff: ladderDiffs[idx],
    bot: makeBotEntry(botId),
    cleared: false,
    scoreStr: '',
    reward: 140 + idx * 75,
  }));
  return {
    ...base,
    stageIdx: 0,
    stages,
  };
}

export function getNextPlayerMatch(t) {
  if (!t || t.status !== 'active') return null;
  const modeInfo = TOURNAMENT_MODE_MAP[t.mode] || TOURNAMENT_MODES[2];
  const arena = t.arena || modeInfo.arena || 'ptnex';

  if (isBracketMode(t.mode)) {
    const rd = t.rounds[t.roundIdx];
    if (!rd) return null;
    const m = rd.matches.find((x) => !x.winnerId && (x.a?.isPlayer || x.b?.isPlayer));
    if (!m) return null;
    const opp = m.a.isPlayer ? m.b : m.a;
    return {
      roundLabel: rd.name,
      botId: opp.id,
      oppName: opp.name,
      oppCountry: opp.country,
      diff: t.diff,
      points: t.points,
      games: t.games,
      arena,
    };
  }

  if (t.mode === 'worldtour') {
    if (t.phase === 'group') {
      const m = t.fixtures.find((x) => !x.winnerId && (x.a.isPlayer || x.b.isPlayer));
      if (!m) return null;
      const opp = m.a.isPlayer ? m.b : m.a;
      const grpTag = t.standingsB ? 'Bảng A' : 'bảng';
      return {
        roundLabel: `Vòng ${grpTag} · Lượt ${m.round}/3`,
        botId: opp.id,
        oppName: opp.name,
        oppCountry: opp.country,
        diff: t.diff,
        points: t.points,
        games: t.games,
        arena,
      };
    }
    if (t.phase === 'semi' && Array.isArray(t.semiMatches)) {
      const m = t.semiMatches.find((x) => !x.winnerId && (x.a?.isPlayer || x.b?.isPlayer));
      if (!m) return null;
      const opp = m.a.isPlayer ? m.b : m.a;
      return {
        roundLabel: 'Bán kết World Tour',
        botId: opp.id,
        oppName: opp.name,
        oppCountry: opp.country,
        diff: t.diff,
        points: t.points,
        games: t.games,
        arena,
      };
    }
    if (t.phase === 'final' && t.finalMatch && !t.finalMatch.winnerId) {
      const opp = t.finalMatch.a.isPlayer ? t.finalMatch.b : t.finalMatch.a;
      return {
        roundLabel: 'Chung kết World Tour',
        botId: opp.id,
        oppName: opp.name,
        oppCountry: opp.country,
        diff: t.diff,
        points: t.points,
        games: t.games,
        arena,
      };
    }
    return null;
  }

  if (t.mode === 'ladder') {
    const st = t.stages[t.stageIdx];
    if (!st) return null;
    return {
      roundLabel: st.title,
      botId: st.bot.id,
      oppName: st.bot.name,
      oppCountry: st.bot.country,
      diff: st.diff,
      points: t.points,
      games: t.games,
      arena,
    };
  }
  return null;
}

export function recordPlayerMatchResult(t, playerWon, scoreStr = '') {
  const modeInfo = TOURNAMENT_MODE_MAP[t?.mode] || TOURNAMENT_MODES[2];
  if (!t || t.status !== 'active') return { bonusCoins: 0, event: 'none', ceremony: null };

  if (isBracketMode(t.mode)) {
    const rd = t.rounds[t.roundIdx];
    const m = rd.matches.find((x) => !x.winnerId && (x.a?.isPlayer || x.b?.isPlayer));
    if (!m) return { bonusCoins: 0, event: 'none', ceremony: null };
    const opp = m.a.isPlayer ? m.b : m.a;
    m.winnerId = playerWon ? 'player' : opp.id;
    m.scoreStr = scoreStr || (playerWon ? `${t.points}–15` : `15–${t.points}`);
    t.history.push(`${rd.name}: ${playerWon ? 'Thắng' : 'Thua'} ${opp.name} (${m.scoreStr})`);

    for (const om of rd.matches) {
      if (om.winnerId) continue;
      const sim = simBotMatch(om.a.id, om.b.id, t.diff, t.points);
      om.winnerId = sim.winnerId;
      om.scoreStr = sim.scoreStr;
    }

    const isFinalRd = t.roundIdx >= t.rounds.length - 1;
    const isSemiRd = t.roundIdx === t.rounds.length - 2;
    const getThirdEntry = () => {
      const sfRd = t.rounds[t.rounds.length - 2];
      if (!sfRd || !sfRd.matches.length) return null;
      const other = sfRd.matches.find((x) => !x.a.isPlayer && !x.b.isPlayer) || sfRd.matches[0];
      if (!other) return null;
      return other.winnerId === other.a.id ? other.b : other.a;
    };

    if (!playerWon) {
      t.status = 'eliminated';
      if (isFinalRd) {
        t.championId = opp.id;
        const ceremony = buildCeremony(t, 2, opp, getThirdEntry());
        return { bonusCoins: Math.round(modeInfo.bonusChampion * 0.25), event: 'eliminated', roundLabel: 'Á quân Chung kết', ceremony, botResults: collectBracketBotResults(t) };
      }
      const { champEntry, runnerEntry } = finishRemainingBracket(t);
      if (isSemiRd) {
        const ceremony = buildCeremony(t, 3, champEntry || opp, runnerEntry || opp);
        return { bonusCoins: Math.round(modeInfo.bonusChampion * 0.12), event: 'eliminated', roundLabel: 'Hạng 3 Bán kết', ceremony, botResults: collectBracketBotResults(t) };
      }
      return { bonusCoins: 0, event: 'eliminated', roundLabel: rd.name, ceremony: null, botResults: collectBracketBotResults(t) };
    }

    if (isFinalRd) {
      t.status = 'champion';
      t.championId = 'player';
      t.bonusClaimed = true;
      const ceremony = buildCeremony(t, 1, opp, getThirdEntry());
      return { bonusCoins: modeInfo.bonusChampion, event: 'champion', roundLabel: 'Chung kết', ceremony, botResults: collectBracketBotResults(t) };
    }

    const winners = rd.matches.map((x) => (x.winnerId === x.a.id ? x.a : x.b));
    const nextRd = t.rounds[t.roundIdx + 1];
    nextRd.matches = [];
    for (let i = 0; i < winners.length; i += 2) {
      nextRd.matches.push({
        id: `r${t.roundIdx + 1}_${i / 2}`,
        round: nextRd.name,
        a: winners[i],
        b: winners[i + 1],
        winnerId: null,
        scoreStr: '',
      });
    }
    t.roundIdx++;
    return { bonusCoins: modeInfo.bonusStage, event: 'advance', roundLabel: nextRd.name, ceremony: null, botResults: null };
  }

  if (t.mode === 'worldtour') {
    if (t.phase === 'group') {
      const m = t.fixtures.find((x) => !x.winnerId && (x.a.isPlayer || x.b.isPlayer));
      if (!m) return { bonusCoins: 0, event: 'none', ceremony: null };
      const opp = m.a.isPlayer ? m.b : m.a;
      const dp = Math.max(2, Math.round(t.points * 0.25));
      m.winnerId = playerWon ? 'player' : opp.id;
      m.scoreStr = scoreStr || (playerWon ? `${t.points}–${t.points - dp}` : `${t.points - dp}–${t.points}`);
      updateStandingList(t.standings, m.winnerId, playerWon ? opp.id : 'player', dp);
      t.history.push(`Lượt ${m.round}: ${playerWon ? 'Thắng' : 'Thua'} ${opp.name} (${m.scoreStr})`);

      for (const om of t.fixtures) {
        if (om.round !== m.round || om.winnerId) continue;
        const sim = simBotMatch(om.a.id, om.b.id, t.diff, t.points);
        om.winnerId = sim.winnerId;
        om.scoreStr = sim.scoreStr;
        const lId = sim.winnerId === om.a.id ? om.b.id : om.a.id;
        updateStandingList(t.standings, sim.winnerId, lId, sim.diffPts);
      }
      sortStandingList(t.standings);

      if (Array.isArray(t.fixturesB) && Array.isArray(t.standingsB)) {
        for (const om of t.fixturesB) {
          if (om.round !== m.round || om.winnerId) continue;
          const sim = simBotMatch(om.a.id, om.b.id, t.diff, t.points);
          om.winnerId = sim.winnerId;
          om.scoreStr = sim.scoreStr;
          const lId = sim.winnerId === om.a.id ? om.b.id : om.a.id;
          updateStandingList(t.standingsB, sim.winnerId, lId, sim.diffPts);
        }
        sortStandingList(t.standingsB);
      }

      const allGroupDone = t.fixtures.every((x) => !!x.winnerId);
      if (allGroupDone) {
        const top2A = t.standings.slice(0, 2);
        const playerInKO = top2A.some((s) => s.isPlayer);
        if (!playerInKO) {
          t.status = 'eliminated';
          finishRemainingWorldTour(t);
          if (!t.championId) t.championId = top2A[0].id;
          return { bonusCoins: 0, event: 'eliminated', roundLabel: 'Vòng bảng', ceremony: null, botResults: collectWorldTourBotResults(t) };
        }
        if (Array.isArray(t.standingsB) && Array.isArray(t.groupB)) {
          const top2B = t.standingsB.slice(0, 2);
          const findEntry = (list, id) => list.find((e) => e.id === id);
          const a1 = findEntry(t.group, top2A[0].id);
          const a2 = findEntry(t.group, top2A[1].id);
          const b1 = findEntry(t.groupB, top2B[0].id);
          const b2 = findEntry(t.groupB, top2B[1].id);
          t.phase = 'semi';
          t.semiMatches = [
            { id: 'wt_sf0', a: a1, b: b2, winnerId: null, scoreStr: '' },
            { id: 'wt_sf1', a: b1, b: a2, winnerId: null, scoreStr: '' },
          ];
          return { bonusCoins: modeInfo.bonusStage, event: 'advance', roundLabel: 'Bán kết World Tour', ceremony: null, botResults: null };
        }
        const eA = t.group.find((e) => e.id === top2A[0].id);
        const eB = t.group.find((e) => e.id === top2A[1].id);
        t.phase = 'final';
        t.finalMatch = { a: eA, b: eB, winnerId: null, scoreStr: '' };
        return { bonusCoins: modeInfo.bonusStage, event: 'advance', roundLabel: 'Chung kết World Tour', ceremony: null, botResults: null };
      }
      return { bonusCoins: playerWon ? modeInfo.bonusStage : 0, event: 'group_next', roundLabel: `Lượt ${m.round + 1}/3`, ceremony: null, botResults: null };
    }

    if (t.phase === 'semi' && Array.isArray(t.semiMatches)) {
      const m = t.semiMatches.find((x) => !x.winnerId && (x.a?.isPlayer || x.b?.isPlayer));
      if (!m) return { bonusCoins: 0, event: 'none', ceremony: null, botResults: null };
      const opp = m.a.isPlayer ? m.b : m.a;
      m.winnerId = playerWon ? 'player' : opp.id;
      m.scoreStr = scoreStr || (playerWon ? `${t.points}–15` : `15–${t.points}`);
      t.history.push(`Bán kết: ${playerWon ? 'Thắng' : 'Thua'} ${opp.name} (${m.scoreStr})`);

      for (const om of t.semiMatches) {
        if (om.winnerId) continue;
        const sim = simBotMatch(om.a.id, om.b.id, t.diff, t.points);
        om.winnerId = sim.winnerId;
        om.scoreStr = sim.scoreStr;
      }

      if (!playerWon) {
        t.status = 'eliminated';
        const { champEntry, runnerEntry } = finishRemainingWorldTour(t);
        if (!t.championId) t.championId = opp.id;
        const other = t.semiMatches.find((x) => x !== m);
        const otherWin = other ? (other.winnerId === other.a.id ? other.a : other.b) : opp;
        const ceremony = buildCeremony(t, 3, champEntry || opp, runnerEntry || otherWin);
        return { bonusCoins: 300, event: 'eliminated', roundLabel: 'Hạng 3–4 Bán kết', ceremony, botResults: collectWorldTourBotResults(t) };
      }
      const w0 = t.semiMatches[0].winnerId === t.semiMatches[0].a.id ? t.semiMatches[0].a : t.semiMatches[0].b;
      const w1 = t.semiMatches[1].winnerId === t.semiMatches[1].a.id ? t.semiMatches[1].a : t.semiMatches[1].b;
      t.phase = 'final';
      t.finalMatch = { a: w0, b: w1, winnerId: null, scoreStr: '' };
      return { bonusCoins: modeInfo.bonusStage, event: 'advance', roundLabel: 'Chung kết World Tour', ceremony: null, botResults: null };
    }

    if (t.phase === 'final' && t.finalMatch) {
      const opp = t.finalMatch.a.isPlayer ? t.finalMatch.b : t.finalMatch.a;
      t.finalMatch.winnerId = playerWon ? 'player' : opp.id;
      t.finalMatch.scoreStr = scoreStr || (playerWon ? `${t.points}–16` : `16–${t.points}`);
      t.history.push(`Chung kết: ${playerWon ? 'Thắng' : 'Thua'} ${opp.name} (${t.finalMatch.scoreStr})`);
      const otherSF = Array.isArray(t.semiMatches) ? t.semiMatches.find((x) => !x.a.isPlayer && !x.b.isPlayer) : null;
      const third = otherSF ? (otherSF.winnerId === otherSF.a.id ? otherSF.b : otherSF.a) : null;
      if (playerWon) {
        t.status = 'champion';
        t.championId = 'player';
        t.bonusClaimed = true;
        const ceremony = buildCeremony(t, 1, opp, third);
        return { bonusCoins: modeInfo.bonusChampion, event: 'champion', roundLabel: 'Chung kết', ceremony, botResults: collectWorldTourBotResults(t) };
      }
      t.status = 'eliminated';
      t.championId = opp.id;
      const ceremony = buildCeremony(t, 2, opp, third);
      return { bonusCoins: 450, event: 'eliminated', roundLabel: 'Á quân Chung kết', ceremony, botResults: collectWorldTourBotResults(t) };
    }
  }

  if (t.mode === 'ladder') {
    const st = t.stages[t.stageIdx];
    if (!st) return { bonusCoins: 0, event: 'none', ceremony: null, botResults: null };
    st.scoreStr = scoreStr || (playerWon ? `${t.points}–14` : `14–${t.points}`);
    t.history.push(`${st.title}: ${playerWon ? 'Thắng' : 'Thua'} ${st.bot.name} (${st.scoreStr})`);
    if (!playerWon) {
      t.status = 'eliminated';
      t.championId = st.bot.id;
      if (t.stageIdx === t.stages.length - 1) {
        const ceremony = buildCeremony(t, 2, st.bot, t.stages[t.stageIdx - 1]?.bot || null);
        return { bonusCoins: 600, event: 'eliminated', roundLabel: 'Á quân Đỉnh tháp', ceremony, botResults: collectLadderBotResults(t) };
      }
      return { bonusCoins: 0, event: 'eliminated', roundLabel: st.title, ceremony: null, botResults: collectLadderBotResults(t) };
    }
    st.cleared = true;
    if (t.stageIdx >= t.stages.length - 1) {
      t.status = 'champion';
      t.championId = 'player';
      t.bonusClaimed = true;
      const ceremony = buildCeremony(t, 1, st.bot, t.stages[t.stageIdx - 1]?.bot || null);
      return { bonusCoins: modeInfo.bonusChampion + st.reward, event: 'champion', roundLabel: 'Đỉnh tháp', ceremony, botResults: collectLadderBotResults(t) };
    }
    t.stageIdx++;
    return { bonusCoins: st.reward, event: 'advance', roundLabel: t.stages[t.stageIdx].title, ceremony: null, botResults: null };
  }

  return { bonusCoins: 0, event: 'none', ceremony: null, botResults: null };
}

export function getTournamentSummary(t) {
  if (!t) return null;
  const next = getNextPlayerMatch(t);
  const modeInfo = TOURNAMENT_MODE_MAP[t.mode] || TOURNAMENT_MODES[2];
  return {
    name: t.name,
    modeLabel: modeInfo.short,
    arena: t.arena || modeInfo.arena || 'ptnex',
    status: t.status,
    nextLabel: next ? `${next.roundLabel}: vs ${next.oppName}` : (t.status === 'champion' ? 'Vô địch 🏆' : 'Đã kết thúc'),
  };
}
