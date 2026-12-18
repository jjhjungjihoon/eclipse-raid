// 3D articulated anime-figure character (player, AI companions, NPCs) — v0.2.1 "figure" edition
// Local frame: forward = +z, up = +y. "R" arm is the weapon arm (+x side), "L" is the offhand (-x side).
// Proportion: SD ~5.2 heads (stylised anime figure), built from curved geometry only
// (Sphere / Lathe / Capsule / Cylinder / Torus / Tube / Extrude).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { gradientMap, OUTLINE_MAT, glowMat, glowSprite, toonMat } from './toon.js';

const SKIN = 0xf3c7a6;
const SUIT = 0x232838;
const GOLD = 0xe6bd5c;
const BOOT = 0x2b2d3e;
const HIP_Y = 1.0;

const HAIR_COLOR = {
  greatsword: 0xe9ebf5, twinblade: 0x263052, mage: 0xe6e2ff,
  archer: 0x2a2b38, tank: 0xe0b864, cleric: 0xf5e3b4,
  npc: 0x8a6a4a,
};

function ownMat(color, opts = {}) {
  return new THREE.MeshToonMaterial({
    color, gradientMap: gradientMap(),
    emissive: opts.emissive || 0x000000, emissiveIntensity: opts.emissiveIntensity ?? 1,
    side: opts.side ?? THREE.FrontSide,
    transparent: !!opts.transparent, opacity: opts.opacity ?? 1,
  });
}
function ownGlow(color, opacity = 1) {
  return new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, toneMapped: false, side: THREE.DoubleSide });
}
function shadeHex(hex, k) { return new THREE.Color(hex).multiplyScalar(k).getHex(); }
function mixHex(a, b, t) { return new THREE.Color(a).lerp(new THREE.Color(b), t).getHex(); }
function cssHex(hex) { return '#' + new THREE.Color(hex).getHexString(); }

function mkMesh(parent, geo, mat, x = 0, y = 0, z = 0, { outline = true, scale = null, rot = null, outlineScale = 1.07 } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  if (scale) { if (Array.isArray(scale)) m.scale.set(scale[0], scale[1], scale[2]); else m.scale.setScalar(scale); }
  if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
  if (outline) {
    const o = new THREE.Mesh(geo, OUTLINE_MAT);
    o.scale.setScalar(outlineScale);
    o.userData.isOutline = true;
    m.add(o);
  }
  parent.add(m);
  return m;
}

const G = {
  sphere: (r, w = 18, h = 14) => new THREE.SphereGeometry(r, w, h),
  hemi: (r, w = 18, h = 10, thetaLen = Math.PI * 0.55, thetaStart = 0) => new THREE.SphereGeometry(r, w, h, 0, Math.PI * 2, thetaStart, thetaLen),
  capsule: (r, len, rs = 8, cs = 4) => new THREE.CapsuleGeometry(r, len, cs, rs),
  cyl: (rt, rb, h, s = 14, open = false, ts = 0, tl = Math.PI * 2) => new THREE.CylinderGeometry(rt, rb, h, s, 1, open, ts, tl),
  cone: (r, h, s = 12) => new THREE.ConeGeometry(r, h, s),
  torus: (r, t, rs = 6, ts = 20, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, rs, ts, arc),
  lathe: (pts, seg = 18, phiStart = 0, phiLength = Math.PI * 2) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg, phiStart, phiLength),
  octa: (r) => new THREE.OctahedronGeometry(r, 0),
};

// Collapse all static meshes that share a material inside each rig group into one mesh
// (and all outline hulls into a single outline mesh) → keeps draw calls low on phones/WebView.
function mergeStatic(group) {
  for (const c of [...group.children]) if (c.isGroup) mergeStatic(c);
  const meshes = group.children.filter((c) => c.isMesh && !c.userData.isOutline);
  if (meshes.length < 2) return;
  const byMat = new Map();
  const outlineGeos = [];
  const _s = new THREE.Matrix4();
  for (const m of meshes) {
    m.updateMatrix();
    const bake = (extra = 1) => {
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      const mat = m.matrix.clone();
      if (extra !== 1) mat.multiply(_s.makeScale(extra, extra, extra));
      g.applyMatrix4(mat);
      for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
      return g;
    };
    const list = byMat.get(m.material) || [];
    list.push(bake());
    byMat.set(m.material, list);
    for (const ch of m.children) {
      if (ch.isMesh && ch.userData.isOutline) outlineGeos.push(bake(ch.scale.x));
    }
  }
  for (const m of meshes) group.remove(m);
  for (const [mat, geos] of byMat) {
    const merged = mergeGeometries(geos, false);
    if (merged) group.add(new THREE.Mesh(merged, mat));
    for (const g of geos) g.dispose();
  }
  if (outlineGeos.length) {
    const merged = mergeGeometries(outlineGeos, false);
    if (merged) { const om = new THREE.Mesh(merged, OUTLINE_MAT); om.userData.isOutline = true; group.add(om); }
    for (const g of outlineGeos) g.dispose();
  }
}

// ============================================================================
// Canvas face texture — anime eyes (iris gradient · catchlights · lashes · brows) + mouth
// UV mapping of SphereGeometry: +z front centre is at u = 0.25 (canvas x = W/4), equator at v = 0.5.
// ============================================================================
const faceTexCache = new Map();

function drawEye(ctx, x, y, hw, hh, mirror, female, glowHex) {
  const dark = cssHex(shadeHex(glowHex, 0.34));
  const main = cssHex(glowHex);
  const light = cssHex(mixHex(glowHex, 0xffffff, 0.55));
  const pale = cssHex(mixHex(glowHex, 0xffffff, 0.86));
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(mirror, 1); // +x = outer corner (temple side)

  const sclera = () => {
    ctx.beginPath();
    ctx.moveTo(-hw * 0.98, hh * 0.16);
    ctx.bezierCurveTo(-hw * 0.72, -hh * 0.62, -hw * 0.25, -hh * 0.98, hw * 0.18, -hh * 0.96);
    ctx.bezierCurveTo(hw * 0.72, -hh * 0.92, hw * 1.02, -hh * 0.42, hw * 1.02, -hh * 0.02);
    ctx.bezierCurveTo(hw * 1.02, hh * 0.42, hw * 0.62, hh * 0.86, hw * 0.0, hh * 0.92);
    ctx.bezierCurveTo(-hw * 0.55, hh * 0.94, -hw * 0.92, hh * 0.62, -hw * 0.98, hh * 0.16);
    ctx.closePath();
  };
  // sclera
  sclera();
  const sg = ctx.createLinearGradient(0, -hh, 0, hh);
  sg.addColorStop(0, '#d9dff0'); sg.addColorStop(0.42, '#ffffff'); sg.addColorStop(1, '#fff4ee');
  ctx.fillStyle = sg; ctx.fill();

  // iris (clipped to sclera)
  ctx.save(); sclera(); ctx.clip();
  const ix = -hw * 0.04, iy = hh * 0.06, irx = hw * 0.76, iry = hh * 0.88;
  const ig = ctx.createLinearGradient(0, iy - iry, 0, iy + iry);
  ig.addColorStop(0, dark);
  ig.addColorStop(0.4, main);
  ig.addColorStop(0.74, light);
  ig.addColorStop(1, pale);
  ctx.fillStyle = ig;
  ctx.beginPath(); ctx.ellipse(ix, iy, irx, iry, 0, 0, Math.PI * 2); ctx.fill();
  // iris rim + inner ring
  ctx.lineWidth = Math.max(2.5, hw * 0.095); ctx.strokeStyle = 'rgba(18,12,36,0.78)'; ctx.stroke();
  ctx.lineWidth = 2.2; ctx.strokeStyle = 'rgba(255,255,255,0.32)';
  ctx.beginPath(); ctx.ellipse(ix, iy, irx * 0.7, iry * 0.7, 0, 0, Math.PI * 2); ctx.stroke();
  // pupil
  ctx.fillStyle = 'rgba(14,9,28,0.9)';
  ctx.beginPath(); ctx.ellipse(ix, iy, irx * 0.35, iry * 0.35, 0, 0, Math.PI * 2); ctx.fill();
  // lower crescent glow inside iris
  const cg = ctx.createRadialGradient(ix, iy + iry * 0.56, 1, ix, iy + iry * 0.56, irx * 0.72);
  cg.addColorStop(0, 'rgba(255,255,255,0.62)'); cg.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = cg;
  ctx.beginPath(); ctx.ellipse(ix, iy + iry * 0.5, irx * 0.62, iry * 0.32, 0, 0, Math.PI * 2); ctx.fill();
  // highlights (catchlights)
  ctx.fillStyle = 'rgba(255,255,255,0.97)';
  ctx.beginPath(); ctx.ellipse(ix - irx * 0.36, iy - iry * 0.38, irx * 0.3, iry * 0.21, -0.42, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath(); ctx.arc(ix + irx * 0.38, iy + iry * 0.36, irx * 0.125, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.beginPath(); ctx.arc(ix - irx * 0.05, iy - iry * 0.55, irx * 0.085, 0, Math.PI * 2); ctx.fill();
  // lid shadow over top of the eyeball
  const sh = ctx.createLinearGradient(0, -hh, 0, -hh * 0.15);
  sh.addColorStop(0, 'rgba(26,18,46,0.46)'); sh.addColorStop(1, 'rgba(26,18,46,0)');
  ctx.fillStyle = sh; ctx.fillRect(-hw * 1.1, -hh * 1.05, hw * 2.2, hh * 1.1);
  ctx.restore(); // unclip

  // upper eyelash — thick tapered stroke following the upper lid
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = '#1b1424';
  ctx.lineWidth = female ? hh * 0.21 : hh * 0.17;
  ctx.beginPath();
  ctx.moveTo(-hw * 0.98, hh * 0.14);
  ctx.bezierCurveTo(-hw * 0.72, -hh * 0.66, -hw * 0.25, -hh * 1.0, hw * 0.18, -hh * 0.98);
  ctx.bezierCurveTo(hw * 0.74, -hh * 0.94, hw * 1.04, -hh * 0.46, hw * 1.04, -hh * 0.04);
  ctx.stroke();
  if (female) {
    // winged lashes at the outer corner
    ctx.lineWidth = hh * 0.105;
    ctx.beginPath(); ctx.moveTo(hw * 0.98, -hh * 0.18); ctx.quadraticCurveTo(hw * 1.24, -hh * 0.42, hw * 1.36, -hh * 0.64); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(hw * 0.84, -hh * 0.52); ctx.quadraticCurveTo(hw * 1.06, -hh * 0.8, hw * 1.18, -hh * 0.98); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(hw * 0.6, -hh * 0.8); ctx.quadraticCurveTo(hw * 0.8, -hh * 1.04, hw * 0.92, -hh * 1.14); ctx.stroke();
    // lower lash line (outer half)
    ctx.lineWidth = hh * 0.05; ctx.strokeStyle = 'rgba(42,28,50,0.72)';
    ctx.beginPath(); ctx.moveTo(hw * 0.98, hh * 0.14); ctx.quadraticCurveTo(hw * 0.78, hh * 0.74, hw * 0.16, hh * 0.9); ctx.stroke();
  } else {
    ctx.lineWidth = hh * 0.05; ctx.strokeStyle = 'rgba(42,28,50,0.5)';
    ctx.beginPath(); ctx.moveTo(hw * 0.92, hh * 0.2); ctx.quadraticCurveTo(hw * 0.72, hh * 0.72, hw * 0.2, hh * 0.86); ctx.stroke();
  }
  // eyelid crease
  ctx.lineWidth = 2.4; ctx.strokeStyle = 'rgba(156,98,86,0.55)';
  ctx.beginPath(); ctx.moveTo(-hw * 0.6, -hh * 0.86); ctx.quadraticCurveTo(hw * 0.1, -hh * 1.22, hw * 0.78, -hh * 0.88); ctx.stroke();
  ctx.restore();
}

function drawBrow(ctx, x, y, w, h, mirror, female, hairHex) {
  ctx.save();
  ctx.translate(x, y); ctx.scale(mirror, 1);
  const hh = female ? h * 0.58 : h;
  ctx.fillStyle = cssHex(mixHex(hairHex, 0x241a22, female ? 0.55 : 0.42));
  ctx.globalAlpha = female ? 0.86 : 0.9;
  ctx.beginPath();
  ctx.moveTo(-w * 0.5, hh * 0.55);
  ctx.quadraticCurveTo(-w * 0.08, -hh * 0.95, w * 0.52, -hh * 0.05);
  ctx.quadraticCurveTo(w * 0.1, -hh * 0.32, -w * 0.5, hh * 0.55 + hh * 0.72);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawMouth(ctx, cx, cy, female) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(150,74,72,0.92)';
  ctx.lineWidth = female ? 4.4 : 5.0;
  ctx.beginPath();
  if (female) {
    ctx.moveTo(-13, -1); ctx.quadraticCurveTo(-5, 8, 3, 5.5); ctx.quadraticCurveTo(9, 3.5, 14, -2);
  } else {
    ctx.moveTo(-16, 0); ctx.quadraticCurveTo(0, 9, 16, -1);
  }
  ctx.stroke();
  ctx.fillStyle = 'rgba(226,118,118,0.4)';
  ctx.beginPath(); ctx.ellipse(0, 9, female ? 9 : 10, 3.4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function makeFaceTexture(classId, gender, glowColor, hairColor) {
  const key = `${classId}|${gender}|${glowColor}|${hairColor}`;
  if (faceTexCache.has(key)) return faceTexCache.get(key);
  const W = 1024, H = 512;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  // skin base (slightly warm gradient for soft volume)
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#fcdcc2'); bg.addColorStop(0.45, '#f8d0b1'); bg.addColorStop(1, '#efbf9d');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  // subtle side shading to read as a rounded face
  for (const s of [-1, 1]) {
    const gx = W * 0.25 + s * 190;
    const g = ctx.createRadialGradient(gx, 270, 10, gx, 270, 130);
    g.addColorStop(0, 'rgba(214,150,120,0.30)'); g.addColorStop(1, 'rgba(214,150,120,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(gx, 270, 130, 0, Math.PI * 2); ctx.fill();
  }

  const female = gender === 'f';
  const cx = W * 0.25; // 256 — front centre
  const eyeY = female ? 258 : 262;
  const dx = female ? 70 : 72;
  const hw = female ? 33 : 31;
  const hh = female ? 39 : 31;

  // blush
  for (const s of [-1, 1]) {
    const bx = cx + s * 92, by = eyeY + 48;
    ctx.save();
    ctx.translate(bx, by); ctx.scale(1.2, 0.62); ctx.translate(-bx, -by);
    const g = ctx.createRadialGradient(bx, by, 2, bx, by, 36);
    g.addColorStop(0, 'rgba(255,126,138,0.44)'); g.addColorStop(1, 'rgba(255,126,138,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(bx, by, 36, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,116,130,0.38)'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath(); ctx.moveTo(bx + i * 10 - 4, by + 7); ctx.lineTo(bx + i * 10 + 4, by - 6); ctx.stroke();
    }
  }

  // eyes (viewer's left eye has outer corner on canvas-left → mirror -1)
  drawEye(ctx, cx - dx, eyeY, hw, hh, -1, female, glowColor);
  drawEye(ctx, cx + dx, eyeY, hw, hh, 1, female, glowColor);
  // brows
  const browY = eyeY - hh - (female ? 17 : 15);
  drawBrow(ctx, cx - dx, browY, female ? 62 : 68, female ? 11 : 15, -1, female, hairColor);
  drawBrow(ctx, cx + dx, browY, female ? 62 : 68, female ? 11 : 15, 1, female, hairColor);
  // nose
  ctx.fillStyle = 'rgba(178,112,88,0.5)';
  ctx.beginPath(); ctx.ellipse(cx + 1, eyeY + 62, 3.6, 5.6, 0, 0, Math.PI * 2); ctx.fill();
  // mouth
  drawMouth(ctx, cx, eyeY + 88, female);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  faceTexCache.set(key, tex);
  return tex;
}

// ============================================================================
// Hair strand — tapered curved tube following a CatmullRom curve
// ============================================================================
function strandGeo(pts, r0, { tubular = 10, radial = 5, flatten = 1, tip = 0.06, bulge = 0.2 } = {}) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])), false, 'catmullrom', 0.5);
  const geo = new THREE.TubeGeometry(curve, tubular, 1, radial, false);
  const pos = geo.attributes.position;
  const c = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const ring = Math.min(tubular, Math.floor(i / (radial + 1)));
    const t = ring / tubular;
    curve.getPointAt(t, c);
    const prof = (1 - tip) * Math.pow(1 - t, 0.62) + tip + bulge * Math.sin(Math.PI * t) * (1 - t);
    const k = r0 * prof;
    pos.setXYZ(
      i,
      c.x + (pos.getX(i) - c.x) * k,
      c.y + (pos.getY(i) - c.y) * k,
      c.z + (pos.getZ(i) - c.z) * k * flatten,
    );
  }
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  const ctr = new THREE.Vector3();
  geo.boundingBox.getCenter(ctr);
  geo.translate(-ctr.x, -ctr.y, -ctr.z);
  return { geo, center: ctr };
}

