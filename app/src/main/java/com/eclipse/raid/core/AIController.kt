package com.eclipse.raid.core

import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

/**
 * AI companion brain for one party member.
 * - role positioning: greatsword tank in front, twinblade flank, mage backline (kites when rushed)
 * - avoids red telegraph zones by stepping/dodge-rolling to a sampled safe spot
 * - chains combos, uses skill 1 (part break) and the ultimate
 * - runs to revive downed allies (one reviver: the closest living AI)
 */
class AIController(val fighterId: Int) {
    private val reactionDelay: Float = 0.02f + (fighterId % 3) * 0.035f
    private var escapeDir: Vec2 = Vec2.ZERO
    private var escapeHold: Float = 0f

    fun think(world: RaidWorld, dt: Float) {
        val f = world.fighterById(fighterId) ?: return
        if (!f.alive) {
            f.moveDir = Vec2.ZERO
            return
        }
        val boss = world.boss
        escapeHold = (escapeHold - dt).coerceAtLeast(0f)

        // ---- 1. Telegraph danger: move out, roll when it is about to land ----
        val threats = world.threateningTelegraphs(f.pos, 0.40f)
        if (threats.isNotEmpty()) {
            val tMin = threats.minOf { it.timer }
            val dir = pickEscapeDir(world, f)
            if (tMin <= 0.42f + reactionDelay) {
                if (f.stamina >= RaidBalance.DODGE_COST && f.dodgeCooldown <= 0f) {
                    if (world.requestDodgeDir(f, dir)) return
                }
            }
            f.moveDir = dir
            if (f.state == FighterState.IDLE) f.facing = dir
            return
        }

        // ---- 2. Revive a downed ally (closest living AI takes the job) ----
        val downed = world.party.filter { it.downed && !it.dead }
        if (downed.isNotEmpty()) {
            val aliveAis = world.party.filter { !it.isPlayer && it.alive }
            val chosen = aliveAis.minByOrNull { a -> downed.minOf { it.pos.distTo(a.pos) } }
            if (chosen != null && chosen.id == fighterId) {
                val target = downed.minByOrNull { it.pos.distTo(f.pos) }!!
                val to = target.pos - f.pos
                val d = to.length()
                if (d > 1.15f) {
                    val mv = steerAroundBoss(world, f, to.normalized())
                    f.moveDir = mv
                    if (f.state == FighterState.IDLE) f.facing = mv
                } else {
                    f.moveDir = Vec2.ZERO
                }
                return
            }
        }

        // ---- 3. Role positioning around the boss ----
        val toBoss = boss.pos - f.pos
        val dist = toBoss.length()
        val dirBoss = if (dist > 0.001f) toBoss / dist else Vec2(0f, -1f)
        val slotAngleDeg: Float = when (f.classId) {
            ClassId.GREATSWORD -> 90f
            ClassId.TWINBLADE -> 28f
            ClassId.MAGE -> 168f
        } + sin(world.raidTime * 0.4f + fighterId) * 10f
        val slotDist: Float = when (f.classId) {
            ClassId.GREATSWORD -> RaidBalance.BOSS_RADIUS + 1.05f
            ClassId.TWINBLADE -> RaidBalance.BOSS_RADIUS + 0.95f
            ClassId.MAGE -> 6.1f
        }
        val slotPos = Geometry.clampArena(
            boss.pos + Vec2.fromAngle(slotAngleDeg * PI.toFloat() / 180f) * slotDist,
            RaidBalance.ARENA_A - 0.8f, RaidBalance.ARENA_B - 0.8f
        )
        var desired = slotPos
        if (f.classId == ClassId.MAGE && dist < 4.3f) {
            // kite away from the boss
            desired = Geometry.clampArena(f.pos - dirBoss * 2.5f, RaidBalance.ARENA_A - 0.8f, RaidBalance.ARENA_B - 0.8f)
        }
        val toDesired = desired - f.pos
        val dDes = toDesired.length()
        if (dDes > 0.55f) {
            val mv = steerAroundBoss(world, f, toDesired / dDes)
            f.moveDir = mv
            if (f.state == FighterState.IDLE) f.facing = mv
        } else {
            f.moveDir = Vec2.ZERO
            if (f.state == FighterState.IDLE) f.facing = dirBoss
        }

        // ---- 4. Attacks ----
        if (boss.isDead) return
        val basicReach = RaidBalance.basicReach(f.classId)
        val skillReach = RaidBalance.skillReach(f.classId)
        if (f.state == FighterState.IDLE) {
            f.facing = dirBoss
            if (f.ult >= RaidBalance.ULT_MAX) {
                if (world.requestUlt(f)) return
            }
            if (f.skill1Cooldown <= 0f && dist <= skillReach) {
                if (world.requestSkill1(f)) return
            }
            if (dist <= basicReach) {
                if (world.requestAttack(f)) return
            }
        } else if (f.state == FighterState.ATTACK) {
            val atk = f.attack
            if (atk != null && atk.role == AttackRole.COMBO && !f.comboQueued &&
                f.stateTime >= atk.windup * 0.5f && dist <= basicReach
            ) {
                world.requestAttack(f)
            }
        }
    }

