// ⚔️ Eclipse Raid — Asgard 2D Quarter-View game data (classes, attacks, cosmetics, forge, shop, balance)

export const APP_VERSION = 'v0.3.0-asgard';
export const APP_TITLE = 'ECLIPSE RAID';
export const APP_TAGLINE = '끊어진 비프로스트 — 미드가르드 전초기지 & 아스가르드 성채 원정';
export const STAGE_NAME = '원정 1 · 아스가르드 성채 폐허';
export const BOSS_NAME = '사슬 끊긴 펜리르';
export const BOSS_EPITHET = 'Fenrir, Unbound';
export const BOSS_SUBTITLE = '아스가르드 성채 폐허를 지키는 거대 늑대 괴수';
export const VILLAGE_NAME = '미드가르드 전초기지';
export const PROLOGUE = [
  '라그나로크가 신들을 삼킨 뒤, 무지개다리 비프로스트는 두 동강 났다.',
  '버려진 미드가르드의 전사들이 끊어진 다리를 건너 아스가르드 성채로 향한다.',
  '신화의 유물을 손에 넣어라 — 폐허의 문을 지키는 것은, 사슬을 끊고 풀려난 거대 늑대 ‘펜리르’다.',
];

export const LOOT = {
  fang: { id: 'fang', name: '펜리르의 송곳니', icon: '🦷', color: '#ffe6b0' },
  chain: { id: 'chain', name: '끊어진 사슬', icon: '⛓️', color: '#ffb879' },
  stone: { id: 'stone', name: '어둠의 마정석', icon: '🔮', color: '#b98bff' },
};
export const LOOT_IDS = ['fang', 'chain', 'stone'];

// ---------------------------------------------------------------------------
// Attack definitions
// mode: 'fan' | 'circle' | 'line' | 'projectile' | 'hazard' | 'heal'
// target: 'facing' | 'boss' | 'bossOrFacing' | 'bossAround'
// ---------------------------------------------------------------------------
const A = (o) => ({
  name: '공격', windup: 0.18, active: 0.1, recover: 0.26, damage: 100, partMul: 0.14, stagger: 10,
  mode: 'fan', range: 2.6, halfAngle: 65, width: 1.6, moveForward: 0.3, cooldown: 0,
  count: 1, hazardRadius: 2.6, hazardDelay: 0.35, ticks: 1, tickInterval: 0.14, spreadRadius: 4.2,
  projectileSpeed: 28, healRatio: 0, healRadius: 9, allyShield: 0, allyShieldTime: 0,
  target: 'facing', allParts: false, invuln: false, ...o,
});