// ============================================================================
// Weapons — grip at origin, blade toward +z (staff: +y). Detailed with curved blades,
// crescent guards, glowing rune cores and gems.
// ============================================================================
function bladeGeo(len, wid, thick = 0.05) {
  const s = new THREE.Shape();
  const w = wid;
  s.moveTo(-w * 0.8, 0);
  s.quadraticCurveTo(-w * 1.02, len * 0.04, -w, len * 0.14);
  s.quadraticCurveTo(-w * 0.96, len * 0.52, -w * 0.7, len * 0.76);
  s.quadraticCurveTo(-w * 0.42, len * 0.93, 0, len);
  s.quadraticCurveTo(w * 0.42, len * 0.93, w * 0.7, len * 0.76);
  s.quadraticCurveTo(w * 0.96, len * 0.52, w, len * 0.14);
  s.quadraticCurveTo(w * 1.02, len * 0.04, w * 0.8, 0);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: thick, bevelEnabled: true, bevelThickness: thick * 0.32, bevelSize: w * 0.17,
    bevelSegments: 2, steps: 1, curveSegments: 10,
  });
  geo.translate(0, 0, -thick / 2);
  geo.rotateX(Math.PI / 2); // length +Y → +Z, thickness Z → Y, width stays X
  return geo;
}

// crescent arc spanning from -X through +Z to +X (bows toward +Z), lying in the XZ plane
function crescentGeo(radius, tube, arc = Math.PI) {
  const g = new THREE.TorusGeometry(radius, tube, 7, 22, arc);
  g.rotateX(Math.PI / 2);
  return g;
}

// torus arc in the YZ plane bowing toward +Z (centre of arc at z=+R), centred around origin
function bowArcGeo(radius, tube, arc, seg = 26) {
  const g = new THREE.TorusGeometry(radius, tube, 7, seg, arc);
  g.rotateZ(Math.PI / 2 - arc / 2); // arc centred on +Y in XY
  g.rotateX(Math.PI / 2);           // XY → XZ, bulge → +Z, ends → ±X
  g.rotateZ(Math.PI / 2);           // ends → ±Y
  g.translate(0, 0, -radius);       // grip (arc centre) at origin
  return g;
}

