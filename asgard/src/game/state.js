// Profile / save state / economy for Eclipse Raid (Asgard 2D)
import {
  CLASS_BY_ID, LOOT_IDS, ARMORS, ARMOR_BY_ID, ARMOR_SLOTS, SHOP_BY_ID, SHOP_ITEMS,
  WEAPON_RECIPE, ENHANCE_COSTS, MAX_ENHANCE, WEAPON_BASE_MULT, WEAPON_LEVEL_MULT,
  defaultSkin, SKIN_BY_ID, THEME_BY_ID, WING_BY_ID, WEAPON_SKINS, ARMOR_THEMES, WINGS,
} from './data.js';

const SAVE_KEY = 'eclipse-raid-asgard-save-v1';

export function defaultProfile() {
  return {
    version: 1,
    name: '전사',
    classId: 'greatsword',
    gender: 'f',
    gold: 1800,
    loot: { fang: 3, chain: 4, stone: 3 },
    potions: { hp_potion: 3, stamina_potion: 2, feather: 1 },
    weapon: { crafted: false, level: 0 },
    armors: {
      chest: { crafted: false, level: 0 },
      helm: { crafted: false, level: 0 },
      greaves: { crafted: false, level: 0 },
    },
    equipped: { skinId: null, themeId: 'steel', wingId: 'none' },
    stats: { clears: 0, attempts: 0, bestTime: null, totalDamage: 0, partBreaks: 0, revives: 0 },
    createdAt: Date.now(),
  };
}

export function loadProfile() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw);
    if (!p || !p.classId || !CLASS_BY_ID[p.classId]) return null;
    const base = defaultProfile();
    return normalizeProfile({ ...base, ...p, loot: { ...base.loot, ...(p.loot || {}) }, potions: { ...base.potions, ...(p.potions || {}) }, weapon: { ...base.weapon, ...(p.weapon || {}) }, armors: { ...base.armors, ...(p.armors || {}) }, equipped: { ...base.equipped, ...(p.equipped || {}) }, stats: { ...base.stats, ...(p.stats || {}) } });
  } catch (e) {
    return null;
  }
}

export function normalizeProfile(p) {
  if (!p.equipped.skinId || !SKIN_BY_ID[p.equipped.skinId] || SKIN_BY_ID[p.equipped.skinId].classId !== p.classId) {
    p.equipped.skinId = defaultSkin(p.classId).id;
  }
  if (!THEME_BY_ID[p.equipped.themeId]) p.equipped.themeId = 'steel';
  if (!WING_BY_ID[p.equipped.wingId]) p.equipped.wingId = 'none';
  for (const id of ARMOR_SLOTS) {
    if (!p.armors[id]) p.armors[id] = { crafted: false, level: 0 };
    p.armors[id].level = Math.max(0, Math.min(MAX_ENHANCE, p.armors[id].level | 0));
  }
  p.weapon.level = Math.max(0, Math.min(MAX_ENHANCE, p.weapon.level | 0));
  for (const id of LOOT_IDS) p.loot[id] = Math.max(0, p.loot[id] | 0);
  for (const it of SHOP_ITEMS) p.potions[it.id] = Math.max(0, p.potions[it.id] | 0);
  p.gold = Math.max(0, Math.round(p.gold));
  return p;
}

export function saveProfile(p) {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(p)); } catch (e) { /* ignore */ }
}

export function clearProfile() {
  try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* ignore */ }
}

export function createProfile({ name, classId, gender }) {
  const p = defaultProfile();
  p.name = (name || '').trim().slice(0, 12) || '전사';
  p.classId = CLASS_BY_ID[classId] ? classId : 'greatsword';
  p.gender = gender === 'm' ? 'm' : 'f';
  p.equipped.skinId = defaultSkin(p.classId).id;
  p.createdAt = Date.now();
  return p;
}

// Derived combat numbers -----------------------------------------------------
export function weaponDamageMult(profile) {
  if (!profile.weapon.crafted) return 1.0;
  return WEAPON_BASE_MULT + WEAPON_LEVEL_MULT * profile.weapon.level;
}

