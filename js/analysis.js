'use strict';
/* ============================================================
   Tactical Shot Map & Opponent Style Analyzer
   - Tracks every shot coordinate (x0,z0 -> x1,z1), shot key & km/h
   - Renders top-down BWF court SVG with curved trajectories
   - Infers opponent fighting style, preferred zones & counter-tactics
   ============================================================ */

import { PH } from './physics.js?v=37';

export const SHOT_CAT_META = {
  smash: { label: 'Đập / Dứt điểm', color: '#fb923c', keys: ['smash', 'kill'] },
  net:   { label: 'Lưới / Bỏ nhỏ',  color: '#2dd4bf', keys: ['drop', 'net', 'netCross'] },
  drive: { label: 'Tạt / Đẩy sâu',  color: '#38bdf8', keys: ['drive', 'push'] },
  clear: { label: 'Phông / Nâng',   color: '#a3e635', keys: ['clear', 'lift'] },
};

export function shotCategory(key) {
  if (key === 'smash' || key === 'kill') return 'smash';
  if (key === 'drop' || key === 'net' || key === 'netCross') return 'net';
  if (key === 'drive' || key === 'push') return 'drive';
  return 'clear';
}

export function shotColor(key) {
  return SHOT_CAT_META[shotCategory(key)].color;
}

