// ⚔️ Eclipse Raid — ASGARD (2D quarter-view) main app: canvas 2D loop, screens, HUD, input, flow
import './style.css';
import {
  CLASSES, CLASS_BY_ID, APP_VERSION, APP_TITLE, STAGE_NAME, BOSS_NAME, BOSS_EPITHET,
  WEAPON_SKINS, skinsFor, defaultSkin, SKIN_BY_ID, ARMOR_THEMES, THEME_BY_ID, WINGS, WING_BY_ID, GRADES,
  ARMORS, SHOP_ITEMS, WEAPON_RECIPE, ENHANCE_COSTS, MAX_ENHANCE, WEAPON_BASE_MULT, WEAPON_LEVEL_MULT,
  BALANCE as B, buildPartyMembers, makePartyCode, formatNum, className,
} from './game/data.js';
import {
  loadProfile, saveProfile, createProfile, combatStats, totalDefense, weaponDamageMult,
  armorDefense, canAfford, costText, buyItem, craftWeapon, enhanceWeapon, enhanceCostForLevel, craftArmor, enhanceArmor,
  equipSkin, equipTheme, equipWing, computeRaidRewards, applyRaidRewards, getEquippedLook,
} from './game/state.js';
import { loadAllSprites, SPRITES, portraitUrl, drawChar } from './game/sprites.js';
import { radialGlow, contactShadow, clamp, lerp, outlinedText } from './game/fx.js';
import { VillageScene, HOTSPOTS } from './game/village2d.js';
import { RaidBattle2D, ISO } from './game/raid2d.js';

const $ = (id) => document.getElementById(id);

// ============================================================================
// Canvas & view
// ============================================================================
const canvas = $('stage');
const ctx = canvas.getContext('2d', { alpha: false });
let viewW = window.innerWidth, viewH = window.innerHeight, DPR = 1;

function onResize() {
  viewW = window.innerWidth; viewH = window.innerHeight;
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.max(1, Math.round(viewW * DPR));
  canvas.height = Math.max(1, Math.round(viewH * DPR));
  canvas.style.width = viewW + 'px';
  canvas.style.height = viewH + 'px';
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
}
window.addEventListener('resize', onResize);
window.addEventListener('orientationchange', () => setTimeout(onResize, 120));
onResize();

// ============================================================================
// Global state
// ============================================================================
let mode = 'create'; // 'create' | 'village' | 'raid'
let profile = loadProfile();
let currentModal = null;
const draft = { name: '울프하트', classId: 'greatsword', gender: 'f' };
const uiState = { dock: { partyMode: 'party', code: makePartyCode() } };
const village = new VillageScene();
let raid = null;
let raidHud = null;
const raidInput = { moveX: 0, moveY: 0, pressed: {} };
const keys = { left: false, right: false, up: false, down: false };

