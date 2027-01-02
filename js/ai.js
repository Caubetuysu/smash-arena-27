'use strict';
import { PH, clamp } from './physics.js?v=54';
import { KITS } from './player.js?v=54';

/* ============================================================
   AI đối thủ 3D — 8 tay vợt đẳng cấp thế giới + 4 nhóm phong cách
   - Phân tách rõ Độ khó (Tập chơi / Dễ / Vừa / Khó) và Phong cách Bot
   - Mô phỏng thể lực, độ mỏi (fatigue), chạy với (stretched) và lỗi tự nhiên
     để bot đánh có cảm xúc, biết đuối sức và thua lỗi như người thật.
   ============================================================ */
export const DIFF_TIERS = {
  beginner: {
    label: 'Tập chơi',
    desc: 'Rất thân thiện, bot dễ mắc lỗi & trả bóng bổng',
    speedMul: 0.66,
    reactAdd: 0.24,
    reactScale: 1.0,
    shortReactMul: 1.0,
    sigmaAdd: 0.50,
    sigmaScale: 1.0,
    errChance: 0.20,
    errScale: 1.0,
    shortWhiffMul: 1.0,
    shortErrMul: 1.0,
    stretchedDist: 2.35,
    stretchedWhiff: 0.06,
    stretchedErr: 0.10,
    fatigueErrMul: 0.22,
    baseZ: 3.85,
    dynamicBase: false,
    shortReachZ: 0.72,
    minPlanY: 0.28,
    smartLowLift: 0.0,
    leaveMul: 0.35,
    smashMul: 0.30,
    humanHitBonus: 0.38,
    humanSpeed: 5.8,
    botStaminaMul: 1.35,
    smashReactMul: 0.75,
    smashLungeAdv: 0.10,
  },
  easy: {
    label: 'Dễ',
    desc: 'Vui vẻ dễ tiếp cận, bot biết mệt & đánh hỏng khi bị ép',
    speedMul: 0.78,
    reactAdd: 0.14,
    reactScale: 1.0,
    shortReactMul: 0.90,
    sigmaAdd: 0.30,
    sigmaScale: 0.95,
    errChance: 0.11,
    errScale: 0.90,
    shortWhiffMul: 0.85,
    shortErrMul: 0.85,
    stretchedDist: 2.45,
    stretchedWhiff: 0.05,
    stretchedErr: 0.08,
    fatigueErrMul: 0.20,
    baseZ: 3.75,
    dynamicBase: false,
    shortReachZ: 0.78,
    minPlanY: 0.25,
    smartLowLift: 0.25,
    leaveMul: 0.55,
    smashMul: 0.55,
    humanHitBonus: 0.24,
    humanSpeed: 5.65,
    botStaminaMul: 1.18,
    smashReactMul: 0.76,
    smashLungeAdv: 0.16,
  },
  normal: {
    label: 'Vừa',
    desc: 'Cân bằng 50/50, đỡ cầu ngắn tốt và biết đuối sức khi bị ép góc',
    speedMul: 0.93,
    reactAdd: 0.03,
    reactScale: 0.92,
    shortReactMul: 0.62,
    sigmaAdd: 0.09,
    sigmaScale: 0.76,
    errChance: 0.045,
    errScale: 0.58,
    shortWhiffMul: 0.28,
    shortErrMul: 0.35,
    stretchedDist: 2.75,
    stretchedWhiff: 0.025,
    stretchedErr: 0.04,
    fatigueErrMul: 0.15,
    baseZ: 3.48,
    dynamicBase: true,
    shortReachZ: 0.92,
    minPlanY: 0.20,
    smartLowLift: 0.72,
    leaveMul: 0.78,
    smashMul: 0.85,
    humanHitBonus: 0.10,
    humanSpeed: 5.5,
    botStaminaMul: 1.0,
    smashReactMul: 0.72,
    smashLungeAdv: 0.26,
  },
  hard: {
    label: 'Khó',
    desc: 'Cao thủ chân thực — đánh sắc bén đúng chỉ số, có thể bị đánh lừa & đuối sức',
    speedMul: 0.96,
    reactAdd: 0.02,
    reactScale: 0.88,
    shortReactMul: 0.72,
    sigmaAdd: 0.02,
    sigmaScale: 0.64,
    errChance: 0.024,
    errScale: 0.46,
    shortWhiffMul: 0.16,
    shortErrMul: 0.24,
    stretchedDist: 2.65,
    stretchedWhiff: 0.032,
    stretchedErr: 0.055,
    fatigueErrMul: 0.18,
    baseZ: 3.32,
    dynamicBase: true,
    shortReachZ: 0.96,
    minPlanY: 0.21,
    smartLowLift: 0.82,
    leaveMul: 0.88,
    smashMul: 0.98,
    humanHitBonus: 0.0,
    humanSpeed: 5.45,
    botStaminaMul: 1.04,
    smashReactMul: 0.22,
    smashLungeAdv: 0.56,
  },
};

