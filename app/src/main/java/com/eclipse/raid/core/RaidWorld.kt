package com.eclipse.raid.core

import java.util.Random
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt

/** Red ground warning zone created by the boss. Damages fighters inside when [timer] runs out. */
class Telegraph(
    val kind: BossAttackKind,
    val shape: GroundShape,
    var timer: Float,
    val windup: Float,
    val damage: Float,
    val knockback: Float,
    val sourcePos: Vec2
)

/** Player-side delayed/damaging zone (룬 폭발진, 발할라의 춤, 스카디의 혜성 …). */
class Hazard(
    val shape: GroundShape,
    var delay: Float,
    var ticksLeft: Int,
    val interval: Float,
    val damage: Float,
    val partMul: Float,
    val stagger: Float,
    val hitsAllParts: Boolean,
    val ownerId: Int,
    val color: Int,
    val big: Boolean,
    val label: String
) {
    var delayTotal: Float = 0f
    var fade: Float = 0f
    var age: Float = 0f
}

class Projectile(
    var pos: Vec2,
    var dir: Vec2,
    val speed: Float,
    val damage: Float,
    val partMul: Float,
    val stagger: Float,
    val ownerId: Int,
    val classId: ClassId,
    var life: Float,
    val radius: Float,
    val color: Int
)

/**
 * The whole raid simulation: player input, 3 AI companions, Fenrir boss AI, telegraphs, hazards,
 * projectiles, revives, part breaks, stagger/groggy and the win/lose rules.
 * Pure Kotlin (no Android types) so it runs in JVM unit tests.
 */
