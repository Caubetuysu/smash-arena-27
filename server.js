'use strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';

/* ============================================================
   Smash Arena 27 — Unified Static + WebSocket Server (Dev & Prod)
   - Chạy chung 1 cổng (PORT env hoặc 8080) cho cả giao diện & đấu 1v1 Online
   - Endpoint: /health, /api/rooms, /ws (WebSocket)
   ============================================================ */
const __filename = fileURLToPath(import.meta.url);
const ROOT = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.HOST || '0.0.0.0';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
};

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ALLOWED_COUNTRIES = new Set(['VN', 'CN', 'MY', 'ID', 'JP', 'DK', 'KR', 'TW', 'TH', 'IN', 'GB', 'FR', 'SG']);

const clients = new Map(); // ws -> client info
const rooms = new Map();   // code -> { code, host, guest, settings, rematch: Set, createdAt }
const waitingQueue = [];   // ws[]
let nextClientId = 1;

// Bảng xếp hạng toàn cầu người chơi (lưu bền vững qua data/leaderboard.json)
const LB_DIR = path.join(ROOT, 'data');
const LB_FILE = path.join(LB_DIR, 'leaderboard.json');
const BOT_LB_FILE = path.join(LB_DIR, 'bot_rankings.json');
const leaderboard = new Map();
try {
  if (fs.existsSync(LB_FILE)) {
    const arr = JSON.parse(fs.readFileSync(LB_FILE, 'utf8'));
    if (Array.isArray(arr)) {
      for (const r of arr) {
        if (r && typeof r.playerId === 'string') leaderboard.set(r.playerId, r);
      }
    }
  }
} catch {}

// Bảng xếp hạng BWF động cho 22 Bot Pro (lưu bền vững qua data/bot_rankings.json)
const BWF_WINDOW_WEEKS = 52;
const BWF_WINDOW_MS = BWF_WINDOW_WEEKS * 7 * 24 * 60 * 60 * 1000;
const BWF_TOP_N = 10;
const BOT_SEED_WEIGHTS = [1.14, 1.10, 1.07, 1.04, 1.01, 0.99, 0.96, 0.93, 0.90, 0.86];