function buildWeapon(classId, skin, mats) {
  const g = new THREE.Group();
  const mainMat = ownMat(skin.main);
  const glowM = ownGlow(skin.glow);
  mats.weaponMain.push(mainMat);
  mats.weaponGlow.push(glowM);
  const tip = new THREE.Object3D();
  let baseRotX = -1.1;
  const goldMat = ownMat(GOLD);
  const darkMat = ownMat(0x2a2b3a);
  const woodMat = ownMat(0x4a3a2a);

  if (classId === 'greatsword') {
    // grip + rings + pommel gem
    mkMesh(g, G.cyl(0.03, 0.033, 0.36, 10), darkMat, 0, 0, -0.04, { rot: [Math.PI / 2, 0, 0], outlineScale: 1.12 });
    for (const z of [-0.18, -0.08, 0.02]) mkMesh(g, G.torus(0.034, 0.009, 5, 14), goldMat, 0, 0, z, { outline: false });
    mkMesh(g, G.octa(0.06), glowM, 0, 0, -0.26, { outline: false, scale: [1, 1, 1.25] });
    mkMesh(g, G.sphere(0.04, 10, 8), goldMat, 0, 0, -0.22, { outline: false });
    // crescent crossguard + gem
    mkMesh(g, crescentGeo(0.17, 0.028, Math.PI * 0.95), goldMat, 0, 0, 0.1, { outlineScale: 1.12 });
    for (const s of [-1, 1]) mkMesh(g, G.sphere(0.038, 8, 6), glowM, s * 0.17, 0, 0.1, { outline: false });
    mkMesh(g, G.octa(0.055), glowM, 0, 0, 0.17, { outline: false, scale: [1, 0.75, 1.25] });
    // blade + glowing rune core + engraved runes
    mkMesh(g, bladeGeo(1.36, 0.092, 0.05), mainMat, 0, 0, 0.16, { outlineScale: 1.035 });
    mkMesh(g, bladeGeo(1.02, 0.026, 0.062), glowM, 0, 0, 0.34, { outline: false });
    for (let i = 0; i < 3; i++) mkMesh(g, G.octa(0.024), glowM, 0, 0, 0.52 + i * 0.22, { outline: false, rot: [0, 0, Math.PI / 4] });
    // side wing quillons
    for (const s of [-1, 1]) mkMesh(g, G.cone(0.036, 0.2, 8), goldMat, s * 0.08, 0, 0.2, { outline: false, rot: [Math.PI / 2, 0, s * 0.5] });
    tip.position.set(0, 0, 1.55);
    baseRotX = -1.05;
  } else if (classId === 'twinblade') {
    mkMesh(g, G.cyl(0.026, 0.028, 0.26, 10), darkMat, 0, 0, -0.02, { rot: [Math.PI / 2, 0, 0], outlineScale: 1.12 });
    for (const z of [-0.12, -0.04, 0.04]) mkMesh(g, G.torus(0.03, 0.008, 5, 14), goldMat, 0, 0, z, { outline: false });
    mkMesh(g, G.octa(0.045), glowM, 0, 0, -0.17, { outline: false });
    mkMesh(g, crescentGeo(0.105, 0.02, Math.PI * 0.9), goldMat, 0, 0, 0.1, { outlineScale: 1.12 });
    mkMesh(g, G.octa(0.036), glowM, 0, 0, 0.14, { outline: false });
    mkMesh(g, bladeGeo(0.86, 0.062, 0.032), mainMat, 0, 0, 0.13, { outlineScale: 1.045 });
    mkMesh(g, bladeGeo(0.64, 0.017, 0.04), glowM, 0, 0, 0.26, { outline: false });
    for (const s of [-1, 1]) mkMesh(g, G.cone(0.024, 0.13, 8), goldMat, s * 0.05, 0, 0.15, { outline: false, rot: [Math.PI / 2, 0, s * 0.55] });
    tip.position.set(0, 0, 1.02);
    baseRotX = -0.95;
  } else if (classId === 'mage') {
    // tapered shaft with golden rings
    mkMesh(g, G.lathe([[0.036, -0.62], [0.028, -0.34], [0.03, 0.1], [0.036, 0.62], [0.042, 0.9]], 12), woodMat, 0, 0, 0, { outlineScale: 1.1 });
    for (const y of [-0.56, -0.2, 0.28, 0.72]) mkMesh(g, G.torus(0.04, 0.011, 5, 16), goldMat, 0, y, 0, { outline: false, rot: [Math.PI / 2, 0, 0] });
    mkMesh(g, G.octa(0.055), glowM, 0, -0.68, 0, { outline: false });
    // golden crescent cradle
    mkMesh(g, G.torus(0.19, 0.026, 7, 24, Math.PI * 1.45), goldMat, 0, 1.07, 0, { outlineScale: 1.12, rot: [Math.PI / 2, 0, Math.PI * 0.3] });
    // crystal core + orbiting rune ring
    mkMesh(g, G.octa(0.115), glowM, 0, 1.08, 0.01, { outline: false, scale: [1, 1.35, 1] });
    mkMesh(g, G.torus(0.135, 0.012, 5, 22), glowM, 0, 1.08, 0, { outline: false, rot: [Math.PI / 2, 0, 0] });
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      mkMesh(g, G.octa(0.026), goldMat, Math.cos(a) * 0.17, 1.08 + Math.sin(a) * 0.05, Math.sin(a) * 0.17, { outline: false });
    }
    mkMesh(g, G.torus(0.085, 0.018, 6, 18), goldMat, 0, 0.92, 0, { outline: false, rot: [Math.PI / 2, 0, 0] });
    const sp = glowSprite(g, skin.glow, 1.45, 0, 1.08, 0, 0.85);
    mats.weaponGlows.push(sp);
    tip.position.set(0, 1.22, 0.08);
    baseRotX = 0.0;
  } else if (classId === 'archer') {
    // recurve bow: sweeping arc limbs + string + arrow rest
    const arc = bowArcGeo(0.68, 0.03, 2.15, 28);
    mkMesh(g, arc, mainMat, 0, 0, 0, { outlineScale: 1.08 });
    const tipY = 0.68 * Math.sin(1.075);
    const tipZ = 0.68 * (Math.cos(1.075) - 1);
    // inner lime limbs (lighter chord)
    mkMesh(g, bowArcGeo(0.6, 0.018, 2.0, 22), glowM, 0, 0, 0.02, { outline: false });
    // grip wrap
    mkMesh(g, G.capsule(0.042, 0.2, 8, 4), darkMat, 0, 0, 0.03, { outlineScale: 1.1 });
    for (const y of [-0.09, 0.09]) mkMesh(g, G.torus(0.046, 0.01, 5, 16), goldMat, 0, y, 0.03, { outline: false });
    // limb tip crystals
    for (const s of [-1, 1]) {
      mkMesh(g, G.octa(0.05), glowM, 0, s * tipY, tipZ, { outline: false, scale: [1, 1.3, 1] });
      mkMesh(g, G.sphere(0.032, 8, 6), goldMat, 0, s * (tipY - 0.03), tipZ - 0.01, { outline: false });
    }
    // string
    mkMesh(g, G.cyl(0.008, 0.008, tipY * 2, 6), glowM, 0, 0, tipZ, { outline: false });
    // arrow rest / sight
    mkMesh(g, G.cone(0.028, 0.12, 8), goldMat, 0.05, 0.02, 0.1, { outline: false, rot: [Math.PI / 2, 0, 0] });
    tip.position.set(0, 0, 0.62);
    baseRotX = 0.15;
  } else if (classId === 'tank') {
    // warhammer: shaft + banded drum head with rune core
    mkMesh(g, G.cyl(0.032, 0.036, 0.98, 10), darkMat, 0, 0, 0.4, { rot: [Math.PI / 2, 0, 0], outlineScale: 1.1 });
    for (const z of [0.1, 0.42, 0.72]) mkMesh(g, G.torus(0.04, 0.011, 5, 14), goldMat, 0, 0, z, { outline: false });
    mkMesh(g, G.octa(0.05), glowM, 0, 0, -0.13, { outline: false });
    // hammer head: octagonal drum along X with flared caps
    mkMesh(g, G.cyl(0.135, 0.135, 0.32, 10), mainMat, 0, 0, 1.0, { rot: [0, 0, Math.PI / 2], outlineScale: 1.07 });
    for (const s of [-1, 1]) {
      mkMesh(g, G.cyl(0.1, 0.155, 0.075, 10), mainMat, s * 0.195, 0, 1.0, { rot: [0, 0, s * Math.PI / 2], outlineScale: 1.08 });
      mkMesh(g, G.octa(0.05), glowM, s * 0.245, 0, 1.0, { outline: false });
    }
    mkMesh(g, G.torus(0.145, 0.024, 6, 20), goldMat, 0, 0, 1.0, { outline: false, rot: [0, Math.PI / 2, 0] });
    mkMesh(g, G.torus(0.06, 0.022, 6, 18), glowM, 0, 0, 1.0, { outline: false, rot: [0, Math.PI / 2, 0] });
    mkMesh(g, G.sphere(0.07, 10, 8), goldMat, 0, 0, 1.0, { outline: false });
    mkMesh(g, G.cone(0.05, 0.16, 8), goldMat, 0, 0.17, 1.0, { outline: false });
    tip.position.set(0, 0, 1.12);
    baseRotX = -1.0;
  } else if (classId === 'cleric') {
    // sacred mace: golden shaft + radiant sun-head with glowing cross
    mkMesh(g, G.cyl(0.03, 0.034, 0.86, 10), goldMat, 0, 0, 0.32, { rot: [Math.PI / 2, 0, 0], outlineScale: 1.1 });
    for (const z of [0.0, 0.34, 0.62]) mkMesh(g, G.torus(0.04, 0.011, 5, 14), ownMat(0xd8b256), 0, 0, z, { outline: false });
    mkMesh(g, G.octa(0.05), glowM, 0, 0, -0.15, { outline: false });
    // sun disc head
    mkMesh(g, G.torus(0.17, 0.032, 7, 24), mainMat, 0, 0, 0.9, { outlineScale: 1.1 });
    mkMesh(g, G.sphere(0.095, 14, 10), glowM, 0, 0, 0.9, { outline: false });
    mkMesh(g, G.capsule(0.022, 0.3, 8, 3), glowM, 0, 0, 0.92, { rot: [0, 0, Math.PI / 2], outline: false });
    mkMesh(g, G.capsule(0.022, 0.3, 8, 3), glowM, 0, 0, 0.92, { outline: false });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      mkMesh(g, G.cone(0.03, 0.12, 6), goldMat, Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0.88, { outline: false, rot: [0, 0, a - Math.PI / 2] });
    }
    mkMesh(g, G.torus(0.14, 0.014, 5, 22), glowM, 0, 0, 0.84, { outline: false });
    const sp = glowSprite(g, skin.glow, 1.25, 0, 0, 0.95, 0.85);
    mats.weaponGlows.push(sp);
    tip.position.set(0, 0, 1.04);
    baseRotX = -1.0;
  }
  g.add(tip);
  g.userData = { tip, baseRotX };
  return g;
}

function buildShield(themeColor, skin, mats) {
  const g = new THREE.Group();
  const faceMat = ownMat(shadeHex(themeColor, 0.95));
  const rimMat = ownMat(GOLD);
  const glowM = ownGlow(skin.glow);
  mats.armorMats.push({ m: faceMat, k: 0.95 });
  mats.trimMats.push(rimMat);
  mats.weaponGlow.push(glowM);

  const shieldShape = (scale = 1) => {
    const s = new THREE.Shape();
    const w = 0.34 * scale, h = 0.4 * scale;
    s.moveTo(-w, h * 0.98);
    s.quadraticCurveTo(0, h * 1.12, w, h * 0.98);
    s.bezierCurveTo(w * 1.08, h * 0.35, w * 0.86, -h * 0.35, 0, -h * 1.18);
    s.bezierCurveTo(-w * 0.86, -h * 0.35, -w * 1.08, h * 0.35, -w, h * 0.98);
    s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.05 * scale, bevelEnabled: true, bevelThickness: 0.016, bevelSize: 0.02, bevelSegments: 2, curveSegments: 14 });
    geo.translate(0, 0, -0.025 * scale);
    return geo;
  };
  // gold rim (slightly larger, behind) + face plate
  mkMesh(g, shieldShape(1.1), rimMat, 0, 0.02, -0.012, { outlineScale: 1.05 });
  mkMesh(g, shieldShape(1.0), faceMat, 0, 0.02, 0.0, { outline: false });
  // central boss + emblem ring + glowing core
  mkMesh(g, G.torus(0.15, 0.028, 7, 22), rimMat, 0, 0.06, 0.05, { outline: false });
  mkMesh(g, G.sphere(0.075, 12, 8), glowM, 0, 0.06, 0.055, { outline: false, scale: [1, 1, 0.55] });
  mkMesh(g, G.octa(0.055), rimMat, 0, 0.06, 0.075, { outline: false, scale: [1, 1, 0.5] });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    mkMesh(g, G.octa(0.035), glowM, Math.cos(a) * 0.2, 0.06 + Math.sin(a) * 0.24, 0.05, { outline: false, scale: [1, 1, 0.5] });
  }
  return g;
}

