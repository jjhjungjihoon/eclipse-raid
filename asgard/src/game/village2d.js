// ⚔️ Eclipse Raid — Midgard town plaza (2D quarter-view painted map + 2.5D depth layers)
import { SPRITES, drawChar } from './sprites.js';
import {
  clamp, lerp, radialGlow, groundEllipse, contactShadow, AmbientParticles, outlinedText, roundRect, rand,
} from './fx.js';

export const VILLAGE_W = 1344;
export const VILLAGE_H = 756;
export const PLAYER_SCALE = 0.5; // 220px char -> 110 design px

// Interactive NPC zones on the painted plaza (design coordinates)
export const HOTSPOTS = [
  { id: 'forge', icon: '🔨', name: '대장간', desc: '제작 · 강화 +5', x: 322, y: 404, r: 80, markX: 318, markY: 250 },
  { id: 'shop', icon: '🧪', name: '잡화상점', desc: '포션 · 부활 깃털', x: 1108, y: 470, r: 84, markX: 1108, markY: 292 },
  { id: 'wardrobe', icon: '👗', name: '옷장', desc: '스킨 · 오라 · 날개', x: 845, y: 244, r: 68, markX: 845, markY: 132 },
  { id: 'portal', icon: '🌀', name: '차원문', desc: '원정 출격 · 파티 코드', x: 682, y: 514, r: 86, markX: 683, markY: 292 },
];

// Walkable floor zones (union of ellipses & rects in design coordinates)
const ZONES = [
  { type: 'ellipse', x: 680, y: 492, rx: 252, ry: 182 },
  { type: 'rect', x0: 515, y0: 268, x1: 900, y1: 400 },
  { type: 'rect', x0: 788, y0: 208, x1: 892, y1: 320 },
  { type: 'ellipse', x: 340, y: 452, rx: 104, ry: 78 },
  { type: 'rect', x0: 360, y0: 420, x1: 500, y1: 530 },
  { type: 'ellipse', x: 1084, y: 500, rx: 116, ry: 72 },
  { type: 'rect', x0: 880, y0: 425, x1: 1090, y1: 545 },
  { type: 'ellipse', x: 700, y: 646, rx: 116, ry: 56 },
  { type: 'ellipse', x: 432, y: 574, rx: 98, ry: 70 },
  // small cobblestone pads reaching the foreground lamp posts (so you can walk behind them)
  { type: 'ellipse', x: 880, y: 646, rx: 78, ry: 46 },
  { type: 'ellipse', x: 396, y: 646, rx: 54, ry: 42 },
];

export function isWalkable(x, y) {
  if (x < 8 || y < 8 || x > VILLAGE_W - 8 || y > VILLAGE_H - 8) return false;
  for (const z of ZONES) {
    if (z.type === 'ellipse') {
      const dx = (x - z.x) / z.rx, dy = (y - z.y) / z.ry;
      if (dx * dx + dy * dy <= 1) return true;
    } else if (x >= z.x0 && x <= z.x1 && y >= z.y0 && y <= z.y1) return true;
  }
  return false;
}

// Foreground lamp posts (y-sorted so the player passes behind the iron pole / lantern)
const LAMP_PROPS = [
  { x: 263, y: 560, h: 86 },
  { x: 390, y: 682, h: 96 },
  { x: 893, y: 690, h: 98 },
  { x: 927, y: 262, h: 70 },
  { x: 467, y: 214, h: 64 },
];

const LAMP_GLOWS = [
  { x: 263, y: 484, r: 92 }, { x: 390, y: 596, r: 100 }, { x: 893, y: 604, r: 100 },
  { x: 927, y: 196, r: 78 }, { x: 467, y: 152, r: 74 },
];

