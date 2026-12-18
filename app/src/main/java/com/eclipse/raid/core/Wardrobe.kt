package com.eclipse.raid.core

/** Cosmetic rarity. Colors are ARGB ints shared by XML-free paint code and UI tinting. */
enum class Grade(val label: String, val color: Int) {
    COMMON("일반", 0xFFB9C6D8.toInt()),
    RARE("희귀", 0xFF4FA8FF.toInt()),
    EPIC("영웅", 0xFFB47CFF.toInt()),
    LEGENDARY("전설", 0xFFFFB347.toInt()),
    MYTHIC("신화", 0xFFFF5577.toInt())
}

data class WeaponSkin(
    val id: String,
    val classKey: String,
    val name: String,
    val grade: Grade,
    /** Slash trail / bolt body color. */
    val mainColor: Int,
    /** Secondary glow / aura color. */
    val glowColor: Int
)

data class ArmorTheme(val id: String, val name: String, val grade: Grade, val color: Int)

enum class WingKind { NONE, AURA, WINGS }

data class WingItem(
    val id: String,
    val name: String,
    val grade: Grade,
    val kind: WingKind,
    val primary: Int,
    val secondary: Int
)

/** The equipped look of one fighter: weapon skin + armor color theme + wing/aura. */
data class Outfit(val weapon: WeaponSkin, val armor: ArmorTheme, val wing: WingItem)

/**
 * All avatar cosmetics. Pure Kotlin so the selection/tint logic is unit-testable on the JVM.
 */
object Wardrobe {

    val weaponSkins: List<WeaponSkin> = listOf(
        // 대검 여전사
        WeaponSkin("gs_steel", "greatsword", "강철의 대검", Grade.COMMON, 0xFFDCE8FF.toInt(), 0xFF9BC4FF.toInt()),
        WeaponSkin("gs_flame", "greatsword", "홍염의 대검", Grade.RARE, 0xFFFF7A3D.toInt(), 0xFFFF5B2E.toInt()),
        WeaponSkin("gs_frost", "greatsword", "서리결의 대검", Grade.EPIC, 0xFF7FE9FF.toInt(), 0xFF49C8FF.toInt()),
        WeaponSkin("gs_abyss", "greatsword", "심연의 대검", Grade.LEGENDARY, 0xFFC26BFF.toInt(), 0xFF9A4DFF.toInt()),
        WeaponSkin("gs_dawn", "greatsword", "여명의 성검", Grade.MYTHIC, 0xFFFFD86B.toInt(), 0xFFFFB02E.toInt()),
        // 쌍검 어쌔신
        WeaponSkin("tb_azure", "twinblade", "청아 쌍검", Grade.COMMON, 0xFF7FE8FF.toInt(), 0xFF39C6FF.toInt()),
        WeaponSkin("tb_venom", "twinblade", "맹독 쌍검", Grade.RARE, 0xFF8CFF6B.toInt(), 0xFF4BE04A.toInt()),
        WeaponSkin("tb_blood", "twinblade", "혈염 쌍검", Grade.EPIC, 0xFFFF5A6B.toInt(), 0xFFE02E49.toInt()),
        WeaponSkin("tb_storm", "twinblade", "뇌광 쌍검", Grade.LEGENDARY, 0xFFE6D8FF.toInt(), 0xFFB07CFF.toInt()),
        WeaponSkin("tb_eclipse", "twinblade", "월식 쌍검", Grade.MYTHIC, 0xFFFFF3B0.toInt(), 0xFF9A6BFF.toInt()),
        // 배틀 메이지
        WeaponSkin("mg_azure", "mage", "청람의 홀", Grade.COMMON, 0xFF7FC8FF.toInt(), 0xFF4FA8FF.toInt()),
        WeaponSkin("mg_ember", "mage", "화염 마도장", Grade.RARE, 0xFFFF9A4D.toInt(), 0xFFFF6B2E.toInt()),
        WeaponSkin("mg_frost", "mage", "서리 룬스태프", Grade.EPIC, 0xFF9FF0FF.toInt(), 0xFF58D0FF.toInt()),
        WeaponSkin("mg_void", "mage", "공허의 홀", Grade.LEGENDARY, 0xFFC98BFF.toInt(), 0xFF9B4DFF.toInt()),
        WeaponSkin("mg_celestial", "mage", "천상의 성광", Grade.MYTHIC, 0xFFFFE08A.toInt(), 0xFFFFC24A.toInt()),
    )

