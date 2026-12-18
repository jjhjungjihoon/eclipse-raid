package com.eclipse.raid.core

/** The three playable classes (also used for AI party members). */
enum class ClassId(
    val key: String,
    val displayName: String,
    val heroName: String,
    val role: String,
    val description: String,
    val color: Int
) {
    GREATSWORD(
        "greatsword", "대검 여전사", "세라핀",
        "근접 브루저 · 탱커",
        "묵직한 대검으로 3연타를 이어가며 부위를 부수는 전열의 기둥. 높은 체력과 강력한 강부파 강공격이 강점.",
        0xFFE0614F.toInt()
    ),
    TWINBLADE(
        "twinblade", "쌍검 어쌔신", "카이",
        "고속 근접 딜러",
        "두 자루 검으로 4연타를 몰아치는 폭발적 딜러. 빠른 기동과 높은 치명타 확률로 보스의 뒤를 노린다.",
        0xFF4FD8FF.toInt()
    ),
    MAGE(
        "mage", "배틀 메이지", "루나",
        "원거리 마법 딜러",
        "비전탄을 원거리에서 퍼붓고 룬 폭발진·혜성으로 광역 피해를 주는 마법 딜러.",
        0xFF8E7BFF.toInt()
    );

    companion object {
        fun fromKey(key: String?): ClassId = entries.firstOrNull { it.key == key } ?: GREATSWORD
    }
}

data class ClassStats(
    val maxHp: Float,
    val moveSpeed: Float,
    val critChance: Float,
    val critMult: Float,
    val staminaRegen: Float,
    /** 1..5 for the class-select screen. */
    val difficulty: Int
)

enum class AttackRole { COMBO, SKILL1, ULTIMATE }
enum class AttackMode { MELEE, PROJECTILE, HAZARD }
enum class AttackShape { FAN, CIRCLE, LINE }
enum class TargetMode { FACING, BOSS_CENTER, BOSS_AROUND }

/**
 * One attack step: a combo hit, a skill-1 heavy/part-break strike, or the ultimate.
 * Timings are in seconds and shapes are in world units (see [RaidBalance.ARENA_A]).
 */
data class AttackDef(
    val id: String,
    val label: String,
    val role: AttackRole,
    val comboStep: Int = 0,
    val windup: Float,
    val active: Float,
    val recover: Float,
    val damage: Float,
    val partMul: Float,
    val stagger: Float,
    val mode: AttackMode = AttackMode.MELEE,
    val shape: AttackShape = AttackShape.FAN,
    val range: Float,
    val halfAngleDeg: Float = 65f,
    val width: Float = 0f,
    val moveForward: Float = 0f,
    val cooldown: Float = 0f,
    val hitsAllParts: Boolean = false,
    val invuln: Boolean = false,
    val hazardRadius: Float = 0f,
    val hazardDelay: Float = 0f,
    val ticks: Int = 1,
    val tickInterval: Float = 0f,
    val count: Int = 1,
    val targetMode: TargetMode = TargetMode.FACING
) {
    val total: Float get() = windup + active + recover
}

/** Every tunable number of the raid in one place. */
object RaidBalance {
    // ---- World / arena ----
    const val ARENA_A = 10.2f
    const val ARENA_B = 5.2f
    const val FIGHTER_RADIUS = 0.42f
    const val BOSS_RADIUS = 1.95f
    const val MAX_DT = 0.05f
    const val RAID_TIME_LIMIT = 300f