export class VillageScene {
  constructor() {
    this.time = 0;
    this.player = { x: 600, y: 600, fx: 1, walkPhase: 0, moving: false, bob: 0, speed: 168, dustT: 0 };
    this.tapTarget = null;
    this.cam = { x: VILLAGE_W / 2, y: VILLAGE_H / 2 };
    this.nearest = null;
    this.view = { K: 1, ox: 0, oy: 0, camX: VILLAGE_W / 2, camY: VILLAGE_H / 2, w: 1280, h: 720 };
    this.debugZones = false;
    // wandering townsfolk sprites (drawn y-sorted with the player and props)
    this.villagers = [
      { sheet: 'mage', name: '루나', speed: 52, fx: 1, walkPhase: 0, moving: false, waitT: 0.5, x: 560, y: 330, idx: 0,
        path: [{ x: 560, y: 330 }, { x: 760, y: 330 }, { x: 860, y: 392 }, { x: 700, y: 350 }] },
      { sheet: 'archer', name: '실비아', speed: 58, fx: -1, walkPhase: 0, moving: false, waitT: 1.2, x: 760, y: 600, idx: 0,
        path: [{ x: 760, y: 600 }, { x: 640, y: 628 }, { x: 500, y: 570 }, { x: 640, y: 540 }] },
    ];
    this.embers = new AmbientParticles({ count: 26, color: 'rgba(255,150,70,0.9)', size: [1.2, 2.8], speed: 16, drift: 10, area: { x: 140, y: 200, w: 420, h: 360 } });
    this.dust = new AmbientParticles({ count: 26, color: 'rgba(255,226,170,0.65)', size: [1.0, 2.2], speed: 7, drift: 12, area: { x: 0, y: 150, w: VILLAGE_W, h: 600 }, kind: 'dust' });
    this.footDust = [];
    this.sparkles = [];
  }

  setLook() { /* look is read from profile at draw time */ }

  update(dt, input, profile) {
    const p = this.player;
    this.time += dt;
    const modalOpen = !!input.modalOpen;
    let mx = 0, my = 0;
    if (!modalOpen) {
      if (input.joy && (Math.abs(input.joy.x) + Math.abs(input.joy.y) > 0.12)) {
        mx = input.joy.x; my = input.joy.y;
        this.tapTarget = null;
      } else if (input.keys) {
        mx = (input.keys.right ? 1 : 0) - (input.keys.left ? 1 : 0);
        my = (input.keys.down ? 1 : 0) - (input.keys.up ? 1 : 0);
        if (mx || my) this.tapTarget = null;
      }
      if (this.tapTarget && !(mx || my)) {
        const dx = this.tapTarget.x - p.x, dy = this.tapTarget.y - p.y;
        const d = Math.hypot(dx, dy);
        if (d < 5) this.tapTarget = null;
        else { mx = dx / d; my = dy / d; }
      }
    }
    const mag = Math.hypot(mx, my);
    if (mag > 0.08 && !modalOpen) {
      const n = Math.min(1, mag);
      const step = p.speed * n * dt;
      const ux = mx / (mag || 1), uy = my / (mag || 1);
      let nx = p.x + ux * step, ny = p.y + uy * step;
      if (isWalkable(nx, ny)) { p.x = nx; p.y = ny; }
      else if (isWalkable(nx, p.y)) { p.x = nx; }
      else if (isWalkable(p.x, ny)) { p.y = ny; }
      else if (this.tapTarget) this.tapTarget = null;
      p.moving = true;
      p.walkPhase += dt * 9.4 * n;
      if (Math.abs(ux) > 0.12) p.fx = ux < 0 ? -1 : 1;
      // footstep dust puffs
      p.dustT -= dt;
      if (p.dustT <= 0) {
        p.dustT = 0.26;
        this.footDust.push({ x: p.x + rand(-8, 8), y: p.y + rand(-2, 2), r: rand(5, 9), life: 0, max: 0.5 });
      }
    } else {
      p.moving = false;
      p.walkPhase = lerp(p.walkPhase, Math.round(p.walkPhase / 2) * 2, Math.min(1, dt * 8));
    }

    // wanderers
    for (const v of this.villagers) {
      if (v.waitT > 0) { v.waitT -= dt; v.moving = false; continue; }
      const tgt = v.path[v.idx];
      const dx = tgt.x - v.x, dy = tgt.y - v.y;
      const d = Math.hypot(dx, dy);
      if (d < 4) { v.idx = (v.idx + 1) % v.path.length; v.waitT = rand(0.6, 1.8); v.moving = false; continue; }
      const st = v.speed * dt;
      v.x += dx / d * st; v.y += dy / d * st;
      v.moving = true;
      v.walkPhase += dt * 8.2;
      if (Math.abs(dx) > 2) v.fx = dx < 0 ? -1 : 1;
    }

    // nearest hotspot
    let best = null, bd = 1e9;
    for (const h of HOTSPOTS) {
      const d = Math.hypot(p.x - h.x, p.y - h.y);
      if (d <= h.r && d < bd) { bd = d; best = h; }
    }
    this.nearest = best;

    // camera
    const vw = input.w, vh = input.h;
    const aspect = vw / vh;
    const K = aspect >= 1.2 ? Math.max(vw / VILLAGE_W, vh / VILLAGE_H) : vh / VILLAGE_H;
    const halfW = vw / (2 * K), halfH = vh / (2 * K);
    let tx = p.x + (p.fx > 0 ? 30 : -30), ty = p.y - 14;
    if (halfW * 2 >= VILLAGE_W) tx = VILLAGE_W / 2; else tx = clamp(tx, halfW, VILLAGE_W - halfW);
    if (halfH * 2 >= VILLAGE_H) ty = VILLAGE_H / 2; else ty = clamp(ty, halfH, VILLAGE_H - halfH);
    const snap = !this._camInit;
    this._camInit = true;
    this.cam.x = snap ? tx : lerp(this.cam.x, tx, Math.min(1, dt * 6));
    this.cam.y = snap ? ty : lerp(this.cam.y, ty, Math.min(1, dt * 6));
    this.view = { K, ox: vw / 2 - this.cam.x * K, oy: vh / 2 - this.cam.y * K, camX: this.cam.x, camY: this.cam.y, w: vw, h: vh, halfW, halfH };

    // ambient particles & fx
    this.embers.update(dt); this.dust.update(dt);
    for (let i = this.footDust.length - 1; i >= 0; i--) {
      const d = this.footDust[i]; d.life += dt; d.r += dt * 10; if (d.life >= d.max) this.footDust.splice(i, 1);
    }
    // portal sparkles
    if (Math.random() < dt * 14) {
      const a = rand(Math.PI * 2), rr = rand(0, 62);
      this.sparkles.push({ x: 683 + Math.cos(a) * rr, y: 432 + Math.sin(a) * rr * 0.55, vy: rand(-26, -8), life: 0, max: rand(0.6, 1.3), r: rand(1.2, 2.8) });
    }
    for (let i = this.sparkles.length - 1; i >= 0; i--) {
      const s = this.sparkles[i]; s.life += dt; s.y += s.vy * dt; if (s.life >= s.max) this.sparkles.splice(i, 1);
    }
  }