// ============================================================================
// Studio scene (character creation canvas preview)
// ============================================================================
const studio = {
  t: 0, animT: 0, classId: 'greatsword',
  setClass(id) { this.classId = id; this.animT = 0; },
  update(dt) { this.t += dt; this.animT += dt; },
  draw(c) {
    const w = viewW, h = viewH, t = this.t;
    const portrait = h > w * 1.05;
    // deep Asgard night backdrop
    const bg = c.createRadialGradient(w * (portrait ? 0.5 : 0.53), h * (portrait ? 0.34 : 0.45), 20, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
    bg.addColorStop(0, '#2a3768');
    bg.addColorStop(0.42, '#131a3a');
    bg.addColorStop(1, '#05070f');
    c.fillStyle = bg; c.fillRect(0, 0, w, h);
    // distant citadel silhouette + moon
    const moonX = portrait ? w * 0.78 : w * 0.66, moonY = portrait ? h * 0.2 : h * 0.22, moonR = Math.min(w, h) * (portrait ? 0.09 : 0.11);
    radialGlow(c, moonX, moonY, moonR * 3.4, 'rgba(255,110,80,0.4)', 0.8);
    c.save();
    c.fillStyle = '#ff8a6a'; c.beginPath(); c.arc(moonX, moonY, moonR, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(40,20,40,0.55)'; c.beginPath(); c.arc(moonX - moonR * 0.25, moonY - moonR * 0.1, moonR * 0.9, 0, Math.PI * 2); c.fill();
    c.restore();
    // drifting motes
    c.save(); c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 46; i++) {
      const ph = i * 37.7;
      const x = ((i * 173.3 + t * (8 + (i % 5) * 3)) % (w + 40)) - 20;
      const y = (h * 0.9 - ((t * (14 + (i % 7) * 6) + i * 97.1) % (h * 0.85)));
      const a = 0.18 + 0.3 * Math.sin(t * 2 + ph);
      c.globalAlpha = Math.max(0, a); c.fillStyle = i % 4 === 0 ? '#ffcf8a' : '#9fd0ff';
      c.beginPath(); c.arc(x, y, 1 + (i % 3), 0, Math.PI * 2); c.fill();
    }
    c.restore();

    // focal position
    const cx = w * (portrait ? 0.5 : 0.53);
    const footY = h * (portrait ? 0.505 : 0.86);
    const scale = portrait ? Math.min(w / 400, h / 880) * 1.02 : Math.min(w / 1280, h / 720) * 1.02;
    // rune pedestal
    const pr = 130 * scale;
    radialGlow(c, cx, footY - 10 * scale, pr * 1.7, 'rgba(110,160,255,0.5)', 0.55);
    for (const [k, col] of [[1.0, 'rgba(150,214,255,0.85)'], [0.74, 'rgba(255,214,120,0.7)']]) {
      c.save(); c.strokeStyle = col; c.lineWidth = 2.4 * scale;
      c.beginPath(); c.ellipse(cx, footY + 4 * scale, pr * k, pr * k * 0.34, 0, 0, Math.PI * 2); c.stroke();
      c.fillStyle = k === 1 ? 'rgba(50,70,140,0.35)' : 'rgba(60,50,110,0.3)'; c.fill();
      c.restore();
    }
    // rotating rune ticks on the ring
    c.save(); c.translate(cx, footY + 4 * scale); c.scale(1, 0.34); c.rotate(t * 0.35);
    c.strokeStyle = 'rgba(190,235,255,0.7)'; c.lineWidth = 3 * scale;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      c.beginPath(); c.moveTo(Math.cos(a) * pr * 0.8, Math.sin(a) * pr * 0.8); c.lineTo(Math.cos(a) * pr * 0.94, Math.sin(a) * pr * 0.94); c.stroke();
    }
    c.restore();

    // animated preview: idle -> walk cycle -> attack -> idle
    const cycle = 3.4;
    const at = this.animT % cycle;
    let frame = 0, bob = 0, flip = false, tilt = 0;
    if (at > 1.5 && at <= 2.5) {
      const wf = Math.floor((at - 1.5) * 8) % 4;
      frame = [1, 2, 1, 2][wf];
      bob = [0, -4, 0, -2][wf] * scale;
    } else if (at > 2.5 && at <= 3.05) {
      frame = 3; tilt = Math.sin((at - 2.5) / 0.55 * Math.PI) * 0.1;
    } else {
      bob = Math.sin(t * 2.2) * 1.6 * scale;
    }
    const sp = Math.max(scale, 0.4);
    // shadow
    contactShadow(c, cx + 6 * sp, footY + 4 * sp, 66 * sp * (1 - bob / 240), 20 * sp, 0.5);
    // soft rim light behind
    radialGlow(c, cx, footY - 105 * sp, 160 * sp, 'rgba(120,170,255,0.35)', 0.6);

    const pxPerCell = 280 * (sp * 1.18);
    // draw in pixel space scaled from sprite cell
    c.save();
    c.translate(cx, footY + bob);
    if (tilt) c.rotate(tilt);
    drawChar(c, this.classId, frame, 0, 0, sp * 1.18, { flip });
    c.restore();
    void pxPerCell;

    // ground reflection glow on the pedestal
    c.save(); c.globalCompositeOperation = 'lighter';
    const rgl = c.createRadialGradient(cx, footY + 6 * scale, 4, cx, footY + 6 * scale, pr * 1.1);
    rgl.addColorStop(0, 'rgba(140,196,255,0.36)'); rgl.addColorStop(1, 'rgba(120,160,255,0)');
    c.fillStyle = rgl; c.beginPath(); c.ellipse(cx, footY + 6 * scale, pr * 1.1, pr * 0.38, 0, 0, Math.PI * 2); c.fill();
    c.restore();
  },
};

// ============================================================================
// Screens & creation UI
// ============================================================================
function showScreen(name) {
  for (const s of ['create', 'village', 'raid']) {
    const el = $(`screen-${s}`);
    if (el) el.classList.toggle('active', s === name);
  }
}