    // ---- Boss ----
    const val BOSS_HP = 220000f
    const val STAGGER_MAX = 3600f
    const val GROGGY_TIME = 5.0f
    const val ENRAGE_RATIO = 0.5f
    const val GROGGY_TAKEN_MULT = 1.5f
    const val EXPOSED_TAKEN_MULT = 1.25f
    const val BROKEN_PART_TAKEN_BONUS = 0.12f
    const val PART_BREAK_STAGGER_RATIO = 0.22f
    const val PART_BREAK_STUN = 1.4f
    const val BOSS_STUN_TIME = 1.4f
    const val BOSS_FAN_WINDUP = 1.15f
    const val BOSS_FAN_WINDUP_P2 = 0.95f
    const val BOSS_FAN_DAMAGE = 270f
    const val BOSS_FAN_DAMAGE_P2 = 310f
    const val BOSS_FAN_RADIUS = 5.6f
    const val BOSS_FAN_HALF_ANGLE_DEG = 72f
    const val BOSS_FAN_RECOVER = 0.95f
    const val BOSS_SHOCK_WINDUP = 1.35f
    const val BOSS_SHOCK_WINDUP_P2 = 1.10f
    const val BOSS_SHOCK_DAMAGE = 320f
    const val BOSS_SHOCK_DAMAGE_P2 = 360f
    const val BOSS_SHOCK_RADIUS = 4.5f
    const val BOSS_SHOCK_RECOVER = 1.15f
    const val BOSS_CHARGE_WINDUP = 1.15f
    const val BOSS_CHARGE_WINDUP_P2 = 0.95f
    const val BOSS_CHARGE_DAMAGE = 370f
    const val BOSS_CHARGE_DAMAGE_P2 = 400f
    const val BOSS_CHARGE_LANE_LENGTH = 13f
    const val BOSS_CHARGE_LANE_WIDTH = 2.6f
    const val BOSS_CHARGE_DISTANCE = 12.5f
    const val BOSS_CHARGE_SPEED = 24f
    const val BOSS_CHARGE_SPEED_P2 = 28f
    const val BOSS_CHARGE_RECOVER = 1.15f
    const val BOSS_CHARGE_EXPOSED = 1.8f
    const val BOSS_HUNT_WINDUP = 1.25f
    const val BOSS_HUNT_DAMAGE = 260f
    const val BOSS_HUNT_RADIUS = 2.3f
    const val BOSS_HUNT_COUNT = 3
    const val BOSS_HUNT_RECOVER = 0.85f
    const val BOSS_IDLE_COOLDOWN = 0.9f
    const val BOSS_IDLE_COOLDOWN_P2 = 0.55f
    const val BOSS_APPROACH_SPEED = 1.2f
    const val BOSS_APPROACH_SPEED_P2 = 1.6f

    // ---- Fighter ----
    const val STAMINA_MAX = 100f
    const val STAMINA_DELAY = 0.55f
    const val DODGE_COST = 28f
    const val DODGE_TIME = 0.34f
    const val DODGE_DISTANCE = 3.0f
    const val DODGE_IFRAME_START = 0.04f
    const val DODGE_IFRAME_END = 0.30f
    const val DODGE_COOLDOWN = 0.18f
    const val ULT_MAX = 100f
    const val ULT_GAIN_PER_DAMAGE = 0.0035f
    const val COMBO_WINDOW = 0.6f
    const val REVIVE_TIME = 2.4f
    const val REVIVE_RADIUS = 1.9f
    const val REVIVE_HP_RATIO = 0.35f
    const val REVIVE_INVULN = 2.0f
    const val DOWNED_BLEEDOUT = 20f

    // ---- Story text (아스가르드 몰락 이후 / 사슬 끊긴 펜리르) ----
    const val APP_TITLE = "ECLIPSE RAID"
    const val APP_TAGLINE = "끊어진 비프로스트 — 아스가르드 성채 원정"
    const val APP_VERSION = "v0.1.0-proto"
    const val STAGE_NAME = "원정 1 · 아스가르드 성채 폐허"
    const val BOSS_NAME = "사슬 끊긴 펜리르"
    const val BOSS_EPITHET = "Fenrir, Unbound"
    const val BOSS_SUBTITLE = "아스가르드 성채 폐허를 지키는 거대 늑대 괴수"
    const val PROLOGUE =
        "라그나로크가 신들을 삼킨 뒤, 무지개다리 비프로스트는 두 동강 났다.\n" +
            "버려진 미드가르드의 전사들이 끊어진 다리를 건너 아스가르드 성채로 향한다.\n" +
            "신화의 유물을 손에 넣어라 — 폐허의 문을 지키는 것은, 사슬을 끊고 풀려난 거대 늑대 ‘펜리르’다."

