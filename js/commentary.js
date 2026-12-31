'use strict';
/* ============================================================
   Match Commentator (Smooth English BWF TV Web Speech API)
   - Prefers natural British/US English broadcast voices (en-GB / en-US)
   - Priority tiers (P3 > P2 > P1), cooldowns, and anti-repeat pool
   - Node/headless safe (no-op when speechSynthesis is unavailable)
   - Calls onSpeak(text, priority) to update the top-center ticker pill
   ============================================================ */

function pick(list, lastMap, key) {
  if (!list || !list.length) return '';
  if (list.length === 1) return list[0];
  const prev = lastMap.get(key);
  const candidates = list.filter((s) => s !== prev);
  const chosen = candidates[Math.floor(Math.random() * candidates.length)] || list[0];
  lastMap.set(key, chosen);
  return chosen;
}

function nowMs() {
  return (typeof performance !== 'undefined' && typeof performance.now === 'function')
    ? performance.now()
    : Date.now();
}

export const Commentary = {
  enabled: true,
  soundEnabled: true,
  rate: 1.06,
  pitch: 1.02,
  volume: 0.92,
  voice: null,
  _lastSpeakAt: -99999,
  _lastPriority: 0,
  _lastPhrase: new Map(),
  _lastKeyAt: new Map(),
  _inited: false,
  onSpeak: null,

  init() {
    if (this._inited || typeof window === 'undefined') return;
    this._inited = true;
    const ss = window.speechSynthesis;
    if (!ss || typeof ss.getVoices !== 'function') return;
    const selectVoice = () => {
      const voices = ss.getVoices() || [];
      if (!voices.length) return;
      const en = voices.filter((v) => /^en(-|_|$)/i.test(v.lang || '') || /english/i.test(v.name || ''));
      const preferred = en.find((v) => /google uk english male/i.test(v.name || ''))
        || en.find((v) => /microsoft (ryan|george|guy|jenny|libby).*online|natural/i.test(v.name || ''))
        || en.find((v) => /^en-GB/i.test(v.lang || '') && /google|daniel|arthur|oliver|natural|online/i.test(v.name || ''))
        || en.find((v) => /^en-GB/i.test(v.lang || ''))
        || en.find((v) => /google us english|samantha|alex/i.test(v.name || ''))
        || en[0]
        || null;
      this.voice = preferred;
    };
    selectVoice();
    if (typeof ss.addEventListener === 'function') {
      ss.addEventListener('voiceschanged', selectVoice);
    } else if ('onvoiceschanged' in ss) {
      ss.onvoiceschanged = selectVoice;
    }
  },

  canSpeak() {
    return !!(this.enabled && this.soundEnabled);
  },

  speak(text, priority = 2, tag = 'gen') {
    const line = String(text || '').trim();
    if (!line || !this.canSpeak()) return false;
    const t = nowMs();
    const minCooldown = priority >= 3 ? 800 : priority === 2 ? 2200 : 2600;
    const keyCooldown = priority >= 3 ? 800 : 3200;

    if (t - this._lastSpeakAt < minCooldown && priority <= this._lastPriority) return false;
    const prevKeyAt = this._lastKeyAt.has(tag) ? this._lastKeyAt.get(tag) : -99999;
    if (t - prevKeyAt < keyCooldown && priority < 3) return false;

    this._lastSpeakAt = t;
    this._lastPriority = priority;
    this._lastKeyAt.set(tag, t);

    if (typeof this.onSpeak === 'function') {
      try { this.onSpeak(line, priority); } catch (e) {}
    }

    if (typeof window !== 'undefined' && window.speechSynthesis && typeof window.SpeechSynthesisUtterance === 'function') {
      try {
        const ss = window.speechSynthesis;
        if (priority >= 3) ss.cancel();
        else if (ss.speaking || ss.pending) return true;
        const u = new window.SpeechSynthesisUtterance(line);
        u.lang = (this.voice && this.voice.lang) ? this.voice.lang : 'en-GB';
        u.rate = priority >= 3 ? 1.04 : this.rate;
        u.pitch = priority >= 3 ? 1.06 : this.pitch;
        u.volume = this.volume;
        if (this.voice) u.voice = this.voice;
        ss.speak(u);
      } catch (e) {}
    }
    return true;
  },

  stop() {
    this._lastPriority = 0;
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      try { window.speechSynthesis.cancel(); } catch (e) {}
    }
  },

  onShot(game, hitter, shotKey, speedMs = 0) {
    if (!game || game.demo || game.training?.active || game.replaying || !hitter) return false;
    const kmh = Math.round((speedMs || 0) * 3.6);
    const name = hitter.name || 'the player';
    const sw = hitter.swing || {};
    const far = !!sw.farStretch;
    const isBH = !!(sw.backhand || sw.fam === 'backOver' || sw.fam === 'backhand');
    const isJump = hitter.y > 0.14 || !!sw.jump;
    const trk = game.lastTrick;
    if (trk && trk.side === hitter.side && Math.abs((game.time || 0) - (trk.at || -99)) < 0.08) {
      if (trk.readByOpp) {
        const line = pick([
          `Read like a book! Overusing the trick shot there!`,
          `Too predictable with the deception — the opponent was waiting for it!`,
        ], this._lastPhrase, 'trickRead');
        return this.speak(line, 3, 'trickRead');
      }
      const pool = trk.id === 'trickHoldDrop'
        ? [`Oh! What an outrageous fake smash hold-and-drop by ${name}!`, `Pure wrist deception from ${name}! Totally froze the defender!`]
        : trk.id === 'trickFlickPush'
          ? [`Cheeky flick deception past the shoulder by ${name}!`, `Held it till the last split second and flicked it deep!`]
          : trk.id === 'trickSpinNet'
            ? [`Brilliant double-motion spin net from ${name}!`, `Silky deceptive tumble across the tape by ${name}!`]
            : [`Sublime reverse slice across the court by ${name}!`, `Completely wrong-footed with that late wrist slice!`];
      return this.speak(pick(pool, this._lastPhrase, 'trick'), 3, 'trick');
    }

    if ((shotKey === 'smash' || shotKey === 'kill') && (isJump && kmh >= 245)) {
      const line = pick([
        `Thunderous jump smash from ${name}, ${kmh} kilometres an hour!`,
        `Unbelievable power! ${kmh} kilometres an hour from ${name}!`,
        `What a monster jump smash straight down the line by ${name}!`,
      ], this._lastPhrase, 'superSmash');
      return this.speak(line, 3, 'superSmash');
    }
    if (shotKey === 'smash' || shotKey === 'kill') {
      if (isBH && sw.fam === 'backOver') {
        const line = pick([
          `Oh, brilliant backhand smash from ${name}!`,
          `Sensational overhead backhand winner by ${name}!`,
        ], this._lastPhrase, 'bhSmash');
        return this.speak(line, 2, 'bhSmash');
      }
      const line = pick([
        `Cracking smash from ${name}!`,
        `Steep attack clocked at ${kmh} kilometres an hour!`,
        `${name} unleashes a venomous smash!`,
      ], this._lastPhrase, 'smash');
      return this.speak(line, 2, 'smash');
    }
    if (shotKey === 'netCross') {
      const line = pick([
        `Oh, what a delicate cross-court net shot!`,
        `Sublime deception at the tape by ${name}!`,
        `Silky touch across the net from ${name}!`,
      ], this._lastPhrase, 'netCross');
      return this.speak(line, 2, 'netCross');
    }
    if (shotKey === 'drive') {
      const line = pick([
        `Lightning fast flat drive!`,
        `Rapid counter-drive from ${name}!`,
        `Blistering pace in the mid-court!`,
      ], this._lastPhrase, 'drive');
      return this.speak(line, 2, 'drive');
    }
    if (far) {
      const line = pick([
        `Incredible full-stretch retrieval by ${name}!`,
        `What a desperate lunge to keep the rally alive!`,
      ], this._lastPhrase, 'far');
      return this.speak(line, 2, 'far');
    }
    if (game.rally === 8 || game.rally === 12 || game.rally === 16) {
      const line = pick([
        `What a breathless ${game.rally}-shot rally!`,
        `The crowd are on their feet for this extraordinary exchange!`,
        `Relentless stamina from both athletes in this marathon rally!`,
      ], this._lastPhrase, 'rally');
      return this.speak(line, 2, 'rally');
    }
    return false;
  },

  onPoint(game, winner, reason, gameWon, matchWon) {
    if (!game || game.demo || game.training?.active || !winner) return false;
    const wName = winner.name || 'the player';
    const s0 = game.score ? game.score[0] : 0;
    const s1 = game.score ? game.score[1] : 0;

    if (matchWon) {
      const line = pick([
        `Game, set, and match! Congratulations to ${wName} on a sensational victory!`,
        `It is all over! ${wName} takes the championship title in style!`,
      ], this._lastPhrase, 'matchWin');
      return this.speak(line, 3, 'matchWin');
    }
    if (gameWon) {
      return this.speak(`${wName} closes out game ${game.gameNo} with sheer composure!`, 3, 'gameWin');
    }

    const gp0 = typeof game.isGamePoint === 'function' && game.isGamePoint(0);
    const gp1 = typeof game.isGamePoint === 'function' && game.isGamePoint(1);
    const need = Math.ceil((game.settings?.games || 1) / 2);
    const isMP = (gp0 && (game.games?.[0] || 0) + 1 >= need) || (gp1 && (game.games?.[1] || 0) + 1 >= need);
    if (isMP) return this.speak(`Match point!`, 3, 'matchPt');
    if (gp0 || gp1) return this.speak(`Game point!`, 3, 'gamePt');

    if (s0 > 0 && s0 === s1 && s0 >= 8) {
      return this.speak(`Level at ${s0} all! Pure drama out here!`, 2, 'deuce');
    }

    if (reason === 'out') {
      return this.speak(pick([
        `Just wide, point goes to ${wName}!`,
        `Drifts out past the line, point to ${wName}!`,
      ], this._lastPhrase, 'ptOut'), 1, 'point');
    }
    if (reason === 'net') {
      return this.speak(pick([
        `Into the net, point to ${wName}!`,
        `Clips the tape and drops back, point for ${wName}!`,
      ], this._lastPhrase, 'ptNet'), 1, 'point');
    }
    return this.speak(pick([
      `Point to ${wName}!`,
      `Brilliant finish by ${wName}!`,
      `Clinical winner from ${wName}!`,
    ], this._lastPhrase, 'ptIn'), 1, 'point');
  },
};
