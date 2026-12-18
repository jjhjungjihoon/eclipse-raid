// ⚔️ Eclipse Raid 3D — main app: renderer, scenes, input, UI, game flow
import './style.css';
import * as THREE from 'three';
import {
  CLASSES, CLASS_BY_ID, APP_VERSION, APP_TITLE, STAGE_NAME, BOSS_NAME, BOSS_EPITHET, VILLAGE_NAME,
  WEAPON_SKINS, skinsFor, defaultSkin, SKIN_BY_ID, ARMOR_THEMES, THEME_BY_ID, WINGS, WING_BY_ID, GRADES,
  ARMORS, ARMOR_BY_ID, SHOP_ITEMS, SHOP_BY_ID, LOOT, LOOT_IDS, WEAPON_RECIPE, ENHANCE_COSTS, MAX_ENHANCE,
  WEAPON_BASE_MULT, WEAPON_LEVEL_MULT, BALANCE as B, PATTERNS, AI_COMPANIONS, buildPartyMembers, makePartyCode,
  formatNum, className,
} from './game/data.js';
import {
  loadProfile, saveProfile, createProfile, clearProfile, combatStats, totalDefense, weaponDamageMult,
  armorDefense, canAfford, costText, buyItem, craftWeapon, enhanceWeapon, enhanceCostForLevel, craftArmor, enhanceArmor,
  equipSkin, equipTheme, equipWing, computeRaidRewards, applyRaidRewards, getEquippedLook, normalizeProfile,
} from './game/state.js';
import { createCharacter } from './game/character.js';
import { createVillageScene } from './game/village.js';
import { RaidBattle } from './game/raid.js';
import { groundRing, glowSprite, textSprite, canvasTexture } from './game/toon.js';

const avatarModules = import.meta.glob('./assets/avatars/*.webp', { eager: true, query: '?url', import: 'default' });
const portraitUrl = (avatarKey) => avatarModules[`./assets/avatars/${avatarKey}_portrait.webp`];
const fullUrl = (avatarKey) => avatarModules[`./assets/avatars/${avatarKey}.webp`];
const clsPortrait = (classId) => portraitUrl(CLASS_BY_ID[classId].avatar);

const $ = (id) => document.getElementById(id);

// ============================================================================
// Renderer & camera
// ============================================================================
const canvas = $('stage');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', alpha: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 400);

function onResize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', onResize);
window.addEventListener('orientationchange', () => setTimeout(onResize, 120));

// ============================================================================
// Global app state
// ============================================================================
let mode = 'create'; // 'create' | 'village' | 'raid'
let profile = loadProfile();
let currentModal = null;
const draft = { name: '울프하트', classId: 'greatsword', gender: 'f' };
const uiState = { dock: { partyMode: 'party', code: makePartyCode() } };

// ============================================================================
// Studio scene (character creation / lobby 3D preview)
// ============================================================================
const studio = (() => {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0f26);
  scene.fog = new THREE.FogExp2(0x0b0f26, 0.028);
  scene.add(new THREE.HemisphereLight(0x9db4ff, 0x2a2244, 1.2));
  const key = new THREE.DirectionalLight(0xfff0d8, 2.3); key.position.set(-3, 6, 6); scene.add(key);
  const rim = new THREE.DirectionalLight(0x8f7bff, 1.6); rim.position.set(4, 4, -5); scene.add(rim);
  const gold = new THREE.DirectionalLight(0xffd76b, 1.0); gold.position.set(3, 1, 5); scene.add(gold);

  // floor glow disc
  const floorTex = canvasTexture(512, 512, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(90,120,220,0.55)'); g.addColorStop(0.5, 'rgba(40,50,120,0.28)'); g.addColorStop(1, 'rgba(10,12,30,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(140,210,255,0.75)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(w / 2, h / 2, 190, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(w / 2, h / 2, 150, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; ctx.beginPath(); ctx.moveTo(w / 2 + Math.cos(a) * 150, h / 2 + Math.sin(a) * 150); ctx.lineTo(w / 2 + Math.cos(a) * 190, h / 2 + Math.sin(a) * 190); ctx.stroke(); }
  });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(9, 48), new THREE.MeshBasicMaterial({ map: floorTex, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = 0.01; scene.add(floor);

  // pedestal
  const pedMat = new THREE.MeshToonMaterial({ color: 0x5a6484, gradientMap: null });
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.7, 0.34, 32), new THREE.MeshBasicMaterial({ color: 0x2a3256 }));
  ped.position.y = 0.17; scene.add(ped);
  const pedTop = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.42, 0.12, 32), new THREE.MeshBasicMaterial({ color: 0x4a5580 }));
  pedTop.position.y = 0.34; scene.add(pedTop);
  const pedRing = groundRing(1.36, 0xffd76b, 0.9, 0.045); pedRing.position.y = 0.4; scene.add(pedRing);
  const pedRing2 = groundRing(1.7, 0x7fe9ff, 0.55, 0.03); pedRing2.position.y = 0.02; scene.add(pedRing2);

  // background crystals / columns
  const bg = new THREE.Group(); scene.add(bg);
  let seed = 42; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + 0.2;
    const r = 7 + rnd() * 6;
    const h = 2.5 + rnd() * 6;
    const geo = new THREE.ConeGeometry(0.35 + rnd() * 0.7, h, 5);
    const mat = new THREE.MeshBasicMaterial({ color: i % 3 === 0 ? 0x6a4dff : i % 3 === 1 ? 0x2f7bff : 0x9a5cff, transparent: true, opacity: 0.5, toneMapped: false });
    const c = new THREE.Mesh(geo, mat);
    c.position.set(Math.sin(a) * r, h / 2 - 4, Math.cos(a) * r - 2);
    c.rotation.z = (rnd() - 0.5) * 0.3;
    bg.add(c);
  }
  for (let i = 0; i < 5; i++) glowSprite(bg, i % 2 ? 0x7f8cff : 0xb06bff, 10 + i * 2, -6 + i * 3.2, 2 + (i % 2), -8 - i * 2, 0.22);

  // floating particles
  const N = 70; const pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { pos[i * 3] = (rnd() - 0.5) * 16; pos[i * 3 + 1] = rnd() * 6; pos[i * 3 + 2] = (rnd() - 0.5) * 12 - 2; }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const parts = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xaad4ff, size: 0.09, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(parts);

  let previewChar = null;
  let previewYaw = 0;
  const camPos = new THREE.Vector3(-0.55, 1.95, 5.9);
  const camLook = new THREE.Vector3(-0.55, 1.16, 0);

  function setCharacter({ classId, gender, skin, theme, wing }) {
    if (previewChar) scene.remove(previewChar.root);
    previewChar = createCharacter({ classId, gender, skin, theme, wing });
    previewChar.root.position.set(0, 0.4, 0);
    scene.add(previewChar.root);
    return previewChar;
  }
  function update(dt, t) {
    previewYaw += dt * 0.35;
    if (previewChar) {
      previewChar.root.rotation.y = previewYaw;
      previewChar.update(dt);
    }
    parts.rotation.y = t * 0.03;
    pedRing.rotation.z = t * 0.4;
    pedRing2.rotation.z = -t * 0.3;
  }
  function applyCamera(cam) {
    const w = window.innerWidth, h = window.innerHeight;
    const portrait = h > w * 1.05;
    cam.fov = 42;
    if (portrait) {
      // upright phone (Pickle mini-app): pull back and lift the figure into the upper half
      cam.position.set(-0.55, 2.05, 8.0);
      cam.lookAt(-0.55, 1.16, 0);
      cam.setViewOffset(w, h, 0, Math.round(h * 0.115), w, h);
    } else {
      if (cam.view && cam.view.enabled) cam.clearViewOffset();
      cam.position.copy(camPos);
      cam.lookAt(camLook);
      cam.updateProjectionMatrix();
    }
  }
  return {
    scene, setCharacter, update, applyCamera,
    addYaw(dx) { previewYaw += dx * 0.01; },
    get char() { return previewChar; },
    resetYaw() { previewYaw = 0; },
  };
})();