    fun stats(c: ClassId): ClassStats = when (c) {
        ClassId.GREATSWORD -> ClassStats(maxHp = 1700f, moveSpeed = 3.5f, critChance = 0.15f, critMult = 1.6f, staminaRegen = 18f, difficulty = 2)
        ClassId.TWINBLADE -> ClassStats(maxHp = 1250f, moveSpeed = 4.5f, critChance = 0.28f, critMult = 1.65f, staminaRegen = 22f, difficulty = 4)
        ClassId.MAGE -> ClassStats(maxHp = 1150f, moveSpeed = 3.9f, critChance = 0.20f, critMult = 1.6f, staminaRegen = 22f, difficulty = 3)
    }

    // ---- Player / AI attack tables ----
    private val GS_COMBO = listOf(
        AttackDef("gs_c0", "강철 베기", AttackRole.COMBO, 0, 0.16f, 0.10f, 0.26f, 155f, 0.14f, 12f, shape = AttackShape.FAN, range = 2.4f, halfAngleDeg = 64f, moveForward = 0.35f),
        AttackDef("gs_c1", "연속 강타", AttackRole.COMBO, 1, 0.15f, 0.10f, 0.27f, 170f, 0.14f, 14f, shape = AttackShape.FAN, range = 2.4f, halfAngleDeg = 64f, moveForward = 0.30f),
        AttackDef("gs_c2", "회전 베기", AttackRole.COMBO, 2, 0.22f, 0.14f, 0.42f, 275f, 0.25f, 30f, shape = AttackShape.CIRCLE, range = 2.45f, moveForward = 0.35f)
    )
    private val GS_SKILL1 = AttackDef(
        "gs_s1", "대지 가르기", AttackRole.SKILL1, 0, 0.42f, 0.14f, 0.45f, 390f, 0.65f, 70f,
        shape = AttackShape.FAN, range = 3.1f, halfAngleDeg = 76f, moveForward = 0.5f, cooldown = 6.5f
    )
    private val GS_ULT = AttackDef(
        "gs_u", "아스가르드의 심판", AttackRole.ULTIMATE, 0, 0.85f, 0.20f, 0.65f, 1250f, 0.35f, 110f,
        shape = AttackShape.FAN, range = 5.4f, halfAngleDeg = 86f, moveForward = 0.4f,
        hitsAllParts = true, invuln = true
    )

    private val TB_COMBO = listOf(
        AttackDef("tb_c0", "쌍검 연격", AttackRole.COMBO, 0, 0.09f, 0.07f, 0.14f, 88f, 0.10f, 6f, shape = AttackShape.FAN, range = 2.1f, halfAngleDeg = 66f, moveForward = 0.45f),
        AttackDef("tb_c1", "교차 베기", AttackRole.COMBO, 1, 0.09f, 0.07f, 0.14f, 94f, 0.10f, 6f, shape = AttackShape.FAN, range = 2.1f, halfAngleDeg = 66f, moveForward = 0.45f),
        AttackDef("tb_c2", "그림자 베기", AttackRole.COMBO, 2, 0.09f, 0.07f, 0.14f, 98f, 0.10f, 7f, shape = AttackShape.FAN, range = 2.1f, halfAngleDeg = 66f, moveForward = 0.45f),
        AttackDef("tb_c3", "월광 난무", AttackRole.COMBO, 3, 0.17f, 0.07f, 0.30f, 185f, 0.22f, 20f, shape = AttackShape.FAN, range = 2.2f, halfAngleDeg = 70f, moveForward = 0.5f)
    )
    private val TB_SKILL1 = AttackDef(
        "tb_s1", "그림자 관통", AttackRole.SKILL1, 0, 0.20f, 0.12f, 0.32f, 310f, 0.60f, 55f,
        shape = AttackShape.LINE, range = 4.6f, width = 1.7f, moveForward = 3.2f, cooldown = 5.0f
    )
    private val TB_ULT = AttackDef(
        "tb_u", "발할라의 춤", AttackRole.ULTIMATE, 0, 0.70f, 0.05f, 0.55f, 250f, 0.32f, 24f,
        mode = AttackMode.HAZARD, shape = AttackShape.CIRCLE, range = 4.4f,
        hazardRadius = 4.4f, hazardDelay = 0.15f, ticks = 5, tickInterval = 0.14f,
        targetMode = TargetMode.BOSS_CENTER, hitsAllParts = true, invuln = true
    )