function buildClassGrid() {
  const grid = $('class-grid');
  grid.innerHTML = CLASSES.map((c) => `
    <button type="button" class="class-card ${c.id === draft.classId ? 'active' : ''}" data-class="${c.id}" data-testid="class-${c.id}">
      <img src="${portraitUrl(c.avatar, 'portrait')}" alt="" />
      <span class="cc-txt"><span class="cc-name">${c.names[draft.gender] || c.names.f}</span><span class="cc-role">${c.role}</span></span>
      <span class="cc-diff">${'★'.repeat(c.difficulty)}</span>
    </button>`).join('');
}
function refreshClassNames() {
  document.querySelectorAll('#class-grid .class-card').forEach((b) => {
    const c = CLASS_BY_ID[b.dataset.class];
    b.querySelector('.cc-name').textContent = c.names[draft.gender] || c.names.f;
  });
}
function updateCreatePanel() {
  const cls = CLASS_BY_ID[draft.classId];
  $('avatar-img').src = portraitUrl(cls.avatar);
  $('avatar-name').textContent = `${draft.name || '전사'} · ${className(cls, draft.gender)}`;
  $('avatar-role').textContent = `${cls.role} · 난이도 ${'★'.repeat(cls.difficulty)}`;
  $('avatar-desc').textContent = cls.desc;
  const s = cls.stats;
  const bars = [
    ['체력', s.hp / 2400], ['이동', s.speed / 5.5], ['치명', s.crit / 0.3], ['방어', s.defense / 0.25],
    ['공격', cls.combo[0].damage / 150], ['스태미나', s.staminaRegen / 28],
  ];
  $('avatar-stats').innerHTML = bars.map(([k, v]) => `<div class="st"><b>${k}</b><span class="bar"><i style="width:${Math.round(clamp(v, 0.08, 1) * 100)}%"></i></span></div>`).join('');
  $('avatar-weapon').textContent = `🗡️ ${cls.weapon.basic} → 🔨 제작: ${cls.weapon.crafted}`;
  // continue card
  const saved = loadProfile();
  const cc = $('continue-card');
  if (saved) {
    cc.classList.remove('hidden');
    const scls = CLASS_BY_ID[saved.classId];
    $('continue-info').textContent = `${saved.name} · ${className(scls, saved.gender)} · 💰 ${formatNum(saved.gold)} · 토벌 ${saved.stats.clears || 0}회`;
  } else cc.classList.add('hidden');
}
function selectDraftClass(id) {
  if (!CLASS_BY_ID[id]) return;
  draft.classId = id;
  document.querySelectorAll('#class-grid .class-card').forEach((b) => b.classList.toggle('active', b.dataset.class === id));
  studio.setClass(id);
  updateCreatePanel();
}
function setDraftGender(g) {
  draft.gender = g === 'm' ? 'm' : 'f';
  document.querySelectorAll('#gender-seg .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.gender === draft.gender));
  refreshClassNames();
  updateCreatePanel();
}
function openCreateScreen() {
  mode = 'create';
  showScreen('create');
  $('modal-root').classList.add('hidden'); currentModal = null;
  $('result-root').classList.add('hidden');
  buildClassGrid();
  studio.setClass(draft.classId);
  updateCreatePanel();
}
function startNewGame() {
  draft.name = ($('input-name').value || '').trim() || '전사';
  profile = createProfile({ name: draft.name, classId: draft.classId, gender: draft.gender });
  saveProfile(profile);
  enterVillage();
}
function continueGame() {
  const saved = loadProfile();
  if (!saved) return;
  profile = saved;
  enterVillage();
}

// ============================================================================
// Village flow
// ============================================================================
function enterVillage() {
  mode = 'village';
  currentModal = null;
  $('modal-root').classList.add('hidden');
  $('result-root').classList.add('hidden');
  $('v-prompt').classList.add('hidden');
  showScreen('village');
  village._camInit = false;
  village.tapTarget = null;
  updateVillageHud();
}
function updateVillageHud() {
  if (!profile) return;
  const cls = CLASS_BY_ID[profile.classId];
  $('v-portrait').src = portraitUrl(cls.avatar, 'portrait');
  $('v-name').textContent = profile.name;
  $('v-class').textContent = className(cls, profile.gender);
  $('v-gold').textContent = formatNum(profile.gold);
  $('v-fang').textContent = profile.loot.fang;
  $('v-chain').textContent = profile.loot.chain;
  $('v-stone').textContent = profile.loot.stone;
  $('v-weapon-lev').textContent = profile.weapon.crafted ? `${cls.weapon.crafted} +${profile.weapon.level}` : `${cls.weapon.basic} (미제작)`;
  const armorLv = ARMORS.map((a) => (profile.armors[a.id].crafted ? a.icon + '+' + profile.armors[a.id].level : a.icon + '—')).join(' ');
  $('v-armor-lev').textContent = armorLv;
  $('v-potions').textContent = `체력 ${profile.potions.hp_potion} · 스태 ${profile.potions.stamina_potion} · 깃털 ${profile.potions.feather}`;
}
function updateVillagePrompt() {
  const el = $('v-prompt');
  if (mode !== 'village' || currentModal || !village.nearest) { el.classList.add('hidden'); return; }
  const h = village.nearest;
  $('v-prompt-icon').textContent = h.icon;
  $('v-prompt-name').textContent = h.name;
  $('v-prompt-desc').textContent = h.desc;
  el.classList.remove('hidden');
}

// ============================================================================
// Modals (대장간 / 잡화상점 / 옷장 / 차원문)
// ============================================================================
const MODAL_INFO = {
  forge: { icon: '🔨', title: '대장간', portrait: 'tank', npc: '대장장이 브룬힐드 · 미드가르드 광장', dialogue: '“전리품을 가져왔는가? 펜리르의 송곳니와 끊어진 사슬, 어둠의 마정석으로 신화급 장비를 벼려주지. 강화는 +5까지 가능하다!”' },
  shop: { icon: '🧪', title: '잡화상점', portrait: 'mage', npc: '잡화 상인 토르비욘 · 미드가르드 광장', dialogue: '“원정길엔 준비가 생명이지. 체력 포션, 스태미나 물약, 부활 깃털—필요한 만큼 챙겨 가게.”' },
  wardrobe: { icon: '👗', title: '옷장', portrait: 'cleric', npc: '재봉사 프레이아 · 미드가르드 광장', dialogue: '“어머, 이 영웅님 좀 보세요! 무기 스킨에 갑옷 컬러, 날개와 오라까지—마을과 전투 모습이 바로 바뀐답니다.”' },
  portal: { icon: '🌀', title: '차원문', portrait: 'greatsword', npc: '차원문 수호자 · 아스가르드 행', dialogue: '“이 푸른 룬 고리가 아스가르드 성채 폐허로 통한다. 사슬 끊긴 펜리르가 기다린다—4인 파티를 꾸려 출격할 텐가?”' },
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
  if (!MODAL_INFO[id]) return;
  currentModal = id;
  const info = MODAL_INFO[id];
  $('modal-root').classList.remove('hidden');
  $('modal-icon').textContent = info.icon;
  $('modal-title').textContent = info.title;
  $('modal-dialogue').textContent = info.dialogue;
  $('modal-npc').textContent = info.npc;
  $('modal-portrait').src = portraitUrl(CLASS_BY_ID[info.portrait].avatar, 'portrait');
  $('modal-portrait').style.display = '';
  renderModal();
}
function closeModal() {
  currentModal = null;
  $('modal-root').classList.add('hidden');
  $('v-prompt').classList.add('hidden');
}
function renderModal() {
  if (!currentModal) return;
  const scrollEl = $('modal-body');
  const scrollTop = scrollEl.dataset.renderKey === currentModal ? scrollEl.scrollTop : 0;
  scrollEl.dataset.renderKey = currentModal;
  let html = '';
  if (currentModal === 'forge') html = renderForge();
  else if (currentModal === 'shop') html = renderShop();
  else if (currentModal === 'wardrobe') html = renderWardrobe();
  else if (currentModal === 'portal') html = renderPortal();
  scrollEl.innerHTML = html;
  scrollEl.scrollTop = scrollTop;
  updateVillageHud();
}
function playerSidePanel(extra = '') {
  const cls = CLASS_BY_ID[profile.classId];
  return `<div class="modal-side">
    <div class="avatar-frame"><img src="${portraitUrl(cls.avatar)}" alt=""/><div class="avatar-glow"></div></div>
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
    <div class="avatar-frame" style="border-color:#${curTheme.color.toString(16).padStart(6, '0')};box-shadow:0 0 22px #${curTheme.color.toString(16).padStart(6, '0')}66"><img src="${portraitUrl(cls.avatar)}" alt=""/><div class="avatar-glow"></div></div>
    <div class="modal-statbox">
      <div>현재 외형 <b>${profile.name}</b></div>
      <div>⚔️ 무기 스킨: <b>${curSkin.name}</b></div>
      <div>🎨 갑옷 테마: <b>${curTheme.name}</b></div>
      <div>👼 날개/오라: <b>${curWing.name}</b></div>
      <div class="dim">선택 즉시 마을·전투 2D 캐릭터에 반영됩니다.</div>
    </div>
  </div>`;
  return `${side}<div class="modal-main">
    <div class="section-title">⚔️ 무기 스킨 <small>${className(cls, profile.gender)} 전용 5종</small></div>
    <div class="chip-row">${skinChips}</div>
    <div class="section-title">🎨 갑옷 컬러 테마 <small>전 직업 공용 6종</small></div>
    <div class="chip-row">${themeChips}</div>
    <div class="section-title">👼 날개 · 오라 <small>전 직업 공용 8종</small></div>
    <div class="chip-row">${wingChips}</div>
    <div class="item-desc" style="margin-top:.3rem">💡 무기 스킨은 마법진·화살·슬래시 이펙트 색까지 함께 바뀝니다.</div>
  </div>`;
}
function renderPortal() {
  const dock = uiState.dock;
  const partyMode = dock.partyMode;
  const members = partyMode === 'party' ? buildPartyMembers(profile.classId, dock.code, 4) : [];
  const playerCls = CLASS_BY_ID[profile.classId];
  let slots = `<div class="party-slot me"><img src="${portraitUrl(profile.classId, 'portrait')}" alt=""/><div class="ps-name">${profile.name} (나)</div><div class="ps-role">${className(playerCls, profile.gender)} · Lv.${profile.weapon.level} 무기</div></div>`;
  if (partyMode === 'party') {
    for (const m of members) {
      const mc = CLASS_BY_ID[m.classId];
      slots += `<div class="party-slot ai"><img src="${portraitUrl(m.classId, 'portrait')}" alt=""/><div class="ps-name">${m.name}</div><div class="ps-role">${mc.names[m.gender]} · ${m.role}</div></div>`;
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
      <div class="avatar-frame"><img src="${portraitUrl(playerCls.avatar)}" alt=""/><div class="avatar-glow"></div></div>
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
      <button class="btn-primary btn-launch" data-act="dock-launch" id="btn-launch">⚔️ 차원문으로 출격${partyMode === 'party' ? ' — 4인 파티' : ' — 솔로'}</button>
    </div>`;
}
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
      renderModal();
    }
  }
});
$('modal-body').addEventListener('keydown', (e) => {
  if (e.target && e.target.id === 'dock-code-input' && e.key === 'Enter') {
    document.querySelector('[data-act="dock-join-code"]')?.click();
  }
});
$('modal-close').addEventListener('click', closeModal);
$('modal-root').addEventListener('click', (e) => { if (e.target === $('modal-root')) closeModal(); });

// ============================================================================
// Raid flow, HUD & toasts
// ============================================================================
function startRaid(partySize, code) {
  closeModal();
  $('result-root').classList.add('hidden');
  raid = new RaidBattle2D({
    profile, partySize, code,
    hooks: {
      saveProfile: () => saveProfile(profile),
      computeRewards: (a) => computeRaidRewards(a),
      onResult: (res) => onRaidResult(res),
    },
  });
  mode = 'raid';
  showScreen('raid');
  raidInput.moveX = 0; raidInput.moveY = 0; raidInput.pressed = {};
  joyRaid.x = 0; joyRaid.y = 0;
  buildRaidHud();
  updateRaidHud();
  $('r-toasts').innerHTML = '';
  showBanner('사슬 끊긴 펜리르');
}
function buildRaidHud() {
  const cls = CLASS_BY_ID[profile.classId];
  $('r-portrait').src = portraitUrl(cls.avatar, 'portrait');
  $('r-name').textContent = profile.name;
  $('r-class').textContent = className(cls, profile.gender);
  $('boss-hp-text').textContent = `${formatNum(B.BOSS_HP)} / ${formatNum(B.BOSS_HP)}`;
  $('boss-parts').innerHTML = '';
  raidHud = { toasts: [] };
  $('party-hud').innerHTML = raid.fighters.slice(1).map((f) => `
    <div class="party-card" data-id="${f.id}">
      <img src="${portraitUrl(f.classId, 'portrait')}" alt=""/>
      <div class="pc-info"><div class="pc-name">${f.name} <span class="dim" style="font-weight:500">${f.ai?.role || ''}</span></div>
      <div class="pc-bar"><i style="width:100%"></i></div></div>
    </div>`).join('');
}
function showBanner(text) {
  const el = $('r-banner');
  el.textContent = text;
  el.classList.remove('hidden');
  clearTimeout(showBanner._tm);
  showBanner._tm = setTimeout(() => el.classList.add('hidden'), 1500);
}
function updateRaidHud() {
  if (!raid) return;
  const b = raid.boss, p = raid.player;
  $('boss-hp-fill').style.width = `${clamp(b.hp / b.maxHp, 0, 1) * 100}%`;
  $('boss-hp-fill').classList.toggle('enraged', b.enraged);
  $('boss-hp-text').textContent = `${formatNum(b.hp)} / ${formatNum(b.maxHp)}`;
  $('boss-groggy-fill').style.width = `${clamp(b.stagger / b.staggerMax, 0, 1) * 100}%`;
  $('boss-groggy-fill').style.background = b.state === 'groggy' ? 'linear-gradient(90deg,#8ff2ff,#4fa8ff)' : '';
  $('boss-parts').innerHTML = b.parts.map((pt) => `<span class="part-chip ${pt.broken ? 'broken' : ''}">${pt.icon} ${pt.name}<span class="pbar"><i style="width:${clamp(pt.hp / pt.maxHp, 0, 1) * 100}%"></i></span></span>`).join('');
  const tl = Math.max(0, raid.timeLimit - raid.elapsed);
  $('r-timer').textContent = `${String(Math.floor(tl / 60)).padStart(2, '0')}:${String(Math.floor(tl % 60)).padStart(2, '0')}`;
  const patNames = { fan: '🦷 사슬 물어뜯기', shock: '💥 파멸의 할퀴기', charge: '🐺 사슬 끊긴 돌진', hunt: '🎯 사냥감 표식' };
  const activePat = b.state === 'windup' && b.pattern ? patNames[b.pattern.type] || '' : '';
  const label = $('boss-telegraph-label');
  label.textContent = b.state === 'groggy' ? '🌀 그로기 — 지금이 기회!' : b.state === 'enrage' ? '🔥 광폭화!' : activePat ? `⚠️ ${activePat}` : '';
  label.style.color = b.state === 'groggy' ? '#8ff2ff' : '';
  $('r-hp-fill').style.width = `${clamp(p.hp / p.maxHp, 0, 1) * 100}%`;
  $('r-hp-bar').classList.toggle('low', p.hp / p.maxHp < 0.3);
  $('r-hp-text').textContent = `${Math.max(0, Math.round(p.hp))} / ${p.maxHp}`;
  $('r-sta-fill').style.width = `${clamp(p.stamina / p.staminaMax, 0, 1) * 100}%`;
  $('r-ult-fill').style.width = `${clamp(p.ult / B.ULT_MAX, 0, 1) * 100}%`;
  $('r-ult-text').textContent = `${Math.floor(p.ult)}%`;
  $('r-shield-badge').classList.toggle('hidden', !(p.teamShield > 0));
  $('btn-ult').classList.toggle('ready', p.ult >= B.ULT_MAX);
  $('btn-ult').classList.toggle('disabled', p.ult < B.ULT_MAX);
  $('skill-cd').textContent = p.cd.skill > 0 ? p.cd.skill.toFixed(1) : '';
  $('btn-skill').classList.toggle('disabled', p.cd.skill > 0);
  $('btn-dodge').classList.toggle('disabled', p.stamina < B.DODGE_COST);
  $('pot-hp-count').textContent = profile.potions.hp_potion;
  $('pot-sta-count').textContent = profile.potions.stamina_potion;
  $('pot-feather-count').textContent = profile.potions.feather;
  $('btn-pot-hp').classList.toggle('empty', profile.potions.hp_potion <= 0);
  $('btn-pot-sta').classList.toggle('empty', profile.potions.stamina_potion <= 0);
  $('btn-pot-feather').classList.toggle('empty', profile.potions.feather <= 0);
  // party cards
  document.querySelectorAll('#party-hud .party-card').forEach((card, i) => {
    const f = raid.fighters[i + 1];
    if (!f) return;
    const bar = card.querySelector('.pc-bar i');
    bar.style.width = `${clamp(f.hp / f.maxHp, 0, 1) * 100}%`;
    card.classList.toggle('downed', f.state === 'downed');
    card.classList.toggle('dead', f.state === 'dead');
    card.classList.toggle('casting', !!f.channelTarget);
  });
  // revive prompt (player standing near downed ally)
  const rev = $('r-revive-prompt');
  if (p.channelTarget) {
    rev.classList.remove('hidden');
    $('r-revive-fill').style.width = `${clamp(p.channelTarget.reviveProgress, 0, 1) * 100}%`;
  } else rev.classList.add('hidden');
  // toasts
  for (const t of raid.popToasts()) pushToast(t);
  // clear stale toasts
  const now = performance.now();
  if (raidHud) {
    raidHud.toasts = raidHud.toasts.filter((t) => {
      if (now - t.at > 2600) { t.el.remove(); return false; }
      return true;
    });
  }
}
function pushToast(t) {
  const box = $('r-toasts');
  const el = document.createElement('div');
  el.className = `toast ${t.kind || ''}`;
  el.textContent = t.text;
  box.appendChild(el);
  while (box.children.length > 4) box.removeChild(box.firstChild);
  raidHud.toasts.push({ el, at: performance.now() });
}
function onRaidResult(res) {
  if (res.win) {
    applyRaidRewards(profile, res.rewards);
    profile.stats.clears = (profile.stats.clears || 0) + 1;
    profile.stats.bestTime = profile.stats.bestTime ? Math.min(profile.stats.bestTime, res.elapsed) : res.elapsed;
  }
  profile.stats.attempts = (profile.stats.attempts || 0) + 1;
  profile.stats.totalDamage = (profile.stats.totalDamage || 0) + Math.round(res.totalDamage);
  profile.stats.partBreaks = (profile.stats.partBreaks || 0) + res.brokenParts.length;
  profile.stats.revives = (profile.stats.revives || 0) + res.revives;
  saveProfile(profile);
  showResultOverlay(res);
}
function showResultOverlay(res) {
  const win = res.win;
  $('result-title').textContent = win ? '🏆 원정 성공' : '💀 원정 실패';
  $('result-title').className = `result-title ${win ? 'win' : 'lose'}`;
  $('result-sub').textContent = win ? `${STAGE_NAME} — ${BOSS_NAME} 토벌 완료!` : `${STAGE_NAME} — 파티가 전멸했습니다…`;
  const t = res.elapsed;
  const timeStr = `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  const partsNames = { fangs: '🦷 송곳니', chainArmor: '🛡️ 사슬 갑옷', pawChain: '⛓️ 앞발 사슬' };
  let html = `<div class="result-stats">
    <div class="result-stat"><div class="rs-label">클리어 시간</div><div class="rs-value">${timeStr}</div></div>
    <div class="result-stat"><div class="rs-label">총 피해량</div><div class="rs-value">${formatNum(res.totalDamage)}</div></div>
    <div class="result-stat"><div class="rs-label">부위 파괴</div><div class="rs-value">${res.brokenParts.length} / 3</div></div>
    <div class="result-stat"><div class="rs-label">부활</div><div class="rs-value">${res.revives}회</div></div>
  </div>`;
  if (res.brokenParts.length) html += `<div class="reward-grid">${res.brokenParts.map((id) => `<div class="reward-item">💥 ${partsNames[id] || id}</div>`).join('')}</div>`;
  if (win && res.rewards) {
    const rw = res.rewards;
    html += `<div class="reward-grid">
      <div class="reward-item"><span>💰</span> ${formatNum(rw.gold)} 골드</div>
      <div class="reward-item"><span>🦷</span> 송곳니 +${rw.loot.fang}</div>
      <div class="reward-item"><span>⛓️</span> 사슬 +${rw.loot.chain}</div>
      <div class="reward-item"><span>🔮</span> 마정석 +${rw.loot.stone}</div>
    </div>`;
  }
  html += `<div class="mvp-row">🌟 MVP: <b>${res.mvp.name}</b> · 피해량 ${formatNum(res.mvp.damage)}${res.mvp.isPlayer ? ' (나!)' : ''}</div>`;
  html += `<div class="party-result-list">${res.fighters.map((f) => `<div class="party-result-row"><span>${f.isPlayer ? '👑 ' : ''}${f.name}</span><span>${formatNum(f.damage)} · 💥${f.partBreaks} · ✨${f.revives}</span></div>`).join('')}</div>`;
  $('result-body').innerHTML = html;
  $('result-root').classList.remove('hidden');
}
$('btn-return-village').addEventListener('click', () => {
  $('result-root').classList.add('hidden');
  raid = null; raidHud = null;
  enterVillage();
});

// ============================================================================
// Joysticks & input
// ============================================================================
function makeJoystick(rootId, knobId) {
  const root = $(rootId), knob = $(knobId);
  const state = { x: 0, y: 0, active: false, pid: null };
  const R = () => root.getBoundingClientRect().width * 0.34;
  function update(e) {
    const r = root.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let dx = e.clientX - cx, dy = e.clientY - cy;
    const maxR = R();
    const l = Math.hypot(dx, dy);
    if (l > maxR) { dx = dx / l * maxR; dy = dy / l * maxR; }
    state.x = dx / maxR; state.y = dy / maxR;
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
  }
  function end(e) {
    if (state.pid !== null && e.pointerId !== state.pid) return;
    state.pid = null; state.active = false; state.x = 0; state.y = 0;
    knob.style.transform = 'translate(0px, 0px)';
  }
  root.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    state.pid = e.pointerId; state.active = true;
    try { root.setPointerCapture(e.pointerId); } catch (_) { /* noop */ }
    update(e);
  });
  root.addEventListener('pointermove', (e) => { if (state.active) { e.preventDefault(); update(e); } });
  root.addEventListener('pointerup', end);
  root.addEventListener('pointercancel', end);
  root.addEventListener('lostpointercapture', end);
  return state;
}
const joyVillage = makeJoystick('v-joy', 'v-joy-knob');
const joyRaid = makeJoystick('r-joy', 'r-joy-knob');

// village tap-to-move on the canvas
canvas.addEventListener('pointerdown', (e) => {
  if (mode === 'village' && !currentModal) {
    const p = village.fromScreen(e.clientX, e.clientY);
    village.setTapTarget(p.x, p.y);
  }
});

// raid action buttons (pointerdown for responsiveness)
document.querySelectorAll('#screen-raid [data-action]').forEach((btn) => {
  const act = btn.dataset.action;
  const fire = (e) => { e.preventDefault(); if (mode === 'raid') raidInput.pressed[act] = true; btn.classList.add('pressed'); setTimeout(() => btn.classList.remove('pressed'), 110); };
  btn.addEventListener('pointerdown', fire);
  btn.addEventListener('click', (e) => { if (e.detail === 0) fire(e); });
});

// keyboard
window.addEventListener('keydown', (e) => {
  if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
  const k = e.key.toLowerCase();
  if (k === 'arrowleft' || k === 'a') keys.left = true;
  if (k === 'arrowright' || k === 'd') keys.right = true;
  if (k === 'arrowup' || k === 'w') keys.up = true;
  if (k === 'arrowdown' || k === 's') keys.down = true;
  if (mode === 'village' && !currentModal) {
    if (k === 'e' || k === ' ' || k === 'enter') { if (village.nearest) { e.preventDefault(); openModal(village.nearest.id); } }
    if (k === 'escape') closeModal();
  } else if (mode === 'raid') {
    if (k === 'j' || k === ' ') { e.preventDefault(); raidInput.pressed.attack = true; }
    if (k === 'k' || k === 'shift') { e.preventDefault(); raidInput.pressed.dodge = true; }
    if (k === 'l' || k === 'q') { e.preventDefault(); raidInput.pressed.skill = true; }
    if (k === 'r' || k === 'f') { e.preventDefault(); raidInput.pressed.ult = true; }
    if (k === '1') raidInput.pressed.hp_potion = true;
    if (k === '2') raidInput.pressed.stamina_potion = true;
  } else if (mode === 'create') {
    if (k === 'enter') { e.preventDefault(); startNewGame(); }
  }
});
window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'arrowleft' || k === 'a') keys.left = false;
  if (k === 'arrowright' || k === 'd') keys.right = false;
  if (k === 'arrowup' || k === 'w') keys.up = false;
  if (k === 'arrowdown' || k === 's') keys.down = false;
});

