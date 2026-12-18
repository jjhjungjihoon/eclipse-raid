// ⚔️ Eclipse Raid — 4-party boss raid vs 「사슬 끊긴 펜리르」 (2D quarter-view simulation + Canvas renderer)
import {
  BALANCE as B, PATTERNS, PARTS, CLASS_BY_ID, SKIN_BY_ID, THEME_BY_ID, WING_BY_ID,
  buildPartyMembers, defaultSkin, STAGE_NAME, BOSS_NAME, BOSS_EPITHET,
} from './data.js';
import { combatStats } from './state.js';
import { SPRITES, drawChar } from './sprites.js';
import {
  clamp, lerp, rand, makeIso, isoRadii, radialGlow, groundEllipse, contactShadow,
  AmbientParticles, outlinedText, roundRect, easeOutCubic,
} from './fx.js';

// Iso projection measured from the painted Asgard arena floor (design space 1344x756)
export const ISO = makeIso(676, 520, 19.34, 6.71);
export const ARENA_W = 1344, ARENA_H = 756;
const CHAR_SCALE = 0.58;
const BOSS_SCALE = 0.8;
const BOSS_SHEET = 'fenrir';

function normAngle(a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; }
function turnToward(from, to, maxStep) {
  let d = to - from;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  if (Math.abs(d) <= maxStep) return to;
  return from + Math.sign(d) * maxStep;
}
const hex = (n) => '#' + (n >>> 0 & 0xffffff).toString(16).padStart(6, '0');
const rgba = (n, a) => `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;

// Arena foreground props (rubble) — y-sorted with fighters & boss for 2.5D occlusion
const ARENA_PROPS = [
  { x: 250, y: 724, s: 0.72, seed: 3 },
  { x: 620, y: 740, s: 0.5, seed: 7 },
  { x: 1055, y: 728, s: 0.76, seed: 11 },
];

export class RaidBattle2D {
  constructor({ profile, partySize = 4, code = 'NORTH', hooks = {} }) {
    this.profile = profile;
    this.hooks = hooks;
    this.code = code;
    this.partySize = partySize;
    this.cam = { shake: 0 };
    this.hitstop = 0;
    this.flash = 0;
    this.time = 0;
    this.elapsed = 0;
    this.state = 'intro'; // intro | fighting | victory | defeat | ended
    this.stateT = 0;
    this.result = null;
    this.toasts = [];
    this.floating = [];
    this.effects = [];      // particles & rings
    this.projectiles = [];
    this.hazards = [];
    this.telegraphs = [];
    this.slashes = [];
    this.brokenParts = [];
    this.reviveCount = 0;
    this.bossDead = false;
    this.timeLimit = B.RAID_TIME_LIMIT;
    this.embers = new AmbientParticles({ count: 46, color: 'rgba(255,140,70,0.9)', size: [1.2, 3.0], speed: 22, drift: 14, area: { x: 0, y: 0, w: ARENA_W, h: ARENA_H } });
    this.ash = new AmbientParticles({ count: 26, color: 'rgba(180,200,255,0.55)', size: [1.0, 2.4], speed: 10, drift: 10, area: { x: 0, y: 0, w: ARENA_W, h: ARENA_H }, kind: 'dust' });

    // ---- boss ----
    this.boss = {
      x: 0, z: 0, rot: 0, radius: B.BOSS_RADIUS,
      hp: B.BOSS_HP, maxHp: B.BOSS_HP,
      stagger: 0, staggerMax: B.BOSS_STAGGER_MAX,
      groggyT: 0, exposedT: 0, enraged: false,
      state: 'intro', stateT: 0, cooldown: 1.2, recoverDur: 1, mode: 'howl', modeT: 0,
      pattern: null, charge: null, target: null, targetT: 0,
      lastPattern: null, sameCount: 0, hitFlash: 0,
      parts: PARTS.map((p) => ({ ...p, hp: p.dur, maxHp: p.dur, broken: false })),
    };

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

    this.toast(`${STAGE_NAME}`, 'stage');
    this.toast(`${BOSS_NAME} — ${BOSS_EPITHET}`, 'boss');
    this._introDur = 2.0;
  }

  _makeFighter({ id, name, classId, gender, isPlayer, skin, theme, wing, stats, maxHp, pos, rot }) {
    return {
      id, name, classId, cls: CLASS_BY_ID[classId], gender, isPlayer,
      skin, theme: theme || { id: 'steel', color: 0x8a94b0 }, wing: wing || { id: 'none', kind: 'none' },
      x: pos.x, z: pos.z, rot,
      hp: maxHp, maxHp, stamina: 100, staminaMax: 100, ult: isPlayer ? 35 : 40,
      stats,
      state: 'alive', // alive | downed | dead
      act: null, comboStep: -1, comboTimer: 0, buffered: null,
      cd: { skill: 0, dodge: 0, potion: 0 }, invuln: 0, teamShield: 0, teamShieldT: 0,
      staminaDelay: 0, hitFlashT: 0, downedTimer: 0, reviveProgress: 0, featherT: 0,
      damageDealt: 0, partBreaks: 0, revives: 0, ai: null, hitCount: 0,
      channelTarget: null, victory: false,
      moving: false, walkPhase: 0, idleT: Math.random() * 4, dustT: 0, hop: 0, tilt: 0,
    };
  }

  // -------------------------------------------------------------------------
  // helpers
  // -------------------------------------------------------------------------
  toast(text, kind = 'info') { this.toasts.push({ text, kind, t: this.time }); }
  _setBossMode(m) { if (this.boss.mode !== m) { this.boss.mode = m; this.boss.modeT = 0; } }

  float(x, y, z, text, color = '#ffffff', size = 22, life = 0.95) {
    if (this.floating.length > 46) this.floating.shift();
    this.floating.push({ x, y, z, text, color, size, age: 0, life, vy: 1.9, dx: (Math.random() - 0.5) * 0.9 });
  }

  burst(x, y, z, colorHex, count = 12, speed = 5, life = 0.5, size = 1) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, up = 0.3 + Math.random() * 0.9;
      const sp = speed * (0.4 + Math.random() * 0.8);
      this.effects.push({ kind: 'p', x, y, z, vx: Math.cos(a) * sp, vy: up * sp, vz: Math.sin(a) * sp, t: 0, life: life * (0.6 + Math.random() * 0.6), gravity: 12, color: rgba(colorHex, 0.95), size: (2.6 + Math.random() * 2.6) * size });
    }
  }

  ringPulse(x, z, radius, colorHex, life = 0.45, growth = 1.4) {
    this.effects.push({ kind: 'ring', x, z, r0: radius, growth, t: 0, life, color: rgba(colorHex, 1) });
  }

  _spawnSlash(f, def, colorHex, big = false) {
    const style = def.mode === 'circle' ? 'circle' : (def.mode === 'line' ? 'line' : 'fan');
    this.slashes.push({
      style, x: f.x, z: f.z, rot: f.rot, range: def.range || 2.8, halfAngle: def.halfAngle || 65, width: def.width || 1.6,
      color: rgba(colorHex, 1), t: 0, life: big ? 0.44 : 0.26, big, spin: (f.comboStep % 2 === 1 ? -1 : 1),
    });
    if (big) this.ringPulse(f.x, f.z, (def.range || 3) * 0.9, colorHex, 0.4, 1.5);
  }

  // -------------------------------------------------------------------------
  // Attack resolution
  // -------------------------------------------------------------------------
  _faceBoss(f) {
    const dx = this.boss.x - f.x, dz = this.boss.z - f.z;
    if (Math.hypot(dx, dz) > 0.01) f.rot = Math.atan2(dx, dz);
  }

  tryAttack(f) {
    const defs = f.cls.combo;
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
    f.act = { type: 'dodge', t: 0, dur: B.DODGE_TIME, dirX: dx, dirZ: dz, dist: B.DODGE_DISTANCE, iframe: true };
    f.comboTimer = 0;
    this.float(f.x, 1.9, f.z, '구르기!', '#9fe8ff', 16, 0.5);
    this.burst(f.x, 0.3, f.z, 0xbfd8ff, 6, 2.5, 0.35, 0.9);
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

    if (style === 'line') {
      this.slashes.push({ style: 'line', x: f.x, z: f.z, rot: f.rot, range: def.range, width: def.width, color: rgba(color, 1), t: 0, life: 0.32, big: kind !== 'combo' });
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
      const half = (def.halfAngle || 65) * Math.PI / 180;
      const bossAnglePad = Math.asin(clamp(boss.radius * 0.85 / Math.max(dist, 0.001), 0, 1));
      hit = dist <= (def.range || 2.8) + boss.radius * 0.55 && ang <= half + bossAnglePad * 0.8;
    }
    if (hit) {
      this._damageBoss(f, def.damage, { partMul: def.partMul, stagger: def.stagger, angleFrom: { x: f.x, z: f.z }, kind, heavy: kind !== 'combo' || style === 'circle' });
    }
  }

  _spawnProjectile(f, def, kind, aimDx, aimDz, color) {
    this.projectiles.push({
      x: f.x + aimDx * 0.9, z: f.z + aimDz * 0.9, y: 1.35, dx: aimDx, dz: aimDz,
      speed: def.projectileSpeed || 28, range: def.range || 11, traveled: 0, f, def, kind, color, radius: 0.45,
      isArrow: f.classId === 'archer', trail: [],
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
      this.hazards.push({
        x: t.x, z: t.z, radius: def.hazardRadius || 2.6, delay: t.delay, t: 0,
        ticksLeft: def.ticks || 1, tickInterval: def.tickInterval || 0.14, tickTimer: 0, fired: false,
        f, def, kind, color, follow: t.follow,
      });
    }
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

    const sx = boss.x + (f.x - boss.x) * 0.45, sz = boss.z + (f.z - boss.z) * 0.45;
    const hgt = 2.1 + Math.random() * 0.9;
    if (isCrit) this.float(sx, hgt + 0.3, sz, `${dmg.toLocaleString()}!`, '#ffe24a', heavy ? 36 : 30, 1.0);
    else this.float(sx, hgt, sz, `${dmg.toLocaleString()}`, f.isPlayer ? '#ffffff' : '#bfe0ff', heavy ? 30 : 22, 0.85);

    if (!silentPart && boss.state !== 'groggy') {
      let rel = 0;
      if (angleFrom) rel = normAngle(Math.atan2(angleFrom.x - boss.x, angleFrom.z - boss.z) - boss.rot);
      let part;
      if (kind === 'ult') {
        for (const p of boss.parts) if (!p.broken) this._damagePart(p, dmg * partMul * 0.55, f);
      } else {
        const ar = Math.abs(rel);
        if (ar < 1.05) part = boss.parts[0];
        else if (ar > 2.1) part = boss.parts[1];
        else part = boss.parts[2];
        if (part && !part.broken) this._damagePart(part, dmg * partMul, f);
      }
    }

    if (boss.state !== 'groggy' && boss.state !== 'dead' && boss.state !== 'enrage') {
      boss.stagger = Math.min(boss.staggerMax * 1.2, boss.stagger + stagger);
      if (boss.stagger >= boss.staggerMax && !this._bossBusyState()) {
        this._enterGroggy();
      }
    }

    if (heavy || isCrit) this.cam.shake = Math.max(this.cam.shake, kind === 'ult' ? 0.7 : 0.22);
    if (kind === 'ult') { this.hitstop = Math.max(this.hitstop, 0.07); this.flash = Math.max(this.flash, 0.22); }
    if (kind === 'skill') this.hitstop = Math.max(this.hitstop, 0.045);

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
      this.brokenParts.push(part.id);
      f.partBreaks++;
      this.hitstop = Math.max(this.hitstop, 0.11);
      this.cam.shake = Math.max(this.cam.shake, 0.55);
      this.flash = Math.max(this.flash, 0.2);
      this.toast(`💥 부위 파괴! ${part.icon} ${part.name}`, 'part');
      const px = this.boss.x + Math.sin(this.boss.rot) * 1.5, pz = this.boss.z + Math.cos(this.boss.rot) * 1.5;
      this.burst(px, 2.6, pz, 0xffb04a, 26, 8, 0.9, 1.4);
      this.ringPulse(this.boss.x, this.boss.z, 3.2, 0xffb04a, 0.6, 2.2);
      this.float(px, 4.2, pz, `부위 파괴! ${part.name}`, '#ffcf7a', 26, 1.4);
      const boss = this.boss;
      if (boss.state !== 'groggy' && boss.state !== 'dead' && boss.state !== 'enrage') {
        boss.stagger += boss.staggerMax * B.PART_BREAK_STAGGER_RATIO;
        if (boss.stagger >= boss.staggerMax) {
          this._enterGroggy();
        } else {
          this._clearTelegraphs();
          boss.state = 'stunned'; boss.stateT = 0; boss.recoverDur = B.PART_BREAK_STUN;
          boss.pattern = null; boss.charge = null;
          this._setBossMode('stun');
        }
      }
    }
  }

  _enterGroggy() {
    const boss = this.boss;
    this._clearTelegraphs();
    boss.state = 'groggy'; boss.stateT = 0; boss.groggyT = B.GROGGY_TIME; boss.stagger = 0;
    boss.pattern = null; boss.charge = null;
    this._setBossMode('groggy');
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
    this._setBossMode('howl');
    this.toast('🔥 광폭화! 사슬이 끊겨 펜리르가 미쳐 날뛴다!', 'enrage');
    this.float(boss.x, 5.5, boss.z + 1.5, '광폭화!', '#ff5a4a', 40, 1.8);
    this.ringPulse(boss.x, boss.z, 4, 0xff3a2a, 0.9, 3.0);
    this.burst(boss.x, 3, boss.z, 0xff4a3a, 30, 9, 1.0, 1.5);
    this.cam.shake = Math.max(this.cam.shake, 0.9);
    this.flash = Math.max(this.flash, 0.3);
    this.hitstop = Math.max(this.hitstop, 0.12);
  }

  _bossDie() {
    if (this.bossDead) return;
    this.bossDead = true;
    const boss = this.boss;
    boss.hp = 0;
    this._clearTelegraphs();
    boss.state = 'dead'; boss.stateT = 0; boss.pattern = null; boss.charge = null;
    boss.enraged = false;
    this._setBossMode('dead');
    this.state = 'victory';
    this.stateT = 0;
    this.hitstop = 0.22;
    this.cam.shake = 1.2;
    this.flash = Math.max(this.flash, 0.4);
    this.toast('🏆 사슬 끊긴 펜리르 토벌 성공!', 'win');
    this.float(boss.x, 5.5, boss.z + 1.0, '토벌 성공!', '#ffe08a', 44, 2.4);
    this.burst(boss.x, 3, boss.z, 0xffd24a, 40, 11, 1.4, 1.8);
    this.ringPulse(boss.x, boss.z, 4, 0xffe08a, 1.0, 3.4);
    for (const f of this.fighters) {
      if (f.state === 'alive') { f.act = null; f.victory = true; f.channelTarget = null; }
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
    this.burst(f.x, 1.2, f.z, f.isPlayer ? 0xff5a5a : 0xff9a9a, 6, 3, 0.35, 0.9);
    if (f.hp <= 0) this._downFighter(f);
  }

  _downFighter(f) {
    if (f.state !== 'alive') return;
    f.act = null;
    f.state = 'downed';
    f.downedTimer = B.DOWNED_BLEEDOUT;
    f.reviveProgress = 0;
    f.featherT = 0;
    f.comboStep = -1; f.comboTimer = 0;
    f.channelTarget = null;
    if (f.isPlayer && this.profile.potions.feather > 0) {
      this.profile.potions.feather -= 1;
      this.hooks.saveProfile?.();
      f.featherT = B.FEATHER_REVIVE_TIME;
      this.toast('🪶 부활 깃털이 타오른다!', 'revive');
      this.float(f.x, 2.5, f.z, '부활 깃털!', '#ffe08a', 24, 1.2);
    } else {
      this.toast(f.isPlayer ? '💀 쓰러졌다! 동료의 부활을 기다리는 중…' : `⚠️ ${f.name} 쓰러짐!`, 'down');
    }
    const anyAlive = this.fighters.some((x) => x.state === 'alive');
    const anyFeather = this.fighters.some((x) => x.state === 'downed' && x.featherT > 0);
    if (!anyAlive && !anyFeather) this._defeat();
  }

  _reviveFighter(f, ratio = B.REVIVE_HP_RATIO, source = 'ally') {
    if (f.state !== 'downed') return;
    f.state = 'alive';
    f.hp = Math.round(f.maxHp * ratio);
    f.invuln = B.REVIVE_INVULN;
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
    for (const f of this.fighters) { f.act = null; f.channelTarget = null; }
  }

  // -------------------------------------------------------------------------
  // Telegraphed boss patterns
  // -------------------------------------------------------------------------
  _clearTelegraphs() { this.telegraphs = []; }
  _aliveFighters() { return this.fighters.filter((f) => f.state === 'alive'); }

  _pickBossTarget() {
    const alive = this._aliveFighters();
    if (!alive.length) return null;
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
      boss.rot = angToTarget;
      const radius = P.range;
      const half = P.halfAngle * Math.PI / 180;
      this.telegraphs.push({ type: 'fan', t: 0, windup, fired: false, x: boss.x, z: boss.z, dirX: Math.sin(angToTarget), dirZ: Math.cos(angToTarget), ang: angToTarget, radius, half, damage, aiReactT: 0.12 + Math.random() * 0.3 });
      this._setBossMode('bite');
    } else if (type === 'shock') {
      this.telegraphs.push({ type: 'shock', t: 0, windup, fired: false, x: boss.x, z: boss.z, radius: P.radius, damage, aiReactT: 0.12 + Math.random() * 0.3 });
      this._setBossMode('slam');
    } else if (type === 'charge') {
      boss.rot = angToTarget;
      let endDist = P.length;
      const ox = boss.x, oz = boss.z;
      const dx = Math.sin(angToTarget), dz = Math.cos(angToTarget);
      const bq = ox * dx + oz * dz; const cq = ox * ox + oz * oz - 11.8 * 11.8;
      const disc = bq * bq - cq;
      if (disc > 0) { const tt = -bq + Math.sqrt(disc); endDist = Math.min(endDist, Math.max(2.5, tt)); }
      this.telegraphs.push({ type: 'charge', t: 0, windup, fired: false, x: ox, z: oz, dirX: dx, dirZ: dz, ang: angToTarget, length: endDist, width: P.width, damage, speed: p2 ? (P.speedP2 ?? P.speed) : P.speed, aiReactT: 0.12 + Math.random() * 0.3 });
      this._setBossMode('run');
    } else if (type === 'hunt') {
      const alive = this._aliveFighters();
      const picks = [target];
      const others = alive.filter((f) => f !== target);
      for (let i = others.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [others[i], others[j]] = [others[j], others[i]]; }
      for (const o of others) { if (picks.length >= P.count) break; picks.push(o); }
      const marked = picks.map((f) => ({ x: f.x, z: f.z }));
      while (marked.length < P.count) { const a = Math.random() * 6.28; marked.push({ x: target.x + Math.cos(a) * 3, z: target.z + Math.sin(a) * 3 }); }
      this.telegraphs.push({ type: 'hunt', t: 0, windup, fired: false, points: marked, radius: P.radius, damage, aiReactT: 0.1 + Math.random() * 0.25 });
      this._setBossMode('hunt');
    }
  }

  _fireTelegraph(tg) {
    const boss = this.boss;
    tg.fired = true;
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
    this.cam.shake = Math.max(0, this.cam.shake - dtReal * 2.2);
    this.flash = Math.max(0, this.flash - dtReal * 1.8);
    let dt = dtReal;
    if (this.hitstop > 0) { this.hitstop -= dtReal; dt = 0; }

    // floating texts always age with real dt
    for (let i = this.floating.length - 1; i >= 0; i--) {
      const ft = this.floating[i]; ft.age += dtReal; ft.y += dtReal * ft.vy; ft.vy *= (1 - dtReal * 1.2);
      if (ft.age >= ft.life) this.floating.splice(i, 1);
    }
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const e = this.effects[i]; e.t += dtReal;
      if (e.kind === 'p') {
        e.x += e.vx * dtReal; e.y += e.vy * dtReal; e.z += e.vz * dtReal;
        e.vy -= e.gravity * dtReal;
        if (e.y < 0.05) { e.y = 0.05; e.vy *= -0.3; }
      }
      if (e.t >= e.life) this.effects.splice(i, 1);
    }
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const s = this.slashes[i]; s.t += dtReal;
      if (s.t >= s.life) this.slashes.splice(i, 1);
    }
    this.embers.update(dtReal); this.ash.update(dtReal);

    // ---------- state machine ----------
    if (this.state === 'intro') {
      this.stateT += dtReal;
      const introDur = this._introDur;
      this._setBossMode('howl'); this.boss.modeT = this.stateT / introDur;
      this.boss.stateT += dtReal;
      this._resetFighterMotion();
      if (this.stateT >= introDur) {
        this.state = 'fighting'; this.stateT = 0;
        this.boss.state = 'idle'; this.boss.stateT = 0; this.boss.cooldown = 0.8;
        this._setBossMode('idle');
        this.toast('⚔️ 전투 시작!', 'go');
      }
      return;
    }
    if (this.state === 'victory' || this.state === 'defeat') {
      this.stateT += dtReal;
      this.boss.modeT += dtReal;
      this._advanceAnims(dtReal);
      this._updateProjectiles(dtReal);
      this._updateHazards(dtReal);
      if (this.stateT >= (this.resultDelay || 2.2) && !this.result) this._finalizeResult();
      return;
    }
    if (this.state === 'ended') return;

    this.elapsed += dt;
    if (this.elapsed >= this.timeLimit) { this._defeat(); return; }

    // ---------- player input ----------
    const p = this.player;
    const mv = { x: input.moveX || 0, z: input.moveY || 0 };
    const pressed = input.pressed || {};
    if (p.state === 'alive') {
      if (pressed.attack) this.tryAttack(p);
      if (pressed.skill) { this.trySkill(p); }
      if (pressed.ult) { if (!this.tryUlt(p)) this.toast(p.ult < B.ULT_MAX ? `궁극기 게이지 ${Math.floor(p.ult)}%` : '지금은 사용할 수 없습니다.', 'warn'); }
      if (pressed.dodge) this.tryDodge(p, mv.x, mv.z);
      if (pressed.hp_potion) this.usePotion(p, 'hp_potion');
      if (pressed.stamina_potion) this.usePotion(p, 'stamina_potion');
      if (pressed.feather) this.usePotion(p, 'feather');
    }
    if (pressed) for (const k of Object.keys(pressed)) pressed[k] = false;

    const boss = this.boss;
    if (!this.bossDead) {
      if (boss.exposedT > 0) boss.exposedT -= dt;
      if (boss.hitFlash > 0) boss.hitFlash -= dt;
    }

    // ---------- fighters update ----------
    for (const f of this.fighters) f.moving = false;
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
        f.reviveProgress += dt / B.REVIVE_TIME;
        if (reviver.ai) {
          reviver.channelTarget = f;
          reviver.act = null;
          reviver.rot = Math.atan2(f.x - reviver.x, f.z - reviver.z);
        } else {
          reviver.channelTarget = f;
        }
        if (f.reviveProgress >= 1) {
          reviver.channelTarget = null;
          reviver.revives += 1;
          this._reviveFighter(f);
        }
      } else {
        f.reviveProgress = Math.max(0, f.reviveProgress - dt * 0.5);
      }
      if (f.downedTimer <= 0) {
        f.state = 'dead';
        this.toast(`☠️ ${f.name} 전투 불능`, 'down');
      }
    }
    if (p.channelTarget) {
      const t = p.channelTarget;
      if (t.state !== 'downed' || Math.hypot(p.x - t.x, p.z - t.z) > B.REVIVE_RADIUS + 0.3) { p.channelTarget = null; }
    }
    if (this.state === 'fighting') {
      const anyAlive = this.fighters.some((x) => x.state === 'alive');
      const anyFeather = this.fighters.some((x) => x.state === 'downed' && x.featherT > 0);
      if (!anyAlive && !anyFeather) this._defeat();
    }

    // ---------- boss update ----------
    this._updateBoss(dt);
    this._updateProjectiles(dt);
    this._updateHazards(dt);

    for (const f of this.fighters) {
      if (f.teamShieldT > 0) { f.teamShieldT -= dt; if (f.teamShieldT <= 0) f.teamShield = 0; }
      if (f.invuln > 0) f.invuln -= dt;
      if (f.hitFlashT > 0) f.hitFlashT -= dt;
      if (f.cd.dodge > 0) f.cd.dodge -= dt;
      if (f.cd.skill > 0) f.cd.skill -= dt;
      if (f.cd.potion > 0) f.cd.potion -= dt;
      if (f.comboTimer > 0) { f.comboTimer -= dt; if (f.comboTimer <= 0) f.comboStep = -1; }
    }

    this._advanceAnims(dtReal);
  }

  _advanceAnims(dt) {
    for (const f of this.fighters) {
      f.idleT += dt;
      if (f.moving) {
        f.walkPhase += dt * 9.6;
        f.dustT -= dt;
        if (f.dustT <= 0) { f.dustT = 0.3; this.burst(f.x, 0.15, f.z, 0xd8c8a8, 2, 1.4, 0.3, 0.7); }
      } else {
        f.walkPhase = lerp(f.walkPhase, Math.round(f.walkPhase / 2) * 2, Math.min(1, dt * 10));
      }
      if (f.act && f.act.type === 'dodge') {
        const k = clamp(f.act.t / f.act.dur, 0, 1);
        f.hop = Math.sin(k * Math.PI) * 0.9;
      } else f.hop = lerp(f.hop, 0, Math.min(1, dt * 14));
    }
    this.boss.modeT += dt;
  }

  _resetFighterMotion() { for (const f of this.fighters) { f.moving = false; } }

  _updateFighter(f, dt, mv, input) {
    if (f.state !== 'alive') { f.moving = false; return; }
    const moving = !f.channelTarget && (Math.abs(mv.x) + Math.abs(mv.z) > 0.05);
    let speed = f.stats.speed;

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
        if ((def.moveForward || 0) > 0 && a.t <= actEnd + 0.05) {
          const lungeSpeed = def.moveForward / Math.max(0.12, def.windup + def.active * 0.5);
          if (!a.lungeDone) {
            const step = lungeSpeed * dt;
            let nx = f.x + Math.sin(f.rot) * step, nz = f.z + Math.cos(f.rot) * step;
            const rr = Math.hypot(nx, nz);
            if (rr > B.FIGHT_RADIUS) { nx = nx / rr * B.FIGHT_RADIUS; nz = nz / rr * B.FIGHT_RADIUS; }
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
      f.moving = false;
      return;
    }

    if (f.channelTarget) { f.moving = false; return; }

    if (moving) {
      const nx = f.x + mv.x * speed * dt, nz = f.z + mv.z * speed * dt;
      let cx = nx, cz = nz;
      const rr = Math.hypot(cx, cz);
      if (rr > B.FIGHT_RADIUS) { cx = cx / rr * B.FIGHT_RADIUS; cz = cz / rr * B.FIGHT_RADIUS; }
      const bd = Math.hypot(cx - this.boss.x, cz - this.boss.z);
      const minD = this.boss.radius + 0.55;
      if (bd < minD && !this.bossDead) { cx = this.boss.x + (cx - this.boss.x) / (bd || 1) * minD; cz = this.boss.z + (cz - this.boss.z) / (bd || 1) * minD; }
      f.x = cx; f.z = cz;
      const targetRot = Math.atan2(mv.x, mv.z);
      f.rot = turnToward(f.rot, targetRot, dt * 12);
      f.moving = true;
    }
  }

  _updateAIFighter(f, dt) {
    if (f.state !== 'alive') { f.moving = false; return; }
    const ai = f.ai;
    const boss = this.boss;
    const cls = f.cls;
    if (ai.dodgeCd > 0) ai.dodgeCd -= dt;

    if (f.channelTarget) {
      if (f.channelTarget.state !== 'downed') { f.channelTarget = null; }
      f.moving = false; return;
    }
    let downedAlly = null;
    for (const o of this.fighters) {
      if (o !== f && o.state === 'downed' && o.featherT <= 0) { downedAlly = o; break; }
    }
    if (downedAlly) {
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
          f.moving = false;
          f.rot = Math.atan2(dx, dz);
          f.channelTarget = downedAlly;
        }
        return;
      }
    }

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

    const distBoss = Math.hypot(boss.x - f.x, boss.z - f.z);
    const inBasic = distBoss <= (cls.aiReach || 4.0) + 0.4;
    const inSkill = distBoss <= (cls.aiSkillReach || 5) + 0.4;

    if (f.act) {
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
        f.moving = false;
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
      f.moving = false;
      return;
    }

    if (this.bossDead || boss.state === 'dead') { f.moving = false; return; }

    const targetRot = Math.atan2(boss.x - f.x, boss.z - f.z);
    let desiredAngle, desiredDist;
    const role = f.classId;
    if (role === 'tank' || role === 'greatsword' || role === 'cleric') {
      desiredAngle = boss.rot + (ai.index % 2 === 0 ? 0.35 : -0.35);
      desiredDist = boss.radius + (role === 'tank' ? 1.55 : 1.85);
    } else if (role === 'twinblade') {
      desiredAngle = boss.rot + Math.PI + (ai.index % 2 === 0 ? 0.5 : -0.5);
      desiredDist = boss.radius + 1.5;
    } else {
      desiredAngle = boss.rot + Math.PI / 2 * (ai.index % 2 === 0 ? 1 : -1) + (ai.index - 1) * 0.35;
      desiredDist = role === 'archer' ? 8.4 : 8.0;
    }
    if (boss.state === 'groggy') {
      desiredAngle = boss.rot + (ai.index - 1) * 0.9;
      desiredDist = boss.radius + 1.8;
    }
    let px = boss.x + Math.sin(desiredAngle) * desiredDist;
    let pz = boss.z + Math.cos(desiredAngle) * desiredDist;
    const pr = Math.hypot(px, pz);
    if (pr > 13.5) { px = px / pr * 13.5; pz = pz / pr * 13.5; }
    const dToSpot = Math.hypot(px - f.x, pz - f.z);

    if ((role === 'mage' || role === 'archer') && distBoss < 5.2) {
      const dx = f.x - boss.x, dz = f.z - boss.z; const d = Math.hypot(dx, dz) || 1;
      this._aiMoveDir(f, dx / d, dz / d, dt, f.stats.speed * 1.05);
      f.rot = turnToward(f.rot, targetRot, dt * 8);
      return;
    }

    const canSkill = f.cd.skill <= 0 && inSkill && (role === 'cleric' ? (this.fighters.some((o) => o.state === 'alive' && o.hp < o.maxHp * 0.65) || inBasic) : true);
    const canUlt = f.ult >= B.ULT_MAX && inSkill;
    if (canUlt) { f.rot = targetRot; this.tryUlt(f); return; }
    if (canSkill && (role !== 'cleric' || inBasic)) { f.rot = targetRot; this.trySkill(f); return; }
    if (inBasic) {
      f.rot = targetRot;
      ai.attackDelay -= dt;
      if (ai.attackDelay <= 0) {
        ai.attackDelay = role === 'twinblade' ? 0.2 : role === 'mage' || role === 'archer' ? 0.3 : 0.32;
        this.tryAttack(f);
      }
      return;
    }
    if (dToSpot > 0.7) {
      const dx = px - f.x, dz = pz - f.z; const d = Math.hypot(dx, dz) || 1;
      this._aiMoveDir(f, dx / d, dz / d, dt, f.stats.speed);
      f.rot = turnToward(f.rot, Math.atan2(dx, dz), dt * 9);
    } else {
      f.rot = turnToward(f.rot, targetRot, dt * 8);
      f.moving = false;
    }
  }

  _aiMoveToward(f, tx, tz, dt, speed) {
    const dx = tx - f.x, dz = tz - f.z; const d = Math.hypot(dx, dz) || 1;
    this._aiMoveDir(f, dx / d, dz / d, dt, speed);
    f.rot = turnToward(f.rot, Math.atan2(dx, dz), dt * 10);
  }

  _aiMoveDir(f, mx, mz, dt, speed) {
    let nx = f.x + mx * speed * dt, nz = f.z + mz * speed * dt;
    const rr = Math.hypot(nx, nz);
    if (rr > B.FIGHT_RADIUS) { nx = nx / rr * B.FIGHT_RADIUS; nz = nz / rr * B.FIGHT_RADIUS; }
    const bd = Math.hypot(nx - this.boss.x, nz - this.boss.z);
    const minD = this.boss.radius + 0.55;
    if (bd < minD && !this.bossDead) { nx = this.boss.x + (nx - this.boss.x) / (bd || 1) * minD; nz = this.boss.z + (nz - this.boss.z) / (bd || 1) * minD; }
    f.x = nx; f.z = nz;
    f.moving = true;
  }

  _aiThreatEscape(f, tg) {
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
      const sideX = tg.dirZ, sideZ = -tg.dirX;
      const s = (rx * sideX + rz * sideZ) >= 0 ? 1 : -1;
      const ex = sideX * s * 0.85 - tg.dirX * 0.55, ez = sideZ * s * 0.85 - tg.dirZ * 0.55;
      const l = Math.hypot(ex, ez) || 1;
      return { x: ex / l, z: ez / l };
    }
    if (tg.type === 'charge') {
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

  _updateBoss(dt) {
    const boss = this.boss;
    if (this.bossDead) return;
    boss.stateT += dt;
    boss.x = clamp(boss.x, -10.5, 10.5); boss.z = clamp(boss.z, -10.5, 10.5);

    for (const tg of this.telegraphs) {
      tg.t += dt;
      if (tg.aiReactT > 0) tg.aiReactT -= dt;
    }

    switch (boss.state) {
      case 'intro': break;
      case 'idle': {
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
            this._setBossMode('run');
          } else {
            this._setBossMode('idle');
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
        const p = clamp(pat.t / pat.windup, 0, 1);
        if (pat.type === 'fan') this._setBossMode('bite');
        else if (pat.type === 'shock') this._setBossMode('slam');
        else if (pat.type === 'hunt') this._setBossMode('hunt');
        else if (pat.type === 'charge') {
          boss.rot = turnToward(boss.rot, Math.atan2(pat.dirX || Math.sin(boss.rot), pat.dirZ || Math.cos(boss.rot)), dt * 12);
          this._setBossMode('run');
        }
        if (pat.t >= pat.windup) {
          const tg = this.telegraphs.find((x) => !x.fired && x.type === pat.type);
          if (tg) this._fireTelegraph(tg);
          if (boss.state === 'windup') { boss.state = 'recover'; boss.stateT = 0; pat.t = 0; }
        }
        break;
      }
      case 'active': {
        const c = boss.charge;
        if (!c) { boss.state = 'recover'; break; }
        c.t += dt;
        const step = c.speed * dt;
        boss.x += c.dirX * step; boss.z += c.dirZ * step;
        this._setBossMode('run');
        for (const f of this.fighters) {
          if (f.state !== 'alive' || c.hitIds.has(f.id)) continue;
          if (Math.hypot(f.x - boss.x, f.z - boss.z) <= boss.radius + 0.4) {
            c.hitIds.add(f.id);
            this._damageFighter(f, c.damage);
          }
        }
        if (Math.random() < 0.7) this.burst(boss.x - c.dirX * 1.5 + (Math.random() - 0.5), 0.4, boss.z - c.dirZ * 1.5 + (Math.random() - 0.5), 0xff6a3a, 2, 3, 0.4, 1.1);
        const moved = c.speed * c.t;
        const rr = Math.hypot(boss.x, boss.z);
        if (moved >= c.distance || rr >= 12.3) {
          if (rr > 11.8) { boss.x = boss.x / rr * 11.8; boss.z = boss.z / rr * 11.8; }
          boss.charge = null;
          boss.state = 'recover'; boss.stateT = 0;
          boss.exposedT = B.EXPOSED_TIME;
          this.cam.shake = Math.max(this.cam.shake, 0.4);
          this._setBossMode('stun');
        }
        break;
      }
      case 'recover': {
        if (boss.exposedT > 0) this._setBossMode('stun'); else this._setBossMode('idle');
        if (boss.stateT >= boss.recoverDur) {
          boss.exposedT = 0;
          boss.state = 'idle'; boss.stateT = 0;
          boss.cooldown = boss.enraged ? B.BOSS_IDLE_COOLDOWN_P2 : B.BOSS_IDLE_COOLDOWN;
          this._setBossMode('idle');
        }
        break;
      }
      case 'stunned': {
        this._setBossMode('stun');
        if (boss.stateT >= boss.recoverDur) { boss.state = 'idle'; boss.stateT = 0; boss.cooldown = 0.5; }
        break;
      }
      case 'groggy': {
        this._setBossMode('groggy');
        boss.groggyT -= dt;
        if (boss.groggyT <= 0) { boss.state = 'idle'; boss.stateT = 0; boss.cooldown = 0.6; boss.stagger = 0; }
        break;
      }
      case 'enrage': {
        this._setBossMode('howl');
        if (boss.stateT >= boss.recoverDur) { boss.state = 'idle'; boss.stateT = 0; boss.cooldown = 0.35; }
        break;
      }
      case 'dead': default: break;
    }

    for (let i = this.telegraphs.length - 1; i >= 0; i--) {
      const tg = this.telegraphs[i];
      if (tg.fired) {
        tg.fadeT = (tg.fadeT || 0) + dt;
        if (tg.fadeT > 0.18) this.telegraphs.splice(i, 1);
      }
    }
  }

  _updateProjectiles(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      const step = pr.speed * dt;
      pr.x += pr.dx * step; pr.z += pr.dz * step; pr.traveled += step;
      pr.trail.push({ x: pr.x, z: pr.z, t: 0 });
      if (pr.trail.length > 8) pr.trail.shift();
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
      if (remove) this.projectiles.splice(i, 1);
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
      if (h.t >= h.delay) {
        if (!h.fired) {
          h.fired = true; h.tickTimer = 0;
          this.ringPulse(h.x, h.z, h.radius, h.color, 0.5, 1.8);
          this.burst(h.x, 1.0, h.z, h.color, 14, 6, 0.5, 1.2);
          this.cam.shake = Math.max(this.cam.shake, 0.2);
        }
        if (h.tickTimer <= 0 && h.ticksLeft > 0) {
          h.ticksLeft -= 1; h.tickTimer = h.tickInterval;
          if (!this.bossDead && Math.hypot(this.boss.x - h.x, this.boss.z - h.z) <= h.radius + this.boss.radius * 0.55) {
            this._damageBoss(h.f, h.def.damage, { partMul: h.def.partMul, stagger: h.def.stagger, angleFrom: { x: h.f.x, z: h.f.z }, kind: h.kind, heavy: true, silentPart: h.def.ticks > 1 && h.ticksLeft > 0 });
          }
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
        if (h.ticksLeft <= 0 && h.t >= h.delay + 0.3) { this.hazards.splice(i, 1); continue; }
      }
    }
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

  popToasts() { const t = this.toasts; this.toasts = []; return t; }

  getDebug() {
    return {
      state: this.state, elapsed: +this.elapsed.toFixed(2),
      boss: {
        hp: Math.round(this.boss.hp), maxHp: this.boss.maxHp, state: this.boss.state, enraged: this.boss.enraged,
        stagger: Math.round(this.boss.stagger), staggerMax: this.boss.staggerMax,
        parts: this.boss.parts.map((p) => ({ id: p.id, hp: Math.round(p.hp), broken: p.broken })),
        x: +this.boss.x.toFixed(2), z: +this.boss.z.toFixed(2), rot: +this.boss.rot.toFixed(3), mode: this.boss.mode,
      },
      player: {
        x: +this.player.x.toFixed(2), z: +this.player.z.toFixed(2), hp: Math.round(this.player.hp), maxHp: this.player.maxHp,
        stamina: Math.round(this.player.stamina), ult: Math.round(this.player.ult), state: this.player.state,
        skillCd: +Math.max(0, this.player.cd.skill).toFixed(2), dodgeCd: +Math.max(0, this.player.cd.dodge).toFixed(2),
        potions: { ...this.profile.potions }, invuln: +this.player.invuln.toFixed(2),
        act: this.player.act?.type || null, moving: this.player.moving, walkFrame: this._walkFrameOf(this.player),
      },
      party: this.fighters.slice(1).map((f) => ({ name: f.name, classId: f.classId, state: f.state, hp: Math.round(f.hp), x: +f.x.toFixed(2), z: +f.z.toFixed(2), act: f.act?.type || null, moving: f.moving })),
      telegraphs: this.telegraphs.map((t) => ({
        type: t.type, t: +t.t.toFixed(2), windup: t.windup, fired: t.fired,
        x: +(t.x ?? t.points?.[0]?.x ?? 0).toFixed(2), z: +(t.z ?? t.points?.[0]?.z ?? 0).toFixed(2),
        ang: t.ang !== undefined ? +t.ang.toFixed(3) : undefined,
        points: t.points ? t.points.map((p) => ({ x: +p.x.toFixed(2), z: +p.z.toFixed(2) })) : undefined,
        radius: t.radius, half: t.half, width: t.width, length: t.length,
      })),
      projectiles: this.projectiles.length, hazards: this.hazards.length,
      slashes: this.slashes.length, effects: this.effects.length,
      floatingCount: this.floating.length,
      brokenParts: [...this.brokenParts],
      camShake: +this.cam.shake.toFixed(2),
      result: this.result ? { win: this.result.win, elapsed: +this.result.elapsed.toFixed(1), revives: this.result.revives, totalDamage: Math.round(this.result.totalDamage), mvp: this.result.mvp, brokenParts: this.result.brokenParts, rewards: this.result.rewards, fighters: this.result.fighters.map((f) => ({ name: f.name, classId: f.classId, isPlayer: f.isPlayer, damage: f.damage, partBreaks: f.partBreaks, revives: f.revives })) } : null,
    };
  }

  _walkFrameOf(f) {
    const wf = ((Math.floor(f.walkPhase) % 4) + 4) % 4;
    return f.moving ? [1, 2, 1, 2][wf] : 0;
  }

  // ==========================================================================
  // Canvas 2D rendering
  // ==========================================================================
  computeView(vw, vh) {
    const aspect = vw / vh;
    if (aspect >= 1.15) {
      const K = Math.max(vw / ARENA_W, vh / ARENA_H);
      return { K, camX: 672, camY: 378, w: vw, h: vh, portrait: false };
    }
    const K = vw / 832;
    const camX = 676;
    const camY = 520 - (0.06 * vh) / K;
    return { K, camX, camY, w: vw, h: vh, portrait: true };
  }

  draw(ctx, vw, vh) {
    const v = this.computeView(vw, vh);
    const t = this.time;
    // camera shake (design-space units)
    const sh = this.cam.shake;
    const shx = (Math.random() - 0.5) * sh * 26, shy = (Math.random() - 0.5) * sh * 16;

    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, vw, vh); ctx.clip();
    ctx.translate(vw / 2, vh / 2);
    ctx.scale(v.K, v.K);
    ctx.translate(-v.camX + shx, -v.camY + shy);
    const vis = { x0: v.camX - vw / 2 / v.K, y0: v.camY - vh / 2 / v.K, x1: v.camX + vw / 2 / v.K, y1: v.camY + vh / 2 / v.K };

    // ---- sky / ground extensions (visible on portrait where the painting doesn't cover the screen) ----
    ctx.fillStyle = '#05060e';
    ctx.fillRect(vis.x0 - 20, vis.y0 - 20, vis.x1 - vis.x0 + 40, vis.y1 - vis.y0 + 40);
    if (vis.y0 < 0) {
      const g = ctx.createLinearGradient(0, vis.y0, 0, 0);
      g.addColorStop(0, '#04050c'); g.addColorStop(0.6, '#0d1024'); g.addColorStop(1, '#1a1730');
      ctx.fillStyle = g; ctx.fillRect(vis.x0 - 20, vis.y0 - 20, vis.x1 - vis.x0 + 40, -vis.y0 + 22);
      // stars & storm clouds
      ctx.save();
      for (let i = 0; i < 60; i++) {
        const sx = vis.x0 + ((i * 197.3) % (vis.x1 - vis.x0));
        const sy = vis.y0 + ((i * 83.7) % Math.max(40, -vis.y0));
        const tw = 0.35 + 0.4 * Math.sin(t * 1.7 + i);
        ctx.globalAlpha = tw; ctx.fillStyle = i % 5 === 0 ? '#ffb8a0' : '#cfe0ff';
        ctx.fillRect(sx, sy, i % 4 === 0 ? 2.4 : 1.5, i % 4 === 0 ? 2.4 : 1.5);
      }
      ctx.restore();
    }
    if (vis.y1 > ARENA_H) {
      const g = ctx.createLinearGradient(0, ARENA_H, 0, vis.y1);
      g.addColorStop(0, '#1d1e2a'); g.addColorStop(0.3, '#15161f'); g.addColorStop(1, '#08080f');
      ctx.fillStyle = g; ctx.fillRect(vis.x0 - 20, ARENA_H - 2, vis.x1 - vis.x0 + 40, vis.y1 - ARENA_H + 24);
      ctx.save(); ctx.strokeStyle = 'rgba(90,96,120,0.25)'; ctx.lineWidth = 2;
      let yy = ARENA_H + 22, step = 26;
      while (yy < vis.y1 + 40) {
        ctx.beginPath();
        for (let xx = vis.x0 - 20; xx <= vis.x1 + 20; xx += 40) ctx.lineTo(xx, yy + Math.sin(xx * 0.05 + yy) * 2);
        ctx.stroke();
        yy += step; step *= 1.22;
      }
      ctx.restore();
    }

    // ---- painted Asgard citadel arena ----
    const bg = SPRITES.bg_arena?.img;
    if (bg) ctx.drawImage(bg, 0, 0, ARENA_W, ARENA_H);

    // ---- layered arena lighting: braziers, eclipse moon glow, rune ring ----
    const fl = 0.82 + 0.18 * Math.sin(t * 8.4) * Math.sin(t * 2.7 + 0.6);
    radialGlow(ctx, 92, 350, 150 * (0.94 + 0.06 * fl), 'rgba(255,132,48,0.72)', 0.85 * fl);
    radialGlow(ctx, 1252, 356, 150 * (0.94 + 0.06 * fl), 'rgba(255,132,48,0.72)', 0.85 * fl);
    radialGlow(ctx, 840, 105, 190, 'rgba(255,70,60,0.35)', 0.6);
    const runePulse = 0.55 + 0.25 * Math.sin(t * 2.2);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const rg = ctx.createRadialGradient(676, 520, 40, 676, 520, 330);
    rg.addColorStop(0, `rgba(90,140,255,${0.1 * runePulse})`);
    rg.addColorStop(0.6, `rgba(200,70,80,${0.08 * runePulse})`);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg; ctx.beginPath(); ctx.ellipse(676, 520, 360, 132, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    const shakeX = 0, shakeY = 0; // already in transform

    // ---- ground layer: ally hazards + boss telegraphs + ring pulses + contact shadows ----
    this._drawGroundFx(ctx, t);

    // ---- y-sorted actor & prop list ----
    const drawList = [];
    for (const f of this.fighters) {
      const p = ISO.project(f.x, f.z);
      drawList.push({ y: p.y, draw: () => this._drawFighter(ctx, f, p, t) });
    }
    {
      const bp = ISO.project(this.boss.x, this.boss.z);
      drawList.push({ y: bp.y - 6, draw: () => this._drawBoss(ctx, bp, t) });
      for (const part of this.boss.parts) drawList.push({ y: bp.y + 0.01, draw: () => this._drawPartBadge(ctx, part, bp, t) });
    }
    for (const pr of ARENA_PROPS) {
      const p = ISO.project(0, 0); // screen-design position derived below directly in design space
      drawList.push({ y: pr.y, draw: () => this._drawRubble(ctx, pr) });
    }
    // projectiles ride in the sorted list so they pass behind/in front of actors
    for (const pr of this.projectiles) {
      const p = ISO.project(pr.x, pr.z);
      drawList.push({ y: p.y, draw: () => this._drawProjectile(ctx, pr) });
    }
    drawList.sort((a, b) => a.y - b.y);
    for (const d of drawList) d.draw();

    // ---- above-ground fx: slashes, particles, rings, floating text ----
    this._drawAboveFx(ctx, t);

    // ---- ambient embers & ash ----
    this.embers.draw(ctx, t);
    this.ash.draw(ctx, t);

    ctx.restore(); // end world transform

    // ---- screen-space vignette + red eclipse tint + hit flash ----
    const vg = ctx.createRadialGradient(vw / 2, vh / 2, Math.min(vw, vh) * 0.34, vw / 2, vh / 2, Math.max(vw, vh) * 0.74);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(6,4,14,0.55)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, vw, vh);
    if (this.boss.enraged && this.boss.state !== 'dead') {
      const eg = ctx.createRadialGradient(vw / 2, vh / 2, Math.min(vw, vh) * 0.4, vw / 2, vh / 2, Math.max(vw, vh) * 0.72);
      eg.addColorStop(0, 'rgba(255,40,30,0)'); eg.addColorStop(1, `rgba(255,40,30,${0.16 + 0.06 * Math.sin(t * 5)})`);
      ctx.fillStyle = eg; ctx.fillRect(0, 0, vw, vh);
    }
    if (this.flash > 0.01) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = `rgba(255,236,200,${Math.min(0.5, this.flash * 0.9)})`; ctx.fillRect(0, 0, vw, vh); ctx.restore();
    }
    // frame-border safe gradient (top for HUD legibility)
    const tg = ctx.createLinearGradient(0, 0, 0, Math.min(140, vh * 0.22));
    tg.addColorStop(0, 'rgba(6,8,20,0.62)'); tg.addColorStop(1, 'rgba(6,8,20,0)');
    ctx.fillStyle = tg; ctx.fillRect(0, 0, vw, Math.min(140, vh * 0.22));
    ctx.restore();
  }

  _drawGroundFx(ctx, t) {
    // contact shadows
    for (const f of this.fighters) {
      if (f.state === 'dead') continue;
      const p = ISO.project(f.x, f.z);
      const big = f.state === 'downed' ? 1.25 : 1;
      const air = 1 - Math.min(0.45, f.hop * 0.42);
      contactShadow(ctx, p.x, p.y + 1, 34 * big * air, 12.5 * big * air, f.state === 'downed' ? 0.34 : 0.44);
    }
    {
      const bp = ISO.project(this.boss.x, this.boss.z);
      const sway = this.boss.mode === 'run' ? 1.06 : 1;
      contactShadow(ctx, bp.x, bp.y + 6, 146 * sway, 50 * sway, 0.52);
    }

    // ally hazards (ground AoE zones created by player/ally skills)
    for (const h of this.hazards) {
      const p = ISO.project(h.x, h.z);
      const { rx, ry } = isoRadii(h.radius, ISO.ax, ISO.ay);
      const k = clamp(h.t / h.delay, 0, 1);
      const col = h.color;
      groundEllipse(ctx, p.x, p.y, rx, ry, { fill: rgba(col, 0.1 + 0.26 * k), stroke: rgba(col, 0.9), lineWidth: 2.4, outerGlow: rgba(col, 0.85) });
      groundEllipse(ctx, p.x, p.y, rx * (0.25 + 0.75 * k), ry * (0.25 + 0.75 * k), { fill: rgba(col, 0.14 + 0.18 * k), stroke: rgba(col, 0.7), lineWidth: 1.6 });
    }

    // boss telegraphs — always isometric ground ellipses / projected fans / lanes
    for (const tg of this.telegraphs) {
      if (tg.fired) continue;
      const k = clamp(tg.t / tg.windup, 0, 1);
      const puls = 0.82 + 0.18 * Math.sin(tg.t * 18);
      if (tg.type === 'shock') {
        const p = ISO.project(tg.x, tg.z);
        const { rx, ry } = isoRadii(tg.radius, ISO.ax, ISO.ay);
        groundEllipse(ctx, p.x, p.y, rx, ry, { fill: `rgba(255,54,36,${0.14 + 0.3 * k * puls})`, stroke: '#ff4a2a', lineWidth: 3, outerGlow: 'rgba(255,70,40,0.9)' });
        groundEllipse(ctx, p.x, p.y, rx * (0.2 + 0.8 * k), ry * (0.2 + 0.8 * k), { fill: `rgba(255,110,60,${0.18 + 0.34 * k})`, stroke: 'rgba(255,180,120,0.9)', lineWidth: 2 });
        outlinedText(ctx, '💥', p.x, p.y - 4, { size: 24 * (0.7 + 0.3 * k), alpha: 0.85 });
      } else if (tg.type === 'fan') {
        const c = ISO.project(tg.x, tg.z);
        const angScreen = Math.atan2(ISO.ay * (tg.dirX + tg.dirZ), ISO.ax * (tg.dirX - tg.dirZ));
        const R = tierR(tg.radius); // screen ellipse major radius via non-uniform scale
        // build projected cone path
        const pts = [];
        const n = 18;
        for (let i = 0; i <= n; i++) {
          const a = -tg.half + (2 * tg.half) * (i / n);
          const wx = tg.dirX * Math.cos(a) - tg.dirZ * Math.sin(a);
          const wz = tg.dirX * Math.sin(a) + tg.dirZ * Math.cos(a);
          pts.push(ISO.project(tg.x + wx * tg.radius, tg.z + wz * tg.radius));
        }
        ctx.save();
        ctx.beginPath(); ctx.moveTo(c.x, c.y);
        for (const p of pts) ctx.lineTo(p.x, p.y);
        ctx.closePath();
        ctx.fillStyle = `rgba(255,54,36,${0.14 + 0.26 * k * puls})`; ctx.fill();
        ctx.shadowColor = 'rgba(255,80,40,0.9)'; ctx.shadowBlur = 14;
        ctx.strokeStyle = '#ff5a34'; ctx.lineWidth = 3; ctx.stroke();
        ctx.shadowBlur = 0;
        // progress cone
        const rk = tg.radius * (0.25 + 0.75 * k);
        ctx.beginPath(); ctx.moveTo(c.x, c.y);
        for (let i = 0; i <= n; i++) {
          const a = -tg.half + (2 * tg.half) * (i / n);
          const wx = tg.dirX * Math.cos(a) - tg.dirZ * Math.sin(a);
          const wz = tg.dirX * Math.sin(a) + tg.dirZ * Math.cos(a);
          const p = ISO.project(tg.x + wx * rk, tg.z + wz * rk);
          ctx.lineTo(p.x, p.y);
        }
        ctx.closePath();
        ctx.fillStyle = `rgba(255,120,70,${0.18 + 0.3 * k})`; ctx.fill();
        ctx.strokeStyle = 'rgba(255,190,140,0.85)'; ctx.lineWidth = 1.8; ctx.stroke();
        ctx.restore();
        void angScreen; void R;
      } else if (tg.type === 'charge') {
        const px = -tg.dirZ, pz = tg.dirX;
        const hw = tg.width / 2;
        const corners = [
          ISO.project(tg.x - px * hw, tg.z - pz * hw), ISO.project(tg.x + px * hw, tg.z + pz * hw),
          ISO.project(tg.x + tg.dirX * tg.length + px * hw, tg.z + tg.dirZ * tg.length + pz * hw),
          ISO.project(tg.x + tg.dirX * tg.length - px * hw, tg.z + tg.dirZ * tg.length - pz * hw),
        ];
        ctx.save();
        ctx.beginPath(); ctx.moveTo(corners[0].x, corners[0].y);
        for (let i = 1; i < 4; i++) ctx.lineTo(corners[i].x, corners[i].y);
        ctx.closePath();
        ctx.fillStyle = `rgba(255,54,36,${0.14 + 0.26 * k * puls})`; ctx.fill();
        ctx.shadowColor = 'rgba(255,80,40,0.9)'; ctx.shadowBlur = 14;
        ctx.strokeStyle = '#ff5a34'; ctx.lineWidth = 3; ctx.stroke();
        ctx.shadowBlur = 0;
        // progress lane
        const L = tg.length * (0.15 + 0.85 * k);
        const pr = [
          ISO.project(tg.x - px * hw * 0.8, tg.z - pz * hw * 0.8), ISO.project(tg.x + px * hw * 0.8, tg.z + pz * hw * 0.8),
          ISO.project(tg.x + tg.dirX * L + px * hw * 0.8, tg.z + tg.dirZ * L + pz * hw * 0.8),
          ISO.project(tg.x + tg.dirX * L - px * hw * 0.8, tg.z + tg.dirZ * L - pz * hw * 0.8),
        ];
        ctx.beginPath(); ctx.moveTo(pr[0].x, pr[0].y);
        for (let i = 1; i < 4; i++) ctx.lineTo(pr[i].x, pr[i].y);
        ctx.closePath(); ctx.fillStyle = `rgba(255,120,70,${0.16 + 0.28 * k})`; ctx.fill();
        ctx.strokeStyle = 'rgba(255,190,140,0.85)'; ctx.lineWidth = 1.8; ctx.stroke();
        ctx.restore();
      } else if (tg.type === 'hunt') {
        for (const pt of tg.points) {
          const p = ISO.project(pt.x, pt.z);
          const { rx, ry } = isoRadii(tg.radius, ISO.ax, ISO.ay);
          groundEllipse(ctx, p.x, p.y, rx, ry, { fill: `rgba(255,80,48,${0.18 + 0.3 * k * puls})`, stroke: '#ff6a3a', lineWidth: 2.8, outerGlow: 'rgba(255,90,50,0.9)' });
          groundEllipse(ctx, p.x, p.y, rx * (0.2 + 0.8 * k), ry * (0.2 + 0.8 * k), { fill: `rgba(255,130,80,${0.16 + 0.3 * k})`, stroke: 'rgba(255,200,150,0.9)', lineWidth: 1.8 });
          outlinedText(ctx, '🎯', p.x, p.y - 6, { size: 22, alpha: 0.9 });
        }
      }
    }

    // expanding ground ring pulses
    for (const e of this.effects) {
      if (e.kind !== 'ring') continue;
      const k = clamp(e.t / e.life, 0, 1);
      const r = e.r0 * (1 + (e.growth - 1) * k);
      const p = ISO.project(e.x, e.z);
      const { rx, ry } = isoRadii(r, ISO.ax, ISO.ay);
      groundEllipse(ctx, p.x, p.y, rx, ry, { stroke: e.color, lineWidth: 3.5 * (1 - k) + 0.8, alpha: 0.9 * (1 - k), outerGlow: e.color });
    }
  }

  _drawFighter(ctx, f, p, t) {
    const cls = f.cls;
    const scale = CHAR_SCALE;
    const flip = this._facingLeft(f.rot);
    const themeCol = hex(f.theme?.color ?? 0x8a94b0);
    const skinGlow = hex(f.skin?.glow ?? 0x9bc4ff);

    // ground aura / aura cosmetic
    if (f.state === 'alive') {
      radialGlow(ctx, p.x, p.y - 4, 50, skinGlow, f.isPlayer ? 0.26 : 0.16);
      if (f.wing && f.wing.kind === 'aura' && f.wing.primary) radialGlow(ctx, p.x, p.y - 54, 72 + Math.sin(t * 5 + f.x) * 6, hex(f.wing.primary), 0.32);
    }
    // player ground ring marker
    if (f.isPlayer && f.state === 'alive') {
      groundEllipse(ctx, p.x, p.y + 2, 38, 14.5, { stroke: 'rgba(255,224,138,0.85)', lineWidth: 2.2, alpha: 0.75 + 0.2 * Math.sin(t * 4), outerGlow: 'rgba(255,210,110,0.7)' });
    }

    // determine animation frame + pose adjustments
    let frame = 0, bob = 0, tilt = 0, squashX = 1, squashY = 1, alpha = 1, rot = 0, yOff = 0, tint = null;
    const wf = ((Math.floor(f.walkPhase) % 4) + 4) % 4;
    if (f.state === 'downed' || f.state === 'dead') {
      alpha = f.state === 'dead' ? 0.42 : 0.78;
      rot = flip ? Math.PI / 2 : -Math.PI / 2;
      yOff = 16;
      frame = 0;
    } else if (f.state === 'alive') {
      if (f.act && f.act.type === 'attack') {
        const def = f.act.def;
        const a = f.act;
        const inSlash = a.t >= def.windup - 0.05;
        frame = inSlash ? 3 : 0;
        const k = clamp(a.t / Math.max(0.05, def.windup + def.active + def.recover), 0, 1);
        // simulate lunge lean: lean forward during windup/active
        const lean = a.t < def.windup ? -0.04 : 0.14 * (1 - clamp((k - 0.3) / 0.7, 0, 1));
        rot = (flip ? 1 : -1) * lean;
        yOff = -lean * 10;
        squashX = 1 + lean * 0.3; squashY = 1 - lean * 0.2;
      } else if (f.act && f.act.type === 'dodge') {
        const k = clamp(f.act.t / f.act.dur, 0, 1);
        frame = k < 0.5 ? 1 : 2;
        rot = (flip ? 1 : -1) * 0.32 * Math.sin(k * Math.PI);
        yOff = -Math.sin(k * Math.PI) * 22;
        squashY = 1 + Math.sin(k * Math.PI) * 0.05;
      } else if (f.channelTarget) {
        frame = 0;
        bob = Math.sin(t * 6 + f.x) * 1.5;
        radialGlow(ctx, p.x, p.y - 50, 58, '#7dffa8', 0.32);
      } else if (f.moving) {
        frame = [1, 2, 1, 2][wf];
        bob = [0, -3.2, 0, -1.6][wf];
        rot = (flip ? -1 : 1) * Math.sin(f.walkPhase * Math.PI) * 0.03;
        squashY = 1 + (bob < -1 ? 0.014 : -0.008);
      } else {
        bob = Math.sin(t * 2.3 + f.idleT) * 1.15 + (f.victory ? -Math.abs(Math.sin(t * 5 + f.idleT)) * 8 : 0);
      }
    }

    // wings behind
    if (f.state === 'alive' && f.wing && f.wing.kind === 'wings' && f.wing.primary) {
      ctx.save();
      ctx.translate(p.x, p.y - 60 + bob); ctx.scale(flip ? -1 : 1, 1);
      ctx.globalCompositeOperation = 'lighter';
      const flap = Math.sin(t * 4.2 + f.idleT) * 0.12 + 0.2;
      for (const s of [-1, 1]) {
        ctx.save(); ctx.rotate(s * (0.5 + flap));
        const grad = ctx.createLinearGradient(0, 0, -64, -28);
        grad.addColorStop(0, hex(f.wing.primary)); grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad; ctx.globalAlpha = 0.8;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-36, -44, -78, -22); ctx.quadraticCurveTo(-44, -10, -8, 15); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }

    // invulnerability flicker (after revive) & shield bubble
    if (f.state === 'alive' && f.invuln > 0 && f.act?.type !== 'dodge') alpha *= 0.68 + 0.32 * Math.sin(t * 24);
    if (f.state === 'alive' && f.teamShield > 0) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(255,214,110,0.85)'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.ellipse(p.x, p.y - 50 + bob, 46, 62, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(255,206,90,0.1)'; ctx.fill();
      ctx.restore();
    }

    // hit flash tint
    if (f.hitFlashT > 0) tint = '#ffffff';
    // lean body tilt around foot
    if (Math.abs(rot) > 0.0001) {
      ctx.save(); ctx.translate(p.x, p.y + yOff);
      ctx.rotate(rot);
      drawChar(ctx, f.classId, frame, 0, 0 + bob, scale, { flip, alpha, squashX, squashY, tint, tintAlpha: 0.5 });
      ctx.restore();
    } else {
      drawChar(ctx, f.classId, frame, p.x, p.y + yOff + bob, scale, { flip, alpha, squashX, squashY, tint, tintAlpha: 0.5 });
    }

    // small floating markers: downed revive progress, ally name, cast bar
    const headY = p.y - 128 + yOff + bob;
    if (f.state === 'downed' || f.state === 'dead') {
      const label = f.state === 'dead' ? '💀 전투 불능' : (f.featherT > 0 ? '🪶 부활 중…' : `⬇ 부활 ${Math.floor(f.reviveProgress * 100)}%`);
      outlinedText(ctx, label, p.x, p.y - 44, { size: 15, color: f.state === 'dead' ? '#b8c0d8' : '#8affb0' });
      if (f.state === 'downed' && f.reviveProgress > 0) {
        const w = 46, x0 = p.x - w / 2, y0 = p.y - 34;
        ctx.fillStyle = 'rgba(10,14,26,0.8)'; roundRect(ctx, x0, y0, w, 6, 3); ctx.fill();
        ctx.fillStyle = '#6aff9a'; roundRect(ctx, x0, y0, w * f.reviveProgress, 6, 3); ctx.fill();
      }
    } else if (f.state === 'alive' && !f.isPlayer) {
      // ally name + mini hp bar
      const w = 52, x0 = p.x - w / 2, y0 = p.y - 112 - ((f.ai?.index || 0) * 11);
      ctx.fillStyle = 'rgba(8,12,24,0.72)'; roundRect(ctx, x0, y0, w, 5.5, 2.7); ctx.fill();
      ctx.fillStyle = cls ? hex(cls.colorHex) : '#8fd0ff';
      roundRect(ctx, x0, y0, w * clamp(f.hp / f.maxHp, 0, 1), 5.5, 2.7); ctx.fill();
      outlinedText(ctx, f.name, p.x, y0 - 9, { size: 13, color: '#d6e6ff', weight: 800, alpha: 0.92 });
      if (f.channelTarget) outlinedText(ctx, '✨ 부활 중', p.x, y0 - 24, { size: 13, color: '#8affb0', weight: 800 });
    } else if (f.isPlayer) {
      const hpRatio = f.hp / f.maxHp;
      if (hpRatio < 0.999) {
        const w = 58, x0 = p.x - w / 2, y0 = p.y - 122;
        ctx.fillStyle = 'rgba(8,12,24,0.75)'; roundRect(ctx, x0, y0, w, 6.5, 3.2); ctx.fill();
        ctx.fillStyle = hpRatio > 0.5 ? '#6fe08a' : hpRatio > 0.25 ? '#ffd24a' : '#ff5a5a';
        roundRect(ctx, x0, y0, w * clamp(hpRatio, 0, 1), 6.5, 3.2); ctx.fill();
      }
      if (f.channelTarget) outlinedText(ctx, '✨ 동료 부활 중…', p.x, p.y - 138, { size: 15, color: '#8affb0', weight: 900 });
    }
    void themeCol; void headY;
  }

  _facingLeft(rot) {
    // world forward (sin rot, cos rot) -> screen dx = ax*(sin - cos)
    return (Math.sin(rot) - Math.cos(rot)) < 0;
  }

  _drawBoss(ctx, bp, t) {
    const b = this.boss;
    const mode = b.mode;
    const mt = b.modeT;
    const flip = this._facingLeft(b.rot);
    let frame = 0, bob = 0, rot = 0, alpha = 1, yOff = 0, scale = BOSS_SCALE, tint = null, squashX = 1, squashY = 1;

    if (b.state === 'dead') {
      alpha = 0.55; rot = flip ? 0.9 : -0.9; yOff = 46; frame = 0;
    } else if (mode === 'run' || mode === 'bite' || mode === 'slam' || mode === 'hunt' || b.state === 'active') {
      frame = 1;
      const runBob = Math.sin(mt * 14) * 4;
      bob = -Math.abs(runBob) * 0.6;
      squashX = 1.03; squashY = 0.98;
      if (mode === 'bite') rot = (flip ? 1 : -1) * 0.08 * Math.sin(mt * 9);
      if (mode === 'slam') { const k = clamp(b.pattern ? b.pattern.t / b.pattern.windup : 0, 0, 1); bob = -Math.sin(k * Math.PI) * 18; }
    } else if (mode === 'howl') {
      frame = 1; // roaring lunge pose
      const k = clamp((b.state === 'enrage' ? b.stateT / b.recoverDur : mt / 1), 0, 1);
      const pulse = 1 + Math.sin(k * Math.PI) * 0.05;
      scale = BOSS_SCALE * pulse;
      rot = (flip ? 1 : -1) * -0.06;
      if (b.enraged || b.state === 'enrage') {
        radialGlow(ctx, bp.x, bp.y - 110, 210 + Math.sin(t * 9) * 14, 'rgba(255,70,40,0.75)', 0.8);
      }
    } else if (mode === 'stun') {
      frame = 0; rot = (flip ? 1 : -1) * 0.16; bob = 6; squashY = 0.94;
    } else if (mode === 'groggy') {
      frame = 0; rot = (flip ? 1 : -1) * 0.22; bob = 16; squashY = 0.9; squashX = 1.04;
      radialGlow(ctx, bp.x, bp.y - 60, 170, 'rgba(120,220,255,0.5)', 0.6);
    } else {
      frame = 0; bob = Math.sin(t * 2.1) * 3.2;
      if (b.state === 'windup' && b.pattern) {
        const k = clamp(b.pattern.t / b.pattern.windup, 0, 1);
        frame = (b.pattern.type === 'hunt') ? 0 : 1;
        if (b.pattern.type === 'shock') bob = -Math.sin(k * Math.PI) * 10;
      }
    }
    if (b.hitFlash > 0) tint = '#ffffff';
    // enraged aura behind
    if (b.enraged && b.state !== 'dead') radialGlow(ctx, bp.x, bp.y - 100, 190, 'rgba(255,60,40,0.42)', 0.7 + 0.2 * Math.sin(t * 6));
    // eclipse halo behind boss
    radialGlow(ctx, bp.x, bp.y - 140, 150, 'rgba(255,70,60,0.22)', 0.7);

    const y = bp.y + yOff + bob - 6;
    if (Math.abs(rot) > 0.0001) {
      ctx.save(); ctx.translate(bp.x, y + 12); ctx.rotate(rot);
      drawChar(ctx, BOSS_SHEET, frame, 0, 12, scale, { flip, alpha, squashX, squashY, tint, tintAlpha: 0.55 });
      ctx.restore();
    } else {
      drawChar(ctx, BOSS_SHEET, frame, bp.x, y, scale, { flip, alpha, squashX, squashY, tint, tintAlpha: 0.55 });
    }
    if (b.state === 'groggy') {
      // dizzy stars
      for (let i = 0; i < 4; i++) {
        const a = t * 2.6 + i * Math.PI / 2;
        outlinedText(ctx, '⭐', bp.x + Math.cos(a) * 62, bp.y - 235 + Math.sin(a) * 14, { size: 22, alpha: 0.95 });
      }
    }
    if (b.state === 'dead') {
      outlinedText(ctx, '💀', bp.x, bp.y - 196, { size: 50, alpha: 0.9 });
    }
    // groggy / enrage labels
    if (b.state === 'groggy') outlinedText(ctx, `그로기! ${Math.max(0, b.groggyT).toFixed(1)}s`, bp.x, bp.y - 272, { size: 24, color: '#9fe8ff', weight: 900 });
    if (b.state === 'enrage') outlinedText(ctx, '광폭화!', bp.x, bp.y - 272, { size: 28, color: '#ff6a5a', weight: 900 });
  }

  _drawPartBadge(ctx, part, bp, t) {
    const b = this.boss;
    if (b.state === 'dead') return;
    // world anchor of each part relative to the boss facing
    const fx = Math.sin(b.rot), fz = Math.cos(b.rot);
    const sx = Math.cos(b.rot), sz = -Math.sin(b.rot);
    let ox = 0, oz = 0, oy = 0;
    if (part.id === 'fangs') { ox = fx * 1.9; oz = fz * 1.9; oy = 168; }
    else if (part.id === 'chainArmor') { ox = -fx * 1.5; oz = -fz * 1.5; oy = 182; }
    else { ox = fx * 1.1 + sx * 1.5; oz = fz * 1.1 + sz * 1.5; oy = 64; }
    const p = ISO.project(b.x + ox, b.z + oz);
    const y = p.y - oy + Math.sin(t * 2.4 + ox) * 3;
    const ratio = clamp(part.hp / part.maxHp, 0, 1);
    ctx.save();
    ctx.globalAlpha = part.broken ? 0.72 : 0.96;
    const w = 60, h = 22;
    ctx.fillStyle = part.broken ? 'rgba(30,22,16,0.78)' : 'rgba(10,14,28,0.82)';
    roundRect(ctx, p.x - w / 2, y - h / 2, w, h, 9); ctx.fill();
    ctx.strokeStyle = part.broken ? 'rgba(255,160,80,0.85)' : 'rgba(160,200,255,0.7)';
    ctx.lineWidth = 1.6; ctx.stroke();
    ctx.font = '13px system-ui, "Apple Color Emoji", "Noto Color Emoji", sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(part.icon, p.x - w / 2 + 6, y + 0.5);
    if (part.broken) {
      ctx.font = '900 11px system-ui, "Noto Sans KR", sans-serif'; ctx.fillStyle = '#ffb46a';
      ctx.fillText('파괴', p.x - w / 2 + 24, y + 0.5);
    } else {
      ctx.fillStyle = 'rgba(40,50,80,0.9)'; roundRect(ctx, p.x - w / 2 + 24, y - 4, 30, 8, 4); ctx.fill();
      ctx.fillStyle = ratio > 0.5 ? '#7fe9ff' : ratio > 0.25 ? '#ffd24a' : '#ff7a5a';
      roundRect(ctx, p.x - w / 2 + 24, y - 4, 30 * ratio, 8, 4); ctx.fill();
    }
    ctx.restore();
  }

  _drawRubble(ctx, pr) {
    // simple foreground rubble silhouettes in design space (y-sorted with actors)
    ctx.save();
    ctx.translate(pr.x, pr.y); ctx.scale(pr.s, pr.s);
    ctx.fillStyle = 'rgba(6,6,12,0.5)';
    ctx.beginPath(); ctx.ellipse(0, 2, 42, 12, 0, 0, Math.PI * 2); ctx.fill();
    const g = ctx.createLinearGradient(0, -40, 0, 4);
    g.addColorStop(0, '#3a3a4c'); g.addColorStop(1, '#141420');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-36, 2); ctx.lineTo(-26, -24); ctx.lineTo(-10, -14); ctx.lineTo(2, -38); ctx.lineTo(18, -18); ctx.lineTo(30, -26); ctx.lineTo(38, 2); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(140,150,190,0.35)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();
    void pr.seed;
  }

  _drawProjectile(ctx, pr) {
    const p = ISO.project(pr.x, pr.z);
    const y = p.y - pr.y * 13;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    // trail
    for (let i = 0; i < pr.trail.length; i++) {
      const q = ISO.project(pr.trail[i].x, pr.trail[i].z);
      ctx.globalAlpha = (i / pr.trail.length) * 0.5;
      ctx.fillStyle = rgba(pr.color, 0.9);
      ctx.beginPath(); ctx.arc(q.x, q.y - pr.y * 13, 3 + i * 0.4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    radialGlow(ctx, p.x, y, 26, rgba(pr.color, 0.95), 0.9);
    if (pr.isArrow) {
      const ang = Math.atan2(ISO.ay * (pr.dx + pr.dz), ISO.ax * (pr.dx - pr.dz));
      ctx.strokeStyle = rgba(pr.color, 1); ctx.lineWidth = 3.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(p.x - Math.cos(ang) * 24, y - Math.sin(ang) * 24 * 0.5); ctx.lineTo(p.x + Math.cos(ang) * 10, y + Math.sin(ang) * 10 * 0.5); ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(p.x + Math.cos(ang) * 10, y + Math.sin(ang) * 10 * 0.5, 4, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(p.x, y, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = rgba(pr.color, 1); ctx.beginPath(); ctx.arc(p.x, y, 10, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  _drawAboveFx(ctx, t) {
    // melee slash arcs projected in iso (ellipse-ground arcs / lanes)
    for (const s of this.slashes) {
      const k = clamp(s.t / s.life, 0, 1);
      const alpha = (1 - k) * (s.big ? 0.95 : 0.8);
      const c = ISO.project(s.x, s.z);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha;
      if (s.style === 'fan' || s.style === 'circle') {
        // screen facing angle
        const fx = Math.sin(s.rot), fz = Math.cos(s.rot);
        const angS = Math.atan2(ISO.ay * (fx + fz), ISO.ax * (fx - fz));
        const half = s.style === 'circle' ? Math.PI : (s.halfAngle * Math.PI / 180) * 0.92;
        const R = s.range * Math.SQRT2 * ISO.ax; // major radius in design px
        const tilt = ISO.ay / ISO.ax;
        const grow = s.style === 'circle' ? 1 + k * 0.35 : 0.82 + k * 0.3;
        ctx.translate(c.x, c.y - 36);
        ctx.rotate(angS);
        ctx.scale(1, tilt);
        const a0 = s.style === 'circle' ? k * s.spin * 4 : -half * (0.5 + 0.5 * k) * (s.spin >= 0 ? 1 : -1) + 0.0001;
        const a1 = s.style === 'circle' ? a0 + Math.PI * 1.4 : half * (0.6 + 0.6 * k);
        const grad = ctx.createRadialGradient(0, 0, R * 0.35 * grow, 0, 0, R * grow);
        grad.addColorStop(0, 'rgba(255,255,255,0)');
        grad.addColorStop(0.65, s.color);
        grad.addColorStop(1, 'rgba(255,255,255,0.95)');
        ctx.strokeStyle = s.color; ctx.lineWidth = s.big ? 22 : 13; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(0, 0, R * grow, Math.min(a0, a1), Math.max(a0, a1)); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = s.big ? 7 : 4;
        ctx.beginPath(); ctx.arc(0, 0, R * grow, Math.min(a0, a1) + 0.05, Math.max(a0, a1) - 0.05); ctx.stroke();
        void grad;
      } else if (s.style === 'line') {
        const px = -Math.cos(s.rot), pz = Math.sin(s.rot);
        const hw = s.width / 2;
        const grow = 0.3 + 0.7 * easeOutCubic(k);
        const L = s.range * grow;
        const corners = [
          ISO.project(s.x - px * hw, s.z - pz * hw), ISO.project(s.x + px * hw, s.z + pz * hw),
          ISO.project(s.x + Math.sin(s.rot) * L + px * hw, s.z + Math.cos(s.rot) * L + pz * hw),
          ISO.project(s.x + Math.sin(s.rot) * L - px * hw, s.z + Math.cos(s.rot) * L - pz * hw),
        ];
        ctx.beginPath(); ctx.moveTo(corners[0].x, corners[0].y - 30);
        for (let i = 1; i < 4; i++) ctx.lineTo(corners[i].x, corners[i].y - 30);
        ctx.closePath();
        ctx.fillStyle = s.color; ctx.globalAlpha = alpha * 0.6; ctx.fill();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.stroke();
      }
      ctx.restore();
    }

    // burst particles
    for (const e of this.effects) {
      if (e.kind !== 'p') continue;
      const k = clamp(e.t / e.life, 0, 1);
      const p = ISO.project(e.x, e.z);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 1 - k;
      ctx.fillStyle = e.color;
      ctx.beginPath(); ctx.arc(p.x, p.y - e.y * 13, e.size * (1 - k * 0.5), 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // floating combat text
    for (const ft of this.floating) {
      const p = ISO.project(ft.x, ft.z);
      const k = ft.age / ft.life;
      const x = p.x + ft.dx * ft.age * 22;
      const y = p.y - ft.y * 13 - 26;
      const scale = ft.size * (k < 0.15 ? 1.25 - k * 1.6 : 1);
      outlinedText(ctx, ft.text, x, y, { size: scale, color: ft.color, alpha: Math.min(1, (1 - k) * 1.6), weight: 900 });
    }
    void t;
  }
}

function tierR(r) { return r; }