// ============================================================================
// Village
// ============================================================================
let village = null;
const vs = {
  char: null, x: 0, z: 1.6, rot: Math.PI,
  camYaw: 0, camPitch: 0.62, camDist: 11.2, nearest: null, camTarget: new THREE.Vector3(0, 1.25, 1.6),
};

function initVillage() {
  if (village) return;
  village = createVillageScene();
  village.scene.add(studio.scene.children[0]);
}

function ensureVillageChar() {
  if (!village) village = createVillageScene();
  if (vs.char) village.scene.remove(vs.char.root);
  const look = getEquippedLook(profile);
  vs.char = createCharacter({ classId: look.classId, gender: look.gender, name: profile.name, skin: look.skin, theme: look.theme, wing: look.wing });
  village.scene.add(vs.char.root);
  vs.x = village.spawn.x; vs.z = village.spawn.z; vs.rot = village.spawnRot;
  vs.camYaw = 0; vs.camPitch = 0.62; vs.camDist = 11.2;
  vs.char.root.position.set(vs.x, 0, vs.z);
  vs.char.root.rotation.y = vs.rot;
  vs.camTarget.set(vs.x, 1.25, vs.z);
}

function refreshVillageLook() {
  if (!vs.char) return;
  const look = getEquippedLook(profile);
  vs.char.setLook({ skin: look.skin, theme: look.theme, wing: look.wing });
}

function enterVillage() {
  currentModal = null;
  $('modal-root').classList.add('hidden');
  $('result-root').classList.add('hidden');
  if (raid) { raid = null; }
  hideAllFloats();
  ensureVillageChar();
  mode = 'village';
  showScreen('village');
  $('screen-village').dataset.village = 'midgard';
  updateVillageHud();
  villageEventLog('');
}

function villageEventLog() { /* reserved */ }

function updateVillageHud() {
  if (!profile) return;
  const cls = CLASS_BY_ID[profile.classId];
  $('v-portrait').src = clsPortrait(profile.classId);
  $('v-name').textContent = profile.name;
  $('v-class').textContent = `${className(cls, profile.gender)} · ${profile.gender === 'm' ? '남' : '여'}`;
  $('v-gold').textContent = formatNum(profile.gold);
  $('v-fang').textContent = profile.loot.fang;
  $('v-chain').textContent = profile.loot.chain;
  $('v-stone').textContent = profile.loot.stone;
  const cls2 = CLASS_BY_ID[profile.classId];
  $('v-weapon-lev').textContent = profile.weapon.crafted ? `${cls2.weapon.crafted} +${profile.weapon.level}` : cls2.weapon.basic;
  const ac = Object.values(profile.armors).filter((a) => a.crafted).length;
  const al = Object.values(profile.armors).reduce((s, a) => s + (a.crafted ? a.level : 0), 0);
  $('v-armor-lev').textContent = ac ? `${ac}/3종 (+${al})` : '미착용';
  $('v-potions').textContent = `❤${profile.potions.hp_potion} ⚡${profile.potions.stamina_potion} 🪶${profile.potions.feather}`;
}

// ============================================================================
// Raid
// ============================================================================
let raid = null;
let raidHud = null;
const raidInput = { moveX: 0, moveY: 0, pressed: {} };

function startRaid(partySize, code) {
  if (!profile) return;
  closeModal();
  const oldLook = getEquippedLook(profile);
  raid = new RaidBattle({
    profile, partySize, code,
    hooks: {
      saveProfile: () => saveProfile(profile),
      computeRewards: (args) => computeRaidRewards({ ...args, firstClear: (profile.stats.clears || 0) === 0 }),
      onResult: (res) => onRaidResult(res),
    },
  });
  profile.stats.attempts = (profile.stats.attempts || 0) + 1;
  saveProfile(profile);
  raidInput.moveX = 0; raidInput.moveY = 0; raidInput.pressed = {};
  mode = 'raid';
  showScreen('raid');
  buildRaidHud(raid);
  hideAllFloats();
  $('r-toasts').innerHTML = '';
  $('r-banner').classList.add('hidden');
}

function buildRaidHud(raid) {
  const p = profile;
  const cls = CLASS_BY_ID[p.classId];
  $('r-portrait').src = clsPortrait(p.classId);
  $('r-name').textContent = p.name;
  $('r-class').textContent = className(cls, p.gender);
  // boss parts chips
  const partsEl = $('boss-parts'); partsEl.innerHTML = '';
  const partRefs = {};
  for (const pt of raid.boss.parts) {
    const el = document.createElement('div');
    el.className = 'part-chip'; el.dataset.part = pt.id;
    el.innerHTML = `<span>${pt.icon}</span><span class="pname">${pt.name}</span><div class="pbar"><i></i></div>`;
    partsEl.appendChild(el);
    partRefs[pt.id] = { root: el, fill: el.querySelector('i'), pname: el.querySelector('.pname') };
  }
  // party cards
  const partyEl = $('party-hud'); partyEl.innerHTML = '';
  const partyRefs = [];
  for (const f of raid.fighters.slice(1)) {
    const el = document.createElement('div');
    el.className = 'party-card'; el.dataset.class = f.classId;
    el.innerHTML = `<img src="${clsPortrait(f.classId)}" alt=""/><div class="pc-info"><div class="pc-name">${f.name} <span class="tag" style="font-size:.58rem;padding:.02rem .3rem">${CLASS_BY_ID[f.classId].names[f.gender]}</span></div><div class="pc-role">${f.ai?.role || ''}</div><div class="pc-bar"><i></i></div></div>`;
    partyEl.appendChild(el);
    partyRefs.push({ root: el, fill: el.querySelector('.pc-bar i'), f });
  }
  raidHud = {
    partRefs, partyRefs,
    els: {
      bossHpFill: $('boss-hp-fill'), bossHpText: $('boss-hp-text'), bossGroggy: $('boss-groggy-fill'), bossName: $('boss-name-text'),
      timer: $('r-timer'), teleLabel: $('boss-telegraph-label'),
      hpFill: $('r-hp-fill'), hpText: $('r-hp-text'), staFill: $('r-sta-fill'), ultFill: $('r-ult-fill'), ultText: $('r-ult-text'),
      shieldBadge: $('r-shield-badge'), skillCd: $('skill-cd'), ultBtn: $('btn-ult'), skillBtn: $('btn-skill'), dodgeBtn: $('btn-dodge'),
      ultCd: $('ult-cd'), potHp: $('pot-hp-count'), potSta: $('pot-sta-count'), potFeather: $('pot-feather-count'),
      btnPotHp: $('btn-pot-hp'), btnPotSta: $('btn-pot-sta'), btnPotFeather: $('btn-pot-feather'),
      revivePrompt: $('r-revive-prompt'), reviveFill: $('r-revive-fill'),
    },
  };
}

const PATTERN_ICON = { fan: '🦷 사슬 물어뜯기', shock: '💥 파멸의 할퀴기', charge: '🐺 사슬 끊긴 돌진', hunt: '🎯 사냥감 표식' };