class RaidWorld(
    val profile: HeroProfile,
    seed: Long = 20261218L,
    val partyCode: String? = null
) {
    val rng = Random(seed)
    val boss = Boss()
    val party = ArrayList<Fighter>()
    val player: Fighter
    val aiControllers = ArrayList<AIController>()

    val telegraphs = ArrayList<Telegraph>()
    val hazards = ArrayList<Hazard>()
    val projectiles = ArrayList<Projectile>()
    val floatTexts = ArrayList<FloatText>()
    val particles = ArrayList<Particle>()
    val afterimages = ArrayList<AfterImage>()
    val bursts = ArrayList<Burst>()
    val events = ArrayList<WorldEvent>()

    var raidTime = 0f
    var totalDamage = 0f
    var partBreaks = 0
    var revivesTotal = 0
    var result: RaidResult? = null
    var paused = false

    var shakeAmp = 0f
    var shakeTime = 0f
    var shakeX = 0f
    var shakeY = 0f
    var slowMo = 0f

    private var pendingChargeDir = Vec2(0f, 1f)
    private val chargeHitIds = HashSet<Int>()

    init {
        player = Fighter(
            id = 0,
            classId = profile.classId,
            name = profile.playerName.ifBlank { "비서투" },
            isPlayer = true,
            outfit = profile.outfit,
            pos = Vec2(0f, 3.2f),
            facing = Vec2(0f, -1f)
        )
        party.add(player)
        val starts = listOf(Vec2(-3.2f, 2.6f), Vec2(3.2f, 2.6f), Vec2(0f, 4.3f))
        RaidBalance.AI_CLASSES.forEachIndexed { i, c ->
            val armorId = when (c) {
                ClassId.GREATSWORD -> "steel"
                ClassId.TWINBLADE -> "violet"
                ClassId.MAGE -> "cobalt"
            }
            val wingId = when (c) {
                ClassId.GREATSWORD -> "aura_flame"
                ClassId.TWINBLADE -> "aura_void"
                ClassId.MAGE -> "aura_frost"
            }
            val outfit = Wardrobe.outfitOf(c, null, armorId, wingId)
            val f = Fighter(
                id = i + 1,
                classId = c,
                name = RaidBalance.AI_NAMES[c] ?: c.heroName,
                isPlayer = false,
                outfit = outfit,
                pos = starts[i],
                facing = Vec2(0f, -1f)
            )
            party.add(f)
            aiControllers.add(AIController(f.id))
        }
        boss.targetId = 1
    }

    fun fighterById(id: Int): Fighter? = party.firstOrNull { it.id == id }

    fun drainEvents(): List<WorldEvent> {
        if (events.isEmpty()) return emptyList()
        val copy = ArrayList(events)
        events.clear()
        return copy
    }

    // ------------------------------------------------------------------ requests

    fun requestAttack(f: Fighter): Boolean {
        if (!f.alive) return false
        return when (f.state) {
            FighterState.ATTACK -> {
                val atk = f.attack
                if (atk != null && atk.role == AttackRole.COMBO && atk.comboStep < f.comboLength - 1 &&
                    f.stateTime >= atk.windup * 0.45f && !f.comboQueued
                ) {
                    f.comboQueued = true
                }
                f.comboQueued
            }
            FighterState.IDLE -> {
                val combo = RaidBalance.combo(f.classId)
                val step = if (f.comboWindow > 0f && f.comboIndex in combo.indices) f.comboIndex else 0
                startAttack(f, combo[step])
                true
            }
            else -> false
        }
    }

    fun requestSkill1(f: Fighter): Boolean {
        if (!f.alive || f.state != FighterState.IDLE || f.skill1Cooldown > 0f) return false
        startAttack(f, RaidBalance.skill1(f.classId))
        return true
    }

    fun requestUlt(f: Fighter): Boolean {
        if (!f.alive || f.state != FighterState.IDLE || f.ult < RaidBalance.ULT_MAX) return false
        startAttack(f, RaidBalance.ultimate(f.classId))
        return true
    }

    fun requestDodge(f: Fighter): Boolean = requestDodgeDir(f, f.moveDir)

    fun requestDodgeDir(f: Fighter, dir: Vec2): Boolean {
        if (!f.alive) return false
        if (f.state == FighterState.DODGE || f.state == FighterState.HIT) return false
        if (f.state == FighterState.ATTACK && f.attack?.invuln == true) return false
        if (f.dodgeCooldown > 0f || f.stamina < RaidBalance.DODGE_COST) return false
        var d = dir
        if (d.lengthSq() < 0.0001f) d = if (f.facing.lengthSq() > 0.0001f) f.facing else Vec2(0f, 1f)
        d = d.normalized()
        f.stamina -= RaidBalance.DODGE_COST
        f.staminaDelay = RaidBalance.STAMINA_DELAY
        f.dodgeCooldown = RaidBalance.DODGE_TIME + RaidBalance.DODGE_COOLDOWN
        f.state = FighterState.DODGE
        f.stateTime = 0f
        f.dodgeDir = d
        f.afterimageTimer = 0f
        f.attack = null
        f.attackFired = false
        f.comboQueued = false
        f.comboWindow = 0f
        f.facing = d
        spawnAfterImage(f, 0xFF8FE8FF.toInt())
        events.add(WorldEvent.DodgeRoll(f.id, f.pos, d))
        return true
    }

    private fun startAttack(f: Fighter, atk: AttackDef) {
        f.state = FighterState.ATTACK
        f.stateTime = 0f
        f.attack = atk
        f.attackFired = false
        f.attackOrigin = f.pos
        f.comboQueued = false
        f.comboWindow = 0f
        when (atk.role) {
            AttackRole.SKILL1 -> {
                f.skill1Cooldown = atk.cooldown
                aimAtBoss(f)
                events.add(WorldEvent.SkillCast(f.id, f.pos))
            }
            AttackRole.ULTIMATE -> {
                f.ult = 0f
                aimAtBoss(f)
                if (atk.invuln) f.invuln = max(f.invuln, atk.windup + atk.active + 0.15f)
                events.add(WorldEvent.UltCast(f.id, f.classId, f.pos))
                shake(8f)
            }
            AttackRole.COMBO -> {}
        }
    }

    private fun aimAtBoss(f: Fighter) {
        if (boss.isDead) return
        val d = boss.pos - f.pos
        if (d.length() > 0.01f) f.facing = d.normalized()
    }

    // ------------------------------------------------------------------ update

    fun update(dtRaw: Float, input: PlayerInput) {
        val dt = dtRaw.coerceIn(0f, RaidBalance.MAX_DT)
        if (dt <= 0f || paused) return
        updateVisuals(dt)
        if (result != null) return
        raidTime += dt

        handlePlayerInput(input)
        for (ai in aiControllers) ai.think(this, dt)
        for (f in party) tickFighter(f, dt)
        updateBoss(dt)
        updateProjectiles(dt)
        updateHazards(dt)
        resolveSeparation()
        updateDowned(dt)

        if (result == null) {
            if (raidTime >= RaidBalance.RAID_TIME_LIMIT) finish(false)
            else if (party.none { it.alive }) finish(false)
        }

        input.attackPressed = false
        input.dodgePressed = false
        input.skill1Pressed = false
        input.skill2Pressed = false
    }

    private fun handlePlayerInput(input: PlayerInput) {
        val f = player
        if (!f.alive) return
        var mx = input.moveX
        var my = input.moveY
        val len = sqrt(mx * mx + my * my)
        if (len > 1f) {
            mx /= len
            my /= len
        }
        if (len < 0.12f) {
            mx = 0f
            my = 0f
        }
        f.moveDir = Vec2(mx, my)
        if (input.dodgePressed && requestDodge(f)) return
        if (input.skill2Pressed && requestUlt(f)) return
        if (input.skill1Pressed && requestSkill1(f)) return
        if (input.attackPressed || input.attackHeld) requestAttack(f)
    }

    private fun tickFighter(f: Fighter, dt: Float) {
        if (f.dead || f.downed) return
        f.hitFlash = max(0f, f.hitFlash - dt)
        f.invuln = max(0f, f.invuln - dt)
        f.dodgeCooldown = max(0f, f.dodgeCooldown - dt)
        f.skill1Cooldown = max(0f, f.skill1Cooldown - dt)
        f.staminaDelay = max(0f, f.staminaDelay - dt)
        if (f.staminaDelay <= 0f && f.stamina < RaidBalance.STAMINA_MAX) {
            f.stamina = min(RaidBalance.STAMINA_MAX, f.stamina + f.stats.staminaRegen * dt)
        }
        if (f.comboWindow > 0f) {
            f.comboWindow -= dt
            if (f.comboWindow <= 0f) {
                f.comboWindow = 0f
                f.comboIndex = 0
            }
        }
        f.isMoving = false
        if (f.knockVel.lengthSq() > 0.04f) {
            f.pos += f.knockVel * dt
            f.knockVel = f.knockVel * max(0f, 1f - 9f * dt)
            f.isMoving = true
        } else {
            f.knockVel = Vec2.ZERO
        }

        when (f.state) {
            FighterState.IDLE -> {
                val mv = f.moveDir
                val len = mv.length()
                if (len > 0.01f) {
                    val dir = mv.normalized()
                    val speed = f.stats.moveSpeed * min(1f, len)
                    f.pos += dir * speed * dt
                    f.facing = dir
                    f.isMoving = true
                }
            }
            FighterState.ATTACK -> tickAttack(f, dt)
            FighterState.DODGE -> {
                f.stateTime += dt
                f.pos += f.dodgeDir * (RaidBalance.DODGE_DISTANCE / RaidBalance.DODGE_TIME) * dt
                f.isMoving = true
                f.afterimageTimer -= dt
                if (f.afterimageTimer <= 0f) {
                    f.afterimageTimer = 0.055f
                    spawnAfterImage(f, 0xFF8FE8FF.toInt())
                }
                if (f.stateTime >= RaidBalance.DODGE_TIME) {
                    f.state = FighterState.IDLE
                    f.stateTime = 0f
                }
            }
            FighterState.HIT -> {
                f.stateTime += dt
                if (f.stateTime >= f.hitStun) {
                    f.state = FighterState.IDLE
                    f.stateTime = 0f
                }
            }
            else -> {}
        }
        f.pos = Geometry.clampArena(f.pos, RaidBalance.ARENA_A - 0.25f, RaidBalance.ARENA_B - 0.25f)
    }

    private fun tickAttack(f: Fighter, dt: Float) {
        val atk = f.attack
        if (atk == null) {
            f.state = FighterState.IDLE
            return
        }
        f.stateTime += dt
        if (f.stateTime <= atk.windup && atk.moveForward > 0f && atk.windup > 0f) {
            f.pos += f.facing * (atk.moveForward / atk.windup) * dt
            f.isMoving = true
        }
        if (!f.attackFired && f.stateTime >= atk.windup) {
            f.attackFired = true
            resolveAttack(f, atk)
        }
        if (atk.role == AttackRole.COMBO && f.comboQueued && f.stateTime >= atk.windup + atk.active) {
            val combo = RaidBalance.combo(f.classId)
            val next = atk.comboStep + 1
            if (next < combo.size) {
                startAttack(f, combo[next])
                return
            } else {
                f.comboQueued = false
            }
        }
        if (f.stateTime >= atk.total) {
            if (atk.role == AttackRole.COMBO) {
                f.comboIndex = (atk.comboStep + 1) % f.comboLength
                f.comboWindow = RaidBalance.COMBO_WINDOW
            } else {
                f.comboIndex = 0
                f.comboWindow = 0f
            }
            f.state = FighterState.IDLE
            f.stateTime = 0f
            f.attack = null
            f.attackFired = false
            f.comboQueued = false
        }
    }

    // ------------------------------------------------------------------ player attack resolution

    private fun resolveAttack(f: Fighter, atk: AttackDef) {
        when (atk.mode) {
            AttackMode.MELEE -> {
                val shape = buildShape(f, atk)
                applyPlayerShapeHit(f, shape, atk, atk.damage, atk.partMul, atk.stagger, atk.hitsAllParts, atk.role == AttackRole.ULTIMATE)
            }
            AttackMode.PROJECTILE -> {
                val dir = if (f.facing.lengthSq() > 0.001f) f.facing.normalized() else Vec2(0f, -1f)
                projectiles.add(
                    Projectile(
                        pos = f.pos + dir * 0.8f,
                        dir = dir,
                        speed = 20f,
                        damage = atk.damage,
                        partMul = atk.partMul,
                        stagger = atk.stagger,
                        ownerId = f.id,
                        classId = f.classId,
                        life = atk.range / 20f,
                        radius = 0.55f,
                        color = f.outfit.weapon.glowColor
                    )
                )
            }
            AttackMode.HAZARD -> spawnHazards(f, atk)
        }
    }

    private fun buildShape(f: Fighter, atk: AttackDef): GroundShape = when (atk.shape) {
        AttackShape.FAN -> FanShape(f.pos, f.facing.angle(), Geometry.deg(atk.halfAngleDeg), atk.range)
        AttackShape.CIRCLE -> CircleShape(f.pos, atk.range)
        AttackShape.LINE -> LaneShape(f.attackOrigin, f.facing.angle(), atk.range, atk.width)
    }

    private fun applyPlayerShapeHit(
        owner: Fighter,
        shape: GroundShape,
        atk: AttackDef,
        damage: Float,
        partMul: Float,
        stagger: Float,
        hitsAllParts: Boolean,
        isUlt: Boolean
    ) {
        if (boss.isDead) return
        if (!shape.containsWithMargin(boss.pos, RaidBalance.BOSS_RADIUS * 0.85f)) return
        val away = owner.pos - boss.pos
        val base = if (away.lengthSq() > 0.01f) away.normalized() else Vec2(0f, 1f)
        val hitPos = boss.pos + base * 0.9f + Vec2((rng.nextFloat() - 0.5f) * 0.8f, (rng.nextFloat() - 0.5f) * 0.4f)
        hitBoss(owner, damage, partMul, stagger, hitPos, owner.pos, hitsAllParts, isUlt)
        when {
            isUlt -> {
                bursts.add(Burst(shape.center(), max(shape.extent(), 2f), owner.outfit.weapon.mainColor, 0.5f, 0.5f, 2))
                shake(15f)
            }
            atk.role == AttackRole.SKILL1 -> {
                val r = if (atk.shape == AttackShape.LINE) 1.0f else min(shape.extent(), 3.0f)
                bursts.add(Burst(hitPos, r, owner.outfit.weapon.mainColor, 0.34f, 0.34f, 0))
                spawnParticles(hitPos, 10, owner.outfit.weapon.mainColor, 3.5f, 0.4f)
                shake(7f)
            }
        }
    }

    private fun spawnHazards(f: Fighter, atk: AttackDef) {
        val color = f.outfit.weapon.glowColor
        when (atk.targetMode) {
            TargetMode.BOSS_CENTER -> {
                val center = if (boss.isDead) f.pos + f.facing * 2f else boss.pos
                hazards.add(
                    makeHazard(
                        CircleShape(center, atk.hazardRadius), atk.hazardDelay, atk.ticks, atk.tickInterval,
                        atk.damage, atk.partMul, atk.stagger, atk.hitsAllParts, f.id, color, true, atk.label
                    )
                )
                bursts.add(Burst(center, atk.hazardRadius * 0.4f, color, 0.3f, 0.3f, 3))
            }
            TargetMode.BOSS_AROUND -> {
                val center = if (boss.isDead) f.pos else boss.pos
                for (i in 0 until atk.count) {
                    val off = METEOR_OFFSETS[i % METEOR_OFFSETS.size]
                    val pos = Geometry.clampArena(center + off, RaidBalance.ARENA_A - 1f, RaidBalance.ARENA_B - 1f)
                    hazards.add(
                        makeHazard(
                            CircleShape(pos, atk.hazardRadius), atk.hazardDelay + i * atk.tickInterval, atk.ticks,
                            atk.tickInterval, atk.damage, atk.partMul, atk.stagger, atk.hitsAllParts, f.id, color, true, atk.label
                        )
                    )
                }
            }
            TargetMode.FACING -> {
                val toBoss = boss.pos - f.pos
                val d = toBoss.length()
                var center = if (!boss.isDead && d <= atk.range + 1.2f && f.facing.dot(toBoss.normalized()) > 0.3f) {
                    boss.pos
                } else {
                    f.pos + f.facing * min(atk.range, 5.5f)
                }
                center = Geometry.clampArena(center, RaidBalance.ARENA_A - 0.8f, RaidBalance.ARENA_B - 0.8f)
                hazards.add(
                    makeHazard(
                        CircleShape(center, atk.hazardRadius), atk.hazardDelay, atk.ticks, atk.tickInterval,
                        atk.damage, atk.partMul, atk.stagger, atk.hitsAllParts, f.id, color, false, atk.label
                    )
                )
            }
        }
    }

    private fun makeHazard(
        shape: GroundShape,
        delay: Float,
        ticks: Int,
        interval: Float,
        damage: Float,
        partMul: Float,
        stagger: Float,
        hitsAllParts: Boolean,
        ownerId: Int,
        color: Int,
        big: Boolean,
        label: String
    ): Hazard {
        val h = Hazard(shape, delay, ticks, interval, damage, partMul, stagger, hitsAllParts, ownerId, color, big, label)
        h.delayTotal = delay
        return h
    }

    // ------------------------------------------------------------------ boss damage

    fun hitBoss(
        owner: Fighter,
        baseDamage: Float,
        partMul: Float,
        staggerAdd: Float,
        hitPos: Vec2,
        anchor: Vec2,
        hitsAllParts: Boolean,
        isUlt: Boolean
    ): Float {
        if (boss.isDead) return 0f
        val crit = rng.nextFloat() < owner.stats.critChance
        var mult = 1f + RaidBalance.BROKEN_PART_TAKEN_BONUS * boss.brokenCount
        if (crit) mult *= owner.stats.critMult
        if (boss.state == BossState.GROGGY) mult *= RaidBalance.GROGGY_TAKEN_MULT
        if (boss.exposed > 0f) mult *= RaidBalance.EXPOSED_TAKEN_MULT
        val final = baseDamage * mult
        boss.hp = max(0f, boss.hp - final)
        boss.hitFlash = 0.10f
        owner.damageDealt += final
        totalDamage += final
        owner.ult = min(RaidBalance.ULT_MAX, owner.ult + final * RaidBalance.ULT_GAIN_PER_DAMAGE)
        events.add(WorldEvent.BossHit(hitPos, final, crit))
        val dmgText = final.roundToInt().toString() + if (crit) "!" else ""
        addFloatText(
            dmgText, hitPos,
            if (crit) 0xFFFFD54A.toInt() else if (owner.isPlayer) 0xFFFFFFFF.toInt() else 0xFFCFE4FF.toInt(),
            if (crit) 30f else 19f, crit
        )
        if (boss.state != BossState.GROGGY) boss.stagger += staggerAdd
        if (partMul > 0f) {
            if (hitsAllParts) {
                for (p in boss.parts) if (!p.broken) damagePart(p, final * partMul, hitPos)
            } else {
                val part = boss.nearestAlivePart(anchor)
                if (part != null) damagePart(part, final * partMul, boss.partPos(part))
            }
        }
        if (boss.phase == 1 && boss.hp > 0f && boss.hp <= boss.maxHp * RaidBalance.ENRAGE_RATIO) enterPhase2()
        if (boss.state != BossState.GROGGY && boss.state != BossState.DEAD && boss.stagger >= boss.staggerMax) enterGroggy()
        if (boss.hp <= 0f && !boss.isDead) killBoss()
        return final
    }

    private fun damagePart(p: BossPart, dmg: Float, fxPos: Vec2) {
        if (p.broken) return
        p.hp -= dmg
        if (p.hp <= 0f) breakPart(p)
    }

    private fun breakPart(p: BossPart) {
        p.broken = true
        p.hp = 0f
        partBreaks++
        val pos = boss.pos + p.offset
        addFloatText("부위 파괴! ${p.name}", boss.pos + Vec2(0f, -1.7f), 0xFFFFA63D.toInt(), 28f, true)
        events.add(WorldEvent.PartBroken(p.name, pos))
        bursts.add(Burst(pos, 1.6f, 0xFFFFA63D.toInt(), 0.5f, 0.5f, 1))
        spawnParticles(pos, 26, 0xFFFFB347.toInt(), 4.5f, 0.8f)
        shake(15f)
        if (boss.state == BossState.GROGGY || boss.state == BossState.DEAD) return
        boss.stagger += boss.staggerMax * RaidBalance.PART_BREAK_STAGGER_RATIO
        interruptBoss(RaidBalance.PART_BREAK_STUN)
    }

    private fun interruptBoss(stun: Float) {
        telegraphs.clear()
        boss.state = BossState.STUNNED
        boss.actionTimer = stun
        boss.actionDuration = stun
        boss.actionKind = null
        boss.chargeRemaining = 0f
        boss.cooldown = 0.3f
    }

    private fun enterGroggy() {
        telegraphs.clear()
        boss.state = BossState.GROGGY
        boss.groggyDuration = RaidBalance.GROGGY_TIME
        boss.groggyTimer = RaidBalance.GROGGY_TIME
        boss.stagger = 0f
        boss.actionKind = null
        boss.chargeRemaining = 0f
        events.add(WorldEvent.Groggy(boss.pos))
        addFloatText("그로기!", boss.pos + Vec2(0f, -2.1f), 0xFFFFE066.toInt(), 34f, true)
        bursts.add(Burst(boss.pos, 3.2f, 0xFFFFE066.toInt(), 0.5f, 0.5f, 1))
        shake(12f)
    }

    private fun enterPhase2() {
        boss.phase = 2
        events.add(WorldEvent.Enrage(boss.pos))
        addFloatText("광폭화 — 사슬이 끊겼다!", boss.pos + Vec2(0f, -2.3f), 0xFFFF3D5A.toInt(), 30f, true)
        bursts.add(Burst(boss.pos, 3.8f, 0xFFFF3D5A.toInt(), 0.6f, 0.6f, 1))
        spawnParticles(boss.pos, 30, 0xFFFF3D5A.toInt(), 5f, 0.9f)
        shake(14f)
    }

    private fun killBoss() {
        boss.hp = 0f
        boss.state = BossState.DEAD
        telegraphs.clear()
        slowMo = 1.0f
        events.add(WorldEvent.Victory)
        addFloatText("펜리르 격파!", boss.pos + Vec2(0f, -2.2f), 0xFFFFE066.toInt(), 34f, true)
        bursts.add(Burst(boss.pos, 4.2f, 0xFFFFE066.toInt(), 0.8f, 0.8f, 1))
        spawnParticles(boss.pos, 40, 0xFFFFE066.toInt(), 6f, 1.0f)
        finish(true)
    }

    private fun finish(victory: Boolean) {
        if (result != null) return
        val gold = if (victory) 1000 + partBreaks * 350 + max(0, (180f - raidTime).toInt()) * 5 else 150
        val breakdown = party.map { FighterDamage(it.id, it.name, it.classId, it.isPlayer, it.damageDealt, it.revivesDone) }
        val mvp = party.maxByOrNull { it.damageDealt } ?: player
        result = RaidResult(victory, raidTime, totalDamage, partBreaks, revivesTotal, gold, mvp.name, mvp.classId, breakdown)
        if (!victory) {
            slowMo = 1.0f
            events.add(WorldEvent.Defeat)
            addFloatText("원정 실패…", boss.pos + Vec2(0f, -2.2f), 0xFF8FA2C8.toInt(), 30f, true)
        }
    }

    // ------------------------------------------------------------------ boss update

    private fun clampBoss(p: Vec2): Vec2 =
        Geometry.clampArena(p, RaidBalance.ARENA_A - 1.6f, RaidBalance.ARENA_B - 1.1f)

    private fun updateBoss(dt: Float) {
        boss.hitFlash = max(0f, boss.hitFlash - dt)
        if (boss.exposed > 0f) boss.exposed = max(0f, boss.exposed - dt)
        if (boss.state == BossState.DEAD) return
        when (boss.state) {
            BossState.IDLE -> {
                boss.cooldown -= dt
                val target = party.firstOrNull { it.id == boss.targetId && it.alive } ?: pickTarget()
                if (target != null) {
                    val to = target.pos - boss.pos
                    val d = to.length()
                    val desired = RaidBalance.BOSS_RADIUS + 1.5f
                    if (d > desired) {
                        val speed = if (boss.phase == 2) RaidBalance.BOSS_APPROACH_SPEED_P2 else RaidBalance.BOSS_APPROACH_SPEED
                        boss.pos = clampBoss(boss.pos + to.normalized() * speed * dt)
                    }
                }
                if (boss.cooldown <= 0f) startBossAttack(chooseAttack())
            }
            BossState.TELEGRAPH -> {
                boss.actionTimer -= dt
                for (t in telegraphs) t.timer = max(0f, t.timer - dt)
                if (boss.actionTimer <= 0f) activateBossAttack()
            }
            BossState.CHARGING -> {
                val speed = if (boss.phase == 2) RaidBalance.BOSS_CHARGE_SPEED_P2 else RaidBalance.BOSS_CHARGE_SPEED
                val step = min(speed * dt, boss.chargeRemaining)
                boss.pos = boss.pos + boss.chargeDir * step
                boss.chargeRemaining -= step
                for (f in party) {
                    if (f.alive && f.id !in chargeHitIds &&
                        f.pos.distTo(boss.pos) <= RaidBalance.BOSS_RADIUS * 0.8f + RaidBalance.FIGHTER_RADIUS
                    ) {
                        chargeHitIds.add(f.id)
                        hitFighter(f, boss.chargeDamage, boss.chargeDir, 8.5f)
                    }
                }
                val clamped = clampBoss(boss.pos)
                if (clamped.distSqTo(boss.pos) > 0.0001f || boss.chargeRemaining <= 0f) {
                    boss.pos = clamped
                    boss.chargeRemaining = 0f
                    boss.state = BossState.RECOVER
                    boss.actionTimer = RaidBalance.BOSS_CHARGE_RECOVER
                    boss.actionDuration = RaidBalance.BOSS_CHARGE_RECOVER
                    boss.exposed = RaidBalance.BOSS_CHARGE_EXPOSED
                    shake(12f)
                    spawnParticles(boss.pos, 16, 0xFF8B7B6B.toInt(), 3.5f, 0.5f)
                }
            }
            BossState.RECOVER -> {
                boss.actionTimer -= dt
                if (boss.actionTimer <= 0f) {
                    boss.state = BossState.IDLE
                    boss.cooldown = if (boss.phase == 2) RaidBalance.BOSS_IDLE_COOLDOWN_P2 else RaidBalance.BOSS_IDLE_COOLDOWN
                }
            }
            BossState.GROGGY -> {
                boss.groggyTimer -= dt
                if (boss.groggyTimer <= 0f) {
                    boss.groggyTimer = 0f
                    boss.state = BossState.IDLE
                    boss.stagger = 0f
                    boss.cooldown = 0.6f
                }
            }
            BossState.STUNNED -> {
                boss.actionTimer -= dt
                if (boss.actionTimer <= 0f) {
                    boss.state = BossState.IDLE
                    boss.cooldown = 0.35f
                }
            }
            else -> {}
        }
    }

    private fun chooseAttack(): BossAttackKind {
        val alive = party.filter { it.alive }
        val near = alive.minOfOrNull { it.pos.distTo(boss.pos) } ?: 99f
        val pool = ArrayList<Pair<BossAttackKind, Float>>()
        if (near < 4.8f) {
            pool.add(BossAttackKind.FAN_SLASH to 3f)
            pool.add(BossAttackKind.SHOCKWAVE to 2.4f)
            pool.add(BossAttackKind.CHARGE to 2.6f)
        } else {
            pool.add(BossAttackKind.CHARGE to 4.5f)
            pool.add(BossAttackKind.FAN_SLASH to 1.2f)
            pool.add(BossAttackKind.SHOCKWAVE to 1.0f)
        }
        if (boss.phase == 2) pool.add(BossAttackKind.HUNT_MARKS to 2.8f)
        val last = boss.lastAttack
        if (last != null && pool.size > 1) {
            val filtered = pool.filter { it.first != last }
            if (filtered.isNotEmpty()) {
                pool.clear()
                pool.addAll(filtered)
            }
        }
        var total = 0f
        for (p in pool) total += p.second
        var roll = rng.nextFloat() * total
        for (p in pool) {
            roll -= p.second
            if (roll <= 0f) return p.first
        }
        return pool.first().first
    }

    fun pickTarget(): Fighter? {
        val alive = party.filter { it.alive }
        if (alive.isEmpty()) return null
        var total = 0f
        val weights = alive.map { f ->
            val w = if (f.roleTank) 2.4f else 1f
            total += w
            w
        }
        var roll = rng.nextFloat() * total
        var chosen = alive.last()
        for (i in alive.indices) {
            roll -= weights[i]
            if (roll <= 0f) {
                chosen = alive[i]
                break
            }
        }
        boss.targetId = chosen.id
        return chosen
    }

    internal fun startBossAttack(kind: BossAttackKind) {
        val p2 = boss.phase == 2
        boss.actionKind = kind
        boss.lastAttack = kind
        boss.state = BossState.TELEGRAPH
        telegraphs.clear()
        when (kind) {
            BossAttackKind.FAN_SLASH -> {
                val target = pickTarget()
                val dir = if (target != null) (target.pos - boss.pos).normalized() else Vec2(0f, 1f)
                val windup = if (p2) RaidBalance.BOSS_FAN_WINDUP_P2 else RaidBalance.BOSS_FAN_WINDUP
                val shape = FanShape(boss.pos, dir.angle(), Geometry.deg(RaidBalance.BOSS_FAN_HALF_ANGLE_DEG), RaidBalance.BOSS_FAN_RADIUS)
                val dmg = if (p2) RaidBalance.BOSS_FAN_DAMAGE_P2 else RaidBalance.BOSS_FAN_DAMAGE
                telegraphs.add(Telegraph(kind, shape, windup, windup, dmg, 6.5f, boss.pos))
                boss.actionTimer = windup
                boss.actionDuration = windup
            }
            BossAttackKind.SHOCKWAVE -> {
                val windup = if (p2) RaidBalance.BOSS_SHOCK_WINDUP_P2 else RaidBalance.BOSS_SHOCK_WINDUP
                val shape = CircleShape(boss.pos, RaidBalance.BOSS_SHOCK_RADIUS)
                val dmg = if (p2) RaidBalance.BOSS_SHOCK_DAMAGE_P2 else RaidBalance.BOSS_SHOCK_DAMAGE
                telegraphs.add(Telegraph(kind, shape, windup, windup, dmg, 8.5f, boss.pos))
                boss.actionTimer = windup
                boss.actionDuration = windup
            }
            BossAttackKind.CHARGE -> {
                val target = pickTarget()
                val dir = if (target != null) (target.pos - boss.pos).normalized() else Vec2(0f, 1f)
                pendingChargeDir = dir
                val windup = if (p2) RaidBalance.BOSS_CHARGE_WINDUP_P2 else RaidBalance.BOSS_CHARGE_WINDUP
                val shape = LaneShape(boss.pos, dir.angle(), RaidBalance.BOSS_CHARGE_LANE_LENGTH, RaidBalance.BOSS_CHARGE_LANE_WIDTH)
                val dmg = if (p2) RaidBalance.BOSS_CHARGE_DAMAGE_P2 else RaidBalance.BOSS_CHARGE_DAMAGE
                telegraphs.add(Telegraph(kind, shape, windup, windup, dmg, 8.5f, boss.pos))
                boss.actionTimer = windup
                boss.actionDuration = windup
            }
            BossAttackKind.HUNT_MARKS -> {
                val windup = RaidBalance.BOSS_HUNT_WINDUP
                val targets = party.filter { it.alive }.shuffled(rng).take(RaidBalance.BOSS_HUNT_COUNT)
                for (t in targets) {
                    val pos = Geometry.clampArena(t.pos, RaidBalance.ARENA_A - 0.8f, RaidBalance.ARENA_B - 0.8f)
                    telegraphs.add(Telegraph(kind, CircleShape(pos, RaidBalance.BOSS_HUNT_RADIUS), windup, windup, RaidBalance.BOSS_HUNT_DAMAGE, 3.5f, pos))
                }
                if (telegraphs.isEmpty()) {
                    boss.state = BossState.RECOVER
                    boss.actionTimer = 0.5f
                    boss.actionDuration = 0.5f
                    return
                }
                boss.actionTimer = windup
                boss.actionDuration = windup
            }
        }
    }

    private fun activateBossAttack() {
        val kind = boss.actionKind ?: return
        val p2 = boss.phase == 2
        events.add(WorldEvent.BossAttack(kind, boss.pos))
        if (kind == BossAttackKind.CHARGE) {
            telegraphs.clear()
            boss.state = BossState.CHARGING
            boss.chargeDir = pendingChargeDir
            boss.chargeRemaining = RaidBalance.BOSS_CHARGE_DISTANCE
            boss.chargeDamage = if (p2) RaidBalance.BOSS_CHARGE_DAMAGE_P2 else RaidBalance.BOSS_CHARGE_DAMAGE
            chargeHitIds.clear()
            shake(7f)
            return
        }
        for (t in telegraphs) {
            if (t.kind != kind) continue
            for (f in party) {
                if (f.alive && t.shape.contains(f.pos)) {
                    val away = f.pos - t.sourcePos
                    val dir = if (away.lengthSq() > 0.001f) away.normalized() else Vec2(0f, 1f)
                    hitFighter(f, t.damage, dir, t.knockback)
                }
            }
            val col = if (kind == BossAttackKind.SHOCKWAVE) 0xFFFF5A4D.toInt() else 0xFFFF3D5A.toInt()
            bursts.add(Burst(t.shape.center(), t.shape.extent() * 0.9f, col, 0.38f, 0.38f, 1))
            spawnParticles(t.shape.center(), 12, col, 3.5f, 0.45f)
        }
        telegraphs.clear()
        val recover = when (kind) {
            BossAttackKind.FAN_SLASH -> RaidBalance.BOSS_FAN_RECOVER
            BossAttackKind.SHOCKWAVE -> RaidBalance.BOSS_SHOCK_RECOVER
            BossAttackKind.HUNT_MARKS -> RaidBalance.BOSS_HUNT_RECOVER
            else -> 0.8f
        }
        boss.state = BossState.RECOVER
        boss.actionTimer = recover
        boss.actionDuration = recover
        shake(if (kind == BossAttackKind.SHOCKWAVE) 12f else 8f)
    }

    // ------------------------------------------------------------------ damage to fighters

    fun hitFighter(f: Fighter, dmg: Float, kbDir: Vec2, kb: Float): Boolean {
        if (!f.alive) return false
        if (f.invulnerable) {
            addFloatText("회피!", f.pos + Vec2(0f, -1.4f), 0xFF7FE9FF.toInt(), 20f, true)
            events.add(WorldEvent.Evaded(f.id, f.pos))
            return false
        }
        f.hp = max(0f, f.hp - dmg)
        f.hitFlash = 0.3f
        f.damageTaken += dmg
        f.ult = min(RaidBalance.ULT_MAX, f.ult + dmg * 0.004f)
        if (f.isPlayer) shake(11f)
        addFloatText("-${dmg.roundToInt()}", f.pos + Vec2(0f, -1.5f), 0xFFFF5A6E.toInt(), 20f, true)
        f.knockVel = kbDir.normalized() * kb
        if (f.hp <= 0f) {
            downFighter(f)
            return true
        }
        if (!(f.state == FighterState.ATTACK && f.attack?.invuln == true)) {
            f.state = FighterState.HIT
            f.hitStun = 0.26f
            f.stateTime = 0f
            f.attack = null
            f.attackFired = false
            f.comboQueued = false
            f.comboWindow = 0f
            f.comboIndex = 0
        }
        return true
    }

    private fun downFighter(f: Fighter) {
        f.hp = 0f
        f.downed = true
        f.state = FighterState.DOWNED
        f.stateTime = 0f
        f.attack = null
        f.attackFired = false
        f.comboQueued = false
        f.comboIndex = 0
        f.comboWindow = 0f
        f.knockVel = Vec2.ZERO
        f.moveDir = Vec2.ZERO
        f.downedTimer = RaidBalance.DOWNED_BLEEDOUT
        f.reviveProgress = 0f
        events.add(WorldEvent.FighterDowned(f.id, f.pos))
        addFloatText("쓰러짐!", f.pos + Vec2(0f, -1.6f), 0xFFFF4D5E.toInt(), 22f, true)
        if (f.isPlayer) shake(14f)
        if (party.none { it.alive }) finish(false)
    }

    private fun updateDowned(dt: Float) {
        for (f in party) {
            if (!f.downed || f.dead) continue
            f.downedTimer -= dt
            if (f.downedTimer <= 0f) {
                f.dead = true
                f.state = FighterState.DEAD
                f.reviveProgress = 0f
                addFloatText("전투 불능", f.pos + Vec2(0f, -1.4f), 0xFF8FA2C8.toInt(), 18f, true)
                if (party.none { it.alive }) {
                    finish(false)
                    return
                }
                continue
            }
            var helper: Fighter? = null
            for (a in party) {
                if (a.alive && a.pos.distTo(f.pos) <= RaidBalance.REVIVE_RADIUS) {
                    helper = a
                    break
                }
            }
            if (helper != null) {
                f.reviveProgress += dt / RaidBalance.REVIVE_TIME
                if (f.reviveProgress >= 1f) reviveFighter(f, helper)
            } else {
                f.reviveProgress = max(0f, f.reviveProgress - dt * 0.5f)
            }
        }
    }

    private fun reviveFighter(f: Fighter, by: Fighter) {
        f.downed = false
        f.dead = false
        f.hp = f.maxHp * RaidBalance.REVIVE_HP_RATIO
        f.state = FighterState.IDLE
        f.stateTime = 0f
        f.invuln = RaidBalance.REVIVE_INVULN
        f.reviveProgress = 0f
        f.downedTimer = 0f
        f.stamina = RaidBalance.STAMINA_MAX
        f.knockVel = Vec2.ZERO
        f.comboIndex = 0
        f.comboWindow = 0f
        revivesTotal++
        by.revivesDone++
        events.add(WorldEvent.Revived(f.id, f.pos))
        addFloatText("부활!", f.pos + Vec2(0f, -1.6f), 0xFF7CFF9E.toInt(), 24f, true)
        bursts.add(Burst(f.pos, 1.4f, 0xFF7CFF9E.toInt(), 0.45f, 0.45f, 0))
    }

    // ------------------------------------------------------------------ hazards & projectiles

    private fun updateHazards(dt: Float) {
        val it = hazards.iterator()
        while (it.hasNext()) {
            val h = it.next()
            h.age += dt
            if (h.ticksLeft > 0) {
                h.delay -= dt
                while (h.delay <= 0f && h.ticksLeft > 0) {
                    val c = h.shape.center()
                    if (!boss.isDead && h.shape.containsWithMargin(boss.pos, RaidBalance.BOSS_RADIUS * 0.85f)) {
                        val owner = party.firstOrNull { it.id == h.ownerId } ?: player
                        val hitPos = boss.pos + Vec2((rng.nextFloat() - 0.5f) * 1.4f, (rng.nextFloat() - 0.5f) * 0.7f)
                        hitBoss(owner, h.damage, h.partMul, h.stagger, hitPos, c, h.hitsAllParts, h.big)
                        bursts.add(Burst(c, h.shape.extent() * 0.85f, h.color, 0.32f, 0.32f, if (h.big) 2 else 0))
                        spawnParticles(c, if (h.big) 14 else 8, h.color, 4f, 0.4f)
                        shake(if (h.big) 9f else 5f)
                    } else if (h.ticksLeft == 1) {
                        bursts.add(Burst(c, h.shape.extent() * 0.7f, h.color, 0.25f, 0.25f, 0))
                    }
                    h.ticksLeft--
                    if (h.ticksLeft > 0) h.delay = max(0.02f, h.interval)
                }
            }
            if (h.ticksLeft <= 0) {
                h.fade += dt
                if (h.fade > 0.35f) it.remove()
            }
        }
    }

    private fun updateProjectiles(dt: Float) {
        val it = projectiles.iterator()
        while (it.hasNext()) {
            val p = it.next()
            if (p.classId == ClassId.MAGE && !boss.isDead) {
                val want = (boss.pos - p.pos).angle()
                val diff = Geometry.normalizeAngle(want - p.dir.angle())
                val maxTurn = 4.5f * dt
                p.dir = p.dir.rotated(diff.coerceIn(-maxTurn, maxTurn))
            }
            p.pos = p.pos + p.dir * p.speed * dt
            p.life -= dt
            if (!boss.isDead && p.pos.distTo(boss.pos) <= RaidBalance.BOSS_RADIUS + p.radius) {
                val owner = party.firstOrNull { it.id == p.ownerId } ?: player
                hitBoss(owner, p.damage, p.partMul, p.stagger, p.pos, p.pos, false, false)
                bursts.add(Burst(p.pos, 0.8f, p.color, 0.22f, 0.22f, 0))
                spawnParticles(p.pos, 5, p.color, 2.5f, 0.3f)
                it.remove()
                continue
            }
            if (p.life <= 0f || !Geometry.insideArena(p.pos, RaidBalance.ARENA_A, RaidBalance.ARENA_B)) it.remove()
        }
    }

    private fun resolveSeparation() {
        for (f in party) {
            if (!f.alive) continue
            if (boss.state != BossState.DEAD) {
                val toB = f.pos - boss.pos
                val distB = toB.length()
                val minB = RaidBalance.BOSS_RADIUS * 0.9f + RaidBalance.FIGHTER_RADIUS * 0.6f
                if (distB < minB) {
                    val n = if (distB > 0.001f) toB / distB else Vec2(0f, 1f)
                    f.pos = boss.pos + n * minB
                }
            }
            f.pos = Geometry.clampArena(f.pos, RaidBalance.ARENA_A - 0.25f, RaidBalance.ARENA_B - 0.25f)
        }
        for (i in party.indices) {
            for (j in i + 1 until party.size) {
                val a = party[i]
                val b = party[j]
                if (!a.alive || !b.alive) continue
                val d = b.pos - a.pos
                val dist = d.length()
                val minD = RaidBalance.FIGHTER_RADIUS * 1.5f
                if (dist < minD && dist > 0.001f) {
                    val push = d / dist * ((minD - dist) * 0.5f)
                    a.pos = Geometry.clampArena(a.pos - push, RaidBalance.ARENA_A - 0.25f, RaidBalance.ARENA_B - 0.25f)
                    b.pos = Geometry.clampArena(b.pos + push, RaidBalance.ARENA_A - 0.25f, RaidBalance.ARENA_B - 0.25f)
                }
            }
        }
    }

    // ------------------------------------------------------------------ visuals (kept in the sim so tests can inspect them too)

    private fun updateVisuals(dt: Float) {
        if (shakeTime > 0f) {
            shakeTime -= dt
            if (shakeTime <= 0f) {
                shakeTime = 0f
                shakeAmp = 0f
                shakeX = 0f
                shakeY = 0f
            } else {
                val f = (shakeTime / 0.25f).coerceIn(0f, 1f)
                shakeX = (rng.nextFloat() * 2f - 1f) * shakeAmp * f
                shakeY = (rng.nextFloat() * 2f - 1f) * shakeAmp * f * 0.7f
            }
        }
        if (slowMo > 0f) slowMo = max(0f, slowMo - dt)
        val fi = floatTexts.iterator()
        while (fi.hasNext()) {
            val t = fi.next()
            t.life -= dt
            if (t.life <= 0f) fi.remove()
        }
        val pi = particles.iterator()
        while (pi.hasNext()) {
            val p = pi.next()
            p.life -= dt
            p.pos += p.vel * dt
            p.vz -= p.gravity * dt
            p.z += p.vz * dt
            if (p.life <= 0f || p.z < -20f) pi.remove()
        }
        val ai = afterimages.iterator()
        while (ai.hasNext()) {
            val a = ai.next()
            a.life -= dt
            if (a.life <= 0f) ai.remove()
        }
        val bi = bursts.iterator()
        while (bi.hasNext()) {
            val b = bi.next()
            b.life -= dt
            if (b.life <= 0f) bi.remove()
        }
    }

    fun shake(amount: Float) {
        shakeAmp = max(shakeAmp, amount)
        shakeTime = 0.25f
    }

    fun addFloatText(text: String, pos: Vec2, color: Int, size: Float, bold: Boolean = false) {
        if (floatTexts.size > 90) floatTexts.removeAt(0)
        floatTexts.add(FloatText(text, pos, color, size, 0.95f, 0.95f, bold))
    }

    fun spawnParticles(pos: Vec2, count: Int, color: Int, speed: Float, life: Float) {
        if (particles.size > 420) return
        for (i in 0 until count) {
            val a = rng.nextFloat() * (PI.toFloat() * 2f)
            val s = speed * (0.35f + rng.nextFloat() * 0.8f)
            particles.add(
                Particle(
                    pos = pos + Vec2((rng.nextFloat() - 0.5f) * 0.6f, (rng.nextFloat() - 0.5f) * 0.4f),
                    z = 8f + rng.nextFloat() * 30f,
                    vel = Vec2(cos(a) * s, sin(a) * s * 0.6f),
                    vz = 40f + rng.nextFloat() * 120f,
                    life = life * (0.5f + rng.nextFloat() * 0.7f),
                    maxLife = life * 1.2f,
                    size = 3f + rng.nextFloat() * 5f,
                    color = color,
                    gravity = 260f,
                    shape = if (rng.nextFloat() < 0.35f) 1 else 0
                )
            )
        }
    }

    private fun spawnAfterImage(f: Fighter, tint: Int) {
        if (afterimages.size > 48) return
        afterimages.add(
            AfterImage(
                pos = f.pos, facing = f.facing, classId = f.classId, outfit = f.outfit,
                life = 0.30f, maxLife = 0.30f, tint = tint, dodging = f.state == FighterState.DODGE
            )
        )
    }

    // ------------------------------------------------------------------ queries for AI

    fun threateningTelegraphs(pos: Vec2, margin: Float): List<Telegraph> =
        telegraphs.filter { it.shape.containsWithMargin(pos, margin) }

    fun isSafeSpot(pos: Vec2, margin: Float): Boolean {
        if (!Geometry.insideArena(pos, RaidBalance.ARENA_A - 0.3f, RaidBalance.ARENA_B - 0.3f)) return false
        if (pos.distTo(boss.pos) < RaidBalance.BOSS_RADIUS + RaidBalance.FIGHTER_RADIUS + 0.35f) return false
        return telegraphs.none { it.shape.containsWithMargin(pos, margin) }
    }

    companion object {
        val METEOR_OFFSETS = listOf(
            Vec2(0f, 0f), Vec2(2.2f, 0.3f), Vec2(-2.2f, 0.4f), Vec2(0.6f, -1.4f), Vec2(-0.8f, 1.5f)
        )
    }
}
