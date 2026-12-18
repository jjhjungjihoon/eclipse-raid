package com.eclipse.raid.core

enum class BossState { IDLE, TELEGRAPH, CHARGING, RECOVER, GROGGY, STUNNED, DEAD }

/** Fenrir's attack set. All telegraphs are red ground zones resolved when the timer hits 0. */
enum class BossAttackKind(val label: String, val hint: String) {
    FAN_SLASH("사슬 물어뜯기", "부채꼴 베기 — 옆으로 회피"),
    SHOCKWAVE("파멸의 할퀴기", "원형 충격파 — 범위 밖으로"),
    CHARGE("사슬 끊긴 돌진", "돌진 경로 — 옆으로 비키기"),
    HUNT_MARKS("사냥감 표식", "추적 강습 — 붉은 원에서 벗어나기")
}

class BossPart(val id: String, val name: String, val offset: Vec2, val maxHp: Float) {
    var hp: Float = maxHp
    var broken: Boolean = false
    val hpRatio: Float get() = (hp / maxHp).coerceIn(0f, 1f)
}

/** 사슬 끊긴 펜리르 (Fenrir, Unbound) — Asgard citadel ruin guardian. */
class Boss(startPos: Vec2 = Vec2(0f, -1.4f)) {
    var pos: Vec2 = startPos
    val name: String = RaidBalance.BOSS_NAME
    val epithet: String = RaidBalance.BOSS_EPITHET

    val maxHp: Float = RaidBalance.BOSS_HP
    var hp: Float = maxHp
    var staggerMax: Float = RaidBalance.STAGGER_MAX
    var stagger: Float = 0f
    var phase: Int = 1

    var state: BossState = BossState.IDLE
    var actionKind: BossAttackKind? = null
    var actionTimer: Float = 0f
    var actionDuration: Float = 0f
    var cooldown: Float = 1.2f
    var lastAttack: BossAttackKind? = null
    var groggyTimer: Float = 0f
    var groggyDuration: Float = RaidBalance.GROGGY_TIME
    var exposed: Float = 0f
    var hitFlash: Float = 0f
    var chargeDir: Vec2 = Vec2(0f, 1f)
    var chargeRemaining: Float = 0f
    var chargeDamage: Float = RaidBalance.BOSS_CHARGE_DAMAGE
    var targetId: Int = -1

    /** Breakable parts: 사슬 갑옷 / 송곳니 / 앞발 사슬. */
    val parts: List<BossPart> = listOf(
        BossPart("chain", "사슬 갑옷", Vec2(0.45f, -0.75f), 19500f),
        BossPart("fang", "송곳니", Vec2(-0.80f, -0.50f), 17000f),
        BossPart("shackle", "앞발 사슬", Vec2(-1.25f, 0.75f), 15500f)
    )

    val isGroggy: Boolean get() = state == BossState.GROGGY
    val isDead: Boolean get() = state == BossState.DEAD
    val brokenCount: Int get() = parts.count { it.broken }
    val hpRatio: Float get() = (hp / maxHp).coerceIn(0f, 1f)
    val staggerRatio: Float get() = (stagger / staggerMax).coerceIn(0f, 1f)
    val groggyRatio: Float
        get() = if (state == BossState.GROGGY && groggyDuration > 0f) (groggyTimer / groggyDuration).coerceIn(0f, 1f) else 0f

    fun partPos(p: BossPart): Vec2 = pos + p.offset
    fun aliveParts(): List<BossPart> = parts.filter { !it.broken }
    fun nearestAlivePart(to: Vec2): BossPart? =
        aliveParts().minByOrNull { it.offset.distSqTo(to - pos) }
}
