// ⚔️ Eclipse Raid 3D — Expedition 1 · Asgard Fortress Ruins vs Fenrir, Unbound
import * as THREE from 'three';
import {
  BALANCE as B, CLASS_BY_ID, PARTS, PATTERNS, LOOT, SKIN_BY_ID, THEME_BY_ID, WING_BY_ID, defaultSkin,
  buildPartyMembers, BOSS_NAME, BOSS_EPITHET, STAGE_NAME,
} from './data.js';
import { combatStats } from './state.js';
import { createCharacter } from './character.js';
import { createFenrir } from './fenrir.js';
import {
  gradientMap, glowSprite, glowMat, textSprite, groundRing, cobbleTexture, canvasTexture, woodTexture,
  makeFanZone, makeCircleZone, makeLaneZone, glowTexture,
} from './toon.js';

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (rt, rb, h, s = 10) => new THREE.CylinderGeometry(rt, rb, h, s);
const cone = (r, h, s = 8) => new THREE.ConeGeometry(r, h, s);
const sph = (r, s = 10) => new THREE.SphereGeometry(r, s, Math.max(6, Math.floor(s * 0.75)));

function m(parent, geo, color, x = 0, y = 0, z = 0, opts = {}) {
  const { glow = 0, emissive = 0, rot = null, scale = null, map = null, opacity = 1, transparent = false, mat = null } = opts;
  let mat2 = mat;
  if (!mat2) {
    if (glow) mat2 = new THREE.MeshBasicMaterial({ color, toneMapped: false, transparent: opacity < 1 || transparent, opacity });
    else mat2 = new THREE.MeshToonMaterial({ color, gradientMap: gradientMap(), emissive: emissive || 0x000000, emissiveIntensity: emissive ? 1 : 0, map: map || null, transparent, opacity });
  }
  const mesh = new THREE.Mesh(geo, mat2);
  mesh.position.set(x, y, z);
  if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
  if (scale) { if (Array.isArray(scale)) mesh.scale.set(scale[0], scale[1], scale[2]); else mesh.scale.setScalar(scale); }
  parent.add(mesh);
  return mesh;
}

function normAngle(a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; }
function lerp(a, b, t) { return a + (b - a) * t; }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

