// Toon/cel-shading helpers, outline hulls, canvas sprites & procedural textures
import * as THREE from 'three';

// ---- toon gradient map ----------------------------------------------------
let _grad = null;
export function gradientMap() {
  if (_grad) return _grad;
  const data = new Uint8Array([110, 168, 222, 255]);
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  _grad = tex;
  return tex;
}

const matCache = new Map();
export function toonMat(color, { emissive = 0, emissiveIntensity = 1, cacheKey = null, transparent = false, opacity = 1, side = THREE.FrontSide } = {}) {
  const key = cacheKey || `${color}|${emissive}|${emissiveIntensity}|${transparent}|${opacity}|${side}`;
  if (matCache.has(key)) return matCache.get(key);
  const m = new THREE.MeshToonMaterial({
    color, gradientMap: gradientMap(),
    emissive: emissive || 0x000000, emissiveIntensity: emissiveIntensity,
    transparent, opacity, side,
  });
  m.userData = { color, emissive, emissiveIntensity };
  if (!cacheKey) matCache.set(key, m);
  return m;
}

export function glowMat(color, opacity = 1) {
  const key = `glow|${color}|${opacity}`;
  if (matCache.has(key)) return matCache.get(key);
  const m = new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, toneMapped: false });
  matCache.set(key, m);
  return m;
}

export const OUTLINE_MAT = new THREE.MeshBasicMaterial({ color: 0x0a0c18, side: THREE.BackSide });

export function addOutline(mesh, scale = 1.065) {
  const o = new THREE.Mesh(mesh.geometry, OUTLINE_MAT);
  o.scale.setScalar(scale);
  o.userData.isOutline = true;
  mesh.add(o);
  return o;
}

/**
 * Add a toon mesh part to a parent.
 */
export function part(parent, geo, color, x = 0, y = 0, z = 0, opts = {}) {
  const { outline = true, outlineScale = 1.07, scale = null, rot = null, emissive = 0, glow = 0, mat = null, name = '' } = opts;
  let material;
  if (mat) material = mat;
  else if (glow) material = glowMat(color, emissive || 1);
  else material = toonMat(color, emissive ? { emissive, emissiveIntensity: emissive } : {});
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(x, y, z);
  if (scale) { if (Array.isArray(scale)) mesh.scale.set(scale[0], scale[1], scale[2]); else mesh.scale.setScalar(scale); }
  if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
  if (name) mesh.name = name;
  if (outline && !glow) addOutline(mesh, outlineScale);
  parent.add(mesh);
  return mesh;
}

export function group(parent, x = 0, y = 0, z = 0, name = '') {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  if (name) g.name = name;
  if (parent) parent.add(g);
  return g;
}

