'use strict';
/* ============================================================
   Hệ thống Thuộc tính VĐV 5 chỉ số (Smash Arena 27)
   - Mỗi chỉ số trong [70..100], tổng ngân sách điểm = 72 (cơ chế "được này mất kia")
   - Chi phí lũy tiến mỗi +1 điểm:
       70 -> 77: 1 điểm | 78 -> 87: 2 điểm | 88 -> 100: 3 điểm
     Ví dụ "Dồn sức mạnh" (79/73/97/72/72): 10 + 3 + 55 + 2 + 2 = 72 / 72 điểm
   ============================================================ */
export const COUNTRIES = [
  {
    code: 'VN', code3: 'VIE', name: 'Việt Nam',
    flag: '<svg viewBox="0 0 30 20"><rect width="30" height="20" fill="#da251d"/><polygon points="15,4 16.8,9.6 22.7,9.6 17.9,13 19.7,18.6 15,15.2 10.3,18.6 12.1,13 7.3,9.6 13.2,9.6" fill="#ff0"/></svg>',
  },
  {
    code: 'CN', code3: 'CHN', name: 'Trung Quốc',
    flag: '<svg viewBox="0 0 30 20"><rect width="30" height="20" fill="#de2910"/><polygon points="6,3.5 7,6.7 10.4,6.7 7.6,8.7 8.7,11.9 6,9.9 3.3,11.9 4.4,8.7 1.6,6.7 5,6.7" fill="#ffde00"/><circle cx="11.5" cy="3" r="0.9" fill="#ffde00"/><circle cx="13.2" cy="5.2" r="0.9" fill="#ffde00"/><circle cx="13" cy="8.1" r="0.9" fill="#ffde00"/><circle cx="11.2" cy="10.2" r="0.9" fill="#ffde00"/></svg>',
  },
  {
    code: 'MY', code3: 'MAS', name: 'Malaysia',
    flag: '<svg viewBox="0 0 30 20"><rect width="30" height="20" fill="#fff"/><rect y="0" width="30" height="2.8" fill="#cc0001"/><rect y="5.6" width="30" height="2.8" fill="#cc0001"/><rect y="11.2" width="30" height="2.8" fill="#cc0001"/><rect y="16.8" width="30" height="3.2" fill="#cc0001"/><rect width="15" height="11.2" fill="#010066"/><circle cx="6.2" cy="5.6" r="3.2" fill="#fc0"/><circle cx="7.4" cy="5.6" r="2.6" fill="#010066"/><circle cx="9.6" cy="5.6" r="1.6" fill="#fc0"/></svg>',
  },
  {
    code: 'ID', code3: 'INA', name: 'Indonesia',
    flag: '<svg viewBox="0 0 30 20"><rect width="30" height="10" fill="#ce1126"/><rect y="10" width="30" height="10" fill="#fff"/></svg>',
  },
  {
    code: 'JP', code3: 'JPN', name: 'Nhật Bản',
    flag: '<svg viewBox="0 0 30 20"><rect width="30" height="20" fill="#fff"/><circle cx="15" cy="10" r="6" fill="#bc002d"/></svg>',
  },
  {
    code: 'DK', code3: 'DEN', name: 'Đan Mạch',
    flag: '<svg viewBox="0 0 30 20"><rect width="30" height="20" fill="#c60c30"/><rect x="9" width="3.5" height="20" fill="#fff"/><rect y="8.25" width="30" height="3.5" fill="#fff"/></svg>',
  },
  {
    code: 'KR', code3: 'KOR', name: 'Hàn Quốc',
    flag: '<svg viewBox="0 0 30 20"><rect width="30" height="20" fill="#fff"/><circle cx="15" cy="10" r="5" fill="#cd2e3a"/><path d="M10,10 A5,5 0 0,0 20,10 A2.5,2.5 0 0,1 15,10 A2.5,2.5 0 0,0 10,10" fill="#0047a0"/><g stroke="#111" stroke-width="1"><line x1="4" y1="3" x2="7.5" y2="5.5"/><line x1="22.5" y1="5.5" x2="26" y2="3"/><line x1="4" y1="17" x2="7.5" y2="14.5"/><line x1="22.5" y1="14.5" x2="26" y2="17"/></g></svg>',
  },
  {
    code: 'TW', code3: 'TPE', name: 'Đài Bắc Trung Hoa',
    flag: '<svg viewBox="0 0 30 20"><rect width="30" height="20" fill="#fe0000"/><rect width="15" height="10" fill="#000095"/><circle cx="7.5" cy="5" r="2.8" fill="#fff"/><circle cx="7.5" cy="5" r="2" fill="#000095"/><circle cx="7.5" cy="5" r="1.5" fill="#fff"/></svg>',
  },
  {
    code: 'TH', code3: 'THA', name: 'Thái Lan',
    flag: '<svg viewBox="0 0 30 20"><rect width="30" height="20" fill="#a51931"/><rect y="3.3" width="30" height="13.4" fill="#f4f5f8"/><rect y="6.6" width="30" height="6.8" fill="#2d2a4a"/></svg>',
  },
  {
    code: 'IN', code3: 'IND', name: 'Ấn Độ',
    flag: '<svg viewBox="0 0 30 20"><rect width="30" height="6.7" fill="#ff9933"/><rect y="6.7" width="30" height="6.6" fill="#fff"/><rect y="13.3" width="30" height="6.7" fill="#138808"/><circle cx="15" cy="10" r="2.4" fill="none" stroke="#000080" stroke-width="0.9"/><circle cx="15" cy="10" r="0.7" fill="#000080"/></svg>',
  },
  {
    code: 'GB', code3: 'ENG', name: 'Anh',
    flag: '<svg viewBox="0 0 30 20"><rect width="30" height="20" fill="#fff"/><rect x="13" width="4" height="20" fill="#cf142b"/><rect y="8" width="30" height="4" fill="#cf142b"/></svg>',
  },
  {
    code: 'FR', code3: 'FRA', name: 'Pháp',
    flag: '<svg viewBox="0 0 30 20"><rect width="10" height="20" fill="#002395"/><rect x="10" width="10" height="20" fill="#fff"/><rect x="20" width="10" height="20" fill="#ed2939"/></svg>',
  },
  {
    code: 'SG', code3: 'SGP', name: 'Singapore',
    flag: '<svg viewBox="0 0 30 20"><rect width="30" height="10" fill="#ef3340"/><rect y="10" width="30" height="10" fill="#fff"/><circle cx="7.2" cy="5.2" r="3.1" fill="#fff"/><circle cx="8.5" cy="5.2" r="2.7" fill="#ef3340"/><circle cx="9.6" cy="3.8" r="0.65" fill="#fff"/><circle cx="11.1" cy="5" r="0.65" fill="#fff"/><circle cx="10.5" cy="6.6" r="0.65" fill="#fff"/><circle cx="8.9" cy="6.6" r="0.65" fill="#fff"/><circle cx="8.3" cy="5" r="0.65" fill="#fff"/></svg>',
  },
];