    private val MG_COMBO = listOf(
        AttackDef("mg_c0", "비전탄", AttackRole.COMBO, 0, 0.14f, 0.05f, 0.20f, 128f, 0.14f, 8f, mode = AttackMode.PROJECTILE, shape = AttackShape.CIRCLE, range = 9.5f, moveForward = 0.1f),
        AttackDef("mg_c1", "연속 비전탄", AttackRole.COMBO, 1, 0.14f, 0.05f, 0.20f, 134f, 0.14f, 8f, mode = AttackMode.PROJECTILE, shape = AttackShape.CIRCLE, range = 9.5f, moveForward = 0.1f),
        AttackDef("mg_c2", "집중 포격", AttackRole.COMBO, 2, 0.20f, 0.05f, 0.30f, 226f, 0.25f, 18f, mode = AttackMode.PROJECTILE, shape = AttackShape.CIRCLE, range = 9.5f, moveForward = 0.1f)
    )
    private val MG_SKILL1 = AttackDef(
        "mg_s1", "룬 폭발진", AttackRole.SKILL1, 0, 0.36f, 0.10f, 0.40f, 380f, 0.65f, 65f,
        mode = AttackMode.HAZARD, shape = AttackShape.CIRCLE, range = 6.5f,
        hazardRadius = 2.6f, hazardDelay = 0.42f, ticks = 1, targetMode = TargetMode.FACING, cooldown = 6.0f
    )
    private val MG_ULT = AttackDef(
        "mg_u", "스카디의 혜성", AttackRole.ULTIMATE, 0, 0.80f, 0.05f, 0.65f, 260f, 0.32f, 22f,
        mode = AttackMode.HAZARD, shape = AttackShape.CIRCLE, range = 2.3f,
        hazardRadius = 2.3f, hazardDelay = 0.30f, ticks = 1, tickInterval = 0.16f, count = 5,
        targetMode = TargetMode.BOSS_AROUND, hitsAllParts = true, invuln = true
    )

    fun combo(c: ClassId): List<AttackDef> = when (c) {
        ClassId.GREATSWORD -> GS_COMBO
        ClassId.TWINBLADE -> TB_COMBO
        ClassId.MAGE -> MG_COMBO
    }

    fun skill1(c: ClassId): AttackDef = when (c) {
        ClassId.GREATSWORD -> GS_SKILL1
        ClassId.TWINBLADE -> TB_SKILL1
        ClassId.MAGE -> MG_SKILL1
    }

    fun ultimate(c: ClassId): AttackDef = when (c) {
        ClassId.GREATSWORD -> GS_ULT
        ClassId.TWINBLADE -> TB_ULT
        ClassId.MAGE -> MG_ULT
    }

    /** Distance from the boss center at which an AI may start its basic attack. */
    fun basicReach(c: ClassId): Float = when (c) {
        ClassId.GREATSWORD -> 4.15f
        ClassId.TWINBLADE -> 3.95f
        ClassId.MAGE -> 8.4f
    }

    /** Distance from the boss center at which an AI may start skill 1. */
    fun skillReach(c: ClassId): Float = when (c) {
        ClassId.GREATSWORD -> 4.9f
        ClassId.TWINBLADE -> 5.4f
        ClassId.MAGE -> 7.6f
    }

    /** Oldest names the party uses for AI companions. */
    val AI_NAMES = mapOf(
        ClassId.GREATSWORD to "발레리아",
        ClassId.TWINBLADE to "카이",
        ClassId.MAGE to "루나"
    )

    /** AI companions always fill the party with one of each class: tank / melee dps / ranged. */
    val AI_CLASSES = listOf(ClassId.GREATSWORD, ClassId.TWINBLADE, ClassId.MAGE)
}