export const CLASSES = [
  {
    id: 'greatsword', avatar: 'greatsword', color: '#ff7a66', colorHex: 0xff6a55,
    names: { m: '대검 전사', f: '대검 여전사' },
    role: '근접 브루저 · 탱커', difficulty: 2,
    desc: '묵직한 대검으로 3연타를 이어가며 부위를 부수는 전열의 기둥. 높은 체력과 강력한 부위 파괴 강공격이 강점.',
    stats: { hp: 1850, speed: 4.2, crit: 0.15, critMult: 1.6, staminaRegen: 24, defense: 0.12 },
    aiName: '발레리아',
    weapon: { basic: '낡은 대검', crafted: '펜리르를 베는 대검' },
    combo: [
      A({ name: '강철 베기', windup: 0.18, active: 0.10, recover: 0.26, damage: 150, partMul: 0.14, stagger: 12, range: 2.9, halfAngle: 65, moveForward: 0.35 }),
      A({ name: '연속 강타', windup: 0.16, active: 0.10, recover: 0.26, damage: 165, partMul: 0.14, stagger: 14, range: 2.9, halfAngle: 65, moveForward: 0.30 }),
      A({ name: '회전 베기', windup: 0.24, active: 0.14, recover: 0.40, damage: 270, partMul: 0.26, stagger: 30, mode: 'circle', range: 3.0, moveForward: 0.35 }),
    ],
    skill: A({ name: '대지 가르기', windup: 0.42, active: 0.14, recover: 0.45, damage: 380, partMul: 0.70, stagger: 70, range: 3.8, halfAngle: 78, moveForward: 0.5, cooldown: 6.5 }),
    ult: A({ name: '아스가르드의 심판', windup: 0.85, active: 0.20, recover: 0.65, damage: 1200, partMul: 0.40, stagger: 110, range: 6.2, halfAngle: 88, moveForward: 0.4, allParts: true, invuln: true }),
    aiReach: 4.0, aiSkillReach: 4.6, aiRange: 0,
  },
  {
    id: 'twinblade', avatar: 'twinblade', color: '#4fd8ff', colorHex: 0x4fd8ff,
    names: { m: '쌍검 어쌔신', f: '쌍검 어쌔신' },
    role: '고속 근접 딜러', difficulty: 4,
    desc: '두 자루 검으로 4연타를 몰아치는 폭발적 딜러. 빠른 기동과 높은 치명타 확률로 보스의 뒤를 노린다.',
    stats: { hp: 1300, speed: 5.3, crit: 0.28, critMult: 1.65, staminaRegen: 28, defense: 0.05 },
    aiName: '카이',
    weapon: { basic: '낡은 쌍검', crafted: '월광의 쌍검' },
    combo: [
      A({ name: '쌍검 연격', windup: 0.09, active: 0.07, recover: 0.14, damage: 90, partMul: 0.10, stagger: 6, range: 2.5, halfAngle: 66, moveForward: 0.5 }),
      A({ name: '교차 베기', windup: 0.09, active: 0.07, recover: 0.14, damage: 96, partMul: 0.10, stagger: 6, range: 2.5, halfAngle: 66, moveForward: 0.5 }),
      A({ name: '그림자 베기', windup: 0.09, active: 0.07, recover: 0.14, damage: 102, partMul: 0.10, stagger: 7, range: 2.5, halfAngle: 66, moveForward: 0.5 }),
      A({ name: '월광 난무', windup: 0.17, active: 0.07, recover: 0.30, damage: 190, partMul: 0.22, stagger: 20, range: 2.6, halfAngle: 72, moveForward: 0.5 }),
    ],
    skill: A({ name: '그림자 관통', windup: 0.20, active: 0.12, recover: 0.32, damage: 310, partMul: 0.62, stagger: 55, mode: 'line', range: 5.2, width: 1.9, moveForward: 3.4, cooldown: 5.0 }),
    ult: A({ name: '발할라의 춤', windup: 0.70, active: 0.05, recover: 0.55, damage: 240, partMul: 0.32, stagger: 24, mode: 'hazard', target: 'boss', hazardRadius: 4.8, hazardDelay: 0.15, ticks: 5, tickInterval: 0.14, allParts: true, invuln: true }),
    aiReach: 3.8, aiSkillReach: 5.0, aiRange: 0,
  },
  {
    id: 'mage', avatar: 'mage', color: '#a58bff', colorHex: 0x9b7bff,
    names: { m: '배틀 메이지', f: '배틀 메이지' },
    role: '원거리 마법 딜러', difficulty: 3,
    desc: '비전탄을 원거리에서 퍼붓고 룬 폭발진·혜성으로 광역 피해를 주는 마법 딜러.',
    stats: { hp: 1200, speed: 4.6, crit: 0.20, critMult: 1.6, staminaRegen: 28, defense: 0.04 },
    aiName: '루나',
    weapon: { basic: '낡은 마도장', crafted: '펜리르의 룬스태프' },
    combo: [
      A({ name: '비전탄', windup: 0.14, active: 0.05, recover: 0.20, damage: 125, partMul: 0.14, stagger: 8, mode: 'projectile', range: 11, rangeMax: 11, projectileSpeed: 28, moveForward: 0.1 }),
      A({ name: '연속 비전탄', windup: 0.14, active: 0.05, recover: 0.20, damage: 132, partMul: 0.14, stagger: 8, mode: 'projectile', range: 11, projectileSpeed: 28, moveForward: 0.1 }),
      A({ name: '집중 포격', windup: 0.20, active: 0.05, recover: 0.30, damage: 225, partMul: 0.26, stagger: 18, mode: 'projectile', range: 11, projectileSpeed: 32, moveForward: 0.1 }),
    ],
    skill: A({ name: '룬 폭발진', windup: 0.36, active: 0.10, recover: 0.40, damage: 370, partMul: 0.66, stagger: 65, mode: 'hazard', target: 'bossOrFacing', range: 8.5, hazardRadius: 2.8, hazardDelay: 0.42, cooldown: 6.0 }),
    ult: A({ name: '스카디의 혜성', windup: 0.80, active: 0.05, recover: 0.65, damage: 250, partMul: 0.32, stagger: 22, mode: 'hazard', target: 'bossAround', hazardRadius: 2.5, hazardDelay: 0.30, count: 5, spreadRadius: 4.2, ticks: 1, allParts: true, invuln: true }),
    aiReach: 8.2, aiSkillReach: 7.6, aiRange: 8.2,
  },
  {
    id: 'archer', avatar: 'archer', color: '#62e38c', colorHex: 0x62e38c,
    names: { m: '궁수', f: '궁수' },
    role: '원거리 연사 딜러', difficulty: 3,
    desc: '빠른 연사와 긴 사거리로 보스의 허점을 노리는 궁수. 관통 화살과 화살비로 부위를 집중 공략한다.',
    stats: { hp: 1300, speed: 5.0, crit: 0.24, critMult: 1.6, staminaRegen: 26, defense: 0.05 },
    aiName: '실비아',
    weapon: { basic: '낡은 장궁', crafted: '펜리르의 사냥궁' },
    combo: [
      A({ name: '속사', windup: 0.10, active: 0.05, recover: 0.16, damage: 112, partMul: 0.12, stagger: 7, mode: 'projectile', range: 13, projectileSpeed: 34, moveForward: 0.05 }),
      A({ name: '연속 사격', windup: 0.10, active: 0.05, recover: 0.16, damage: 118, partMul: 0.12, stagger: 7, mode: 'projectile', range: 13, projectileSpeed: 34, moveForward: 0.05 }),
      A({ name: '강화 사격', windup: 0.18, active: 0.05, recover: 0.28, damage: 200, partMul: 0.24, stagger: 16, mode: 'projectile', range: 13, projectileSpeed: 38, moveForward: 0.05 }),
    ],
    skill: A({ name: '관통 화살', windup: 0.22, active: 0.10, recover: 0.30, damage: 330, partMul: 0.62, stagger: 50, mode: 'line', range: 14, width: 1.6, moveForward: 0, cooldown: 5.0 }),
    ult: A({ name: '신의 화살비', windup: 0.70, active: 0.05, recover: 0.50, damage: 230, partMul: 0.30, stagger: 20, mode: 'hazard', target: 'bossAround', hazardRadius: 2.6, hazardDelay: 0.35, count: 6, spreadRadius: 4.6, ticks: 1, allParts: true, invuln: true }),
    aiReach: 8.6, aiSkillReach: 9.0, aiRange: 8.6,
  },
  {
    id: 'tank', avatar: 'tank', color: '#ffc24a', colorHex: 0xffc24a,
    names: { m: '방패 탱커', f: '방패 탱커' },
    role: '전열 수호자 · 브루저', difficulty: 1,
    desc: '거대한 방패로 공격을 버티고 방패 돌진으로 적을 몰아붙이는 최전선의 수호자. 파티가 쓰러지지 않게 지킨다.',
    stats: { hp: 2400, speed: 3.9, crit: 0.10, critMult: 1.5, staminaRegen: 22, defense: 0.22 },
    aiName: '발두르',
    weapon: { basic: '낡은 방패추', crafted: '펜리르의 수호방패' },
    combo: [
      A({ name: '방패 강타', windup: 0.18, active: 0.10, recover: 0.28, damage: 140, partMul: 0.14, stagger: 14, range: 2.7, halfAngle: 70, moveForward: 0.3 }),
      A({ name: '철퇴 후려치기', windup: 0.18, active: 0.10, recover: 0.28, damage: 150, partMul: 0.14, stagger: 16, range: 2.7, halfAngle: 70, moveForward: 0.3 }),
      A({ name: '방패 파동', windup: 0.24, active: 0.14, recover: 0.40, damage: 240, partMul: 0.26, stagger: 28, mode: 'circle', range: 2.9, moveForward: 0.3 }),
    ],
    skill: A({ name: '방패 돌진', windup: 0.25, active: 0.14, recover: 0.40, damage: 320, partMul: 0.60, stagger: 80, mode: 'line', range: 6.0, width: 2.4, moveForward: 4.6, cooldown: 6.0, invuln: true }),
    ult: A({ name: '불굴의 방벽', windup: 0.70, active: 0.15, recover: 0.60, damage: 700, partMul: 0.35, stagger: 90, mode: 'circle', range: 6.0, allParts: true, allyShield: 0.4, allyShieldTime: 6, invuln: true }),
    aiReach: 3.7, aiSkillReach: 5.2, aiRange: 0,
  },
  {
    id: 'cleric', avatar: 'cleric', color: '#ffd76b', colorHex: 0xffd76b,
    names: { m: '전투 성직자', f: '전투 성직자' },
    role: '전투 사제 · 지원 힐러', difficulty: 2,
    desc: '성광이 깃든 철퇴로 싸우며 쓰러져 가는 동료를 치유하는 전투 성직자. 심판의 성광으로 파티를 구원한다.',
    stats: { hp: 1500, speed: 4.4, crit: 0.16, critMult: 1.55, staminaRegen: 26, defense: 0.08 },
    aiName: '이리스',
    weapon: { basic: '낡은 철퇴', crafted: '여신의 성광 철퇴' },
    combo: [
      A({ name: '성광 철퇴', windup: 0.18, active: 0.10, recover: 0.26, damage: 130, partMul: 0.14, stagger: 10, range: 2.8, halfAngle: 68, moveForward: 0.3 }),
      A({ name: '연속 철퇴', windup: 0.16, active: 0.10, recover: 0.26, damage: 138, partMul: 0.14, stagger: 10, range: 2.8, halfAngle: 68, moveForward: 0.3 }),
      A({ name: '축복 강타', windup: 0.24, active: 0.14, recover: 0.38, damage: 215, partMul: 0.26, stagger: 22, range: 2.9, halfAngle: 74, moveForward: 0.3 }),
    ],
    skill: A({ name: '치유의 빛', windup: 0.35, active: 0.10, recover: 0.40, damage: 180, partMul: 0.50, stagger: 40, mode: 'heal', range: 7.5, healRatio: 0.26, healRadius: 12, cooldown: 8.5 }),
    ult: A({ name: '심판의 성광', windup: 0.75, active: 0.15, recover: 0.60, damage: 850, partMul: 0.35, stagger: 100, mode: 'hazard', target: 'bossOrFacing', range: 12, hazardRadius: 4.2, hazardDelay: 0.4, ticks: 1, allParts: true, healRatio: 0.25, invuln: true }),
    aiReach: 3.9, aiSkillReach: 4.6, aiRange: 0,
  },
];