export const BOT_ROSTER = {
  lindan: {
    id: 'lindan',
    name: 'Lin Dan',
    country: 'CN',
    group: 'Tấn công / Áp đặt',
    style: 'Tấn công toàn diện & biến hóa',
    desc: 'Smash uy lực, đánh giả đổi nhịp bất ngờ',
    speed: 5.35, react: 0.17, sigma: 0.21,
    smash: 0.54, drive: 0.36, netCross: 0.28, drop: 0.38,
    jump: true, leave: 0.88, err: 0.045, staminaDrain: 1.0, height: 1.0,
    feint: 0.38, counter: 0.22, crossBias: 0.55, kit: KITS.dark,
    stats: { power: 92, swingSpeed: 79, control: 76, speed: 81, stamina: 75, stability: 76 },
  },
  lcw: {
    id: 'lcw',
    name: 'Lee Chong Wei',
    country: 'MY',
    group: 'Phòng thủ – Phản công',
    style: 'Tốc độ, linh hoạt & phản công',
    desc: 'Di chuyển nhanh, phản công góc khó mượt',
    speed: 5.72, react: 0.15, sigma: 0.22,
    smash: 0.44, drive: 0.42, netCross: 0.26, drop: 0.34,
    jump: true, leave: 0.90, err: 0.045, staminaDrain: 0.92, height: 0.98,
    feint: 0.18, counter: 0.55, crossBias: 0.58, kit: KITS.blue,
    stats: { power: 72, swingSpeed: 82, control: 73, speed: 94, stamina: 73, stability: 81 },
  },
  axelsen: {
    id: 'axelsen',
    name: 'Viktor Axelsen',
    country: 'DK',
    group: 'Tấn công / Áp đặt',
    style: 'Tấn công tầm vóc + kiểm soát',
    desc: 'Tầm cao vượt trội, bắt lưới & đập góc sâu',
    speed: 5.15, react: 0.19, sigma: 0.19,
    smash: 0.62, drive: 0.28, netCross: 0.22, drop: 0.30,
    jump: true, leave: 0.90, err: 0.04, staminaDrain: 1.08, height: 1.12,
    feint: 0.12, counter: 0.3, crossBias: 0.6, kit: KITS.navy,
    stats: { power: 96, swingSpeed: 74, control: 76, speed: 75, stamina: 77, stability: 79 },
  },
  momota: {
    id: 'momota',
    name: 'Kento Momota',
    country: 'JP',
    group: 'Kiểm soát / Điều tiết',
    style: 'Kiểm soát & điều tiết',
    desc: 'Đọc trận tốt, giữ cầu gọn, ít tự đánh hỏng',
    speed: 5.25, react: 0.16, sigma: 0.14,
    smash: 0.28, drive: 0.30, netCross: 0.34, drop: 0.46,
    jump: false, leave: 0.94, err: 0.025, staminaDrain: 0.85, height: 0.98,
    feint: 0.2, counter: 0.35, crossBias: 0.5, kit: KITS.blue,
    stats: { power: 71, swingSpeed: 78, control: 95, speed: 76, stamina: 74, stability: 82 },
  },
  ctc: {
    id: 'ctc',
    name: 'Chou Tien Chen',
    country: 'TW',
    group: 'Kiểm soát / Điều tiết',
    style: 'Bền bỉ, áp lực & đánh chéo sân',
    desc: 'Thể lực dày, đập nhanh & đẩy chéo khó chịu',
    speed: 5.20, react: 0.19, sigma: 0.24,
    smash: 0.48, drive: 0.38, netCross: 0.24, drop: 0.32,
    jump: true, leave: 0.86, err: 0.05, staminaDrain: 0.58, height: 1.03,
    feint: 0.15, counter: 0.25, crossBias: 0.72, kit: KITS.teal,
    stats: { power: 75, swingSpeed: 75, control: 75, speed: 75, stamina: 96, stability: 80 },
  },
  tty: {
    id: 'tty',
    name: 'Tai Tzu Ying',
    country: 'TW',
    group: 'Tốc độ & Tạt/Lưới',
    style: 'Sáng tạo & kỹ thuật cổ tay',
    desc: 'Kéo lưới cực gắt, cổ tay biến hóa khó lường',
    speed: 5.40, react: 0.17, sigma: 0.25,
    smash: 0.34, drive: 0.38, netCross: 0.62, drop: 0.48,
    jump: false, leave: 0.84, err: 0.068, staminaDrain: 1.02, height: 0.94,
    feint: 0.50, counter: 0.28, crossBias: 0.75, kit: KITS.violet,
    stats: { power: 72, swingSpeed: 93, control: 86, speed: 77, stamina: 70, stability: 76 },
  },
  lyd: {
    id: 'lyd',
    name: 'Lee Yong Dae',
    country: 'KR',
    group: 'Phòng thủ – Phản công',
    style: 'Phòng thủ & bắt lưới',
    desc: 'Thủ phẳng chắc, phản tạt nhanh & chụp lưới',
    speed: 5.45, react: 0.15, sigma: 0.20,
    smash: 0.38, drive: 0.56, netCross: 0.36, drop: 0.30,
    jump: false, leave: 0.89, err: 0.04, staminaDrain: 0.88, height: 1.02,
    feint: 0.15, counter: 0.52, crossBias: 0.52, kit: KITS.gold,
    stats: { power: 74, swingSpeed: 88, control: 82, speed: 80, stamina: 76, stability: 83 },
  },
  zsw: {
    id: 'zsw',
    name: 'Zheng Siwei',
    country: 'CN',
    group: 'Tốc độ & Tạt/Lưới',
    style: 'Tốc độ, Tạt cầu & Bắt lưới',
    desc: 'Nhịp đánh siêu nhanh, tạt cầu liên tục',
    speed: 5.65, react: 0.14, sigma: 0.24,
    smash: 0.50, drive: 0.65, netCross: 0.35, drop: 0.28,
    jump: true, leave: 0.86, err: 0.055, staminaDrain: 1.06, height: 0.99,
    feint: 0.22, counter: 0.38, crossBias: 0.55, kit: KITS.orange,
    stats: { power: 75, swingSpeed: 91, control: 72, speed: 90, stamina: 72, stability: 72 },
  },
  // +10 Tuyển thủ quốc tế hàng đầu
  shiyuqi: {
    id: 'shiyuqi',
    name: 'Shi Yuqi',
    country: 'CN',
    group: 'Tấn công / Áp đặt',
    style: 'Đập chéo sắc bén & ép nhịp',
    desc: 'Kỹ thuật toàn diện, đập góc chết sắc lẹm',
    speed: 5.38, react: 0.16, sigma: 0.19,
    smash: 0.56, drive: 0.38, netCross: 0.32, drop: 0.36,
    jump: true, leave: 0.90, err: 0.04, staminaDrain: 0.98, height: 1.02,
    feint: 0.28, counter: 0.30, crossBias: 0.62, kit: KITS.red,
    stats: { power: 91, swingSpeed: 80, control: 80, speed: 78, stamina: 74, stability: 76 },
  },
  anthonyginting: {
    id: 'anthonyginting',
    name: 'Anthony Ginting',
    country: 'ID',
    group: 'Tốc độ & Tạt/Lưới',
    style: 'Bứt tốc chớp nhoáng & phản tạt',
    desc: 'Tốc độ chân siêu nhanh, chém lưới khó lường',
    speed: 5.72, react: 0.145, sigma: 0.23,
    smash: 0.44, drive: 0.52, netCross: 0.42, drop: 0.38,
    jump: true, leave: 0.86, err: 0.052, staminaDrain: 1.04, height: 0.96,
    feint: 0.34, counter: 0.45, crossBias: 0.60, kit: KITS.red,
    stats: { power: 78, swingSpeed: 84, control: 77, speed: 92, stamina: 72, stability: 73 },
  },
  jonatanchristie: {
    id: 'jonatanchristie',
    name: 'Jonatan Christie',
    country: 'ID',
    group: 'Tấn công / Áp đặt',
    style: 'Bền bỉ, đập gắt & cứu cầu',
    desc: 'Thể lực dồi dào, phản công chắc tay cuối sân',
    speed: 5.42, react: 0.17, sigma: 0.20,
    smash: 0.50, drive: 0.40, netCross: 0.28, drop: 0.34,
    jump: true, leave: 0.89, err: 0.042, staminaDrain: 0.78, height: 1.01,
    feint: 0.18, counter: 0.42, crossBias: 0.55, kit: KITS.red,
    stats: { power: 83, swingSpeed: 76, control: 76, speed: 79, stamina: 88, stability: 79 },
  },
  kunlavut: {
    id: 'kunlavut',
    name: 'Kunlavut Vitidsarn',
    country: 'TH',
    group: 'Kiểm soát / Điều tiết',
    style: 'Nhà vô địch điều tiết thế giới',
    desc: 'Đọc cầu cực tinh, phòng thủ dai dẳng ít lỗi',
    speed: 5.34, react: 0.16, sigma: 0.16,
    smash: 0.36, drive: 0.34, netCross: 0.38, drop: 0.44,
    jump: false, leave: 0.93, err: 0.028, staminaDrain: 0.84, height: 1.00,
    feint: 0.22, counter: 0.44, crossBias: 0.54, kit: KITS.blue,
    stats: { power: 74, swingSpeed: 78, control: 91, speed: 77, stamina: 79, stability: 80 },
  },
  anseyoung: {
    id: 'anseyoung',
    name: 'An Se-young',
    country: 'KR',
    group: 'Phòng thủ – Phản công',
    style: 'Tường thành bất khuất',
    desc: 'Thủ siêu bền, bào mòn thể lực mọi đối thủ',
    speed: 5.40, react: 0.16, sigma: 0.17,
    smash: 0.28, drive: 0.36, netCross: 0.34, drop: 0.46,
    jump: false, leave: 0.92, err: 0.026, staminaDrain: 0.72, height: 0.96,
    feint: 0.16, counter: 0.58, crossBias: 0.52, kit: KITS.red,
    stats: { power: 72, swingSpeed: 76, control: 86, speed: 79, stamina: 87, stability: 80 },
  },
  chenyufei: {
    id: 'chenyufei',
    name: 'Chen Yufei',
    country: 'CN',
    group: 'Kiểm soát / Điều tiết',
    style: 'Ổn định & chính xác tuyệt đối',
    desc: 'Điều cầu kín kẽ 4 góc, cực kỳ bản lĩnh',
    speed: 5.36, react: 0.165, sigma: 0.16,
    smash: 0.32, drive: 0.34, netCross: 0.36, drop: 0.46,
    jump: false, leave: 0.93, err: 0.028, staminaDrain: 0.82, height: 0.97,
    feint: 0.18, counter: 0.46, crossBias: 0.50, kit: KITS.red,
    stats: { power: 74, swingSpeed: 76, control: 88, speed: 78, stamina: 82, stability: 82 },
  },
  andersantonsen: {
    id: 'andersantonsen',
    name: 'Anders Antonsen',
    country: 'DK',
    group: 'Tấn công / Áp đặt',
    style: 'Tấn công thông minh & đa dạng',
    desc: 'Chặn lưới ranh mãnh, đập dọc biên rất nặng',
    speed: 5.30, react: 0.175, sigma: 0.21,
    smash: 0.52, drive: 0.34, netCross: 0.34, drop: 0.36,
    jump: true, leave: 0.88, err: 0.044, staminaDrain: 0.88, height: 1.05,
    feint: 0.32, counter: 0.30, crossBias: 0.56, kit: KITS.red,
    stats: { power: 87, swingSpeed: 76, control: 79, speed: 77, stamina: 82, stability: 81 },
  },
  kodainaraoka: {
    id: 'kodainaraoka',
    name: 'Kodai Naraoka',
    country: 'JP',
    group: 'Phòng thủ – Phản công',
    style: 'Vua cầu bền Marathon',
    desc: 'Cứu cầu kiên nhẫn phi thường, thể lực vô tận',
    speed: 5.38, react: 0.17, sigma: 0.18,
    smash: 0.24, drive: 0.32, netCross: 0.32, drop: 0.44,
    jump: false, leave: 0.92, err: 0.030, staminaDrain: 0.62, height: 0.97,
    feint: 0.14, counter: 0.54, crossBias: 0.48, kit: KITS.red,
    stats: { power: 71, swingSpeed: 74, control: 84, speed: 78, stamina: 92, stability: 77 },
  },
  leeziijia: {
    id: 'leeziijia',
    name: 'Lee Zii Jia',
    country: 'MY',
    group: 'Tấn công / Áp đặt',
    style: 'Đại bác Backhand Smash',
    desc: 'Cú đập trái tay & nhảy đập sấm sét hủy diệt',
    speed: 5.42, react: 0.175, sigma: 0.24,
    smash: 0.64, drive: 0.34, netCross: 0.24, drop: 0.30,
    jump: true, leave: 0.85, err: 0.058, staminaDrain: 1.04, height: 1.06,
    feint: 0.20, counter: 0.25, crossBias: 0.66, kit: KITS.dark,
    stats: { power: 95, swingSpeed: 75, control: 73, speed: 80, stamina: 74, stability: 77 },
  },
  lohkeanyew: {
    id: 'lohkeanyew',
    name: 'Loh Kean Yew',
    country: 'SG',
    group: 'Tốc độ & Tạt/Lưới',
    style: 'Tốc độ tên lửa Singapore',
    desc: 'Cựu vô địch thế giới với sải chân cực lẹ',
    speed: 5.75, react: 0.145, sigma: 0.24,
    smash: 0.48, drive: 0.56, netCross: 0.28, drop: 0.32,
    jump: true, leave: 0.85, err: 0.056, staminaDrain: 1.02, height: 0.99,
    feint: 0.18, counter: 0.36, crossBias: 0.54, kit: KITS.red,
    stats: { power: 79, swingSpeed: 82, control: 73, speed: 94, stamina: 72, stability: 73 },
  },
  // +4 Tuyển thủ Việt Nam
  nguyentienminh: {
    id: 'nguyentienminh',
    name: 'Nguyễn Tiến Minh',
    country: 'VN',
    group: 'Phòng thủ – Phản công',
    style: 'Huyền thoại bền bỉ Việt Nam',
    desc: 'Lối chơi lì lợm, điều cầu bền sức đầy kinh nghiệm',
    speed: 5.40, react: 0.165, sigma: 0.19,
    smash: 0.36, drive: 0.36, netCross: 0.32, drop: 0.42,
    jump: false, leave: 0.91, err: 0.032, staminaDrain: 0.72, height: 0.96,
    feint: 0.22, counter: 0.52, crossBias: 0.54, kit: KITS.red,
    stats: { power: 73, swingSpeed: 76, control: 81, speed: 80, stamina: 89, stability: 80 },
  },
  nguyenthuylinh: {
    id: 'nguyenthuylinh',
    name: 'Nguyễn Thùy Linh',
    country: 'VN',
    group: 'Kiểm soát / Điều tiết',
    style: 'Hoa khôi kỹ thuật Việt Nam',
    desc: 'Bỏ nhỏ & kéo lưới mềm mại, phông cầu sát vạch',
    speed: 5.38, react: 0.16, sigma: 0.17,
    smash: 0.34, drive: 0.38, netCross: 0.44, drop: 0.46,
    jump: false, leave: 0.91, err: 0.034, staminaDrain: 0.88, height: 0.94,
    feint: 0.30, counter: 0.42, crossBias: 0.58, kit: KITS.red,
    stats: { power: 73, swingSpeed: 80, control: 87, speed: 79, stamina: 79, stability: 82 },
  },
  leducphat: {
    id: 'leducphat',
    name: 'Lê Đức Phát',
    country: 'VN',
    group: 'Tấn công / Áp đặt',
    style: 'Chiến binh tấn công Việt Nam',
    desc: 'Thể hình lý tưởng, smash bùng nổ & dũng mãnh',
    speed: 5.42, react: 0.17, sigma: 0.22,
    smash: 0.56, drive: 0.36, netCross: 0.24, drop: 0.30,
    jump: true, leave: 0.87, err: 0.048, staminaDrain: 0.90, height: 1.04,
    feint: 0.16, counter: 0.30, crossBias: 0.58, kit: KITS.red,
    stats: { power: 88, swingSpeed: 76, control: 74, speed: 81, stamina: 79, stability: 82 },
  },
  nguyenhaidang: {
    id: 'nguyenhaidang',
    name: 'Nguyễn Hải Đăng',
    country: 'VN',
    group: 'Tốc độ & Tạt/Lưới',
    style: 'Ngôi sao tốc độ Việt Nam',
    desc: 'Bứt tốc nhanh, phản tạt năng nổ & bền sức',
    speed: 5.56, react: 0.155, sigma: 0.21,
    smash: 0.40, drive: 0.48, netCross: 0.34, drop: 0.36,
    jump: true, leave: 0.88, err: 0.045, staminaDrain: 0.86, height: 0.97,
    feint: 0.24, counter: 0.44, crossBias: 0.56, kit: KITS.red,
    stats: { power: 74, swingSpeed: 81, control: 81, speed: 85, stamina: 81, stability: 79 },
  },
};