function updateRaidHud() {
  if (!raid || !raidHud) return;
  const hud = raid.getHud();
  const e = raidHud.els;
  const boss = hud.boss, pl = hud.player;
  e.bossHpFill.style.width = `${Math.max(0, boss.ratio * 100)}%`;
  e.bossHpFill.classList.toggle('enraged', boss.enraged);
  e.bossHpText.textContent = `${formatNum(boss.hp)} / ${formatNum(boss.maxHp)}`;
  e.bossGroggy.style.width = `${Math.min(100, (boss.stagger / boss.staggerMax) * 100)}%`;
  for (const pt of boss.parts) {
    const ref = raidHud.partRefs[pt.id];
    if (!ref) continue;
    ref.root.classList.toggle('broken', pt.broken);
    ref.fill.style.width = `${Math.max(0, (pt.hp / pt.maxHp) * 100)}%`;
  }
  const remain = Math.max(0, hud.timeLimit - hud.time);
  e.timer.textContent = `${String(Math.floor(remain / 60)).padStart(2, '0')}:${String(Math.floor(remain % 60)).padStart(2, '0')}`;
  // telegraph warning label
  const activeTg = hud.telegraphs.find((tg) => !tg.fired);
  if (activeTg && boss.state === 'windup') {
    const left = Math.max(0, activeTg.windup - activeTg.t).toFixed(1);
    e.teleLabel.textContent = `⚠️ ${PATTERN_ICON[activeTg.type] || '보스 공격'} 예고 — ${left}s`;
  } else if (boss.state === 'enrage') e.teleLabel.textContent = '🔥 광폭화 중…';
  else if (boss.state === 'groggy') e.teleLabel.textContent = `🌀 그로기 ${boss.groggyT.toFixed(1)}s — 지금이 기회!`;
  else if (boss.exposed) e.teleLabel.textContent = '💥 돌진 후 경직 — 추가 피해!';
  else e.teleLabel.textContent = '';

  // player bars
  e.hpFill.style.width = `${Math.max(0, (pl.hp / pl.maxHp) * 100)}%`;
  e.hpFill.parentElement.classList.toggle('low', pl.hp / pl.maxHp < 0.3);
  e.hpText.textContent = `${formatNum(pl.hp)} / ${formatNum(pl.maxHp)}`;
  e.staFill.style.width = `${Math.max(0, (pl.stamina / pl.staminaMax) * 100)}%`;
  e.ultFill.style.width = `${Math.min(100, pl.ult)}%`;
  e.ultText.textContent = `${Math.floor(pl.ult)}%`;
  e.shieldBadge.classList.toggle('hidden', !pl.shield);
  // buttons
  if (pl.skillCd > 0) { e.skillCd.textContent = pl.skillCd >= 1 ? Math.ceil(pl.skillCd).toString() : pl.skillCd.toFixed(1); e.skillBtn.classList.add('disabled'); }
  else { e.skillCd.textContent = ''; e.skillBtn.classList.remove('disabled'); }
  if (pl.ult >= 100) { e.ultBtn.classList.add('ready'); e.ultCd.textContent = 'READY'; } else { e.ultBtn.classList.remove('ready'); e.ultCd.textContent = ''; }
  e.dodgeBtn.classList.toggle('disabled', !pl.dodgeReady);
  e.potHp.textContent = pl.potions.hp_potion;
  e.potSta.textContent = pl.potions.stamina_potion;
  e.potFeather.textContent = pl.potions.feather;
  e.btnPotHp.classList.toggle('empty', pl.potions.hp_potion <= 0);
  e.btnPotSta.classList.toggle('empty', pl.potions.stamina_potion <= 0);
  e.btnPotFeather.classList.toggle('empty', pl.potions.feather <= 0);
  // party
  for (const ref of raidHud.partyRefs) {
    const f = ref.f;
    ref.fill.style.width = `${Math.max(0, (f.hp / f.maxHp) * 100)}%`;
    ref.root.classList.toggle('downed', f.state === 'downed');
    ref.root.classList.toggle('dead', f.state === 'dead');
    ref.root.classList.toggle('casting', !!f.channelTarget || f.char.state === 'cast');
  }
  // revive prompt
  const p = raid.player;
  const tgt = p.channelTarget;
  if (tgt && tgt.state === 'downed') {
    e.revivePrompt.classList.remove('hidden');
    e.reviveFill.style.width = `${Math.min(100, tgt.reviveProgress * 100)}%`;
  } else e.revivePrompt.classList.add('hidden');
  // banners from toasts
  const toasts = raid.popToasts();
  const toastRoot = $('r-toasts');
  for (const t of toasts) {
    const el = document.createElement('div');
    el.className = `toast ${t.kind}`;
    el.textContent = t.text;
    toastRoot.appendChild(el);
    setTimeout(() => el.remove(), 2800);
    if (['enrage', 'groggy', 'win', 'go', 'stage'].includes(t.kind)) showBanner(t.text.replace(/^[^\w가-힣]+/u, '').trim());
  }
  // floating numbers
  updateFloating(raid);
}

let bannerTimer = null;
function showBanner(text) {
  const el = $('r-banner');
  el.textContent = text;
  el.classList.remove('hidden');
  el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => el.classList.add('hidden'), 1500);
}

const floatNodes = [];
const _v3 = new THREE.Vector3();
function updateFloating(raid) {
  const list = raid ? raid.floating : [];
  const layer = $('float-layer');
  const w = window.innerWidth, h = window.innerHeight;
  const scale = h / 720;
  while (floatNodes.length < list.length) {
    const el = document.createElement('div');
    el.className = 'float-text';
    layer.appendChild(el);
    floatNodes.push(el);
  }
  for (let i = 0; i < floatNodes.length; i++) {
    const el = floatNodes[i];
    if (i >= list.length) { if (el.style.display !== 'none') el.style.display = 'none'; continue; }
    const ft = list[i];
    _v3.set(ft.x, ft.y, ft.z).project(camera);
    if (_v3.z > 1 || _v3.z < -1) { el.style.display = 'none'; continue; }
    const sx = (_v3.x * 0.5 + 0.5) * w, sy = (-_v3.y * 0.5 + 0.5) * h;
    const k = ft.age / ft.life;
    el.style.display = 'block';
    el.style.left = `${sx}px`; el.style.top = `${sy}px`;
    el.style.color = ft.color;
    el.style.fontSize = `${Math.round(ft.size * scale * (1 + 0.25 * Math.exp(-ft.age * 14)))}px`;
    el.style.opacity = `${Math.max(0, 1 - k * k)}`;
    el.textContent = ft.text;
  }
}
function hideAllFloats() { for (const el of floatNodes) el.style.display = 'none'; }

function onRaidResult(res) {
  // apply rewards once
  if (res.win) {
    if (!res._applied) {
      res._applied = true;
      applyRaidRewards(profile, res.rewards);
      profile.stats = profile.stats || {};
      profile.stats.clears = (profile.stats.clears || 0) + 1;
      profile.stats.bestTime = profile.stats.bestTime ? Math.min(profile.stats.bestTime, res.elapsed) : res.elapsed;
      profile.stats.totalDamage = (profile.stats.totalDamage || 0) + res.totalDamage;
      profile.stats.partBreaks = (profile.stats.partBreaks || 0) + res.brokenParts.length;
      profile.stats.revives = (profile.stats.revives || 0) + res.revives;
      saveProfile(profile);
    }
  } else {
    profile.stats = profile.stats || {};
    saveProfile(profile);
  }
  showResultOverlay(res);
}