export const CLASS_BY_ID = Object.fromEntries(CLASSES.map((c) => [c.id, c]));

export function className(cls, gender) {
  return (cls.names && cls.names[gender]) || cls.id;
}

// ---------------------------------------------------------------------------
// Cosmetics — weapon skins (5 per class), armor themes, wings/auras
// ---------------------------------------------------------------------------
export const GRADES = {
  common: { label: '일반', color: '#b9c6d8' },
  rare: { label: '희귀', color: '#4fa8ff' },
  epic: { label: '영웅', color: '#b47cff' },
  legendary: { label: '전설', color: '#ffb347' },
  mythic: { label: '신화', color: '#ff5577' },
};

const SK = (id, classId, name, grade, main, glow) => ({ id, classId, name, grade, main, glow });

export const WEAPON_SKINS = [
  // 대검
  SK('gs_steel', 'greatsword', '강철의 대검', 'common', 0xdce8ff, 0x9bc4ff),
  SK('gs_flame', 'greatsword', '홍염의 대검', 'rare', 0xff7a3d, 0xff5b2e),
  SK('gs_frost', 'greatsword', '서리결의 대검', 'epic', 0x7fe9ff, 0x49c8ff),
  SK('gs_abyss', 'greatsword', '심연의 대검', 'legendary', 0xc26bff, 0x9a4dff),
  SK('gs_dawn', 'greatsword', '여명의 성검', 'mythic', 0xffd86b, 0xffb02e),
  // 쌍검
  SK('tb_azure', 'twinblade', '청아 쌍검', 'common', 0x7fe8ff, 0x39c6ff),
  SK('tb_venom', 'twinblade', '맹독 쌍검', 'rare', 0x8cff6b, 0x4be04a),
  SK('tb_blood', 'twinblade', '혈염 쌍검', 'epic', 0xff5a6b, 0xe02e49),
  SK('tb_storm', 'twinblade', '뇌광 쌍검', 'legendary', 0xe6d8ff, 0xb07cff),
  SK('tb_eclipse', 'twinblade', '월식 쌍검', 'mythic', 0xfff3b0, 0x9a6bff),
  // 메이지
  SK('mg_azure', 'mage', '청람의 홀', 'common', 0x7fc8ff, 0x4fa8ff),
  SK('mg_ember', 'mage', '화염 마도장', 'rare', 0xff9a4d, 0xff6b2e),
  SK('mg_frost', 'mage', '서리 룬스태프', 'epic', 0x9ff0ff, 0x58d0ff),
  SK('mg_void', 'mage', '공허의 홀', 'legendary', 0xc98bff, 0x9b4dff),
  SK('mg_celestial', 'mage', '천상의 성광', 'mythic', 0xffe08a, 0xffc24a),
  // 궁수
  SK('ar_green', 'archer', '녹풍의 장궁', 'common', 0xa8e6b0, 0x5fd37a),
  SK('ar_gale', 'archer', '청람의 바람궁', 'rare', 0x7fd0ff, 0x3fa8ff),
  SK('ar_blaze', 'archer', '화염깃 장궁', 'epic', 0xff9a4d, 0xff5b2e),
  SK('ar_storm', 'archer', '뇌전의 연궁', 'legendary', 0xe6d8ff, 0xb07cff),
  SK('ar_dawn', 'archer', '여명의 성궁', 'mythic', 0xffe08a, 0xffc24a),
  // 탱커
  SK('tk_steel', 'tank', '강철의 방패', 'common', 0xb9c6d8, 0x8fa8c8),
  SK('tk_gold', 'tank', '수호자의 황금 방패', 'rare', 0xffd76b, 0xffb02e),
  SK('tk_flame', 'tank', '화염요새 방패', 'epic', 0xff8a4d, 0xff4a2e),
  SK('tk_abyss', 'tank', '심연 방벽', 'legendary', 0xb06bff, 0x7b3dff),
  SK('tk_asgard', 'tank', '아스가르드 성벽', 'mythic', 0xfff0b0, 0xffb02e),
  // 성직자
  SK('cl_holy', 'cleric', '성수의 철퇴', 'common', 0xffe9b8, 0xffd48a),
  SK('cl_silver', 'cleric', '백은의 성광', 'rare', 0xd8e6ff, 0x9fc4ff),
  SK('cl_crimson', 'cleric', '홍염의 심판', 'epic', 0xff8a7a, 0xff4a4a),
  SK('cl_heaven', 'cleric', '천상의 종', 'legendary', 0xffd76b, 0x9bd4ff),
  SK('cl_grace', 'cleric', '여신의 은총', 'mythic', 0xfff6d0, 0xffcf5c),
];