export const BOT_LIST = Object.values(BOT_ROSTER);
export const OPPONENTS = {
  beginner: BOT_ROSTER.momota,
  easy: BOT_ROSTER.ctc,
  normal: BOT_ROSTER.momota,
  hard: BOT_ROSTER.axelsen,
};

export class AIController3D {
  constructor(player, level = 'easy', botId = 'lindan') {
    this.p = player;
    this.level = 'easy';
    this.botId = 'lindan';
    this.setConfig(level, botId);
    this.reset();
  }

  setLevel(level) {
    this.setConfig(level, this.botId);
  }

  setConfig(level = 'easy', botId = 'lindan', opts = {}) {
    this.level = DIFF_TIERS[level] ? level : 'easy';
    this.botId = BOT_ROSTER[botId] ? botId : 'lindan';
    this.tier = DIFF_TIERS[this.level];
    this.bot = BOT_ROSTER[this.botId];
    this.mods = opts.mods || null;
    if (opts.applyToPlayer !== false) {
      this.p.maxSpeed = (this.mods ? 5.38 * this.mods.speedMul : this.bot.speed) * this.tier.speedMul;
      this.p.heightScale = this.bot.height || 1.0;
      this.p.staminaDrainMul = (this.mods ? this.mods.staminaDrainMul : (this.bot.staminaDrain || 1.0)) * (this.tier.botStaminaMul || 1.0);
    }
  }

