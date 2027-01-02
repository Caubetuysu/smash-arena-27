'use strict';
import * as THREE from '../../vendor/three/three.module.js';
import { clamp, lerp } from '../physics.js?v=52';

/* ============================================================
   Đạo diễn Camera điện ảnh "Badminton 27" (Smash Arena 27 · v46)
   - Chuyển mượt bằng exponential damping (vị trí, điểm nhìn, FOV)
   - Hỗ trợ đầy đủ: INTRO, CEREMONY, MENU, ENTRANCE, GREETING,
     SERVE, GAMEPLAY, MINI_HAWK, IRS, MATCH_POINT_REPLAY, REPLAY,
     MOP, SHUTTLE, POST_MATCH
   ============================================================ */

const easeOutC = (t) => 1 - Math.pow(1 - t, 3);
const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

export class CameraDirector {
  constructor(camera, camPos = null, camLook = null) {
    this.camera = camera;
    this.camPos = camPos || new THREE.Vector3(0, 9.8, 14.5);
    this.camLook = camLook || new THREE.Vector3(0, 0.22, -0.35);
    this._targetPos = new THREE.Vector3();
    this._targetLook = new THREE.Vector3();
    this.state = 'MENU';
    this._menuTime = 0;
  }

  update(dt, game, ctx = {}) {
    const safeDt = Math.min(0.1, Math.max(0.001, dt || 0.016));
    const localSide = game?.online && game.online.active ? game.online.localSide : 0;
    const zSign = localSide === 0 ? 1 : -1;
    const pLocal = game?.players?.[localSide] || game?.players?.[0] || { x: 0, z: zSign * 3 };
    const aspect = this.camera?.aspect || 1.777;
    const narrowBoost = Math.max(0, 1.62 - aspect) * 18;
    const smashFovBoost = Number.isFinite(ctx.smashFovBoost) ? ctx.smashFovBoost : 0;

    const targetPos = this._targetPos;
    const targetLook = this._targetLook;
    let targetFov = 45;
    let dampRate = 3.6;

    if (ctx.introActive) {
      this.state = 'INTRO';
      const dur = Math.max(0.01, ctx.introDur || 3.1);
      const p = clamp((ctx.introTime || 0) / dur, 0, 1);
      const e = easeInOut(p);
      const ang = lerp(-0.82, 0.0, e);
      const rad = lerp(22.5, 14.5, e);
      targetPos.set(Math.sin(ang) * rad, lerp(14.5, 9.8, e), Math.cos(ang) * rad);
      targetLook.set(0, lerp(1.9, 0.22, e), lerp(-2.2, -0.35, e));
      targetFov = lerp(52, 45, e);
      const glow = easeOutC(clamp((p - 0.08) / 0.72, 0, 1));
      ctx.onIntroStep && ctx.onIntroStep(p, glow);
      if (p >= 1) ctx.onIntroDone && ctx.onIntroDone();
      dampRate = 4.2;
    } else if (ctx.ceremonyActive) {
      this.state = 'CEREMONY';
      const t = ctx.ceremonyTime || 0;
      const e = easeOutC(clamp(t / 1.6, 0, 1));
      const ang = Math.sin(Math.max(0, t - 1.0) * 0.30) * 0.34;
      const rad = lerp(11.4, 5.9, e);
      targetPos.set(Math.sin(ang) * rad, lerp(6.6, 2.25, e), Math.cos(ang) * rad - 0.15);
      targetLook.set(0, 1.68, -0.45);
      targetFov = lerp(45, 40, e);
      dampRate = 3.2;
    } else if (game?.cutscene && game.cutscene.type === 'prematch') {
      const cu = clamp(game.cutscene.t / Math.max(0.01, game.cutscene.dur), 0, 1);
      if (cu < 0.30) {
        this.state = 'ENTRANCE';
        const e = easeInOut(cu / 0.30);
        targetPos.set(lerp(-5.8, -2.85, e), lerp(2.55, 2.15, e), lerp(5.4, 2.65, e));
        targetLook.set(0, lerp(1.25, 1.48, e), lerp(1.2, 0, e));
        targetFov = lerp(42, 37, e);
        dampRate = 3.8;
      } else if (cu < 0.62) {
        this.state = 'GREETING';
        targetPos.set(-2.35, 2.08, 2.25);
        targetLook.set(0, 1.56, 0);
        targetFov = 36;
        dampRate = 4.2;
      } else if (cu < 0.86) {
        this.state = 'GREETING';
        targetPos.set(-2.8, 2.35, 3.6);
        targetLook.set(2.3, 1.72, 0);
        targetFov = 39;
        dampRate = 3.6;
      } else {
        this.state = 'GAMEPLAY';
        targetPos.set(0, 9.8, zSign * 14.5);
        targetLook.set(0, 0.22, -zSign * 0.35);
        targetFov = 45;
        dampRate = 3.4;
      }
    } else if (game?.cutscene && game.cutscene.type === 'postmatch') {
      this.state = 'POST_MATCH';
      const cu = clamp(game.cutscene.t / Math.max(0.01, game.cutscene.dur), 0, 1);
      if (cu < 0.30) {
        const w = game.players[game.cutscene.winnerSide ?? 0] || game.players[0];
        targetPos.set(w.x * 0.4 + 2.8, 3.1, w.z + 4.4 * zSign);
        targetLook.set(w.x, 1.25, w.z);
        targetFov = 38;
      } else {
        const orb = (cu - 0.30) * 0.85;
        targetPos.set(3.55 - Math.cos(orb) * 3.4, 2.15, Math.sin(orb) * 2.8 + 2.2);
        targetLook.set(3.55, 1.25, 0);
        targetFov = 36;
      }
      dampRate = 3.5;
    } else if (game?.cutscene && game.cutscene.type === 'mop') {
      this.state = 'MOP';
      const zz = Number.isFinite(game.cutscene.zoneZ) ? game.cutscene.zoneZ : 1.6;
      const zx = Number.isFinite(game.cutscene.zoneX) ? game.cutscene.zoneX : 0;
      targetPos.set(-5.6, 3.1, zz + 4.8);
      targetLook.set(zx * 0.35, 0.75, zz);
      targetFov = 39;
    } else if (game?.cutscene && game.cutscene.type === 'shuttle') {
      this.state = 'SHUTTLE';
      const srv = game.players[game.cutscene.serverSide] || game.server || game.players[0];
      targetPos.set(-4.9, 2.7, srv.z + 3.6 * zSign);
      targetLook.set((srv.x - 3.95) * 0.45, 1.25, (srv.z + 0.95) * 0.5);
      targetFov = 38;
    } else if (game?.irsActive && game?.lastCall) {
      this.state = 'IRS';
      const c = game.lastCall;
      const sx = Math.sign(c.x || 1) * 1.4;
      const sz = c.z + (c.z < 0 ? 1.8 : -1.8);
      targetPos.set(c.x + sx, 1.35, sz);
      targetLook.set(c.x, 0.05, c.z);
      targetFov = 31;
      dampRate = 5.6;
    } else if (game?.replaying) {
      const rf = game.getReplayFrame ? game.getReplayFrame() : null;
      const hl = game.replayHighlight;
      const isMP = !!(game.replayClip && game.replayClip.isMatchPoint);
      const fx = rf ? clamp(rf.sx * 0.45, -2.0, 2.0) : 0;
      const fy = rf ? clamp(rf.sy * 0.45 + 0.55, 0.85, 2.2) : 1.05;
      const fz = rf ? clamp(rf.sz * 0.35, -2.8, 2.8) : 0;
      if (isMP) {
        this.state = 'MATCH_POINT_REPLAY';
        const winSide = game.replayClip.winnerSide ?? 0;
        const sideSign = winSide === 0 ? -1 : 1;
        const sway = Math.sin((game.replayTime || 0) * 0.42) * 0.9;
        targetPos.set(sideSign * 8.4, 2.05, fz * 0.45 + sway);
        targetLook.set(fx, fy, fz);
        targetFov = 36;
        dampRate = 4.6;
      } else {
        this.state = 'REPLAY';
        const ang = (game.replayTime || 0) * (hl ? 0.52 : 0.65) + (hl ? 0.55 : 0);
        const radius = hl ? 8.8 : 9.8;
        targetPos.set(Math.sin(ang) * radius + fx * 0.4, hl ? 4.4 : 5.2, Math.cos(ang) * radius * zSign + fz * 0.3);
        targetLook.set(fx, fy, fz);
        targetFov = hl ? 38 : 41;
        dampRate = 4.0;
      }
    } else if (game?.fx?.miniHawk && game.state === 'point') {
      this.state = 'MINI_HAWK';
      const mh = game.fx.miniHawk;
      const sideSign = mh.x >= 0 ? 1 : -1;
      const zOff = mh.z >= 0 ? -2.3 : 2.3;
      targetPos.set(mh.x + sideSign * 2.1, 2.65, mh.z + zOff);
      targetLook.set(mh.x, 0.08, mh.z);
      targetFov = 35;
      dampRate = 4.8;
    } else if (game?.demo) {
      this.state = 'MENU';
      this._menuTime += safeDt;
      const ang = Math.sin(this._menuTime * 0.16) * 0.48;
      const rad = 16.5;
      targetPos.set(Math.sin(ang) * rad, 8.6 + Math.sin(this._menuTime * 0.11) * 0.55, Math.cos(ang) * rad);
      targetLook.set(0, 0.75, 0);
      targetFov = clamp(46 + narrowBoost * 0.65, 46, 56);
      dampRate = 1.65;
    } else if (game?.state === 'serve' && !game.online?.active && !game.training?.active) {
      this.state = 'SERVE';
      const srv = game.server || pLocal;
      const camMode = game.settings?.camera || 'broadcast';
      if (camMode === 'side') {
        targetPos.set(-13.6, 5.4, srv.z * 0.25);
        targetLook.set(0, 0.9, -zSign * 0.6);
        targetFov = clamp(39.5 + narrowBoost * 0.7, 38, 52);
      } else {
        const baseY = camMode === 'action' ? 8.2 : 9.8;
        const baseZ = camMode === 'action' ? 13.2 : 14.5;
        targetPos.set(srv.x * 0.42, baseY - 1.2, zSign * (baseZ - 1.1));
        targetLook.set(srv.x * 0.18, 0.58, -zSign * 1.45);
        targetFov = clamp((camMode === 'action' ? 47 : 45) - 3.5 + narrowBoost, 40, 56);
      }
      dampRate = 3.2;
    } else {
      this.state = 'GAMEPLAY';
      const camMode = game?.settings?.camera || 'broadcast';
      if (camMode === 'action') {
        targetPos.set(pLocal.x * 0.28, 8.2, zSign * 13.2);
        targetLook.set(pLocal.x * 0.14, 0.28, -zSign * 0.55);
        targetFov = clamp(47 + narrowBoost + smashFovBoost, 46, 62);
      } else if (camMode === 'side') {
        targetPos.set(-15.2, 6.4, 0.6);
        targetLook.set(0, 0.9, 0);
        targetFov = clamp(42 + narrowBoost * 0.7 + smashFovBoost * 0.6, 41, 56);
      } else {
        targetPos.set(pLocal.x * 0.24, 9.8, zSign * 14.5);
        targetLook.set(pLocal.x * 0.11, 0.22, -zSign * 0.35);
        targetFov = clamp(45 + narrowBoost + smashFovBoost, 44, 60);
      }
      dampRate = 4.2;
    }

    const k = 1 - Math.exp(-safeDt * dampRate);
    this.camPos.lerp(targetPos, k);
    this.camLook.lerp(targetLook, k);

    const fx = game?.fx;
    const sh = fx?.shake || 0;
    const shX = fx?.shakeX || 0;
    const shZ = fx?.shakeZ || 0;
    const ox = (sh ? (Math.random() - 0.5) * sh * 0.14 : 0) + shX * 0.12;
    const oy = sh ? (Math.random() - 0.5) * sh * 0.12 : 0;
    const oz = shZ * 0.12;

    this.camera.position.set(this.camPos.x + ox, this.camPos.y + oy, this.camPos.z + oz);
    this.camera.lookAt(this.camLook);
    if (Math.abs(this.camera.fov - targetFov) > 0.08) {
      this.camera.fov = lerp(this.camera.fov, targetFov, k);
      if (typeof this.camera.updateProjectionMatrix === 'function') {
        this.camera.updateProjectionMatrix();
      }
    }
    return this.state;
  }
}