export const SKIN_BY_ID = Object.fromEntries(WEAPON_SKINS.map((s) => [s.id, s]));
export function skinsFor(classId) { return WEAPON_SKINS.filter((s) => s.classId === classId); }
export function defaultSkin(classId) { return skinsFor(classId)[0]; }

export const ARMOR_THEMES = [
  { id: 'steel', name: '강철의 방어구', grade: 'common', color: 0x9fb4ce },
  { id: 'cobalt', name: '코발트 블루', grade: 'rare', color: 0x3d7bff },
  { id: 'crimson', name: '크림슨 레드', grade: 'rare', color: 0xd8354a },
  { id: 'emerald', name: '에메랄드 가디언', grade: 'epic', color: 0x2ecc8f },
  { id: 'violet', name: '미드나이트 바이올렛', grade: 'epic', color: 0x8b5cff },
  { id: 'gilded', name: '골드 선라이즈', grade: 'legendary', color: 0xf2c14e },
];
export const THEME_BY_ID = Object.fromEntries(ARMOR_THEMES.map((t) => [t.id, t]));

export const WINGS = [
  { id: 'none', name: '없음', grade: 'common', kind: 'none', primary: 0x000000, secondary: 0x000000 },
  { id: 'aura_flame', name: '불꽃의 오라', grade: 'rare', kind: 'aura', primary: 0xff7a3d, secondary: 0xffd24a },
  { id: 'aura_frost', name: '서리 오라', grade: 'rare', kind: 'aura', primary: 0x7fe9ff, secondary: 0xb8f4ff },
  { id: 'aura_void', name: '심연의 오라', grade: 'epic', kind: 'aura', primary: 0xb06bff, secondary: 0x6fd8ff },
  { id: 'wing_frost', name: '서리 날개', grade: 'epic', kind: 'wings', primary: 0x9fefff, secondary: 0x4bb8ff },
  { id: 'wing_seraph', name: '세라핌의 날개', grade: 'legendary', kind: 'wings', primary: 0xfff1c4, secondary: 0xffc24a },
  { id: 'wing_abyss', name: '심연의 날개', grade: 'legendary', kind: 'wings', primary: 0xa75cff, secondary: 0x3c1e7a },
  { id: 'wing_eclipse', name: '월식의 날개', grade: 'mythic', kind: 'wings', primary: 0xf2d98a, secondary: 0x8b5cff },
];
export const WING_BY_ID = Object.fromEntries(WINGS.map((w) => [w.id, w]));