export const COUNTRY_MAP = Object.fromEntries(COUNTRIES.map((c) => [c.code, c]));

export function getCountryInfo(code) {
  const k = String(code || 'VN').toUpperCase();
  return COUNTRY_MAP[k] || COUNTRY_MAP.VN;
}

export function getCountryCode3(code) {
  return getCountryInfo(code).code3;
}

export const STAT_KEYS = ['power', 'swingSpeed', 'control', 'speed', 'stamina', 'stability'];
export const STAT_MIN = 70;
export const STAT_MAX = 100;
export const STAT_BUDGET = 84;

export const STAT_META = {
  power: {
    key: 'power',
    label: 'Lực Smash',
    short: 'Smash',
    icon: '⚡',
    color: '#fb923c',
    desc: 'Tốc độ và độ cắm của cú đập cầu',
  },
  swingSpeed: {
    key: 'swingSpeed',
    label: 'Tốc độ vung',
    short: 'Vung vợt',
    icon: '»',
    color: '#38bdf8',
    desc: 'Tốc độ phản tạt, phòng thủ & đánh lưới',
  },
  control: {
    key: 'control',
    label: 'Kiểm soát',
    short: 'Kiểm soát',
    icon: '◎',
    color: '#5eead4',
    desc: 'Độ chuẩn bỏ nhỏ, phông sát vạch & ít lỗi',
  },
  speed: {
    key: 'speed',
    label: 'Di chuyển',
    short: 'Tốc độ',
    icon: '»',
    color: '#60a5fa',
    desc: 'Tốc độ chạy nước rút & cứu cầu trên sân',
  },
  stamina: {
    key: 'stamina',
    label: 'Thể lực',
    short: 'Thể lực',
    icon: '♥',
    color: '#4ade80',
    desc: 'Giảm tốc độ tụt lực qua pha cầu bền',
  },
  stability: {
    key: 'stability',
    label: 'Thăng bằng',
    short: 'Ổn định',
    icon: '▲',
    color: '#a78bfa',
    desc: 'Đổi hướng gấp mượt & vững khi nhảy đập',
  },
};