const PRO_RANK_SEEDS = {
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

const TOURN_RANK_PTS = {
  regional:  [7000, 5950, 4900, 3850, 2750],
  seagames:  [9200, 7800, 6420, 5040, 3600],
  ladder:    [11000, 9350, 7700, 6050, 4320],
  knockout:  [12000, 10200, 8400, 6600, 4800],
  worldtour: [14000, 12000, 10000, 7500, 6000],
  worlds:    [14500, 12500, 10500, 8200, 6000],
  olympic:   [14500, 12500, 11500, 8200, 6000],
};

const TOURN_TIER_LABELS = {
  regional: 'SUPER 300',
  seagames: 'SUPER 500',
  ladder: 'SUPER 750',
  knockout: 'SUPER 1000',
  worldtour: 'FINALS',
  worlds: 'WORLDS',
  olympic: 'OLYMPIC',
};

function getTournamentPlacePts(modeId, place) {
  const table = TOURN_RANK_PTS[modeId] || TOURN_RANK_PTS.knockout;
  const p = Math.max(1, Math.round(Number(place) || 9));
  if (p === 1) return table[0];
  if (p === 2) return table[1];
  if (p <= 4) return table[2];
  if (p <= 8) return table[3];
  return table[4];
}

function makeBotSeedResults(seedPts) {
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

function createDefaultBotEntry(botId) {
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

function computeBotBwfRanking(entry, now = Date.now()) {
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

const botRankings = { bots: {}, processedTournaments: [] };
for (const botId of Object.keys(PRO_RANK_SEEDS)) {
  botRankings.bots[botId] = createDefaultBotEntry(botId);
}
try {
  if (fs.existsSync(BOT_LB_FILE)) {
    const parsed = JSON.parse(fs.readFileSync(BOT_LB_FILE, 'utf8'));
    if (parsed && typeof parsed === 'object') {
      if (Array.isArray(parsed.processedTournaments)) {
        botRankings.processedTournaments = parsed.processedTournaments
          .filter((id) => typeof id === 'string' && id.length > 0)
          .slice(-500);
      }
      if (parsed.bots && typeof parsed.bots === 'object') {
        for (const botId of Object.keys(PRO_RANK_SEEDS)) {
          const saved = parsed.bots[botId];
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
          botRankings.bots[botId] = entry;
        }
      }
    }
  }
} catch {}

function persistBotRankings() {
  try {
    fs.mkdirSync(LB_DIR, { recursive: true });
    fs.writeFileSync(BOT_LB_FILE, JSON.stringify(botRankings, null, 2), 'utf8');
  } catch {}
}

function getBotLeaderboardSummary() {
  return Object.keys(PRO_RANK_SEEDS).map((botId) => {
    const e = botRankings.bots[botId] || createDefaultBotEntry(botId);
    return {
      botId: e.botId,
      rankPts: e.rankPts,
      elo: e.elo,
      trophies: e.trophies,
      wins: e.wins,
      losses: e.losses,
      tournamentsPlayed: e.tournamentsPlayed || 0,
      updatedAt: e.updatedAt || 0,
    };
  });
}

function applyServerTournamentBots(raw = {}) {
  if (!raw || typeof raw !== 'object') {
    return { applied: false, deltas: [], bots: getBotLeaderboardSummary() };
  }
  const tournId = String(raw.tournId || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  if (tournId.length < 4) {
    return { applied: false, deltas: [], bots: getBotLeaderboardSummary() };
  }
  const modeId = String(raw.modeId || '').trim();
  if (!Object.prototype.hasOwnProperty.call(TOURN_RANK_PTS, modeId)) {
    return { applied: false, deltas: [], bots: getBotLeaderboardSummary() };
  }
  if (!Array.isArray(raw.results) || raw.results.length === 0) {
    return { applied: false, deltas: [], bots: getBotLeaderboardSummary() };
  }
  if (botRankings.processedTournaments.includes(tournId)) {
    return { applied: false, deltas: [], bots: getBotLeaderboardSummary() };
  }

  const now = Date.now();
  const eventName = String(raw.eventName || 'Giải đấu').trim().slice(0, 36) || 'Giải đấu';
  const tierTag = TOURN_TIER_LABELS[modeId] || 'TOURN';
  const seenBots = new Set();
  const deltas = [];

  for (const item of raw.results.slice(0, 16)) {
    if (!item || typeof item.botId !== 'string') continue;
    const botId = item.botId.trim();
    if (!Object.prototype.hasOwnProperty.call(PRO_RANK_SEEDS, botId) || seenBots.has(botId)) continue;
    seenBots.add(botId);

    const entry = botRankings.bots[botId] || createDefaultBotEntry(botId);
    botRankings.bots[botId] = entry;
    if (!Array.isArray(entry.bwfResults) || entry.bwfResults.length === 0) {
      entry.bwfResults = makeBotSeedResults(PRO_RANK_SEEDS[botId]);
    }
    const before = computeBotBwfRanking(entry, now);
    const place = Math.min(16, Math.max(1, Math.round(Number(item.place) || 9)));
    const rawPts = getTournamentPlacePts(modeId, place);
    const wins = Math.min(6, Math.max(0, Math.round(Number(item.wins) || 0)));
    const losses = Math.min(6, Math.max(0, Math.round(Number(item.losses) || 0)));
    const trophy = place >= 1 && place <= 3;

    entry.bwfResults.push({
      id: `${tournId}_${botId}`,
      modeId,
      eventName,
      tierTag,
      place,
      pts: rawPts,
      at: now,
      isSeed: false,
    });

    const seeds = entry.bwfResults.filter((r) => r && r.isSeed);
    const nonSeeds = entry.bwfResults
      .filter((r) => r && !r.isSeed && now - (Number(r.at) || now) <= BWF_WINDOW_MS)
      .sort((a, b) => (Number(b.pts) || 0) - (Number(a.pts) || 0) || (Number(b.at) || 0) - (Number(a.at) || 0))
      .slice(0, 30);
    entry.bwfResults = [...seeds, ...nonSeeds];

    const after = computeBotBwfRanking(entry, now);
    entry.wins = (entry.wins || 0) + wins;
    entry.losses = (entry.losses || 0) + losses;
    entry.tournamentsPlayed = (entry.tournamentsPlayed || 0) + 1;
    if (trophy) entry.trophies = (entry.trophies || 0) + 1;
    entry.updatedAt = now;

    deltas.push({
      botId,
      place,
      rawPts,
      netDelta: Math.max(0, after - before),
      rankPts: after,
    });
  }

  if (deltas.length === 0) {
    return { applied: false, deltas: [], bots: getBotLeaderboardSummary() };
  }

  botRankings.processedTournaments.push(tournId);
  if (botRankings.processedTournaments.length > 500) {
    botRankings.processedTournaments = botRankings.processedTournaments.slice(-500);
  }
  persistBotRankings();
  return { applied: true, deltas, bots: getBotLeaderboardSummary() };
}

function broadcastBotBoard() {
  const payload = { type: 'bot_board', bots: getBotLeaderboardSummary() };
  for (const ws of clients.keys()) {
    send(ws, payload);
  }
}

function persistLeaderboard() {
  try {
    fs.mkdirSync(LB_DIR, { recursive: true });
    const top = Array.from(leaderboard.values())
      .sort((a, b) => (b.rankPts || 0) - (a.rankPts || 0) || (b.elo || 1000) - (a.elo || 1000))
      .slice(0, 200);
    fs.writeFileSync(LB_FILE, JSON.stringify(top, null, 2), 'utf8');
  } catch {}
}

function getTopLeaderboard() {
  return Array.from(leaderboard.values())
    .sort((a, b) => (b.rankPts || 0) - (a.rankPts || 0) || (b.elo || 1000) - (a.elo || 1000))
    .slice(0, 50);
}

function sanitizeRankEntry(raw = {}) {
  const playerId = String(raw.playerId || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
  if (playerId.length < 4) return null;
  const num = (v, fb = 0, max = 999999) => (Number.isFinite(Number(v)) ? Math.min(max, Math.max(0, Math.round(Number(v)))) : fb);
  return {
    playerId,
    name: cleanName(raw.name),
    country: cleanCountry(raw.country),
    rankPts: num(raw.rankPts, 0, 500000),
    elo: Math.max(100, num(raw.elo, 1000, 4000)),
    trophies: num(raw.trophies, 0, 500),
    wins: num(raw.wins, 0, 50000),
    losses: num(raw.losses, 0, 50000),
    onlineWins: num(raw.onlineWins, 0, 50000),
    onlineLosses: num(raw.onlineLosses, 0, 50000),
    updatedAt: Date.now(),
  };
}

function send(ws, payload) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function cleanName(name) {
  const s = String(name || '').trim().slice(0, 22);
  return s || 'VĐV Online';
}

function cleanCountry(c) {
  const code = String(c || 'VN').toUpperCase();
  return ALLOWED_COUNTRIES.has(code) ? code : 'VN';
}

function cleanSettings(raw = {}) {
  const points = raw.points === 11 ? 11 : 21;
  const games = raw.games === 3 ? 3 : 1;
  const speed = ['slow', 'normal', 'fast'].includes(raw.speed) ? raw.speed : 'normal';
  return { points, games, speed };
}

function profileOf(ws) {
  const info = clients.get(ws);
  if (!info) return { id: 0, name: 'VĐV', country: 'VN', assist: false, elo: 1000 };
  return {
    id: info.id,
    name: info.name,
    country: info.country,
    assist: !!info.assist,
    elo: Math.max(100, Number(info.elo) || 1000),
  };
}

function genRoomCode() {
  for (let attempt = 0; attempt < 100; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    if (!rooms.has(code)) return code;
  }
  return `R${Date.now().toString(36).slice(-5).toUpperCase()}`;
}

function removeFromQueue(ws) {
  const idx = waitingQueue.indexOf(ws);
  if (idx !== -1) waitingQueue.splice(idx, 1);
}

function getPeer(ws) {
  const info = clients.get(ws);
  if (!info || !info.roomCode) return null;
  const room = rooms.get(info.roomCode);
  if (!room) return null;
  return room.host === ws ? room.guest : room.host;
}

function leaveRoom(ws, notifyPeer = true) {
  removeFromQueue(ws);
  const info = clients.get(ws);
  if (!info || !info.roomCode) return;
  const code = info.roomCode;
  info.roomCode = null;
  info.side = -1;
  const room = rooms.get(code);
  if (!room) return;
  const peer = room.host === ws ? room.guest : room.host;
  rooms.delete(code);
  if (peer) {
    const pInfo = clients.get(peer);
    if (pInfo) {
      pInfo.roomCode = null;
      pInfo.side = -1;
    }
    if (notifyPeer) send(peer, { type: 'opponent_left', code });
  }
}

function startPairedMatch(hostWs, guestWs, code, settings) {
  const room = {
    code,
    host: hostWs,
    guest: guestWs,
    settings: cleanSettings(settings),
    rematch: new Set(),
    createdAt: Date.now(),
  };
  rooms.set(code, room);

  const hInfo = clients.get(hostWs);
  const gInfo = clients.get(guestWs);
  hInfo.roomCode = code; hInfo.side = 0;
  gInfo.roomCode = code; gInfo.side = 1;

  send(hostWs, {
    type: 'match_start',
    code,
    isHost: true,
    localSide: 0,
    opponent: profileOf(guestWs),
    settings: room.settings,
  });
  send(guestWs, {
    type: 'match_start',
    code,
    isHost: false,
    localSide: 1,
    opponent: profileOf(hostWs),
    settings: room.settings,
  });
}

// ---------------- HTTP Static & Health ----------------
const server = http.createServer((req, res) => {
  const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = decodeURIComponent(reqUrl.pathname);

  if (pathname === '/health') {
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'no-store',
    });
    return res.end(JSON.stringify({
      ok: true,
      rooms: rooms.size,
      waiting: waitingQueue.length,
      clients: clients.size,
      uptime: Math.round(process.uptime()),
    }));
  }

  if (pathname === '/api/models') {
    const modelsDir = path.join(ROOT, 'assets', 'models');
    const scanSub = (sub) => {
      const out = {};
      const dir = path.join(modelsDir, sub);
      try {
        if (fs.existsSync(dir)) {
          for (const f of fs.readdirSync(dir)) {
            if (/\.glb$/i.test(f)) {
              const id = f.replace(/\.glb$/i, '');
              out[id] = `assets/models/${sub}/${f}`;
            }
          }
        }
      } catch {}
      return out;
    };
    const athletesScanRaw = scanSub('athletes');
    const athletesScan = {};
    for (const [k, v] of Object.entries(athletesScanRaw)) {
      athletesScan[k.toLowerCase()] = v;
    }
    const playerPath = fs.existsSync(path.join(modelsDir, 'player.glb')) ? 'assets/models/player.glb' : null;
    const oppPath = fs.existsSync(path.join(modelsDir, 'opponent.glb')) ? 'assets/models/opponent.glb' : null;
    const malePath = athletesScan.male || playerPath;
    const femalePath = athletesScan.female || oppPath;
    const byId = {};
    // Nạp ánh xạ archetype mặc định từ manifest.json để local & GitHub Pages giống hệt nhau
    try {
      const mPath = path.join(modelsDir, 'manifest.json');
      if (fs.existsSync(mPath)) {
        const mf = JSON.parse(fs.readFileSync(mPath, 'utf8'));
        if (mf?.athletes?.byId && typeof mf.athletes.byId === 'object') {
          for (const [k, v] of Object.entries(mf.athletes.byId)) {
            if (v) byId[String(k).toLowerCase()] = v;
          }
        }
      }
    } catch {}
    // File thực tế <id>.glb thả vào thư mục athletes/ sẽ luôn ghi đè manifest
    for (const [k, v] of Object.entries(athletesScan)) {
      if (k !== 'male' && k !== 'female') byId[k] = v;
    }
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'no-store',
    });
    return res.end(JSON.stringify({
      ok: true,
      athletes: { player: playerPath, opponent: oppPath, male: malePath, female: femalePath, byId },
      rackets: scanSub('rackets'),
      shoes: scanSub('shoes'),
    }));
  }

  if (pathname === '/api/rooms') {
    const openRooms = [];
    for (const r of rooms.values()) {
      if (!r.guest) {
        openRooms.push({ code: r.code, host: profileOf(r.host).name, settings: r.settings });
      }
    }
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'no-store',
    });
    return res.end(JSON.stringify({ rooms: rooms.size, waiting: waitingQueue.length, open: openRooms }));
  }

  if (pathname === '/api/leaderboard/tournament') {
    const corsHeaders = {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Cache-Control': 'no-store',
    };
    if (req.method === 'OPTIONS') {
      res.writeHead(204, corsHeaders);
      return res.end();
    }
    if (req.method !== 'POST') {
      res.writeHead(405, corsHeaders);
      return res.end(JSON.stringify({ ok: false, error: 'Method not allowed' }));
    }
    let body = '';
    let tooBig = false;
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 16384) { tooBig = true; req.destroy(); }
    });
    req.on('end', () => {
      if (tooBig) return;
      try {
        const parsed = JSON.parse(body || '{}');
        const out = applyServerTournamentBots(parsed);
        if (out.applied) broadcastBotBoard();
        res.writeHead(200, corsHeaders);
        return res.end(JSON.stringify({ ok: true, ...out }));
      } catch {
        res.writeHead(400, corsHeaders);
        return res.end(JSON.stringify({ ok: false, error: 'Invalid JSON' }));
      }
    });
    return;
  }

  if (pathname === '/api/leaderboard') {
    const corsHeaders = {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Cache-Control': 'no-store',
    };
    if (req.method === 'OPTIONS') {
      res.writeHead(204, corsHeaders);
      return res.end();
    }
    if (req.method === 'POST') {
      let body = '';
      let tooBig = false;
      req.on('data', (chunk) => {
        body += chunk;
        if (body.length > 8192) { tooBig = true; req.destroy(); }
      });
      req.on('end', () => {
        if (tooBig) return;
        try {
          const parsed = JSON.parse(body || '{}');
          const clean = sanitizeRankEntry(parsed);
          if (!clean) {
            res.writeHead(400, corsHeaders);
            return res.end(JSON.stringify({ ok: false, error: 'Invalid player payload' }));
          }
          leaderboard.set(clean.playerId, clean);
          persistLeaderboard();
          res.writeHead(200, corsHeaders);
          return res.end(JSON.stringify({ ok: true, entry: clean, list: getTopLeaderboard(), bots: getBotLeaderboardSummary() }));
        } catch {
          res.writeHead(400, corsHeaders);
          return res.end(JSON.stringify({ ok: false, error: 'Invalid JSON' }));
        }
      });
      return;
    }
    res.writeHead(200, corsHeaders);
    return res.end(JSON.stringify({ ok: true, list: getTopLeaderboard(), bots: getBotLeaderboardSummary() }));
  }

  const relPath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const fullPath = path.resolve(ROOT, relPath);
  if (fullPath !== ROOT && !fullPath.startsWith(ROOT + path.sep)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Forbidden');
  }

  fs.readFile(fullPath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Not found');
    }
    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(data);
  });
});

