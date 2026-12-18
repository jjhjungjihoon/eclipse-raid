package com.eclipse.raid.core

/** Simulation events consumed by the renderer for VFX and by the UI layer for feedback. */
sealed class WorldEvent {
    data class BossHit(val pos: Vec2, val amount: Float, val crit: Boolean) : WorldEvent()
    data class PartBroken(val partName: String, val pos: Vec2) : WorldEvent()
    data class Groggy(val pos: Vec2) : WorldEvent()
    data class Enrage(val pos: Vec2) : WorldEvent()
    data class FighterDowned(val id: Int, val pos: Vec2) : WorldEvent()
    data class Revived(val id: Int, val pos: Vec2) : WorldEvent()
    data class Evaded(val id: Int, val pos: Vec2) : WorldEvent()
    data class BossAttack(val kind: BossAttackKind, val pos: Vec2) : WorldEvent()
    data class UltCast(val id: Int, val classId: ClassId, val pos: Vec2) : WorldEvent()
    data class SkillCast(val id: Int, val pos: Vec2) : WorldEvent()
    data class DodgeRoll(val id: Int, val pos: Vec2, val dir: Vec2) : WorldEvent()
    data object Victory : WorldEvent()
    data object Defeat : WorldEvent()
}

data class FloatText(
    val text: String,
    val pos: Vec2,
    val color: Int,
    val size: Float,
    var life: Float,
    val maxLife: Float,
    val bold: Boolean = false
)

/** z is the height above the ground point in design px. */
class Particle(
    var pos: Vec2,
    var z: Float,
    var vel: Vec2,
    var vz: Float,
    var life: Float,
    val maxLife: Float,
    val size: Float,
    val color: Int,
    val gravity: Float = 0f,
    val shape: Int = 0
)

data class AfterImage(
    val pos: Vec2,
    val facing: Vec2,
    val classId: ClassId,
    val outfit: Outfit,
    var life: Float,
    val maxLife: Float,
    val tint: Int,
    val dodging: Boolean
)

/** Expanding ground ring burst (attack impacts, part break, meteor hits). */
class Burst(
    val pos: Vec2,
    val radius: Float,
    val color: Int,
    var life: Float,
    val maxLife: Float,
    val kind: Int = 0
)

data class FighterDamage(val id: Int, val name: String, val classId: ClassId, val isPlayer: Boolean, val damage: Float, val revives: Int)

data class RaidResult(
    val victory: Boolean,
    val timeSec: Float,
    val totalDamage: Float,
    val partBreaks: Int,
    val revives: Int,
    val goldReward: Int,
    val mvpName: String,
    val mvpClass: ClassId,
    val breakdown: List<FighterDamage>
)

data class PlayerInput(
    var moveX: Float = 0f,
    var moveY: Float = 0f,
    var attackPressed: Boolean = false,
    var attackHeld: Boolean = false,
    var dodgePressed: Boolean = false,
    var skill1Pressed: Boolean = false,
    var skill2Pressed: Boolean = false
)