export function analyzeOpponentStyle(shotLog = [], oppSide = 1) {
  const shots = Array.isArray(shotLog) ? shotLog.filter((s) => s && s.side === oppSide) : [];
  const total = shots.length;
  const emptyCounts = { smash: 0, net: 0, drive: 0, clear: 0 };

  if (total === 0) {
    return {
      total: 0,
      counts: emptyCounts,
      pcts: { smash: 0, net: 0, drive: 0, clear: 0 },
      crossPct: 0,
      avgKmh: 0,
      maxKmh: 0,
      bhPct: 0,
      farCount: 0,
      zoneCounts: { front: 0, mid: 0, back: 0, left: 0, center: 0, right: 0 },
      favZone: 'Chưa đủ dữ liệu',
      styleTitle: 'Chưa có dữ liệu đường cầu',
      styleBadge: 'CHỜ DỮ LIỆU',
      styleColor: '#94a3b8',
      styleSummary: 'Hãy thi đấu thêm vài đường cầu để hệ thống phân tích thói quen đánh và điểm yếu chiến thuật của đối thủ.',
      counterTips: [
        'Bắt đầu bằng giao cầu thấp sát lưới (chạm Space) để quan sát phản xạ trả giao.',
        'Đổi hướng phông sâu sang 2 góc trái/phải nhằm đo thể lực và trái tay đối thủ.',
      ],
    };
  }

  const counts = { smash: 0, net: 0, drive: 0, clear: 0 };
  const zoneCounts = { front: 0, mid: 0, back: 0, left: 0, center: 0, right: 0 };
  let crossCount = 0;
  let speedSum = 0;
  let maxKmh = 0;
  let bhCount = 0;
  let farCount = 0;

  for (const s of shots) {
    const cat = shotCategory(s.key);
    counts[cat]++;
    const kmh = Number(s.kmh) || 0;
    speedSum += kmh;
    if (kmh > maxKmh) maxKmh = kmh;
    if (s.bh) bhCount++;
    if (s.far) farCount++;
    // Chéo sân nếu xuất phát bên này và rơi sang nửa đối diện theo trục X
    if (Math.abs((s.x0 || 0) - (s.x1 || 0)) >= 1.75 || ((s.x0 || 0) * (s.x1 || 0) < -0.15)) {
      crossCount++;
    }
    const az = Math.abs(s.z1 || 0);
    if (az < 2.25) zoneCounts.front++;
    else if (az < 4.45) zoneCounts.mid++;
    else zoneCounts.back++;

    const ax = s.x1 || 0;
    if (ax < -0.85) zoneCounts.left++;
    else if (ax > 0.85) zoneCounts.right++;
    else zoneCounts.center++;
  }

  const pct = (n) => Math.round((n / total) * 100);
  const pcts = {
    smash: pct(counts.smash),
    net: pct(counts.net),
    drive: pct(counts.drive),
    clear: pct(counts.clear),
  };
  const crossPct = pct(crossCount);
  const avgKmh = Math.round(speedSum / total);
  const bhPct = pct(bhCount);

  const depthPairs = [
    ['front', 'Trước lưới'],
    ['mid', 'Giữa sân'],
    ['back', 'Cuối sân'],
  ].sort((a, b) => zoneCounts[b[0]] - zoneCounts[a[0]]);
  const latPairs = [
    ['left', 'biên trái'],
    ['right', 'biên phải'],
    ['center', 'giữa'],
  ].sort((a, b) => zoneCounts[b[0]] - zoneCounts[a[0]]);
  const favZone = `${depthPairs[0][1]} · ${latPairs[0][1]}`;

  let styleTitle = 'Công thủ toàn diện (All-Round)';
  let styleBadge = 'TOÀN DIỆN';
  let styleColor = '#53f2a3';
  let styleSummary = `Phân bố cú đánh cân bằng (${pcts.smash}% đập, ${pcts.net}% lưới, ${pcts.drive}% tạt, ${pcts.clear}% phông), thường điều bóng vào vùng ${favZone.toLowerCase()}.`;
  let counterTips = [
    `Tránh lặp lại một nhịp: đổi xen kẽ bỏ nhỏ (${depthPairs[0][0] === 'back' ? 'kéo lên lưới' : 'đẩy sâu góc'}) để phá nhịp.`,
    `Tập trung khai thác ${latPairs[2][1] === 'giữa' ? 'đường thẳng sát biên' : latPairs[2][1]} nơi đối thủ ít đánh tới.`,
  ];

  if (pcts.smash >= 34 || (counts.smash >= 3 && maxKmh >= 240 && pcts.smash >= 28)) {
    styleTitle = 'Tấn công áp đảo (Power Attacker)';
    styleBadge = 'TẤN CÔNG';
    styleColor = '#fb923c';
    styleSummary = `Thiên về dứt điểm mạnh (${pcts.smash}% cú đập/chặn, đỉnh ${maxKmh} km/h). Chủ động ép nhịp bằng cầu cắm vào ${favZone.toLowerCase()}.`;
    counterTips = [
      'Hạn chế phông/nâng cầu lửng giữa sân để không tạo cơ hội nhảy đập.',
      'Chủ động giao ngắn, kéo lưới (L) và tạt phẳng (J) sang hai góc để buộc đối thủ phải nâng cầu.',
    ];
  } else if (pcts.net >= 34) {
    styleTitle = 'Bậc thầy lưới & Điều cầu (Net Tactician)';
    styleBadge = 'LƯỚI KHÉO';
    styleColor = '#2dd4bf';
    styleSummary = `Ưa thích ghìm bóng sát mép lưới (${pcts.net}% bỏ nhỏ/kéo lưới, ${crossPct}% đổi góc chéo sân) nhằm kéo bạn lên trước rồi gài góc trống.`;
    counterTips = [
      'Giữ trọng tâm hơi cao ở giữa–trước sân (bật Hỗ trợ di chuyển thông minh nếu cần).',
      'Khi bị kéo lưới sát, ưu tiên nâng cầu (Space) cao và sâu về cuối sân đối diện hoặc tạt chéo tốc độ.',
    ];
  } else if (pcts.drive >= 30) {
    styleTitle = 'Tốc độ & Phản tạt (Flat Drive Speedster)';
    styleBadge = 'TỐC ĐỘ';
    styleColor = '#38bdf8';
    styleSummary = `Đẩy nhịp trận đấu rất nhanh bằng loạt tạt phẳng giữa sân (${pcts.drive}% tạt/đẩy sâu, tốc độ TB ${avgKmh} km/h).`;
    counterTips = [
      'Phá nhịp tạt bằng các pha bỏ nhỏ/kéo lưới (L) sát mép lưới để đổi tốc độ.',
      'Dùng cú phông bổng sâu cuối sân (Space) buộc đối thủ lùi sâu mất thế tạt ngang.',
    ];
  } else if (pcts.clear >= 42) {
    styleTitle = 'Bền bỉ & Điều tiết (Defensive Controller)';
    styleBadge = 'ĐIỀU TIẾT';
    styleColor = '#a3e635';
    styleSummary = `Kiên nhẫn kéo dài rally (${pcts.clear}% phông/nâng sâu) chờ bạn mất kiên nhẫn hoặc tự đánh hỏng.`;
    counterTips = [
      'Chủ động tấn công chọn lọc vào góc trái/phải cuối sân kết hợp bỏ nhỏ (L) kéo dãn thể lực.',
      'Tích lực (đè giữ K) cho những quả cầu cao thuận lợi để dứt điểm dứt khoát.',
    ];
  }

  if (crossPct >= 50) {
    counterTips.push(`Đối thủ đánh chéo rất nhiều (${crossPct}%) — luôn quay về gần trục giữa sau mỗi pha cứu góc.`);
  } else if (bhPct >= 25) {
    counterTips.push(`Tỉ lệ cứu trái tay cao (${bhPct}%) — tiếp tục ép sâu sang góc trái tay để kiếm điểm hỏng.`);
  }
  if (farCount >= 2) {
    counterTips.push(`Đã có ${farCount} pha phải rướn xa — phối hợp góc xa liên tục để bào thể lực đối thủ.`);
  }

  return {
    total,
    counts,
    pcts,
    crossPct,
    avgKmh,
    maxKmh,
    bhPct,
    farCount,
    zoneCounts,
    favZone,
    styleTitle,
    styleBadge,
    styleColor,
    styleSummary,
    counterTips: counterTips.slice(0, 3),
  };
}