    /** Picks the best escape direction from the telegraphs covering the AI's current spot. */
    fun pickEscapeDir(world: RaidWorld, f: Fighter): Vec2 {
        if (escapeHold > 0f && escapeDir.lengthSq() > 0.01f) return escapeDir
        val threats = world.threateningTelegraphs(f.pos, 0.35f)
        var away = Vec2.ZERO
        for (t in threats) {
            val v: Vec2 = when (val shape = t.shape) {
                is CircleShape -> f.pos - shape.mid
                is FanShape -> f.pos - shape.origin
                is LaneShape -> {
                    val dir = Vec2.fromAngle(shape.dirAngle)
                    val perp = Vec2(-dir.y, dir.x)
                    val side = (f.pos - shape.origin).dot(perp)
                    perp * (if (side >= 0f) 1f else -1f)
                }
            }
            away += if (v.lengthSq() > 0.0001f) v.normalized() else Vec2(0f, 1f)
        }
        away = if (away.lengthSq() > 0.0001f) away.normalized() else Vec2(0f, 1f)

        val radius = RaidBalance.DODGE_DISTANCE
        var best: Vec2 = away
        var bestScore = -1e9f
        val samples = 24
        for (i in 0 until samples) {
            val ang = (i.toFloat() / samples) * (PI.toFloat() * 2f)
            val dir = Vec2(cos(ang), sin(ang))
            val cand = Geometry.clampArena(f.pos + dir * radius, RaidBalance.ARENA_A - 0.3f, RaidBalance.ARENA_B - 0.3f)
            if (!world.isSafeSpot(cand, 0.55f)) continue
            val score = dir.dot(away) + 0.2f * (cand.distTo(f.pos) / radius)
            if (score > bestScore) {
                bestScore = score
                best = dir
            }
        }
        escapeDir = best
        escapeHold = 0.25f
        return best
    }

    /** Slide tangentially around the boss body instead of walking straight through it. */
    private fun steerAroundBoss(world: RaidWorld, f: Fighter, dir: Vec2): Vec2 {
        val boss = world.boss
        val toB = f.pos - boss.pos
        val dB = toB.length()
        if (dB < RaidBalance.BOSS_RADIUS + 1.25f && dB > 0.001f) {
            val radial = toB / dB
            if (dir.dot(radial) < -0.15f) {
                val tangentA = Vec2(-radial.y, radial.x)
                val tangentB = Vec2(radial.y, -radial.x)
                val t = if (dir.dot(tangentA) >= dir.dot(tangentB)) tangentA else tangentB
                return (t + dir * 0.25f).normalized()
            }
        }
        return dir
    }
}