// ---- radial glow sprite ----------------------------------------------------
let _glowTex = null;
export function glowTexture() {
  if (_glowTex) return _glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  g.addColorStop(0.6, 'rgba(255,255,255,0.16)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  _glowTex = new THREE.CanvasTexture(c);
  _glowTex.colorSpace = THREE.SRGBColorSpace;
  return _glowTex;
}

export function glowSprite(parent, color, size = 1.2, x = 0, y = 0, z = 0, opacity = 0.85) {
  const mat = new THREE.SpriteMaterial({ map: glowTexture(), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const s = new THREE.Sprite(mat);
  s.scale.setScalar(size);
  s.position.set(x, y, z);
  parent.add(s);
  return s;
}

// ---- text sprite (world label) ---------------------------------------------
export function textSprite(parent, lines, {
  x = 0, y = 3, z = 0, height = 0.62, color = '#ffffff', subColor = '#ffd76b',
  bg = 'rgba(10,14,28,0.72)', border = 'rgba(255,215,107,0.65)', fontSize = 46, subSize = 30, icon = '',
} = {}) {
  const L = Array.isArray(lines) ? lines : [lines];
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  const W = 640, H = 190;
  c.width = W; c.height = H;
  ctx.clearRect(0, 0, W, H);
  const r = 34;
  ctx.fillStyle = bg;
  roundRect(ctx, 6, 8, W - 12, H - 16, r);
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = border;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 ${fontSize}px "Noto Sans KR", "Apple SD Gothic Neo", sans-serif`;
  const title = (icon ? icon + ' ' : '') + L[0];
  ctx.lineWidth = 8; ctx.strokeStyle = 'rgba(4,6,16,0.9)'; ctx.lineJoin = 'round';
  ctx.strokeText(title, W / 2, L.length > 1 ? 62 : H / 2 + 2);
  ctx.fillStyle = color;
  ctx.fillText(title, W / 2, L.length > 1 ? 62 : H / 2 + 2);
  if (L.length > 1) {
    ctx.font = `700 ${subSize}px "Noto Sans KR", "Apple SD Gothic Neo", sans-serif`;
    ctx.fillStyle = subColor;
    ctx.fillText(L[1], W / 2, 122);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, fog: false });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(height * W / H, height, 1);
  sp.position.set(x, y, z);
  sp.renderOrder = 20;
  parent.add(sp);
  return sp;
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ---- ground ring / zone helpers --------------------------------------------
export function groundRing(radius, color, opacity = 0.85, tube = 0.08) {
  const geo = new THREE.TorusGeometry(radius, tube, 6, 48);
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, toneMapped: false, depthWrite: false });
  const m = new THREE.Mesh(geo, mat);
  m.rotation.x = -Math.PI / 2;
  return m;
}

// Flat sector (fan) geometry in XZ plane, pointing +Z, centered at origin
export function sectorGeometry(radius, halfAngleRad, segments = 24, innerRadius = 0.2) {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  for (let i = 0; i <= segments; i++) {
    const a = -halfAngleRad + (2 * halfAngleRad * i) / segments;
    // shape XY -> we map X = sin(a)*r, Y = cos(a)*r (forward = +Y -> becomes +Z after rotateX(-90°))
    shape.lineTo(Math.sin(a) * radius, Math.cos(a) * radius);
  }
  shape.lineTo(0, 0);
  const g = new THREE.ShapeGeometry(shape, 24);
  g.rotateX(-Math.PI / 2); // XY shape Y -> -Z; we want forward +Z, so rotate +90? check below
  return g;
}

// zone mesh helpers with a bright border line
export function makeFanZone(radius, halfAngleRad, color = 0xff3b3b) {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  const seg = 28;
  for (let i = 0; i <= seg; i++) {
    const a = -halfAngleRad + (2 * halfAngleRad * i) / seg;
    shape.lineTo(Math.sin(a) * radius, Math.cos(a) * radius);
  }
  shape.closePath();
  const geo = new THREE.ShapeGeometry(shape);
  // shape Y is forward; rotate about X by +90° maps +Y -> +Z? rotX(+90): y->z, z->-y. yes +Y -> +Z.
  geo.rotateX(Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
  const fill = new THREE.Mesh(geo, mat);
  fill.position.y = 0.06;
  fill.renderOrder = 2;
  g.add(fill);
  // border
  const pts = [new THREE.Vector3(0, 0.08, 0)];
  for (let i = 0; i <= seg; i++) {
    const a = -halfAngleRad + (2 * halfAngleRad * i) / seg;
    pts.push(new THREE.Vector3(Math.sin(a) * radius, 0.08, Math.cos(a) * radius));
  }
  pts.push(new THREE.Vector3(0, 0.08, 0));
  const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
  const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0xff8a7a, transparent: true, opacity: 0.95, toneMapped: false }));
  line.renderOrder = 3;
  g.add(line);
  g.userData = { fill, line, mat };
  return g;
}

export function makeCircleZone(radius, color = 0xff3b3b) {
  const g = new THREE.Group();
  const geo = new THREE.CircleGeometry(radius, 48);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
  const fill = new THREE.Mesh(geo, mat);
  fill.position.y = 0.06;
  fill.renderOrder = 2;
  g.add(fill);
  const ring = groundRing(radius, 0xff8a7a, 0.95, 0.09);
  ring.position.y = 0.08;
  ring.renderOrder = 3;
  g.add(ring);
  const inner = groundRing(radius * 0.55, 0xffb0a0, 0.65, 0.04);
  inner.position.y = 0.08;
  inner.renderOrder = 3;
  g.add(inner);
  g.userData = { fill, line: ring, inner, mat };
  return g;
}

export function makeLaneZone(length, width, color = 0xff3b3b) {
  const g = new THREE.Group();
  const geo = new THREE.PlaneGeometry(width, length);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0, length / 2);
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.26, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
  const fill = new THREE.Mesh(geo, mat);
  fill.position.y = 0.06;
  fill.renderOrder = 2;
  g.add(fill);
  // borders
  const hw = width / 2;
  const pts = [
    new THREE.Vector3(-hw, 0.08, 0), new THREE.Vector3(-hw, 0.08, length),
    new THREE.Vector3(hw, 0.08, length), new THREE.Vector3(hw, 0.08, 0),
  ];
  const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
  const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0xff8a7a, transparent: true, opacity: 0.95, toneMapped: false }));
  line.renderOrder = 3;
  g.add(line);
  // arrows (chevrons)
  for (let i = 1; i <= 4; i++) {
    const z = (length * i) / 5;
    const chev = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.5, 4), new THREE.MeshBasicMaterial({ color: 0xffb0a0, transparent: true, opacity: 0.75, toneMapped: false }));
    chev.rotation.x = Math.PI / 2;
    chev.rotation.z = Math.PI / 4;
    chev.position.set(0, 0.1, z);
    g.add(chev);
  }
  g.userData = { fill, line, mat };
  return g;
}

// ---- procedural canvas textures --------------------------------------------
export function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

export function cobbleTexture() {
  return canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#4b5568';
    ctx.fillRect(0, 0, w, h);
    // irregular cobbles
    let seed = 1337;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let y = 0; y < 10; y++) {
      for (let x = 0; x < 10; x++) {
        const ox = (y % 2) * 26;
        const cx = x * 52 + ox + 14 + rnd() * 6 - 3;
        const cy = y * 52 + 20 + rnd() * 6 - 3;
        const rw = 42 + rnd() * 6, rh = 40 + rnd() * 6;
        const shade = 92 + Math.floor(rnd() * 38);
        ctx.fillStyle = `rgb(${shade},${shade + 8},${shade + 24})`;
        roundRect(ctx, cx - rw / 2, cy - rh / 2, rw, rh, 12);
        ctx.fill();
        ctx.strokeStyle = 'rgba(18,22,36,0.65)';
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.06)';
        roundRect(ctx, cx - rw / 2 + 5, cy - rh / 2 + 4, rw - 10, rh * 0.35, 8);
        ctx.fill();
      }
    }
    // moss tint patches
    for (let i = 0; i < 26; i++) {
      ctx.fillStyle = `rgba(70,120,90,${0.05 + rnd() * 0.08})`;
      ctx.beginPath();
      ctx.arc(rnd() * w, rnd() * h, 18 + rnd() * 40, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

export function grassTexture() {
  return canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#243b34';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      const g = 40 + Math.floor(Math.random() * 60);
      ctx.fillStyle = `rgba(${g * 0.5},${g + 30},${g * 0.7},0.5)`;
      ctx.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 3, 4 + Math.random() * 6);
    }
  });
}

export function woodTexture(base = '#6b4a2f') {
  return canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) {
      ctx.strokeStyle = `rgba(20,10,5,${0.08 + Math.random() * 0.15})`;
      ctx.lineWidth = 1 + Math.random() * 3;
      ctx.beginPath();
      const y = Math.random() * h;
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(w * 0.3, y + Math.random() * 10 - 5, w * 0.6, y + Math.random() * 10 - 5, w, y);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    for (let y = 0; y < h; y += 64) ctx.fillRect(0, y, w, 3);
  });
}

export function shieldTexture(color = '#ffc24a') {
  return canvasTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 10;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.fillStyle = 'rgba(20,16,40,0.85)';
    ctx.beginPath();
    ctx.moveTo(w / 2, 18); ctx.lineTo(w - 24, 44); ctx.lineTo(w / 2, h - 16); ctx.lineTo(24, 44);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(w / 2, 56, 12, 0, Math.PI * 2); ctx.fill();
  });
}