// misc bindings
document.querySelectorAll('#gender-seg .seg-btn').forEach((b) => b.addEventListener('click', () => setDraftGender(b.dataset.gender)));
$('input-name').addEventListener('input', (e) => { draft.name = e.target.value; updateCreatePanel(); });
$('class-grid').addEventListener('click', (e) => {
  const card = e.target.closest('.class-card');
  if (card) selectDraftClass(card.dataset.class);
});
$('btn-start').addEventListener('click', startNewGame);
$('btn-continue').addEventListener('click', continueGame);
$('btn-interact').addEventListener('click', () => { if (village.nearest && !currentModal) openModal(village.nearest.id); });
$('btn-v-char').addEventListener('click', () => { if (!currentModal) openCreateScreen(); });
window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && currentModal) closeModal(); });

// ============================================================================
// Main loop
// ============================================================================
let lastT = performance.now() / 1000;
let fpsAcc = 0, fpsFrames = 0, fpsAvg = 60;

function frame(nowMs) {
  requestAnimationFrame(frame);
  const now = nowMs / 1000;
  const dt = Math.min(0.05, Math.max(0.001, now - lastT));
  lastT = now;
  fpsAcc += dt; fpsFrames++;
  if (fpsAcc >= 0.5) { fpsAvg = fpsFrames / fpsAcc; fpsAcc = 0; fpsFrames = 0; }

  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

  if (mode === 'create') {
    studio.update(dt);
    studio.draw(ctx);
  } else if (mode === 'village') {
    if (currentModal) { joyVillage.x = 0; joyVillage.y = 0; }
    const look = profile ? getEquippedLook(profile) : null;
    if (look) {
      village._look = {
        classId: look.classId,
        themeColor: '#' + look.theme.color.toString(16).padStart(6, '0'),
        wing: { kind: look.wing.kind, hex1: '#' + look.wing.primary.toString(16).padStart(6, '0'), id: look.wing.id },
      };
    }
    village.update(dt, { joy: joyVillage, keys, modalOpen: !!currentModal, w: viewW, h: viewH }, profile);
    village.draw(ctx);
    updateVillagePrompt();
  } else if (mode === 'raid' && raid) {
    // screen joystick -> iso world direction
    let sx = 0, sy = 0;
    if (Math.abs(joyRaid.x) + Math.abs(joyRaid.y) > 0.1) { sx = joyRaid.x; sy = joyRaid.y; }
    else if (keys.left || keys.right || keys.up || keys.down) { sx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0); sy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0); }
    const u = sx / ISO.ax, v = sy / ISO.ay;
    let wx = (u + v) / 2, wz = (v - u) / 2;
    const wl = Math.hypot(wx, wz);
    if (wl > 1) { wx /= wl; wz /= wl; }
    const canControl = !$('result-root').classList.contains('hidden') ? false : true;
    raidInput.moveX = canControl ? wx : 0;
    raidInput.moveY = canControl ? wz : 0;
    raid.update(dt, raidInput);
    raid.draw(ctx, viewW, viewH);
    updateRaidHud();
  }
}