// ---------------------------------------------------------------------------
// Forge — class weapon + common armor (craft / enhance +1..+5)
// ---------------------------------------------------------------------------
export const WEAPON_RECIPE = { gold: 700, fang: 2, chain: 2, stone: 1 };
export const ENHANCE_COSTS = [
  { gold: 250, fang: 1 },
  { gold: 450, fang: 1, chain: 1 },
  { gold: 700, fang: 2, stone: 1 },
  { gold: 1000, fang: 2, chain: 2, stone: 1 },
  { gold: 1500, fang: 3, stone: 2 },
];
export const MAX_ENHANCE = 5;
export const WEAPON_BASE_MULT = 1.45;
export const WEAPON_LEVEL_MULT = 0.10;

export const ARMORS = [
  { id: 'chest', name: '미드가르드 강철 흉갑', icon: '🛡️', defBase: 0.06, defPerLv: 0.03, recipe: { gold: 500, chain: 2, stone: 1 }, desc: '전신을 감싸는 강철 흉갑. 피해 감소가 크게 오른다.' },
  { id: 'helm', name: '전투 투구', icon: '⛑️', defBase: 0.04, defPerLv: 0.02, recipe: { gold: 400, chain: 1, stone: 1 }, desc: '머리를 지키는 투구. 단단한 마정석으로 충격을 흡수한다.' },
  { id: 'greaves', name: '전투 각반', icon: '🥾', defBase: 0.04, defPerLv: 0.02, recipe: { gold: 400, fang: 1, chain: 1 }, desc: '펜리르의 송곳니로 버클을 단 각반. 기동과 방어를 함께 챙긴다.' },
];
export const ARMOR_BY_ID = Object.fromEntries(ARMORS.map((a) => [a.id, a]));
export const ARMOR_SLOTS = ARMORS.map((a) => a.id);

