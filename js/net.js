'use strict';
/* ============================================================
   Client WebSocket cho đấu 1v1 Online (Smash Arena 27)
   - Mặc định tự kết nối tới cùng host: ws(s)://<host>/ws
   - Hỗ trợ nhập URL server riêng khi deploy tách frontend / backend
   ============================================================ */
export const DEFAULT_PUBLIC_WS = 'wss://smash-arena-27-sg-d2su.onrender.com/ws';

export function isStaticHost() {
  if (typeof window === 'undefined') return false;
  return window.location.hostname.endsWith('github.io') || window.location.protocol === 'file:';
}

export function defaultWsUrl() {
  if (typeof window === 'undefined') return 'ws://localhost:8080/ws';
  if (isStaticHost()) return DEFAULT_PUBLIC_WS;
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws`;
}

export class OnlineClient {
  constructor(handlers = {}) {
    this.handlers = handlers;
    this.ws = null;
    this.url = defaultWsUrl();
    this.connected = false;
    this.connecting = false;
    this.clientId = 0;
    this.roomCode = '';
    this.pingMs = 0;
    this.pingSamples = [];
    this.pingTimer = null;
    this.profile = { name: 'Trần Minh Khoa', country: 'VN', assist: false, elo: 1000 };
  }

  connect(url) {
    const target = (url || this.url || defaultWsUrl()).trim();
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING) && this.url === target) {
      return;
    }
    this.disconnect(true);
    this.url = target;
    this.pingSamples = [];
    this.connecting = true;
    this.emit('onStatus', 'connecting', target);

    let ws;
    try {
      ws = new WebSocket(target);
    } catch (e) {
      this.connecting = false;
      this.emit('onStatus', 'error', 'URL WebSocket không hợp lệ');
      return;
    }
    this.ws = ws;

    ws.addEventListener('open', () => {
      if (this.ws !== ws) return;
      this.connected = true;
      this.connecting = false;
      this.emit('onStatus', 'connected', target);
      this.send({ type: 'hello', ...this.profile });
      this.sendPing();
      setTimeout(() => { if (this.ws === ws && this.connected) this.sendPing(); }, 600);
      clearInterval(this.pingTimer);
      this.pingTimer = setInterval(() => this.sendPing(), 2000);
    });

    ws.addEventListener('message', (ev) => {
      if (this.ws !== ws) return;
      let msg;
      try {
        msg = JSON.parse(ev.data);
      } catch {
        return;
      }
      if (!msg || !msg.type) return;
      switch (msg.type) {
        case 'welcome':
          this.clientId = msg.id || 0;
          this.emit('onWelcome', msg);
          break;
        case 'pong':
          if (typeof msg.t === 'number') {
            const raw = Math.max(1, Math.round(performance.now() - msg.t));
            this.pingSamples.push(raw);
            if (this.pingSamples.length > 3) this.pingSamples.shift();
            const sorted = this.pingSamples.slice().sort((a, b) => a - b);
            this.pingMs = sorted[Math.floor(sorted.length / 2)];
            this.emit('onPing', this.pingMs);
          }
          break;
        case 'room_created':
          this.roomCode = msg.code || '';
          this.emit('onRoomCreated', msg);
          break;
        case 'queued':
          this.emit('onQueued', msg);
          break;
        case 'match_start':
          this.roomCode = msg.code || '';
          this.emit('onMatchStart', msg);
          break;
        case 'left':
          this.roomCode = '';
          this.emit('onLeft', msg);
          break;
        case 'opponent_left':
          this.roomCode = '';
          this.emit('onOpponentLeft', msg);
          break;
        case 'input':
          this.emit('onInput', msg.data);
          break;
        case 'state':
          this.emit('onState', msg.data);
          break;
        case 'event':
          this.emit('onEvent', msg.event, msg.data);
          break;
        case 'rematch_waiting':
          this.emit('onRematchWaiting', msg);
          break;
        case 'rematch_start':
          this.emit('onRematchStart');
          break;
        case 'rank_board':
          this.emit('onLeaderboard', Array.isArray(msg.list) ? msg.list : [], Array.isArray(msg.bots) ? msg.bots : null);
          break;
        case 'bot_board':
          this.emit('onBotLeaderboard', Array.isArray(msg.bots) ? msg.bots : []);
          break;
        case 'error':
          this.emit('onError', msg.message || 'Lỗi máy chủ');
          break;
      }
    });

    ws.addEventListener('close', () => {
      if (this.ws !== ws) return;
      clearInterval(this.pingTimer);
      this.pingTimer = null;
      this.connected = false;
      this.connecting = false;
      this.roomCode = '';
      this.emit('onStatus', 'disconnected', target);
    });

    ws.addEventListener('error', () => {
      if (this.ws !== ws) return;
      this.emit('onStatus', 'error', 'Không thể kết nối server WebSocket');
    });
  }

  disconnect(silent = false) {
    clearInterval(this.pingTimer);
    this.pingTimer = null;
    if (this.ws) {
      const old = this.ws;
      this.ws = null;
      try { old.close(); } catch {}
    }
    this.connected = false;
    this.connecting = false;
    this.roomCode = '';
    if (!silent) this.emit('onStatus', 'disconnected', this.url);
  }

  emit(name, ...args) {
    const fn = this.handlers && this.handlers[name];
    if (typeof fn === 'function') fn(...args);
  }

  send(obj) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    this.ws.send(JSON.stringify(obj));
    return true;
  }

  sendPing() {
    this.send({ type: 'ping', t: performance.now() });
  }

  setProfile(name, country = 'VN', extra = {}) {
    this.profile = {
      ...this.profile,
      name: String(name || 'Trần Minh Khoa').trim().slice(0, 22),
      country,
      ...(typeof extra?.assist === 'boolean' ? { assist: extra.assist } : {}),
      ...(Number.isFinite(Number(extra?.elo)) ? { elo: Math.max(100, Math.round(Number(extra.elo))) } : {}),
    };
    if (this.connected) this.send({ type: 'hello', ...this.profile });
  }

  createRoom(profile, settings) {
    if (profile) this.profile = { ...this.profile, ...profile };
    return this.send({ type: 'create', ...this.profile, settings });
  }

  joinRoom(code, profile) {
    if (profile) this.profile = { ...this.profile, ...profile };
    return this.send({ type: 'join', code: String(code || '').trim().toUpperCase(), ...this.profile });
  }

  quickMatch(profile, settings) {
    if (profile) this.profile = { ...this.profile, ...profile };
    return this.send({ type: 'quick', ...this.profile, settings });
  }

  leaveRoom() {
    this.roomCode = '';
    return this.send({ type: 'leave' });
  }

  sendInput(data) { return this.send({ type: 'input', data }); }
  sendState(data) { return this.send({ type: 'state', data }); }
  sendEvent(event, data) { return this.send({ type: 'event', event, data }); }
  requestRematch() { return this.send({ type: 'rematch' }); }
  syncRank(payload) { return this.send({ type: 'rank_sync', payload }); }
  syncTournamentBots(payload) { return this.send({ type: 'tourn_bots_sync', payload }); }
}