export function stepCost(curVal) {
  if (curVal < 78) return 1;
  if (curVal < 88) return 2;
  return 3;
}

export function statCost(val) {
  const v = Math.max(STAT_MIN, Math.min(STAT_MAX, Math.round(val)));
  let total = 0;
  for (let i = STAT_MIN; i < v; i++) total += stepCost(i);
  return total;
}

export function totalCost(stats) {
  let sum = 0;
  for (const k of STAT_KEYS) sum += statCost(stats?.[k] ?? STAT_MIN);
  return sum;
}

export function pointsRemaining(stats) {
  return STAT_BUDGET - totalCost(stats);
}

export function canIncrement(stats, key) {
  const cur = stats[key] ?? STAT_MIN;
  if (cur >= STAT_MAX) return false;
  return pointsRemaining(stats) >= stepCost(cur);
}

export function normalizeStats(raw) {
  const src = { ...(raw || {}) };
  // Tương thích ngược với bộ lưu cũ 5 chỉ số có 'agility'
  if (src.agility != null) {
    if (src.swingSpeed == null) src.swingSpeed = src.agility;
    if (src.stability == null) src.stability = src.agility;
  }
  const out = {};
  for (const k of STAT_KEYS) {
    const v = Number(src[k]);
    out[k] = Number.isFinite(v) ? Math.max(STAT_MIN, Math.min(STAT_MAX, Math.round(v))) : STAT_MIN;
  }
  let guard = 0;
  while (totalCost(out) > STAT_BUDGET && guard++ < 260) {
    let maxKey = STAT_KEYS[0];
    for (const k of STAT_KEYS) {
      if (out[k] > out[maxKey]) maxKey = k;
    }
    if (out[maxKey] <= STAT_MIN) break;
    out[maxKey]--;
  }
  return out;
}

export function computeEffectiveStats(baseStats, racket = null, shoe = null) {
  const base = normalizeStats(baseStats);
  const delta = {};
  const total = {};
  for (const k of STAT_KEYS) {
    const d = (racket?.stats?.[k] || 0) + (shoe?.stats?.[k] || 0);
    delta[k] = d;
    total[k] = Math.max(50, Math.min(100, base[k] + d));
  }
  return { base, delta, total };
}

export const STAT_PRESETS = [
  {
    id: 'balanced',
    name: 'Cân bằng toàn diện',
    tag: 'Đa năng, dễ thích nghi mọi đối thủ',
    stats: { power: 81, swingSpeed: 81, control: 81, speed: 81, stamina: 81, stability: 81 },
  },
  {
    id: 'power',
    name: 'Tấn công hủy diệt',
    tag: 'Nhảy đập sấm sét, hy sinh thể lực & kiểm soát',
    stats: { power: 97, swingSpeed: 76, control: 72, speed: 75, stamina: 72, stability: 76 },
  },
  {
    id: 'speed',
    name: 'Tốc độ phản tạt',
    tag: 'Phủ sân nhanh, vung vợt & phản tạt chớp nhoáng',
    stats: { power: 72, swingSpeed: 90, control: 75, speed: 91, stamina: 73, stability: 73 },
  },
  {
    id: 'control',
    name: 'Kiểm soát điều cầu',
    tag: 'Góc hiểm chính xác, ít tự đánh hỏng',
    stats: { power: 72, swingSpeed: 80, control: 96, speed: 75, stamina: 76, stability: 77 },
  },
  {
    id: 'defense',
    name: 'Thủ bền phản công',
    tag: 'Thể lực dày, trụ vững & bào sức đối thủ',
    stats: { power: 71, swingSpeed: 76, control: 76, speed: 75, stamina: 95, stability: 82 },
  },
  {
    id: 'net',
    name: 'Bậc thầy lưới',
    tag: 'Linh hoạt cổ tay, kéo lưới & bắt cầu sớm',
    stats: { power: 71, swingSpeed: 94, control: 85, speed: 76, stamina: 73, stability: 76 },
  },
];

