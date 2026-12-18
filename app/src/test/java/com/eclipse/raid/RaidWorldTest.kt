package com.eclipse.raid

import com.eclipse.raid.core.BossAttackKind
import com.eclipse.raid.core.BossState
import com.eclipse.raid.core.CircleShape
import com.eclipse.raid.core.ClassId
import com.eclipse.raid.core.FighterState
import com.eclipse.raid.core.Geometry
import com.eclipse.raid.core.HeroProfile
import com.eclipse.raid.core.LaneShape
import com.eclipse.raid.core.PlayerInput
import com.eclipse.raid.core.RaidBalance
import com.eclipse.raid.core.RaidWorld
import com.eclipse.raid.core.Telegraph
import com.eclipse.raid.core.Vec2
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.roundToInt

class RaidWorldTest {
    private val dt = 1f / 60f

    private fun step(world: RaidWorld, seconds: Float, input: PlayerInput = PlayerInput()) {
        val n = (seconds / dt).roundToInt()
        repeat(n) { world.update(dt, input) }
    }

    @Test
    fun partyIsPlayerPlusThreeAiWithAllRoles() {
        val w = RaidWorld(HeroProfile(classKey = "twinblade"))
        assertEquals(4, w.party.size)
        assertEquals(3, w.aiControllers.size)
        assertTrue(w.player.isPlayer)
        assertEquals(ClassId.TWINBLADE, w.player.classId)
        val aiClasses = w.party.drop(1).map { it.classId }
        assertEquals(listOf(ClassId.GREATSWORD, ClassId.TWINBLADE, ClassId.MAGE), aiClasses)
        assertEquals(RaidBalance.BOSS_NAME, w.boss.name)
        assertEquals(3, w.boss.parts.size)
        assertTrue(w.boss.parts.any { it.name == "송곳니" })
        assertTrue(w.boss.parts.any { it.name == "사슬 갑옷" })
    }

    @Test
    fun greatswordChainsThreeComboHits() {
        val w = RaidWorld(HeroProfile(classKey = "greatsword"))
        w.boss.cooldown = 999f
        val p = w.player
        p.pos = w.boss.pos + Vec2(0f, 3.0f)
        p.facing = Vec2(0f, -1f)
        val seen = LinkedHashSet<String>()
        val input = PlayerInput(attackHeld = true)
        var guard = 0
        while (guard++ < 600) {
            w.update(dt, input)
            p.attack?.let { seen.add(it.id) }
            if (seen.size >= 3 && p.attack == null) break
        }
        assertEquals(listOf("gs_c0", "gs_c1", "gs_c2"), seen.toList())
        assertTrue(p.damageDealt > 0f)
        assertTrue(w.boss.hp < w.boss.maxHp)
    }

    @Test
    fun dodgeCostsStaminaAndBlocksDamageDuringIFrames() {
        val w = RaidWorld(HeroProfile(classKey = "twinblade"))
        w.boss.cooldown = 999f
        val p = w.player
        assertEquals(RaidBalance.STAMINA_MAX, p.stamina, 0.01f)
        assertTrue(w.requestDodgeDir(p, Vec2(1f, 0f)))
        assertEquals(FighterState.DODGE, p.state)
        assertEquals(RaidBalance.STAMINA_MAX - RaidBalance.DODGE_COST, p.stamina, 0.01f)
        // second dodge is blocked while cooling down
        assertFalse(w.requestDodgeDir(p, Vec2(1f, 0f)))
        // move into the i-frame window
        repeat(6) { w.update(dt, PlayerInput()) }
        assertTrue(p.stateTime in RaidBalance.DODGE_IFRAME_START..RaidBalance.DODGE_IFRAME_END)
        val hpBefore = p.hp
        assertFalse(w.hitFighter(p, 300f, Vec2(1f, 0f), 5f))
        assertEquals(hpBefore, p.hp, 0.01f)
        // once the roll is over, the same hit lands
        step(w, 0.4f)
        assertEquals(FighterState.IDLE, p.state)
        assertTrue(w.hitFighter(p, 300f, Vec2(1f, 0f), 5f))
        assertEquals(hpBefore - 300f, p.hp, 0.01f)
        // stamina regenerates after the delay
        step(w, 1.5f)
        assertTrue(p.stamina > RaidBalance.STAMINA_MAX - RaidBalance.DODGE_COST + 5f)
    }

    @Test
    fun skillCooldownGatesAndUltimateNeedsFullGauge() {
        val w = RaidWorld(HeroProfile(classKey = "greatsword"))
        w.boss.cooldown = 999f
        val p = w.player
        p.pos = w.boss.pos + Vec2(0f, 3.0f)
        p.facing = Vec2(0f, -1f)
        assertTrue(w.requestSkill1(p))
        assertTrue(p.skill1Cooldown > 0f)
        step(w, 1.2f)
        assertFalse(w.requestSkill1(p))
        assertFalse(w.requestUlt(p)) // gauge not full
        p.ult = RaidBalance.ULT_MAX
        assertTrue(w.requestUlt(p))
        assertEquals(0f, p.ult, 0.001f)
        assertTrue(p.invuln > 0f) // ult has invulnerable windup
        step(w, 2.0f)
        assertTrue(p.damageDealt > 800f)
        assertTrue(p.invuln <= 0f)
    }