  get lv() {
    const fatigue = clamp(1 - this.p.stamina / 100, 0, 0.92);
    const reactFat = this.level === 'hard' ? 0.12 : this.level === 'normal' ? 0.14 : 0.16;
    const sigmaFat = this.level === 'hard' ? 0.24 : this.level === 'normal' ? 0.28 : 0.38;
    const whiffMul = this.level === 'hard' ? 0.34 : this.level === 'normal' ? 0.42 : 0.55;
    const whiffFat = this.level === 'hard' ? 0.055 : this.level === 'normal' ? 0.06 : 0.09;
    const reactMod = this.mods?.swingSpeedMul ? 1 / this.mods.swingSpeedMul : 1;
    const sigmaMod = this.mods?.controlSigma || 0;
    return {
      react: (this.bot.react * (this.tier.reactScale ?? 1) + this.tier.reactAdd) * reactMod + fatigue * reactFat,
      sigma: clamp(this.bot.sigma * (this.tier.sigmaScale ?? 1) + this.tier.sigmaAdd + sigmaMod * 0.65 + fatigue * sigmaFat, 0.06, 0.95),
      leave: clamp(this.bot.leave * this.tier.leaveMul, 0.15, 0.96),
      smash: clamp(this.bot.smash * this.tier.smashMul, 0.08, 0.85),
      jump: this.bot.jump && this.level !== 'beginner' && fatigue < 0.55,
      whiff: clamp(this.tier.errChance * whiffMul + fatigue * whiffFat, 0, 0.32),
    };
  }

  reset() {
    this.plan = null;
    this.react = 0;
    this.needPlan = false;
    this.swung = false;
    this.jumped = false;
    this.stretched = false;
  }

  get baseX() { return 0; }
  get baseZ() { return (this.p.side === 0 ? 1 : -1) * (this.tier.baseZ || 3.85); }