// ---------------- WebSocket Signaling & Sync ----------------
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 128 * 1024, perMessageDeflate: false });

wss.on('connection', (ws) => {
  ws._socket?.setNoDelay?.(true);
  const info = {
    id: nextClientId++,
    name: 'VĐV Online',
    country: 'VN',
    roomCode: null,
    side: -1,
    isAlive: true,
  };
  clients.set(ws, info);
  send(ws, { type: 'welcome', id: info.id });

  ws.on('pong', () => { info.isAlive = true; });

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }
    if (!msg || typeof msg.type !== 'string') return;

    switch (msg.type) {
      case 'hello': {
        info.name = cleanName(msg.name);
        info.country = cleanCountry(msg.country);
        if (typeof msg.assist === 'boolean') info.assist = msg.assist;
        if (Number.isFinite(Number(msg.elo))) info.elo = Math.max(100, Math.min(4000, Math.round(Number(msg.elo))));
        send(ws, { type: 'welcome', id: info.id, name: info.name, country: info.country, assist: !!info.assist, elo: info.elo || 1000 });
        break;
      }

      case 'ping': {
        send(ws, { type: 'pong', t: msg.t, serverTime: Date.now() });
        break;
      }

      case 'create': {
        leaveRoom(ws, true);
        if (msg.name) info.name = cleanName(msg.name);
        if (msg.country) info.country = cleanCountry(msg.country);
        if (typeof msg.assist === 'boolean') info.assist = msg.assist;
        if (Number.isFinite(Number(msg.elo))) info.elo = Math.max(100, Math.min(4000, Math.round(Number(msg.elo))));
        const code = genRoomCode();
        const settings = cleanSettings(msg.settings);
        rooms.set(code, { code, host: ws, guest: null, settings, rematch: new Set(), createdAt: Date.now() });
        info.roomCode = code;
        info.side = 0;
        send(ws, { type: 'room_created', code, settings });
        break;
      }

      case 'join': {
        const code = String(msg.code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (!code || !rooms.has(code)) {
          send(ws, { type: 'error', message: 'Không tìm thấy phòng có mã này.' });
          break;
        }
        const room = rooms.get(code);
        if (room.host === ws) {
          send(ws, { type: 'error', message: 'Bạn đang ở trong phòng này.' });
          break;
        }
        if (room.guest) {
          send(ws, { type: 'error', message: 'Phòng này đã đủ 2 người chơi.' });
          break;
        }
        leaveRoom(ws, true);
        if (msg.name) info.name = cleanName(msg.name);
        if (msg.country) info.country = cleanCountry(msg.country);
        if (typeof msg.assist === 'boolean') info.assist = msg.assist;
        if (Number.isFinite(Number(msg.elo))) info.elo = Math.max(100, Math.min(4000, Math.round(Number(msg.elo))));
        startPairedMatch(room.host, ws, code, room.settings);
        break;
      }

      case 'quick': {
        leaveRoom(ws, true);
        if (msg.name) info.name = cleanName(msg.name);
        if (msg.country) info.country = cleanCountry(msg.country);
        if (typeof msg.assist === 'boolean') info.assist = msg.assist;
        if (Number.isFinite(Number(msg.elo))) info.elo = Math.max(100, Math.min(4000, Math.round(Number(msg.elo))));
        const settings = cleanSettings(msg.settings);
        while (waitingQueue.length > 0) {
          const other = waitingQueue.shift();
          if (other && other !== ws && other.readyState === WebSocket.OPEN && clients.has(other)) {
            const code = genRoomCode();
            startPairedMatch(other, ws, code, clients.get(other).queueSettings || settings);
            return;
          }
        }
        info.queueSettings = settings;
        waitingQueue.push(ws);
        send(ws, { type: 'queued', position: waitingQueue.length });
        break;
      }

      case 'leave': {
        leaveRoom(ws, true);
        send(ws, { type: 'left' });
        break;
      }

      case 'input': {
        const peer = getPeer(ws);
        if (peer) send(peer, { type: 'input', data: msg.data });
        break;
      }

      case 'state': {
        const peer = getPeer(ws);
        if (peer) send(peer, { type: 'state', data: msg.data });
        break;
      }

      case 'event': {
        const peer = getPeer(ws);
        if (peer) send(peer, { type: 'event', event: msg.event, data: msg.data });
        break;
      }

      case 'rematch': {
        if (!info.roomCode) break;
        const room = rooms.get(info.roomCode);
        if (!room || !room.guest) break;
        room.rematch.add(ws);
        const peer = room.host === ws ? room.guest : room.host;
        if (room.rematch.size >= 2) {
          room.rematch.clear();
          send(room.host, { type: 'rematch_start' });
          send(room.guest, { type: 'rematch_start' });
        } else {
          send(peer, { type: 'rematch_waiting', name: info.name });
        }
        break;
      }

      case 'rank_sync': {
        const clean = sanitizeRankEntry(msg.payload);
        if (clean) {
          leaderboard.set(clean.playerId, clean);
          persistLeaderboard();
        }
        send(ws, { type: 'rank_board', list: getTopLeaderboard(), bots: getBotLeaderboardSummary() });
        break;
      }

      case 'tourn_bots_sync': {
        const out = applyServerTournamentBots(msg.payload);
        if (out.applied) broadcastBotBoard();
        else send(ws, { type: 'bot_board', bots: out.bots });
        break;
      }
    }
  });

  ws.on('close', () => {
    leaveRoom(ws, true);
    clients.delete(ws);
  });

  ws.on('error', () => {
    leaveRoom(ws, true);
    clients.delete(ws);
  });
});

// Heartbeat 30s
const heartbeat = setInterval(() => {
  for (const [ws, info] of clients.entries()) {
    if (!info.isAlive) {
      leaveRoom(ws, true);
      clients.delete(ws);
      ws.terminate();
      continue;
    }
    info.isAlive = false;
    ws.ping();
  }
}, 30000);

wss.on('close', () => clearInterval(heartbeat));

server.listen(PORT, HOST, () => {
  console.log(`Smash Arena 27 server listening on http://localhost:${PORT} (WS: /ws)`);
});
