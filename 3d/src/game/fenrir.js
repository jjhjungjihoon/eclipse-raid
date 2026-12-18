// 3D articulated boss — Fenrir, Unbound (four legs, head/neck, jaw, fangs, chain armor, paw chain, tail)
import * as THREE from 'three';
import { gradientMap, OUTLINE_MAT, glowSprite, glowMat } from './toon.js';

const FUR = 0x3a4266;
const FUR_DARK = 0x252b47;
const FUR_LIGHT = 0x586290;
const IRON = 0x6b7394;
const IRON_DARK = 0x444b68;
const GOLD = 0xb8c0dc;
const IVORY = 0xfff1cf;
const RUNE = 0xff7a2a;

function mk(parent, geo, color, x = 0, y = 0, z = 0, opts = {}) {
  const { outline = true, scale = null, rot = null, glow = 0, emissive = 0, mat = null, outlineScale = 1.03, opacity = 1 } = opts;
  let m;
  if (mat) m = mat;
  else if (glow) m = new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, toneMapped: false });
  else {
    m = new THREE.MeshToonMaterial({ color, gradientMap: gradientMap(), emissive: emissive || 0x000000, emissiveIntensity: emissive ? 1 : 0, transparent: opacity < 1, opacity });
  }
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.set(x, y, z);
  if (scale) { if (Array.isArray(scale)) mesh.scale.set(scale[0], scale[1], scale[2]); else mesh.scale.setScalar(scale); }
  if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
  if (outline && !glow) {
    const o = new THREE.Mesh(geo, OUTLINE_MAT);
    o.scale.setScalar(outlineScale);
    mesh.add(o);
  }
  parent.add(mesh);
  return mesh;
}

const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const S = (r, s = 10) => new THREE.SphereGeometry(r, s, Math.max(6, Math.floor(s * 0.75)));
const C = (r, h, s = 5) => new THREE.ConeGeometry(r, h, s);