  /** Tính vị trí hỗ trợ di chuyển chiến thuật (KHÔNG vội lùi giữa sân khi đối thủ có thể kéo lưới/bỏ nhỏ). */
  getTacticalAssistTarget(game) {
    const p = this.p;
    const opp = game.other(p);
    const zSign = p.side === 0 ? 1 : -1;
    const lastT = game.lastHitAt || 0;
    // Vừa đánh xong 0.18s: giữ thăng bằng ngắn trước khi bước hồi vị
    if (game.lastHitter === p && game.time - lastT < 0.18) {
      return { x: p.x, z: p.z, hold: true };
    }
    const oppNet = Math.abs(opp.z);
    const hasPath = !!(game.path && Number.isFinite(game.path.landZ));
    const oppLandZ = hasPath ? Math.abs(game.path.landZ) : oppNet;
    const oppLandX = hasPath ? game.path.landX : opp.x;
    const isNetShot = ['drop', 'net', 'netCross', 'serveShort'].includes(game.lastShot);
    const isAttackShot = ['smash', 'kill', 'drive', 'push'].includes(game.lastShot);
    const isNetThreat = isNetShot || oppLandZ < 2.45 || oppNet < 2.35;

    let absZ = 3.25;
    let x = clamp(oppLandX * 0.30, -0.82, 0.82);
    if (isNetThreat) {
      // Đối thủ có thể bỏ nhỏ hoặc kéo lưới -> giữ vị trí trước-giữa sân, KHÔNG lùi sâu!
      absZ = clamp(1.92 + Math.max(0, oppLandZ - 1.2) * 0.25, 1.90, 2.38);
      x = clamp(oppLandX * 0.42, -1.05, 1.05);
    } else if (isAttackShot) {
      // Theo đà tấn công: đứng rình cầu trả ngang/bổng quanh 2.65m
      absZ = 2.65;
      x = clamp(oppLandX * 0.34, -0.85, 0.85);
    } else if (oppLandZ >= 4.4) {
      // Đối thủ bị ép về cuối sân -> hạ thế thủ phòng ngự sâu hơn
      absZ = 3.55;
      x = clamp(oppLandX * 0.28, -0.78, 0.78);
    }
    return { x, z: zSign * absZ, hold: false };
  }

  getBasePos(game) {
    if (!this.tier.dynamicBase) return { x: this.baseX, z: this.baseZ };
    const opp = game.other(this.p);
    const oppNet = Math.abs(opp.z);
    const netExchange = game.lastShot === 'drop' || game.lastShot === 'net' || game.lastShot === 'netCross' || game.lastShot === 'serveShort';
    const liftedHigh = game.lastHitter === this.p && ['clear', 'lift', 'serveHigh'].includes(game.lastShot);
    let absZ = this.tier.baseZ || 3.48;
    if (liftedHigh) absZ = this.level === 'hard' ? 3.72 : 3.68;
    else if (this.level === 'hard') absZ = netExchange ? 2.65 : oppNet < 2.8 ? 2.88 : 3.25;
    else absZ = netExchange ? 2.95 : oppNet < 2.8 ? 3.15 : 3.48;
    const x = clamp(opp.x * (liftedHigh ? 0.14 : (this.level === 'hard' ? 0.28 : 0.18)), -0.65, 0.65);
    return { x, z: (this.p.side === 0 ? 1 : -1) * absZ };
  }

  onHit(byMe, game = null) {
    this.plan = null;
    this.swung = false;
    this.jumped = false;
    this.stretched = false;
    if (byMe) {
      this.needPlan = false;
      this.react = 0.14;
    } else {
      this.needPlan = true;
      let r = this.lv.react * (0.78 + Math.random() * 0.44);
      const isShortIncoming = !!(
        game && (
          ['drop', 'net', 'netCross', 'serveShort'].includes(game.lastShot) ||
          (game.path && Math.abs(game.path.landZ) < 2.95)
        )
      );
      const isSmashIncoming = !!(game && ['smash', 'kill', 'drive'].includes(game.lastShot));
      if (isShortIncoming) r *= this.tier.shortReactMul ?? 1.0;
      else if (isSmashIncoming) {
        r *= (this.tier.smashReactMul ?? 0.5) * (1 - (this.bot.counter || 0.25) * 0.20);
        const cap = this.level === 'hard' ? 0.095 : this.level === 'normal' ? 0.215 : this.level === 'easy' ? 0.26 : 0.36;
        r = Math.min(r, cap);
      }
      // Bị lỡ nhịp / đổi hướng đột ngột (wrong-footing) -> trễ phản xạ tự nhiên như người thật
      const path = game && game.path;
      const reverseX = !!(path && Number.isFinite(path.landX) && (path.landX - this.p.x) * this.p.vx < -0.5);
      const reverseZ = !!(isShortIncoming && this.p.vz * this.p.dirZ < -0.6);
      if (reverseX || reverseZ) {
        const accMul = this.mods?.accelMul || 1.0;
        r += (isSmashIncoming ? 0.055 : 0.075) / accMul;
      }
      // Phản ứng với Trick Shot (giả động tác / đánh 2 nhịp chuẩn ShopVNB)
      const trk = game && game.lastTrick;
      if (trk && trk.side !== this.p.side && Math.abs((game.time || 0) - (trk.at || 0)) < 0.15) {
        if (trk.readByOpp) {
          r *= 0.82; // Lạm dụng 3+ lần liên tiếp -> bị đối thủ bắt bài!
          this.feintFreeze = 0;
        } else {
          const dMul = this.level === 'hard' ? 0.78 : this.level === 'normal' ? 0.92 : 1.05;
          const add = (trk.deception || 0.22) * dMul;
          r += add;
          this.feintFreeze = Math.min(0.24, add * 0.58);
        }
      } else {
        this.feintFreeze = 0;
      }
      this.react = r;
    }
  }

  onReplan() {
    if (!this.swung) {
      this.plan = null;
      this.needPlan = true;
      this.react = Math.min(this.react, 0.08);
    }
  }

