package com.eclipse.raid.core

import kotlin.math.roundToInt

/** Everything the player owns outside of battle: class, equipped looks, gold and records. */
data class HeroProfile(
    val classKey: String = ClassId.GREATSWORD.key,
    val weaponSkinId: String = "gs_steel",
    val armorThemeId: String = "steel",
    val wingId: String = "none",
    val gold: Int = 0,
    val clears: Int = 0,
    val bestTimeSec: Float = 0f,
    val totalPartBreaks: Int = 0,
    val playerName: String = "비서투"
) {
    val classId: ClassId get() = ClassId.fromKey(classKey)
    val outfit: Outfit get() = Wardrobe.outfitOf(classId, weaponSkinId, armorThemeId, wingId)

    fun withClass(c: ClassId): HeroProfile =
        copy(classKey = c.key, weaponSkinId = Wardrobe.defaultWeapon(c).id)

    fun withWeapon(id: String): HeroProfile = copy(weaponSkinId = Wardrobe.weaponFor(classId, id).id)
    fun withArmor(id: String): HeroProfile = copy(armorThemeId = Wardrobe.armorFor(id).id)
    fun withWing(id: String): HeroProfile = copy(wingId = Wardrobe.wingFor(id).id)
}

/** Stable text codec for SharedPreferences — pure Kotlin so it is unit-testable. */
object ProfileCodec {
    fun encode(p: HeroProfile): String = listOf(
        "v=1",
        "class=${p.classKey}",
        "weapon=${p.weaponSkinId}",
        "armor=${p.armorThemeId}",
        "wing=${p.wingId}",
        "gold=${p.gold}",
        "clears=${p.clears}",
        "best=${p.bestTimeSec}",
        "breaks=${p.totalPartBreaks}",
        "name=${p.playerName}"
    ).joinToString(";")

    fun decode(raw: String?): HeroProfile {
        val d = HeroProfile()
        if (raw.isNullOrBlank()) return d
        val map = HashMap<String, String>()
        for (part in raw.split(';')) {
            val i = part.indexOf('=')
            if (i > 0) map[part.substring(0, i)] = part.substring(i + 1)
        }
        val cls = ClassId.fromKey(map["class"])
        return HeroProfile(
            classKey = cls.key,
            weaponSkinId = Wardrobe.weaponFor(cls, map["weapon"]).id,
            armorThemeId = Wardrobe.armorFor(map["armor"]).id,
            wingId = Wardrobe.wingFor(map["wing"]).id,
            gold = (map["gold"]?.toIntOrNull() ?: d.gold).coerceAtLeast(0),
            clears = (map["clears"]?.toIntOrNull() ?: d.clears).coerceAtLeast(0),
            bestTimeSec = (map["best"]?.toFloatOrNull() ?: d.bestTimeSec).coerceAtLeast(0f),
            totalPartBreaks = (map["breaks"]?.toIntOrNull() ?: d.totalPartBreaks).coerceAtLeast(0),
            playerName = map["name"]?.takeIf { it.isNotBlank() } ?: d.playerName
        )
    }

    fun applyResult(p: HeroProfile, result: RaidResult): HeroProfile {
        val gold = p.gold + result.goldReward
        if (!result.victory) return p.copy(gold = gold)
        val best = if (p.bestTimeSec <= 0f) result.timeSec else minOf(p.bestTimeSec, result.timeSec)
        return p.copy(
            gold = gold,
            clears = p.clears + 1,
            bestTimeSec = best,
            totalPartBreaks = p.totalPartBreaks + result.partBreaks
        )
    }

    fun mmss(sec: Float): String {
        val total = sec.roundToInt().coerceAtLeast(0)
        return "%d:%02d".format(total / 60, total % 60)
    }
}