export function createFenrir() {
  const root = new THREE.Group();
  root.name = 'fenrir';
  const body = new THREE.Group();
  root.add(body);

  // ---- torso ----
  mk(body, B(1.5, 1.25, 3.3), FUR, 0, 2.05, -0.35);
  mk(body, B(1.66, 1.4, 1.25), FUR_LIGHT, 0, 2.1, 0.8);
  mk(body, B(1.18, 0.5, 2.7), FUR_LIGHT, 0, 1.52, -0.2);
  mk(body, S(0.9, 10), FUR, 0, 2.72, 0.72, { scale: [1.0, 0.72, 1.0] }); // shoulder hump
  mk(body, B(1.32, 1.18, 1.25), FUR, 0, 1.98, -1.92); // hips
  // spine fur spikes
  for (let i = 0; i < 6; i++) {
    mk(body, C(0.17, 0.55, 4), FUR_DARK, 0, 2.85 - i * 0.03, 0.25 - i * 0.42, { rot: [-0.5, i * 0.6, 0] });
  }
  // side rib fur tufts
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) mk(body, C(0.16, 0.5, 4), FUR_DARK, s * 0.78, 1.85, 0.5 - i * 0.7, { rot: [0, 0, s * 1.35] });
  }

  // ---- chain armor (breakable part) ----
  const chainArmor = new THREE.Group();
  chainArmor.name = 'part_chainArmor';
  body.add(chainArmor);
  for (let i = 0; i < 4; i++) {
    const z = 0.55 - i * 0.72;
    mk(chainArmor, B(1.26 - Math.abs(i - 1.5) * 0.08, 0.16, 0.6), IRON, 0, 2.83, z, { rot: [0.1, 0, 0] });
    mk(chainArmor, B(0.62, 0.05, 0.18), RUNE, 0, 2.93, z, { glow: 1, outline: false });
    mk(chainArmor, B(0.16, 0.26, 0.62), IRON_DARK, 0.68, 2.55, z, { rot: [0, 0, 0.35] });
    mk(chainArmor, B(0.16, 0.26, 0.62), IRON_DARK, -0.68, 2.55, z, { rot: [0, 0, -0.35] });
  }
  // glowing rune chains across flank
  const chainGeo = new THREE.TorusGeometry(0.2, 0.05, 6, 12);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      mk(chainArmor, chainGeo, GOLD, s * 0.83, 2.2 - (i % 2) * 0.24, 0.45 - i * 0.52, { rot: [0, 0, Math.PI / 2], outline: false });
    }
  }
  const armorGlow = glowSprite(chainArmor, RUNE, 2.6, 0, 2.7, -0.2, 0.28);

  // ---- neck & head ----
  const neck = new THREE.Group();
  neck.position.set(0, 2.55, 1.25);
  body.add(neck);
  mk(neck, B(0.95, 0.9, 1.15), FUR, 0, 0.12, 0.42);
  mk(neck, B(1.1, 0.5, 0.9), FUR_LIGHT, 0, -0.2, 0.45);
  for (let i = 0; i < 3; i++) {
    mk(neck, C(0.2, 0.6, 4), FUR_DARK, 0, 0.62 - i * 0.05, 0.1 + i * 0.32, { rot: [-0.45 - i * 0.15, 0, 0] });
  }
  // side mane
  for (const s of [-1, 1]) {
    mk(neck, C(0.22, 0.62, 4), FUR_DARK, s * 0.55, 0.05, 0.3, { rot: [0, 0, s * 1.35] });
  }

  const head = new THREE.Group();
  head.position.set(0, 0.28, 0.95);
  neck.add(head);
  mk(head, B(0.9, 0.74, 0.92), FUR, 0, 0.04, 0); // skull
  mk(head, B(0.94, 0.2, 0.36), FUR_DARK, 0, 0.3, 0.36); // brow
  mk(head, B(0.52, 0.38, 0.88), FUR, 0, -0.1, 0.8); // snout
  mk(head, B(0.46, 0.12, 0.82), FUR_LIGHT, 0, -0.26, 0.78); // upper lip
  mk(head, S(0.1, 8), 0x14151f, 0, 0.04, 1.26, { outline: false }); // nose
  // ears
  for (const s of [-1, 1]) {
    mk(head, C(0.19, 0.6, 4), FUR_DARK, s * 0.32, 0.6, -0.12, { rot: [-0.2, 0, s * -0.25] });
  }
  // eyes (emissive)
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff3a2a, toneMapped: false });
  const eyeMat2 = new THREE.MeshBasicMaterial({ color: 0xff8a4a, toneMapped: false });
  const eyes = [];
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(B(0.2, 0.075, 0.06), eyeMat);
    e.position.set(s * 0.25, 0.2, 0.44);
    e.rotation.z = s * 0.28;
    head.add(e);
    eyes.push(e);
    const sp = glowSprite(head, 0xff3a2a, 0.55, s * 0.25, 0.2, 0.48, 0.85);
    eyes.push(sp);
  }
  // upper teeth/fangs (part: fangs)
  const fangs = new THREE.Group();
  fangs.name = 'part_fangs';
  head.add(fangs);
  const fangMat = new THREE.MeshToonMaterial({ color: IVORY, gradientMap: gradientMap(), emissive: 0x554422, emissiveIntensity: 0.5 });
  for (const s of [-1, 1]) {
    // big saber fangs
    mk(fangs, C(0.075, 0.46, 6), IVORY, s * 0.2, -0.42, 1.16, { mat: fangMat, rot: [Math.PI, 0, 0] });
    // side teeth
    for (let i = 0; i < 3; i++) mk(fangs, C(0.035, 0.14, 5), IVORY, s * 0.2, -0.33, 0.72 + i * 0.16, { mat: fangMat, rot: [Math.PI, 0, 0], outline: false });
  }
  const fangGlow = glowSprite(fangs, 0xffe0a0, 1.2, 0, -0.4, 1.1, 0.3);

  const jaw = new THREE.Group();
  jaw.position.set(0, -0.24, 0.34);
  head.add(jaw);
  mk(jaw, B(0.46, 0.17, 0.86), FUR_LIGHT, 0, -0.05, 0.4);
  mk(jaw, B(0.36, 0.1, 0.6), FUR_DARK, 0, -0.15, 0.32);
  for (const s of [-1, 1]) {
    mk(jaw, C(0.05, 0.26, 6), IVORY, s * 0.17, 0.1, 0.74, { mat: fangMat });
    for (let i = 0; i < 2; i++) mk(jaw, C(0.03, 0.12, 5), IVORY, s * 0.16, 0.07, 0.44 + i * 0.14, { mat: fangMat, outline: false });
  }

  // ---- legs ----
  const mkFrontLeg = (s, hasChain) => {
    const leg = new THREE.Group();
    leg.position.set(s * 0.64, 1.68, 1.08);
    body.add(leg);
    mk(leg, S(0.34, 8), FUR, 0, 0.02, 0);
    mk(leg, B(0.4, 0.74, 0.48), FUR, 0, -0.37, 0);
    mk(leg, B(0.46, 0.3, 0.5), IRON_DARK, 0, -0.14, 0.02); // upper leg guard
    const knee = new THREE.Group();
    knee.position.set(0, -0.72, 0);
    leg.add(knee);
    mk(knee, S(0.2, 8), FUR_DARK, 0, 0, 0.02);
    mk(knee, B(0.3, 0.7, 0.32), FUR, 0, -0.36, 0.02);
    mk(knee, B(0.36, 0.26, 0.38), IRON_DARK, 0, -0.3, 0.04);
    mk(knee, B(0.44, 0.24, 0.64), FUR_DARK, 0, -0.78, 0.14); // paw
    for (let i = -1; i <= 1; i++) mk(knee, C(0.045, 0.2, 4), IVORY, i * 0.13, -0.84, 0.46, { rot: [Math.PI / 2, 0, 0], outline: false });
    let paw = null;
    if (hasChain) {
      paw = new THREE.Group();
      paw.name = 'part_pawChain';
      knee.add(paw);
      const ringMat = new THREE.MeshToonMaterial({ color: 0x8b91a8, gradientMap: gradientMap(), emissive: RUNE, emissiveIntensity: 0.55 });
      mk(paw, new THREE.TorusGeometry(0.25, 0.065, 6, 14), 0x8b91a8, 0, -0.5, 0.06, { mat: ringMat, rot: [Math.PI / 2, 0, 0] });
      mk(paw, B(0.2, 0.08, 0.2), RUNE, 0, -0.42, 0.06, { glow: 1, outline: false });
      for (let i = 0; i < 3; i++) {
        mk(paw, new THREE.TorusGeometry(0.14, 0.045, 6, 12), 0x8b91a8, (i % 2 ? 0.1 : -0.08), -0.72 - i * 0.05, -0.2 - i * 0.24, { mat: ringMat, rot: [0.4 + i * 0.3, i, 0] });
      }
      glowSprite(paw, RUNE, 0.9, 0, -0.5, 0, 0.4);
    }
    return { leg, knee, paw };
  };
  const frontL = mkFrontLeg(-1, false);
  const frontR = mkFrontLeg(1, true);

  const mkHindLeg = (s) => {
    const leg = new THREE.Group();
    leg.position.set(s * 0.6, 1.66, -1.88);
    body.add(leg);
    mk(leg, S(0.4, 8), FUR, 0, 0, 0, { scale: [0.9, 1.1, 1.2] });
    mk(leg, B(0.44, 0.82, 0.76), FUR, 0, -0.36, 0.02);
    const knee = new THREE.Group();
    knee.position.set(0, -0.68, 0.05);
    leg.add(knee);
    mk(knee, S(0.22, 8), FUR_DARK, 0, 0, 0);
    mk(knee, B(0.28, 0.66, 0.3), FUR, 0, -0.34, -0.06);
    mk(knee, B(0.42, 0.24, 0.6), FUR_DARK, 0, -0.72, 0.08);
    return { leg, knee };
  };
  const hindL = mkHindLeg(-1);
  const hindR = mkHindLeg(1);

  // ---- tail ----
  const tailBase = new THREE.Group();
  tailBase.position.set(0, 2.25, -2.42);
  body.add(tailBase);
  const tailSegs = [];
  let tParent = tailBase;
  for (let i = 0; i < 4; i++) {
    const seg = new THREE.Group();
    seg.position.set(0, 0, -(i === 0 ? 0 : 0.52));
    tParent.add(seg);
    const w = 0.36 - i * 0.07;
    mk(seg, B(w, w, 0.56), i === 3 ? FUR_DARK : FUR, 0, 0, -0.26);
    if (i === 3) mk(seg, C(w * 0.55, 0.5, 4), FUR_DARK, 0, 0, -0.62, { rot: [-Math.PI / 2, 0, 0] });
    tailSegs.push(seg);
    tParent = seg;
  }

  // enrage aura
  const enrageGroup = new THREE.Group();
  enrageGroup.visible = false;
  root.add(enrageGroup);
  const auraRing = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.12, 6, 40), new THREE.MeshBasicMaterial({ color: 0xff3a2a, transparent: true, opacity: 0.75, toneMapped: false, depthWrite: false }));
  auraRing.rotation.x = Math.PI / 2; auraRing.position.y = 0.1;
  enrageGroup.add(auraRing);
  const auraRing2 = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.07, 6, 36), new THREE.MeshBasicMaterial({ color: 0xff8a3a, transparent: true, opacity: 0.6, toneMapped: false, depthWrite: false }));
  auraRing2.rotation.x = Math.PI / 2; auraRing2.position.y = 0.16;
  enrageGroup.add(auraRing2);
  const auraGlow = glowSprite(enrageGroup, 0xff3a2a, 8, 0, 2.2, 0, 0.28);

  const f = {
    root, body, neck, head, jaw, eyes, tailSegs,
    legs: { frontL, frontR, hindL, hindR },
    parts: {
      fangs: { group: fangs, broken: false },
      chainArmor: { group: chainArmor, broken: false },
      pawChain: { group: frontR.paw, broken: false },
    },
    t: 0,
    mode: 'idle',
    modeT: 0,
    modeP: 0,
    enraged: false,
    groggy: false,
    dead: false,
    _deadAmount: 0,
    _groggyAmount: 0,
    _attackP: 0,

    setPartBroken(id) {
      const p = this.parts[id];
      if (!p || p.broken) return;
      p.broken = true;
      p.group.visible = false;
    },

    setEnraged(v) {
      this.enraged = v;
      enrageGroup.visible = v;
      eyeMat.color.setHex(v ? 0xff2a1a : 0xff3a2a);
      eyeMat2.color.setHex(v ? 0xffe04a : 0xff8a4a);
    },

    setMode(mode, p = 0) {
      if (this.mode !== mode) { this.mode = mode; this.modeT = 0; }
      this.modeP = p;
    },

    update(dt) {
      this.t += dt;
      this.modeT += dt;
      const t = this.t;
      const r = this;
      const legs = this.legs;
      const m = this.mode;

      // reset joints
      r.body.position.set(0, 0, 0);
      r.body.rotation.set(0, 0, 0);
      r.neck.rotation.set(0, 0, 0);
      r.head.rotation.set(0, 0, 0);
      r.jaw.rotation.set(0, 0, 0);
      for (const [k, L] of Object.entries(legs)) {
        L.leg.rotation.set(0, 0, 0);
        L.knee.rotation.set(0, 0, 0);
      }
      for (let i = 0; i < tailSegs.length; i++) tailSegs[i].rotation.set(0, 0, 0);

      if (this.dead) {
        this._deadAmount = Math.min(1, this._deadAmount + dt * 1.8);
        const d = 1 - (1 - this._deadAmount) * (1 - this._deadAmount);
        r.body.rotation.z = 1.28 * d;
        r.body.position.y = -1.15 * d;
        r.body.rotation.x = 0.12 * d;
        r.neck.rotation.x = 0.3 * d;
        r.head.rotation.x = 0.2 * d;
        r.jaw.rotation.x = 0.45 * d;
        for (const k of Object.keys(legs)) { legs[k].leg.rotation.x = 0.5 * d * (k.startsWith('front') ? 1 : -1); legs[k].knee.rotation.x = 0.9 * d; }
        eyes.forEach((e, i) => { if (i % 2 === 1) e.material.opacity = Math.max(0, 0.85 * (1 - d)); else e.material.color.setHex(0x552222); });
        enrageGroup.visible = false;
        auraGlow.material.opacity = 0.1;
        return;
      }

      // tail sway (always)
      for (let i = 0; i < tailSegs.length; i++) {
        tailSegs[i].rotation.y = Math.sin(t * 1.8 + i * 0.6) * 0.16;
        tailSegs[i].rotation.x = 0.1 + Math.sin(t * 1.3 + i * 0.5) * 0.05;
      }

      const breathe = Math.sin(t * 1.7);
      if (m === 'idle' || m === 'intro') {
        r.body.position.y = breathe * 0.05;
        r.neck.rotation.x = Math.sin(t * 1.2) * 0.04 + 0.08;
        r.head.rotation.y = Math.sin(t * 0.55) * 0.18;
        r.head.rotation.x = -0.06 + Math.sin(t * 0.9) * 0.03;
        r.jaw.rotation.x = 0.1 + Math.max(0, Math.sin(t * 0.7)) * 0.08;
        for (const k of Object.keys(legs)) legs[k].knee.rotation.x = 0.06;
      } else if (m === 'run') {
        const ph = t * 12;
        const s1 = Math.sin(ph), s2 = Math.sin(ph + 0.6), s3 = Math.sin(ph + 2.3), s4 = Math.sin(ph + 2.9);
        legs.frontL.leg.rotation.x = s1 * 0.95;
        legs.frontR.leg.rotation.x = s2 * 0.95;
        legs.hindL.leg.rotation.x = s3 * 0.9;
        legs.hindR.leg.rotation.x = s4 * 0.9;
        legs.frontL.knee.rotation.x = Math.max(0, -s1) * 1.1;
        legs.frontR.knee.rotation.x = Math.max(0, -s2) * 1.1;
        legs.hindL.knee.rotation.x = Math.max(0, -s3) * 1.0 - 0.15;
        legs.hindR.knee.rotation.x = Math.max(0, -s4) * 1.0 - 0.15;
        r.body.position.y = Math.abs(Math.sin(ph)) * 0.22;
        r.body.rotation.x = Math.sin(ph) * 0.055;
        r.neck.rotation.x = 0.28 + Math.sin(ph) * 0.05;
        r.head.rotation.x = -0.2;
        r.jaw.rotation.x = 0.32 + Math.sin(ph * 2) * 0.08;
      } else if (m === 'bite') {
        // p: 0 at windup start → 1 at end of active
        const p = this.modeP;
        if (p < 0.55) {
          const k = p / 0.55;
          r.neck.rotation.x = -0.5 * k;
          r.head.rotation.x = -0.2 * k;
          r.jaw.rotation.x = 0.75 * k;
          r.body.rotation.x = -0.1 * k;
          r.body.position.z = -0.2 * k;
        } else {
          const k = (p - 0.55) / 0.45;
          r.neck.rotation.x = -0.5 + 1.05 * k;
          r.head.rotation.x = -0.2 + 0.45 * k;
          r.jaw.rotation.x = 0.75 * (1 - k) + 0.05;
          r.body.rotation.x = 0.1 * k;
          r.body.position.z = 0.55 * k;
        }
        legs.frontL.leg.rotation.x = -0.25; legs.frontR.leg.rotation.x = -0.25;
      } else if (m === 'slam') {
        const p = this.modeP;
        if (p < 0.6) {
          const k = p / 0.6;
          legs.frontR.leg.rotation.x = -1.35 * k;
          legs.frontR.knee.rotation.x = 0.6 * k;
          r.body.rotation.x = -0.16 * k;
          r.body.rotation.z = 0.06 * k;
          r.neck.rotation.x = -0.1 * k;
          r.jaw.rotation.x = 0.4 * k;
        } else {
          const k = (p - 0.6) / 0.4;
          legs.frontR.leg.rotation.x = -1.35 * (1 - k) + 0.25 * k;
          legs.frontR.knee.rotation.x = 0.6 * (1 - k);
          r.body.rotation.x = 0.14 * k;
          r.body.position.y = -0.22 * Math.sin(Math.min(1, k * 2) * Math.PI / 2);
          r.neck.rotation.x = 0.2 * k;
          r.jaw.rotation.x = 0.2;
        }
      } else if (m === 'howl') {
        const p = this.modeP;
        const up = Math.sin(Math.min(1, p * 2.2) * Math.PI / 2);
        r.neck.rotation.x = -0.95 * up;
        r.head.rotation.x = -0.5 * up;
        r.jaw.rotation.x = 0.8 * up;
        r.body.rotation.x = -0.14 * up;
        r.body.position.y = 0.15 * up + Math.sin(t * 38) * 0.025;
        r.body.rotation.z = Math.sin(t * 30) * 0.018;
        legs.frontL.leg.rotation.x = -0.2 * up; legs.frontR.leg.rotation.x = -0.2 * up;
      } else if (m === 'stun') {
        const k = Math.min(1, this.modeT * 6);
        r.body.rotation.x = 0.12 * k;
        r.body.position.y = -0.22 * k;
        r.neck.rotation.x = 0.5 * k;
        r.head.rotation.x = 0.35 * k;
        r.head.rotation.z = Math.sin(t * 16) * 0.08 * k;
        r.jaw.rotation.x = 0.35 * k;
        for (const k2 of Object.keys(legs)) { legs[k2].leg.rotation.x = (k2.startsWith('front') ? -0.3 : 0.25) * k; legs[k2].knee.rotation.x = 0.5 * k; }
      } else if (m === 'groggy') {
        this._groggyAmount = Math.min(1, this._groggyAmount + dt * 4);
        const k = 1 - (1 - this._groggyAmount) * (1 - this._groggyAmount);
        r.body.position.y = -0.78 * k;
        r.body.rotation.x = 0.1 * k;
        r.body.rotation.z = 0.13 * k;
        r.neck.rotation.x = 0.62 * k;
        r.head.rotation.x = 0.45 * k;
        r.head.rotation.z = Math.sin(t * 3) * 0.15 * k;
        r.jaw.rotation.x = 0.34 * k;
        legs.frontL.leg.rotation.x = 0.75 * k; legs.frontR.leg.rotation.x = 0.75 * k;
        legs.frontL.knee.rotation.x = 1.4 * k; legs.frontR.knee.rotation.x = 1.4 * k;
        legs.hindL.leg.rotation.x = -0.8 * k; legs.hindR.leg.rotation.x = -0.8 * k;
        legs.hindL.knee.rotation.x = 1.3 * k; legs.hindR.knee.rotation.x = 1.3 * k;
        for (let i = 0; i < tailSegs.length; i++) { tailSegs[i].rotation.y = 0; tailSegs[i].rotation.x = 0.3; }
      } else if (m === 'hunt') {
        const p = this.modeP;
        const k = Math.sin(Math.min(1, p) * Math.PI);
        r.body.position.y = 1.1 * k;
        r.body.rotation.x = 0.2 * k;
        r.neck.rotation.x = 0.3 * k;
        r.jaw.rotation.x = 0.6 * k;
        for (const key of Object.keys(legs)) { legs[key].leg.rotation.x = (key.startsWith('front') ? -0.9 : 0.8) * k; legs[key].knee.rotation.x = 0.9 * k; }
      }
      if (this._groggyAmount > 0 && m !== 'groggy') this._groggyAmount = Math.max(0, this._groggyAmount - dt * 4);

      // enrage visuals
      if (enrageGroup.visible) {
        auraRing.rotation.z += dt * 1.5;
        auraRing2.rotation.z -= dt * 2.2;
        auraRing.scale.setScalar(1 + Math.sin(t * 5) * 0.05);
        auraGlow.material.opacity = 0.24 + Math.sin(t * 6) * 0.08;
      }
      // eye pulse
      const eyePulse = 0.8 + Math.sin(t * 5) * 0.15;
      for (const e of eyes) if (e.isSprite) e.material.opacity = eyePulse * (this.enraged ? 1 : 0.8);
    },

    getDebug() {
      const r = this;
      const wp = new THREE.Vector3();
      root.getWorldPosition(wp);
      return {
        mode: this.mode, enraged: this.enraged, dead: this.dead,
        pos: { x: +wp.x.toFixed(2), z: +wp.z.toFixed(2) }, rotY: +root.rotation.y.toFixed(3),
        joints: {
          neck: +r.neck.rotation.x.toFixed(3), head: +r.head.rotation.x.toFixed(3), jaw: +r.jaw.rotation.x.toFixed(3),
          frontL: +r.legs.frontL.leg.rotation.x.toFixed(3), frontR: +r.legs.frontR.leg.rotation.x.toFixed(3),
          hindL: +r.legs.hindL.leg.rotation.x.toFixed(3), hindR: +r.legs.hindR.leg.rotation.x.toFixed(3),
          bodyY: +r.body.position.y.toFixed(3), bodyRotX: +r.body.rotation.x.toFixed(3),
        },
        parts: {
          fangs: !r.parts.fangs.broken, chainArmor: !r.parts.chainArmor.broken, pawChain: !r.parts.pawChain.broken,
        },
      };
    },
  };
  return f;
}
