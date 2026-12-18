// ⚔️ Eclipse Raid — shared 2.5D canvas effects (shadows, glows, particles, iso shapes)

export function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function rand(a = 1, b) { return b === undefined ? Math.random() * a : a + Math.random() * (b - a); }

// Axis-aligned screen ellipse for a world circle (radius r) under the iso projection
// sx = cx + (x - z) * ax ; sy = cy + (x + z) * ay  ->  rx = r * sqrt(2) * ax, ry = r * sqrt(2) * ay
export function isoRadii(r, ax, ay) {
  const k = r * Math.SQRT2;
  return { rx: k * ax, ry: k * ay };
}

export function groundEllipse(ctx, sx, sy, rx, ry, { fill, stroke, lineWidth = 2, alpha = 1, dash = null, outerGlow = null } = {}) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.beginPath();
  ctx.ellipse(sx, sy, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (outerGlow) { ctx.shadowColor = outerGlow; ctx.shadowBlur = 14; }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    if (dash) ctx.setLineDash(dash);
    ctx.stroke();
  }
  ctx.restore();
}

// Soft additive radial glow
export function radialGlow(ctx, x, y, r, color, alpha = 0.6, comp = 'lighter') {
  if (r <= 0 || alpha <= 0) return;
  ctx.save();
  ctx.globalCompositeOperation = comp;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(0.45, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// Ground contact shadow (soft oval with tight core), scales/squashes with airtime/dash
export function contactShadow(ctx, x, y, rx, ry, alpha = 0.38) {
  ctx.save();
  const g = ctx.createRadialGradient(x, y, 0, x, y, Math.max(rx, ry));
  g.addColorStop(0, `rgba(4,6,14,${alpha})`);
  g.addColorStop(0.55, `rgba(4,6,14,${alpha * 0.72})`);
  g.addColorStop(1, 'rgba(4,6,14,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// World->screen iso projection helper factory
export function makeIso(cx, cy, ax, ay) {
  return {
    cx, cy, ax, ay,
    px: (x, z) => cx + (x - z) * ax,
    py: (x, z) => cy + (x + z) * ay,
    project: (x, z) => ({ x: cx + (x - z) * ax, y: cy + (x + z) * ay }),
    unproject: (sx, sy) => {
      const u = (sx - cx) / ax, v = (sy - cy) / ay;
      return { x: (u + v) / 2, z: (v - u) / 2 };
    },
  };
}

// Floating embers / dust motes (design-space particles, additive)
export class AmbientParticles {
  constructor({ count = 42, color = '#ffb066', area = { x: 0, y: 0, w: 1344, h: 756 }, size = [1.2, 3.2], speed = 12, drift = 6, kind = 'ember' } = {}) {
    this.p = [];
    this.color = color;
    this.area = area;
    this.size = size;
    this.speed = speed;
    this.drift = drift;
    this.kind = kind;
    for (let i = 0; i < count; i++) this.p.push(this._spawn(true));
  }
  _spawn(initial = false) {
    const a = this.area;
    return {
      x: a.x + Math.random() * a.w,
      y: initial ? a.y + Math.random() * a.h : a.y + a.h + Math.random() * 30,
      vx: (Math.random() - 0.5) * this.drift,
      vy: -this.speed * (0.4 + Math.random() * 0.9),
      r: this.size[0] + Math.random() * (this.size[1] - this.size[0]),
      ph: Math.random() * Math.PI * 2,
      a: 0.35 + Math.random() * 0.55,
      life: 0,
      max: 6 + Math.random() * 8,
    };
  }
  update(dt) {
    for (const q of this.p) {
      q.life += dt;
      q.x += (q.vx + Math.sin(q.life * 1.7 + q.ph) * this.drift * 0.5) * dt;
      q.y += q.vy * dt;
      if (q.y < this.area.y - 20 || q.life > q.max) Object.assign(q, this._spawn(false));
    }
  }
  draw(ctx, t = 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const q of this.p) {
      const tw = 0.55 + 0.45 * Math.sin(t * 3 + q.ph);
      ctx.globalAlpha = q.a * tw;
      ctx.fillStyle = this.color;
      ctx.beginPath();
      ctx.arc(q.x, q.y, q.r * (this.kind === 'dust' ? 1.4 : 1), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

// Simple canvas text with outline (damage numbers etc.)
export function outlinedText(ctx, text, x, y, { size = 22, color = '#fff', stroke = 'rgba(8,10,22,0.9)', weight = 900, align = 'center', alpha = 1, font = 'system-ui' } = {}) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.font = `${weight} ${size}px ${font}, 'Noto Sans KR', sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(2.5, size * 0.22);
  ctx.strokeStyle = stroke;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.restore();
}

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
export function easeInOutQuad(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
