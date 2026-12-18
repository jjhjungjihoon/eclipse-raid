package com.eclipse.raid.core

enum class FighterState { IDLE, ATTACK, DODGE, HIT, DOWNED, DEAD }

/** One raid party member — either the player or an AI companion. */
class Fighter(
    val id: Int,
    val classId: ClassId,
    val name: String,
    val isPlayer: Boolean,
    val outfit: Outfit,
    var pos: Vec2,
    var facing: Vec2 = Vec2(0f, 1f)
) {
    val stats: ClassStats = RaidBalance.stats(classId)
    var maxHp: Float = stats.maxHp
    var hp: Float = maxHp
    var stamina: Float = RaidBalance.STAMINA_MAX
    var ult: Float = 0f

    var state: FighterState = FighterState.IDLE
    var stateTime: Float = 0f
    var attack: AttackDef? = null
    var attackFired: Boolean = false
    var attackOrigin: Vec2 = pos
    var comboIndex: Int = 0
    var comboQueued: Boolean = false
    var comboWindow: Float = 0f

    var dodgeCooldown: Float = 0f
    var skill1Cooldown: Float = 0f
    var invuln: Float = 0f
    var hitFlash: Float = 0f
    var staminaDelay: Float = 0f
    var hitStun: Float = 0.26f

    var downed: Boolean = false
    var dead: Boolean = false
    var downedTimer: Float = 0f
    var reviveProgress: Float = 0f

    var knockVel: Vec2 = Vec2.ZERO
    var moveDir: Vec2 = Vec2.ZERO
    var isMoving: Boolean = false
    var dodgeDir: Vec2 = Vec2.ZERO
    var afterimageTimer: Float = 0f

    var damageDealt: Float = 0f
    var damageTaken: Float = 0f
    var revivesDone: Int = 0

    val alive: Boolean get() = !downed && !dead
    val roleTank: Boolean get() = !isPlayer && classId == ClassId.GREATSWORD
    val invulnerable: Boolean
        get() = invuln > 0f || (state == FighterState.DODGE &&
            stateTime >= RaidBalance.DODGE_IFRAME_START && stateTime <= RaidBalance.DODGE_IFRAME_END)
    val comboLength: Int get() = RaidBalance.combo(classId).size
    val hpRatio: Float get() = (hp / maxHp).coerceIn(0f, 1f)
    val staminaRatio: Float get() = (stamina / RaidBalance.STAMINA_MAX).coerceIn(0f, 1f)
    val ultRatio: Float get() = (ult / RaidBalance.ULT_MAX).coerceIn(0f, 1f)
}