// ============================================================================
// Boot
// ============================================================================
async function boot() {
  const fill = $('loading-fill');
  fill.style.width = '12%';
  await loadAllSprites((p) => { fill.style.width = `${12 + Math.round(p * 78)}%`; });
  fill.style.width = '95%';
  draft.gender = 'f'; draft.classId = 'greatsword';
  buildClassGrid();
  studio.setClass(draft.classId);
  updateCreatePanel();
  updateVillageHud();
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
  get village() { return village; },
  get modal() { return currentModal; },
  get dock() { return uiState.dock; },
  setJoystick(side, x, y) { if (side === 'raid') { joyRaid.x = x; joyRaid.y = y; } else { joyVillage.x = x; joyVillage.y = y; } },
  press(action) { if (mode === 'raid') raidInput.pressed[action] = true; },
  tapMove(dx, dy) { return mode === 'village' ? village.setTapTarget(dx, dy) : false; },
  debugZones(on = true) { village.debugZones = on; },
  selectClass(id) { selectDraftClass(id); },
  openModal(id) { openModal(id); },
  closeModal() { closeModal(); },
  debug() {
    const v = village;
    return {
      version: APP_VERSION, mode, modal: currentModal, screen: ['create', 'village', 'raid'].find((s) => $(`screen-${s}`).classList.contains('active')),
      renderer: 'canvas2d', webgl: false, fps: +fpsAvg.toFixed(1),
      dock: { ...uiState.dock, members: buildPartyMembers(profile?.classId, uiState.dock.code, uiState.dock.partyMode === 'party' ? 4 : 1).map((m) => m.name) },
      draft: { ...draft }, profile: profile ? JSON.parse(JSON.stringify(profile)) : null,
      studio: { classId: studio.classId, frame: Math.floor(studio.animT % 3.4 * 8) },
      village: {
        x: +v.player.x.toFixed(2), y: +v.player.y.toFixed(2), fx: v.player.fx, moving: v.player.moving,
        walkPhase: +v.player.walkPhase.toFixed(2), walkFrame: v.player.moving ? [1, 2, 1, 2][((Math.floor(v.player.walkPhase) % 4) + 4) % 4] : 0,
        nearest: v.nearest?.id || null, tapTarget: v.tapTarget, camX: +v.cam.x.toFixed(1), camY: +v.cam.y.toFixed(1),
        view: { K: +v.view.K.toFixed(3), ox: +v.view.ox.toFixed(1), oy: +v.view.oy.toFixed(1) },
        villagers: v.villagers.map((vv) => ({ sheet: vv.sheet, x: +vv.x.toFixed(1), y: +vv.y.toFixed(1), moving: vv.moving })),
        hotspots: HOTSPOTS.map((h) => ({ id: h.id, x: h.x, y: h.y, r: h.r })),
      },
      raid: raid ? raid.getDebug() : null,
    };
  },
};

boot().catch((err) => {
  console.error('[EclipseRaid] boot failed', err);
  $('loading-text').textContent = `로딩 실패: ${err?.message || err}`;
});