function showResultOverlay(res) {
  const root = $('result-root');
  const title = $('result-title'), sub = $('result-sub'), body = $('result-body');
  title.className = `result-title ${res.win ? 'win' : 'lose'}`;
  title.textContent = res.win ? '🏆 원정 성공 — 사슬 끊긴 펜리르 토벌!' : '💀 원정 실패';
  sub.textContent = res.win ? `${STAGE_NAME} · ${BOSS_NAME} (${BOSS_EPITHET})` : '파티가 전멸했습니다. 장비를 갖추고 다시 도전하세요.';
  const m = Math.floor(res.elapsed / 60), s = Math.floor(res.elapsed % 60);
  const partNames = res.brokenParts.map((id) => { const p = B.PARTS.find((x) => x.id === id); return p ? p.name : id; });
  let html = `<div class="result-stats">
    <div class="result-stat"><div class="rs-label">소요 시간</div><div class="rs-value">${m}:${String(s).padStart(2, '0')}</div></div>
    <div class="result-stat"><div class="rs-label">총 피해량</div><div class="rs-value">${formatNum(res.totalDamage)}</div></div>
    <div class="result-stat"><div class="rs-label">부위 파괴</div><div class="rs-value">${res.brokenParts.length} / 3</div></div>
    <div class="result-stat"><div class="rs-label">부활</div><div class="rs-value">${res.revives}회</div></div>
  </div>`;
  if (res.win && res.rewards) {
    const rw = res.rewards;
    html += `<div class="section-title">획득 보상 <small>기본 ${rw.goldBase} · 부위 ${rw.goldPart} · 시간 ${rw.goldTime}${rw.goldFirst ? ` · 첫 토벌 ${rw.goldFirst}` : ''} 골드</small></div>
    <div class="reward-grid">
      <div class="reward-item"><span>💰</span> ${formatNum(rw.gold)} 골드</div>
      <div class="reward-item"><span>🦷</span> 펜리르의 송곳니 ×${rw.loot.fang}</div>
      <div class="reward-item"><span>⛓️</span> 끊어진 사슬 ×${rw.loot.chain}</div>
      <div class="reward-item"><span>🔮</span> 어둠의 마정석 ×${rw.loot.stone}</div>
    </div>`;
  }
  if (partNames.length) html += `<div class="mvp-row">💥 부위 파괴: ${partNames.join(' · ')}</div>`;
  html += `<div class="mvp-row">⭐ MVP: ${res.mvp.name} — ${formatNum(res.mvp.damage)} 피해${res.mvp.isPlayer ? ' (나!)' : ''}</div>`;
  html += `<div class="party-result-list">${res.fighters.map((f) => `<div class="party-result-row"><span>${f.isPlayer ? '👑 ' : ''}${f.name}</span><span>${formatNum(f.damage)} · 부위 ${f.partBreaks} · 부활 ${f.revives}</span></div>`).join('')}</div>`;
  if (res.win) html += `<div class="mvp-row dim">마을 대장간에서 전리품으로 직업 전용 무기·방어구를 제작/강화할 수 있습니다.</div>`;
  body.innerHTML = html;
  root.classList.remove('hidden');
}

// ============================================================================
// Screens
// ============================================================================
function showScreen(name) {
  for (const s of ['create', 'village', 'raid']) {
    $(`screen-${s}`).classList.toggle('active', s === name);
  }
}

// ============================================================================
// Creation screen logic
// ============================================================================
function buildClassGrid() {
  const grid = $('class-grid');
  grid.innerHTML = '';
  for (const cls of CLASSES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'class-card';
    btn.dataset.class = cls.id;
    btn.innerHTML = `<img src="${portraitUrl(cls.avatar)}" alt=""/><span class="cc-txt"><span class="cc-name" data-cname>${className(cls, draft.gender)}</span><span class="cc-role">${cls.role}</span></span><span class="cc-diff">${'★'.repeat(cls.difficulty)}</span>`;
    btn.addEventListener('click', () => selectDraftClass(cls.id));
    grid.appendChild(btn);
  }
}

