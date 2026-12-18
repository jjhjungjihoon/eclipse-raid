package com.eclipse.raid.battle

import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import kotlin.math.cos
import kotlin.math.sin

/** Small vector glyphs drawn directly on the canvas for the touch HUD buttons. */
object VectorIcons {
    const val SWORD = 0
    const val DODGE = 1
    const val BREAK = 2
    const val ULT = 3
    const val PAUSE = 4

    fun draw(canvas: Canvas, icon: Int, cx: Float, cy: Float, size: Float, paint: Paint) {
        canvas.save()
        canvas.translate(cx, cy)
        val s = size
        when (icon) {
            SWORD -> {
                canvas.save()
                canvas.rotate(45f)
                val blade = Path()
                blade.moveTo(-0.09f * s, -0.88f * s)
                blade.lineTo(0.09f * s, -0.88f * s)
                blade.lineTo(0.09f * s, 0.20f * s)
                blade.lineTo(0f, 0.36f * s)
                blade.lineTo(-0.09f * s, 0.20f * s)
                blade.close()
                canvas.drawPath(blade, paint)
                canvas.drawRect(-0.36f * s, 0.22f * s, 0.36f * s, 0.34f * s, paint)
                canvas.drawRect(-0.07f * s, 0.34f * s, 0.07f * s, 0.74f * s, paint)
                canvas.drawCircle(0f, 0.84f * s, 0.11f * s, paint)
                canvas.restore()
            }
            DODGE -> {
                val oldStyle = paint.style
                val oldWidth = paint.strokeWidth
                paint.style = Paint.Style.STROKE
                paint.strokeWidth = maxOf(2.5f, s * 0.17f)
                paint.strokeCap = Paint.Cap.ROUND
                paint.strokeJoin = Paint.Join.ROUND
                for (off in floatArrayOf(-0.42f, 0.10f)) {
                    val p = Path()
                    p.moveTo(off * s, -0.38f * s)
                    p.lineTo((off + 0.32f) * s, 0f)
                    p.lineTo(off * s, 0.38f * s)
                    canvas.drawPath(p, paint)
                }
                paint.strokeCap = Paint.Cap.BUTT
                paint.strokeWidth = oldWidth
                paint.style = oldStyle
            }
            BREAK -> {
                val gem = Path()
                gem.moveTo(0f, -0.70f * s)
                gem.lineTo(0.55f * s, -0.10f * s)
                gem.lineTo(0f, 0.74f * s)
                gem.lineTo(-0.55f * s, -0.10f * s)
                gem.close()
                canvas.drawPath(gem, paint)
                val cut = Paint(paint)
                cut.style = Paint.Style.STROKE
                cut.strokeWidth = maxOf(2f, s * 0.11f)
                cut.color = 0xFF1A1024.toInt()
                val crack = Path()
                crack.moveTo(-0.05f * s, -0.60f * s)
                crack.lineTo(0.12f * s, -0.22f * s)
                crack.lineTo(-0.12f * s, -0.02f * s)
                crack.lineTo(0.10f * s, 0.24f * s)
                crack.lineTo(-0.04f * s, 0.62f * s)
                canvas.drawPath(crack, cut)
                cut.style = Paint.Style.FILL
                cut.color = paint.color
                for (ang in floatArrayOf(-140f, -40f, 40f, 140f)) {
                    canvas.save()
                    canvas.rotate(ang)
                    val ray = Path()
                    ray.moveTo(0f, -1.02f * s)
                    ray.lineTo(0.09f * s, -0.82f * s)
                    ray.lineTo(-0.09f * s, -0.82f * s)
                    ray.close()
                    canvas.drawPath(ray, cut)
                    canvas.restore()
                }
            }
            ULT -> {
                val star = Path()
                for (i in 0 until 16) {
                    val rad = Math.toRadians(i * 22.5 - 90.0)
                    val r = if (i % 2 == 0) s * 0.88f else s * 0.34f
                    val x = (cos(rad) * r).toFloat()
                    val y = (sin(rad) * r).toFloat()
                    if (i == 0) star.moveTo(x, y) else star.lineTo(x, y)
                }
                star.close()
                canvas.drawPath(star, paint)
                val inner = Paint(paint)
                inner.color = 0xFFFFFFFF.toInt()
                canvas.drawCircle(0f, 0f, s * 0.15f, inner)
            }
            PAUSE -> {
                canvas.drawRoundRect(RectF(-0.42f * s, -0.55f * s, -0.14f * s, 0.55f * s), 2f, 2f, paint)
                canvas.drawRoundRect(RectF(0.14f * s, -0.55f * s, 0.42f * s, 0.55f * s), 2f, 2f, paint)
            }
        }
        canvas.restore()
    }
}