  // design coordinates -> viewport pixels
  toScreen(dx, dy) {
    const v = this.view;
    return { x: dx * v.K + v.ox, y: dy * v.K + v.oy };
  }
  // viewport pixel -> design coordinates
  fromScreen(sx, sy) {
    const v = this.view;
    return { x: (sx - v.ox) / v.K, y: (sy - v.oy) / v.K };
  }

  // tap-to-move target in design coords (clamped to nearest walkable spot)
  setTapTarget(dx, dy) {
    let tx = clamp(dx, 20, VILLAGE_W - 20), ty = clamp(dy, 20, VILLAGE_H - 20);
    if (!isWalkable(tx, ty)) {
      // find nearest walkable point inside hotspot vicinity or zone by sampling rings
      let found = null, best = 1e9;
      for (let r = 14; r <= 260 && !found; r += 14) {
        for (let k = 0; k < 16; k++) {
          const a = (k / 16) * Math.PI * 2;
          const px = tx + Math.cos(a) * r, py = ty + Math.sin(a) * r;
          if (isWalkable(px, py)) { const d = Math.hypot(px - dx, py - dy); if (d < best) { best = d; found = { x: px, y: py }; } }
        }
      }
      if (!found) return false;
      tx = found.x; ty = found.y;
    }
    this.tapTarget = { x: tx, y: ty };
    return true;
  }

  draw(ctx) {
    const v = this.view;
    const map = SPRITES.bg_village?.img;
    const t = this.time;
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, v.w, v.h); ctx.clip();
    // --- painted map ---
    ctx.save();
    ctx.translate(v.ox, v.oy); ctx.scale(v.K, v.K);
    if (map) ctx.drawImage(map, 0, 0, VILLAGE_W, VILLAGE_H);
    else { ctx.fillStyle = '#1c2233'; ctx.fillRect(0, 0, VILLAGE_W, VILLAGE_H); }

