#!/usr/bin/env python3
"""Slice green-screen sprite sheets into clean transparent PNG sprite sheets.

- Flood-fill green background from borders (only border-connected green removed)
- Despill + soft alpha on edge pixels (no green halo)
- Connected-component pose segmentation (each pose = its body component + nearby
  floating parts such as halos/sparkles/slash trails), speckle cleanup
- Uniform per-class scale, bottom-center foot anchoring into fixed cells
"""
import sys, os, json
from collections import deque
import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, 'raw')
OUT = os.path.join(ROOT, 'src', 'assets', 'sprites')
PREV = os.path.join(ROOT, 'raw', 'preview')
os.makedirs(OUT, exist_ok=True)
os.makedirs(PREV, exist_ok=True)


def remove_green(img):
    arr = np.asarray(img.convert('RGB')).astype(np.int16)
    R, G, B = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    # chroma green key (border-connected AND enclosed pockets alike — none of the
    # character designs use chroma green)
    greenish = (G > 95) & ((G - R) > 42) & ((G - B) > 42)
    # clean isolated key specks
    bg = greenish
    # grow bg over adjacent greenish-leaning pixels twice (anti-aliased fringe)
    weak = (G > 80) & ((G - R) > 24) & ((G - B) > 24)
    for _ in range(2):
        g = bg.copy()
        g[1:, :] |= bg[:-1, :]; g[:-1, :] |= bg[1:, :]
        g[:, 1:] |= bg[:, :-1]; g[:, :-1] |= bg[:, 1:]
        bg = g & weak | bg

    alpha = np.where(bg, 0, 255).astype(np.float32)
    near = bg.copy()
    for _ in range(2):
        n = near.copy()
        n[1:, :] |= near[:-1, :]; n[:-1, :] |= near[1:, :]
        n[:, 1:] |= near[:, :-1]; n[:, :-1] |= near[:, 1:]
        near = n
    edge = near & (~bg)
    mx = np.maximum(R, B)
    excess = G - mx
    spill = edge & (excess > 6)
    G2 = G.copy()
    G2[spill] = mx[spill]
    a2 = alpha.copy()
    a_spill = np.clip(255.0 * (1.0 - (excess - 6) / 70.0), 0, 255)
    a2[spill] = np.minimum(255, np.maximum(60, a_spill[spill]))
    out = np.stack([R, G2, B, a2], axis=-1).clip(0, 255).astype(np.uint8)
    return Image.fromarray(out, 'RGBA')


def label_components(alpha, thr=14, min_area=60):
    h, w = alpha.shape
    labels = np.zeros((h, w), dtype=np.int32)
    comps = []
    ys, xs = np.where(alpha > thr)
    cur = 0
    for y0, x0 in zip(ys, xs):
        if labels[y0, x0]:
            continue
        cur += 1
        q = deque([(y0, x0)])
        labels[y0, x0] = cur
        n = 0; minx = maxx = x0; miny = maxy = y0; sx = 0
        while q:
            y, x = q.popleft(); n += 1; sx += x
            if x < minx: minx = x
            if x > maxx: maxx = x
            if y < miny: miny = y
            if y > maxy: maxy = y
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    ny, nx = y + dy, x + dx
                    if 0 <= ny < h and 0 <= nx < w and not labels[ny, nx] and alpha[ny, nx] > thr:
                        labels[ny, nx] = cur
                        q.append((ny, nx))
        if n >= min_area:
            comps.append({'id': cur, 'area': n, 'box': (minx, miny, maxx + 1, maxy + 1), 'cx': sx / n})
    return labels, comps


