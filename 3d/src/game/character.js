// 3D articulated toon character (player, AI companions, NPCs)
// Local frame: forward = +z, up = +y. "R" arm is the weapon arm (+x side), "L" is the offhand (-x side).
import * as THREE from 'three';
import { gradientMap, OUTLINE_MAT, addOutline, glowMat, glowSprite, toonMat } from './toon.js';

const SKIN = 0xf3c7a6;
const SKIN_DARK = 0xd9a583;
const SUIT = 0x232838;
const BELT = 0xc9a24a;
const BOOT = 0x2d2f3f;

const HAIR_COLOR = {
  greatsword: 0xe9ebf5, twinblade: 0x222a46, mage: 0xe8ebff,
  archer: 0x262730, tank: 0xdbb56a, cleric: 0xf4e2b4,
  npc: 0x8a6a4a,
};

function ownMat(color, opts = {}) {
  return new THREE.MeshToonMaterial({ color, gradientMap: gradientMap(), emissive: opts.emissive || 0x000000, emissiveIntensity: opts.emissiveIntensity ?? 1 });
}
function ownGlow(color, opacity = 1) {
  return new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, toneMapped: false });
}

function mkMesh(parent, geo, mat, x = 0, y = 0, z = 0, { outline = true, scale = null, rot = null, outlineScale = 1.08 } = {}) {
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
  box: (w, h, d) => new THREE.BoxGeometry(w, h, d),
  sphere: (r, s = 10) => new THREE.SphereGeometry(r, s, Math.max(6, Math.floor(s * 0.75))),
  cyl: (rt, rb, h, s = 8) => new THREE.CylinderGeometry(rt, rb, h, s),
  cone: (r, h, s = 6) => new THREE.ConeGeometry(r, h, s),
  torus: (r, t, rs = 6, ts = 24, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, rs, ts, arc),
  capsule: (r, len, s = 4) => new THREE.CapsuleGeometry(r, len, 2, s),
};