    // --- layered lighting: forge / lanterns / portal ground light ---
    const flick = 0.86 + 0.14 * Math.sin(t * 9.3) * Math.sin(t * 3.1 + 1.2);
    radialGlow(ctx, 245, 266, 190 * (0.94 + 0.06 * flick), 'rgba(255,146,52,0.72)', 0.85 * flick);
    radialGlow(ctx, 245, 300, 95, 'rgba(255,208,120,0.85)', 0.75 * flick);
    for (const l of LAMP_GLOWS) {
      const f = 0.82 + 0.18 * Math.sin(t * 6.2 + l.x * 0.13);
      radialGlow(ctx, l.x, l.y, l.r, 'rgba(255,196,104,0.75)', 0.62 * f);
      // warm pool of light on the ground below the lantern
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(l.x, l.y + 56, 2, l.x, l.y + 56, 74);
      g.addColorStop(0, `rgba(255,168,84,${0.22 * f})`); g.addColorStop(1, 'rgba(255,168,84,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(l.x, l.y + 56, 76, 34, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    // center rune portal: blue halo + ground rune light
    const pulse = 0.82 + 0.18 * Math.sin(t * 3.4);
    radialGlow(ctx, 683, 424, 168 * pulse, 'rgba(60,140,255,0.55)', 0.45);
    radialGlow(ctx, 683, 424, 96 * pulse, 'rgba(130,205,255,0.8)', 0.34);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const gp = ctx.createRadialGradient(682, 498, 8, 682, 498, 160);
    gp.addColorStop(0, `rgba(80,170,255,${0.24 * pulse})`);
    gp.addColorStop(0.55, `rgba(50,120,255,${0.12 * pulse})`);
    gp.addColorStop(1, 'rgba(50,100,255,0)');
    ctx.fillStyle = gp; ctx.beginPath(); ctx.ellipse(682, 498, 164, 82, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // --- hotspot ground rings + floating markers ---
    for (const h of HOTSPOTS) {
      const active = this.nearest && this.nearest.id === h.id;
      const pr = 0.5 + 0.5 * Math.sin(t * 3.6 + h.x);
      groundEllipse(ctx, h.x, h.y + 12, 46 + pr * 5, 20 + pr * 2.4, {
        fill: active ? 'rgba(255,224,138,0.16)' : 'rgba(140,200,255,0.07)',
        stroke: active ? 'rgba(255,224,138,0.95)' : 'rgba(160,214,255,0.5)', lineWidth: active ? 2.6 : 1.8,
        outerGlow: active ? 'rgba(255,210,110,0.8)' : null,
      });
    }

    // --- y-sorted depth list ---
    const depth = [];
    const p = this.player;
    depth.push({ y: p.y, draw: () => this._drawCharacter(ctx, 'player', p) });
    for (const vil of this.villagers) depth.push({ y: vil.y, draw: () => this._drawCharacter(ctx, 'villager', vil) });
    // lamp posts (foreground props that occlude characters behind them)
    for (const l of LAMP_PROPS) depth.push({ y: l.y, draw: () => this._drawLamp(ctx, l, t) });
    // portal front ring: characters standing behind the rune ring (y < 462) are occluded by its bright lower edge
    depth.push({ y: 462, draw: () => this._drawPortalFront(ctx, t) });
    depth.sort((a, b) => a.y - b.y);
    for (const d of depth) d.draw();

    // hotspot markers (float above characters)
    for (const h of HOTSPOTS) {
      const active = this.nearest && this.nearest.id === h.id;
      const bob = Math.sin(t * 2.6 + h.x * 0.07) * 4;
      const mx = h.markX, my = h.markY + bob;
      ctx.save();
      ctx.translate(mx, my);
      if (active) ctx.scale(1.16, 1.16);
      const R = 21;
      ctx.shadowColor = active ? 'rgba(255,214,110,0.95)' : 'rgba(120,190,255,0.65)';
      ctx.shadowBlur = active ? 22 : 12;
      // pin bubble
      const grd = ctx.createLinearGradient(0, -R, 0, R);
      if (active) { grd.addColorStop(0, 'rgba(72,52,20,0.95)'); grd.addColorStop(1, 'rgba(30,22,12,0.95)'); }
      else { grd.addColorStop(0, 'rgba(24,34,58,0.92)'); grd.addColorStop(1, 'rgba(12,18,34,0.92)'); }
      ctx.fillStyle = grd;
      roundRect(ctx, -R, -R, R * 2, R * 2, R * 0.72); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = active ? 2.6 : 1.8;
      ctx.strokeStyle = active ? '#ffe08a' : 'rgba(150,205,255,0.85)';
      roundRect(ctx, -R, -R, R * 2, R * 2, R * 0.72); ctx.stroke();
      // little pointer
      ctx.beginPath(); ctx.moveTo(-7, R - 1); ctx.lineTo(0, R + 11); ctx.lineTo(7, R - 1); ctx.closePath();
      ctx.fillStyle = active ? 'rgba(30,22,12,0.95)' : 'rgba(12,18,34,0.92)'; ctx.fill();
      ctx.strokeStyle = active ? '#ffe08a' : 'rgba(150,205,255,0.85)'; ctx.stroke();
      ctx.font = '23px system-ui, "Apple Color Emoji", "Noto Color Emoji", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = active ? '#fff0c0' : '#ffe6b0';
      ctx.fillText(h.icon, 0, 1);
      ctx.restore();
      // name label
      if (active) {
        ctx.save();
        ctx.font = '900 17px system-ui, "Noto Sans KR", sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const label = `${h.name} · ${h.desc}`;
        const wLab = ctx.measureText(label).width + 22;
        ctx.fillStyle = 'rgba(12,10,20,0.82)';
        roundRect(ctx, mx - wLab / 2, my - 56, wLab, 26, 13); ctx.fill();
        ctx.strokeStyle = 'rgba(255,224,138,0.85)'; ctx.lineWidth = 1.4; ctx.stroke();
        ctx.fillStyle = '#ffe9ad';
        ctx.fillText(label, mx, my - 42);
        ctx.restore();
      }
    }

    // footstep dust
    for (const d of this.footDust) {
      ctx.save(); ctx.globalAlpha = 0.35 * (1 - d.life / d.max);
      ctx.fillStyle = '#e8dcc0'; ctx.beginPath(); ctx.ellipse(d.x, d.y, d.r, d.r * 0.45, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
    // portal sparkles
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const s of this.sparkles) {
      const k = s.life / s.max;
      ctx.globalAlpha = Math.sin(k * Math.PI) * 0.9;
      ctx.fillStyle = '#bfe8ff';
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    // ambient floating embers / dust motes
    this.embers.draw(ctx, t);
    this.dust.draw(ctx, t);

    // debug zones
    if (this.debugZones) {
      ctx.save(); ctx.lineWidth = 2;
      for (const z of ZONES) {
        ctx.strokeStyle = 'rgba(0,255,120,0.7)';
        if (z.type === 'ellipse') { ctx.beginPath(); ctx.ellipse(z.x, z.y, z.rx, z.ry, 0, 0, Math.PI * 2); ctx.stroke(); }
        else ctx.strokeRect(z.x0, z.y0, z.x1 - z.x0, z.y1 - z.y0);
      }
      for (const h of HOTSPOTS) { ctx.strokeStyle = 'rgba(255,80,80,0.8)'; ctx.beginPath(); ctx.arc(h.x, h.y, h.r, 0, Math.PI * 2); ctx.stroke(); }
      if (this.tapTarget) { ctx.fillStyle = '#0f0'; ctx.beginPath(); ctx.arc(this.tapTarget.x, this.tapTarget.y, 6, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
    }
    ctx.restore(); // end design space

    // --- screen-space atmosphere: vignette ---
    const vg = ctx.createRadialGradient(v.w / 2, v.h / 2, Math.min(v.w, v.h) * 0.36, v.w / 2, v.h / 2, Math.max(v.w, v.h) * 0.72);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(4,6,16,0.46)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, v.w, v.h);

    // tap-to-move marker
    if (this.tapTarget) {
      const s = this.toScreen(this.tapTarget.x, this.tapTarget.y);
      const k = 0.6 + 0.4 * Math.sin(t * 7);
      ctx.save(); ctx.strokeStyle = `rgba(255,232,150,${0.75 * k})`; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.ellipse(s.x, s.y, 16 * v.K * 1.3, 8 * v.K * 1.3, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  _drawCharacter(ctx, kind, c) {
    const t = this.time;
    const look = this._look || { skinGlow: '#9fd8ff', themeColor: '#9fb4ce', wing: { kind: 'none' }, classId: 'greatsword' };
    const sheet = kind === 'player' ? look.classId : c.sheet;
    const scale = kind === 'player' ? PLAYER_SCALE : 0.47;
    // walk cycle: 4 frames using the two step poses + bob phase
    const wf = ((Math.floor(c.walkPhase) % 4) + 4) % 4;
    const walkIdx = [1, 2, 1, 2][wf];
    const bobArr = [0, -3.2, 0, -1.6];
    const frame = c.moving ? walkIdx : 0;
    const bob = c.moving ? bobArr[wf] : Math.sin(t * 2.2 + (c.x || 0) * 0.01) * 1.1;
    const sway = c.moving ? Math.sin(c.walkPhase * Math.PI) * 0.035 : 0;
    const fx = c.fx || 1;
    // grounded contact shadow (scales slightly with bob)
    contactShadow(ctx, c.x + fx * 2, c.y + 1, 30 + bob * 0.8, 11 + bob * 0.3, 0.42);
    // aura / glow on the ground under player
    if (kind === 'player') {
      const themeGlow = look.themeColor || '#9fb4ce';
      radialGlow(ctx, c.x, c.y - 6, 52, themeGlow, 0.28);
      // wings behind the character
      if (look.wing && look.wing.kind === 'wings') {
        ctx.save(); ctx.translate(c.x, c.y - 58); ctx.scale(fx, 1);
        ctx.globalCompositeOperation = 'lighter';
        const flap = Math.sin(t * 4.2) * 0.12 + 0.2;
        for (const s of [-1, 1]) {
          ctx.save(); ctx.rotate(s * (0.5 + flap));
          const g = ctx.createLinearGradient(0, 0, -60, -26);
          g.addColorStop(0, look.wing.hex1 || '#bfe8ff'); g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g; ctx.globalAlpha = 0.8;
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-34, -40, -72, -20); ctx.quadraticCurveTo(-40, -10, -8, 14); ctx.closePath(); ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      } else if (look.wing && look.wing.kind === 'aura') {
        radialGlow(ctx, c.x, c.y - 50, 74 + Math.sin(t * 5) * 6, look.wing.hex1 || '#ffb066', 0.32);
      }
    }
    // sprite
    drawChar(ctx, sheet, frame, c.x, c.y + bob, scale, {
      flip: fx < 0, rotation: sway * fx,
      squashY: c.moving ? 1 + (bob < -1 ? 0.012 : -0.008) : 1,
      tint: kind === 'villager' && c.waitT > 0 ? null : null,
    });
  }

  _drawLamp(ctx, l, t) {
    const top = l.y - l.h;
    const f = 0.85 + 0.15 * Math.sin(t * 6.2 + l.x * 0.13);
    ctx.save();
    // pole
    const g = ctx.createLinearGradient(l.x - 5, 0, l.x + 5, 0);
    g.addColorStop(0, '#1a1a22'); g.addColorStop(0.5, '#4a4038'); g.addColorStop(1, '#14141c');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(l.x - 3.4, l.y); ctx.lineTo(l.x - 2.2, top + 8); ctx.lineTo(l.x + 2.2, top + 8); ctx.lineTo(l.x + 3.4, l.y); ctx.closePath(); ctx.fill();
    // base plinth
    ctx.fillStyle = '#1b1a22'; roundRect(ctx, l.x - 9, l.y - 8, 18, 9, 3); ctx.fill();
    // lantern head
    ctx.fillStyle = '#22202a'; roundRect(ctx, l.x - 9, top - 8, 18, 20, 4); ctx.fill();
    ctx.fillStyle = `rgba(255,206,120,${0.85 * f})`; roundRect(ctx, l.x - 6, top - 5, 12, 14, 3); ctx.fill();
    radialGlow(ctx, l.x, top + 2, 34, 'rgba(255,196,104,0.9)', 0.7 * f);
    ctx.fillStyle = '#22202a'; ctx.beginPath(); ctx.moveTo(l.x - 12, top - 8); ctx.lineTo(l.x, top - 18); ctx.lineTo(l.x + 12, top - 8); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  // Bright lower arc of the portal ring drawn on top of characters standing behind it (occlusion depth cue)
  _drawPortalFront(ctx, t) {
    const pulse = 0.8 + 0.2 * Math.sin(t * 3.4);
    ctx.save();
    ctx.translate(683, 432);
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = `rgba(150,224,255,${0.75 * pulse})`;
    ctx.lineWidth = 5;
    ctx.shadowColor = 'rgba(90,180,255,0.95)'; ctx.shadowBlur = 16;
    // front half (lower) of the vertical rune hoop
    ctx.beginPath(); ctx.ellipse(0, 0, 56, 68, 0, 0.12 * Math.PI, 0.88 * Math.PI); ctx.stroke();
    ctx.strokeStyle = `rgba(220,246,255,${0.85 * pulse})`;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0, 0, 40, 50, 0, 0.16 * Math.PI, 0.84 * Math.PI); ctx.stroke();
    // floating rune glyphs along the arc
    ctx.fillStyle = 'rgba(200,240,255,0.9)';
    for (let i = 0; i < 5; i++) {
      const a = (0.2 + i * 0.15) * Math.PI + Math.sin(t * 1.5 + i) * 0.03;
      ctx.beginPath(); ctx.arc(Math.cos(a) * 56, Math.sin(a) * 68, 3.2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
}