export function armorDefense(profile) {
  let d = 0;
  for (const a of ARMORS) {
    const st = profile.armors[a.id];
    if (st && st.crafted) d += a.defBase + a.defPerLv * st.level;
  }
  return d;
}

export function totalDefense(profile) {
  const cls = CLASS_BY_ID[profile.classId];
  const raw = (cls.stats.defense || 0) + armorDefense(profile);
  return Math.min(0.65, raw);
}

export function combatStats(profile) {
  const cls = CLASS_BY_ID[profile.classId];
  return {
    maxHp: cls.stats.hp,
    staminaMax: 100,
    speed: cls.stats.speed,
    crit: cls.stats.crit,
    critMult: cls.stats.critMult,
    staminaRegen: cls.stats.staminaRegen,
    defense: totalDefense(profile),
    damageMult: weaponDamageMult(profile),
    skillCooldown: cls.skill.cooldown,
  };
}

export function armorDefenseBonus(profile) { return armorDefense(profile); }

// Economy ----------------------------------------------------------------------
export function costText(cost) {
  const parts = [];
  if (cost.gold) parts.push(`💰 ${cost.gold}`);
  for (const id of LOOT_IDS) if (cost[id]) parts.push(`${id === 'fang' ? '🦷' : id === 'chain' ? '⛓️' : '🔮'} ${cost[id]}`);
  return parts.join('  ');
}

export function canAfford(profile, cost) {
  if ((profile.gold || 0) < (cost.gold || 0)) return false;
  for (const id of LOOT_IDS) if ((profile.loot[id] || 0) < (cost[id] || 0)) return false;
  return true;
}

export function pay(profile, cost) {
  if (!canAfford(profile, cost)) return false;
  profile.gold -= cost.gold || 0;
  for (const id of LOOT_IDS) if (cost[id]) profile.loot[id] -= cost[id];
  saveProfile(profile);
  return true;
}

export function buyItem(profile, itemId) {
  const it = SHOP_BY_ID[itemId];
  if (!it) return { ok: false, msg: '알 수 없는 상품' };
  if ((profile.potions[itemId] || 0) >= it.max) return { ok: false, msg: `${it.name}은(는) 최대 ${it.max}개까지 보유할 수 있습니다.` };
  if (profile.gold < it.price) return { ok: false, msg: '골드가 부족합니다.' };
  profile.gold -= it.price;
  profile.potions[itemId] = (profile.potions[itemId] || 0) + 1;
  saveProfile(profile);
  return { ok: true, msg: `${it.name}을(를) 구매했습니다. (보유 ${profile.potions[itemId]}개)` };
}

export function craftWeapon(profile) {
  if (profile.weapon.crafted) return { ok: false, msg: '이미 제작한 무기입니다.' };
  if (!pay(profile, WEAPON_RECIPE)) return { ok: false, msg: '재료 또는 골드가 부족합니다.' };
  profile.weapon.crafted = true;
  profile.weapon.level = 0;
  saveProfile(profile);
  const cls = CLASS_BY_ID[profile.classId];
  return { ok: true, msg: `⚔️ ${cls.weapon.crafted} 제작 완료!` };
}

export function enhanceCostForLevel(level) {
  if (level >= MAX_ENHANCE) return null;
  return ENHANCE_COSTS[level];
}

export function enhanceWeapon(profile) {
  if (!profile.weapon.crafted) return { ok: false, msg: '먼저 무기를 제작하세요.' };
  if (profile.weapon.level >= MAX_ENHANCE) return { ok: false, msg: '이미 +5 최대 강화입니다.' };
  const cost = enhanceCostForLevel(profile.weapon.level);
  if (!pay(profile, cost)) return { ok: false, msg: '재료 또는 골드가 부족합니다.' };
  profile.weapon.level += 1;
  saveProfile(profile);
  return { ok: true, msg: `🔨 무기 강화 성공! +${profile.weapon.level}` };
}