    val armorThemes: List<ArmorTheme> = listOf(
        ArmorTheme("steel", "강철의 방어구", Grade.COMMON, 0xFF9FB4CE.toInt()),
        ArmorTheme("cobalt", "코발트 블루", Grade.RARE, 0xFF3D7BFF.toInt()),
        ArmorTheme("crimson", "크림슨 레드", Grade.RARE, 0xFFD8354A.toInt()),
        ArmorTheme("emerald", "에메랄드 가디언", Grade.EPIC, 0xFF2ECC8F.toInt()),
        ArmorTheme("violet", "미드나이트 바이올렛", Grade.EPIC, 0xFF8B5CFF.toInt()),
        ArmorTheme("gilded", "골드 선라이즈", Grade.LEGENDARY, 0xFFF2C14E.toInt()),
    )

    val wingItems: List<WingItem> = listOf(
        WingItem("none", "없음", Grade.COMMON, WingKind.NONE, 0, 0),
        WingItem("aura_flame", "불꽃의 오라", Grade.RARE, WingKind.AURA, 0xFFFF7A3D.toInt(), 0xFFFFD24A.toInt()),
        WingItem("aura_frost", "서리 오라", Grade.RARE, WingKind.AURA, 0xFF7FE9FF.toInt(), 0xFFB8F4FF.toInt()),
        WingItem("aura_void", "심연의 오라", Grade.EPIC, WingKind.AURA, 0xFFB06BFF.toInt(), 0xFF6FD8FF.toInt()),
        WingItem("wing_frost", "서리 날개", Grade.EPIC, WingKind.WINGS, 0xFF9FEFFF.toInt(), 0xFF4BB8FF.toInt()),
        WingItem("wing_seraph", "세라핌의 날개", Grade.LEGENDARY, WingKind.WINGS, 0xFFFFF1C4.toInt(), 0xFFFFC24A.toInt()),
        WingItem("wing_abyss", "심연의 날개", Grade.LEGENDARY, WingKind.WINGS, 0xFFA75CFF.toInt(), 0xFF3C1E7A.toInt()),
        WingItem("wing_eclipse", "월식의 날개", Grade.MYTHIC, WingKind.WINGS, 0xFFF2D98A.toInt(), 0xFF8B5CFF.toInt()),
    )

    fun weaponSkinsFor(classId: ClassId): List<WeaponSkin> = weaponSkins.filter { it.classKey == classId.key }

    fun defaultWeapon(classId: ClassId): WeaponSkin = weaponSkins.first { it.classKey == classId.key }

    fun weaponFor(classId: ClassId, id: String?): WeaponSkin =
        weaponSkins.firstOrNull { it.id == id && it.classKey == classId.key } ?: defaultWeapon(classId)

    fun armorFor(id: String?): ArmorTheme =
        armorThemes.firstOrNull { it.id == id } ?: armorThemes.first()

    fun wingFor(id: String?): WingItem =
        wingItems.firstOrNull { it.id == id } ?: wingItems.first()

    fun outfitOf(classId: ClassId, weaponId: String?, armorId: String?, wingId: String?): Outfit =
        Outfit(weaponFor(classId, weaponId), armorFor(armorId), wingFor(wingId))

    /**
     * Soft hue-recolor matrix that shifts the avatar toward the armor theme's color while keeping
     * luminance. Returns null for the default "steel" look (no recolor at all).
     */
    fun armorTintMatrix(theme: ArmorTheme, strength: Float = 0.26f): FloatArray? {
        if (theme.id == "steel") return null
        val r = ((theme.color shr 16) and 0xFF) / 255f
        val g = ((theme.color shr 8) and 0xFF) / 255f
        val b = (theme.color and 0xFF) / 255f
        val lumT = 0.3f * r + 0.59f * g + 0.11f * b
        if (lumT < 0.01f) return null
        val tr = r / lumT
        val tg = g / lumT
        val tb = b / lumT
        val k = strength
        val oneMinus = 1f - k
        // Row-major 4x5 ColorMatrix
        return floatArrayOf(
            oneMinus + k * 0.30f * tr, k * 0.59f * tr, k * 0.11f * tr, 0f, 0f,
            k * 0.30f * tg, oneMinus + k * 0.59f * tg, k * 0.11f * tg, 0f, 0f,
            k * 0.30f * tb, k * 0.59f * tb, oneMinus + k * 0.11f * tb, 0f, 0f,
            0f, 0f, 0f, 1f, 0f
        )
    }
}
