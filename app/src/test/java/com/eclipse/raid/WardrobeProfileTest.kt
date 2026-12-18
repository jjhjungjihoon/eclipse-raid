package com.eclipse.raid

import com.eclipse.raid.core.ClassId
import com.eclipse.raid.core.FighterDamage
import com.eclipse.raid.core.Grade
import com.eclipse.raid.core.HeroProfile
import com.eclipse.raid.core.ProfileCodec
import com.eclipse.raid.core.RaidResult
import com.eclipse.raid.core.Wardrobe
import com.eclipse.raid.core.WingKind
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class WardrobeProfileTest {

    @Test
    fun everyClassHasFiveWeaponSkinsWithUniqueIds() {
        for (c in ClassId.entries) {
            val skins = Wardrobe.weaponSkinsFor(c)
            assertEquals(5, skins.size)
            assertTrue(skins.any { it.grade == Grade.MYTHIC })
            assertTrue(skins.any { it.grade == Grade.COMMON })
        }
        val ids = Wardrobe.weaponSkins.map { it.id }
        assertEquals(ids.size, ids.toSet().size)
    }

    @Test
    fun weaponLookupFallsBackToClassDefault() {
        val gs = Wardrobe.weaponFor(ClassId.GREATSWORD, "tb_azure") // wrong class -> default
        assertEquals("gs_steel", gs.id)
        val picked = Wardrobe.weaponFor(ClassId.TWINBLADE, "tb_blood")
        assertEquals("tb_blood", picked.id)
        assertEquals("steel", Wardrobe.armorFor("no-such-theme").id)
        assertEquals("none", Wardrobe.wingFor("no-such-wing").id)
    }

    @Test
    fun armorTintMatrixIsNullForSteelAndValidForColoredThemes() {
        assertNull(Wardrobe.armorTintMatrix(Wardrobe.armorFor("steel")))
        for (theme in Wardrobe.armorThemes.filter { it.id != "steel" }) {
            val m = Wardrobe.armorTintMatrix(theme)
            assertNotNull(m)
            assertEquals(20, m!!.size)
            // alpha row must stay identity
            assertEquals(1f, m[18], 1e-6f)
            assertEquals(0f, m[15], 1e-6f)
        }
        val wings = Wardrobe.wingItems.filter { it.kind == WingKind.WINGS }
        assertTrue(wings.size >= 3)
        assertTrue(Wardrobe.wingItems.any { it.kind == WingKind.AURA })
    }

    @Test
    fun outfitUsesSelectedCosmetics() {
        val o = Wardrobe.outfitOf(ClassId.MAGE, "mg_void", "violet", "wing_eclipse")
        assertEquals("mg_void", o.weapon.id)
        assertEquals("violet", o.armor.id)
        assertEquals("wing_eclipse", o.wing.id)
        assertEquals(WingKind.WINGS, o.wing.kind)
    }

    @Test
    fun profileRoundTripAndClassSwitch() {
        val p = HeroProfile()
            .withClass(ClassId.TWINBLADE)
            .withWeapon("tb_storm")
            .withArmor("crimson")
            .withWing("wing_seraph")
            .copy(gold = 4200, clears = 3, bestTimeSec = 92.5f, totalPartBreaks = 7)
        val decoded = ProfileCodec.decode(ProfileCodec.encode(p))
        assertEquals(p, decoded)
        // switching class resets the weapon to that class's default
        val mage = p.withClass(ClassId.MAGE)
        assertEquals("mage", mage.classKey)
        assertEquals("mg_azure", mage.weaponSkinId)
        assertEquals("crimson", mage.armorThemeId)
    }

    @Test
    fun decodeToleratesGarbageAndUnknownIds() {
        val def = ProfileCodec.decode(null)
        assertEquals(ClassId.GREATSWORD, def.classId)
        val fromJunk = ProfileCodec.decode("class=nope;weapon=xx;armor=yy;wing=zz;gold=-5;clears=abc")
        assertEquals(ClassId.GREATSWORD, fromJunk.classId)
        assertEquals("gs_steel", fromJunk.weaponSkinId)
        assertEquals("steel", fromJunk.armorThemeId)
        assertEquals("none", fromJunk.wingId)
        assertEquals(0, fromJunk.gold)
        assertEquals(0, fromJunk.clears)
    }

    @Test
    fun applyResultAddsGoldRecordsAndIgnoresDefeatRecords() {
        val base = HeroProfile(gold = 100, clears = 1, bestTimeSec = 120f, totalPartBreaks = 2)
        val win = RaidResult(
            victory = true, timeSec = 88f, totalDamage = 60000f, partBreaks = 3, revives = 1,
            goldReward = 2200, mvpName = "카이", mvpClass = ClassId.TWINBLADE,
            breakdown = listOf(FighterDamage(0, "비서투", ClassId.GREATSWORD, true, 25000f, 1))
        )
        val afterWin = ProfileCodec.applyResult(base, win)
        assertEquals(2300, afterWin.gold)
        assertEquals(2, afterWin.clears)
        assertEquals(88f, afterWin.bestTimeSec, 0.01f)
        assertEquals(5, afterWin.totalPartBreaks)

        val slowerWin = win.copy(timeSec = 150f, goldReward = 500)
        val afterSecond = ProfileCodec.applyResult(afterWin, slowerWin)
        assertEquals(88f, afterSecond.bestTimeSec, 0.01f) // keeps the faster record

        val lose = win.copy(victory = false, goldReward = 150)
        val afterLose = ProfileCodec.applyResult(base, lose)
        assertEquals(250, afterLose.gold)
        assertEquals(1, afterLose.clears)
        assertEquals(120f, afterLose.bestTimeSec, 0.01f)
        assertFalse(afterLose.clears == 2)
    }

    @Test
    fun mmssFormatsTime() {
        assertEquals("0:00", ProfileCodec.mmss(0f))
        assertEquals("1:28", ProfileCodec.mmss(88f))
        assertEquals("3:05", ProfileCodec.mmss(184.6f))
    }
}