export function findMatchingPreset(stats) {
  for (let i = 0; i < STAT_PRESETS.length; i++) {
    const p = STAT_PRESETS[i];
    if (STAT_KEYS.every((k) => Math.round(stats?.[k] ?? 0) === p.stats[k])) {
      return { preset: p, index: i };
    }
  }
  return { preset: null, index: -1 };
}

/** Chuyển 6 chỉ số hiệu dụng [50..100] thành hệ số vật lý thực chiến trong sân. */
export function computePlayerMods(stats) {
  const s = stats || STAT_PRESETS[0].stats;
  const n = (k) => ((s[k] ?? 81) - 81) / 19; // ~ -1.6 .. +1.0
  return {
    speedMul: Math.max(0.84, Math.min(1.22, 1 + n('speed') * 0.16)),
    accelMul: Math.max(0.80, Math.min(1.30, 1 + n('stability') * 0.24)),
    jumpMul: Math.max(0.88, Math.min(1.18, 1 + n('power') * 0.08 + n('stability') * 0.05)),
    powerMul: Math.max(0.86, Math.min(1.20, 1 + n('power') * 0.14)),
    swingSpeedMul: Math.max(0.86, Math.min(1.16, 1 + n('swingSpeed') * 0.14)),
    controlSigma: Math.max(-0.12, Math.min(0.14, -n('control') * 0.11)),
    staminaDrainMul: Math.max(0.56, Math.min(1.38, 1 - n('stamina') * 0.34)),
  };
}

/** Chuyển 6 chỉ số thành thông số thể thao thực tế hiển thị trong UI. */
export function computeRealisticMetrics(stats) {
  const mods = computePlayerMods(stats);
  return {
    sprintMs: (5.5 * mods.speedMul).toFixed(2),
    maxSmashKmh: Math.round(272 * mods.powerMul + (mods.jumpMul - 1) * 90),
    jumpCm: Math.round(64 * mods.jumpMul),
    errorCm: Math.round(Math.max(4, (0.11 + mods.controlSigma) * 95)),
    endurancePct: Math.round(100 / mods.staminaDrainMul),
    reactionMs: Math.round(220 / (mods.accelMul * 0.55 + mods.swingSpeedMul * 0.45)),
  };
}

/** Phân tích tự động xem tay vợt lệch về điểm mạnh nào và yếu điểm nào. */
export function summarizeProfile(stats) {
  const s = stats || STAT_PRESETS[0].stats;
  const sorted = STAT_KEYS
    .map((k) => ({ key: k, val: s[k] ?? 75, label: STAT_META[k].label }))
    .sort((a, b) => b.val - a.val);
  const top = sorted[0];
  const second = sorted[1];
  const low = sorted[sorted.length - 1];
  if (top.val - low.val <= 4) {
    return {
      archetype: 'Toàn diện cân bằng',
      strength: 'Đồng đều 6 mặt',
      weakness: 'Không có chỉ số đột biến',
      top,
      low,
    };
  }
  const archMap = {
    power: 'Tấn công hủy diệt',
    swingSpeed: 'Phản tạt & Tốc độ vung',
    control: 'Điều cầu & Kiểm soát',
    speed: 'Tốc độ & Phủ sân',
    stamina: 'Thể lực & Bền bỉ',
    stability: 'Thăng bằng & Trụ vững',
  };
  return {
    archetype: archMap[top.key] || top.label,
    strength: `${top.label} (${top.val})${second.val >= 85 ? ` · ${second.label} (${second.val})` : ''}`,
    weakness: `${low.label} (${low.val})`,
    top,
    low,
  };
}

