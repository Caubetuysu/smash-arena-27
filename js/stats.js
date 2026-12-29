'use strict';
/* ============================================================
   Hệ thống Thuộc tính VĐV 5 chỉ số (Smash Arena 27)
   - Mỗi chỉ số trong [70..100], tổng ngân sách điểm = 72 (cơ chế "được này mất kia")
   - Chi phí lũy tiến mỗi +1 điểm:
       70 -> 77: 1 điểm | 78 -> 87: 2 điểm | 88 -> 100: 3 điểm
     Ví dụ "Dồn sức mạnh" (79/73/97/72/72): 10 + 3 + 55 + 2 + 2 = 72 / 72 điểm
   ============================================================ */
export const STAT_KEYS = ['speed', 'agility', 'power', 'control', 'stamina'];
export const STAT_MIN = 70;
export const STAT_MAX = 100;
export const STAT_BUDGET = 72;

export const STAT_META = {
  speed: {
    key: 'speed',
    label: 'Tốc độ',
    short: 'Tốc độ',
    icon: '»',
    color: '#38bdf8',
    desc: 'Tốc độ chạy nước rút bao sân',
  },
  agility: {
    key: 'agility',
    label: 'Linh hoạt',
    short: 'Linh hoạt',
    icon: '↗',
    color: '#a78bfa',
    desc: 'Đổi hướng nhanh & bật nhảy mượt',
  },
  power: {
    key: 'power',
    label: 'Sức mạnh',
    short: 'Sức mạnh',
    icon: '⚡',
    color: '#fb923c',
    desc: 'Uy lực đập cầu, tạt cầu & bật nhảy',
  },
  control: {
    key: 'control',
    label: 'Kiểm soát',
    short: 'Kiểm soát',
    icon: '◎',
    color: '#5eead4',
    desc: 'Độ chuẩn góc đánh & ít lỗi tự hỏng',
  },
  stamina: {
    key: 'stamina',
    label: 'Thể lực',
    short: 'Thể lực',
    icon: '♥',
    color: '#4ade80',
    desc: 'Bền sức qua rally dài, ít tụt lực',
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
  const out = {};
  for (const k of STAT_KEYS) {
    const v = Number(raw?.[k]);
    out[k] = Number.isFinite(v) ? Math.max(STAT_MIN, Math.min(STAT_MAX, Math.round(v))) : STAT_MIN;
  }
  // Nếu tổng chi phí vượt ngân sách, hạ dần các chỉ số cao nhất xuống cho hợp lệ
  let guard = 0;
  while (totalCost(out) > STAT_BUDGET && guard++ < 200) {
    let maxKey = STAT_KEYS[0];
    for (const k of STAT_KEYS) {
      if (out[k] > out[maxKey]) maxKey = k;
    }
    if (out[maxKey] <= STAT_MIN) break;
    out[maxKey]--;
  }
  return out;
}

export const STAT_PRESETS = [
  {
    id: 'balanced',
    name: 'Cân bằng toàn diện',
    tag: 'Đa năng, dễ thích nghi mọi đối thủ',
    stats: { speed: 81, agility: 81, power: 81, control: 81, stamina: 81 },
  },
  {
    id: 'power',
    name: 'Dồn sức mạnh',
    tag: 'Nhảy đập sấm sét, hy sinh độ bền & kiểm soát',
    stats: { speed: 79, agility: 73, power: 97, control: 72, stamina: 72 },
  },
  {
    id: 'speed',
    name: 'Tốc độ chớp nhoáng',
    tag: 'Phủ sân cực nhanh, đánh trả liên tục',
    stats: { speed: 95, agility: 81, power: 73, control: 73, stamina: 73 },
  },
  {
    id: 'control',
    name: 'Kiểm soát bậc thầy',
    tag: 'Góc hiểm chính xác, ít tự đánh hỏng',
    stats: { speed: 75, agility: 80, power: 72, control: 95, stamina: 74 },
  },
  {
    id: 'defense',
    name: 'Thủ bền phản công',
    tag: 'Thể lực dày, bào sức đối thủ qua rally dài',
    stats: { speed: 76, agility: 80, power: 72, control: 76, stamina: 94 },
  },
  {
    id: 'net',
    name: 'Bậc thầy lưới',
    tag: 'Linh hoạt cổ tay, kéo lưới & bắt cầu sớm',
    stats: { speed: 76, agility: 94, power: 71, control: 82, stamina: 73 },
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

/** Chuyển 5 chỉ số [70..100] thành hệ số vật lý thực chiến trong sân. */
export function computePlayerMods(stats) {
  const s = stats || STAT_PRESETS[0].stats;
  const n = (k) => ((s[k] ?? 81) - 81) / 19; // -0.58 .. +1.0
  return {
    speedMul: Math.max(0.88, Math.min(1.18, 1 + n('speed') * 0.16)),
    accelMul: Math.max(0.82, Math.min(1.28, 1 + n('agility') * 0.25)),
    jumpMul: Math.max(0.90, Math.min(1.14, 1 + n('power') * 0.08 + n('agility') * 0.05)),
    powerMul: Math.max(0.90, Math.min(1.12, 1 + n('power') * 0.12)),
    controlSigma: Math.max(-0.10, Math.min(0.11, -n('control') * 0.11)),
    staminaDrainMul: Math.max(0.60, Math.min(1.30, 1 - n('stamina') * 0.36)),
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
      strength: 'Đồng đều 5 mặt',
      weakness: 'Không có chỉ số đột biến',
      top,
      low,
    };
  }
  const archMap = {
    speed: 'Tốc độ & Phủ sân',
    agility: 'Linh hoạt & Bắt lưới',
    power: 'Tấn công uy lực',
    control: 'Điều cầu & Kiểm soát',
    stamina: 'Thể lực & Bền bỉ',
  };
  return {
    archetype: archMap[top.key] || top.label,
    strength: `${top.label} (${top.val})${second.val >= 85 ? ` · ${second.label} (${second.val})` : ''}`,
    weakness: `${low.label} (${low.val})`,
    top,
    low,
  };
}

/** Dựng SVG mạng nhện ngũ giác 5 trục (so sánh 1 hoặc 2 bộ chỉ số). */
export function renderRadarSVG(statsA, statsB = null, opts = {}) {
  const size = opts.size || 240;
  const padX = 48;
  const padY = 18;
  const vw = size + padX * 2;
  const vh = size + padY * 2;
  const cx = vw / 2;
  const cy = vh / 2 + 4;
  const r = size * 0.30;
  const minV = 65; // Vòng trong cùng là 65 để chỉ số 70 vẫn nhìn thấy rõ
  const maxV = 100;
  const colorA = opts.colorA || '#53f2a3';
  const fillA = opts.fillA || 'rgba(83, 242, 163, 0.28)';
  const colorB = opts.colorB || '#fb923c';
  const fillB = opts.fillB || 'rgba(251, 146, 60, 0.24)';
  const showValues = opts.showValues !== false;

  const pt = (idx, ratio) => {
    const ang = -Math.PI / 2 + (idx * Math.PI * 2) / 5;
    return [cx + Math.cos(ang) * r * ratio, cy + Math.sin(ang) * r * ratio];
  };
  const valRatio = (v) => Math.max(0.08, Math.min(1, ((v ?? 70) - minV) / (maxV - minV)));

  const rings = [0.25, 0.5, 0.75, 1.0].map((rt) => {
    const pts = STAT_KEYS.map((_, i) => pt(i, rt).map((n) => n.toFixed(1)).join(',')).join(' ');
    return `<polygon points="${pts}" fill="none" stroke="rgba(255,255,255,${rt === 1 ? '0.24' : '0.11'})" stroke-width="${rt === 1 ? '1.3' : '1'}"/>`;
  }).join('');

  const spokes = STAT_KEYS.map((_, i) => {
    const [x, y] = pt(i, 1);
    return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="rgba(255,255,255,0.13)" stroke-width="1"/>`;
  }).join('');

  const poly = (stats, stroke, fill, dashed = false) => {
    if (!stats) return '';
    const coords = STAT_KEYS.map((k, i) => pt(i, valRatio(stats[k])));
    const pts = coords.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
    const dots = coords.map(([x, y]) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.4" fill="${stroke}" stroke="#0b1120" stroke-width="1.2"/>`).join('');
    return `<polygon points="${pts}" fill="${fill}" stroke="${stroke}" stroke-width="2" stroke-linejoin="round"${dashed ? ' stroke-dasharray="4 3"' : ''}/>${dots}`;
  };

  const labels = STAT_KEYS.map((k, i) => {
    const [lx, ly] = pt(i, i === 0 ? 1.24 : 1.19);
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