    @Test
    fun partBreakStunsBossAndAddsStagger() {
        val w = RaidWorld(HeroProfile(classKey = "greatsword"))
        w.boss.cooldown = 999f
        val fang = w.boss.parts.first { it.id == "fang" }
        val anchor = w.boss.partPos(fang)
        w.hitBoss(w.player, 20000f, 2f, 0f, anchor, anchor, false, false)
        assertTrue(fang.broken)
        assertEquals(1, w.partBreaks)
        assertEquals(BossState.STUNNED, w.boss.state)
        assertTrue(w.boss.stagger > 0f)
        assertTrue(w.boss.stagger >= w.boss.staggerMax * RaidBalance.PART_BREAK_STAGGER_RATIO - 0.01f)
        // a broken part no longer soaks damage, and the boss takes bonus damage for each broken part
        val aliveBefore = w.boss.aliveParts().size
        assertEquals(2, aliveBefore)
        val hit = w.hitBoss(w.player, 100f, 0f, 0f, w.boss.pos, w.boss.pos, false, false)
        assertTrue(hit >= 100f * (1f + RaidBalance.BROKEN_PART_TAKEN_BONUS) - 0.01f)
    }

    @Test
    fun staggerTriggersGroggyThatBlocksAttacksAndAmplifiesDamage() {
        val w = RaidWorld(HeroProfile(classKey = "twinblade"))
        w.boss.cooldown = 999f
        w.boss.stagger = w.boss.staggerMax - 10f
        w.hitBoss(w.player, 1f, 0f, 50f, w.boss.pos, w.boss.pos, false, false)
        assertEquals(BossState.GROGGY, w.boss.state)
        assertEquals(0f, w.boss.stagger, 0.01f)
        assertEquals(RaidBalance.GROGGY_TIME, w.boss.groggyTimer, 0.001f)
        assertTrue(w.telegraphs.isEmpty())
        val dealt = w.hitBoss(w.player, 100f, 0f, 0f, w.boss.pos, w.boss.pos, false, false)
        assertTrue(dealt >= 100f * RaidBalance.GROGGY_TAKEN_MULT - 0.01f)
        // during groggy the boss creates no telegraphs at all
        var sawTelegraph = false
        repeat(60 * 3) {
            w.update(dt, PlayerInput())
            if (w.telegraphs.isNotEmpty()) sawTelegraph = true
        }
        assertFalse(sawTelegraph)
        assertEquals(BossState.GROGGY, w.boss.state)
    }

    @Test
    fun phaseTwoAtHalfHealthAndVictoryEndsRaid() {
        val w = RaidWorld(HeroProfile(classKey = "mage"))
        w.boss.cooldown = 999f
        w.boss.hp = w.boss.maxHp * 0.52f
        w.hitBoss(w.player, w.boss.maxHp * 0.05f, 0f, 0f, w.boss.pos, w.boss.pos, false, false)
        assertEquals(2, w.boss.phase)
        val hpNow = w.boss.hp
        w.hitBoss(w.player, hpNow + 1000f, 0f, 0f, w.boss.pos, w.boss.pos, false, false)
        assertTrue(w.boss.isDead)
        assertTrue(w.telegraphs.isEmpty())
        val res = w.result
        assertNotNull(res)
        assertTrue(res!!.victory)
        assertTrue(res.goldReward >= 1000)
        assertEquals(w.totalDamage, res.totalDamage, 0.01f)
        assertEquals(4, res.breakdown.size)
    }

    @Test
    fun defeatWhenEveryoneIsDowned() {
        val w = RaidWorld(HeroProfile())
        w.boss.cooldown = 999f
        for (f in w.party) {
            w.hitFighter(f, 99999f, Vec2(0f, 1f), 2f)
        }
        val res = w.result
        assertNotNull(res)
        assertFalse(res!!.victory)
        assertTrue(w.party.none { it.alive })
    }

    @Test
    fun shockwaveTelegraphDamagesIdleFighterWhenTimerRunsOut() {
        val w = RaidWorld(HeroProfile(classKey = "greatsword"))
        w.player.pos = w.boss.pos + Vec2(0f, 3.2f)
        w.startBossAttack(BossAttackKind.SHOCKWAVE)
        assertEquals(BossState.TELEGRAPH, w.boss.state)
        assertEquals(1, w.telegraphs.size)
        val t = w.telegraphs.first()
        assertEquals(BossAttackKind.SHOCKWAVE, t.kind)
        assertTrue(t.shape is CircleShape)
        val hpBefore = w.player.hp
        step(w, RaidBalance.BOSS_SHOCK_WINDUP + 0.05f)
        assertTrue(w.player.hp < hpBefore)
        assertTrue(w.telegraphs.isEmpty())
        assertEquals(BossState.RECOVER, w.boss.state)
    }

