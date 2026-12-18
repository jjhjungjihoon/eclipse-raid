package com.eclipse.raid.ui

import android.content.Context
import android.graphics.Canvas
import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.util.AttributeSet
import android.view.View
import com.eclipse.raid.battle.Art
import com.eclipse.raid.core.HeroProfile
import com.eclipse.raid.core.Wardrobe
import com.eclipse.raid.core.WingItem
import com.eclipse.raid.core.WingKind
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

/**
 * Live avatar preview used by the lobby hero card and the wardrobe.
 * Shows the equipped class sprite with its armor color theme, wings/aura, rotating aura ring,
 * rising sparks and an ornate frame whose color follows the equipped cosmetics.
 */
class AvatarShowcaseView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null
) : View(context, attrs) {

    private var profile: HeroProfile = HeroProfile()
    private var time = 0f
    private var animating = false

    private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val stroke = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE }
    private val spritePaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val matrix = ColorMatrix()

    private val runner = object : Runnable {
        override fun run() {
            if (!animating) return
            time += 0.033f
            invalidate()
            postDelayed(this, 33)
        }
    }

    fun setProfile(p: HeroProfile) {
        profile = p
        updateTint()
        invalidate()
    }

    private fun updateTint() {
        val m = Wardrobe.armorTintMatrix(profile.outfit.armor)
        if (m == null) {
            spritePaint.colorFilter = null
        } else {
            matrix.set(m)
            spritePaint.colorFilter = ColorMatrixColorFilter(matrix)
        }
    }

    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        animating = true
        removeCallbacks(runner)
        postDelayed(runner, 33)
    }

    override fun onDetachedFromWindow() {
        animating = false
        removeCallbacks(runner)
        super.onDetachedFromWindow()
    }

    override fun onVisibilityChanged(changedView: View, visibility: Int) {
        super.onVisibilityChanged(changedView, visibility)
        if (!isAttachedToWindow) return
        animating = visibility == VISIBLE
        removeCallbacks(runner)
        if (animating) postDelayed(runner, 33)
    }

    override fun onDraw(canvas: Canvas) {
        val w = width.toFloat()
        val h = height.toFloat()
        if (w <= 0f || h <= 0f) return
        val cx = w / 2f
        val outfit = profile.outfit
        val themeColor = if (outfit.armor.id == "steel") 0xFF9FB4CE.toInt() else outfit.armor.color
        val weaponColor = outfit.weapon.glowColor
        val wing = outfit.wing

        val rect = RectF(0f, 0f, w, h)
        val r = min(w, h) * 0.06f

        // backdrop
        paint.style = Paint.Style.FILL
        paint.shader = LinearGradient(
            0f, 0f, 0f, h,
            intArrayOf(0xFF1E1A3C.toInt(), 0xFF100E22.toInt(), 0xFF0A0914.toInt()), null, Shader.TileMode.CLAMP
        )
        canvas.drawRoundRect(rect, r, r, paint)
        paint.shader = RadialGradient(
            cx, h * 0.40f, max(w, h) * 0.55f,
            intArrayOf(withAlpha(weaponColor, 80), 0x00000000), null, Shader.TileMode.CLAMP
        )
        canvas.drawRoundRect(rect, r, r, paint)
        paint.shader = null

        // floor glow under the character
        val feetY = h * 0.90f
        canvas.save()
        canvas.scale(1f, 0.30f)
        val gy = feetY / 0.30f
        paint.shader = RadialGradient(
            cx, gy, w * 0.42f,
            intArrayOf(withAlpha(weaponColor, 140), 0x00000000), null, Shader.TileMode.CLAMP
        )
        canvas.drawCircle(cx, gy, w * 0.42f, paint)
        paint.shader = null
        canvas.restore()

        // rotating aura ring at the feet
        val auraColor = if (wing.kind != WingKind.NONE) wing.primary else weaponColor
        canvas.save()
        canvas.translate(cx, feetY)
        canvas.scale(1f, 0.34f)
        stroke.strokeWidth = max(2f, w * 0.007f)
        stroke.color = withAlpha(auraColor, 160)
        canvas.drawCircle(0f, 0f, w * 0.27f, stroke)
        stroke.strokeWidth = max(4f, w * 0.014f)
        stroke.color = withAlpha(auraColor, 90)
        val arc = RectF(-w * 0.31f, -w * 0.31f, w * 0.31f, w * 0.31f)
        canvas.drawArc(arc, time * 55f, 115f, false, stroke)
        canvas.drawArc(arc, time * 55f + 190f, 70f, false, stroke)
        canvas.restore()

        val bob = sin(time * 2.1f) * h * 0.008f
        val spriteH = h * 0.80f
        val spriteBottom = h * 0.92f + bob

        // wings behind the character
        if (wing.kind == WingKind.WINGS) {
            drawWings(canvas, cx, h * 0.47f + bob * 0.5f, w * 0.30f, wing, time)
        }

        // aura sparks
        if (wing.kind != WingKind.NONE) {
            drawSparks(canvas, cx, feetY, w, h, wing, time)
        }

        // character sprite (transparent battle sprite cut from the high-res avatar)
        val bmp = Art.battleSprite(profile.classId)
        val sc = spriteH / bmp.height
        val dw = bmp.width * sc
        val left = cx - dw / 2f
        val dst = RectF(left, spriteBottom - spriteH, left + dw, spriteBottom)
        spritePaint.alpha = 255
        canvas.drawBitmap(bmp, null, dst, spritePaint)

        // soft dark ground shadow under the feet (covers the baked sprite shadow)
        canvas.save()
        canvas.scale(1f, 0.26f)
        val sy2 = (feetY + 4f) / 0.26f
        paint.shader = RadialGradient(
            cx, sy2, w * 0.30f,
            intArrayOf(0xCC05040C.toInt(), 0x6605040C, 0x0005040C), floatArrayOf(0f, 0.6f, 1f), Shader.TileMode.CLAMP
        )
        canvas.drawCircle(cx, sy2, w * 0.30f, paint)
        paint.shader = null
        canvas.restore()

        // frame
        paint.style = Paint.Style.STROKE
        paint.shader = null
        paint.strokeWidth = max(2.5f, w * 0.007f)
        paint.color = withAlpha(themeColor, 210)
        canvas.drawRoundRect(RectF(1.5f, 1.5f, w - 1.5f, h - 1.5f), r, r, paint)
        paint.strokeWidth = max(1.2f, w * 0.003f)
        paint.color = 0xFFF0C36A.toInt()
        val inset = w * 0.018f
        val inner = RectF(inset, inset, w - inset, h - inset)
        canvas.drawRoundRect(inner, r * 0.8f, r * 0.8f, paint)
        paint.style = Paint.Style.FILL
        val d = w * 0.016f
        val corners = listOf(inner.left to inner.top, inner.right to inner.top, inner.left to inner.bottom, inner.right to inner.bottom)
        for ((px, py) in corners) {
            val path = Path()
            path.moveTo(px, py - d)
            path.lineTo(px + d, py)
            path.lineTo(px, py + d)
            path.lineTo(px - d, py)
            path.close()
            canvas.drawPath(path, paint)
        }
    }

    private fun drawWings(canvas: Canvas, cx: Float, cy: Float, span: Float, wing: WingItem, t: Float) {
        val flap = sin(t * 2.0f) * 0.10f
        val ts = floatArrayOf(0.12f, 0.30f, 0.48f, 0.66f, 0.84f, 0.98f)
        val angs = floatArrayOf(14f, 4f, -8f, -21f, -35f, -50f)
        val lens = floatArrayOf(0.52f, 0.72f, 0.86f, 0.88f, 0.76f, 0.56f)
        for (side in intArrayOf(-1, 1)) {
            canvas.save()
            canvas.translate(cx + side * span * 0.10f, cy)
            canvas.scale(side.toFloat(), 1f)
            val sx0 = 0f
            val sy0 = span * 0.06f
            val cxp = span * 0.34f
            val cyp = -span * 0.42f
            val ex = span * 0.62f
            val ey = -span * 0.55f + flap * span * 0.12f
            for (i in ts.indices.reversed()) {
                val u = ts[i]
                val iu = 1f - u
                val rx = iu * iu * sx0 + 2f * iu * u * cxp + u * u * ex
                val ry = iu * iu * sy0 + 2f * iu * u * cyp + u * u * ey
                val deg = angs[i] + flap * 30f * (1f - i * 0.1f)
                val len = span * lens[i]
                val a = Math.toRadians(deg.toDouble())
                val ca = cos(a).toFloat()
                val sa = sin(a).toFloat()
                val tipX = rx + ca * len
                val tipY = ry + sa * len
                val px = -sa
                val py = ca
                val wdt = len * 0.20f
                val mx = rx + ca * len * 0.5f
                val my = ry + sa * len * 0.5f
                val path = Path()
                path.moveTo(rx, ry)
                path.quadTo(mx + px * wdt, my + py * wdt, tipX, tipY)
                path.quadTo(mx - px * wdt, my - py * wdt, rx, ry)
                path.close()
                paint.style = Paint.Style.FILL
                paint.shader = LinearGradient(
                    rx, ry, tipX, tipY,
                    intArrayOf(withAlpha(wing.secondary, 245), withAlpha(wing.primary, 220), withAlpha(wing.primary, 70)),
                    floatArrayOf(0f, 0.45f, 1f), Shader.TileMode.CLAMP
                )
                canvas.drawPath(path, paint)
                paint.shader = null
                paint.style = Paint.Style.STROKE
                paint.strokeWidth = max(1.5f, span * 0.012f)
                paint.color = withAlpha(0xFFFFFFFF.toInt(), 110)
                canvas.drawPath(path, paint)
                paint.strokeWidth = max(1f, span * 0.008f)
                paint.color = withAlpha(wing.secondary, 170)
                canvas.drawLine(rx, ry, rx + ca * len * 0.85f, ry + sa * len * 0.85f, paint)
            }
            paint.style = Paint.Style.STROKE
            paint.strokeWidth = max(2f, span * 0.022f)
            paint.color = withAlpha(wing.secondary, 220)
            val arm = Path()
            arm.moveTo(sx0, sy0)
            arm.quadTo(cxp, cyp, ex, ey)
            canvas.drawPath(arm, paint)
            canvas.restore()
        }
    }

    private fun drawSparks(canvas: Canvas, cx: Float, feetY: Float, w: Float, h: Float, wing: WingItem, t: Float) {
        paint.style = Paint.Style.FILL
        for (i in 0 until 16) {
            val phase = ((t * 0.42f + i * 0.173f) % 1f)
            val wobble = sin(i * 12.9898f + t * 1.4f)
            val x = cx + wobble * w * 0.30f + sin(t * 3.1f + i) * w * 0.02f
            val y = feetY - phase * h * 0.62f
            val alpha = ((1f - phase) * 220f * (0.55f + 0.45f * sin(i * 4.1f + t * 2.3f))).toInt().coerceIn(0, 255)
            paint.color = withAlpha(if (i % 2 == 0) wing.primary else wing.secondary, alpha)
            canvas.drawCircle(x, y, w * (0.006f + 0.006f * (1f - phase)), paint)
        }
    }

    private fun withAlpha(color: Int, alpha: Int): Int =
        (color and 0x00FFFFFF) or (alpha.coerceIn(0, 255) shl 24)
}