// ---------------------------------------------------------------------------
// Weapons — grip at origin, reaching toward +z (or +y for staff) / mounted
// ---------------------------------------------------------------------------
function buildWeapon(classId, skin, mats) {
  const g = new THREE.Group();
  const mainMat = ownMat(skin.main);
  const glowM = ownGlow(skin.glow);
  mats.weaponMain.push(mainMat);
  mats.weaponGlow.push(glowM);
  const tip = new THREE.Object3D();
  let baseRotX = -1.1;
  for (const k of ['greatsword', 'twinblade']) {
    if (classId !== k) continue;
  }

  if (classId === 'greatsword') {
    mkMesh(g, G.cyl(0.035, 0.035, 0.42, 6), toonMat(0x4a3a2a), 0, 0, -0.04, { rot: [Math.PI / 2, 0, 0] });
    mkMesh(g, G.box(0.36, 0.07, 0.08), toonMat(0xd4a94a), 0, 0, 0.18);
    mkMesh(g, G.box(0.17, 0.055, 1.28), mainMat, 0, 0, 0.84);
    mkMesh(g, G.box(0.035, 0.062, 1.16), glowM, 0, 0, 0.84, { outline: false });
    mkMesh(g, G.cone(0.085, 0.26, 4), mainMat, 0, 0, 1.6, { rot: [Math.PI / 2, Math.PI / 4, 0] });
    mkMesh(g, G.sphere(0.055, 6), toonMat(0xd4a94a), 0, 0, -0.27);
    tip.position.set(0, 0, 1.55);
    baseRotX = -1.05;
  } else if (classId === 'twinblade') {
    mkMesh(g, G.cyl(0.028, 0.028, 0.3, 6), toonMat(0x2e2f42), 0, 0, -0.02, { rot: [Math.PI / 2, 0, 0] });
    mkMesh(g, G.box(0.2, 0.05, 0.06), toonMat(0x9fd8ff), 0, 0, 0.15);
    mkMesh(g, G.box(0.085, 0.04, 0.9), mainMat, 0, 0, 0.63);
    mkMesh(g, G.box(0.025, 0.048, 0.8), glowM, 0, 0, 0.63, { outline: false });
    mkMesh(g, G.cone(0.05, 0.18, 4), mainMat, 0, 0, 1.16, { rot: [Math.PI / 2, Math.PI / 4, 0] });
    tip.position.set(0, 0, 1.12);
    baseRotX = -0.95;
  } else if (classId === 'mage') {
    mkMesh(g, G.cyl(0.032, 0.038, 1.55, 8), toonMat(0x6b5a3a), 0, 0.28, 0);
    mkMesh(g, G.sphere(0.07, 8), toonMat(0xd4a94a), 0, -0.5, 0);
    // golden crescent
    mkMesh(g, G.torus(0.17, 0.028, 6, 18, Math.PI * 1.4), toonMat(0xe0b955), 0, 1.08, 0, { rot: [0, Math.PI / 2, Math.PI * 0.8] });
    mkMesh(g, G.sphere(0.135, 10), glowM, 0, 1.1, 0, { outline: false });
    const sp = glowSprite(g, skin.glow, 1.35, 0, 1.1, 0, 0.9);
    mats.weaponGlows.push(sp);
    tip.position.set(0, 1.2, 0.1);
    baseRotX = 0.0;
  } else if (classId === 'archer') {
    // bow limbs
    mkMesh(g, G.cyl(0.032, 0.032, 0.34, 6), toonMat(0x3d5a3a), 0, 0, 0);
    mkMesh(g, G.box(0.05, 0.52, 0.055), mainMat, 0, 0.38, -0.06, { rot: [-0.38, 0, 0] });
    mkMesh(g, G.box(0.05, 0.52, 0.055), mainMat, 0, -0.38, -0.06, { rot: [0.38, 0, 0] });
    mkMesh(g, G.box(0.035, 0.14, 0.07), glowM, 0, 0.66, -0.17, { outline: false });
    mkMesh(g, G.box(0.035, 0.14, 0.07), glowM, 0, -0.66, -0.17, { outline: false });
    // string
    mkMesh(g, G.cyl(0.01, 0.01, 1.3, 4), glowM, 0, 0, -0.175, { outline: false });
    tip.position.set(0, 0, 0.6);
    baseRotX = 0.15;
  } else if (classId === 'tank') {
    // warhammer
    mkMesh(g, G.cyl(0.035, 0.035, 0.95, 6), toonMat(0x3a3a4a), 0, 0, 0.38, { rot: [Math.PI / 2, 0, 0] });
    mkMesh(g, G.box(0.2, 0.24, 0.34), mainMat, 0, 0, 0.95);
    mkMesh(g, G.box(0.24, 0.07, 0.38), glowM, 0, 0, 0.95, { outline: false });
    tip.position.set(0, 0, 1.1);
    baseRotX = -1.0;
  } else if (classId === 'cleric') {
    mkMesh(g, G.cyl(0.034, 0.034, 0.9, 6), toonMat(0xd8b256), 0, 0, 0.32, { rot: [Math.PI / 2, 0, 0] });
    mkMesh(g, G.sphere(0.15, 10), mainMat, 0, 0, 0.86);
    mkMesh(g, G.box(0.34, 0.05, 0.05), glowM, 0, 0, 0.86, { outline: false });
    mkMesh(g, G.box(0.05, 0.34, 0.05), glowM, 0, 0, 0.86, { outline: false });
    mkMesh(g, G.torus(0.2, 0.03, 6, 18), toonMat(0xe0b955), 0, 0, 0.86, { rot: [0, Math.PI / 2, 0] });
    const sp = glowSprite(g, skin.glow, 1.1, 0, 0, 0.9, 0.85);
    mats.weaponGlows.push(sp);
    tip.position.set(0, 0, 1.0);
    baseRotX = -1.0;
  }
  g.add(tip);
  g.userData = { tip, baseRotX };
  return g;
}