    @Test
    fun chargeUsesLaneTelegraphAndMovesBossForward() {
        val w = RaidWorld(HeroProfile(classKey = "greatsword"))
        w.player.pos = w.boss.pos + Vec2(0f, 3.4f)
        w.startBossAttack(BossAttackKind.CHARGE)
        assertTrue(w.telegraphs.isNotEmpty())
        assertTrue(w.telegraphs.first().shape is LaneShape)
        val before = w.boss.pos
        step(w, RaidBalance.BOSS_CHARGE_WINDUP + 0.05f)
        assertEquals(BossState.CHARGING, w.boss.state)
        step(w, 0.7f)
        assertTrue(w.boss.pos.distTo(before) > 3f)
        assertTrue(w.boss.state == BossState.RECOVER || w.boss.state == BossState.IDLE)
        assertTrue(w.boss.exposed >= 0f)
    }

    @Test
    fun aiPicksSafeSpotAndDodgeRollsOutOfTelegraph() {
        val w = RaidWorld(HeroProfile(classKey = "twinblade"))
        w.boss.cooldown = 999f
        val ai = w.party[1]
        val ctrl = w.aiControllers.first { it.fighterId == ai.id }
        ai.pos = w.boss.pos + Vec2(0f, 3.0f)
        val shape = CircleShape(w.boss.pos, RaidBalance.BOSS_SHOCK_RADIUS)
        w.telegraphs.add(Telegraph(BossAttackKind.SHOCKWAVE, shape, 0.44f, 1.35f, 320f, 8f, w.boss.pos))
        val dir = ctrl.pickEscapeDir(w, ai)
        val cand = Geometry.clampArena(ai.pos + dir * RaidBalance.DODGE_DISTANCE, RaidBalance.ARENA_A - 0.3f, RaidBalance.ARENA_B - 0.3f)
        assertFalse(shape.containsWithMargin(cand, 0.3f))
        // with the timer nearly done the AI rolls immediately
        ctrl.think(w, dt)
        assertEquals(FighterState.DODGE, ai.state)
        step(w, 0.36f)
        assertFalse(shape.containsWithMargin(ai.pos, 0.1f))
    }

    @Test
    fun aiRunsOverAndRevivesDownedAlly() {
        val w = RaidWorld(HeroProfile(classKey = "greatsword"))
        w.boss.state = BossState.GROGGY
        w.boss.groggyTimer = 30f
        val victim = w.party[2] // twinblade AI
        victim.hp = 0f
        victim.downed = true
        victim.state = FighterState.DOWNED
        victim.downedTimer = 12f
        victim.reviveProgress = 0f
        victim.pos = Vec2(-2f, 2f)
        w.player.pos = Vec2(9f, 4.4f)
        step(w, 6f)
        assertTrue(victim.alive)
        assertTrue(w.revivesTotal >= 1)
        assertTrue(victim.hp > 0f && victim.hp <= victim.maxHp * RaidBalance.REVIVE_HP_RATIO + 0.01f)
        assertTrue(w.party.any { it.revivesDone >= 1 })
    }

    @Test
    fun mageProjectileAndRuneHazardDealDamage() {
        val w = RaidWorld(HeroProfile(classKey = "mage"))
        w.boss.cooldown = 999f
        val p = w.player
        p.pos = w.boss.pos + Vec2(0f, 4.2f)
        p.facing = (w.boss.pos - p.pos).normalized()
        assertTrue(w.requestAttack(p))
        step(w, 1.5f)
        assertTrue(p.damageDealt > 0f)
        val before = p.damageDealt
        p.pos = w.boss.pos + Vec2(0f, 4.2f)
        assertTrue(w.requestSkill1(p))
        step(w, 1.5f)
        assertTrue(p.damageDealt > before)
    }

    @Test
    fun idlePartylessRunStillPlaysOutWithAiDamageAndNoCrash() {
        val w = RaidWorld(HeroProfile(classKey = "twinblade"))
        var aiAttacked = false
        val input = PlayerInput()
        repeat(60 * 20) {
            w.update(dt, input)
            for (f in w.party) if (!f.isPlayer && f.state == FighterState.ATTACK) aiAttacked = true
        }
        assertTrue(aiAttacked)
        assertTrue(w.totalDamage > 1000f)
        assertEquals(0f, w.player.damageDealt, 0.01f)
        assertTrue(w.raidTime >= 19.9f)
        assertTrue(w.party.any { it.alive })
    }

    @Test
    fun timeLimitEndsInDefeat() {
        val w = RaidWorld(HeroProfile())
        w.boss.cooldown = 999f
        w.raidTime = RaidBalance.RAID_TIME_LIMIT - 0.2f
        step(w, 0.5f)
        assertNotNull(w.result)
        assertFalse(w.result!!.victory)
    }
}