  makePlan(game, assistMode = false) {
    const p = this.p;
    const path = game.path;
    if (!path || !path.pts || !path.pts.length) return null;

    if (path.netY !== null && path.netY < PH.NET_H_CENTER - 0.01) {
      return { leave: true };
    }

    const out = Math.abs(path.landX) > PH.SINGLES_HALF_W + 0.04 || Math.abs(path.landZ) > PH.HALF_L + 0.04;
    if (out) {
      const mX = Math.max(0, Math.abs(path.landX) - PH.SINGLES_HALF_W);
      const mZ = Math.max(0, Math.abs(path.landZ) - PH.HALF_L);
      const margin = Math.max(mX, mZ);
      if (assistMode) {
        if (margin > 0.34) return { leave: true };
      } else {
        const certain = clamp(margin / 0.5, 0, 1);
        if (Math.random() < this.lv.leave * (0.35 + 0.65 * certain)) return { leave: true };
      }
    }

    const now = game.time;
    const hs = p.heightScale || 1;
    const maxOver = (assistMode || this.lv.jump ? 3.0 : 2.55) * hs;
    const effSpeed = p.maxSpeed * (0.68 + 0.32 * (p.stamina / 100));
    const isShortPath = Math.abs(path.landZ) < 3.05 || ['drop', 'net', 'netCross', 'serveShort'].includes(game.lastShot);
    const isSmashPath = ['smash', 'kill', 'drive'].includes(game.lastShot);
    const minY = isSmashPath ? Math.min(assistMode ? 0.16 : (this.tier.minPlanY ?? 0.28), 0.16) : (assistMode ? 0.16 : (this.tier.minPlanY ?? 0.28));
    const minTl = isSmashPath
      ? (assistMode ? 0.02 : (this.level === 'hard' ? 0.025 : this.level === 'normal' ? 0.035 : 0.05))
      : (assistMode ? 0.04 : (this.level === 'hard' ? 0.08 : this.level === 'normal' ? 0.08 : 0.11));
    const shortReachZ = assistMode ? 0.84 : (this.tier.shortReachZ ?? 0.72);
    const baseLunge = assistMode ? 0.14 : (this.level === 'hard' ? 0.09 : this.level === 'normal' ? 0.12 : 0);
    const lungeAdv = isSmashPath ? Math.max(baseLunge, this.tier.smashLungeAdv || 0) : baseLunge;
    const cands = [];

    for (let i = 0; i < path.pts.length; i++) {
      const pt = path.pts[i];
      const tAbs = path.t0 + pt.t;
      const tl = tAbs - now;
      if (tl < minTl || !p.ownSide(pt.z) || pt.y < minY) continue;

      let fam, reachZ, jump = false;
      if (pt.y > 1.98 && pt.y < maxOver) {
        fam = 'over';
        reachZ = 0.26;
        jump = pt.y > 2.52 * hs;
      } else if (pt.y >= 1.08 && pt.y <= 1.98) {
        fam = 'side';
        reachZ = isSmashPath ? 0.42 : (Math.abs(pt.z) < 2.95 ? shortReachZ * 0.78 : 0.55);
      } else if (pt.y < 1.08) {
        fam = 'under';
        reachZ = isSmashPath ? 0.52 : shortReachZ;
      } else continue;

      const reachX = isSmashPath
        ? 0.38
        : (fam === 'side' ? 0.5 : (assistMode ? 0.32 : (isShortPath && this.level === 'hard' ? 0.34 : 0.28)));
      const sideSign = pt.x >= p.x ? 1 : -1;
      const bx = clamp(pt.x - sideSign * reachX, p.minX, p.maxX);
      const bz = clamp(pt.z - p.dirZ * reachZ, p.minZ, p.maxZ);
      const dist = Math.hypot(bx - p.x, bz - p.z);
      const need = Math.max(0, dist - lungeAdv) / effSpeed + (assistMode ? 0.04 : (isSmashPath ? 0.035 : (isShortPath && this.level === 'hard' ? 0.06 : 0.08)));
      if (need > tl) continue;

      let score = fam === 'over' ? 3 : fam === 'side' ? 2 : 1;
      if (pt.vy < 0) score += 0.5;
      if (isSmashPath) {
        if (pt.y >= 0.35 && pt.y <= 1.35) score += 1.4;
        // Ưu tiên điểm rơi có đủ thời gian chạy tới thay vì chớm qua lưới quá xa
        score += Math.min(0.9, (tl - need) * 2.2) - dist * 0.85;
      }
      if (assistMode && isShortPath) score += pt.y * 1.25;
      else if (isShortPath && (this.level === 'hard' || this.level === 'normal')) score += pt.y * 1.45;
      if (!assistMode && Math.abs(pt.z) < 2.2 && this.bot.id === 'axelsen') score += 0.45;
      score -= Math.abs(pt.x) * 0.04;
      cands.push({ tHit: tAbs, bx, bz, fam, x: pt.x, y: pt.y, z: pt.z, jump, dist, score });
    }

    let c;
    if (!cands.length) {
      let last = path.pts[path.pts.length - 1];
      const fallbackMinY = isSmashPath ? 0.30 : 0.14;
      let foundFallback = false;
      for (let i = path.pts.length - 1; i >= 0; i--) {
        const pt = path.pts[i];
        if (p.ownSide(pt.z) && pt.y >= fallbackMinY) { last = pt; foundFallback = true; break; }
      }
      if (!foundFallback && isSmashPath) {
        for (let i = path.pts.length - 1; i >= 0; i--) {
          const pt = path.pts[i];
          if (p.ownSide(pt.z) && pt.y >= 0.14) { last = pt; break; }
        }
      }
      const sideSign = Math.sign(last.x - p.x) || 1;
      const fbReachX = isSmashPath ? 0.32 : 0.22;
      const bx = clamp(last.x - sideSign * fbReachX, p.minX, p.maxX);
      const bz = clamp(last.z - p.dirZ * (isSmashPath ? 0.45 : shortReachZ), p.minZ, p.maxZ);
      c = {
        tHit: isSmashPath ? (path.t0 + last.t) : (path.t0 + last.t - 0.03),
        bx, bz,
        fam: last.y >= 1.08 ? 'side' : 'under',
        x: last.x,
        y: Math.max(0.18, last.y),
        z: last.z,
        jump: false,
        dist: Math.hypot(bx - p.x, bz - p.z),
      };
    } else {
      cands.sort((a, b) => b.score - a.score || a.tHit - b.tHit);
      c = cands[0];
    }

    c.isShort = isShortPath || Math.abs(c.z) < 2.95;
    c.isSmashDef = isSmashPath;
    if (!assistMode) {
      this.stretched = c.dist > (this.tier.stretchedDist ?? 2.35);
    }
    c.lead = c.isSmashDef
      ? (this.level === 'hard' ? 0.118 : this.level === 'normal' ? 0.115 : 0.135)
      : c.isShort
        ? (this.level === 'hard' ? 0.135 : this.level === 'normal' ? 0.15 : 0.18)
        : 0.18;

    // Lỗi tự nhiên chỉ áp dụng cho bot AI — hỗ trợ người chơi tuyệt đối không cố tình lệch mục tiêu
    if (!assistMode) {
      const whiffRate = (this.lv.whiff + (this.stretched ? (this.tier.stretchedWhiff ?? 0.06) : 0))
        * (c.isShort ? (this.tier.shortWhiffMul ?? 1.0) : 1.0);
      if (Math.random() < whiffRate) {
        const off = this.level === 'hard' ? (0.38 + Math.random() * 0.25)
          : this.level === 'normal' ? (0.52 + Math.random() * 0.32)
            : (0.75 + Math.random() * 0.5);
        c.bx = clamp(c.bx + (Math.random() < 0.5 ? -1 : 1) * off, p.minX, p.maxX);
      }
    }
    return c;
  }