function buildShield(themeColor, skin, mats) {
  const g = new THREE.Group();
  const faceMat = ownMat(themeColor);
  const trimMat = ownMat(0xe0b955);
  const glowM = ownGlow(skin.glow);
  mats.armorMats.push(faceMat);
  mats.trimMats.push(trimMat);
  mats.weaponGlow.push(glowM);
  mkMesh(g, G.box(0.64, 0.86, 0.07), faceMat, 0, 0, 0);
  mkMesh(g, G.box(0.72, 0.12, 0.09), trimMat, 0, 0.4, 0);
  mkMesh(g, G.box(0.72, 0.12, 0.09), trimMat, 0, -0.4, 0);
  mkMesh(g, G.box(0.12, 0.8, 0.09), trimMat, 0.29, 0, 0);
  mkMesh(g, G.box(0.12, 0.8, 0.09), trimMat, -0.29, 0, 0);
  // emblem
  const emblem = new THREE.Mesh(new THREE.CircleGeometry(0.17, 6), glowM);
  emblem.position.set(0, 0, 0.04);
  g.add(emblem);
  const spike = mkMesh(g, G.cone(0.1, 0.22, 6), trimMat, 0, 0, 0.12, { rot: [Math.PI / 2, 0, 0] });
  return g;
}

// ---------------------------------------------------------------------------
// createCharacter
// ---------------------------------------------------------------------------
export function createCharacter({
  classId = 'greatsword', gender = 'f', name = '', skin = null, theme = null, wing = null,
  isNpc = false, npcColors = null, skinOverride = null,
} = {}) {
  const sw = gender === 'f' ? 0.86 : 1.0; // shoulder width factor
  const hi = gender === 'f' ? 0.92 : 1.0; // hip factor
  const root = new THREE.Group();
  root.name = `char_${classId}`;
  const body = new THREE.Group();
  root.add(body);
  const hips = new THREE.Group();
  hips.position.y = 0.95;
  body.add(hips);

  const mats = {
    armorMats: [], trimMats: [], weaponMain: [], weaponGlow: [], weaponGlows: [],
  };
  const themeColor = theme ? theme.color : 0x9fb4ce;
  const skinColor = skinOverride ? skinOverride.main : (skin ? skin.main : 0xdce8ff);
  const glowColor = skinOverride ? skinOverride.glow : (skin ? skin.glow : 0x9bc4ff);
  const suitColor = isNpc && npcColors ? npcColors.suit : SUIT;
  const capeColor = isNpc && npcColors ? npcColors.cape : (new THREE.Color(themeColor).multiplyScalar(0.62).getHex());

  // ---- legs ----
  const legL = new THREE.Group(); legL.position.set(-0.135 * hi, 0.95, 0); body.add(legL);
  const legR = new THREE.Group(); legR.position.set(0.135 * hi, 0.95, 0); body.add(legR);
  const mkLeg = (grp, side) => {
    // thigh: dark suit, armor plate on shin
    mkMesh(grp, G.box(0.155, 0.44, 0.17), toonMat(suitColor), 0, -0.22, 0);
    const knee = new THREE.Group(); knee.position.set(0, -0.44, 0); grp.add(knee);
    mkMesh(knee, G.box(0.14, 0.42, 0.155), toonMat(suitColor), 0, -0.21, 0);
    const greaveMat = ownMat(themeColor);
    mats.armorMats.push(greaveMat);
    mkMesh(knee, G.box(0.165, 0.3, 0.175), greaveMat, 0, -0.2, 0.01);
    mkMesh(knee, G.sphere(0.095, 6), ownMat(themeColor), 0, 0.0, 0.06, { outline: false });
    // boots
    mkMesh(knee, G.box(0.16, 0.11, 0.31), toonMat(BOOT), 0, -0.46, 0.065);
    return { knee };
  };
  const legLk = mkLeg(legL, 'l');
  const legRk = mkLeg(legR, 'r');

  // ---- torso ----
  mkMesh(hips, G.box(0.35, 0.2, 0.25), toonMat(suitColor), 0, 0.02, 0);
  mkMesh(hips, G.box(0.44 * sw, 0.08, 0.28), toonMat(BELT), 0, 0.1, 0);
  const chestMat = ownMat(themeColor);
  mats.armorMats.push(chestMat);
  const torsoMat = ownMat(new THREE.Color(themeColor).multiplyScalar(0.72).getHex());
  mats.armorMats.push(torsoMat);
  mkMesh(hips, G.box(0.42 * sw, 0.44, 0.26), torsoMat, 0, 0.36, 0);
  // chest plate
  mkMesh(hips, G.box(0.46 * sw, 0.30, 0.09), chestMat, 0, 0.42, 0.12);
  mkMesh(hips, G.box(0.16, 0.16, 0.05), ownGlow(glowColor), 0, 0.44, 0.17, { outline: false, rot: [0, 0, Math.PI / 4] });
  // shoulder pauldrons
  for (const s of [-1, 1]) {
    mkMesh(hips, G.sphere(0.13, 8), ownMat(themeColor), s * (0.27 * sw + 0.05), 0.52, 0, { scale: [1.15, 0.8, 1.05] });
  }
  // neck & head
  mkMesh(hips, G.cyl(0.06, 0.07, 0.12, 6), toonMat(SKIN_DARK), 0, 0.62, 0, { outline: false });
  const head = new THREE.Group(); head.position.set(0, 0.8, 0); hips.add(head);
  const hairColor = HAIR_COLOR[classId] ?? HAIR_COLOR.npc;
  mkMesh(head, G.sphere(0.22, 12), toonMat(SKIN), 0, 0, 0, { scale: [0.94, 1.02, 0.95] });
  // hair: cap + bangs + back
  mkMesh(head, G.sphere(0.238, 12), toonMat(hairColor), 0, 0.075, -0.06, { scale: [1.0, 0.95, 0.95] });
  mkMesh(head, G.box(0.32, 0.11, 0.07), toonMat(hairColor), 0, 0.17, 0.145, { rot: [0.25, 0, 0] });
  if (gender === 'f' || classId === 'cleric') {
    // long hair
    mkMesh(head, G.box(0.34, 0.52, 0.14), toonMat(hairColor), 0, -0.2, -0.13, { rot: [0.12, 0, 0] });
    for (const s of [-1, 1]) mkMesh(head, G.box(0.09, 0.4, 0.1), toonMat(hairColor), s * 0.2, -0.13, -0.02, { rot: [0, 0, s * 0.08] });
  } else {
    // short spiky hair
    for (let i = -1; i <= 1; i++) mkMesh(head, G.cone(0.07, 0.16, 4), toonMat(hairColor), i * 0.1, 0.26, -0.03, { rot: [-0.3, 0, i * -0.25] });
  }
  if (classId === 'archer') {
    // hood
    mkMesh(head, G.cone(0.26, 0.34, 8), toonMat(0x2c4a3a), 0, 0.2, -0.06, { rot: [-0.25, 0, 0] });
  }
  if (classId === 'mage') {
    // circlet
    mkMesh(head, G.torus(0.225, 0.022, 5, 18), toonMat(0xe0b955), 0, 0.13, 0, { rot: [Math.PI / 2, 0, 0] });
  }
  if (classId === 'cleric') {
    // halo
    const halo = mkMesh(head, G.torus(0.23, 0.028, 5, 20), glowMat(0xffe08a), 0, 0.43, 0, { outline: false, rot: [Math.PI / 2, 0, 0] });
    halo.userData.isHalo = true;
    const hs = glowSprite(head, 0xffe08a, 0.9, 0, 0.43, 0, 0.6);
  }
  // eyes (class accent color)
  const eyeColor = new THREE.Color(glowColor);
  const eyeMat = ownGlow(eyeColor.getHex(), 1);
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(G.box(0.06, 0.085, 0.025), eyeMat);
    e.position.set(s * 0.08, -0.005, 0.205);
    head.add(e);
  }
  const faceGlow = glowSprite(head, glowColor, 0.25, 0, 0.0, 0.2, 0.18);

  // ---- arms ----
  const armL = new THREE.Group(); armL.position.set(-(0.27 * sw + 0.07), 0.48, 0); hips.add(armL);
  const armR = new THREE.Group(); armR.position.set((0.27 * sw + 0.07), 0.48, 0); hips.add(armR);
  const mkArm = (grp, side) => {
    mkMesh(grp, G.box(0.125, 0.32, 0.135), toonMat(suitColor), 0, -0.16, 0);
    const elbow = new THREE.Group(); elbow.position.set(0, -0.32, 0); grp.add(elbow);
    mkMesh(elbow, G.box(0.11, 0.28, 0.12), toonMat(suitColor), 0, -0.14, 0);
    const gauntletMat = ownMat(themeColor);
    mats.armorMats.push(gauntletMat);
    mkMesh(elbow, G.box(0.13, 0.16, 0.14), gauntletMat, 0, -0.17, 0);
    mkMesh(elbow, G.sphere(0.075, 8), toonMat(SKIN), 0, -0.31, 0);
    return elbow;
  };
  const elbowL = mkArm(armL, 'l');
  const elbowR = mkArm(armR, 'r');

  // ---- cape ----
  const cape = new THREE.Group(); cape.position.set(0, 0.52, -0.17); hips.add(cape);
  const capeMat = new THREE.MeshToonMaterial({ color: capeColor, gradientMap: gradientMap(), side: THREE.DoubleSide, emissive: new THREE.Color(capeColor).multiplyScalar(0.18) });
  const capeMesh = new THREE.Mesh(G.box(0.56 * sw, 0.92, 0.035), capeMat);
  capeMesh.position.set(0, -0.46, -0.02);
  cape.add(capeMesh);
  // cape clasp
  mkMesh(hips, G.sphere(0.06, 6), toonMat(0xe0b955), 0, 0.56, 0.14, { outline: false });

  // ---- weapon / offhand ----
  const weaponR = new THREE.Group();
  elbowR.add(weaponR);
  weaponR.position.set(0, -0.31, 0);
  const skinObj = skinOverride || skin || { main: skinColor, glow: glowColor };
  const weapon = buildWeapon(classId, skinObj, mats);
  weaponR.add(weapon);
  weaponR.rotation.x = weapon.userData.baseRotX;
  let weaponL = null;
  if (classId === 'twinblade') {
    weaponL = new THREE.Group();
    elbowL.add(weaponL);
    weaponL.position.set(0, -0.31, 0);
    const w2 = buildWeapon('twinblade', skinObj, mats);
    weaponL.add(w2);
    weaponL.rotation.x = w2.userData.baseRotX;
    weaponL.userData = w2.userData;
  }
  let shield = null;
  if (classId === 'tank') {
    shield = buildShield(themeColor, skinObj, mats);
    elbowL.add(shield);
    shield.position.set(-0.02, -0.3, 0.1);
    shield.rotation.x = Math.PI / 2; // shield face forward when arm hangs: rotate box so height stays vertical? tuned below
    shield.rotation.x = 0;
  }

  // ---- wings / aura ----
  const wingRoot = new THREE.Group();
  wingRoot.position.set(0, 0.44, -0.2);
  hips.add(wingRoot);
  const auraRoot = new THREE.Group();
  root.add(auraRoot);

  const rig = {
    body, hips, legL, legR, kneeL: legLk.knee, kneeR: legRk.knee,
    head, armL, armR, elbowL, elbowR, cape, weaponR, weaponL, weapon, shield, wingRoot, auraRoot,
  };

  const basePose = {
    armRx: -0.22, armRz: 0.12, elbowRx: -0.5, weaponRx: weapon.userData.baseRotX,
    armLx: 0.05, armLz: -0.12, elbowLx: -0.28, weaponLx: weaponL ? weaponL.userData.baseRotX : 0,
    hipY: 0.95,
  };

  const ch = {
    classId, gender, name, isNpc,
    root, rig, mats, weapon, weaponL, shield,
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
        eyeMat.color.setHex(nSkin.glow);
        faceGlow.material.color.setHex(nSkin.glow);
        // chest gem
        const gem = mats.chestGem;
      }
      if (nTheme) {
        this.look.theme = nTheme;
        for (const m of mats.armorMats) m.color.setHex(nTheme.color);
        for (const m of mats.trimMats) m.color.setHex(0xe0b955);
        capeMat.color.setHex(new THREE.Color(nTheme.color).multiplyScalar(0.62).getHex());
        capeMat.emissive.setHex(new THREE.Color(nTheme.color).multiplyScalar(0.11).getHex());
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
        const ring = new THREE.Mesh(G.torus(0.62, 0.045, 6, 32), ringMat);
        ring.rotation.x = Math.PI / 2; ring.position.y = 0.06;
        auraRoot.add(ring);
        const ring2 = new THREE.Mesh(G.torus(0.42, 0.03, 6, 28), new THREE.MeshBasicMaterial({ color: w.secondary, transparent: true, opacity: 0.7, toneMapped: false, depthWrite: false }));
        ring2.rotation.x = Math.PI / 2; ring2.position.y = 0.09;
        auraRoot.add(ring2);
        const sp = glowSprite(auraRoot, w.primary, 2.2, 0, 0.35, 0, 0.28);
        const orbs = new THREE.Group();
        auraRoot.add(orbs);
        for (let i = 0; i < 5; i++) {
          const orb = new THREE.Mesh(G.sphere(0.055, 6), new THREE.MeshBasicMaterial({ color: i % 2 ? w.secondary : w.primary, toneMapped: false }));
          const a = (i / 5) * Math.PI * 2;
          orb.position.set(Math.cos(a) * 0.62, 0.5 + (i % 2) * 0.26, Math.sin(a) * 0.62);
          orbs.add(orb);
        }
        this._auraOrbs = orbs;
        this._auraRing = ring; this._auraRing2 = ring2;
      } else {
        const groups = [];
        for (const s of [-1, 1]) {
          const wg = new THREE.Group();
          wg.position.set(s * 0.1, 0, 0);
          wingRoot.add(wg);
          const featherGeo = G.box(0.15, 0.7, 0.035);
          const matA = new THREE.MeshToonMaterial({ color: w.primary, gradientMap: gradientMap(), emissive: new THREE.Color(w.secondary).multiplyScalar(0.45), emissiveIntensity: 1, side: THREE.DoubleSide });
          const matB = new THREE.MeshToonMaterial({ color: w.secondary, gradientMap: gradientMap(), emissive: new THREE.Color(w.secondary).multiplyScalar(0.35), emissiveIntensity: 1, side: THREE.DoubleSide });
          for (let i = 0; i < 4; i++) {
            const a = 0.42 + i * 0.3; // angle from vertical
            const len = 1.05 + i * 0.16;
            const f = new THREE.Mesh(featherGeo, i % 2 ? matB : matA);
            f.scale.set(1 - i * 0.1, len / 0.7, 1);
            f.position.set(s * Math.sin(a) * len * 0.52, Math.cos(a) * len * 0.52, -0.02 * i);
            f.rotation.z = -s * a;
            f.rotation.y = s * -0.18;
            wg.add(f);
          }
          groups.push({ grp: wg, side: s });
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
      let bY = 0, bx = 0, bz = 0, by = 0;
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
      r.weaponR.rotation.set(basePose.weaponRx, 0, 0);
      if (r.weaponL) r.weaponL.rotation.set(basePose.weaponLx, 0, 0);

      const moving = this.moving && this.moveSpeed > 0.15;
      const downT = this.state === 'down' || this.state === 'dead' ? 1 : 0;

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
      if (ap) {
        ap.t += dt;
        const p = Math.min(1, ap.t / ap.dur);
        if (ap.type === 'attack') {
          this._poseAttack(r, ap, p, t);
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
      const swingFromBack = ap.swing !== false;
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
      return {
        classId: this.classId, gender: this.gender, state: this.state,
        action: this.action ? this.action.type : null,
        pos: { x: +wp.x.toFixed(3), y: +wp.y.toFixed(3), z: +wp.z.toFixed(3) },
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
  return ch;
}

// tiny math helpers
function lerp(a, b, t) { return a + (b - a) * t; }
function easeOut(t) { return 1 - (1 - t) * (1 - t); }
function easeIn(t) { return t * t; }