function updateCreatePanel() {
  const cls = CLASS_BY_ID[draft.classId];
  $('avatar-img').src = fullUrl(cls.avatar);
  $('avatar-name').textContent = `${className(cls, draft.gender)} · ${draft.gender === 'm' ? '♂ 남성' : '♀ 여성'}`;
  $('avatar-role').textContent = `${cls.role} · 난이도 ${'★'.repeat(cls.difficulty)}`;
  $('avatar-desc').textContent = cls.desc;
  const st = cls.stats;
  const rows = [
    ['체력', Math.round(st.hp / 2600 * 100), formatNum(st.hp)],
    ['기동', Math.round(st.speed / 6 * 100), st.speed.toFixed(1)],
    ['치명타', Math.round(st.crit / 0.35 * 100), `${Math.round(st.crit * 100)}%`],
    ['방어', Math.round(st.defense / 0.25 * 100), `${Math.round(st.defense * 100)}%`],
  ];
  $('avatar-stats').innerHTML = rows.map(([n, pct, val]) => `<div class="st"><b>${n}</b><div class="bar"><i style="width:${Math.min(100, pct)}%"></i></div><span>${val}</span></div>`).join('');
  $('avatar-weapon').innerHTML = `⚔️ 기본: ${cls.weapon.basic} → 🔨 제작: <b style="color:#ffd76b">${cls.weapon.crafted}</b> · 스킬: ${cls.skill.name} / 궁극기: ${cls.ult.name}`;
  document.querySelectorAll('.class-card').forEach((c) => {
    const isActive = c.dataset.class === draft.classId;
    c.classList.toggle('active', isActive);
    const nm = c.querySelector('[data-cname]');
    const cc = CLASS_BY_ID[c.dataset.class];
    if (nm) nm.textContent = className(cc, draft.gender);
  });
  document.querySelectorAll('#gender-seg .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.gender === draft.gender));
  $('screen-create').dataset.class = draft.classId;
  $('screen-create').dataset.gender = draft.gender;
}

function updateStudioPreview() {
  const cls = CLASS_BY_ID[draft.classId];
  const skin = defaultSkin(draft.classId);
  studio.setCharacter({ classId: draft.classId, gender: draft.gender, skin, theme: THEME_BY_ID.steel, wing: WING_BY_ID.none });
  updateCreatePanel();
}

function selectDraftClass(classId) {
  if (!CLASS_BY_ID[classId]) return;
  draft.classId = classId;
  studio.resetYaw();
  updateStudioPreview();
}

function setDraftGender(gender) {
  draft.gender = gender === 'm' ? 'm' : 'f';
  updateStudioPreview();
}

function openCreateScreen() {
  mode = 'create';
  showScreen('create');
  // load saved info into draft if exists? Keep current draft; fill continue card
  const saved = loadProfile();
  const card = $('continue-card');
  if (saved) {
    card.classList.remove('hidden');
    const cls = CLASS_BY_ID[saved.classId];
    $('continue-info').textContent = `${saved.name} · ${className(cls, saved.gender)} · 💰 ${formatNum(saved.gold)} · 클리어 ${saved.stats.clears || 0}회`;
  } else card.classList.add('hidden');
  updateStudioPreview();
}

function startNewGame() {
  const name = ($('input-name').value || '').trim().slice(0, 12) || '전사';
  draft.name = name;
  profile = createProfile({ name, classId: draft.classId, gender: draft.gender });
  saveProfile(profile);
  enterVillage();
}

function continueGame() {
  const saved = loadProfile();
  if (!saved) { openCreateScreen(); return; }
  profile = saved;
  draft.name = profile.name; draft.classId = profile.classId; draft.gender = profile.gender;
  enterVillage();
}

// ============================================================================
// Input: joystick, camera drag, keyboard
// ============================================================================
function makeJoystick(rootId, knobId) {
  const root = $(rootId), knob = $(knobId);
  const state = { x: 0, y: 0, active: false };
  let activeId = null, cx = 0, cy = 0, radius = 40;
  function update(e) {
    let dx = e.clientX - cx, dy = e.clientY - cy;
    const max = radius;
    const len = Math.hypot(dx, dy) || 1;
    if (len > max) { dx = dx / len * max; dy = dy / len * max; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    state.x = dx / max; state.y = -dy / max; state.active = true;
  }
  root.addEventListener('pointerdown', (e) => {
    if (activeId !== null) return;
    activeId = e.pointerId;
    try { root.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    const r = root.getBoundingClientRect();
    cx = r.left + r.width / 2; cy = r.top + r.height / 2; radius = r.width * 0.34;
    update(e);
    e.preventDefault(); e.stopPropagation();
  });
  root.addEventListener('pointermove', (e) => {
    if (e.pointerId !== activeId) return;
    update(e); e.preventDefault();
  });
  function end(e) {
    if (e.pointerId !== activeId) return;
    activeId = null; state.x = 0; state.y = 0; state.active = false;
    knob.style.transform = 'translate(0px, 0px)';
  }
  root.addEventListener('pointerup', end);
  root.addEventListener('pointercancel', end);
  root.addEventListener('lostpointercapture', end);
  return state;
}
const joyVillage = makeJoystick('v-joy', 'v-joy-knob');
const joyRaid = makeJoystick('r-joy', 'r-joy-knob');

// camera drag on touch layer (right side or anywhere not on a button)
let dragId = null, dragX = 0, dragY = 0;
const touchLayer = $('touch-layer');
touchLayer.addEventListener('pointerdown', (e) => {
  if (dragId !== null) return;
  dragId = e.pointerId; dragX = e.clientX; dragY = e.clientY;
  try { touchLayer.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
});
touchLayer.addEventListener('pointermove', (e) => {
  if (e.pointerId !== dragId) return;
  const dx = e.clientX - dragX, dy = e.clientY - dragY;
  dragX = e.clientX; dragY = e.clientY;
  if (mode === 'village') {
    vs.camYaw -= dx * 0.0055;
    vs.camPitch = Math.max(0.32, Math.min(1.02, vs.camPitch + dy * 0.003));
  } else if (mode === 'raid' && raid) {
    raid.cam.yaw -= dx * 0.005;
    raid.cam.pitch = Math.max(0.42, Math.min(1.05, raid.cam.pitch + dy * 0.003));
  } else if (mode === 'create') {
    studio.addYaw(dx);
  }
});
function endDrag(e) { if (e.pointerId === dragId) dragId = null; }
touchLayer.addEventListener('pointerup', endDrag);
touchLayer.addEventListener('pointercancel', endDrag);
touchLayer.addEventListener('lostpointercapture', endDrag);

// action buttons (pointerdown for instant response)
for (const id of ['btn-attack', 'btn-dodge', 'btn-skill', 'btn-ult', 'btn-pot-hp', 'btn-pot-sta', 'btn-pot-feather']) {
  const el = $(id);
  const map = { 'btn-attack': 'attack', 'btn-dodge': 'dodge', 'btn-skill': 'skill', 'btn-ult': 'ult', 'btn-pot-hp': 'hp_potion', 'btn-pot-sta': 'stamina_potion', 'btn-pot-feather': 'feather' };
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation();
    if (mode !== 'raid' || !raid) return;
    raidInput.pressed[map[id]] = true;
    el.classList.add('pressed');
    setTimeout(() => el.classList.remove('pressed'), 110);
  });
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}

// keyboard (desktop convenience)
const keys = new Set();
window.addEventListener('keydown', (e) => {
  if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
  const k = e.key.toLowerCase();
  keys.add(k);
  if (mode === 'raid' && raid) {
    if (k === 'j') raidInput.pressed.attack = true;
    if (k === 'k' || k === ' ') raidInput.pressed.dodge = true;
    if (k === 'l') raidInput.pressed.skill = true;
    if (k === 'u') raidInput.pressed.ult = true;
    if (k === '1') raidInput.pressed.hp_potion = true;
    if (k === '2') raidInput.pressed.stamina_potion = true;
    if (k === '3') raidInput.pressed.feather = true;
  } else if (mode === 'village') {
    if (k === 'e' && vs.nearest && !currentModal) openModal(vs.nearest.id);
    if (k === 'escape' && currentModal) closeModal();
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
function keyMove() {
  let x = 0, y = 0;
  if (keys.has('a') || keys.has('arrowleft')) x -= 1;
  if (keys.has('d') || keys.has('arrowright')) x += 1;
  if (keys.has('w') || keys.has('arrowup')) y += 1;
  if (keys.has('s') || keys.has('arrowdown')) y -= 1;
  return { x, y };
}

// ============================================================================
// Village update
// ============================================================================
const _vcamTarget = new THREE.Vector3();
function updateVillage(dt, t) {
  if (!vs.char) return;
  const km = keyMove();
  let mx = joyVillage.x + km.x, my = joyVillage.y + km.y;
  const ml = Math.hypot(mx, my); if (ml > 1) { mx /= ml; my /= ml; }
  const moving = (Math.abs(mx) + Math.abs(my) > 0.08) && !currentModal && !$('modal-root').classList.contains('hidden') === false;
  const canMove = $('modal-root').classList.contains('hidden');
  const fwdX = -Math.sin(vs.camYaw), fwdZ = -Math.cos(vs.camYaw);
  const rightX = -fwdZ, rightZ = fwdX;
  const wx = rightX * mx + fwdX * my;
  const wz = rightZ * mx + fwdZ * my;
  if (canMove && Math.hypot(wx, wz) > 0.05) {
    const speed = CLASS_BY_ID[profile.classId].stats.speed * 1.15;
    const nx = vs.x + wx * speed * dt, nz = vs.z + wz * speed * dt;
    const res = village.collide(nx, nz);
    vs.x = res.x; vs.z = res.z;
    vs.rot = Math.atan2(wx, wz);
    vs.char.moving = true; vs.char.moveSpeed = speed;
  } else {
    vs.char.moving = false; vs.char.moveSpeed = 0;
  }
  vs.char.root.position.set(vs.x, 0, vs.z);
  vs.char.root.rotation.y = vs.rot;
  vs.char.update(dt);

  const nearest = village.update(dt, t, { x: vs.x, z: vs.z });
  vs.nearest = canMove ? nearest : null;
  const prompt = $('v-prompt');
  if (vs.nearest) {
    prompt.classList.remove('hidden');
    $('v-prompt-icon').textContent = vs.nearest.icon;
    $('v-prompt-name').textContent = vs.nearest.name;
    const descs = { forge: '무기·방어구 제작/강화', shop: '포션·부활 깃털 구매', wardrobe: '스킨·컬러·날개 변경', dock: '원정 1 · 펜리르 출격' };
    $('v-prompt-desc').textContent = descs[vs.nearest.id] || '';
  } else prompt.classList.add('hidden');

  // camera
  vs.camTarget.x += (vs.x - vs.camTarget.x) * Math.min(1, dt * 7);
  vs.camTarget.z += (vs.z - vs.camTarget.z) * Math.min(1, dt * 7);
  vs.camTarget.y = 1.3;
  const cp = Math.cos(vs.camPitch), sp = Math.sin(vs.camPitch);
  if (camera.view && camera.view.enabled) camera.clearViewOffset();
  camera.fov = 50; camera.updateProjectionMatrix();
  camera.position.set(
    vs.camTarget.x + Math.sin(vs.camYaw) * cp * vs.camDist,
    vs.camTarget.y + sp * vs.camDist + 0.6,
    vs.camTarget.z + Math.cos(vs.camYaw) * cp * vs.camDist,
  );
  camera.lookAt(vs.camTarget.x, vs.camTarget.y + 0.9, vs.camTarget.z);
}

// ============================================================================
// Modals (forge / shop / wardrobe / dock)
// ============================================================================
const MODAL_INFO = {
  forge: { icon: '🔨', title: '대장간', portrait: 'tank', npc: '대장장이 브룬힐드 · 미드가르드 전초기지', dialogue: '“전리품을 가져왔는가? 펜리르의 송곳니와 끊어진 사슬, 어둠의 마정석으로 신화급 장비를 벼려주지. 강화는 +5까지 가능하다!”' },
  shop: { icon: '🧪', title: '잡화상점', portrait: 'mage', npc: '잡화 상인 토르비욘 · 미드가르드 전초기지', dialogue: '“원정길엔 준비가 생명이지. 체력 포션, 스태미나 물약, 부활 깃털—필요한 만큼 챙겨 가게.”' },
  wardrobe: { icon: '👗', title: '옷장', portrait: 'cleric', npc: '재봉사 프레이아 · 미드가르드 전초기지', dialogue: '“어머, 이 영웅님 좀 보세요! 무기 스킨에 갑옷 컬러, 날개와 오라까지—거울에 비친 3D 모습이 바로 바뀐답니다.”' },
  dock: { icon: '⛵', title: '선착장', portrait: 'greatsword', npc: '선장 시그룬 · 비프로스트 항로', dialogue: '“비프로스트는 끊어졌지만 내 배는 아직 하늘을 난다. 아스가르드 성채 폐허—사슬 끊긴 펜리르가 기다린다. 출항할 텐가?”' },
};

let modalToastTimer = null;
function showModalToast(msg) {
  const el = $('modal-toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(modalToastTimer);
  modalToastTimer = setTimeout(() => el.classList.remove('show'), 1800);
}

function openModal(id) {
  currentModal = id;
  const info = MODAL_INFO[id];
  $('modal-root').classList.remove('hidden');
  $('modal-icon').textContent = info.icon;
  $('modal-title').textContent = info.title;
  $('modal-dialogue').textContent = info.dialogue;
  $('modal-npc').textContent = info.npc;
  $('modal-portrait').src = portraitUrl(CLASS_BY_ID[info.portrait].avatar);
  $('modal-portrait').style.display = '';
  $('screen-village').dataset.modal = id;
  renderModal();
}
function closeModal() {
  currentModal = null;
  $('modal-root').classList.add('hidden');
  $('screen-village').dataset.modal = '';
  $('v-prompt').classList.add('hidden');
  if (vs.nearest) vs.nearest = null;
}
$('modal-close').addEventListener('click', closeModal);
$('modal-root').addEventListener('click', (e) => { if (e.target === $('modal-root')) closeModal(); });

function renderModal() {
  if (!currentModal) return;
  const scrollEl = $('modal-body');
  const scrollTop = scrollEl.dataset.renderKey === currentModal ? scrollEl.scrollTop : 0;
  scrollEl.dataset.renderKey = currentModal;
  let html = '';
  if (currentModal === 'forge') html = renderForge();
  else if (currentModal === 'shop') html = renderShop();
  else if (currentModal === 'wardrobe') html = renderWardrobe();
  else if (currentModal === 'dock') html = renderDock();
  scrollEl.innerHTML = html;
  scrollEl.scrollTop = scrollTop;
  updateVillageHud();
}

function playerSidePanel(extra = '') {
  const cls = CLASS_BY_ID[profile.classId];
  return `<div class="modal-side">
    <div class="avatar-frame"><img src="${fullUrl(cls.avatar)}" alt=""/><div class="avatar-glow"></div></div>
    <div class="modal-statbox">
      <div>💼 <b>${profile.name}</b> · ${className(cls, profile.gender)}</div>
      <div>💰 골드 <b>${formatNum(profile.gold)}</b></div>
      <div>🦷 송곳니 <b>${profile.loot.fang}</b> · ⛓️ 사슬 <b>${profile.loot.chain}</b> · 🔮 마정석 <b>${profile.loot.stone}</b></div>
      ${extra}
    </div>
  </div>`;
}

function costHtml(cost) {
  const ok = canAfford(profile, cost);
  return `<div class="item-cost ${ok ? '' : 'lack'}">${costText(cost)}${ok ? '' : ' · 재료/골드 부족'}</div>`;
}

function renderForge() {
  const cls = CLASS_BY_ID[profile.classId];
  const st = profile.weapon;
  const dmgMult = weaponDamageMult(profile);
  const nextCost = enhanceCostForLevel(st.level);
  let weaponRow = '';
  if (!st.crafted) {
    const ok = canAfford(profile, WEAPON_RECIPE);
    weaponRow = `<div class="item-row wide" data-item="weapon">
      <div class="item-icon">⚔️</div>
      <div class="item-info"><div class="item-name">${cls.weapon.crafted} <span class="grade" style="background:#ffd76b22;border:1px solid #ffd76b;color:#ffd76b">직업 전용 · ${cls.weapon.basic}보다 강력</span></div>
      <div class="item-desc">${className(cls, profile.gender)} 전용 무기. 제작 시 공격력 ×${WEAPON_BASE_MULT.toFixed(2)} (+${Math.round(WEAPON_LEVEL_MULT * 100)}%/강화).</div>${costHtml(WEAPON_RECIPE)}</div>
      <button class="btn-gold" data-act="craft-weapon" ${ok ? '' : 'disabled'}>제작</button></div>`;
  } else {
    const pips = `<span class="lv-pips">${Array.from({ length: MAX_ENHANCE }, (_, i) => `<i class="${i < st.level ? 'on' : ''}"></i>`).join('')}</span>`;
    weaponRow = `<div class="item-row wide" data-item="weapon">
      <div class="item-icon">⚔️</div>
      <div class="item-info"><div class="item-name">${cls.weapon.crafted} <b style="color:#ffd76b">+${st.level}</b>${pips}</div>
      <div class="item-desc">현재 공격력 배율 ×${dmgMult.toFixed(2)} · ${st.level >= MAX_ENHANCE ? '최대 강화 완료!' : `다음 강화: 공격력 +${Math.round(WEAPON_LEVEL_MULT * 100)}% (×${(dmgMult + WEAPON_LEVEL_MULT).toFixed(2)})`}</div>
      ${nextCost ? costHtml(nextCost) : ''}</div>
      ${nextCost ? `<button class="btn-gold" data-act="enhance-weapon" ${canAfford(profile, nextCost) ? '' : 'disabled'}>강화 +${st.level + 1}</button>` : '<span class="tag">MAX +5</span>'}</div>`;
  }
  let armorRows = '';
  for (const a of ARMORS) {
    const ast = profile.armors[a.id];
    if (!ast.crafted) {
      armorRows += `<div class="item-row wide" data-item="armor-${a.id}">
        <div class="item-icon">${a.icon}</div>
        <div class="item-info"><div class="item-name">${a.name} <span class="grade" style="background:#8fe9ff22;border:1px solid #7fd8ff;color:#9fe8ff">공용 방어구</span></div>
        <div class="item-desc">${a.desc} · 피해 감소 +${Math.round(a.defBase * 100)}% (+${Math.round(a.defPerLv * 100)}%/강화)</div>${costHtml(a.recipe)}</div>
        <button class="btn-cyan" data-act="craft-armor" data-id="${a.id}" ${canAfford(profile, a.recipe) ? '' : 'disabled'}>제작</button></div>`;
    } else {
      const nc = enhanceCostForLevel(ast.level);
      const pips = `<span class="lv-pips">${Array.from({ length: MAX_ENHANCE }, (_, i) => `<i class="${i < ast.level ? 'on' : ''}"></i>`).join('')}</span>`;
      const cur = a.defBase + a.defPerLv * ast.level;
      armorRows += `<div class="item-row wide" data-item="armor-${a.id}">
        <div class="item-icon">${a.icon}</div>
        <div class="item-info"><div class="item-name">${a.name} <b style="color:#7fd8ff">+${ast.level}</b>${pips}</div>
        <div class="item-desc">피해 감소 +${Math.round(cur * 100)}%${nc ? ` → 강화 시 +${Math.round((cur + a.defPerLv) * 100)}%` : ' · 최대 강화 완료!'}</div>${nc ? costHtml(nc) : ''}</div>
        ${nc ? `<button class="btn-cyan" data-act="enhance-armor" data-id="${a.id}" ${canAfford(profile, nc) ? '' : 'disabled'}>강화 +${ast.level + 1}</button>` : '<span class="tag">MAX +5</span>'}</div>`;
    }
  }
  const cs = combatStats(profile);
  const side = playerSidePanel(`<div>⚔️ 공격력 배율 <b>×${dmgMult.toFixed(2)}</b></div><div>🛡️ 피해 감소 <b>${Math.round(cs.defense * 100)}%</b> (직업 ${Math.round(cls.stats.defense * 100)}% + 방어구 ${Math.round(armorDefense(profile) * 100)}%)</div>`);
  return `${side}<div class="modal-main">
    <div class="section-title">🗡️ ${className(cls, profile.gender)} 전용 무기 <small>직업마다 고유 외형·공격</small></div>${weaponRow}
    <div class="section-title">🛡️ 공용 방어구 <small>모든 직업 공용 · 3종 세트</small></div>${armorRows}
  </div>`;
}

function renderShop() {
  let rows = '';
  for (const it of SHOP_ITEMS) {
    const owned = profile.potions[it.id] || 0;
    const canBuy = profile.gold >= it.price && owned < it.max;
    rows += `<div class="item-row wide" data-item="${it.id}">
      <div class="item-icon">${it.icon}</div>
      <div class="item-info"><div class="item-name">${it.name} <span class="tag">보유 ${owned} / ${it.max}</span></div>
      <div class="item-desc">${it.desc}</div>
      <div class="item-cost ${profile.gold >= it.price ? '' : 'lack'}">💰 ${it.price} 골드</div></div>
      <button class="btn-cyan" data-act="buy" data-id="${it.id}" ${canBuy ? '' : 'disabled'}>${owned >= it.max ? '최대 보유' : '구매'}</button></div>`;
  }
  return `${playerSidePanel('<div class="dim">전투 중 HUD 우측 하단 버튼으로 사용합니다.</div>')}<div class="modal-main">
    <div class="section-title">🧪 원정 준비물 <small>전투 중 HUD 버튼으로 즉시 사용</small></div>${rows}
  </div>`;
}

function renderWardrobe() {
  const cls = CLASS_BY_ID[profile.classId];
  const eq = profile.equipped;
  const skins = skinsFor(profile.classId);
  let skinChips = '';
  for (const s of skins) {
    const g = GRADES[s.grade];
    skinChips += `<button class="chip ${eq.skinId === s.id ? 'active' : ''}" data-act="equip-skin" data-id="${s.id}"><span class="dot" style="background:#${s.main.toString(16).padStart(6, '0')};box-shadow:0 0 8px #${s.glow.toString(16).padStart(6, '0')}"></span>${s.name} <span style="color:${g.color};font-size:.68rem">${g.label}</span></button>`;
  }
  let themeChips = '';
  for (const t of ARMOR_THEMES) {
    const g = GRADES[t.grade];
    themeChips += `<button class="chip ${eq.themeId === t.id ? 'active' : ''}" data-act="equip-theme" data-id="${t.id}"><span class="dot" style="background:#${t.color.toString(16).padStart(6, '0')}"></span>${t.name} <span style="color:${g.color};font-size:.68rem">${g.label}</span></button>`;
  }
  let wingChips = '';
  for (const w of WINGS) {
    const g = GRADES[w.grade];
    const dot = w.kind === 'none' ? 'background:transparent' : `background:linear-gradient(135deg,#${w.primary.toString(16).padStart(6, '0')},#${w.secondary.toString(16).padStart(6, '0')})`;
    wingChips += `<button class="chip ${eq.wingId === w.id ? 'active' : ''}" data-act="equip-wing" data-id="${w.id}"><span class="dot" style="${dot}"></span>${w.name} <span style="color:${g.color};font-size:.68rem">${g.label}</span></button>`;
  }
  const curSkin = SKIN_BY_ID[eq.skinId], curTheme = THEME_BY_ID[eq.themeId], curWing = WING_BY_ID[eq.wingId];
  const side = `<div class="modal-side">
    <div class="avatar-frame" style="border-color:#${curTheme.color.toString(16).padStart(6, '0')};box-shadow:0 0 22px #${curTheme.color.toString(16).padStart(6, '0')}66"><img src="${fullUrl(cls.avatar)}" alt=""/><div class="avatar-glow"></div></div>
    <div class="modal-statbox">
      <div>현재 외형 <b>${profile.name}</b></div>
      <div>⚔️ 무기 스킨: <b>${curSkin.name}</b></div>
      <div>🎨 갑옷 테마: <b>${curTheme.name}</b></div>
      <div>👼 날개/오라: <b>${curWing.name}</b></div>
      <div class="dim">선택 즉시 마을·전투 3D 캐릭터에 반영됩니다.</div>
    </div>
  </div>`;
  return `${side}<div class="modal-main">
    <div class="section-title">⚔️ 무기 스킨 <small>${className(cls, profile.gender)} 전용 5종</small></div>
    <div class="chip-row">${skinChips}</div>
    <div class="section-title">🎨 갑옷 컬러 테마 <small>전 직업 공용 6종</small></div>
    <div class="chip-row">${themeChips}</div>
    <div class="section-title">👼 날개 · 오라 <small>전 직업 공용 8종</small></div>
    <div class="chip-row">${wingChips}</div>
    <div class="item-desc" style="margin-top:.3rem">💡 무기 스킨은 검신·마법진·화살 색과 슬래시 이펙트 색까지 함께 바뀝니다.</div>
  </div>`;
}

function renderDock() {
  const dock = uiState.dock;
  const partyMode = dock.partyMode;
  const members = partyMode === 'party' ? buildPartyMembers(profile.classId, dock.code, 4) : [];
  const playerCls = CLASS_BY_ID[profile.classId];
  let slots = `<div class="party-slot me"><img src="${clsPortrait(profile.classId)}" alt=""/><div class="ps-name">${profile.name} (나)</div><div class="ps-role">${className(playerCls, profile.gender)} · Lv.${profile.weapon.level} 무기</div></div>`;
  if (partyMode === 'party') {
    for (const m of members) {
      const mc = CLASS_BY_ID[m.classId];
      slots += `<div class="party-slot ai"><img src="${clsPortrait(m.classId)}" alt=""/><div class="ps-name">${m.name}</div><div class="ps-role">${mc.names[m.gender]} · ${m.role}</div></div>`;
    }
  } else {
    for (let i = 0; i < 3; i++) slots += `<div class="party-slot"><div style="height:2.8rem;line-height:2.8rem;color:#556">—</div><div class="ps-name dim">빈 자리</div><div class="ps-role dim">솔로 원정</div></div>`;
  }
  const codeRow = partyMode === 'party' ? `
    <div class="section-title">🔑 파티 코드 <small>코드로 친구 합류 시뮬레이션 (서버 없이 로컬 구성)</small></div>
    <div class="party-code-row">
      <span class="code-box" id="dock-code">${dock.code}</span>
      <button class="btn-ghost" data-act="dock-new-code">🎲 새 코드 발급</button>
      <input class="code-input" id="dock-code-input" maxlength="6" placeholder="코드 입력" />
      <button class="btn-cyan" data-act="dock-join-code">합류</button>
    </div>` : '';
  return `<div class="modal-side">
      <div class="avatar-frame"><img src="${fullUrl(playerCls.avatar)}" alt=""/><div class="avatar-glow"></div></div>
      <div class="modal-statbox">
        <div>⚔️ 공격력 <b>×${weaponDamageMult(profile).toFixed(2)}</b> · 🛡️ 피해 감소 <b>${Math.round(totalDefense(profile) * 100)}%</b></div>
        <div>🧪 체력 포션 <b>${profile.potions.hp_potion}</b> · 스태미나 <b>${profile.potions.stamina_potion}</b> · 깃털 <b>${profile.potions.feather}</b></div>
        <div>🏆 토벌 기록 <b>${profile.stats.clears || 0}회</b>${profile.stats.bestTime ? ` · 최단 ${Math.floor(profile.stats.bestTime / 60)}:${String(Math.floor(profile.stats.bestTime % 60)).padStart(2, '0')}` : ''}</div>
      </div>
    </div>
    <div class="modal-main">
      <div class="section-title">🗺️ 원정 선택</div>
      <div class="raid-choice">
        <button class="choice-card active" data-act="dock-raid" data-id="exp1"><div class="ch-title">원정 1 · 아스가르드 성채 폐허</div><div class="ch-sub">사슬 끊긴 펜리르 (Fenrir, Unbound) · 부위 파괴 3곳 · 광폭화</div></button>
        <button class="choice-card" disabled style="opacity:.5"><div class="ch-title">원정 2 · 미드가르드 설원</div><div class="ch-sub">준비 중 — 다음 업데이트에서 개방</div></button>
      </div>
      <div class="boss-card">
        <div class="bc-icon">🐺</div>
        <div><div class="bc-name">사슬 끊긴 펜리르 <span class="dim" style="font-size:.78rem">— Fenrir, Unbound</span></div>
        <div class="bc-sub">체력 ${formatNum(B.BOSS_HP)} · 부위: 🦷 송곳니 / 🛡️ 사슬 갑옷 / ⛓️ 앞발 사슬 · 그로기 게이지 · 50% 이하 광폭화 (사냥감 표식 추가)<br/>클리어 보상: 골드 + 펜리르의 송곳니 · 끊어진 사슬 · 어둠의 마정석</div></div>
      </div>
      <div class="section-title">🤝 파티 구성</div>
      <div class="raid-choice">
        <button class="choice-card ${partyMode === 'party' ? 'active' : ''}" data-act="dock-mode" data-id="party"><div class="ch-title">👥 4인 AI 파티 (추천)</div><div class="ch-sub">나 + AI 동료 3인 — 탱커·딜러·힐러가 장판을 피하고 쓰러진 아군을 부활시킵니다.</div></button>
        <button class="choice-card ${partyMode === 'solo' ? 'active' : ''}" data-act="dock-mode" data-id="solo"><div class="ch-title">🗡️ 솔로 원정</div><div class="ch-sub">혼자 도전 — 난이도 최상, 모든 패턴을 직접 회피해야 합니다.</div></button>
      </div>
      <div class="party-slots">${slots}</div>
      ${codeRow}
      <button class="btn-primary btn-launch" data-act="dock-launch" id="btn-launch">⚔️ 3D 레이드 출격${partyMode === 'party' ? ` — 4인 파티` : ' — 솔로'}</button>
    </div>`;
}

// modal click delegation
$('modal-body').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-act]');
  if (!btn || btn.disabled) return;
  const act = btn.dataset.act;
  let res = null;
  if (act === 'craft-weapon') res = craftWeapon(profile);
  else if (act === 'enhance-weapon') res = enhanceWeapon(profile);
  else if (act === 'craft-armor') res = craftArmor(profile, btn.dataset.id);
  else if (act === 'enhance-armor') res = enhanceArmor(profile, btn.dataset.id);
  else if (act === 'buy') res = buyItem(profile, btn.dataset.id);
  else if (act === 'equip-skin') res = equipSkin(profile, btn.dataset.id);
  else if (act === 'equip-theme') res = equipTheme(profile, btn.dataset.id);
  else if (act === 'equip-wing') res = equipWing(profile, btn.dataset.id);
  else if (act === 'dock-mode') { uiState.dock.partyMode = btn.dataset.id; renderModal(); return; }
  else if (act === 'dock-new-code') { uiState.dock.code = makePartyCode(); renderModal(); showModalToast(`새 파티 코드 발급: ${uiState.dock.code}`); return; }
  else if (act === 'dock-join-code') {
    const inp = $('dock-code-input');
    const code = (inp?.value || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{4,6}$/.test(code)) { showModalToast('4~6자리 파티 코드를 입력해 주세요. (예: NOR123)'); return; }
    uiState.dock.code = code.padEnd(6, 'X').slice(0, 6);
    renderModal();
    showModalToast(`파티 코드 ${uiState.dock.code} 합류 완료! AI 동료 구성이 갱신되었습니다.`);
    return;
  } else if (act === 'dock-launch') {
    startRaid(uiState.dock.partyMode === 'party' ? 4 : 1, uiState.dock.code);
    return;
  }
  if (res) {
    showModalToast(res.msg);
    if (res.ok || !res.msg) {
      saveProfile(profile);
      if (['equip-skin', 'equip-theme', 'equip-wing'].includes(act)) refreshVillageLook();
      renderModal();
    }
  }
});
// Enter key in dock code input
$('modal-body').addEventListener('keydown', (e) => {
  if (e.target && e.target.id === 'dock-code-input' && e.key === 'Enter') {
    const btn = document.querySelector('[data-act="dock-join-code"]');
    btn?.click();
  }
});

// ============================================================================
// Misc bindings
// ============================================================================
document.querySelectorAll('#gender-seg .seg-btn').forEach((b) => b.addEventListener('click', () => setDraftGender(b.dataset.gender)));
$('input-name').addEventListener('input', (e) => { draft.name = e.target.value; });
$('btn-start').addEventListener('click', startNewGame);
$('btn-continue').addEventListener('click', continueGame);
$('btn-interact').addEventListener('click', () => { if (vs.nearest && !currentModal) openModal(vs.nearest.id); });
$('btn-return-village').addEventListener('click', () => {
  $('result-root').classList.add('hidden');
  raid = null; raidHud = null;
  enterVillage();
});
$('btn-v-char').addEventListener('click', () => {
  if (currentModal) return;
  openCreateScreen();
});
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && currentModal) closeModal();
});

