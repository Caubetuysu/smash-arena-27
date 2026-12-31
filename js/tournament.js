'use strict';
import { BOT_LIST, BOT_ROSTER } from './ai.js?v=34';

/* ============================================================
   Hệ thống Tạo Giải Đấu (Smash Arena 27 v34)
   - 3 chế độ nhiều vòng tận dụng dàn 22 tuyển thủ (4 VN + 18 QT):
     1. knockout  (Loại trực tiếp 16 VĐV: Vòng 16 → Tứ kết → Bán kết → Chung kết)
     2. worldtour (BWF World Tour Finals: 2 Bảng A/B × 4 VĐV → Bán kết → Chung kết)
     3. ladder    (Leo tháp Grand Slam 10 tầng: VN → Quốc tế → BOSS)
   ============================================================ */

export const TOURNAMENT_MODES = [
  {
    id: 'knockout',
    name: 'Loại trực tiếp (16 VĐV)',
    short: 'Knockout 16',
    icon: '🏆',
    desc: 'Nhánh đấu 4 vòng: Vòng 16 → Tứ kết → Bán kết → Chung kết. Thua là dừng!',
    bonusChampion: 2500,
    bonusStage: 220,
  },
  {
    id: 'worldtour',
    name: 'World Tour Finals (2 Bảng · 8 VĐV)',
    short: 'World Tour 8',
    icon: '🌍',
    desc: '2 bảng A/B đấu vòng tròn 3 lượt, Top 2 mỗi bảng vào Bán kết & Chung kết!',
    bonusChampion: 2800,
    bonusStage: 260,
  },
  {
    id: 'ladder',
    name: 'Leo tháp Grand Slam (10 tầng)',
    short: 'Leo tháp 10',
    icon: '🔥',
    desc: 'Chinh phục 10 cao thủ Việt Nam & thế giới từ Tập chơi → Khó → BOSS!',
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

export function createTournament(opts = {}) {
  const mode = TOURNAMENT_MODE_MAP[opts.mode] ? opts.mode : 'knockout';
  const name = String(opts.name || 'PHUOC THANH OPEN 2027').trim().slice(0, 32) || 'PHUOC THANH OPEN 2027';
  const points = opts.points === 11 ? 11 : 21;
  const games = opts.games === 3 ? 3 : 1;
  const diff = ['beginner', 'easy', 'normal', 'hard'].includes(opts.diff) ? opts.diff : 'normal';
  const player = makePlayerEntry(opts.playerName, opts.playerCountry);
  const allBots = shuffle(BOT_LIST.map((b) => b.id));

  const base = {
    id: `t_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    mode,
    name,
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

  if (mode === 'knockout') {
    const bots15 = allBots.slice(0, 15).map(makeBotEntry);
    const participants = [player, ...bots15];
    const r16 = [];
    for (let i = 0; i < 16; i += 2) {
      r16.push({
        id: `r16_${i / 2}`,
        round: 'Vòng 16',
        a: participants[i],
        b: participants[i + 1],
        winnerId: null,
        scoreStr: '',
      });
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

  if (t.mode === 'knockout') {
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
    };
  }
  return null;
}

export function recordPlayerMatchResult(t, playerWon, scoreStr = '') {
  const modeInfo = TOURNAMENT_MODE_MAP[t?.mode] || TOURNAMENT_MODES[0];
  if (!t || t.status !== 'active') return { bonusCoins: 0, event: 'none' };

  if (t.mode === 'knockout') {
    const rd = t.rounds[t.roundIdx];
    const m = rd.matches.find((x) => !x.winnerId && (x.a?.isPlayer || x.b?.isPlayer));
    if (!m) return { bonusCoins: 0, event: 'none' };
    const opp = m.a.isPlayer ? m.b : m.a;
    m.winnerId = playerWon ? 'player' : opp.id;
    m.scoreStr = scoreStr || (playerWon ? `${t.points}–15` : `15–${t.points}`);
    t.history.push(`${rd.name}: ${playerWon ? 'Thắng' : 'Thua'} ${opp.name} (${m.scoreStr})`);

    // Giả lập các trận AI cùng vòng
    for (const om of rd.matches) {
      if (om.winnerId) continue;
      const sim = simBotMatch(om.a.id, om.b.id, t.diff, t.points);
      om.winnerId = sim.winnerId;
      om.scoreStr = sim.scoreStr;
    }

    if (!playerWon) {
      t.status = 'eliminated';
      t.championId = opp.id;
      return { bonusCoins: 0, event: 'eliminated', roundLabel: rd.name };
    }

    if (t.roundIdx >= t.rounds.length - 1) {
      t.status = 'champion';
      t.championId = 'player';
      t.bonusClaimed = true;
      return { bonusCoins: modeInfo.bonusChampion, event: 'champion', roundLabel: 'Chung kết' };
    }

    // Tạo vòng kế tiếp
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
    return { bonusCoins: modeInfo.bonusStage, event: 'advance', roundLabel: nextRd.name };
  }

  if (t.mode === 'worldtour') {
    if (t.phase === 'group') {
      const m = t.fixtures.find((x) => !x.winnerId && (x.a.isPlayer || x.b.isPlayer));
      if (!m) return { bonusCoins: 0, event: 'none' };
      const opp = m.a.isPlayer ? m.b : m.a;
      const dp = Math.max(2, Math.round(t.points * 0.25));
      m.winnerId = playerWon ? 'player' : opp.id;
      m.scoreStr = scoreStr || (playerWon ? `${t.points}–${t.points - dp}` : `${t.points - dp}–${t.points}`);
      updateStandingList(t.standings, m.winnerId, playerWon ? opp.id : 'player', dp);
      t.history.push(`Lượt ${m.round}: ${playerWon ? 'Thắng' : 'Thua'} ${opp.name} (${m.scoreStr})`);

      // Giả lập trận AI cùng lượt ở Bảng A
      for (const om of t.fixtures) {
        if (om.round !== m.round || om.winnerId) continue;
        const sim = simBotMatch(om.a.id, om.b.id, t.diff, t.points);
        om.winnerId = sim.winnerId;
        om.scoreStr = sim.scoreStr;
        const lId = sim.winnerId === om.a.id ? om.b.id : om.a.id;
        updateStandingList(t.standings, sim.winnerId, lId, sim.diffPts);
      }
      sortStandingList(t.standings);

      // Giả lập các trận cùng lượt ở Bảng B (nếu giải 2 bảng 8 VĐV)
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
          t.championId = top2A[0].id;
          return { bonusCoins: 0, event: 'eliminated', roundLabel: 'Vòng bảng' };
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
          return { bonusCoins: modeInfo.bonusStage, event: 'advance', roundLabel: 'Bán kết World Tour' };
        }
        // Fallback cho dữ liệu lưu cũ 1 bảng (4 VĐV)
        const eA = t.group.find((e) => e.id === top2A[0].id);
        const eB = t.group.find((e) => e.id === top2A[1].id);
        t.phase = 'final';
        t.finalMatch = { a: eA, b: eB, winnerId: null, scoreStr: '' };
        return { bonusCoins: modeInfo.bonusStage, event: 'advance', roundLabel: 'Chung kết World Tour' };
      }
      return { bonusCoins: playerWon ? modeInfo.bonusStage : 0, event: 'group_next', roundLabel: `Lượt ${m.round + 1}/3` };
    }

    if (t.phase === 'semi' && Array.isArray(t.semiMatches)) {
      const m = t.semiMatches.find((x) => !x.winnerId && (x.a?.isPlayer || x.b?.isPlayer));
      if (!m) return { bonusCoins: 0, event: 'none' };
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
        t.championId = opp.id;
        return { bonusCoins: 300, event: 'eliminated', roundLabel: 'Hạng 3–4 Bán kết' };
      }
      const w0 = t.semiMatches[0].winnerId === t.semiMatches[0].a.id ? t.semiMatches[0].a : t.semiMatches[0].b;
      const w1 = t.semiMatches[1].winnerId === t.semiMatches[1].a.id ? t.semiMatches[1].a : t.semiMatches[1].b;
      t.phase = 'final';
      t.finalMatch = { a: w0, b: w1, winnerId: null, scoreStr: '' };
      return { bonusCoins: modeInfo.bonusStage, event: 'advance', roundLabel: 'Chung kết World Tour' };
    }

    if (t.phase === 'final' && t.finalMatch) {
      const opp = t.finalMatch.a.isPlayer ? t.finalMatch.b : t.finalMatch.a;
      t.finalMatch.winnerId = playerWon ? 'player' : opp.id;
      t.finalMatch.scoreStr = scoreStr || (playerWon ? `${t.points}–16` : `16–${t.points}`);
      t.history.push(`Chung kết: ${playerWon ? 'Thắng' : 'Thua'} ${opp.name} (${t.finalMatch.scoreStr})`);
      if (playerWon) {
        t.status = 'champion';
        t.championId = 'player';
        t.bonusClaimed = true;
        return { bonusCoins: modeInfo.bonusChampion, event: 'champion', roundLabel: 'Chung kết' };
      }
      t.status = 'eliminated';
      t.championId = opp.id;
      return { bonusCoins: 450, event: 'eliminated', roundLabel: 'Á quân Chung kết' };
    }
  }

  if (t.mode === 'ladder') {
    const st = t.stages[t.stageIdx];
    if (!st) return { bonusCoins: 0, event: 'none' };
    st.scoreStr = scoreStr || (playerWon ? `${t.points}–14` : `14–${t.points}`);
    t.history.push(`${st.title}: ${playerWon ? 'Thắng' : 'Thua'} ${st.bot.name} (${st.scoreStr})`);
    if (!playerWon) {
      t.status = 'eliminated';
      t.championId = st.bot.id;
      return { bonusCoins: 0, event: 'eliminated', roundLabel: st.title };
    }
    st.cleared = true;
    if (t.stageIdx >= t.stages.length - 1) {
      t.status = 'champion';
      t.championId = 'player';
      t.bonusClaimed = true;
      return { bonusCoins: modeInfo.bonusChampion + st.reward, event: 'champion', roundLabel: 'Đỉnh tháp' };
    }
    t.stageIdx++;
    return { bonusCoins: st.reward, event: 'advance', roundLabel: t.stages[t.stageIdx].title };
  }

  return { bonusCoins: 0, event: 'none' };
}

export function getTournamentSummary(t) {
  if (!t) return null;
  const next = getNextPlayerMatch(t);
  const modeInfo = TOURNAMENT_MODE_MAP[t.mode] || TOURNAMENT_MODES[0];
  return {
    name: t.name,
    modeLabel: modeInfo.short,
    status: t.status,
    nextLabel: next ? `${next.roundLabel}: vs ${next.oppName}` : (t.status === 'champion' ? 'Vô địch 🏆' : 'Đã kết thúc'),
  };
}
