package com.eclipse.raid.battle

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import androidx.annotation.DrawableRes
import com.eclipse.raid.R
import com.eclipse.raid.core.ClassId
import java.util.HashMap

/** Decodes and caches every bitmap asset (avatars, battle sprites, portraits, boss art, lobby backdrop). */
object Art {
    private var appContext: Context? = null
    private val cache = HashMap<Int, Bitmap>()

    fun init(context: Context) {
        appContext = context.applicationContext
    }

    fun bitmap(@DrawableRes res: Int): Bitmap {
        cache[res]?.let { if (!it.isRecycled) return it }
        val ctx = appContext ?: error("Art.init not called")
        val opts = BitmapFactory.Options().apply {
            inScaled = false
            inPreferredConfig = Bitmap.Config.ARGB_8888
        }
        val bmp = BitmapFactory.decodeResource(ctx.resources, res, opts)
        cache[res] = bmp
        return bmp
    }

    /** High resolution original anime avatar (full body). */
    fun avatar(c: ClassId): Bitmap = when (c) {
        ClassId.GREATSWORD -> bitmap(R.drawable.raid_avatar_greatsword)
        ClassId.TWINBLADE -> bitmap(R.drawable.raid_avatar_twinblade)
        ClassId.MAGE -> bitmap(R.drawable.raid_avatar_mage)
    }

    /** Transparent quarter-view battle sprite cut from the avatar art. */
    fun battleSprite(c: ClassId): Bitmap = when (c) {
        ClassId.GREATSWORD -> bitmap(R.drawable.battle_greatsword)
        ClassId.TWINBLADE -> bitmap(R.drawable.battle_twinblade)
        ClassId.MAGE -> bitmap(R.drawable.battle_mage)
    }

    /** Square head-crop portrait for HUD frames and class cards. */
    fun portrait(c: ClassId): Bitmap = when (c) {
        ClassId.GREATSWORD -> bitmap(R.drawable.portrait_greatsword)
        ClassId.TWINBLADE -> bitmap(R.drawable.portrait_twinblade)
        ClassId.MAGE -> bitmap(R.drawable.portrait_mage)
    }

    fun boss(): Bitmap = bitmap(R.drawable.boss_fenrir)

    fun lobbyBg(): Bitmap = bitmap(R.drawable.lobby_bg)
}