def build_sheet(raw_path, out_path, n_poses, cell_w, cell_h, baseline, target_h, name):
    img = Image.open(raw_path)
    rgba = remove_green(img)
    arr = np.array(rgba)
    a = arr[:, :, 3]
    labels, comps = label_components(a, thr=14, min_area=70)
    # body components: big ones; choose n_poses largest
    bodies = sorted(comps, key=lambda c: c['area'], reverse=True)[:n_poses]
    bodies = sorted(bodies, key=lambda c: c['cx'])
    groups = [{ 'bodies': [b], 'ids': [b['id']]} for b in bodies]
    for c in comps:
        if c in bodies:
            continue
        # assign to nearest body horizontally (and close vertically)
        best, bd = None, 1e9
        for gi, g in enumerate(groups):
            b = g['bodies'][0]['box']
            dx = 0 if b[0] <= c['cx'] <= b[2] else min(abs(c['cx'] - b[0]), abs(c['cx'] - b[2]))
            dy = max(0, b[1] - c['box'][3], c['box'][1] - b[3])
            d = dx + dy * 0.6
            if d < bd:
                bd = d; best = gi
        if bd <= 150:
            groups[best]['ids'].append(c['id'])
        # else drop tiny stray speck
    # build frames
    frame_imgs = []
    for g in groups:
        m = np.isin(labels, g['ids'])
        ys, xs = np.where(m)
        x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
        sub = arr[y0:y1, x0:x1].copy()
        sub[~m[y0:y1, x0:x1]] = 0
        frame_imgs.append((x0, y0, x1, y1, Image.fromarray(sub, 'RGBA')))
    heights = [f[3] - f[1] for f in frame_imgs]
    widths = [f[2] - f[0] for f in frame_imgs]
    ref_h = heights[0]
    scale = min(target_h / ref_h, (cell_w - 14) / max(widths), (cell_h - 6) / max(heights))
    sheet = Image.new('RGBA', (cell_w * n_poses, cell_h), (0, 0, 0, 0))
    meta = {'name': name, 'cellW': cell_w, 'cellH': cell_h, 'baseline': baseline, 'anchorX': cell_w // 2,
            'scale': round(scale, 4), 'frames': []}
    for i, (x0, y0, x1, y1, crop0) in enumerate(frame_imgs):
        w2 = max(1, round((x1 - x0) * scale)); h2 = max(1, round((y1 - y0) * scale))
        crop = crop0.resize((w2, h2), Image.LANCZOS)
        px = i * cell_w + cell_w // 2 - w2 // 2
        py = baseline - h2
        sheet.alpha_composite(crop, (px, py))
        meta['frames'].append({'srcX': i * cell_w, 'w': w2, 'h': h2, 'x': px, 'y': py,
                               'rawBox': [int(x0), int(y0), int(x1), int(y1)], 'rawW': int(x1 - x0), 'rawH': int(y1 - y0)})
    sheet.save(out_path)
    chk = Image.new('RGBA', (sheet.width + 20, sheet.height + 20), (40, 44, 60, 255))
    d = ImageDraw.Draw(chk)
    for yy in range(0, chk.height, 16):
        for xx in range(0, chk.width, 16):
            if (xx // 16 + yy // 16) % 2 == 0:
                d.rectangle([xx, yy, xx + 15, yy + 15], fill=(62, 68, 90, 255))
    chk.alpha_composite(sheet, (10, 10))
    chk.save(os.path.join(PREV, name + '_preview.png'))
    print(f"{name}: {n_poses} frames scale={scale:.3f} heights={heights} widths={widths} boxes={[f[0:4] for f in frame_imgs]}")
    return meta


def main():
    metas = {}
    classes = [
        ('greatsword', 4, 280, 300, 288, 220),
        ('twinblade', 4, 280, 300, 288, 220),
        ('mage', 4, 280, 300, 288, 220),
        ('archer', 4, 280, 300, 288, 220),
        ('tank', 4, 280, 300, 288, 220),
        ('cleric', 4, 280, 310, 296, 215),
    ]
    for name, n, cw, ch, base, target in classes:
        metas[name] = build_sheet(os.path.join(RAW, f'{name}_raw.png'), os.path.join(OUT, f'{name}.png'),
                                  n, cw, ch, base, target, name)
    metas['fenrir'] = build_sheet(os.path.join(RAW, 'fenrir_raw.png'), os.path.join(OUT, 'fenrir.png'),
                                  2, 560, 360, 346, 300, 'fenrir')
    with open(os.path.join(OUT, 'sprites.json'), 'w') as f:
        json.dump(metas, f, indent=1)
    print('done')


if __name__ == '__main__':
    main()