// ============================================================================
// Main loop
// ============================================================================
let lastT = performance.now() / 1000;
let elapsedT = 0;

function frame(nowMs) {
  requestAnimationFrame(frame);
  const now = nowMs / 1000;
  let dt = Math.min(0.05, Math.max(0.001, now - lastT));
  lastT = now;
  elapsedT += dt;

  if (mode === 'create') {
    studio.applyCamera(camera);
    studio.update(dt, elapsedT);
    renderer.render(studio.scene, camera);
  } else if (mode === 'village') {
    if (!$('modal-root').classList.contains('hidden')) {
      // freeze movement input but keep ambient animation
      joyVillage.x = 0; joyVillage.y = 0;
    }
    updateVillage(dt, elapsedT);
    renderer.render(village.scene, camera);
  } else if (mode === 'raid') {
    if (raid) {
      raidInput.moveX = joyRaid.x; raidInput.moveY = joyRaid.y;
      if (!$('result-root').classList.contains('hidden')) { raidInput.moveX = 0; raidInput.moveY = 0; }
      raid.update(dt, raidInput);
      if (camera.view && camera.view.enabled) camera.clearViewOffset();
      raid.applyCamera(camera, dt);
      updateRaidHud();
      renderer.render(raid.scene, camera);
    }
  }
}