// ---------------------------------------------------------------------------
// Shop (consumables used in battle via HUD buttons)
// ---------------------------------------------------------------------------
export const SHOP_ITEMS = [
  { id: 'hp_potion', name: '체력 포션', icon: '🧪', price: 120, max: 9, desc: '전투 중 사용 시 최대 체력의 45%를 회복한다.' },
  { id: 'stamina_potion', name: '스태미나 물약', icon: '⚡', price: 80, max: 9, desc: '전투 중 사용 시 스태미나를 80 회복한다.' },
  { id: 'feather', name: '부활 깃털', icon: '🪶', price: 280, max: 3, desc: '쓰러지면 자동 소모되어 체력 50%로 부활한다.' },
];
export const SHOP_BY_ID = Object.fromEntries(SHOP_ITEMS.map((s) => [s.id, s]));

// ---------------------------------------------------------------------------
// Combat balance
// ---------------------------------------------------------------------------
export const BALANCE = {
  ARENA_RADIUS: 15.5,
  FIGHT_RADIUS: 14.6,
  FIGHTER_RADIUS: 0.45,
  BOSS_RADIUS: 2.3,
  RAID_TIME_LIMIT: 300,

  BOSS_HP: 88000,
  BOSS_STAGGER_MAX: 5200,
  GROGGY_TIME: 5.0,
  GROGGY_TAKEN_MULT: 1.5,
  ENRAGE_RATIO: 0.5,
  ENRAGED_TAKEN_MULT: 1.0,
  EXPOSED_TAKEN_MULT: 1.25,
  EXPOSED_TIME: 1.8,
  BROKEN_PART_BONUS: 0.12,
  PART_BREAK_STAGGER_RATIO: 0.22,
  PART_BREAK_STUN: 1.6,
  ENRAGE_HOWL_TIME: 1.7,

  PARTS: [
    { id: 'fangs', name: '송곳니', icon: '🦷', dur: 2600 },
    { id: 'chainArmor', name: '사슬 갑옷', icon: '🛡️', dur: 3000 },
    { id: 'pawChain', name: '앞발 사슬', icon: '⛓️', dur: 2800 },
  ],

  // Boss patterns
  PATTERNS: {
    fan: { name: '사슬 물어뜯기', windup: 1.15, windupP2: 0.95, damage: 270, damageP2: 310, range: 6.4, halfAngle: 72, recover: 0.95, rangeCheck: 7.0 },
    shock: { name: '파멸의 할퀴기', windup: 1.35, windupP2: 1.10, damage: 320, damageP2: 360, radius: 4.8, recover: 1.15 },
    charge: { name: '사슬 끊긴 돌진', windup: 1.15, windupP2: 0.95, damage: 370, damageP2: 400, length: 14, width: 2.8, speed: 24, speedP2: 28, recover: 1.15 },
    hunt: { name: '사냥감 표식', windup: 1.25, windupP2: 1.05, damage: 260, damageP2: 300, radius: 2.3, count: 3, recover: 0.85 },
  },
  BOSS_IDLE_COOLDOWN: 0.9,
  BOSS_IDLE_COOLDOWN_P2: 0.55,
  BOSS_APPROACH_SPEED: 1.5,
  BOSS_APPROACH_SPEED_P2: 2.0,
  BOSS_TURN_SPEED: 2.6,

  STAMINA_MAX: 100,
  STAMINA_REGEN_DELAY: 0.55,
  DODGE_COST: 28,
  DODGE_TIME: 0.36,
  DODGE_DISTANCE: 3.2,
  DODGE_IFRAME_START: 0.04,
  DODGE_IFRAME_END: 0.32,
  DODGE_COOLDOWN: 0.18,
  ULT_MAX: 100,
  ULT_GAIN_PER_DAMAGE: 0.02,
  COMBO_WINDOW: 0.65,
  REVIVE_TIME: 2.4,
  REVIVE_RADIUS: 1.9,
  REVIVE_HP_RATIO: 0.35,
  REVIVE_INVULN: 2.0,
  DOWNED_BLEEDOUT: 20,
  FEATHER_REVIVE_TIME: 1.0,
  FEATHER_REVIVE_RATIO: 0.5,
  MAX_DT: 0.05,
};

