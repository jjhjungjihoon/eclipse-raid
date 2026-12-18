// ⚔️ Eclipse Raid — sprite sheet loader & 2D draw helpers
import meta from '../assets/sprites/sprites.json';
import villageUrl from '../assets/village.webp';
import arenaUrl from '../assets/arena.webp';

const sheetUrls = import.meta.glob('../assets/sprites/*.png', { eager: true, query: '?url', import: 'default' });
const portraitUrls = import.meta.glob('../assets/portraits/*.webp', { eager: true, query: '?url', import: 'default' });

export const SPRITE_META = meta;
export const BG_URLS = { village: villageUrl, arena: arenaUrl };

export const sheetUrl = (name) => sheetUrls[`../assets/sprites/${name}.png`];
export const portraitUrl = (avatar, kind = 'full') => {
  const key = kind === 'portrait' ? `${avatar}_portrait` : avatar;
  return portraitUrls[`../assets/portraits/${key}.webp`] || portraitUrls[`../assets/portraits/${avatar}.webp`];
};

function loadImage(src) {
  return new Promise((resolve) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = () => resolve(null);
    im.src = src;
  });
}

// Canvas drawable sprite store: { sheetName: { img, meta } }
export const SPRITES = {};

export async function loadAllSprites(onProgress) {
  const jobs = [];
  for (const name of Object.keys(meta)) {
    jobs.push(['sheet', name, sheetUrl(name)]);
  }
  jobs.push(['bg', 'village', BG_URLS.village], ['bg', 'arena', BG_URLS.arena]);
  let done = 0;
  const total = jobs.length;
  await Promise.all(jobs.map(async ([kind, name, url]) => {
    const img = await loadImage(url);
    if (kind === 'sheet') SPRITES[name] = { img, meta: meta[name] };
    else SPRITES[`bg_${name}`] = { img };
    done++;
    onProgress?.(done / total);
  }));
  return SPRITES;
}

// ---------------------------------------------------------------------------
// Draw one frame of a character sprite sheet with its foot anchor at (x, y).
// opts: { flip, alpha, scale, rotation, squashX, squashY, tint (color|null), glow }
// ---------------------------------------------------------------------------
export function drawChar(ctx, sheetName, frame, x, y, scale = 0.5, opts = {}) {
  const sp = SPRITES[sheetName];
  if (!sp || !sp.img) return;
  const m = sp.meta;
  const cellW = m.cellW, cellH = m.cellH;
  const frames = m.frames;
  const f = frames[Math.max(0, Math.min(frames.length - 1, frame))];
  const srcX = f.srcX;
  ctx.save();
  ctx.translate(x, y);
  if (opts.rotation) ctx.rotate(opts.rotation);
  const sx = (opts.flip ? -1 : 1) * (opts.squashX ?? 1);
  const sy = (opts.squashY ?? 1);
  ctx.scale(sx, sy);
  if (opts.alpha !== undefined) ctx.globalAlpha *= opts.alpha;
  const dx = -m.anchorX * scale;
  const dy = -m.baseline * scale;
  ctx.drawImage(sp.img, srcX, 0, cellW, cellH, dx, dy, cellW * scale, cellH * scale);
  if (opts.tint) {
    // additive flash silhouette
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = opts.tintAlpha ?? 0.45;
    ctx.filter = 'brightness(2.2) saturate(0.2)';
    ctx.drawImage(sp.img, srcX, 0, cellW, cellH, dx, dy, cellW * scale, cellH * scale);
    ctx.filter = 'none';
  }
  ctx.restore();
}

// Boss/metric sprite frame with bottom-center anchor at (x, y).
export function drawBoss(ctx, sheetName, frame, x, y, scale = 1, opts = {}) {
  drawChar(ctx, sheetName, frame, x, y, scale, opts);
}

// Bounding sizes in design px for a sprite cell at given scale
export function cellSize(sheetName, scale = 1) {
  const m = meta[sheetName];
  return { w: m.cellW * scale, h: m.cellH * scale, baseline: m.baseline * scale, anchorX: m.anchorX * scale };
}