// ============================================================================
// Boot
// ============================================================================
function preload() {
  const imgs = [];
  for (const c of CLASSES) imgs.push(portraitUrl(c.avatar), fullUrl(c.avatar));
  return Promise.all(imgs.map((src) => new Promise((resolve) => { const im = new Image(); im.onload = () => resolve(); im.onerror = () => resolve(); im.src = src; })));
}

async function boot() {
  const fill = $('loading-fill');
  fill.style.width = '30%';
  await preload();
  fill.style.width = '75%';
  buildClassGrid();
  draft.gender = 'f'; draft.classId = 'greatsword';
  updateStudioPreview();
  const saved = loadProfile();
  if (saved) { /* keep draft default so new game isn't accidental; continue card is shown */ }
  openCreateScreen();
  fill.style.width = '100%';
  $('loading-text').textContent = '전설의 무대가 열린다…';
  setTimeout(() => $('loading').classList.add('done'), 220);
  requestAnimationFrame(frame);
}

// E2E / debug API
window.__ER = {
  get mode() { return mode; },
  get profile() { return profile; },
  get raid() { return raid; },
  get village() { return { x: vs.x, z: vs.z, rot: vs.rot, camYaw: vs.camYaw, nearest: vs.nearest?.id || null, char: vs.char?.getDebug() }; },
  get modal() { return currentModal; },
  get dock() { return uiState.dock; },
  get studioChar() { return studio.char?.getDebug(); },
  setJoystick(side, x, y) { if (side === 'raid') { joyRaid.x = x; joyRaid.y = y; } else { joyVillage.x = x; joyVillage.y = y; } },
  press(action) { if (mode === 'raid') raidInput.pressed[action] = true; },
  debug() {
    return {
      version: APP_VERSION, mode, modal: currentModal, dock: { ...uiState.dock, members: buildPartyMembers(profile?.classId, uiState.dock.code, uiState.dock.partyMode === 'party' ? 4 : 1).map((m) => m.name) },
      draft: { ...draft }, profile: profile ? JSON.parse(JSON.stringify(profile)) : null,
      village: { x: +vs.x.toFixed(3), z: +vs.z.toFixed(3), rot: +vs.rot.toFixed(3), camYaw: +vs.camYaw.toFixed(3), nearest: vs.nearest?.id || null, char: vs.char?.getDebug() },
      studioChar: studio.char?.getDebug(),
      raid: raid ? raid.getDebug() : null,
      screen: ['create', 'village', 'raid'].find((s) => $(`screen-${s}`).classList.contains('active')),
      webgl: renderer.capabilities.isWebGL2 ? 'webgl2' : 'webgl1',
      renderInfo: { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles },
    };
  },
};

boot().catch((err) => {
  console.error('[EclipseRaid] boot failed', err);
  $('loading-text').textContent = `로딩 실패: ${err?.message || err}`;
});
