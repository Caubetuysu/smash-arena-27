'use strict';
/* ============================================================
   Bình luận viên trận đấu (Vietnamese Web Speech API)
   - Tự động chọn giọng tiếng Việt (vi-VN / vi) tốt nhất trên thiết bị
   - Phân cấp ưu tiên (P3 > P2 > P1) + chống spam (cooldown) + tránh lặp câu
   - An toàn tuyệt đối trên Node/headless (no-op khi không có speechSynthesis)
   - Gọi callback onSpeak(text) để hiển thị ticker nhỏ gọn sát mép trên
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
  rate: 1.12,
  pitch: 1.04,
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
      const vi = voices.filter((v) => /^vi(-|_|$)/i.test(v.lang || '') || /vietnam|tiếng việt|hoaimy|namminh|linh/i.test(v.name || ''));
      // Ưu tiên giọng Microsoft Natural / Google Tiếng Việt
      const preferred = vi.find((v) => /natural|online|hoaimy|namminh/i.test(v.name || ''))
        || vi.find((v) => /google/i.test(v.name || ''))
        || vi[0]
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
        else if (ss.speaking || ss.pending) return true; // Ticker đã cập nhật, tránh ngắt câu đang nói dở ở cùng ưu tiên
        const u = new window.SpeechSynthesisUtterance(line);
        u.lang = 'vi-VN';
        u.rate = priority >= 3 ? 1.10 : this.rate;
        u.pitch = priority >= 3 ? 1.08 : this.pitch;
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
    const name = hitter.name || 'tay vợt';
    const sw = hitter.swing || {};
    const far = !!sw.farStretch;
    const isBH = !!(sw.backhand || sw.fam === 'backOver' || sw.fam === 'backhand');
    const isJump = hitter.y > 0.14 || !!sw.jump;

    if ((shotKey === 'smash' || shotKey === 'kill') && (isJump && kmh >= 245)) {
      const line = pick([
        `Một cú nhảy đập sấm sét ${kmh} cây số giờ từ ${name}!`,
        `Không thể tin nổi! Siêu đập ${kmh} cây số giờ!`,
        `${name} bật nhảy đập cầu cắm xuống sân quá uy lực!`,
      ], this._lastPhrase, 'superSmash');
      return this.speak(line, 3, 'superSmash');
    }
    if (shotKey === 'smash' || shotKey === 'kill') {
      if (isBH && sw.fam === 'backOver') {
        const line = pick([
          `Cú đập trái tay tuyệt đẹp của ${name}!`,
          `Trái tay trên đầu quá đẳng cấp!`,
        ], this._lastPhrase, 'bhSmash');
        return this.speak(line, 2, 'bhSmash');
      }
      const line = pick([
        `Pha đập cầu uy lực từ ${name}!`,
        `Cú smash cắm sâu ${kmh} cây số giờ!`,
        `${name} tung cú đập tấn công cực gắt!`,
      ], this._lastPhrase, 'smash');
      return this.speak(line, 2, 'smash');
    }
    if (shotKey === 'netCross') {
      const line = pick([
        `Pha kéo lưới quá tinh tế!`,
        `Cú ve lưới siêu khéo sát mép lưới của ${name}!`,
        `${name} đổi hướng kéo lưới bất ngờ!`,
      ], this._lastPhrase, 'netCross');
      return this.speak(line, 2, 'netCross');
    }
    if (shotKey === 'drive') {
      const line = pick([
        `Pha tạt cầu tốc độ cao!`,
        `Phản tạt chớp nhoáng từ ${name}!`,
        `Đôi công phẳng cực nhanh!`,
      ], this._lastPhrase, 'drive');
      return this.speak(line, 2, 'drive');
    }
    if (far) {
      const line = pick([
        `Pha cứu cầu ngoạn mục của ${name}!`,
        `Vừa kịp với cứu quả cầu cực khó!`,
      ], this._lastPhrase, 'far');
      return this.speak(line, 2, 'far');
    }
    if (game.rally === 8 || game.rally === 12 || game.rally === 16) {
      const line = pick([
        `Loạt cầu ${game.rally} nhịp cực kỳ căng thẳng!`,
        `Khán đài đang bùng nổ với pha đôi công này!`,
        `Hai tay vợt giằng co quá bền bỉ!`,
      ], this._lastPhrase, 'rally');
      return this.speak(line, 2, 'rally');
    }
    return false;
  },

  onPoint(game, winner, reason, gameWon, matchWon) {
    if (!game || game.demo || game.training?.active || !winner) return false;
    const wName = winner.name || 'tay vợt';
    const s0 = game.score ? game.score[0] : 0;
    const s1 = game.score ? game.score[1] : 0;

    if (matchWon) {
      const line = pick([
        `Trận đấu kết thúc! Chúc mừng ${wName} giành chiến thắng chung cuộc!`,
        `Quá xứng đáng! ${wName} chính thức vô địch trận đấu này!`,
      ], this._lastPhrase, 'matchWin');
      return this.speak(line, 3, 'matchWin');
    }
    if (gameWon) {
      return this.speak(`${wName} khép lại ván ${game.gameNo} đầy bản lĩnh!`, 3, 'gameWin');
    }

    const gp0 = typeof game.isGamePoint === 'function' && game.isGamePoint(0);
    const gp1 = typeof game.isGamePoint === 'function' && game.isGamePoint(1);
    const need = Math.ceil((game.settings?.games || 1) / 2);
    const isMP = (gp0 && (game.games?.[0] || 0) + 1 >= need) || (gp1 && (game.games?.[1] || 0) + 1 >= need);
    if (isMP) return this.speak(`Điểm trận quyết định!`, 3, 'matchPt');
    if (gp0 || gp1) return this.speak(`Điểm ván đấu!`, 3, 'gamePt');

    if (s0 > 0 && s0 === s1 && s0 >= 8) {
      return this.speak(`Tỉ số bây giờ là ${s0} đều! Quá kịch tính!`, 2, 'deuce');
    }

    if (reason === 'out') {
      return this.speak(pick([
        `Cầu ra ngoài biên, điểm cho ${wName}!`,
        `Rất đáng tiếc, cầu đi ngoài vạch. Điểm thuộc về ${wName}!`,
      ], this._lastPhrase, 'ptOut'), 1, 'point');
    }
    if (reason === 'net') {
      return this.speak(pick([
        `Cầu không qua lưới, điểm cho ${wName}!`,
        `Bóng mắc lưới, điểm thuộc về ${wName}!`,
      ], this._lastPhrase, 'ptNet'), 1, 'point');
    }
    return this.speak(pick([
      `Điểm cho ${wName}!`,
      `Quá hay! ${wName} ghi điểm!`,
      `Một pha dứt điểm gọn gàng của ${wName}!`,
    ], this._lastPhrase, 'ptIn'), 1, 'point');
  },
};