  chooseIntent(game) {
    const p = this.p;
    const opp = game.other(p);
    const c = this.plan || { fam: 'side', x: p.x, y: 1.0, z: p.z, isShort: false };
    const bot = this.bot;
    const fatigue = clamp(1 - p.stamina / 100, 0, 0.92);
    const oppNet = Math.abs(opp.z);
    const myNet = Math.abs(c.z);
    const r = Math.random();
    const isShort = !!(c.isShort || myNet < 2.9);
    const lowScoop = (c.y ?? 1.0) < 0.78;

    // Khi đuối sức hoặc chạy với: bot có thể trả cầu lỏng giữa sân cho người chơi đập
    const weakChance = this.level === 'hard'
      ? (fatigue > 0.45 && this.stretched ? clamp((fatigue - 0.38) * 0.36 + 0.14, 0.16, 0.30) : this.stretched ? 0.12 : fatigue > 0.55 ? 0.10 : 0.025)
      : this.level === 'normal'
        ? this.tier.errChance * 0.45 + (fatigue > 0.42 ? fatigue * 0.22 : 0) + (this.stretched ? 0.11 : 0)
        : this.tier.errChance * 0.65 + (fatigue > 0.35 ? fatigue * 0.32 : 0) + (this.stretched ? 0.18 : 0);
    if (r < weakChance) return 'high';

    const oppSmashed = game.lastShot === 'smash' || game.lastShot === 'kill';
    if (oppSmashed && (c.y ?? 1.0) < 1.35) {
      if (Math.random() < (bot.counter || 0.25)) return 'drive';
      return Math.random() < 0.58 ? 'high' : 'soft';
    }
    if (oppSmashed && Math.random() < (bot.counter || 0.25)) {
      return Math.random() < 0.58 ? 'drive' : 'soft';
    }

    if (isShort) {
      if ((c.y ?? 1.0) > PH.NET_H + 0.14 && myNet < 2.15 && (this.level === 'hard' || this.level === 'normal')) {
        if (Math.random() < (this.level === 'hard' ? 0.78 : 0.55)) return 'attack';
      }
      if (lowScoop && (this.stretched || fatigue > 0.45) && Math.random() < (this.tier.smartLowLift ?? 0)) {
        return 'high';
      }
      if (myNet < 2.65) {
        if (oppNet < 2.2 && Math.random() < (this.level === 'hard' ? 0.58 : 0.42)) return 'high';
        if (Math.random() < bot.netCross * (1 - fatigue * 0.25)) return 'netCross';
        return Math.random() < 0.62 ? 'soft' : 'high';
      }
    }

    if (c.fam === 'over') {
      let sm = this.lv.smash * (myNet < 4.9 ? 1.25 : 0.72) * (1 - fatigue * 0.4);
      if ((this.level === 'hard' || this.level === 'normal') && myNet > 5.35 && (c.y ?? 2.1) < 2.18 && !c.jump) {
        sm *= 0.45;
      }
      if (Math.random() < sm) return 'attack';
      if (oppNet < 2.7) return 'high';
      if (oppNet > 5.0) return Math.random() < 0.7 ? 'soft' : 'high';
      return Math.random() < 0.48 ? 'soft' : 'high';
    }

    if (c.fam === 'side') {
      if (Math.random() < bot.drive * (1 - fatigue * 0.25)) return 'drive';
      if (Math.random() < 0.32 * this.tier.smashMul) return 'attack';
      return Math.random() < 0.58 ? 'high' : 'soft';
    }

    // Gần lưới: Tai Tzu Ying / Momota / Zheng Siwei rất thích KÉO LƯỚI!
    if (myNet < 2.5) {
      if (Math.random() < bot.netCross * (1 - fatigue * 0.25)) return 'netCross';
      return Math.random() < 0.52 ? 'soft' : 'high';
    }
    return Math.random() < 0.75 ? 'high' : 'soft';
  }