export const PARTS = BALANCE.PARTS;
export const PATTERNS = BALANCE.PATTERNS;
export const PARTY_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function makePartyCode(rng = Math.random) {
  let s = '';
  for (let i = 0; i < 6; i++) s += PARTY_CODE_CHARS[Math.floor(rng() * PARTY_CODE_CHARS.length)];
  return s;
}

export const AI_COMPANIONS = [
  { classId: 'tank', gender: 'm', name: '발두르', role: '탱커' },
  { classId: 'twinblade', gender: 'm', name: '카이', role: '근접 딜러' },
  { classId: 'cleric', gender: 'f', name: '이리스', role: '힐러' },
  { classId: 'mage', gender: 'f', name: '루나', role: '원거리 딜러' },
  { classId: 'archer', gender: 'm', name: '실비아', role: '원거리 딜러' },
  { classId: 'greatsword', gender: 'f', name: '발레리아', role: '브루저' },
];

// Deterministic AI party build from the player's class + party code
export function buildPartyMembers(playerClassId, code, partySize) {
  if (partySize < 4) return [];
  const pool = AI_COMPANIONS.filter((m) => m.classId !== playerClassId);
  const seed = (code || 'NORTH').split('').reduce((a, c) => a + c.charCodeAt(0), 0);
  const picks = [];
  // Ensure a tank/healer/melee mix: priority order rotated by code
  const priority = ['tank', 'cleric', 'twinblade', 'mage', 'archer', 'greatsword'];
  for (let i = 0; i < priority.length && picks.length < 3; i++) {
    const cid = priority[(i + seed) % priority.length];
    if (cid === playerClassId) continue;
    const m = pool.find((p) => p.classId === cid);
    if (m && !picks.includes(m)) picks.push(m);
  }
  for (const m of pool) {
    if (picks.length >= 3) break;
    if (!picks.includes(m)) picks.push(m);
  }
  return picks;
}

export function formatNum(n) {
  return Math.round(n).toLocaleString('ko-KR');
}