/** Dựng SVG mạng nhện lục giác 6 trục (so sánh 1 hoặc 2 bộ chỉ số). */
export function renderRadarSVG(statsA, statsB = null, opts = {}) {
  const size = opts.size || 240;
  const padX = 52;
  const padY = 20;
  const vw = size + padX * 2;
  const vh = size + padY * 2;
  const cx = vw / 2;
  const cy = vh / 2 + 2;
  const r = size * 0.29;
  const minV = 55;
  const maxV = 100;
  const sides = STAT_KEYS.length;
  const colorA = opts.colorA || '#53f2a3';
  const fillA = opts.fillA || 'rgba(83, 242, 163, 0.28)';
  const colorB = opts.colorB || '#fb923c';
  const fillB = opts.fillB || 'rgba(251, 146, 60, 0.24)';
  const showValues = opts.showValues !== false;

  const pt = (idx, ratio) => {
    const ang = -Math.PI / 2 + (idx * Math.PI * 2) / sides;
    return [cx + Math.cos(ang) * r * ratio, cy + Math.sin(ang) * r * ratio];
  };
  const valRatio = (v) => Math.max(0.08, Math.min(1, ((v ?? 70) - minV) / (maxV - minV)));

  const rings = [0.25, 0.5, 0.75, 1.0].map((rt) => {
    const pts = STAT_KEYS.map((_, i) => pt(i, rt).map((n) => n.toFixed(1)).join(',')).join(' ');
    return `<polygon points="${pts}" fill="none" stroke="rgba(255,255,255,${rt === 1 ? '0.26' : '0.12'})" stroke-width="${rt === 1 ? '1.3' : '1'}"/>`;
  }).join('');

  const spokes = STAT_KEYS.map((_, i) => {
    const [x, y] = pt(i, 1);
    return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="rgba(255,255,255,0.14)" stroke-width="1"/>`;
  }).join('');

  const poly = (stats, stroke, fill, dashed = false) => {
    if (!stats) return '';
    const coords = STAT_KEYS.map((k, i) => pt(i, valRatio(stats[k])));
    const pts = coords.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
    const dots = coords.map(([x, y]) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.2" fill="${stroke}" stroke="#0b1120" stroke-width="1.2"/>`).join('');
    return `<polygon points="${pts}" fill="${fill}" stroke="${stroke}" stroke-width="2" stroke-linejoin="round"${dashed ? ' stroke-dasharray="4 3"' : ''}/>${dots}`;
  };

  const labels = STAT_KEYS.map((k, i) => {
    const [lx, ly] = pt(i, i === 0 || i === 3 ? 1.24 : 1.21);
    const meta = STAT_META[k];
    const va = statsA?.[k] ?? 70;
    const vb = statsB?.[k];
    const anchor = Math.abs(lx - cx) < 12 ? 'middle' : lx > cx ? 'start' : 'end';
    const sub = showValues
      ? (statsB ? `${va} / ${vb}` : `${va}`)
      : '';
    return `<g font-family="Be Vietnam Pro, system-ui, sans-serif" text-anchor="${anchor}">
      <text x="${lx.toFixed(1)}" y="${(ly - (sub ? 2 : -4)).toFixed(1)}" fill="#e2e8f0" font-size="11" font-weight="700">${meta.short}</text>
      ${sub ? `<text x="${lx.toFixed(1)}" y="${(ly + 11).toFixed(1)}" fill="${colorA}" font-size="10.5" font-weight="800">${sub}</text>` : ''}
    </g>`;
  }).join('');

  return `<svg viewBox="0 0 ${vw} ${vh}" width="${size + 28}" height="${Math.round((size + 28) * (vh / vw))}" role="img" aria-label="Biểu đồ mạng nhện 5 chỉ số">
    ${rings}
    ${spokes}
    ${statsB ? poly(statsB, colorB, fillB, true) : ''}
    ${poly(statsA, colorA, fillA, false)}
    ${labels}
  </svg>`;
}