  chooseTarget(game, key) {
    const p = this.p;
    const opp = game.other(p);
    const bot = this.bot;
    const fatigue = clamp(1 - p.stamina / 100, 0, 0.92);
    const tzSign = opp.side === 0 ? 1 : -1;

    const wantCross = Math.random() < (bot.crossBias || 0.55);
    const openSideX = wantCross
      ? (p.x >= 0 ? -1 : 1)
      : (opp.x > 0.35 ? -1 : opp.x < -0.35 ? 1 : (Math.random() < 0.5 ? -1 : 1));
    // Đánh giả đổi hướng ở giây cuối (Lin Dan, Tai Tzu Ying)
    const feintFlip = Math.random() < (bot.feint || 0) * (1 - fatigue * 0.5) ? -1 : 1;
    const dirX = openSideX * feintFlip;

    let tx = clamp(dirX * (1.05 + Math.random() * 1.15), -2.3, 2.3);
    let tz;

    // Lỗi tự đánh hỏng được giảm sâu ở pha cầu ngắn với Vừa/Khó (vẫn tăng khi đuối sức)
    const isShortReturn = key === 'net' || key === 'netCross' || key === 'drop' || !!(this.plan && this.plan.isShort);
    const baseErr = this.tier.errChance + bot.err * (this.tier.errScale ?? 1.0);
    const fatErr = fatigue > 0.45 ? (fatigue - 0.42) * (this.tier.fatigueErrMul ?? 0.22) : 0;
    const strErr = this.stretched ? (this.tier.stretchedErr ?? 0.10) : 0;
    const forceErrChance = (baseErr + fatErr + strErr) * (isShortReturn ? (this.tier.shortErrMul ?? 1.0) : 1.0);
    const willErr = Math.random() < forceErrChance;

    const safeNet = this.level === 'hard' || this.level === 'normal';
    if (key === 'netCross') {
      const maxX = safeNet ? 2.15 : 2.35;
      tx = clamp((p.x >= 0 ? -1 : 1) * (1.55 + Math.random() * 0.6), -maxX, maxX);
      tz = tzSign * (safeNet ? (0.76 + Math.random() * 0.49) : (0.58 + Math.random() * 0.65));
    } else if (key === 'clear' || key === 'lift') {
      // Nếu đuối sức: bóng dễ rơi lửng giữa sân cho người chơi đập (Khó cũng hở khi mệt/chạy với)
      const shortTired = this.level === 'hard'
        ? ((fatigue > 0.45 || this.stretched) && Math.random() < (fatigue > 0.45 && this.stretched ? 0.34 : 0.22))
        : (fatigue > 0.4 || this.stretched || this.level === 'beginner') && Math.random() < 0.45;
      tz = tzSign * (shortTired ? (3.6 + Math.random() * 1.1) : (this.level === 'hard' ? (5.55 + Math.random() * 0.7) : (5.35 + Math.random() * 0.9)));
    } else if (key === 'smash') {
      if (this.level === 'hard') {
        tz = tzSign * (2.5 + Math.random() * 2.3);
        tx = clamp(dirX * (1.1 + Math.random() * 1.05), -2.15, 2.15);
      } else if (this.level === 'normal') {
        tz = tzSign * (2.6 + Math.random() * 2.0);
        tx = clamp(dirX * (1.1 + Math.random() * 1.05), -2.15, 2.15);
      } else {
        tz = tzSign * (2.6 + Math.random() * 1.9);
        tx = clamp(dirX * (1.2 + Math.random() * 0.95), -2.2, 2.2);
      }
    } else if (key === 'kill') {
      tz = tzSign * (1.9 + Math.random() * 1.35);
    } else if (key === 'drive' || key === 'push') {
      tz = tzSign * (3.9 + Math.random() * 1.6);
      tx = clamp(dirX * (1.35 + Math.random() * 0.85), -2.25, 2.25);
    } else if (key === 'drop') {
      tz = tzSign * (safeNet ? (1.32 + Math.random() * 0.85) : (1.25 + Math.random() * 0.95));
      if (safeNet) tx = clamp(tx, -2.15, 2.15);
    } else if (key === 'net') {
      tz = tzSign * (safeNet ? (0.80 + Math.random() * 0.55) : (0.65 + Math.random() * 0.72));
      tx = clamp(opp.x * 0.25 + dirX * (0.7 + Math.random() * 0.85), safeNet ? -2.05 : -2.0, safeNet ? 2.05 : 2.0);
    } else {
      tz = tzSign * 4.1;
    }

    if (willErr) {
      if (Math.random() < 0.55) {
        tx = (tx >= 0 ? 1 : -1) * (PH.SINGLES_HALF_W + 0.14 + Math.random() * 0.35);
      } else {
        tz = tzSign * (PH.HALF_L + 0.16 + Math.random() * 0.4);
      }
    }
    return { tx, tz };
  }

  update(dt, game, moveOnly = false) {
    const p = this.p;
    if (game.state !== 'rally') {
      p.moveX = 0;
      p.moveZ = 0;
      return;
    }

    const incomingAssist = moveOnly && game.lastHitter !== p && !!game.path;
    const useAssist = moveOnly && game.lastHitter === p;
    const base = useAssist ? this.getTacticalAssistTarget(game) : this.getBasePos(game);
    let tx = base.x;
    let tz = base.z;

    if (moveOnly) {
      if (incomingAssist) {
        const cap = game.input?.heldSwing ? 0 : 0.035;
        this.react = Math.min(this.react, cap);
        if (this.react > 0) {
          this.react = Math.max(0, this.react - dt);
        }
        if (this.react <= 0 && (!this.plan || this.needPlan || this.plan.tHit < game.time - 0.04)) {
          this.plan = this.makePlan(game, true);
          this.needPlan = false;
        }
      } else {
        this.react = 0;
      }
    } else if (this.react > 0) {
      this.react -= dt;
      // Split-step / bị lừa hướng (feintFreeze) giữ chân ngắn trước khi bung nước rút
      if (this.feintFreeze > 0) {
        this.feintFreeze = Math.max(0, this.feintFreeze - dt);
        p.moveX = 0;
        p.moveZ = 0;
        return;
      }
      if (this.needPlan && this.tier.dynamicBase) {
        tx = p.x;
        tz = p.z;
      }
    } else if (this.needPlan) {
      this.plan = this.makePlan(game, false);
      this.needPlan = false;
    }

    if (this.react <= 0 && this.plan && !this.plan.leave && (!moveOnly || incomingAssist)) {
      tx = this.plan.bx;
      tz = this.plan.bz;
      const tl = this.plan.tHit - game.time;
      if (!moveOnly) {
        if (this.lv.jump && this.plan.jump && !this.jumped && tl < 0.34) {
          p.wantJump = true;
          this.jumped = true;
        }
        if (!this.swung && tl <= this.plan.lead) {
          const hs = p.heightScale || 1;
          const distToBall = Math.hypot(p.x - this.plan.x, p.z - this.plan.z);
          const reachReady = this.plan.isSmashDef
            ? (distToBall <= 1.62 * hs || (tl <= 0.075 && distToBall <= 1.85 * hs))
            : this.plan.isShort
              ? (distToBall <= 1.30 * hs || tl <= 0.105)
              : (distToBall <= 1.75 * hs || tl <= 0.115);
          if (reachReady || (!this.plan.isSmashDef && tl <= 0.05)) {
            const intent = this.chooseIntent(game);
            if (game.requestSwing(p, intent)) this.swung = true;
          }
        }
      }
    }

    const dx = tx - p.x;
    const dz = tz - p.z;
    const d = Math.hypot(dx, dz);
    const deadzone = moveOnly ? (incomingAssist ? 0.12 : 0.15) : 0.08;
    if (d < deadzone || (useAssist && base.hold)) {
      p.moveX = 0;
      p.moveZ = 0;
    } else {
      const ramp = moveOnly ? (incomingAssist ? 4.2 : 3.4) : 3.0;
      const m = clamp(d * ramp, 0, 1);
      p.moveX = (dx / d) * m;
      p.moveZ = (dz / d) * m;
    }
  }
}