export function renderShotMapSVG(shotLog = [], filterSide = 'opp', filterType = 'all', oppSide = 1) {
  const W = 320;
  const H = 560;
  const padX = 28;
  const padY = 26;
  const innerW = W - padX * 2;
  const innerH = H - padY * 2;
  const mapX = (x) => padX + ((x + PH.HALF_W) / PH.COURT_W) * innerW;
  const mapZ = (z) => padY + ((z + PH.HALF_L) / PH.COURT_L) * innerH;

  const list = (Array.isArray(shotLog) ? shotLog : []).filter((s) => {
    if (!s) return false;
    if (filterSide === 'opp' && s.side !== oppSide) return false;
    if (filterSide === 'me' && s.side === oppSide) return false;
    if (filterType && filterType !== 'all' && shotCategory(s.key) !== filterType) return false;
    return true;
  });

  const strokeLines = [
    // 4 biên dọc
    [-PH.HALF_W, -PH.HALF_L, -PH.HALF_W, PH.HALF_L],
    [-PH.SINGLES_HALF_W, -PH.HALF_L, -PH.SINGLES_HALF_W, PH.HALF_L],
    [PH.SINGLES_HALF_W, -PH.HALF_L, PH.SINGLES_HALF_W, PH.HALF_L],
    [PH.HALF_W, -PH.HALF_L, PH.HALF_W, PH.HALF_L],
    // 6 biên ngang
    [-PH.HALF_W, -PH.HALF_L, PH.HALF_W, -PH.HALF_L],
    [-PH.HALF_W, -PH.LONG_D_Z, PH.HALF_W, -PH.LONG_D_Z],
    [-PH.HALF_W, -PH.SHORT_Z, PH.HALF_W, -PH.SHORT_Z],
    [-PH.HALF_W, PH.SHORT_Z, PH.HALF_W, PH.SHORT_Z],
    [-PH.HALF_W, PH.LONG_D_Z, PH.HALF_W, PH.LONG_D_Z],
    [-PH.HALF_W, PH.HALF_L, PH.HALF_W, PH.HALF_L],
    // Giữa ô giao cầu
    [0, -PH.HALF_L, 0, -PH.SHORT_Z],
    [0, PH.SHORT_Z, 0, PH.HALF_L],
  ].map(([x1, z1, x2, z2]) =>
    `<line x1="${mapX(x1).toFixed(1)}" y1="${mapZ(z1).toFixed(1)}" x2="${mapX(x2).toFixed(1)}" y2="${mapZ(z2).toFixed(1)}" stroke="rgba(248,252,250,0.68)" stroke-width="1.5"/>`
  ).join('');

  // Giới hạn tối đa 60 đường gần nhất để bản đồ rõ nét không rối mắt
  const drawList = list.slice(-60);
  const paths = drawList.map((s, idx) => {
    const x0 = mapX(Math.max(-3.3, Math.min(3.3, s.x0 || 0)));
    const y0 = mapZ(Math.max(-7.1, Math.min(7.1, s.z0 || 0)));
    const x1 = mapX(Math.max(-3.3, Math.min(3.3, s.x1 || 0)));
    const y1 = mapZ(Math.max(-7.1, Math.min(7.1, s.z1 || 0)));
    const col = shotColor(s.key);
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy) || 1;
    const cat = shotCategory(s.key);
    const curveMag = cat === 'smash' ? 6 : cat === 'net' ? 18 : 13;
    const nx = -dy / len;
    const ny = dx / len;
    const bendSign = (x0 + x1) * 0.5 >= W * 0.5 ? -1 : 1;
    const cx = (x0 + x1) * 0.5 + nx * curveMag * bendSign;
    const cy = (y0 + y1) * 0.5 + ny * curveMag * bendSign;
    const ageAlpha = 0.34 + 0.62 * ((idx + 1) / drawList.length);
    const isMe = s.side !== oppSide;
    const dash = isMe && filterSide === 'both' ? ' stroke-dasharray="5 3"' : '';
    const markerId = `arr-${cat}`;
    const isOut = Math.abs(s.x1 || 0) > PH.SINGLES_HALF_W || Math.abs(s.z1 || 0) > PH.HALF_L;
    return `
      <path d="M ${x0.toFixed(1)} ${y0.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${x1.toFixed(1)} ${y1.toFixed(1)}"
        fill="none" stroke="${col}" stroke-width="${cat === 'smash' ? 2.4 : 1.9}" stroke-opacity="${ageAlpha.toFixed(2)}"
        marker-end="url(#${markerId})"${dash}/>
      <circle cx="${x1.toFixed(1)}" cy="${y1.toFixed(1)}" r="${isOut ? 4.8 : 4.1}"
        fill="${isOut ? '#f87171' : col}" fill-opacity="${Math.min(1, ageAlpha + 0.14).toFixed(2)}"
        stroke="#020617" stroke-width="1.2"/>`;
  }).join('');

  const netY = mapZ(0).toFixed(1);
  return `
<svg viewBox="0 0 ${W} ${H}" class="shotmap-svg" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Bản đồ đường cầu trên sân BWF">
  <defs>
    ${Object.entries(SHOT_CAT_META).map(([k, m]) => `
      <marker id="arr-${k}" viewBox="0 0 8 8" refX="6.5" refY="4" markerWidth="5.2" markerHeight="5.2" orient="auto">
        <path d="M 0 1 L 7 4 L 0 7 z" fill="${m.color}" fill-opacity="0.95"/>
      </marker>`).join('')}
  </defs>
  <rect x="0" y="0" width="${W}" height="${H}" rx="18" fill="#07121f"/>
  <rect x="${padX - 10}" y="${padY - 12}" width="${innerW + 20}" height="${innerH + 24}" rx="8" fill="#0b6e56" stroke="rgba(255,255,255,0.16)" stroke-width="1.5"/>
  <rect x="${padX}" y="${padY}" width="${innerW}" height="${innerH}" fill="#0f9171"/>
  <rect x="${padX}" y="${padY}" width="${innerW}" height="${(innerH * 0.5).toFixed(1)}" fill="rgba(251,146,60,0.09)"/>
  <rect x="${padX}" y="${netY}" width="${innerW}" height="${(innerH * 0.5).toFixed(1)}" fill="rgba(83,242,163,0.08)"/>
  ${strokeLines}
  <line x1="${padX - 12}" y1="${netY}" x2="${padX + innerW + 12}" y2="${netY}" stroke="#ffffff" stroke-width="3.2" stroke-linecap="round"/>
  <text x="${W * 0.5}" y="17" text-anchor="middle" fill="#fdba74" font-size="10.5" font-weight="800" letter-spacing="0.08em">SÂN ĐỐI THỦ</text>
  <text x="${W * 0.5}" y="${H - 9}" text-anchor="middle" fill="#86efac" font-size="10.5" font-weight="800" letter-spacing="0.08em">SÂN CỦA BẠN</text>
  ${paths}
  ${drawList.length === 0 ? `<text x="${W * 0.5}" y="${H * 0.5 - 12}" text-anchor="middle" fill="rgba(255,255,255,0.82)" font-size="12.5" font-weight="700">Chưa có đường cầu khớp bộ lọc</text>` : ''}
</svg>`.trim();
}