// ============================================================================
// createCharacter
// ============================================================================
export function createCharacter({
  classId = 'greatsword', gender = 'f', name = '', skin = null, theme = null, wing = null,
  isNpc = false, npcColors = null, skinOverride = null,
} = {}) {
  const female = gender === 'f';
  const sw = female ? 0.9 : 1.0;          // shoulder width factor
  const root = new THREE.Group();
  root.name = `char_${classId}`;
  const body = new THREE.Group();
  root.add(body);
  const hips = new THREE.Group();
  hips.position.y = HIP_Y;
  body.add(hips);

  const mats = {
    armorMats: [], trimMats: [], weaponMain: [], weaponGlow: [], weaponGlows: [],
  };
  const themeColor = theme ? theme.color : 0x9fb4ce;
  const skinColor = skinOverride ? skinOverride.main : (skin ? skin.main : 0xdce8ff);
  const glowColor = skinOverride ? skinOverride.glow : (skin ? skin.glow : 0x9bc4ff);
  const suitColor = isNpc && npcColors ? npcColors.suit : SUIT;
  const capeColor = isNpc && npcColors ? npcColors.cape : shadeHex(themeColor, 0.6);
  const hairColor = HAIR_COLOR[classId] ?? HAIR_COLOR.npc;

  const suitMat = ownMat(suitColor);
  const suitDarkMat = ownMat(shadeHex(suitColor, 0.72));
  const goldMat = ownMat(GOLD);
  const bootMat = ownMat(BOOT);
  const skinMat = ownMat(SKIN);
  const hairMat = ownMat(hairColor);
  const capeMat = ownMat(capeColor, { side: THREE.DoubleSide });

  const glowMats = [];
  const armorMatCache = new Map();
  const addArmorMat = (k = 1, color = themeColor, opts = {}) => {
    const key = `${k}|${opts.side === THREE.DoubleSide ? 'd' : 'f'}`;
    if (armorMatCache.has(key)) return armorMatCache.get(key);
    const m = ownMat(shadeHex(color, k), opts);
    mats.armorMats.push({ m, k });
    armorMatCache.set(key, m);
    return m;
  };
  let bodyGlowMat = null;
  const addGlowMat = (color = glowColor) => {
    if (!bodyGlowMat) { bodyGlowMat = ownGlow(color); glowMats.push(bodyGlowMat); }
    return bodyGlowMat;
  };

  // ==========================================================================
  // Legs (hip joint at local y = 0)
  // ==========================================================================
  const legX = female ? 0.088 : 0.098;
  const legL = new THREE.Group(); legL.position.set(-legX, 0, 0); hips.add(legL);
  const legR = new THREE.Group(); legR.position.set(legX, 0, 0); hips.add(legR);
  const thighKneeY = -0.48;
  const mkLeg = (grp, side) => {
    // thigh (suit)
    mkMesh(grp, G.capsule(0.068, 0.3, 10, 5), suitMat, 0, -0.22, 0, { scale: [1.0, 1.0, 0.96], outlineScale: 1.075 });
    // front thigh armor plate (curved shell)
    mkMesh(grp, G.cyl(0.08, 0.068, 0.24, 14, true, -0.95, 1.9), addArmorMat(0.95, themeColor, { side: THREE.DoubleSide }), 0, -0.16, 0.004, { outline: false });
    // gold knee/thigh band
    mkMesh(grp, G.torus(0.072, 0.012, 5, 18), goldMat, 0, -0.3, 0, { outline: false, rot: [Math.PI / 2, 0, 0], scale: [1, 1, 0.95] });

    const knee = new THREE.Group(); knee.position.set(0, thighKneeY, 0); grp.add(knee);
    // knee guard
    mkMesh(knee, G.sphere(0.062, 12, 8), addArmorMat(1.0), 0, 0.0, 0.03, { scale: [0.95, 1.2, 0.9], outlineScale: 1.09 });
    mkMesh(knee, G.octa(0.026), addGlowMat(), 0, 0.0, 0.083, { outline: false });
    // shin (suit)
    mkMesh(knee, G.capsule(0.05, 0.26, 10, 5), suitMat, 0, -0.2, 0, { outlineScale: 1.08 });
    // greave (flared lathe shell)
    mkMesh(knee, G.lathe([[0.05, -0.43], [0.056, -0.38], [0.064, -0.28], [0.078, -0.1], [0.068, -0.02]], 14), addArmorMat(0.92, themeColor, { side: THREE.DoubleSide }), 0, 0, 0, { outlineScale: 1.06 });
    mkMesh(knee, G.torus(0.072, 0.013, 5, 18), goldMat, 0, -0.05, 0, { outline: false, rot: [Math.PI / 2, 0, 0] });
    // ankle cuff + rounded boot
    mkMesh(knee, G.cyl(0.058, 0.064, 0.07, 12), bootMat, 0, -0.43, 0.01, { outlineScale: 1.08 });
    mkMesh(knee, G.sphere(0.058, 14, 10), bootMat, 0, -0.478, 0.055, { scale: [0.94, 0.78, 1.72], outlineScale: 1.08 });
    mkMesh(knee, G.sphere(0.05, 12, 8), bootMat, 0, -0.468, -0.035, { scale: [0.95, 0.82, 0.9], outlineScale: 1.08 });
    mkMesh(knee, G.torus(0.05, 0.01, 5, 16), goldMat, 0, -0.43, 0.02, { outline: false, rot: [Math.PI / 2, 0, 0] });
    return { knee };
  };
  const legLk = mkLeg(legL, -1);
  const legRk = mkLeg(legR, 1);

  // ==========================================================================
  // Torso (lathe silhouette — slim waist, shaped bust/chest, elliptical depth)
  // ==========================================================================
  const torsoPts = female
    ? [[0.148, -0.075], [0.16, -0.03], [0.15, 0.03], [0.112, 0.085], [0.103, 0.12], [0.112, 0.17], [0.132, 0.23], [0.15, 0.3], [0.155, 0.37], [0.136, 0.43], [0.088, 0.47], [0.064, 0.5], [0.056, 0.56]]
    : [[0.152, -0.075], [0.162, -0.03], [0.154, 0.03], [0.132, 0.085], [0.126, 0.13], [0.14, 0.19], [0.168, 0.26], [0.19, 0.34], [0.19, 0.42], [0.155, 0.47], [0.1, 0.5], [0.068, 0.53], [0.058, 0.58]];
  const torsoMat = addArmorMat(0.62, themeColor, { side: THREE.DoubleSide });
  mkMesh(hips, G.lathe(torsoPts, 18), torsoMat, 0, 0, 0, { scale: [1, 1, 0.78], outlineScale: 1.055 });

  // cuirass — breastplate shell wrapping the chest (bigger radius, armour colour)
  const cuirassPts = female
    ? [[0.125, 0.17], [0.145, 0.22], [0.162, 0.28], [0.168, 0.34], [0.155, 0.4], [0.125, 0.44], [0.085, 0.465]]
    : [[0.145, 0.18], [0.168, 0.24], [0.192, 0.31], [0.205, 0.38], [0.195, 0.43], [0.16, 0.47], [0.105, 0.5]];
  mkMesh(hips, G.lathe(cuirassPts, 18), addArmorMat(1.0, themeColor, { side: THREE.DoubleSide }), 0, 0, 0, { scale: [1, 1, 0.8], outlineScale: 1.05 });
  // breastplate trim: V-cut gold collar & chest gem
  mkMesh(hips, G.torus(0.105, 0.022, 7, 26), goldMat, 0, 0.445, 0, { rot: [Math.PI / 2, 0, 0], scale: [1, 0.82, 1], outline: false });
  const chestGemMat = addGlowMat();
  mkMesh(hips, G.octa(0.055), chestGemMat, 0, 0.31, 0.132, { outline: false, scale: [0.85, 1.15, 0.5] });
  mkMesh(hips, G.torus(0.075, 0.016, 6, 20), goldMat, 0, 0.31, 0.126, { outline: false, scale: [0.85, 1.15, 1] });
  // belt + buckle
  mkMesh(hips, G.torus(0.118 * (female ? 1 : 1.08), 0.026, 7, 26), ownMat(0x3a2f28), 0, 0.095, 0, { rot: [Math.PI / 2, 0, 0], scale: [1, 0.8, 1], outlineScale: 1.06 });
  mkMesh(hips, G.torus(0.042, 0.014, 6, 18), goldMat, 0, 0.095, 0.098, { outline: false });
  mkMesh(hips, G.octa(0.03), addGlowMat(), 0, 0.095, 0.105, { outline: false, scale: [1, 1, 0.5] });

  // ---- lower body: flared battle skirt (f) / long coat panels (m) -------------
  if (female) {
    const skirtMat = addArmorMat(0.86, themeColor, { side: THREE.DoubleSide });
    mkMesh(hips, G.lathe([[0.262, -0.3], [0.25, -0.25], [0.22, -0.17], [0.185, -0.07], [0.15, 0.02], [0.115, 0.09]], 18), skirtMat, 0, 0, 0, { scale: [1, 1, 0.84], outlineScale: 1.05 });
    // gold hem ring
    mkMesh(hips, G.torus(0.255, 0.016, 6, 30), goldMat, 0, -0.295, 0, { rot: [Math.PI / 2, 0, 0], scale: [1, 0.84, 1], outline: false });
    // front cloth tabard + back tail (cloth colour)
    mkMesh(hips, G.lathe([[0.235, -0.42], [0.225, -0.3], [0.2, -0.14], [0.16, 0.0], [0.122, 0.08]], 8, -0.34, 0.68), capeMat, 0, 0, 0, { scale: [1, 1, 0.86], outline: false });
    mkMesh(hips, G.lathe([[0.25, -0.46], [0.24, -0.32], [0.21, -0.16], [0.165, 0.0], [0.125, 0.08]], 8, Math.PI - 0.4, 0.8), capeMat, 0, 0, 0, { scale: [1, 1, 0.86], outline: false });
  } else {
    // long coat: side armour tassets + front/back cloth tails
    for (const s of [-1, 1]) {
      mkMesh(hips, G.lathe([[0.185, -0.24], [0.19, -0.14], [0.175, 0.0], [0.15, 0.1]], 6, s > 0 ? Math.PI * 0.5 - 0.5 : Math.PI * 1.5 - 0.5, 1.0), addArmorMat(0.95, themeColor, { side: THREE.DoubleSide }), 0, 0, 0, { scale: [1, 1, 0.8], outline: false });
    }
    mkMesh(hips, G.lathe([[0.23, -0.46], [0.22, -0.34], [0.195, -0.16], [0.165, 0.0], [0.14, 0.09]], 8, -0.42, 0.84), capeMat, 0, 0, 0, { scale: [1, 1, 0.82], outline: false });
    mkMesh(hips, G.lathe([[0.26, -0.5], [0.25, -0.36], [0.22, -0.18], [0.18, 0.0], [0.15, 0.09]], 8, Math.PI - 0.46, 0.92), capeMat, 0, 0, 0, { scale: [1, 1, 0.82], outline: false });
  }

  // ==========================================================================
  // Arms (shoulder joint at local y = 0.455)
  // ==========================================================================
  const shoulderX = (female ? 0.185 : 0.215) * sw;
  const armY = 0.45;
  const armL = new THREE.Group(); armL.position.set(-shoulderX, armY, 0); hips.add(armL);
  const armR = new THREE.Group(); armR.position.set(shoulderX, armY, 0); hips.add(armR);
  const mkArm = (grp, side) => {
    // layered rounded pauldron (cap + second layer + gold rim)
    mkMesh(grp, G.hemi(0.098, 14, 8, Math.PI * 0.56), addArmorMat(1.0, themeColor, { side: THREE.DoubleSide }), side * 0.015, 0.026, 0, { scale: [1.18, 0.95, 1.16], outlineScale: 1.075 });
    mkMesh(grp, G.hemi(0.082, 12, 6, Math.PI * 0.52), addArmorMat(0.84, themeColor, { side: THREE.DoubleSide }), side * 0.06, -0.03, 0, { scale: [1.0, 0.86, 1.1], outlineScale: 1.08 });
    mkMesh(grp, G.torus(0.095, 0.014, 6, 20), goldMat, side * 0.012, 0.01, 0, { rot: [Math.PI / 2, 0, 0], scale: [1.12, 1.12, 1], outline: false });
    mkMesh(grp, G.octa(0.03), addGlowMat(), side * 0.1, 0.045, 0, { outline: false });
    // upper arm (suit capsule) + sleeve ring
    mkMesh(grp, G.capsule(0.048, 0.17, 8, 4), suitMat, 0, -0.115, 0, { outlineScale: 1.1 });
    mkMesh(grp, G.cyl(0.058, 0.05, 0.09, 12, true), addArmorMat(0.9, themeColor, { side: THREE.DoubleSide }), 0, -0.17, 0, { outline: false });
    mkMesh(grp, G.torus(0.052, 0.011, 5, 16), goldMat, 0, -0.215, 0, { outline: false, rot: [Math.PI / 2, 0, 0] });

    const elbow = new THREE.Group(); elbow.position.set(0, -0.26, 0); grp.add(elbow);
    // elbow guard
    mkMesh(elbow, G.sphere(0.048, 10, 8), addArmorMat(0.95), 0, 0.0, -0.012, { scale: [0.95, 1.0, 0.95], outlineScale: 1.12 });
    // forearm (suit) + flared gauntlet
    mkMesh(elbow, G.capsule(0.042, 0.15, 8, 4), suitMat, 0, -0.1, 0, { outlineScale: 1.11 });
    mkMesh(elbow, G.lathe([[0.07, -0.2], [0.064, -0.15], [0.056, -0.06], [0.05, 0.01]], 14), addArmorMat(0.95, themeColor, { side: THREE.DoubleSide }), 0, 0, 0, { outlineScale: 1.07 });
    mkMesh(elbow, G.torus(0.062, 0.013, 5, 18), goldMat, 0, -0.2, 0, { outline: false, rot: [Math.PI / 2, 0, 0] });
    // hand
    mkMesh(elbow, G.sphere(0.052, 12, 9), skinMat, 0, -0.238, 0.008, { scale: [0.9, 1.06, 0.95], outlineScale: 1.1 });
    return elbow;
  };
  const elbowL = mkArm(armL, -1);
  const elbowR = mkArm(armR, 1);

  // ==========================================================================
  // Cape (curved cloth shell hanging from the shoulders)
  // ==========================================================================
  const cape = new THREE.Group(); cape.position.set(0, 0.455, -0.1); hips.add(cape);
  const capePts = [[0.335, -1.0], [0.335, -0.96], [0.315, -0.84], [0.265, -0.58], [0.215, -0.32], [0.175, -0.1], [0.155, 0.02]];
  mkMesh(cape, G.lathe(capePts, 12, Math.PI - 0.72, 1.44), capeMat, 0, 0, 0, { scale: [1, 1, 0.62], outline: false });
  mkMesh(cape, G.lathe([[0.338, -0.985], [0.32, -0.92]], 12, Math.PI - 0.72, 1.44), goldMat, 0, 0, 0, { scale: [1, 1, 0.62], outline: false });
  // cape clasps on the chest
  for (const s of [-1, 1]) mkMesh(hips, G.sphere(0.03, 8, 6), goldMat, s * 0.085, 0.45, 0.115, { outline: false });

  // ==========================================================================
  // Neck + Head + Face + Hair
  // ==========================================================================
  mkMesh(hips, G.cyl(0.05, 0.058, 0.15, 12), ownMat(shadeHex(SKIN, 0.9)), 0, 0.6, 0, { outline: false, outlineScale: 1.1 });
  const head = new THREE.Group(); head.position.set(0, 0.8, 0); hips.add(head);

  // face sphere (high-res canvas texture: anime eyes / brows / mouth)
  let faceTex = makeFaceTexture(classId, gender, glowColor, hairColor);
  const faceMat = new THREE.MeshBasicMaterial({ map: faceTex });
  mkMesh(head, new THREE.SphereGeometry(0.2, 24, 18), faceMat, 0, 0, 0, { scale: [0.95, 1.03, 0.96], outlineScale: 1.045 });
  const faceGlow = glowSprite(head, glowColor, 0.28, 0, -0.01, 0.19, 0.14);

  // ---- hair ----------------------------------------------------------------
  const hairPivots = [];
  const addHairStrand = (parent, pts, r0, { flat = 1, outlineScale = 1.14, tubular = 12, radial = 6 } = {}) => {
    const { geo, center } = strandGeo(pts, r0, { tubular, radial, flatten: flat });
    return mkMesh(parent, geo, hairMat, center.x, center.y, center.z, { outline: true, outlineScale });
  };
  const addHairPivot = (pivot, strands, { ph = 0, f = 2.0, amp = 1 } = {}) => {
    const g = new THREE.Group(); g.position.set(pivot[0], pivot[1], pivot[2]); head.add(g);
    for (const s of strands) addHairStrand(g, s.pts, s.r, { flat: s.flat ?? 1, tubular: s.tubular || 12 });
    hairPivots.push({ g, ph, f, amp });
    return g;
  };

  // rounded hair cap hugging the skull (shifted up/back so the face pokes out in front)
  mkMesh(head, G.sphere(0.214, 16, 12), hairMat, 0, 0.034, -0.03, { scale: [1.015, 1.0, 1.0], outlineScale: 1.04 });
  // nape / back volume
  mkMesh(head, G.sphere(0.18, 12, 10), hairMat, 0, -0.055, -0.085, { scale: [1.0, 1.15, 0.85], outlineScale: 1.05 });

  const bangSets = {
    // swept bangs with centre parting (feminine)
    sweptF: [
      { pts: [[0.035, 0.17, 0.105], [0.075, 0.132, 0.168], [0.12, 0.078, 0.178], [0.158, 0.02, 0.142]], r: 0.062, flat: 0.55 },
      { pts: [[-0.035, 0.17, 0.105], [-0.07, 0.128, 0.17], [-0.116, 0.072, 0.178], [-0.152, 0.014, 0.145]], r: 0.058, flat: 0.55 },
      { pts: [[0.002, 0.178, 0.118], [0.012, 0.125, 0.184], [0.004, 0.056, 0.2], [-0.02, -0.006, 0.193]], r: 0.044, flat: 0.5 },
      { pts: [[-0.005, 0.178, 0.118], [-0.04, 0.14, 0.178], [-0.07, 0.08, 0.188], [-0.09, 0.03, 0.18]], r: 0.04, flat: 0.5 },
      { pts: [[0.095, 0.16, 0.098], [0.14, 0.1, 0.14], [0.172, 0.032, 0.13], [0.188, -0.04, 0.1]], r: 0.05, flat: 0.6 },
      { pts: [[-0.095, 0.16, 0.098], [-0.14, 0.1, 0.14], [-0.172, 0.032, 0.13], [-0.188, -0.04, 0.1]], r: 0.05, flat: 0.6 },
    ],
    // short spiky / swept (masculine)
    spikyM: [
      { pts: [[0.03, 0.16, 0.11], [0.07, 0.14, 0.168], [0.11, 0.09, 0.178], [0.13, 0.035, 0.165]], r: 0.055, flat: 0.6 },
      { pts: [[-0.03, 0.16, 0.11], [-0.07, 0.12, 0.17], [-0.105, 0.07, 0.178], [-0.128, 0.015, 0.165]], r: 0.055, flat: 0.6 },
      { pts: [[0.0, 0.175, 0.115], [0.015, 0.14, 0.18], [0.0, 0.07, 0.197], [-0.03, 0.02, 0.192]], r: 0.048, flat: 0.55 },
      { pts: [[0.06, 0.19, 0.04], [0.11, 0.2, 0.08], [0.15, 0.17, 0.1], [0.165, 0.11, 0.1]], r: 0.05, flat: 0.7 },
      { pts: [[-0.06, 0.19, 0.04], [-0.11, 0.2, 0.08], [-0.15, 0.17, 0.1], [-0.165, 0.11, 0.1]], r: 0.05, flat: 0.7 },
      { pts: [[0.02, 0.21, -0.03], [0.05, 0.25, -0.02], [0.08, 0.24, 0.02], [0.09, 0.19, 0.05]], r: 0.05, flat: 0.75 },
      { pts: [[-0.02, 0.21, -0.03], [-0.03, 0.25, -0.05], [-0.06, 0.24, -0.06], [-0.08, 0.18, -0.04]], r: 0.05, flat: 0.75 },
      { pts: [[0.0, 0.12, -0.15], [0.02, 0.2, -0.17], [0.03, 0.24, -0.15], [0.02, 0.2, -0.1]], r: 0.055, flat: 0.8 },
    ],
  };
  const sideLockF = { pts: [[0.185, 0.035, 0.045], [0.205, -0.07, 0.055], [0.2, -0.2, 0.05], [0.188, -0.32, 0.04], [0.178, -0.41, 0.03]], r: 0.046, flat: 0.72 };
  const sideLockM = { pts: [[0.18, 0.03, 0.05], [0.196, -0.05, 0.055], [0.192, -0.14, 0.05], [0.182, -0.21, 0.04]], r: 0.042, flat: 0.72 };
  const mirrorStrand = (s) => ({ ...s, pts: s.pts.map(([x, y, z]) => [-x, y, z]) });

  if (classId === 'archer') {
    // hooded ranger: bangs peek out of a curved hood; long side locks
    addHairStrand(head, bangSets[female ? 'sweptF' : 'spikyM'][2].pts, bangSets[female ? 'sweptF' : 'spikyM'][2].r, { flat: 0.55 });
    addHairStrand(head, bangSets[female ? 'sweptF' : 'spikyM'][0].pts, 0.05, { flat: 0.6 });
    addHairStrand(head, mirrorStrand(bangSets[female ? 'sweptF' : 'spikyM'][0]).pts, 0.05, { flat: 0.6 });
    addHairPivot([-0.185, 0.03, 0.04], [female ? sideLockF : sideLockM], { ph: 0.4, f: 2.1, amp: 0.7 });
    addHairPivot([0.185, 0.03, 0.04], [mirrorStrand(female ? sideLockF : sideLockM)], { ph: 1.7, f: 2.1, amp: 0.7 });
    // hood: large back shell with an open face window + pointed peak + gold rim arch
    const hoodMat = ownMat(isNpc && npcColors ? npcColors.cape : 0x2c4a3a, { side: THREE.DoubleSide });
    mats.armorMats.push({ m: hoodMat, k: 1.0, noRecolor: true });
    const hoodGeo = new THREE.SphereGeometry(0.262, 18, 12, Math.PI * 0.5 + 0.62, Math.PI * 2 - 1.24, 0, Math.PI * 0.74);
    mkMesh(head, hoodGeo, hoodMat, 0, 0.01, -0.045, { scale: [1.02, 1.0, 1.04], outlineScale: 1.04 });
    mkMesh(head, G.cone(0.12, 0.3, 10), hoodMat, 0, 0.13, -0.21, { rot: [-1.15, 0, 0], outlineScale: 1.07 });
    const rimGeo = new THREE.TorusGeometry(0.235, 0.024, 7, 22, Math.PI * 1.08);
    rimGeo.rotateZ(Math.PI / 2 - Math.PI * 1.08 / 2);
    mkMesh(head, rimGeo, goldMat, 0, 0.005, 0.03, { scale: [1.06, 1.06, 1], outline: false });
  } else {
    // bangs
    const bangs = bangSets[female || classId === 'cleric' ? 'sweptF' : 'spikyM'];
    for (const b of bangs) addHairStrand(head, b.pts, b.r, { flat: b.flat ?? 0.6 });
    // side locks (pivoted for sway)
    if (female || classId === 'mage' || classId === 'cleric' || classId === 'greatsword') {
      addHairPivot([-0.185, 0.03, 0.04], [female ? sideLockF : sideLockM], { ph: 0.3, f: 2.2, amp: 0.75 });
      addHairPivot([0.185, 0.03, 0.04], [mirrorStrand(female ? sideLockF : sideLockM)], { ph: 1.5, f: 2.2, amp: 0.75 });
    }

    if (female) {
      if (classId === 'twinblade') {
        // high twin-tails (flowing whips) + gold hair ties
        for (const s of [-1, 1]) {
          addHairPivot([s * 0.125, 0.115, -0.11], [
            { pts: [[0, 0.0, 0.0], [s * 0.1, 0.03, -0.07], [s * 0.17, -0.03, -0.19], [s * 0.18, -0.22, -0.29], [s * 0.15, -0.46, -0.32], [s * 0.1, -0.68, -0.25], [s * 0.06, -0.8, -0.16]], r: 0.08, flat: 0.9 },
            { pts: [[0, -0.01, -0.02], [s * 0.14, -0.06, -0.12], [s * 0.2, -0.18, -0.2], [s * 0.21, -0.38, -0.22], [s * 0.18, -0.58, -0.17]], r: 0.055, flat: 0.85 },
            { pts: [[0, 0.01, 0.02], [s * 0.06, 0.03, -0.05], [s * 0.1, -0.04, -0.13], [s * 0.09, -0.18, -0.17]], r: 0.04, flat: 0.8 },
          ], { ph: s > 0 ? 0.6 : 2.2, f: 1.9, amp: 1.15 });
          mkMesh(head, G.torus(0.05, 0.018, 6, 16), goldMat, s * 0.135, 0.135, -0.115, { rot: [0.4, 0, s * 0.9], outline: false });
        }
      } else if (classId === 'tank') {
        // shoulder-length bob + golden headband
        addHairPivot([0, 0.0, -0.12], [
          { pts: [[0, 0.02, -0.06], [0, -0.1, -0.16], [0, -0.24, -0.17], [0, -0.34, -0.13]], r: 0.11, flat: 0.7 },
        ], { ph: 0.2, f: 1.8, amp: 0.5 });
        for (const s of [-1, 1]) {
          addHairPivot([s * 0.14, 0.02, -0.06], [
            { pts: [[0, 0.0, 0.0], [s * 0.05, -0.1, -0.06], [s * 0.055, -0.22, -0.06], [s * 0.03, -0.31, -0.03]], r: 0.075, flat: 0.75 },
            { pts: [[0, 0.0, 0.05], [s * 0.035, -0.1, 0.03], [s * 0.04, -0.2, 0.01], [s * 0.02, -0.27, 0.0]], r: 0.055, flat: 0.7 },
          ], { ph: s > 0 ? 1.1 : 2.4, f: 2.0, amp: 0.8 });
        }
        mkMesh(head, G.torus(0.2, 0.02, 6, 24), goldMat, 0, 0.1, -0.01, { rot: [Math.PI / 2 - 0.12, 0, 0], scale: [1.02, 1.02, 1], outline: false });
        mkMesh(head, G.octa(0.032), addGlowMat(), 0, 0.115, 0.195, { outline: false });
      } else {
        // long flowing back hair (greatsword / mage / cleric)
        addHairPivot([0, 0.03, -0.15], [
          { pts: [[0, 0.03, -0.02], [0, -0.14, -0.11], [0, -0.38, -0.14], [0, -0.58, -0.11], [0, -0.74, -0.05]], r: 0.115, flat: 0.72 },
          { pts: [[-0.1, 0.02, -0.0], [-0.14, -0.14, -0.08], [-0.155, -0.36, -0.1], [-0.145, -0.54, -0.07]], r: 0.08, flat: 0.72 },
          { pts: [[0.1, 0.02, -0.0], [0.14, -0.14, -0.08], [0.155, -0.36, -0.1], [0.145, -0.54, -0.07]], r: 0.08, flat: 0.72 },
          { pts: [[-0.18, 0.01, 0.05], [-0.205, -0.14, 0.01], [-0.21, -0.32, 0.0], [-0.195, -0.47, 0.02]], r: 0.06, flat: 0.72 },
          { pts: [[0.18, 0.01, 0.05], [0.205, -0.14, 0.01], [0.21, -0.32, 0.0], [0.195, -0.47, 0.02]], r: 0.06, flat: 0.72 },
        ], { ph: 0.5, f: 1.7, amp: 1.0 });
        if (classId === 'mage') {
          // circlet + gem
          mkMesh(head, G.torus(0.208, 0.018, 6, 26), goldMat, 0, 0.085, -0.005, { rot: [Math.PI / 2 - 0.1, 0, 0], scale: [1.0, 1.0, 1], outline: false });
          mkMesh(head, G.octa(0.04), addGlowMat(), 0, 0.1, 0.196, { outline: false, scale: [0.9, 1.25, 0.6] });
        }
      }
    } else {
      // masculine back hair: short swept
      addHairPivot([0, 0.02, -0.14], [
        { pts: [[0, 0.02, 0.0], [0, -0.08, -0.08], [0, -0.19, -0.08], [0, -0.25, -0.05]], r: 0.09, flat: 0.75 },
        { pts: [[-0.12, 0.01, -0.02], [-0.15, -0.08, -0.06], [-0.15, -0.18, -0.04]], r: 0.06, flat: 0.75 },
        { pts: [[0.12, 0.01, -0.02], [0.15, -0.08, -0.06], [0.15, -0.18, -0.04]], r: 0.06, flat: 0.75 },
      ], { ph: 0.8, f: 2.0, amp: 0.5 });
      if (classId === 'mage' || classId === 'cleric') {
        mkMesh(head, G.torus(0.208, 0.018, 6, 26), goldMat, 0, 0.085, -0.005, { rot: [Math.PI / 2 - 0.1, 0, 0], outline: false });
        mkMesh(head, G.octa(0.038), addGlowMat(), 0, 0.1, 0.196, { outline: false, scale: [0.9, 1.25, 0.6] });
      }
    }
  }
  if (classId === 'cleric') {
    // halo floating above the head
    const halo = mkMesh(head, G.torus(0.21, 0.026, 6, 26), glowMat(0xffe08a), 0, 0.4, -0.01, { outline: false, rot: [Math.PI / 2, 0, 0] });
    halo.userData.isHalo = true;
    glowSprite(head, 0xffe08a, 0.95, 0, 0.4, -0.01, 0.6);
  }

  // ==========================================================================
  // Weapon / offhand
  // ==========================================================================
  const weaponR = new THREE.Group();
  elbowR.add(weaponR);
  weaponR.position.set(0, -0.238, 0.008);
  weaponR.rotation.order = 'ZXY'; // Z tilts the weapon outward after the X pitch
  const skinObj = skinOverride || skin || { main: skinColor, glow: glowColor };
  const weapon = buildWeapon(classId, skinObj, mats);
  weaponR.add(weapon);
  weaponR.rotation.x = weapon.userData.baseRotX;
  let weaponL = null;
  if (classId === 'twinblade') {
    weaponL = new THREE.Group();
    elbowL.add(weaponL);
    weaponL.position.set(0, -0.238, 0.008);
    weaponL.rotation.order = 'ZXY';
    const w2 = buildWeapon('twinblade', skinObj, mats);
    weaponL.add(w2);
    weaponL.rotation.x = w2.userData.baseRotX;
    weaponL.userData = w2.userData;
  }
  let shield = null;
  if (classId === 'tank') {
    shield = buildShield(themeColor, skinObj, mats);
    elbowL.add(shield);
    shield.position.set(-0.03, -0.23, 0.09);
    shield.rotation.set(0.05, -0.14, 0);
    shield.scale.setScalar(0.92);
  }

  // ==========================================================================
  // Wings / aura
  // ==========================================================================
  const wingRoot = new THREE.Group();
  wingRoot.position.set(0, 0.42, -0.16);
  hips.add(wingRoot);
  const auraRoot = new THREE.Group();
  root.add(auraRoot);

  const rig = {
    body, hips, legL, legR, kneeL: legLk.knee, kneeR: legRk.knee,
    head, armL, armR, elbowL, elbowR, cape, weaponR, weaponL, weapon, shield, wingRoot, auraRoot,
  };
  const basePose = {
    armRx: -0.22, armRz: 0.12, elbowRx: -0.5, weaponRx: weapon.userData.baseRotX, weaponRz: 0,
    armLx: 0.05, armLz: -0.12, elbowLx: -0.28, weaponLx: weaponL ? weaponL.userData.baseRotX : 0, weaponLz: 0,
    hipY: HIP_Y,
  };
  // per-class idle pose: keep weapons clear of the face and show them off like a figure
  // (weaponRz counter-tilts the weapon back to upright/outward after the arm is raised sideways)
  const CLASS_POSE = {
    greatsword: { armRx: -0.25, armRz: 0.24, elbowRx: -0.42, wR: 0.02, wzR: -0.2, armLx: 0.05, armLz: -0.16, elbowLx: -0.3, wL: 0, wzL: 0 },
    twinblade: { armRx: -0.12, armRz: 0.46, elbowRx: -0.5, wR: 0.42, wzR: -0.58, armLx: -0.12, armLz: -0.46, elbowLx: -0.5, wL: 0.42, wzL: 0.58 },
    mage: { armRx: -0.2, armRz: 0.34, elbowRx: -0.5, wR: 0.42, wzR: -0.36, armLx: 0.06, armLz: -0.16, elbowLx: -0.3, wL: 0, wzL: 0 },
    archer: { armRx: -0.25, armRz: 0.3, elbowRx: -0.55, wR: 0.65, wzR: -0.34, armLx: 0.05, armLz: -0.18, elbowLx: -0.35, wL: 0, wzL: 0 },
    tank: { armRx: -0.3, armRz: 0.32, elbowRx: -0.5, wR: -0.08, wzR: -0.36, armLx: -0.08, armLz: -0.3, elbowLx: -0.72, wL: 0, wzL: 0 },
    cleric: { armRx: -0.25, armRz: 0.36, elbowRx: -0.55, wR: 0.5, wzR: -0.4, armLx: 0.05, armLz: -0.18, elbowLx: -0.3, wL: 0, wzL: 0 },
  };
  const cp = CLASS_POSE[classId] || CLASS_POSE.greatsword;
  Object.assign(basePose, {
    armRx: cp.armRx, armRz: cp.armRz, elbowRx: cp.elbowRx, weaponRx: weapon.userData.baseRotX + cp.wR, weaponRz: cp.wzR,
    armLx: cp.armLx, armLz: cp.armLz, elbowLx: cp.elbowLx, weaponLx: weaponL ? weaponL.userData.baseRotX + cp.wL : 0, weaponLz: cp.wzL,
  });

  const ch = {
    classId, gender, name, isNpc,
    root, rig, mats, weapon, weaponL, shield, hairPivots,
    phase: Math.random() * Math.PI * 2,
    t: 0,
    moveSpeed: 0,
    moving: false,
    state: 'idle', // idle | down | dead | cast | victory
    action: null, // { type, t, dur, ... }
    downAmount: 0,
    hitFlash: 0,
    look: { skin: skinObj, theme, wing },
    _worldPos: new THREE.Vector3(),

    setLook({ skin: nSkin, theme: nTheme, wing: nWing }) {
      if (nSkin) {
        this.look.skin = nSkin;
        for (const m of mats.weaponMain) m.color.setHex(nSkin.main);
        for (const m of mats.weaponGlow) m.color.setHex(nSkin.glow);
        for (const sp of mats.weaponGlows) sp.material.color.setHex(nSkin.glow);
        for (const m of glowMats) m.color.setHex(nSkin.glow);
        faceGlow.material.color.setHex(nSkin.glow);
        // regenerate the canvas face with the new iris colour
        const newTex = makeFaceTexture(classId, gender, nSkin.glow, hairColor);
        if (faceMat.map !== newTex) { faceMat.map = newTex; faceMat.needsUpdate = true; }
      }
      if (nTheme) {
        this.look.theme = nTheme;
        for (const a of mats.armorMats) {
          if (a.noRecolor) continue;
          a.m.color.setHex(shadeHex(nTheme.color, a.k));
        }
        for (const m of mats.trimMats) m.color.setHex(GOLD);
        if (!isNpc) {
          const cc = shadeHex(nTheme.color, 0.6);
          capeMat.color.setHex(cc);
          this._wingTint = nTheme.color;
        }
      }
      if (nWing !== undefined) {
        this.look.wing = nWing;
        this._buildWings(nWing);
      }
    },

    _buildWings(w) {
      while (wingRoot.children.length) {
        const c = wingRoot.children.pop();
        c.traverse?.((o) => { if (o.material && o.material.dispose && o.isSprite) o.material.dispose(); });
        wingRoot.remove(c);
      }
      while (auraRoot.children.length) {
        const c = auraRoot.children.pop();
        c.traverse?.((o) => { if (o.material && o.material.dispose && o.isSprite) o.material.dispose(); });
        auraRoot.remove(c);
      }
      this._auraOrbs = null;
      this._wingGroups = null;
      if (!w || w.kind === 'none') return;
      if (w.kind === 'aura') {
        const ringMat = new THREE.MeshBasicMaterial({ color: w.primary, transparent: true, opacity: 0.85, toneMapped: false, depthWrite: false });
        const ring = new THREE.Mesh(G.torus(0.62, 0.045, 8, 36), ringMat);
        ring.rotation.x = Math.PI / 2; ring.position.y = 0.06;
        auraRoot.add(ring);
        const ring2 = new THREE.Mesh(G.torus(0.42, 0.03, 8, 32), new THREE.MeshBasicMaterial({ color: w.secondary, transparent: true, opacity: 0.7, toneMapped: false, depthWrite: false }));
        ring2.rotation.x = Math.PI / 2; ring2.position.y = 0.09;
        auraRoot.add(ring2);
        glowSprite(auraRoot, w.primary, 2.2, 0, 0.35, 0, 0.28);
        const orbs = new THREE.Group();
        auraRoot.add(orbs);
        for (let i = 0; i < 5; i++) {
          const orb = new THREE.Mesh(G.sphere(0.055, 8, 6), new THREE.MeshBasicMaterial({ color: i % 2 ? w.secondary : w.primary, toneMapped: false }));
          const a = (i / 5) * Math.PI * 2;
          orb.position.set(Math.cos(a) * 0.62, 0.5 + (i % 2) * 0.26, Math.sin(a) * 0.62);
          orbs.add(orb);
        }
        this._auraOrbs = orbs;
        mergeStatic(orbs);
        this._auraRing = ring; this._auraRing2 = ring2;
      } else {
        // curved leaf-shaped feathers in two layered rows per wing
        const featherGeo = new THREE.SphereGeometry(0.1, 8, 12);
        featherGeo.scale(1.0, 4.6, 0.24);
        featherGeo.translate(0, 0.44, 0);
        const groups = [];
        for (const s of [-1, 1]) {
          const wg = new THREE.Group();
          wg.position.set(s * 0.08, 0.02, 0);
          wingRoot.add(wg);
          const matA = new THREE.MeshToonMaterial({ color: w.primary, gradientMap: gradientMap(), emissive: new THREE.Color(w.secondary).multiplyScalar(0.45), emissiveIntensity: 1, side: THREE.DoubleSide });
          const matB = new THREE.MeshToonMaterial({ color: w.secondary, gradientMap: gradientMap(), emissive: new THREE.Color(w.secondary).multiplyScalar(0.35), emissiveIntensity: 1, side: THREE.DoubleSide });
          for (let i = 0; i < 5; i++) {
            const a = 0.34 + i * 0.26; // angle from vertical
            const len = 1.0 + i * 0.14;
            const f = new THREE.Mesh(featherGeo, i % 2 ? matB : matA);
            f.scale.set(1 - i * 0.08, len, 1);
            f.position.set(s * Math.sin(a) * len * 0.62, Math.cos(a) * len * 0.3, -0.025 * i);
            f.rotation.z = -s * a;
            f.rotation.y = s * -0.2;
            wg.add(f);
          }
          // short inner covert row
          for (let i = 0; i < 3; i++) {
            const a = 0.55 + i * 0.32;
            const f = new THREE.Mesh(featherGeo, matB);
            f.scale.set(0.8, 0.62 + i * 0.08, 1);
            f.position.set(s * Math.sin(a) * 0.32, Math.cos(a) * 0.2, 0.02);
            f.rotation.z = -s * a;
            wg.add(f);
          }
          groups.push({ grp: wg, side: s });
          mergeStatic(wg);
        }
        glowSprite(wingRoot, w.primary, 2.0, 0, 0.35, -0.15, 0.32);
        this._wingGroups = groups;
      }
    },

    // ---- action triggers -------------------------------------------------
    playAction(type, dur, extra = {}) {
      this.action = { type, t: 0, dur, ...extra };
    },
    clearAction() { this.action = null; },

    getAction() { return this.action; },
    isBusy() { return !!this.action && ['attack', 'dodge', 'hit', 'down', 'revive'].includes(this.action.type); },

    // ---- per-frame pose ---------------------------------------------------
    update(dt) {
      this.t += dt;
      const t = this.t;
      const r = rig;
      const ap = this.action;

      // defaults every frame
      r.body.position.y = 0; r.body.rotation.set(0, 0, 0); r.body.position.x = 0; r.body.position.z = 0;
      r.hips.position.y = basePose.hipY;
      r.hips.rotation.set(0, 0, 0);
      r.head.rotation.set(0, 0, 0);
      r.legL.rotation.set(0, 0, 0); r.legR.rotation.set(0, 0, 0);
      r.kneeL.rotation.set(0, 0, 0); r.kneeR.rotation.set(0, 0, 0);
      r.armL.rotation.set(basePose.armLx, 0, basePose.armLz);
      r.armR.rotation.set(basePose.armRx, 0, basePose.armRz);
      r.elbowL.rotation.set(basePose.elbowLx, 0, 0);
      r.elbowR.rotation.set(basePose.elbowRx, 0, 0);
      r.cape.rotation.set(0.14, 0, 0);
      r.weaponR.rotation.set(basePose.weaponRx, 0, basePose.weaponRz);
      if (r.weaponL) r.weaponL.rotation.set(basePose.weaponLx, 0, basePose.weaponLz);

      const moving = this.moving && this.moveSpeed > 0.15;
      let strideSway = 0;

      // downed / dead base pose
      if (this.state === 'down' || this.state === 'dead') {
        this.downAmount = Math.min(1, this.downAmount + dt * 3.2);
        const d = easeOut(this.downAmount);
        r.body.rotation.x = -1.42 * d;
        r.body.position.y = 0.12 * d;
        r.armL.rotation.set(-0.4 * d, 0, -0.6 * d);
        r.armR.rotation.set(-0.3 * d, 0, 0.6 * d);
        r.elbowL.rotation.x = -0.4; r.elbowR.rotation.x = -0.4;
        r.legL.rotation.x = 0.15 * d; r.legR.rotation.x = -0.1 * d;
        r.kneeL.rotation.x = 0.2 * d;
        r.head.rotation.x = -0.3 * d;
      } else {
        this.downAmount = Math.max(0, this.downAmount - dt * 3);
        if (this.downAmount > 0.001) {
          const d = easeOut(this.downAmount);
          r.body.rotation.x = -1.42 * d; r.body.position.y = 0.12 * d;
        }
      }

      // base idle / move
      if (this.state === 'idle' || this.state === 'cast' || this.state === 'victory') {
        const breath = Math.sin(t * 2.1);
        r.body.position.y += breath * 0.012;
        r.hips.rotation.y = Math.sin(t * 0.7) * 0.025;
        r.head.rotation.x = Math.sin(t * 1.3) * 0.025;
        r.head.rotation.y = Math.sin(t * 0.5) * 0.06;
        r.armL.rotation.z = basePose.armLz + Math.sin(t * 2.1) * 0.02;
        r.armR.rotation.z = basePose.armRz - Math.sin(t * 2.1) * 0.02;
        r.elbowRx = basePose.elbowRx;
        r.cape.rotation.x = 0.14 + Math.sin(t * 1.6) * 0.03;
        if (moving) {
          const amp = Math.min(1.25, this.moveSpeed / 4.6);
          const freq = 5.0 + this.moveSpeed * 2.0;
          this.phase += dt * freq;
          const ph = this.phase;
          const s = Math.sin(ph), c = Math.cos(ph);
          r.legL.rotation.x = s * 0.82 * amp;
          r.legR.rotation.x = -s * 0.82 * amp;
          r.kneeL.rotation.x = Math.max(0, -s) * 1.05 * amp;
          r.kneeR.rotation.x = Math.max(0, s) * 1.05 * amp;
          r.armL.rotation.x = -s * 0.62 * amp;
          r.armR.rotation.x = basePose.armRx + s * 0.42 * amp;
          r.armR.rotation.z = basePose.armRz + 0.05 * amp;
          r.elbowRx = basePose.elbowRx - 0.15 * amp;
          r.elbowRx = basePose.elbowRx - Math.max(0, s) * 0.25 * amp;
          r.body.position.y += Math.abs(Math.sin(ph)) * 0.075 * amp;
          r.body.rotation.x = 0.075 * amp;
          r.body.rotation.z = s * 0.035 * amp;
          r.hips.rotation.y = s * 0.13 * amp;
          r.hips.rotation.z = -s * 0.02 * amp;
          r.head.rotation.x = -0.05 * amp;
          r.cape.rotation.x = 0.2 + 0.42 * amp + Math.sin(ph * 2) * 0.07 * amp;
          r.cape.rotation.z = s * 0.06 * amp;
          strideSway = amp;
        } else {
          this.phase += dt * 1.2;
        }
        if (this.state === 'cast') {
          // channeling revive / heal: offhand raised glowing
          const ch = Math.sin(t * 6) * 0.08;
          r.armL.rotation.x = -2.5 + ch;
          r.armL.rotation.z = -0.35;
          r.elbowL.rotation.x = -0.3;
          r.armR.rotation.x = basePose.armRx - 0.2;
        }
        if (this.state === 'victory') {
          const jump = Math.max(0, Math.sin(t * 6));
          r.body.position.y += jump * 0.12;
          r.armR.rotation.x = -2.8 + Math.sin(t * 6) * 0.15;
          r.armR.rotation.z = 0.35;
          r.elbowR.rotation.x = -0.2;
        }
      }

      // ---- actions ----
      let attackLean = 0;
      if (ap) {
        ap.t += dt;
        const p = Math.min(1, ap.t / ap.dur);
        if (ap.type === 'attack') {
          this._poseAttack(r, ap, p, t);
          attackLean = Math.sin(Math.min(1, p / Math.max(0.001, (ap.windup + ap.active) / ap.dur)) * Math.PI);
        } else if (ap.type === 'dodge') {
          const roll = Math.sin(p * Math.PI);
          r.body.rotation.x = p * Math.PI * 2;
          r.body.position.y = -0.12 * roll;
          r.kneeL.rotation.x = 1.3 * roll; r.kneeR.rotation.x = 1.3 * roll;
          r.legL.rotation.x = -0.9 * roll; r.legR.rotation.x = -0.7 * roll;
          r.armL.rotation.x = -1.0 * roll; r.armR.rotation.x = -1.1 * roll;
          r.elbowL.rotation.x = -0.9 * roll; r.elbowR.rotation.x = -0.9 * roll;
          r.head.rotation.x = -0.3 * roll;
        } else if (ap.type === 'hit') {
          const k = Math.sin(p * Math.PI);
          r.body.rotation.x = -0.32 * k;
          r.head.rotation.x = -0.3 * k;
          r.armL.rotation.x = -0.5 * k; r.armR.rotation.x = -0.4 * k;
          r.armL.rotation.z = -0.5 * k; r.armR.rotation.z = 0.5 * k;
        } else if (ap.type === 'revive') {
          const k = 1 - easeOut(p);
          r.body.rotation.x = -1.42 * k; r.body.position.y = 0.12 * k;
        }
        if (ap.t >= ap.dur) {
          if (ap.type === 'dodge') r.body.rotation.x = 0;
          this.action = null;
        }
      }

      // ---- hair sway (ponytails / long hair / side locks) ----
      const wind = 0.35 * strideSway + 0.55 * attackLean;
      const downK = (this.state === 'down' || this.state === 'dead') ? -0.5 : 0;
      for (const hp of hairPivots) {
        hp.g.rotation.x = Math.sin(t * hp.f + hp.ph) * (0.035 + 0.05 * strideSway) * hp.amp
          + wind * 0.55 * hp.amp + Math.max(0, r.body.rotation.x) * 0.5 + downK * hp.amp;
        hp.g.rotation.z = Math.sin(t * hp.f * 0.8 + hp.ph) * 0.035 * hp.amp + strideSway * 0.06 * Math.sin(this.phase) * hp.amp + wind * 0.12 * hp.amp;
        hp.g.rotation.y = Math.sin(t * hp.f * 0.65 + hp.ph * 1.3) * 0.04 * hp.amp;
      }

      // ---- wings / aura animation ----
      if (this._wingGroups) {
        for (const w of this._wingGroups) {
          w.grp.rotation.y = w.side * (0.45 + Math.sin(t * 2.4) * 0.12);
          w.grp.rotation.z = w.side * Math.sin(t * 2.4 + 0.5) * 0.06;
        }
      }
      if (this._auraOrbs) {
        this._auraOrbs.rotation.y = t * 1.4;
        this._auraOrbs.position.y = Math.sin(t * 2) * 0.06;
        if (this._auraRing) this._auraRing.rotation.z = t * 0.8;
        if (this._auraRing2) this._auraRing2.rotation.z = -t * 1.1;
      }
      if (mats.weaponGlows.length) {
        const pulse = 0.85 + Math.sin(t * 4) * 0.12;
        for (const sp of mats.weaponGlows) sp.material.opacity = pulse;
      }
    },

    _poseAttack(r, ap, p, t) {
      const cls = ap.classId || this.classId;
      const windP = ap.windup / ap.dur;
      const hitP = (ap.windup + ap.active) / ap.dur;
      const style = ap.style || (['mage', 'archer'].includes(cls) ? 'ranged' : 'melee');
      const wp = p < windP ? easeOut(p / windP) : 0; // windup 0..1
      const sp = p >= windP ? Math.min(1, (p - windP) / Math.max(0.001, hitP - windP)) : 0; // strike 0..1
      const rp = p >= hitP ? (p - hitP) / Math.max(0.001, 1 - hitP) : 0; // recover 0..1
      const eSp = easeIn(sp);
      const back = 1 - easeOut(Math.min(1, rp));

      // circle spin (greatsword step 2 / tank step 2 / ult)
      if (ap.circle) {
        const spin = p < windP ? -0.5 * wp : (-0.5 + 2 * Math.PI * Math.min(1, (p - windP) / (1 - windP + 0.0001)));
        r.body.rotation.y = spin;
        const ext = p < windP ? wp : Math.max(0, 1 - rp);
        r.armR.rotation.x = -1.35 * ext + basePose.armRx * (1 - ext);
        r.armR.rotation.z = 0.95 * ext + basePose.armRz * (1 - ext);
        r.armL.rotation.x = -1.2 * ext;
        r.armL.rotation.z = -0.9 * ext;
        r.elbowR.rotation.x = -0.25;
        r.body.rotation.x = 0.12 * ext;
        return;
      }

      // swing-arm sequence. Arm rotation.x negative = raise forward/up, positive = back/down
      const raise = -2.55; // overhead back
      const strike = style === 'ranged' ? -1.25 : 0.75;
      let armRx, armRz, elbowRx, weaponRx, twist, lean;
      if (p < windP) {
        armRx = lerp(basePose.armRx, raise, wp);
        armRz = lerp(basePose.armRz, 0.45, wp);
        elbowRx = lerp(basePose.elbowRx, -0.75, wp);
        weaponRx = lerp(basePose.weaponRx, basePose.weaponRx - 0.45, wp);
        twist = lerp(0, -0.42, wp);
        lean = lerp(0, -0.1, wp);
      } else if (p < hitP) {
        armRx = lerp(raise, strike, eSp);
        armRz = lerp(0.45, -0.35, eSp);
        elbowRx = lerp(-0.75, style === 'ranged' ? -0.15 : -0.2, eSp);
        weaponRx = lerp(basePose.weaponRx - 0.45, basePose.weaponRx + 0.35, eSp);
        twist = lerp(-0.42, 0.5, eSp);
        lean = lerp(-0.1, 0.24, eSp);
      } else {
        armRx = lerp(strike, basePose.armRx, 1 - back);
        armRz = lerp(-0.35, basePose.armRz, 1 - back);
        elbowRx = lerp(style === 'ranged' ? -0.15 : -0.2, basePose.elbowRx, 1 - back);
        weaponRx = lerp(basePose.weaponRx + 0.35, basePose.weaponRx, 1 - back);
        twist = lerp(0.5, 0, 1 - back);
        lean = lerp(0.24, 0, 1 - back);
      }
      // twinblade alternates arms; offhand swings too
      if (cls === 'twinblade') {
        const useOff = ap.step % 2 === 1;
        if (useOff) {
          r.armR.rotation.x = basePose.armRx + (twist * 0.4);
          r.armL.rotation.x = armRx;
          r.armL.rotation.z = -armRz;
          r.elbowL.rotation.x = elbowRx;
          if (r.weaponL) r.weaponL.rotation.x = weaponRx;
          r.elbowR.rotation.x = basePose.elbowRx;
        } else {
          r.armR.rotation.x = armRx; r.armR.rotation.z = armRz; r.elbowR.rotation.x = elbowRx;
          r.weaponR.rotation.x = weaponRx;
          r.armL.rotation.x = -armRx * 0.55; r.armL.rotation.z = 0.3;
          if (r.weaponL) r.weaponL.rotation.x = basePose.weaponLx + 0.3 * (wp || eSp);
        }
      } else {
        r.armR.rotation.x = armRx;
        r.armR.rotation.z = armRz;
        r.elbowR.rotation.x = elbowRx;
        r.weaponR.rotation.x = weaponRx;
        // offhand counter balance
        r.armL.rotation.x = -armRx * 0.35;
        r.armL.rotation.z = basePose.armLz - 0.25 * Math.sin(p * Math.PI);
        if (cls === 'archer') {
          // pull string with offhand: both arms forward
          const pull = p < windP ? wp : p < hitP ? 1 - eSp : 1 - back;
          r.armL.rotation.x = -1.45;
          r.armL.rotation.z = 0.2;
          r.elbowL.rotation.x = -1.0 - pull * 0.5;
          r.elbowR.rotation.x = -0.15;
        }
        if (cls === 'mage' || cls === 'cleric') {
          r.armL.rotation.x = -1.2 * Math.sin(Math.min(1, p * 1.6) * Math.PI);
          r.armL.rotation.z = -0.3;
        }
      }
      r.body.rotation.y = twist;
      r.body.rotation.x = lean;
      r.body.position.z = 0.0;
      // lunge: knees bend slightly on strike
      const lunge = Math.sin(Math.min(1, p / Math.max(0.001, hitP)) * Math.PI);
      r.legL.rotation.x = -0.35 * lunge; r.legR.rotation.x = 0.3 * lunge;
      r.kneeL.rotation.x = 0.35 * lunge; r.kneeR.rotation.x = 0.2 * lunge;
      r.cape.rotation.x = 0.25 + 0.55 * lunge;
    },

    getWeaponTipWorld(target = new THREE.Vector3()) {
      const tip = weapon.userData.tip;
      if (this.action && this.action.type === 'attack' && this.action.step % 2 === 1 && weaponL) {
        weaponL.userData.tip.getWorldPosition(target);
      } else {
        tip.getWorldPosition(target);
      }
      return target;
    },

    // Debug snapshot for E2E: joint angles & position
    getDebug() {
      const r = rig;
      const wp = new THREE.Vector3();
      root.getWorldPosition(wp);
      const tipW = new THREE.Vector3();
      weapon.userData.tip.getWorldPosition(tipW);      return {
        classId: this.classId, gender: this.gender, state: this.state,
        action: this.action ? this.action.type : null,
        pos: { x: +wp.x.toFixed(3), y: +wp.y.toFixed(3), z: +wp.z.toFixed(3) },
        weaponTip: { x: +tipW.x.toFixed(2), y: +tipW.y.toFixed(2), z: +tipW.z.toFixed(2) },
        rotY: +root.rotation.y.toFixed(3),
        phase: +this.phase.toFixed(3),
        moveSpeed: +this.moveSpeed.toFixed(2),
        joints: {
          legL: +r.legL.rotation.x.toFixed(3), legR: +r.legR.rotation.x.toFixed(3),
          kneeL: +r.kneeL.rotation.x.toFixed(3), kneeR: +r.kneeR.rotation.x.toFixed(3),
          armL: +r.armL.rotation.x.toFixed(3), armR: +r.armR.rotation.x.toFixed(3),
          elbowL: +r.elbowL.rotation.x.toFixed(3), elbowR: +r.elbowR.rotation.x.toFixed(3),
          bodyY: +r.body.position.y.toFixed(3), bodyRotX: +r.body.rotation.x.toFixed(3),
        },
        look: { skin: this.look.skin?.id || this.look.skin?.name, theme: this.look.theme?.id, wing: this.look.wing?.id },
      };
    },
  };

  if (wing) ch._buildWings(wing);
  mergeStatic(body);
  mergeStatic(auraRoot);
  return ch;
}

// tiny math helpers
function lerp(a, b, t) { return a + (b - a) * t; }
function easeOut(t) { return 1 - (1 - t) * (1 - t); }
function easeIn(t) { return t * t; }