export function buildArenaScene() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x120a18);
  scene.fog = new THREE.FogExp2(0x1a0e22, 0.008);
  const updaters = [];

  scene.add(new THREE.HemisphereLight(0xb8b4ff, 0x4a2a32, 1.6));
  const key = new THREE.DirectionalLight(0xffe0c8, 3.0); key.position.set(-12, 24, 10); scene.add(key);
  const rim = new THREE.DirectionalLight(0xff6a5a, 1.4); rim.position.set(8, 12, -18); scene.add(rim);
  const fill = new THREE.DirectionalLight(0x8a9cff, 0.9); fill.position.set(14, 8, 14); scene.add(fill);

  // sky dome (blood eclipse)
  const sky = new THREE.Mesh(new THREE.SphereGeometry(150, 24, 14), new THREE.ShaderMaterial({
    uniforms: { top: { value: new THREE.Color(0x090612) }, mid: { value: new THREE.Color(0x3a1226) }, bot: { value: new THREE.Color(0xb03a2a) } },
    vertexShader: `varying vec3 vW; void main(){ vW = (modelMatrix*vec4(position,1.0)).xyz; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 bot; varying vec3 vW; void main(){ float h = normalize(vW + vec3(0.0,10.0,0.0)).y; float t = clamp(pow(max(h,0.0),0.7),0.0,1.0); vec3 c = mix(mix(bot, mid, smoothstep(0.0,0.3,t)), top, smoothstep(0.2,0.8,t)); gl_FragColor = vec4(c,1.0); }`,
    side: THREE.BackSide, depthWrite: false,
  }));
  scene.add(sky);

  // huge eclipse moon
  {
    const moon = new THREE.Group(); moon.position.set(18, 46, -105); scene.add(moon);
    moon.add(new THREE.Mesh(sph(12, 24), new THREE.MeshBasicMaterial({ color: 0x07060c, toneMapped: false })));
    moon.add(new THREE.Mesh(new THREE.TorusGeometry(12.8, 0.8, 8, 44), new THREE.MeshBasicMaterial({ color: 0xff5a3a, toneMapped: false })));
    glowSprite(moon, 0xff3a2a, 60, 0, 0, -2, 0.6);
    glowSprite(moon, 0xffb07a, 34, 0, 0, -1, 0.5);
  }
  // stars
  {
    const N = 300; const pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const th = Math.random() * Math.PI * 2, ph = Math.acos(Math.random() * 0.95 + 0.02);
      pos[i * 3] = Math.sin(ph) * Math.cos(th) * 130; pos[i * 3 + 1] = Math.abs(Math.cos(ph)) * 110 + 6; pos[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * 130;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffd8c8, size: 0.8, transparent: true, opacity: 0.8, depthWrite: false })));
  }

  // ground / arena disc
  {
    const grassTex = canvasTexture(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#1a1420'; ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 400; i++) { ctx.fillStyle = `rgba(${50 + Math.random() * 30},${30 + Math.random() * 20},${40 + Math.random() * 20},0.4)`; ctx.fillRect(Math.random() * w, Math.random() * h, 3, 5); }
    });
    grassTex.repeat.set(30, 30);
    const outer = new THREE.Mesh(new THREE.CircleGeometry(140, 36), new THREE.MeshToonMaterial({ color: 0x2a2030, map: grassTex, gradientMap: gradientMap() }));
    outer.rotation.x = -Math.PI / 2; outer.position.y = -0.5; scene.add(outer);

    const cobble = cobbleTexture(); cobble.repeat.set(5, 5);
    const topMat = new THREE.MeshToonMaterial({ color: 0x9a94b4, map: cobble, gradientMap: gradientMap() });
    const sideMat = new THREE.MeshToonMaterial({ color: 0x363044, gradientMap: gradientMap() });
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(16.4, 17.2, 1.0, 56), [sideMat, topMat, sideMat]);
    disc.position.y = -0.42; scene.add(disc);
    // cracked glowing center
    const runeTex = canvasTexture(512, 512, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(255,90,60,0.85)'; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.arc(w / 2, h / 2, 230, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(w / 2, h / 2, 170, 0, Math.PI * 2); ctx.stroke();
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; ctx.beginPath(); ctx.moveTo(w / 2 + Math.cos(a) * 170, h / 2 + Math.sin(a) * 170); ctx.lineTo(w / 2 + Math.cos(a) * 230, h / 2 + Math.sin(a) * 230); ctx.stroke(); }
      ctx.font = 'bold 34px serif'; ctx.fillStyle = 'rgba(255,140,100,0.9)'; ctx.textAlign = 'center';
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; ctx.fillText('ᚠᚢᚦᚨᚱᚲᚷᚹ'[i], w / 2 + Math.cos(a + 0.39) * 200, h / 2 + Math.sin(a + 0.39) * 200 + 10); }
    });
    runeTex.wrapS = runeTex.wrapT = THREE.ClampToEdgeWrapping;
    const rune = new THREE.Mesh(new THREE.CircleGeometry(7.5, 48), new THREE.MeshBasicMaterial({ map: runeTex, transparent: true, opacity: 0.6, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }));
    rune.rotation.x = -Math.PI / 2; rune.position.y = 0.04; scene.add(rune);
    updaters.push((dt, t) => { rune.rotation.z = t * 0.12; });

    // boundary ring
    const boundary = groundRing(15.1, 0xff6a4a, 0.75, 0.14);
    boundary.position.y = 0.1; scene.add(boundary);
    const boundary2 = groundRing(14.9, 0x7fd8ff, 0.5, 0.05);
    boundary2.position.y = 0.12; scene.add(boundary2);
    updaters.push((dt, t) => { boundary.material.opacity = 0.55 + Math.sin(t * 2) * 0.2; });

    // broken Bifrost arc in background
    const rb = [0xff4a4a, 0xff9a4a, 0xffe24a, 0x4aff8a, 0x4ac8ff, 0x6a6aff, 0xb86aff];
    for (let i = 0; i < 7; i++) {
      const arc = new THREE.Mesh(new THREE.TorusGeometry(15 - i * 0.4, 0.26, 6, 48, 1.5), new THREE.MeshBasicMaterial({ color: rb[i], transparent: true, opacity: 0.42, toneMapped: false }));
      arc.position.set(-14, -6, -40); arc.rotation.set(0, 0.35, 0.3); scene.add(arc);
    }
    glowSprite(scene, 0x9a8cff, 40, -8, 6, -42, 0.3);

    // Asgard fortress silhouette (far background)
    const fort = new THREE.Group(); fort.position.set(4, 0, -58); scene.add(fort);
    m(fort, box(26, 12, 6), 0x181424, 0, 6, 0);
    for (let i = -2; i <= 2; i++) {
      m(fort, box(4, 20 + Math.abs(i) * -2, 4), 0x1e1a2c, i * 6, 12, 0);
      m(fort, cone(3.2, 6, 4), 0x241e34, i * 6, 25, 0);
      m(fort, box(1.2, 2.2, 0.3), 0xff7a3a, i * 6, 15, 3.2, { glow: 1 });
    }
    m(fort, box(5, 28, 5), 0x201c30, 0, 17, 1);
    m(fort, cone(4, 8, 4), 0x2a2440, 0, 34, 1);
    glowSprite(fort, 0xff6a3a, 30, 0, 12, 4, 0.32);

    // cliffs / spires around
    let seed = 91; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < 20; i++) {
      const a = rnd() * Math.PI * 2; const r = 25 + rnd() * 28;
      const h = 4 + rnd() * 12;
      m(scene, cone(2 + rnd() * 3, h, 5), 0x241c30, Math.cos(a) * r, h / 2 - 1, Math.sin(a) * r, { rot: [0, rnd() * 3, (rnd() - 0.5) * 0.25] });
    }

    // ruin pillars + torches around the arena rim
    const torchGlows = [];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.31;
      const x = Math.cos(a) * 21.0, z = Math.sin(a) * 21.0;
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = -a + Math.PI / 2; scene.add(g);
      const h = 5.5 + (i % 3) * 1.6;
      m(g, box(1.6, 0.6, 1.6), 0x3a344c, 0, 0.1, 0);
      m(g, cyl(0.55, 0.66, h, 8), 0x4a4460, 0, h / 2 + 0.3, 0);
      m(g, box(1.5, 0.5, 1.5), 0x5a5474, 0, h + 0.55, 0);
      if (i % 2 === 0) {
        // brazier with flame
        m(g, cyl(0.5, 0.28, 0.5, 8), 0x2c2c3a, 0, h + 1.05, 0);
        const flame = m(g, cone(0.42, 1.2, 6), 0xff8a3a, 0, h + 1.8, 0, { glow: 1 });
        const flame2 = m(g, cone(0.24, 0.7, 6), 0xffe07a, 0, h + 1.7, 0, { glow: 1 });
        const gs = glowSprite(g, 0xff7a3a, 8.5, 0, h + 1.9, 0, 0.8);
        torchGlows.push({ gs, phase: i });
      } else {
        // broken column
        m(g, cyl(0.4, 0.55, 1.4, 7), 0x4a4460, 0.5, h + 1.3, 0.2, { rot: [0.3, 0, 0.6] });
      }
      // hanging banner
      m(g, box(0.1, 2.2, 0.9), i % 2 ? 0x8a2a3a : 0x3a2a6a, 0, h * 0.55, 0.72);
    }
    updaters.push((dt, t) => {
      for (const tg of torchGlows) {
        tg.gs.material.opacity = 0.55 + Math.sin(t * 9 + tg.phase) * 0.14 + Math.sin(t * 21 + tg.phase * 2) * 0.06;
      }
    });
    // drifting embers
    const EN = 70; const ep = new Float32Array(EN * 3); const ebase = [];
    for (let i = 0; i < EN; i++) { const a = rnd() * Math.PI * 2, r = rnd() * 22; ebase.push({ x: Math.cos(a) * r, y: 0.5 + rnd() * 7, z: Math.sin(a) * r, ph: rnd() * 6 }); }
    const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.BufferAttribute(ep, 3));
    const embers = new THREE.Points(eg, new THREE.PointsMaterial({ color: 0xff8a4a, size: 0.55, map: glowTexture(), transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
    scene.add(embers);
    updaters.push((dt, t) => {
      const p = eg.attributes.position;
      for (let i = 0; i < EN; i++) {
        const b = ebase[i];
        p.array[i * 3] = b.x + Math.sin(t * 0.4 + b.ph) * 1.2;
        p.array[i * 3 + 1] = ((b.y + t * 0.5) % 8) + 0.4;
        p.array[i * 3 + 2] = b.z + Math.cos(t * 0.35 + b.ph) * 1.2;
      }
      p.needsUpdate = true;
    });
  }

  return { scene, updaters };
}

// ============================================================================
export class RaidBattle {
  constructor({ profile, partySize = 4, code = 'NORTH', hooks = {} }) {
    this.profile = profile;
    this.hooks = hooks;
    this.code = code;
    this.partySize = partySize;
    const arena = buildArenaScene();
    this.scene = arena.scene;
    this.arenaUpdaters = arena.updaters;

    // camera config
    this.cam = { yaw: 0, pitch: 0.5, dist: 13.0, target: new THREE.Vector3(0, 1.2, 8), shake: 0 };
    this.hitstop = 0;
    this.time = 0;
    this.elapsed = 0;
    this.state = 'intro'; // intro | fighting | victory | defeat | ended
    this.stateT = 0;
    this.result = null;
    this.toasts = [];
    this.floating = []; // {x,y,z,text,color,size,age,life,vy}
    this.effects = [];
    this.projectiles = [];
    this.hazards = [];
    this.telegraphs = [];
    this.slashes = [];
    this.brokenParts = [];
    this.reviveCount = 0;
    this.bossDead = false;
    this.timeLimit = B.RAID_TIME_LIMIT;

    // ---- boss ----
    this.fenrir = createFenrir();
    this.fenrir.root.position.set(0, 0, 0);
    this.fenrir.root.rotation.y = 0;
    this.scene.add(this.fenrir.root);
    this.boss = {
      x: 0, z: 0, rot: 0, radius: B.BOSS_RADIUS,
      hp: B.BOSS_HP, maxHp: B.BOSS_HP,
      stagger: 0, staggerMax: B.BOSS_STAGGER_MAX,
      groggyT: 0, exposedT: 0, enraged: false,
      state: 'intro', stateT: 0, cooldown: 1.2, recoverDur: 1,
      pattern: null, charge: null, target: null, targetT: 0,
      lastPattern: null, sameCount: 0, hitFlash: 0,
      parts: PARTS.map((p) => ({ ...p, hp: p.dur, maxHp: p.dur, broken: false })),
    };
    this.fenrir.root.scale.setScalar(1.08);
    this.bossNameText = null;

    // ---- fighters ----
    this.fighters = [];
    const pStats = combatStats(profile);
    const look = profile.equipped;
    const player = this._makeFighter({
      id: 'player', name: profile.name, classId: profile.classId, gender: profile.gender, isPlayer: true,
      skin: SKIN_BY_ID[look.skinId] || defaultSkin(profile.classId),
      theme: THEME_BY_ID[look.themeId], wing: WING_BY_ID[look.wingId],
      stats: pStats, maxHp: pStats.maxHp, pos: { x: 0, z: 8.6 }, rot: Math.PI,
    });
    this.player = player;
    this.fighters.push(player);

    if (partySize >= 4) {
      const members = buildPartyMembers(profile.classId, code, 4);
      const spawns = [{ x: -2.6, z: 9.6 }, { x: 2.6, z: 9.6 }, { x: 0, z: 11.6 }];
      members.forEach((mem, i) => {
        const cls = CLASS_BY_ID[mem.classId];
        const skin = defaultSkin(mem.classId);
        const st = {
          maxHp: Math.round(cls.stats.hp * 0.8), staminaMax: 100, speed: cls.stats.speed * 0.96,
          crit: cls.stats.crit, critMult: cls.stats.critMult, staminaRegen: cls.stats.staminaRegen,
          defense: Math.min(0.5, cls.stats.defense + 0.08), damageMult: 1.05, skillCooldown: cls.skill.cooldown,
        };
        const f = this._makeFighter({
          id: `ai${i}`, name: mem.name, classId: mem.classId, gender: mem.gender, isPlayer: false,
          skin, theme: { id: 'steel', color: 0x8a94b0 }, wing: { id: 'none', kind: 'none' },
          stats: st, maxHp: st.maxHp, pos: spawns[i], rot: Math.PI,
        });
        f.ai = {
          role: mem.role, index: i,
          angleOffset: [0.0, 2.2, -2.2][i] || 0,
          dodgeCd: 0, react: 0, attackDelay: 0.4 + i * 0.25, channelRevive: null,
          reviveCheckT: 0, reposition: 0.8 + i * 0.2,
        };
        this.fighters.push(f);
      });
    }

    // slashes / effects geometry pools
    this._boltGeo = new THREE.SphereGeometry(0.16, 8, 6);
    this._arrowGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.95, 5);
    this._particleGeo = new THREE.SphereGeometry(0.09, 5, 4);

    // intro: boss howl
    this.fenrir.setMode('howl', 0);
    this.toast(`${STAGE_NAME}`, 'stage');
    this.toast(`${BOSS_NAME} — ${BOSS_EPITHET}`, 'boss');
    this._introDur = 2.0;
    this.state = 'intro';
  }

  _makeFighter({ id, name, classId, gender, isPlayer, skin, theme, wing, stats, maxHp, pos, rot }) {
    const char = createCharacter({ classId, gender, name, skin, theme, wing });
    char.root.position.set(pos.x, 0, pos.z);
    char.root.rotation.y = rot;
    this.scene.add(char.root);
    // blob shadow
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.55, 16), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.set(pos.x, 0.03, pos.z); this.scene.add(shadow);
    return {
      id, name, classId, cls: CLASS_BY_ID[classId], gender, isPlayer, char, shadow,
      x: pos.x, z: pos.z, rot,
      hp: maxHp, maxHp, stamina: 100, staminaMax: 100, ult: isPlayer ? 35 : 40,
      stats, skin, theme, wing,
      state: 'alive', // alive | downed | dead
      act: null, comboStep: -1, comboTimer: 0, buffered: null,
      cd: { skill: 0, dodge: 0, potion: 0 }, invuln: 0, teamShield: 0, teamShieldT: 0,
      staminaDelay: 0, hitFlashT: 0, downedTimer: 0, reviveProgress: 0, featherT: 0,
      damageDealt: 0, partBreaks: 0, revives: 0, ai: null, hitCount: 0,
    };
  }

  // -------------------------------------------------------------------------
  // helpers
  // -------------------------------------------------------------------------
  toast(text, kind = 'info') { this.toasts.push({ text, kind, t: this.time }); }

  float(x, y, z, text, color = '#ffffff', size = 22, life = 0.95) {
    if (this.floating.length > 46) this.floating.shift();
    this.floating.push({ x, y, z, text, color, size, age: 0, life, vy: 1.8, dx: (Math.random() - 0.5) * 0.8 });
  }

  burst(x, y, z, color, count = 12, speed = 5, life = 0.5, size = 1) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1, toneMapped: false });
      const mesh = new THREE.Mesh(this._particleGeo, mat);
      mesh.position.set(x, y, z);
      mesh.scale.setScalar(size * (0.6 + Math.random() * 0.9));
      this.scene.add(mesh);
      const a = Math.random() * Math.PI * 2, up = 0.3 + Math.random() * 0.9;
      const sp = speed * (0.4 + Math.random() * 0.8);
      this.effects.push({ mesh, vx: Math.cos(a) * sp, vy: up * sp, vz: Math.sin(a) * sp, t: 0, life: life * (0.6 + Math.random() * 0.6), gravity: 12, fade: true });
    }
  }

  ringPulse(x, z, radius, color, life = 0.45, growth = 1.4) {
    const geo = new THREE.RingGeometry(0.85, 1.0, 40);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, 0.12, z);
    mesh.scale.setScalar(radius);
    this.scene.add(mesh);
    this.effects.push({ mesh, t: 0, life, ring: true, growth, fade: true, scale0: radius });
  }

  _spawnSlash(f, def, color, big = false) {
    const style = def.mode;
    let geo;
    let rotZ = 0;
    if (style === 'circle') {
      geo = new THREE.RingGeometry(0.55, 1.0, 36, 1);
      geo.rotateX(-Math.PI / 2);
    } else {
      const half = THREE.MathUtils.degToRad(def.halfAngle || 65) * 0.82;
      geo = new THREE.RingGeometry(0.52, 1.0, 22, 1, -half + Math.PI / 2 - 0.15, half * 2 + 0.3);
      geo.rotateX(-Math.PI / 2);
      // ring angle 0 is +x; after rotateX(-90), +x stays +x; we want arc centered at +z (forward). rotate mesh by rotY = rot - PI/2 ... handled via mesh rotation.y
    }
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending });
    const mesh = new THREE.Mesh(geo, mat);
    const r = style === 'circle' ? (def.range || 3) : (def.range || 2.8);
    mesh.position.set(f.x, big ? 1.15 : 0.95, f.z);
    if (style === 'circle') {
      mesh.scale.setScalar(r);
    } else {
      mesh.scale.setScalar(r);
      // geometry arc is centered on +x (angle 0). We need it centered on local +z after rotY: local +z maps to world (sin rot, cos rot).
      // Rotating the mesh around Y by (rot - PI/2) maps local +x to world direction (sin(rot-PI/2+PI/2)...) => local +x -> (cos a, 0, -sin a) with a = rot - PI/2 => (sin rot, 0, cos rot) = forward. good
      mesh.rotation.y = f.rot - Math.PI / 2;
    }
    mesh.rotation.z = style === 'circle' ? 0 : 0;
    this.scene.add(mesh);
    this.slashes.push({ mesh, t: 0, life: big ? 0.42 : 0.26, spin: style === 'circle' ? 9 : 1, dir: (f.comboStep % 2 === 1 ? -1 : 1), style, radius: r, rotY: mesh.rotation.y, rotX: 0 });
    if (big) this.ringPulse(f.x, f.z, r * 0.9, color, 0.4, 1.5);
  }

  // -------------------------------------------------------------------------
  // Attack resolution
  // -------------------------------------------------------------------------
  _faceBoss(f) {
    const dx = this.boss.x - f.x, dz = this.boss.z - f.z;
    if (Math.hypot(dx, dz) > 0.01) { f.rot = Math.atan2(dx, dz); f.char.root.rotation.y = f.rot; }
  }

  tryAttack(f) {
    const defs = f.cls.combo;
    // allow buffering during attack
    if (f.act && f.act.type === 'attack') {
      if (f.act.t >= f.act.def.windup + f.act.def.active + f.act.def.recover * 0.35) {
        // chain immediately
      } else {
        f.buffered = { type: 'combo' };
        return true;
      }
    } else if (f.act && f.act.type !== 'attack') {
      return false;
    }
    let step = 0;
    if (f.comboTimer > 0 && f.comboStep >= 0) step = (f.comboStep + 1) % defs.length;
    const def = defs[step];
    this._startAttack(f, def, { kind: 'combo', step });
    return true;
  }

  trySkill(f) {
    if (f.cd.skill > 0) return false;
    if (f.act && f.act.type === 'attack' && f.act.t < f.act.def.windup) return false;
    if (f.act && f.act.type === 'dodge') return false;
    const def = f.cls.skill;
    f.cd.skill = def.cooldown;
    this._startAttack(f, def, { kind: 'skill', step: 0 });
    return true;
  }

  tryUlt(f) {
    if (f.ult < B.ULT_MAX) return false;
    if (f.act && f.act.type === 'dodge') return false;
    if (f.act && f.act.type === 'attack' && f.act.t < f.act.def.windup) return false;
    f.ult = 0;
    const def = f.cls.ult;
    this._startAttack(f, def, { kind: 'ult', step: 0 });
    return true;
  }

  _startAttack(f, def, extra) {
    if (this.boss.state !== 'dead' && this.state === 'fighting') this._faceBoss(f);
    f.act = { type: 'attack', def, kind: extra.kind, step: extra.step, t: 0, hitDone: false, lungeDone: false, hitTime: def.windup + 0.02 };
    f.comboStep = extra.kind === 'combo' ? extra.step : -1;
    f.comboTimer = 0;
    const circle = (def.mode === 'circle' && extra.kind === 'combo') || extra.kind === 'ult' && (f.classId === 'twinblade');
    const style = ['mage', 'archer'].includes(f.classId) ? 'ranged' : 'melee';
    f.char.playAction('attack', def.windup + def.active + def.recover, { windup: def.windup, active: def.active, classId: f.classId, step: extra.step, circle, style, swing: true });
    if (extra.kind === 'ult') {
      this.float(f.x, 2.6, f.z, `${def.name}!`, '#ffe08a', 26, 1.2);
      this.cam.shake = Math.max(this.cam.shake, 0.25);
      this.burst(f.x, 1.6, f.z, f.skin.glow, 14, 4, 0.6);
    }
  }

  tryDodge(f, dirX, dirZ) {
    if (f.act && f.act.type === 'dodge') return false;
    if (f.act && f.act.type === 'attack' && f.act.t < f.act.hitTime * 0.6) return false;
    if (f.stamina < B.DODGE_COST || f.cd.dodge > 0) return false;
    let dx = dirX, dz = dirZ;
    if (Math.abs(dx) + Math.abs(dz) < 0.01) { dx = Math.sin(f.rot); dz = Math.cos(f.rot); }
    const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    f.stamina -= B.DODGE_COST;
    f.staminaDelay = B.STAMINA_REGEN_DELAY;
    f.cd.dodge = B.DODGE_COOLDOWN;
    f.rot = Math.atan2(dx, dz);
    f.char.root.rotation.y = f.rot;
    f.act = { type: 'dodge', t: 0, dur: B.DODGE_TIME, dirX: dx, dirZ: dz, dist: B.DODGE_DISTANCE, iframe: true };
    f.char.playAction('dodge', B.DODGE_TIME);
    f.comboTimer = 0;
    this.float(f.x, 1.9, f.z, '구르기!', '#9fe8ff', 16, 0.5);
    return true;
  }

  _resolveAttackHit(f, def, kind) {
    const boss = this.boss;
    const alive = boss.state !== 'dead' && !this.bossDead;
    const bx = boss.x, bz = boss.z;
    const dx = bx - f.x, dz = bz - f.z; const dist = Math.hypot(dx, dz);
    const facingX = Math.sin(f.rot), facingZ = Math.cos(f.rot);
    const style = def.mode || 'fan';
    const color = f.skin.glow;

    if (style === 'heal') {
      // heal party + holy damage
      for (const ally of this.fighters) {
        if (ally.state !== 'alive') continue;
        if (Math.hypot(ally.x - f.x, ally.z - f.z) <= def.healRadius) {
          const amt = ally.maxHp * def.healRatio;
          ally.hp = Math.min(ally.maxHp, ally.hp + amt);
          this.float(ally.x, 2.3, ally.z, `+${Math.round(amt)}`, '#6aff9a', 20);
          this.ringPulse(ally.x, ally.z, 0.8, 0x6aff9a, 0.5, 2.2);
        }
      }
      this.ringPulse(f.x, f.z, 2.2, color, 0.55, 2.6);
      if (alive && dist <= def.range + boss.radius) {
        this._damageBoss(f, def.damage, { partMul: def.partMul, stagger: def.stagger, angleFrom: { x: f.x, z: f.z }, kind });
      }
      return;
    }

    if (style === 'projectile') {
      const range = def.range || 11;
      const aimDx = alive && dist <= range + 1.5 ? dx / (dist || 1) : facingX;
      const aimDz = alive && dist <= range + 1.5 ? dz / (dist || 1) : facingZ;
      this._spawnProjectile(f, def, kind, aimDx, aimDz, color);
      return;
    }

    if (style === 'hazard') {
      this._spawnHazardFromAttack(f, def, kind, color);
      return;
    }

    // melee: fan / circle / line
    if (style === 'line') {
      this._spawnSlash(f, { ...def, mode: 'fan', range: Math.min(def.range, 5.5), halfAngle: 28 }, color, kind !== 'combo');
      // big line slash: elongated plane
      const geo = new THREE.PlaneGeometry(def.width, def.range);
      geo.rotateX(-Math.PI / 2); geo.translate(0, 0, def.range / 2);
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(f.x, 0.55, f.z); mesh.rotation.y = f.rot;
      this.scene.add(mesh);
      this.slashes.push({ mesh, t: 0, life: 0.3, style: 'line', fixed: true });
      // line hit check: boss center within width/2 + boss radius of segment from f along facing
      if (alive) {
        const rx = bx - f.x, rz = bz - f.z;
        const along = rx * facingX + rz * facingZ;
        const perp = Math.abs(-rx * facingZ + rz * facingX);
        if (along >= -0.5 && along <= def.range + boss.radius && perp <= def.width / 2 + boss.radius * 0.85) {
          this._damageBoss(f, def.damage, { partMul: def.partMul, stagger: def.stagger, angleFrom: { x: f.x, z: f.z }, kind, heavy: kind !== 'combo' });
        }
      }
      return;
    }
    // fan / circle
    this._spawnSlash(f, def, color, kind !== 'combo' || def.mode === 'circle');
    if (!alive) return;
    let hit = false;
    if (style === 'circle') {
      hit = dist <= (def.range || 3) + boss.radius * 0.9;
    } else {
      const toBossX = dx / (dist || 1), toBossZ = dz / (dist || 1);
      const cosang = clamp(toBossX * facingX + toBossZ * facingZ, -1, 1);
      const ang = Math.acos(cosang);
      const half = THREE.MathUtils.degToRad(def.halfAngle || 65);
      const bossAnglePad = Math.asin(clamp(boss.radius * 0.85 / Math.max(dist, 0.001), 0, 1));
      hit = dist <= (def.range || 2.8) + boss.radius * 0.55 && ang <= half + bossAnglePad * 0.8;
    }
    if (hit) {
      this._damageBoss(f, def.damage, { partMul: def.partMul, stagger: def.stagger, angleFrom: { x: f.x, z: f.z }, kind, heavy: kind !== 'combo' || style === 'circle' });
    }
  }

  _spawnProjectile(f, def, kind, aimDx, aimDz, color) {
    const isArrow = f.classId === 'archer';
    const geo = isArrow ? this._arrowGeo : this._boltGeo;
    const mat = new THREE.MeshBasicMaterial({ color, toneMapped: false });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(f.x + aimDx * 0.9, 1.35, f.z + aimDz * 0.9);
    if (isArrow) {
      mesh.rotation.x = Math.PI / 2;
      mesh.rotation.z = 0;
      mesh.lookAt(mesh.position.x + aimDx, 1.35, mesh.position.z + aimDz);
      mesh.rotateX(Math.PI / 2);
    }
    const gs = glowSprite(mesh, color, isArrow ? 0.9 : 1.1, 0, 0, 0, 0.85);
    this.scene.add(mesh);
    this.projectiles.push({
      mesh, x: mesh.position.x, z: mesh.position.z, y: 1.35, dx: aimDx, dz: aimDz,
      speed: def.projectileSpeed || 28, range: def.range || 11, traveled: 0, f, def, kind, color, radius: 0.45,
    });
  }

  _spawnHazardFromAttack(f, def, kind, color) {
    const boss = this.boss;
    const target = def.target || 'facing';
    const targets = [];
    const now = this.time;
    if (target === 'bossAround') {
      const count = def.count || 5;
      targets.push({ x: boss.x, z: boss.z, delay: def.hazardDelay, follow: false });
      for (let i = 0; i < count - 1; i++) {
        const a = (i / (count - 1)) * Math.PI * 2 + now;
        targets.push({ x: boss.x + Math.cos(a) * def.spreadRadius, z: boss.z + Math.sin(a) * def.spreadRadius, delay: def.hazardDelay + 0.1 + i * 0.05, follow: false });
      }
    } else if (target === 'boss' || target === 'bossOrFacing') {
      const dist = Math.hypot(boss.x - f.x, boss.z - f.z);
      if (target === 'boss' || dist <= def.range) targets.push({ x: boss.x, z: boss.z, delay: def.hazardDelay, follow: true });
      else targets.push({ x: f.x + Math.sin(f.rot) * def.range, z: f.z + Math.cos(f.rot) * def.range, delay: def.hazardDelay, follow: false });
    } else {
      const d = def.range || 5;
      targets.push({ x: f.x + Math.sin(f.rot) * d, z: f.z + Math.cos(f.rot) * d, delay: def.hazardDelay, follow: false });
    }
    for (const t of targets) {
      // visual ring (ally color)
      const { mesh, ring } = this._makeAllyHazardMesh(t.x, t.z, def.hazardRadius || 2.6, color, t.delay);
      this.hazards.push({
        mesh, ring, x: t.x, z: t.z, radius: def.hazardRadius || 2.6, delay: t.delay, t: 0,
        ticksLeft: def.ticks || 1, tickInterval: def.tickInterval || 0.14, tickTimer: 0, fired: false,
        f, def, kind, color, follow: t.follow, startX: t.x, startZ: t.z,
      });
    }
  }

  _makeAllyHazardMesh(x, z, radius, color, delay) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const ringGeo = new THREE.RingGeometry(radius * 0.88, radius, 44);
    ringGeo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending });
    const fill = new THREE.Mesh(ringGeo, mat);
    fill.position.y = 0.07;
    g.add(fill);
    const ring = groundRing(radius, color, 0.85, 0.07);
    ring.position.y = 0.09; g.add(ring);
    const innerGeo = new THREE.CircleGeometry(radius, 40); innerGeo.rotateX(-Math.PI / 2);
    const inner = new THREE.Mesh(innerGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.1, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }));
    inner.position.y = 0.06; g.add(inner);
    g.userData = { fill, inner, ring };
    this.scene.add(g);
    return { mesh: g, ring, fill, inner };
  }

  // -------------------------------------------------------------------------
  // Damage to boss / parts
  // -------------------------------------------------------------------------
  _damageBoss(f, baseDamage, { partMul = 0.14, stagger = 10, angleFrom = null, kind = 'combo', heavy = false, silentPart = false } = {}) {
    const boss = this.boss;
    if (this.bossDead) return;
    let dmg = baseDamage * f.stats.damageMult;
    let isCrit = Math.random() < f.stats.crit;
    if (isCrit) dmg *= f.stats.critMult;
    if (boss.state === 'groggy') dmg *= B.GROGGY_TAKEN_MULT;
    if (boss.exposedT > 0) dmg *= B.EXPOSED_TAKEN_MULT;
    const brokenCount = boss.parts.filter((p) => p.broken).length;
    dmg *= 1 + B.BROKEN_PART_BONUS * brokenCount;
    dmg = Math.round(dmg);

    boss.hp = Math.max(0, boss.hp - dmg);
    f.damageDealt += dmg;
    f.ult = Math.min(B.ULT_MAX, f.ult + dmg * B.ULT_GAIN_PER_DAMAGE);
    boss.hitFlash = 0.12;

    // damage number (surface point between attacker and boss center)
    const sx = boss.x + (f.x - boss.x) * 0.45, sz = boss.z + (f.z - boss.z) * 0.45;
    const hgt = 2.1 + Math.random() * 0.9;
    if (isCrit) this.float(sx, hgt + 0.3, sz, `${dmg.toLocaleString()}!`, '#ffe24a', heavy ? 36 : 30, 1.0);
    else this.float(sx, hgt, sz, `${dmg.toLocaleString()}`, f.isPlayer ? '#ffffff' : '#bfe0ff', heavy ? 30 : 22, 0.85);

    // ---- part damage ----
    if (!silentPart && boss.state !== 'groggy') {
      let rel = 0;
      if (angleFrom) rel = normAngle(Math.atan2(angleFrom.x - boss.x, angleFrom.z - boss.z) - boss.rot);
      let part;
      if (kind === 'ult') {
        // ult hits all intact parts lightly
        for (const p of boss.parts) if (!p.broken) this._damagePart(p, dmg * partMul * 0.55, f);
      } else {
        const ar = Math.abs(rel);
        if (ar < 1.05) part = boss.parts[0]; // fangs (front)
        else if (ar > 2.1) part = boss.parts[1]; // chain armor (back)
        else part = boss.parts[2]; // paw chain (sides)
        if (part && !part.broken) this._damagePart(part, dmg * partMul, f);
      }
    }

    // ---- stagger ----
    if (boss.state !== 'groggy' && boss.state !== 'dead' && boss.state !== 'enrage') {
      boss.stagger = Math.min(boss.staggerMax * 1.2, boss.stagger + stagger);
      if (boss.stagger >= boss.staggerMax && !this._bossBusyState()) {
        this._enterGroggy();
      }
    }

    if (heavy || isCrit) this.cam.shake = Math.max(this.cam.shake, kind === 'ult' ? 0.7 : 0.22);
    if (kind === 'ult') this.hitstop = Math.max(this.hitstop, 0.07);

    // hit stop for meaty hits
    if (kind === 'skill') this.hitstop = Math.max(this.hitstop, 0.045);

    // death / enrage checks
    if (boss.hp <= 0) { this._bossDie(); return; }
    if (!boss.enraged && boss.hp <= boss.maxHp * B.ENRAGE_RATIO && boss.state !== 'enrage' && !this._bossBusyState()) {
      this._enterEnrage();
    }
  }

  _bossBusyState() {
    const s = this.boss.state;
    return s === 'groggy' || s === 'stunned' || s === 'enrage' || s === 'dead' || s === 'intro';
  }

  _damagePart(part, amount, f) {
    if (part.broken) return;
    part.hp -= amount;
    if (part.hp <= 0) {
      part.hp = 0; part.broken = true;
      this.fenrir.setPartBroken(part.id);
      this.brokenParts.push(part.id);
      f.partBreaks++;
      this.hitstop = Math.max(this.hitstop, 0.11);
      this.cam.shake = Math.max(this.cam.shake, 0.55);
      this.toast(`💥 부위 파괴! ${part.icon} ${part.name}`, 'part');
      // burst at part location
      const px = this.boss.x + Math.sin(this.boss.rot) * 1.5, pz = this.boss.z + Math.cos(this.boss.rot) * 1.5;
      this.burst(px, 2.6, pz, 0xffb04a, 26, 8, 0.9, 1.4);
      this.ringPulse(this.boss.x, this.boss.z, 3.2, 0xffb04a, 0.6, 2.2);
      this.float(px, 4.2, pz, `부위 파괴! ${part.name}`, '#ffcf7a', 26, 1.4);
      // stagger & stun
      const boss = this.boss;
      if (boss.state !== 'groggy' && boss.state !== 'dead' && boss.state !== 'enrage') {
        boss.stagger += boss.staggerMax * B.PART_BREAK_STAGGER_RATIO;
        if (boss.stagger >= boss.staggerMax) {
          this._enterGroggy();
        } else {
          this._clearTelegraphs();
          boss.state = 'stunned'; boss.stateT = 0; boss.recoverDur = B.PART_BREAK_STUN;
          boss.pattern = null; boss.charge = null;
          this.fenrir.setMode('stun');
        }
      }
    }
  }

  _enterGroggy() {
    const boss = this.boss;
    this._clearTelegraphs();
    boss.state = 'groggy'; boss.stateT = 0; boss.groggyT = B.GROGGY_TIME; boss.stagger = 0;
    boss.pattern = null; boss.charge = null;
    this.fenrir.setMode('groggy');
    this.toast('🌀 그로기! 펜리르가 무너졌다 — 총공격!', 'groggy');
    this.float(boss.x, 5.2, boss.z + 1.5, '그로기!', '#7fe9ff', 34, 1.6);
    this.ringPulse(boss.x, boss.z, 3.5, 0x7fe9ff, 0.7, 2.4);
    this.cam.shake = Math.max(this.cam.shake, 0.5);
    this.hitstop = Math.max(this.hitstop, 0.1);
  }

  _enterEnrage() {
    const boss = this.boss;
    this._clearTelegraphs();
    boss.enraged = true;
    boss.state = 'enrage'; boss.stateT = 0; boss.recoverDur = B.ENRAGE_HOWL_TIME;
    boss.pattern = null; boss.charge = null;
    this.fenrir.setEnraged(true);
    this.fenrir.setMode('howl', 0);
    this.toast('🔥 광폭화! 사슬이 끊겨 펜리르가 미쳐 날뛴다!', 'enrage');
    this.float(boss.x, 5.5, boss.z + 1.5, '광폭화!', '#ff5a4a', 40, 1.8);
    this.ringPulse(boss.x, boss.z, 4, 0xff3a2a, 0.9, 3.0);
    this.burst(boss.x, 3, boss.z, 0xff4a3a, 30, 9, 1.0, 1.5);
    this.cam.shake = Math.max(this.cam.shake, 0.9);
    this.hitstop = Math.max(this.hitstop, 0.12);
  }

  _bossDie() {
    if (this.bossDead) return;
    this.bossDead = true;
    const boss = this.boss;
    boss.hp = 0;
    this._clearTelegraphs();
    this._clearEnemyHazards();
    boss.state = 'dead'; boss.stateT = 0; boss.pattern = null; boss.charge = null;
    this.fenrir.dead = true;
    this.fenrir.setEnraged(false);
    this.state = 'victory';
    this.stateT = 0;
    this.hitstop = 0.22;
    this.cam.shake = 1.2;
    this.toast('🏆 사슬 끊긴 펜리르 토벌 성공!', 'win');
    this.float(boss.x, 5.5, boss.z + 1.0, '토벌 성공!', '#ffe08a', 44, 2.4);
    this.burst(boss.x, 3, boss.z, 0xffd24a, 40, 11, 1.4, 1.8);
    this.ringPulse(boss.x, boss.z, 4, 0xffe08a, 1.0, 3.4);
    this.finishedAt = this.time;
    for (const f of this.fighters) {
      if (f.state === 'alive') {
        f.act = null;
        f.char.clearAction();
        f.char.state = 'victory';
      }
    }
    this.resultDelay = 2.6;
  }

  // -------------------------------------------------------------------------
  // Damage to fighters / potions / revive
  // -------------------------------------------------------------------------
  _damageFighter(f, rawDamage, { source = 'boss' } = {}) {
    if (this.state !== 'fighting') return;
    if (f.state !== 'alive') return;
    if (f.invuln > 0 || (f.act && f.act.type === 'dodge' && f.act.t >= B.DODGE_IFRAME_START && f.act.t <= B.DODGE_IFRAME_END)) {
      this.float(f.x, 2.4, f.z, '회피!', '#9fe8ff', 20, 0.7);
      return;
    }
    let dmg = rawDamage * (1 - f.stats.defense);
    if (f.teamShield > 0) dmg *= (1 - f.teamShield);
    dmg = Math.max(1, Math.round(dmg));
    f.hp = Math.max(0, f.hp - dmg);
    f.hitFlashT = 0.2;
    this.float(f.x, 2.15, f.z, `-${dmg}`, f.isPlayer ? '#ff6a6a' : '#ffb0b0', f.isPlayer ? 26 : 20, 0.9);
    if (f.isPlayer) this.cam.shake = Math.max(this.cam.shake, 0.35);
    if (f.hp <= 0) this._downFighter(f);
  }

  _downFighter(f) {
    if (f.state !== 'alive') return;
    f.act = null; f.char.clearAction(); f.char.state = 'down';
    f.state = 'downed';
    f.downedTimer = B.DOWNED_BLEEDOUT;
    f.reviveProgress = 0;
    f.featherT = 0;
    f.comboStep = -1; f.comboTimer = 0;
    if (f.isPlayer && this.profile.potions.feather > 0) {
      this.profile.potions.feather -= 1;
      this.hooks.saveProfile?.();
      f.featherT = B.FEATHER_REVIVE_TIME;
      this.toast('🪶 부활 깃털이 타오른다!', 'revive');
      this.float(f.x, 2.5, f.z, '부활 깃털!', '#ffe08a', 24, 1.2);
    } else {
      this.toast(f.isPlayer ? '💀 쓰러졌다! 동료의 부활을 기다리는 중…' : `⚠️ ${f.name} 쓰러짐!`, 'down');
    }
    // defeat check: nobody alive & no feather pending
    const anyAlive = this.fighters.some((x) => x.state === 'alive');
    const anyFeather = this.fighters.some((x) => x.state === 'downed' && x.featherT > 0);
    if (!anyAlive && !anyFeather) this._defeat();
  }

  _reviveFighter(f, ratio = B.REVIVE_HP_RATIO, source = 'ally') {
    if (f.state !== 'downed') return;
    f.state = 'alive';
    f.hp = Math.round(f.maxHp * ratio);
    f.invuln = B.REVIVE_INVULN;
    f.char.state = 'idle';
    f.char.playAction('revive', 0.55);
    f.featherT = 0; f.reviveProgress = 0;
    this.reviveCount += 1;
    this.float(f.x, 2.4, f.z, source === 'feather' ? '깃털 부활!' : '부활!', '#6aff9a', 26, 1.1);
    this.ringPulse(f.x, f.z, 1.2, 0x6aff9a, 0.6, 2.4);
    this.burst(f.x, 1.4, f.z, 0x8affaa, 14, 4, 0.6);
    this.toast(`${f.name} 부활!`, 'revive');
  }

  usePotion(f, id) {
    if (f.state !== 'alive') return false;
    if (f.cd.potion > 0) return false;
    const pot = this.profile.potions;
    if (!pot[id] || pot[id] <= 0) {
      if (f.isPlayer) this.toast(`${id === 'hp_potion' ? '체력 포션' : id === 'stamina_potion' ? '스태미나 물약' : '부활 깃털'}이(가) 없습니다.`, 'warn');
      return false;
    }
    if (id === 'hp_potion') {
      if (f.hp >= f.maxHp) { if (f.isPlayer) this.toast('체력이 이미 가득 찼습니다.', 'warn'); return false; }
      const amt = Math.round(f.maxHp * 0.45);
      f.hp = Math.min(f.maxHp, f.hp + amt);
      pot.hp_potion -= 1;
      this.float(f.x, 2.3, f.z, `+${amt} ❤`, '#6aff9a', 24, 1.0);
      this.ringPulse(f.x, f.z, 0.8, 0x6aff9a, 0.5, 2.0);
      this.toast(`🧪 체력 포션 사용 (남은 ${pot.hp_potion}개)`, 'item');
    } else if (id === 'stamina_potion') {
      if (f.stamina >= f.staminaMax) { if (f.isPlayer) this.toast('스태미나가 이미 가득 찼습니다.', 'warn'); return false; }
      f.stamina = Math.min(f.staminaMax, f.stamina + 80);
      pot.stamina_potion -= 1;
      this.float(f.x, 2.3, f.z, '+80 ⚡', '#ffe24a', 22, 0.9);
      this.toast(`⚡ 스태미나 물약 사용 (남은 ${pot.stamina_potion}개)`, 'item');
    } else if (id === 'feather') {
      if (f.isPlayer) this.toast('🪶 부활 깃털은 쓰러지면 자동으로 발동합니다.', 'item');
      return false;
    }
    f.cd.potion = 0.7;
    this.hooks.saveProfile?.();
    return true;
  }

  _defeat() {
    if (this.state !== 'fighting') return;
    this.state = 'defeat'; this.stateT = 0; this.resultDelay = 2.0;
    this._clearTelegraphs();
    this.toast('💀 파티 전멸… 원정 실패', 'lose');
    for (const f of this.fighters) { f.act = null; f.char.clearAction(); }
  }

  // -------------------------------------------------------------------------
  // Telegraphed boss patterns
  // -------------------------------------------------------------------------
  _clearTelegraphs() {
    for (const t of this.telegraphs) {
      if (t.mesh) { this.scene.remove(t.mesh); }
      if (t.mesh2) { this.scene.remove(t.mesh2); }
    }
    this.telegraphs = [];
  }

  _clearEnemyHazards() { /* boss hazards are all in telegraphs */ }

  _aliveFighters() { return this.fighters.filter((f) => f.state === 'alive'); }

  _pickBossTarget() {
    const alive = this._aliveFighters();
    if (!alive.length) return null;
    // bias towards player ~40%
    if (this.player.state === 'alive' && Math.random() < 0.4) return this.player;
    return alive[Math.floor(Math.random() * alive.length)];
  }

  _choosePattern() {
    const boss = this.boss;
    const alive = this._aliveFighters();
    if (!alive.length) return 'idle';
    const target = this._pickBossTarget();
    const dist = Math.hypot(target.x - boss.x, target.z - boss.z);
    const nearCount = alive.filter((f) => Math.hypot(f.x - boss.x, f.z - boss.z) <= 5.4).length;
    const opts = [];
    opts.push({ type: 'fan', w: dist <= 8.5 ? 3 : 0.6 });
    opts.push({ type: 'shock', w: nearCount >= 1 ? 2.2 + nearCount * 0.5 : 0.4 });
    opts.push({ type: 'charge', w: dist >= 3.2 ? 2.6 : 1.0 });
    if (boss.enraged) opts.push({ type: 'hunt', w: 2.6 });
    for (const o of opts) {
      if (o.type === boss.lastPattern) o.w *= boss.sameCount >= 1 ? 0.15 : 0.55;
    }
    const total = opts.reduce((s, o) => s + o.w, 0);
    let r = Math.random() * total, pick = opts[0].type;
    for (const o of opts) { r -= o.w; if (r <= 0) { pick = o.type; break; } }
    if (pick === boss.lastPattern) boss.sameCount++; else { boss.lastPattern = pick; boss.sameCount = 1; }
    return pick;
  }

  _startPattern(type) {
    const boss = this.boss;
    const P = PATTERNS[type];
    const p2 = boss.enraged;
    const target = this._pickBossTarget();
    if (!target) return;
    const windup = p2 ? (P.windupP2 ?? P.windup) : P.windup;
    const recover = P.recover;
    const damage = p2 ? (P.damageP2 ?? P.damage) : P.damage;
    const dirX = target.x - boss.x, dirZ = target.z - boss.z;
    const angToTarget = Math.atan2(dirX, dirZ);
    const pat = { type, t: 0, windup, recover, damage, fired: false, targetId: target.id, dirX: Math.sin(angToTarget), dirZ: Math.cos(angToTarget) };
    boss.state = 'windup'; boss.stateT = 0; boss.recoverDur = recover; boss.pattern = pat; boss.charge = null;

    if (type === 'fan') {
      // face target and lock direction
      boss.rot = angToTarget;
      this.fenrir.root.rotation.y = boss.rot;
      const radius = P.range;
      const half = THREE.MathUtils.degToRad(P.halfAngle);
      const zone = makeFanZone(radius, half, 0xff3324);
      zone.position.set(boss.x, 0, boss.z);
      zone.rotation.y = angToTarget;
      this.scene.add(zone);
      this.telegraphs.push({ type: 'fan', mesh: zone, t: 0, windup, fired: false, x: boss.x, z: boss.z, dirX: Math.sin(angToTarget), dirZ: Math.cos(angToTarget), ang: angToTarget, radius, half, damage, aiReactT: 0.12 + Math.random() * 0.3, boss });
      this.fenrir.setMode('bite', 0);
    } else if (type === 'shock') {
      const zone = makeCircleZone(P.radius, 0xff3324);
      zone.position.set(boss.x, 0, boss.z);
      this.scene.add(zone);
      this.telegraphs.push({ type: 'shock', mesh: zone, t: 0, windup, fired: false, x: boss.x, z: boss.z, radius: P.radius, damage, aiReactT: 0.12 + Math.random() * 0.3, boss });
      this.fenrir.setMode('slam', 0);
    } else if (type === 'charge') {
      boss.rot = angToTarget; this.fenrir.root.rotation.y = boss.rot;
      const zone = makeLaneZone(P.length, P.width, 0xff3324);
      zone.position.set(boss.x, 0, boss.z);
      zone.rotation.y = angToTarget;
      this.scene.add(zone);
      // clamped end point inside arena
      let endDist = P.length;
      const ox = boss.x, oz = boss.z;
      const dx = Math.sin(angToTarget), dz = Math.cos(angToTarget);
      // solve |o + d*t| = 11.8
      const bq = ox * dx + oz * dz; const cq = ox * ox + oz * oz - 11.8 * 11.8;
      const disc = bq * bq - cq;
      if (disc > 0) { const tt = -bq + Math.sqrt(disc); endDist = Math.min(endDist, Math.max(2.5, tt)); }
      zone.scale.z = endDist / P.length;
      this.telegraphs.push({ type: 'charge', mesh: zone, t: 0, windup, fired: false, x: ox, z: oz, dirX: dx, dirZ: dz, ang: angToTarget, length: endDist, width: P.width, damage, speed: p2 ? (P.speedP2 ?? P.speed) : P.speed, aiReactT: 0.12 + Math.random() * 0.3, boss });
      this.fenrir.setMode('run');
    } else if (type === 'hunt') {
      const alive = this._aliveFighters();
      // pick up to count targets, prefer distinct fighters
      const picks = [target];
      const others = alive.filter((f) => f !== target);
      for (let i = others.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [others[i], others[j]] = [others[j], others[i]]; }
      for (const o of others) { if (picks.length >= P.count) break; picks.push(o); }
      // if fewer fighters than count, add circles near boss/target
      const marked = picks.map((f) => ({ x: f.x, z: f.z }));
      while (marked.length < P.count) { const a = Math.random() * 6.28; marked.push({ x: target.x + Math.cos(a) * 3, z: target.z + Math.sin(a) * 3 }); }
      const zones = [];
      for (const mk of marked) {
        const zone = makeCircleZone(P.radius, 0xff5030);
        zone.position.set(mk.x, 0, mk.z);
        this.scene.add(zone);
        zones.push(zone);
      }
      this.telegraphs.push({ type: 'hunt', meshes: zones, mesh: null, t: 0, windup, fired: false, points: marked, radius: P.radius, damage, aiReactT: 0.1 + Math.random() * 0.25, boss });
      this.fenrir.setMode('hunt', 0);
    }
  }

  _fireTelegraph(tg) {
    const boss = this.boss;
    tg.fired = true;
    const zoneColor = 0xff5a3a;
    if (tg.type === 'fan') {
      this.cam.shake = Math.max(this.cam.shake, 0.45);
      this.ringPulse(tg.x + tg.dirX * 2.5, tg.z + tg.dirZ * 2.5, 1.6, 0xff5a3a, 0.4, 2.4);
      for (const f of this.fighters) {
        if (f.state !== 'alive') continue;
        const rx = f.x - tg.x, rz = f.z - tg.z; const d = Math.hypot(rx, rz);
        if (d > tg.radius + 0.35) continue;
        const ang = Math.acos(clamp((rx * tg.dirX + rz * tg.dirZ) / (d || 1), -1, 1));
        if (ang <= tg.half + 0.05) this._damageFighter(f, tg.damage);
      }
    } else if (tg.type === 'shock') {
      this.cam.shake = Math.max(this.cam.shake, 0.7);
      this.ringPulse(tg.x, tg.z, tg.radius, 0xff4a2a, 0.55, 2.2);
      this.burst(tg.x, 0.5, tg.z, 0xff6a3a, 20, 10, 0.6, 1.2);
      for (const f of this.fighters) {
        if (f.state !== 'alive') continue;
        if (Math.hypot(f.x - tg.x, f.z - tg.z) <= tg.radius + 0.3) this._damageFighter(f, tg.damage);
      }
    } else if (tg.type === 'hunt') {
      this.cam.shake = Math.max(this.cam.shake, 0.5);
      for (const pt of tg.points) {
        this.ringPulse(pt.x, pt.z, tg.radius, 0xff4a2a, 0.5, 2.0);
        this.burst(pt.x, 0.5, pt.z, 0xff5a3a, 10, 7, 0.5, 1.0);
      }
      for (const f of this.fighters) {
        if (f.state !== 'alive') continue;
        for (const pt of tg.points) {
          if (Math.hypot(f.x - pt.x, f.z - pt.z) <= tg.radius + 0.25) { this._damageFighter(f, tg.damage); break; }
        }
      }
    } else if (tg.type === 'charge') {
      boss.charge = { t: 0, dirX: tg.dirX, dirZ: tg.dirZ, distance: tg.length, speed: tg.speed, hitIds: new Set(), damage: tg.damage, width: tg.width };
      boss.state = 'active'; boss.stateT = 0;
    }
  }

  // -------------------------------------------------------------------------
  // Update
  // -------------------------------------------------------------------------
  update(rawDt, input) {
    const dtReal = Math.min(B.MAX_DT, rawDt);
    this.time += dtReal;
    for (const u of this.arenaUpdaters) u(dtReal, this.time);

    // camera shake decay & hitstop
    this.cam.shake = Math.max(0, this.cam.shake - dtReal * 2.2);
    let dt = dtReal;
    if (this.hitstop > 0) { this.hitstop -= dtReal; dt = 0; }

    // floating texts always age with real dt
    for (let i = this.floating.length - 1; i >= 0; i--) {
      const ft = this.floating[i]; ft.age += dtReal; ft.y += dtReal * ft.vy; ft.vy *= (1 - dtReal * 1.2);
      if (ft.age >= ft.life) this.floating.splice(i, 1);
    }
    // effects
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const e = this.effects[i]; e.t += dtReal;
      if (e.ring) {
        const k = e.t / e.life; const s = e.scale0 * (1 + (e.growth - 1) * k);
        e.mesh.scale.setScalar(s); e.mesh.material.opacity = Math.max(0, 0.9 * (1 - k));
      } else {
        e.mesh.position.x += e.vx * dtReal; e.mesh.position.y += e.vy * dtReal; e.mesh.position.z += e.vz * dtReal;
        e.vy -= e.gravity * dtReal;
        if (e.mesh.position.y < 0.05) { e.mesh.position.y = 0.05; e.vy *= -0.3; }
        e.mesh.material.opacity = Math.max(0, 1 - e.t / e.life);
      }
      if (e.t >= e.life) { this.scene.remove(e.mesh); e.mesh.material.dispose?.(); this.effects.splice(i, 1); }
    }
    // slashes
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const s = this.slashes[i]; s.t += dtReal; const k = s.t / s.life;
      s.mesh.material.opacity = Math.max(0, 0.95 * (1 - k));
      if (s.style === 'circle') { s.mesh.rotation.z += s.spin * dtReal; s.mesh.scale.setScalar(s.radius * (0.7 + 0.45 * k)); }
      else if (s.style === 'fan') { s.mesh.rotation.z = s.dir * (-0.6 + 1.2 * k); s.mesh.scale.setScalar(s.radius * (0.82 + 0.22 * k)); }
      else if (s.style === 'line') { s.mesh.scale.y = 1; s.mesh.material.opacity = Math.max(0, 0.75 * (1 - k)); }
      if (s.t >= s.life) { this.scene.remove(s.mesh); s.mesh.material.dispose?.(); this.slashes.splice(i, 1); }
    }

    // ---------- state machine ----------
    if (this.state === 'intro') {
      this.stateT += dtReal;
      const introDur = this._introDur;
      this.fenrir.setMode('howl', this.stateT / introDur);
      this.boss.stateT += dtReal;
      // allow idle animations of fighters; not acting
      this._updateFightersPassive(dtReal);
      if (this.stateT >= introDur) {
        this.state = 'fighting'; this.stateT = 0;
        this.boss.state = 'idle'; this.boss.stateT = 0; this.boss.cooldown = 0.8;
        this.fenrir.setMode('idle');
        this.toast('⚔️ 전투 시작!', 'go');
      }
      this._updateCamera(dtReal);
      return;
    }
    if (this.state === 'victory' || this.state === 'defeat') {
      this.stateT += dtReal;
      this.fenrir.update(dtReal);
      for (const f of this.fighters) { f.char.update(dtReal); f.shadow.position.set(f.x, 0.03, f.z); }
      this._updateProjectiles(dtReal);
      this._updateHazards(dtReal);
      if (this.stateT >= (this.resultDelay || 2.2) && !this.result) this._finalizeResult();
      this._updateCamera(dtReal);
      return;
    }
    if (this.state === 'ended') { this.fenrir.update(dtReal); return; }

    this.elapsed += dt;
    if (this.elapsed >= this.timeLimit) { this._defeat(); return; }

    // ---------- player input ----------
    const p = this.player;
    const mv = this._cameraRelative(input.moveX || 0, input.moveY || 0);
    const pressed = input.pressed || {};
    if (p.state === 'alive') {
      if (pressed.attack) this.tryAttack(p);
      if (pressed.skill) { if (!this.trySkill(p)) { /* cooldown */ } }
      if (pressed.ult) { if (!this.tryUlt(p)) this.toast(p.ult < B.ULT_MAX ? `궁극기 게이지 ${Math.floor(p.ult)}%` : '지금은 사용할 수 없습니다.', 'warn'); }
      if (pressed.dodge) this.tryDodge(p, mv.x, mv.z);
      if (pressed.hp_potion) this.usePotion(p, 'hp_potion');
      if (pressed.stamina_potion) this.usePotion(p, 'stamina_potion');
      if (pressed.feather) this.usePotion(p, 'feather');
    }
    if (pressed) for (const k of Object.keys(pressed)) pressed[k] = false;

    // ---------- boss timers ----------
    const boss = this.boss;
    if (!this.bossDead) {
      if (boss.exposedT > 0) boss.exposedT -= dt;
      if (boss.hitFlash > 0) boss.hitFlash -= dt;
    }

    // ---------- fighters update ----------
    this._updateFighter(p, dt, mv, input);
    for (const f of this.fighters) {
      if (f === p) continue;
      this._updateAIFighter(f, dt);
    }
    // proximity revive on downed fighters
    for (const f of this.fighters) {
      if (f.state !== 'downed') continue;
      if (f.featherT > 0) {
        f.featherT -= dt;
        if (f.featherT <= 0) { this._reviveFighter(f, B.FEATHER_REVIVE_RATIO, 'feather'); }
        continue;
      }
      f.downedTimer -= dt;
      let reviver = null;
      for (const o of this.fighters) {
        if (o.state !== 'alive') continue;
        if (Math.hypot(o.x - f.x, o.z - f.z) <= B.REVIVE_RADIUS) { reviver = o; break; }
      }
      if (reviver) {
        // reviver channels (AI stops; player channels by standing near)
        f.reviveProgress += dt / B.REVIVE_TIME;
        if (reviver.ai) {
          reviver.channelTarget = f;
          reviver.act = null; reviver.char.clearAction(); reviver.char.state = 'cast';
          reviver.rot = Math.atan2(f.x - reviver.x, f.z - reviver.z); reviver.char.root.rotation.y = reviver.rot;
        } else {
          reviver.char.state = 'cast';
          reviver.channelTarget = f;
        }
        if (f.reviveProgress >= 1) {
          reviver.char.state = 'idle';
          reviver.channelTarget = null;
          reviver.revives += 1;
          this._reviveFighter(f);
        }
      } else {
        f.reviveProgress = Math.max(0, f.reviveProgress - dt * 0.5);
      }
      if (f.downedTimer <= 0) {
        f.state = 'dead';
        f.char.state = 'dead';
        this.toast(`☠️ ${f.name} 전투 불능`, 'down');
      }
    }
    if (p.channelTarget) {
      // player channel ends if target revived / out of range
      const t = p.channelTarget;
      if (t.state !== 'downed' || Math.hypot(p.x - t.x, p.z - t.z) > B.REVIVE_RADIUS + 0.3) { p.channelTarget = null; p.char.state = 'idle'; }
    }
    // defeat check
    if (this.state === 'fighting') {
      const anyAlive = this.fighters.some((x) => x.state === 'alive');
      const anyFeather = this.fighters.some((x) => x.state === 'downed' && x.featherT > 0);
      if (!anyAlive && !anyFeather) this._defeat();
    }

    // ---------- boss update ----------
    this._updateBoss(dt);
    this._updateProjectiles(dt);
    this._updateHazards(dt);

    // ---------- team shields ----------
    for (const f of this.fighters) {
      if (f.teamShieldT > 0) { f.teamShieldT -= dt; if (f.teamShieldT <= 0) f.teamShield = 0; }
      if (f.invuln > 0) f.invuln -= dt;
      if (f.hitFlashT > 0) f.hitFlashT -= dt;
      if (f.cd.dodge > 0) f.cd.dodge -= dt;
      if (f.cd.skill > 0) f.cd.skill -= dt;
      if (f.cd.potion > 0) f.cd.potion -= dt;
      if (f.comboTimer > 0) { f.comboTimer -= dt; if (f.comboTimer <= 0) f.comboStep = -1; }
    }

    // ---------- characters animation ----------
    this.fenrir.update(dtReal);
    for (const f of this.fighters) {
      f.char.update(dt);
      f.shadow.position.set(f.x, 0.03, f.z);
      f.shadow.scale.setScalar(f.state === 'downed' || f.state === 'dead' ? 1.2 : 1);
      f.char.root.position.x = f.x; f.char.root.position.z = f.z;
      f.char.root.rotation.y = f.rot;
      f.char.root.visible = true;
    }
    if (this.bossNameText) this.bossNameText.visible = !this.bossDead && this.boss.state !== 'dead';

    this._updateCamera(dtReal);
  }

  _cameraRelative(mx, my) {
    const yaw = this.cam.yaw;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const rx = -fz, rz = fx;
    let x = rx * mx + fx * my, z = rz * mx + fz * my;
    const l = Math.hypot(x, z);
    if (l > 1) { x /= l; z /= l; }
    return { x, z };
  }

  _updateFightersPassive(dt) {
    for (const f of this.fighters) {
      f.char.moving = false; f.char.moveSpeed = 0;
      f.char.update(dt);
      f.char.root.position.x = f.x; f.char.root.position.z = f.z;
      f.char.root.rotation.y = f.rot;
      f.shadow.position.set(f.x, 0.03, f.z);
    }
  }

  _updateFighter(f, dt, mv, input) {
    if (f.state !== 'alive') {
      f.char.moving = false; f.char.moveSpeed = 0;
      return;
    }
    const moving = !f.channelTarget && (Math.abs(mv.x) + Math.abs(mv.z) > 0.05);
    let speed = f.stats.speed;

    // stamina regen
    if (f.staminaDelay > 0) f.staminaDelay -= dt;
    else f.stamina = Math.min(f.staminaMax, f.stamina + f.stats.staminaRegen * dt);

    if (f.act) {
      const a = f.act;
      a.t += dt;
      if (a.type === 'attack') {
        const def = a.def;
        const windEnd = def.windup;
        const actEnd = def.windup + def.active;
        const end = actEnd + def.recover;
        // forward lunge
        if ((def.moveForward || 0) > 0 && a.t <= actEnd + 0.05) {
          const lungeSpeed = def.moveForward / Math.max(0.12, def.windup + def.active * 0.5);
          if (!a.lungeDone) {
            const step = lungeSpeed * dt;
            let nx = f.x + Math.sin(f.rot) * step, nz = f.z + Math.cos(f.rot) * step;
            const rr = Math.hypot(nx, nz);
            if (rr > B.FIGHT_RADIUS) { nx = nx / rr * B.FIGHT_RADIUS; nz = nz / rr * B.FIGHT_RADIUS; }
            // don't walk through boss
            const db = Math.hypot(nx - this.boss.x, nz - this.boss.z);
            if (db > this.boss.radius + 0.7 || db > Math.hypot(f.x - this.boss.x, f.z - this.boss.z)) { f.x = nx; f.z = nz; }
          }
        }
        if (!a.hitDone && a.t >= windEnd && !this.bossDead) {
          a.hitDone = true;
          this._resolveAttackHit(f, def, a.kind);
        }
        if (a.t >= end) {
          f.act = null;
          if (a.kind === 'combo') { f.comboTimer = B.COMBO_WINDOW; }
          if (f.buffered) { const b = f.buffered; f.buffered = null; if (b.type === 'combo') this.tryAttack(f); }
        } else if (f.buffered && f.buffered.type === 'combo' && a.t >= actEnd + def.recover * 0.3) {
          f.buffered = null;
          this.tryAttack(f);
        }
      } else if (a.type === 'dodge') {
        const k = Math.min(1, a.t / a.dur);
        const eased = 1 - (1 - k) * (1 - k);
        const targetDist = a.dist * eased;
        const prev = a.dist * (1 - (1 - Math.max(0, (a.t - dt) / a.dur)) ** 2);
        const step = targetDist - prev;
        let nx = f.x + a.dirX * step, nz = f.z + a.dirZ * step;
        const rr = Math.hypot(nx, nz);
        if (rr > B.FIGHT_RADIUS) { nx = nx / rr * B.FIGHT_RADIUS; nz = nz / rr * B.FIGHT_RADIUS; }
        f.x = nx; f.z = nz;
        if (a.t >= a.dur) { f.act = null; if (f.buffered) { const b = f.buffered; f.buffered = null; if (b.type === 'combo') this.tryAttack(f); } }
      } else if (a.type === 'hit') {
        if (a.t >= a.dur) f.act = null;
      }
      f.char.moving = false; f.char.moveSpeed = 0;
      return;
    }

    if (f.channelTarget) { f.char.moving = false; f.char.moveSpeed = 0; return; }

    if (moving) {
      const nx = f.x + mv.x * speed * dt, nz = f.z + mv.z * speed * dt;
      let cx = nx, cz = nz;
      const rr = Math.hypot(cx, cz);
      if (rr > B.FIGHT_RADIUS) { cx = cx / rr * B.FIGHT_RADIUS; cz = cz / rr * B.FIGHT_RADIUS; }
      // keep out of boss body
      const bd = Math.hypot(cx - this.boss.x, cz - this.boss.z);
      const minD = this.boss.radius + 0.55;
      if (bd < minD && !this.bossDead) { cx = this.boss.x + (cx - this.boss.x) / (bd || 1) * minD; cz = this.boss.z + (cz - this.boss.z) / (bd || 1) * minD; }
      f.x = cx; f.z = cz;
      const targetRot = Math.atan2(mv.x, mv.z);
      f.rot = turnToward(f.rot, targetRot, dt * 12);
      f.char.moving = true; f.char.moveSpeed = speed;
    } else {
      f.char.moving = false; f.char.moveSpeed = 0;
    }
    f.char.root.position.x = f.x; f.char.root.position.z = f.z;
    f.char.root.rotation.y = f.rot;
  }

  _updateAIFighter(f, dt) {
    if (f.state !== 'alive') { f.char.moving = false; f.char.moveSpeed = 0; return; }
    const ai = f.ai;
    const boss = this.boss;
    const cls = f.cls;
    if (ai.dodgeCd > 0) ai.dodgeCd -= dt;

    // ---- revive duty ----
    if (f.channelTarget) {
      // handled by proximity revive loop (keeps channel until target revived or out of range)
      if (f.channelTarget.state !== 'downed') { f.channelTarget = null; f.char.state = 'idle'; }
      f.char.moving = false; return;
    }
    let downedAlly = null;
    for (const o of this.fighters) {
      if (o !== f && o.state === 'downed' && o.featherT <= 0) { downedAlly = o; break; }
    }
    if (downedAlly) {
      // nearest alive AI goes to revive (prefer non-tank: cleric first)
      const alive = this.fighters.filter((x) => x.state === 'alive');
      let reviver = null, bestD = 1e9;
      for (const o of alive) {
        if (!o.ai) continue;
        let score = Math.hypot(o.x - downedAlly.x, o.z - downedAlly.z);
        if (o.classId === 'cleric' || o.classId === 'greatsword') score -= 3;
        if (o.classId === 'tank') score += 2;
        if (score < bestD) { bestD = score; reviver = o; }
      }
      if (reviver === f) {
        const dx = downedAlly.x - f.x, dz = downedAlly.z - f.z; const d = Math.hypot(dx, dz);
        if (d > B.REVIVE_RADIUS - 0.35) {
          this._aiMoveToward(f, downedAlly.x, downedAlly.z, dt, f.stats.speed);
        } else {
          f.char.moving = false; f.char.moveSpeed = 0;
          f.rot = Math.atan2(dx, dz); f.char.root.rotation.y = f.rot;
          f.char.state = 'cast'; f.channelTarget = downedAlly; // proximity loop finishes it
        }
        return;
      }
    }

    // ---- dodge telegraphs ----
    if (ai.dodgeCd <= 0 && f.stamina >= B.DODGE_COST + 5 && !f.act) {
      for (const tg of this.telegraphs) {
        if (tg.aiReactT > 0) continue;
        const esc = this._aiThreatEscape(f, tg);
        if (esc) {
          if (this.tryDodge(f, esc.x, esc.z)) { ai.dodgeCd = 0.7; }
          return;
        }
      }
    }

    // ---- attack logic ----
    const distBoss = Math.hypot(boss.x - f.x, boss.z - f.z);
    const reach = cls.aiReach + boss.radius - 1.3; // aiReach is center-distance threshold from data (e.g. 4.0)
    const inBasic = distBoss <= (cls.aiReach || 4.0) + 0.4;
    const inSkill = distBoss <= (cls.aiSkillReach || 5) + 0.4;

    if (f.act) {
      // during attack/dodge nothing else (AI doesn't go through _updateFighter, so handle both here)
      const a = f.act;
      a.t += dt;
      if (a.type === 'dodge') {
        const k = Math.min(1, a.t / a.dur);
        const eased = 1 - (1 - k) * (1 - k);
        const prev = a.dist * (1 - (1 - Math.max(0, (a.t - dt) / a.dur)) ** 2);
        const step = a.dist * eased - prev;
        let nx = f.x + a.dirX * step, nz = f.z + a.dirZ * step;
        const rr = Math.hypot(nx, nz);
        if (rr > B.FIGHT_RADIUS) { nx = nx / rr * B.FIGHT_RADIUS; nz = nz / rr * B.FIGHT_RADIUS; }
        f.x = nx; f.z = nz;
        if (a.t >= a.dur) f.act = null;
        f.char.moving = false; f.char.moveSpeed = 0;
        f.char.root.position.x = f.x; f.char.root.position.z = f.z;
        return;
      }
      const def = a.def;
      if (!def) { f.act = null; return; }
      if ((def.moveForward || 0) > 0 && a.t <= def.windup + def.active + 0.05) {
        const lungeSpeed = def.moveForward / Math.max(0.12, def.windup + def.active * 0.5);
        const step = lungeSpeed * dt;
        let nx = f.x + Math.sin(f.rot) * step, nz = f.z + Math.cos(f.rot) * step;
        const rr = Math.hypot(nx, nz);
        if (rr > B.FIGHT_RADIUS) { nx = nx / rr * B.FIGHT_RADIUS; nz = nz / rr * B.FIGHT_RADIUS; }
        const db = Math.hypot(nx - boss.x, nz - boss.z);
        if (db > boss.radius + 0.6 || db > distBoss) { f.x = nx; f.z = nz; }
      }
      if (!a.hitDone && a.t >= def.windup && !this.bossDead) { a.hitDone = true; this._resolveAttackHit(f, def, a.kind); }
      if (a.t >= def.windup + def.active + def.recover) {
        f.act = null;
        if (a.kind === 'combo') f.comboTimer = B.COMBO_WINDOW;
      }
      f.char.moving = false; f.char.moveSpeed = 0;
      f.char.root.position.x = f.x; f.char.root.position.z = f.z;
      return;
    }

    if (this.bossDead || boss.state === 'dead') {
      f.char.moving = false; f.char.moveSpeed = 0; return;
    }

    // face boss
    const targetRot = Math.atan2(boss.x - f.x, boss.z - f.z);
    // choose desired standing spot around boss
    let desiredAngle, desiredDist;
    const role = f.classId;
    if (role === 'tank' || role === 'greatsword' || role === 'cleric') {
      desiredAngle = boss.rot + (ai.index % 2 === 0 ? 0.35 : -0.35);
      desiredDist = boss.radius + (role === 'tank' ? 1.55 : 1.85);
    } else if (role === 'twinblade') {
      desiredAngle = boss.rot + Math.PI + (ai.index % 2 === 0 ? 0.5 : -0.5);
      desiredDist = boss.radius + 1.5;
    } else {
      // ranged (mage / archer): opposite side of boss from melee, in a fan
      desiredAngle = boss.rot + Math.PI / 2 * (ai.index % 2 === 0 ? 1 : -1) + (ai.index - 1) * 0.35;
      desiredDist = role === 'archer' ? 8.4 : 8.0;
    }
    // if boss is groggy, everyone closes in to attack
    if (boss.state === 'groggy') {
      desiredAngle = boss.rot + (ai.index - 1) * 0.9;
      desiredDist = boss.radius + 1.8;
    }
    const setbackFromWall = 11.5;
    let px = boss.x + Math.sin(desiredAngle) * desiredDist;
    let pz = boss.z + Math.cos(desiredAngle) * desiredDist;
    const pr = Math.hypot(px, pz);
    if (pr > 13.5) { px = px / pr * 13.5; pz = pz / pr * 13.5; }
    const dToSpot = Math.hypot(px - f.x, pz - f.z);

    // ranged AI: back away from boss if too close
    if ((role === 'mage' || role === 'archer') && distBoss < 5.2) {
      const dx = f.x - boss.x, dz = f.z - boss.z; const d = Math.hypot(dx, dz) || 1;
      this._aiMoveDir(f, dx / d, dz / d, dt, f.stats.speed * 1.05);
      f.rot = turnToward(f.rot, targetRot, dt * 8);
      f.char.root.rotation.y = f.rot;
      return;
    }

    // in position & can attack?
    const canSkill = f.cd.skill <= 0 && inSkill && (role === 'cleric' ? (this.fighters.some((o) => o.state === 'alive' && o.hp < o.maxHp * 0.65) || inBasic) : true);
    const canUlt = f.ult >= B.ULT_MAX && inSkill;
    if (canUlt) {
      this._aiFaceBoss(f, targetRot);
      this.tryUlt(f);
      return;
    }
    if (canSkill && (role !== 'cleric' || inBasic)) {
      this._aiFaceBoss(f, targetRot);
      this.trySkill(f);
      return;
    }
    if (inBasic) {
      this._aiFaceBoss(f, targetRot);
      ai.attackDelay -= dt;
      if (ai.attackDelay <= 0) {
        ai.attackDelay = role === 'twinblade' ? 0.2 : role === 'mage' || role === 'archer' ? 0.3 : 0.32;
        this.tryAttack(f);
      }
      return;
    }
    // move toward desired spot (or directly toward boss if far)
    if (dToSpot > 0.7) {
      const dx = px - f.x, dz = pz - f.z; const d = Math.hypot(dx, dz) || 1;
      this._aiMoveDir(f, dx / d, dz / d, dt, f.stats.speed);
      f.rot = turnToward(f.rot, Math.atan2(dx, dz), dt * 9);
      f.char.root.rotation.y = f.rot;
    } else {
      f.rot = turnToward(f.rot, targetRot, dt * 8);
      f.char.root.rotation.y = f.rot;
      f.char.moving = false; f.char.moveSpeed = 0;
    }
  }

  _aiFaceBoss(f, targetRot) {
    f.rot = targetRot; f.char.root.rotation.y = f.rot;
  }

  _aiMoveToward(f, tx, tz, dt, speed) {
    const dx = tx - f.x, dz = tz - f.z; const d = Math.hypot(dx, dz) || 1;
    this._aiMoveDir(f, dx / d, dz / d, dt, speed);
    f.rot = turnToward(f.rot, Math.atan2(dx, dz), dt * 10);
    f.char.root.rotation.y = f.rot;
  }

  _aiMoveDir(f, mx, mz, dt, speed) {
    let nx = f.x + mx * speed * dt, nz = f.z + mz * speed * dt;
    const rr = Math.hypot(nx, nz);
    if (rr > B.FIGHT_RADIUS) { nx = nx / rr * B.FIGHT_RADIUS; nz = nz / rr * B.FIGHT_RADIUS; }
    const bd = Math.hypot(nx - this.boss.x, nz - this.boss.z);
    const minD = this.boss.radius + 0.55;
    if (bd < minD && !this.bossDead) { nx = this.boss.x + (nx - this.boss.x) / (bd || 1) * minD; nz = this.boss.z + (nz - this.boss.z) / (bd || 1) * minD; }
    f.x = nx; f.z = nz;
    f.char.moving = true; f.char.moveSpeed = speed;
  }

  _aiThreatEscape(f, tg) {
    // returns escape direction {x,z} or null if not threatened
    const pad = 0.55;
    if (tg.type === 'shock' || tg.type === 'fan') {
      if (tg.type === 'shock') {
        const d = Math.hypot(f.x - tg.x, f.z - tg.z);
        if (d > tg.radius + pad) return null;
        const ex = f.x - tg.x, ez = f.z - tg.z; const l = Math.hypot(ex, ez) || 1;
        return { x: ex / l, z: ez / l };
      }
      const rx = f.x - tg.x, rz = f.z - tg.z; const d = Math.hypot(rx, rz);
      if (d > tg.radius + pad) return null;
      const ang = Math.acos(clamp((rx * tg.dirX + rz * tg.dirZ) / (d || 1), -1, 1));
      if (ang > tg.half + 0.12) return null;
      // dodge sideways out of fan cone
      const sideX = tg.dirZ, sideZ = -tg.dirX;
      const s = (rx * sideX + rz * sideZ) >= 0 ? 1 : -1;
      // combine sideways + backward
      const ex = sideX * s * 0.85 - tg.dirX * 0.55, ez = sideZ * s * 0.85 - tg.dirZ * 0.55;
      const l = Math.hypot(ex, ez) || 1;
      return { x: ex / l, z: ez / l };
    }
    if (tg.type === 'charge') {
      // inside lane?
      const rx = f.x - tg.x, rz = f.z - tg.z;
      const along = rx * tg.dirX + rz * tg.dirZ;
      const perp = rx * (-tg.dirZ) + rz * tg.dirX;
      if (along < -0.5 || along > tg.length + 2 || Math.abs(perp) > tg.width / 2 + pad) return null;
      const s = perp >= 0 ? 1 : -1;
      return { x: -tg.dirZ * s, z: tg.dirX * s };
    }
    if (tg.type === 'hunt') {
      for (const pt of tg.points) {
        const d = Math.hypot(f.x - pt.x, f.z - pt.z);
        if (d <= tg.radius + pad) {
          const ex = f.x - pt.x, ez = f.z - pt.z; const l = Math.hypot(ex, ez);
          if (l < 0.1) { const a = Math.random() * 6.28; return { x: Math.cos(a), z: Math.sin(a) }; }
          return { x: ex / l, z: ez / l };
        }
      }
      return null;
    }
    return null;
  }

  // -------------------------------------------------------------------------
  _updateBoss(dt) {
    const boss = this.boss;
    const fen = this.fenrir;
    if (this.bossDead) { return; }
    boss.stateT += dt;
    boss.x = clamp(boss.x, -10.5, 10.5); boss.z = clamp(boss.z, -10.5, 10.5);
    fen.root.position.x = boss.x; fen.root.position.z = boss.z;
    fen.root.rotation.y = boss.rot;

    // update telegraph zones timers / ai react
    for (const tg of this.telegraphs) {
      tg.t += dt;
      if (tg.aiReactT > 0) tg.aiReactT -= dt;
      const k = clamp(tg.t / tg.windup, 0, 1);
      if (tg.type === 'hunt') {
        for (const zn of tg.meshes) { zn.userData.mat.opacity = 0.22 + 0.38 * k + Math.sin(tg.t * 18) * 0.05; zn.userData.fill.scale.setScalar(0.92 + 0.08 * k); }
      } else if (tg.mesh) {
        const ud = tg.mesh.userData;
        if (ud.mat) ud.mat.opacity = 0.22 + 0.36 * k + Math.sin(tg.t * 18) * 0.05;
        if (tg.type === 'charge') tg.mesh.scale.x = 1 + Math.sin(tg.t * 12) * 0.02;
      }
    }

    switch (boss.state) {
      case 'intro': break;
      case 'idle': {
        // pick target, turn & approach
        boss.targetT -= dt;
        if (!boss.target || boss.targetT <= 0 || boss.target.state !== 'alive') {
          boss.target = this._pickBossTarget(); boss.targetT = 1.6;
        }
        const t = boss.target;
        if (t) {
          const dx = t.x - boss.x, dz = t.z - boss.z; const dist = Math.hypot(dx, dz);
          const ang = Math.atan2(dx, dz);
          boss.rot = turnToward(boss.rot, ang, dt * B.BOSS_TURN_SPEED);
          const desired = 5.0;
          if (dist > desired + 0.5) {
            const sp = boss.enraged ? B.BOSS_APPROACH_SPEED_P2 : B.BOSS_APPROACH_SPEED;
            const nx = boss.x + Math.sin(boss.rot) * sp * dt, nz = boss.z + Math.cos(boss.rot) * sp * dt;
            if (Math.hypot(nx, nz) < 10.8) { boss.x = nx; boss.z = nz; }
            fen.setMode('run');
          } else {
            fen.setMode('idle');
          }
        }
        boss.cooldown -= dt;
        if (boss.cooldown <= 0) {
          const ptype = this._choosePattern();
          this._startPattern(ptype);
        }
        break;
      }
      case 'windup': {
        const pat = boss.pattern;
        if (!pat) { boss.state = 'idle'; break; }
        pat.t += dt;
        // animations
        const p = clamp(pat.t / pat.windup, 0, 1);
        if (pat.type === 'fan') fen.setMode('bite', p);
        else if (pat.type === 'shock') fen.setMode('slam', p);
        else if (pat.type === 'hunt') fen.setMode('hunt', p);
        else if (pat.type === 'charge') {
          // scraping paws; face lane dir
          boss.rot = turnToward(boss.rot, Math.atan2(pat.dirX || Math.sin(boss.rot), pat.dirZ || Math.cos(boss.rot)), dt * 12);
          fen.setMode('run');
        }
        if (pat.t >= pat.windup) {
          const tg = this.telegraphs.find((x) => !x.fired && x.type === pat.type);
          if (tg) this._fireTelegraph(tg);
          if (boss.state === 'windup') { boss.state = 'recover'; boss.stateT = 0; pat.t = 0; }
        }
        break;
      }
      case 'active': {
        // charge dash
        const c = boss.charge;
        if (!c) { boss.state = 'recover'; break; }
        c.t += dt;
        const speed = c.speed;
        const step = speed * dt;
        boss.x += c.dirX * step; boss.z += c.dirZ * step;
        fen.setMode('run');
        // hit check
        for (const f of this.fighters) {
          if (f.state !== 'alive' || c.hitIds.has(f.id)) continue;
          if (Math.hypot(f.x - boss.x, f.z - boss.z) <= boss.radius + 0.4) {
            c.hitIds.add(f.id);
            this._damageFighter(f, c.damage);
          }
        }
        // trail particles
        if (Math.random() < 0.7) this.burst(boss.x - c.dirX * 1.5 + (Math.random() - 0.5), 0.4, boss.z - c.dirZ * 1.5 + (Math.random() - 0.5), 0xff6a3a, 2, 3, 0.4, 1.1);
        const moved = speed * c.t;
        const rr = Math.hypot(boss.x, boss.z);
        if (moved >= c.distance || rr >= 12.3) {
          if (rr > 11.8) { boss.x = boss.x / rr * 11.8; boss.z = boss.z / rr * 11.8; }
          boss.charge = null;
          boss.state = 'recover'; boss.stateT = 0;
          boss.exposedT = B.EXPOSED_TIME;
          this.cam.shake = Math.max(this.cam.shake, 0.4);
          fen.setMode('stun');
        }
        break;
      }
      case 'recover': {
        if (boss.exposedT > 0) fen.setMode('stun');
        else fen.setMode('idle');
        if (boss.stateT >= boss.recoverDur) {
          boss.exposedT = 0;
          boss.state = 'idle'; boss.stateT = 0;
          boss.cooldown = boss.enraged ? B.BOSS_IDLE_COOLDOWN_P2 : B.BOSS_IDLE_COOLDOWN;
          fen.setMode('idle');
        }
        break;
      }
      case 'stunned': {
        fen.setMode('stun');
        if (boss.stateT >= boss.recoverDur) {
          boss.state = 'idle'; boss.stateT = 0; boss.cooldown = 0.5;
        }
        break;
      }
      case 'groggy': {
        fen.setMode('groggy');
        boss.groggyT -= dt;
        if (boss.groggyT <= 0) {
          boss.state = 'idle'; boss.stateT = 0; boss.cooldown = 0.6; boss.stagger = 0;
        }
        break;
      }
      case 'enrage': {
        fen.setMode('howl', clamp(boss.stateT / boss.recoverDur, 0, 1));
        if (boss.stateT >= boss.recoverDur) {
          boss.state = 'idle'; boss.stateT = 0; boss.cooldown = 0.35;
        }
        break;
      }
      case 'dead': default: break;
    }

    // remove fired telegraphs after short delay
    for (let i = this.telegraphs.length - 1; i >= 0; i--) {
      const tg = this.telegraphs[i];
      if (tg.fired) {
        tg.fadeT = (tg.fadeT || 0) + dt;
        if (tg.fadeT > 0.18) {
          if (tg.mesh) this.scene.remove(tg.mesh);
          if (tg.meshes) for (const z of tg.meshes) this.scene.remove(z);
          this.telegraphs.splice(i, 1);
        }
      }
    }
  }

  _updateProjectiles(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      const step = pr.speed * dt;
      pr.x += pr.dx * step; pr.z += pr.dz * step; pr.traveled += step;
      pr.mesh.position.set(pr.x, pr.y, pr.z);
      let remove = false;
      if (!this.bossDead) {
        const bd = Math.hypot(this.boss.x - pr.x, this.boss.z - pr.z);
        if (bd <= this.boss.radius * 0.85 + 0.35) {
          this._damageBoss(pr.f, pr.def.damage, { partMul: pr.def.partMul, stagger: pr.def.stagger, angleFrom: { x: pr.f.x, z: pr.f.z }, kind: pr.kind, heavy: pr.kind !== 'combo' });
          this.burst(pr.x, pr.y, pr.z, pr.color, 8, 5, 0.35, 0.9);
          this.ringPulse(pr.x, pr.z, 0.9, pr.color, 0.3, 1.8);
          remove = true;
        }
      }
      if (pr.traveled > pr.range || Math.hypot(pr.x, pr.z) > 17) remove = true;
      if (remove) { this.scene.remove(pr.mesh); pr.mesh.material.dispose?.(); this.projectiles.splice(i, 1); }
    }
  }

  _updateHazards(dt) {
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      h.t += dt;
      if (h.follow && !this.bossDead) {
        const bx = this.boss.x, bz = this.boss.z;
        h.x += (bx - h.x) * Math.min(1, dt * 10);
        h.z += (bz - h.z) * Math.min(1, dt * 10);
      }
      h.mesh.position.x = h.x; h.mesh.position.z = h.z;
      const k = clamp(h.t / h.delay, 0, 1);
      h.mesh.userData.fill.material.opacity = 0.1 + 0.28 * k;
      h.mesh.userData.inner.material.opacity = 0.08 + 0.22 * k;
      h.ring.scale.setScalar(1 - (1 - k) * 0.15);
      if (h.t >= h.delay) {
        if (!h.fired) {
          h.fired = true; h.tickTimer = 0;
          // impact fx
          this.ringPulse(h.x, h.z, h.radius, h.color, 0.5, 1.8);
          this.burst(h.x, 1.0, h.z, h.color, 14, 6, 0.5, 1.2);
          this.cam.shake = Math.max(this.cam.shake, 0.2);
        }
        if (h.tickTimer <= 0 && h.ticksLeft > 0) {
          h.ticksLeft -= 1; h.tickTimer = h.tickInterval;
          if (!this.bossDead && Math.hypot(this.boss.x - h.x, this.boss.z - h.z) <= h.radius + this.boss.radius * 0.55) {
            this._damageBoss(h.f, h.def.damage, { partMul: h.def.partMul, stagger: h.def.stagger, angleFrom: { x: h.f.x, z: h.f.z }, kind: h.kind, heavy: true, silentPart: h.def.ticks > 1 && h.ticksLeft > 0 });
          }
          // ult / cleric ult heals at first tick
          if (h.def.allyShield || h.def.healRatio) {
            for (const ally of this.fighters) {
              if (ally.state !== 'alive') continue;
              if (h.def.allyShield) { ally.teamShield = Math.max(ally.teamShield, h.def.allyShield); ally.teamShieldT = h.def.allyShieldTime; }
              if (h.def.healRatio) {
                const amt = ally.maxHp * h.def.healRatio; ally.hp = Math.min(ally.maxHp, ally.hp + amt);
                this.float(ally.x, 2.3, ally.z, `+${Math.round(amt)}`, '#6aff9a', 20);
              }
            }
          }
        }
        h.tickTimer -= dt;
        if (h.ticksLeft <= 0 && h.t >= h.delay + 0.3) {
          this.scene.remove(h.mesh);
          for (const ch of h.mesh.children) ch.material?.dispose?.();
          this.hazards.splice(i, 1);
          continue;
        }
      }
    }
  }

  // -------------------------------------------------------------------------
  _updateCamera(dt) {
    const p = this.player;
    const cam = this.cam;
    const tx = p.x, tz = p.z;
    cam.target.x += (tx - cam.target.x) * Math.min(1, dt * 6);
    cam.target.z += (tz - cam.target.z) * Math.min(1, dt * 6);
    cam.target.y = 1.3;
  }

  applyCamera(camera, dt) {
    const cam = this.cam;
    const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    // upright phone (Pickle mini-app): pull the camera back so the party & boss fit the narrow view
    const portrait = window.innerHeight > window.innerWidth * 1.05;
    const dist = cam.dist * (portrait ? 1.28 : 1);
    const ox = Math.sin(cam.yaw) * cp * dist, oz = Math.cos(cam.yaw) * cp * dist, oy = sp * dist;
    const sh = cam.shake;
    const sx = (Math.random() - 0.5) * sh * 0.9, sy = (Math.random() - 0.5) * sh * 0.7, sz = (Math.random() - 0.5) * sh * 0.9;
    let cx2 = cam.target.x + ox + sx, cz2 = cam.target.z + oz + sz;
    const cr = Math.hypot(cx2, cz2);
    const maxR = portrait ? 23.5 : 19.4;
    if (cr > maxR) { cx2 = cx2 / cr * maxR; cz2 = cz2 / cr * maxR; }
    camera.position.set(cx2, cam.target.y + oy + sy, cz2);
    camera.lookAt(cam.target.x + sx * 0.3, cam.target.y + 2.6 + sy * 0.3, cam.target.z);
  }

  _finalizeResult() {
    if (this.result) return;
    const win = this.state === 'victory';
    this.state = 'ended';
    const partsCopy = [...this.brokenParts];
    let mvp = this.fighters[0];
    for (const f of this.fighters) if (f.damageDealt > mvp.damageDealt) mvp = f;
    const rewards = win ? this.hooks.computeRewards?.({ elapsed: this.elapsed, brokenParts: partsCopy, firstClear: (this.profile.stats?.clears || 0) === 0 }) || null : null;
    this.result = {
      win, elapsed: this.elapsed, brokenParts: partsCopy, revives: this.reviveCount,
      totalDamage: this.fighters.reduce((s, f) => s + f.damageDealt, 0),
      mvp: { name: mvp.name, classId: mvp.classId, damage: Math.round(mvp.damageDealt), isPlayer: mvp.isPlayer },
      fighters: this.fighters.map((f) => ({ name: f.name, classId: f.classId, isPlayer: f.isPlayer, damage: Math.round(f.damageDealt), partBreaks: f.partBreaks, revives: f.revives })),
      rewards,
      profile: this.profile,
    };
    this.hooks.onResult?.(this.result);
  }

  // -------------------------------------------------------------------------
  // HUD snapshot
  // -------------------------------------------------------------------------
  getHud() {
    const boss = this.boss;
    const p = this.player;
    return {
      state: this.state,
      time: this.elapsed,
      timeLimit: this.timeLimit,
      boss: {
        hp: boss.hp, maxHp: boss.maxHp, ratio: boss.hp / boss.maxHp,
        stagger: boss.stagger, staggerMax: boss.staggerMax,
        enraged: boss.enraged, state: boss.state, groggyT: Math.max(0, boss.groggyT), exposed: boss.exposedT > 0,
        parts: boss.parts.map((pt) => ({ id: pt.id, name: pt.name, icon: pt.icon, hp: Math.max(0, pt.hp), maxHp: pt.maxHp, broken: pt.broken })),
        pattern: boss.pattern ? { type: boss.pattern.type, t: boss.pattern.t, windup: boss.pattern.windup } : null,
        telegraphCount: this.telegraphs.length,
        x: boss.x, z: boss.z, rot: boss.rot,
      },
      player: {
        hp: p.hp, maxHp: p.maxHp, stamina: p.stamina, staminaMax: p.staminaMax, ult: p.ult,
        state: p.state, skillCd: Math.max(0, p.cd.skill), skillCdMax: p.cls.skill.cooldown,
        dodgeReady: p.stamina >= B.DODGE_COST && p.cd.dodge <= 0,
        potions: { ...this.profile.potions },
        invuln: p.invuln > 0, shield: p.teamShield > 0,
        comboStep: p.comboStep, x: p.x, z: p.z,
      },
      party: this.fighters.slice(1).map((f) => ({ name: f.name, classId: f.classId, hp: f.hp, maxHp: f.maxHp, state: f.state, reviveProgress: f.reviveProgress, role: f.ai?.role || '' })),
      fighters: this.fighters.map((f) => ({ id: f.id, name: f.name, isPlayer: f.isPlayer, x: f.x, z: f.z, rot: f.rot, state: f.state, hp: f.hp, maxHp: f.maxHp, act: f.act?.type || null, char: f.char })),
      floating: this.floating,
      telegraphs: this.telegraphs.map((t) => ({ type: t.type, t: t.t, windup: t.windup, fired: t.fired, x: t.x || 0, z: t.z || 0 })),
      bossMode: this.fenrir.mode,
      fenrir: this.fenrir.getDebug(),
    };
  }

  popToasts() { const t = this.toasts; this.toasts = []; return t; }

  dispose() {
    // simple cleanup: remove scene objects; renderer scene switched by main
    this.scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose?.();
    });
  }

  getDebug() {
    return {
      state: this.state, elapsed: +this.elapsed.toFixed(2),
      boss: {
        hp: Math.round(this.boss.hp), maxHp: this.boss.maxHp, state: this.boss.state, enraged: this.boss.enraged,
        stagger: Math.round(this.boss.stagger), staggerMax: this.boss.staggerMax,
        parts: this.boss.parts.map((p) => ({ id: p.id, hp: Math.round(p.hp), broken: p.broken })),
        x: +this.boss.x.toFixed(2), z: +this.boss.z.toFixed(2), rot: +this.boss.rot.toFixed(3),
      },
      player: {
        x: +this.player.x.toFixed(2), z: +this.player.z.toFixed(2), hp: Math.round(this.player.hp), maxHp: this.player.maxHp,
        stamina: Math.round(this.player.stamina), ult: Math.round(this.player.ult), state: this.player.state,
        skillCd: +Math.max(0, this.player.cd.skill).toFixed(2), dodgeCd: +Math.max(0, this.player.cd.dodge).toFixed(2),
        potions: { ...this.profile.potions }, invuln: +this.player.invuln.toFixed(2),
        char: this.player.char.getDebug(),
      },
      fenrir: this.fenrir.getDebug(),
      party: this.fighters.slice(1).map((f) => ({ name: f.name, classId: f.classId, state: f.state, hp: Math.round(f.hp), x: +f.x.toFixed(2), z: +f.z.toFixed(2), act: f.act?.type || null })),
      telegraphs: this.telegraphs.map((t) => ({
        type: t.type, t: +t.t.toFixed(2), windup: t.windup, fired: t.fired,
        x: +(t.x ?? t.points?.[0]?.x ?? 0).toFixed(2), z: +(t.z ?? t.points?.[0]?.z ?? 0).toFixed(2),
        ang: t.ang !== undefined ? +t.ang.toFixed(3) : undefined,
        points: t.points ? t.points.map((p) => ({ x: +p.x.toFixed(2), z: +p.z.toFixed(2) })) : undefined,
        radius: t.radius, half: t.half, width: t.width, length: t.length,
      })),
      projectiles: this.projectiles.length, hazards: this.hazards.length,
      floatingCount: this.floating.length,
      brokenParts: [...this.brokenParts],
      result: this.result ? { win: this.result.win, elapsed: +this.result.elapsed.toFixed(1), revives: this.result.revives, totalDamage: Math.round(this.result.totalDamage), mvp: this.result.mvp, brokenParts: this.result.brokenParts, rewards: this.result.rewards } : null,
    };
  }
}

function turnToward(from, to, maxStep) {
  let d = to - from;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  if (Math.abs(d) <= maxStep) return to;
  return from + Math.sign(d) * maxStep;
}