export function craftArmor(profile, armorId) {
  const a = ARMOR_BY_ID[armorId];
  if (!a) return { ok: false, msg: '알 수 없는 방어구' };
  const st = profile.armors[armorId];
  if (st.crafted) return { ok: false, msg: '이미 제작한 방어구입니다.' };
  if (!pay(profile, a.recipe)) return { ok: false, msg: '재료 또는 골드가 부족합니다.' };
  st.crafted = true;
  st.level = 0;
  saveProfile(profile);
  return { ok: true, msg: `${a.icon} ${a.name} 제작 완료!` };
}

export function enhanceArmor(profile, armorId) {
  const a = ARMOR_BY_ID[armorId];
  const st = profile.armors[armorId];
  if (!a || !st) return { ok: false, msg: '알 수 없는 방어구' };
  if (!st.crafted) return { ok: false, msg: '먼저 방어구를 제작하세요.' };
  if (st.level >= MAX_ENHANCE) return { ok: false, msg: '이미 +5 최대 강화입니다.' };
  const cost = enhanceCostForLevel(st.level);
  if (!pay(profile, cost)) return { ok: false, msg: '재료 또는 골드가 부족합니다.' };
  st.level += 1;
  saveProfile(profile);
  return { ok: true, msg: `🔨 ${a.name} 강화 성공! +${st.level}` };
}

export function equipSkin(profile, skinId) {
  const s = SKIN_BY_ID[skinId];
  if (!s || s.classId !== profile.classId) return { ok: false, msg: '이 직업의 무기 스킨이 아닙니다.' };
  profile.equipped.skinId = skinId;
  saveProfile(profile);
  return { ok: true, msg: `무기 스킨 장착: ${s.name}` };
}
export function equipTheme(profile, themeId) {
  if (!THEME_BY_ID[themeId]) return { ok: false, msg: '알 수 없는 컬러 테마' };
  profile.equipped.themeId = themeId;
  saveProfile(profile);
  return { ok: true, msg: `갑옷 컬러 테마 장착: ${THEME_BY_ID[themeId].name}` };
}
export function equipWing(profile, wingId) {
  if (!WING_BY_ID[wingId]) return { ok: false, msg: '알 수 없는 날개/오라' };
  profile.equipped.wingId = wingId;
  saveProfile(profile);
  return { ok: true, msg: `날개/오라 장착: ${WING_BY_ID[wingId].name}` };
}

// Raid rewards -------------------------------------------------------------
export function computeRaidRewards({ elapsed, brokenParts, allBrokenBonus = 0, firstClear = false }) {
  const goldBase = 1100;
  const goldPart = 150 * brokenParts.length;
  const goldTime = elapsed <= 90 ? 300 : elapsed <= 150 ? 150 : 0;
  const goldFirst = firstClear ? 400 : 0;
  const loot = { fang: 2, chain: 2, stone: 1 };
  for (const pid of brokenParts) {
    if (pid === 'fangs') loot.fang += 1;
    if (pid === 'chainArmor') { loot.chain += 1; loot.stone += 1; }
    if (pid === 'pawChain') loot.chain += 1;
  }
  return {
    goldBase, goldPart, goldTime, goldFirst,
    gold: goldBase + goldPart + goldTime + goldFirst,
    loot,
  };
}

export function applyRaidRewards(profile, rewards) {
  profile.gold += rewards.gold;
  for (const id of LOOT_IDS) profile.loot[id] += rewards.loot[id] || 0;
  saveProfile(profile);
}

export function getEquippedLook(profile) {
  return {
    classId: profile.classId,
    gender: profile.gender,
    skin: SKIN_BY_ID[profile.equipped.skinId] || defaultSkin(profile.classId),
    theme: THEME_BY_ID[profile.equipped.themeId] || ARMOR_THEMES[0],
    wing: WING_BY_ID[profile.equipped.wingId] || WINGS[0],
  };
}
