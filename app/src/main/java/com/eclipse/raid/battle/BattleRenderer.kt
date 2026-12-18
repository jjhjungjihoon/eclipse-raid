package com.eclipse.raid.battle

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PointF
import android.graphics.PorterDuff
import android.graphics.PorterDuffColorFilter
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import com.eclipse.raid.core.AfterImage
import com.eclipse.raid.core.ArmorTheme
import com.eclipse.raid.core.AttackRole
import com.eclipse.raid.core.AttackShape
import com.eclipse.raid.core.AttackMode
import com.eclipse.raid.core.Boss
import com.eclipse.raid.core.BossState
import com.eclipse.raid.core.CircleShape
import com.eclipse.raid.core.ClassId
import com.eclipse.raid.core.FanShape
import com.eclipse.raid.core.Fighter
import com.eclipse.raid.core.FighterState
import com.eclipse.raid.core.GroundShape
import com.eclipse.raid.core.Hazard
import com.eclipse.raid.core.LaneShape
import com.eclipse.raid.core.ProfileCodec
import com.eclipse.raid.core.RaidBalance
import com.eclipse.raid.core.RaidWorld
import com.eclipse.raid.core.Telegraph
import com.eclipse.raid.core.Vec2
import com.eclipse.raid.core.Wardrobe
import com.eclipse.raid.core.WingItem
import com.eclipse.raid.core.WingKind
import java.util.Locale
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin

/**
 * SurfaceView/Canvas renderer for the raid: painted eclipse arena, animated characters built from
 * the high-res avatar art, Fenrir boss art, red telegraph zones, skills, floating damage and the HUD.
 * All drawing happens in a 600-unit-tall design space scaled to the surface.
 */
class BattleRenderer {

    var screenW = 1
    var screenH = 1
    var scale = 1f
    var designW = 1066f
    val designH = 600f
    var cx = 533f
    var U = 46f
    val D = 0.56f
    var floorY = 360f

    private var clock = 0f
    private var bgBitmap: Bitmap? = null
    private var camX = 0f
    private var camY = 0f

    private val hudButtons = ArrayList<HudButton>()

    // paints (reused every frame)
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val stroke = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE }
    private val textPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { typeface = Typeface.DEFAULT_BOLD }
    private val spritePaint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
    private val silhouettePaint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
    private val tmpRect = RectF()
    private val tmpRect2 = RectF()

    private val tintCache = HashMap<String, ColorMatrixColorFilter?>()
    private val silCache = HashMap<Int, PorterDuffColorFilter>()
    private val grayFilter: ColorMatrixColorFilter = ColorMatrixColorFilter(ColorMatrix().apply { setSaturation(0f) })
    private val phase2Filter: ColorMatrixColorFilter = ColorMatrixColorFilter(
        ColorMatrix(
            floatArrayOf(
                1.12f, 0f, 0f, 0f, 6f,
                0f, 0.80f, 0f, 0f, 0f,
                0f, 0f, 0.86f, 0f, 6f,
                0f, 0f, 0f, 1f, 0f
            )
        )
    )

    private var bossGhostHp = 1f
    private var lastBossHp = 1f

    private val brazierWorld = listOf(
        Vec2(-8.8f, -3.4f), Vec2(-3.0f, -5.05f), Vec2(3.0f, -5.05f), Vec2(8.8f, -3.4f)
    )

    // ------------------------------------------------------------------ geometry helpers

    fun resize(w: Int, h: Int) {
        if (w <= 0 || h <= 0) return
        if (w == screenW && h == screenH && bgBitmap != null) return
        screenW = w
        screenH = h
        scale = h / designH
        designW = w / scale
        cx = designW / 2f
        U = min(46f, (designW / 2f - 24f) / RaidBalance.ARENA_A)
        floorY = designH * 0.60f
        buildBackground()
        buildButtons()
        bossGhostHp = 1f
        lastBossHp = 1f
    }

    private fun buildButtons() {
        hudButtons.clear()
        hudButtons.add(HudButton(HudIds.ATTACK, designW - 95f, designH - 98f, 58f))
        hudButtons.add(HudButton(HudIds.DODGE, designW - 216f, designH - 96f, 42f))
        hudButtons.add(HudButton(HudIds.SKILL1, designW - 100f, designH - 222f, 44f))
        hudButtons.add(HudButton(HudIds.ULT, designW - 226f, designH - 208f, 46f))
        hudButtons.add(HudButton(HudIds.PAUSE, designW - 44f, 44f, 23f))
    }

    fun hitButton(x: Float, y: Float): HudButton? {
        for (b in hudButtons) {
            if (hypot((x - b.x).toDouble(), (y - b.y).toDouble()) <= b.r * 1.18) return b
        }
        return null
    }

    fun buttonById(id: Int): HudButton? = hudButtons.firstOrNull { it.id == id }

    private fun wx(x: Float): Float = camX + x * U
    private fun wy(y: Float): Float = camY + y * U * D

    private fun withAlpha(color: Int, alpha: Int): Int =
        (color and 0x00FFFFFF) or (alpha.coerceIn(0, 255) shl 24)

    private fun silFilter(color: Int): PorterDuffColorFilter =
        silCache.getOrPut(color) { PorterDuffColorFilter(color, PorterDuff.Mode.SRC_IN) }

    private fun tintFilterFor(theme: ArmorTheme): ColorMatrixColorFilter? {
        if (theme.id == "steel") return null
        if (tintCache.containsKey(theme.id)) return tintCache[theme.id]
        val m = Wardrobe.armorTintMatrix(theme)
        val f = if (m == null) null else {
            val cm = ColorMatrix()
            cm.set(m)
            ColorMatrixColorFilter(cm)
        }
        tintCache[theme.id] = f
        return f
    }

    // ------------------------------------------------------------------ static background

    private fun buildBackground() {
        val bmp = Bitmap.createBitmap(screenW, screenH, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        c.scale(scale, scale)
        val W = designW
        val H = designH

        // night sky gradient
        paint.style = Paint.Style.FILL
        paint.shader = LinearGradient(
            0f, 0f, 0f, H,
            intArrayOf(0xFF04050C.toInt(), 0xFF110E24.toInt(), 0xFF1D1636.toInt(), 0xFF0B0A16.toInt()),
            floatArrayOf(0f, 0.34f, 0.62f, 1f), Shader.TileMode.CLAMP
        )
        c.drawRect(0f, 0f, W, H, paint)
        paint.shader = null

        // stars
        val rnd = java.util.Random(42)
        for (i in 0 until 110) {
            val x = rnd.nextFloat() * W
            val y = rnd.nextFloat() * H * 0.58f
            paint.color = withAlpha(0xFFCFE4FF.toInt(), 50 + rnd.nextInt(150))
            c.drawCircle(x, y, 0.6f + rnd.nextFloat() * 1.2f, paint)
        }

        // the eclipse hanging behind the ruined arena
        val ecx = cx
        val ecy = floorY - 36f
        paint.shader = RadialGradient(
            ecx, ecy, 335f,
            intArrayOf(withAlpha(0xFF9A6BFF.toInt(), 150), withAlpha(0xFF6A3BFF.toInt(), 55), 0x00000000),
            floatArrayOf(0f, 0.55f, 1f), Shader.TileMode.CLAMP
        )
        c.drawCircle(ecx, ecy, 335f, paint)
        paint.shader = null
        stroke.strokeWidth = 11f
        stroke.color = withAlpha(0xFFC9A8FF.toInt(), 110)
        c.drawCircle(ecx, ecy, 178f, stroke)
        stroke.strokeWidth = 4f
        stroke.color = 0xFFE8D8FF.toInt()
        c.drawCircle(ecx, ecy, 169f, stroke)
        paint.color = 0xFF07060F.toInt()
        c.drawCircle(ecx, ecy, 163f, paint)

        // silhouetted Asgard citadel towers on the horizon
        drawTower(c, ecx - 372f, floorY - 96f, 64f, 208f)
        drawTower(c, ecx - 292f, floorY - 78f, 42f, 146f)
        drawTower(c, ecx + 308f, floorY - 104f, 68f, 224f)
        drawTower(c, ecx + 246f, floorY - 76f, 38f, 138f)
        drawTower(c, ecx - 180f, floorY - 60f, 30f, 96f)
        drawTower(c, ecx + 178f, floorY - 58f, 30f, 92f)

        // arena platform (outer rim)
        paint.shader = null
        paint.color = 0xFF12111D.toInt()
        tmpRect.set(cx - 11.05f * U, floorY - 5.66f * U * D, cx + 11.05f * U, floorY + 5.66f * U * D)
        c.drawOval(tmpRect, paint)
        paint.shader = LinearGradient(
            0f, floorY - 170f, 0f, floorY + 170f,
            intArrayOf(0xFF3B3858.toInt(), 0xFF242138.toInt(), 0xFF14121F.toInt()), null, Shader.TileMode.CLAMP
        )
        tmpRect.set(cx - 10.86f * U, floorY - 5.58f * U * D, cx + 10.86f * U, floorY + 5.58f * U * D)
        c.drawOval(tmpRect, paint)
        paint.shader = null

        // inner floor
        tmpRect.set(cx - 10.2f * U, floorY - 5.2f * U * D, cx + 10.2f * U, floorY + 5.2f * U * D)
        paint.shader = RadialGradient(
            cx, floorY, 10.2f * U,
            intArrayOf(0xFF363A5C.toInt(), 0xFF242644.toInt(), 0xFF161730.toInt()),
            floatArrayOf(0f, 0.6f, 1f), Shader.TileMode.CLAMP
        )
        c.drawOval(tmpRect, paint)
        paint.shader = null

        // floor patterns clipped to the arena ellipse
        c.save()
        val clip = Path()
        clip.addOval(tmpRect, Path.Direction.CW)
        c.clipPath(clip)
        stroke.strokeWidth = 1.2f
        stroke.color = withAlpha(0xFF8090C8.toInt(), 42)
        for (f in floatArrayOf(0.25f, 0.5f, 0.75f, 0.95f)) {
            tmpRect2.set(
                cx - 10.2f * U * f, floorY - 5.2f * U * D * f,
                cx + 10.2f * U * f, floorY + 5.2f * U * D * f
            )
            c.drawOval(tmpRect2, stroke)
        }
        stroke.color = withAlpha(0xFF8090C8.toInt(), 32)
        stroke.strokeWidth = 1.1f
        for (i in 0 until 24) {
            val a = Math.toRadians(i * 15.0)
            c.drawLine(
                cx, floorY,
                (cx + cos(a) * 10.2f * U).toFloat(),
                (floorY + sin(a) * 5.2f * U * D).toFloat(), stroke
            )
        }
        stroke.color = withAlpha(0xFFB08CFF.toInt(), 95)
        stroke.strokeWidth = 2.2f
        tmpRect2.set(
            cx - 10.2f * U * 0.55f, floorY - 5.2f * U * D * 0.55f,
            cx + 10.2f * U * 0.55f, floorY + 5.2f * U * D * 0.55f
        )
        c.drawOval(tmpRect2, stroke)
        stroke.color = withAlpha(0xFFB08CFF.toInt(), 120)
        stroke.strokeWidth = 2.4f
        for (i in 0 until 36) {
            val a = Math.toRadians(i * 10.0 + 5.0)
            val r1 = 0.52f
            val r2 = 0.585f
            c.drawLine(
                (cx + cos(a) * 10.2 * U * r1).toFloat(), (floorY + sin(a) * 5.2 * U * D * r1).toFloat(),
                (cx + cos(a) * 10.2 * U * r2).toFloat(), (floorY + sin(a) * 5.2 * U * D * r2).toFloat(), stroke
            )
        }
        stroke.color = withAlpha(0xFF05050C.toInt(), 160)
        stroke.strokeWidth = 1.7f
        val rnd2 = java.util.Random(7)
        for (i in 0 until 16) {
            var px = cx + (rnd2.nextFloat() - 0.5f) * 8.2f * U
            var py = floorY + (rnd2.nextFloat() - 0.5f) * 4.2f * U * D
            val path = Path()
            path.moveTo(px, py)
            repeat(4) {
                px += (rnd2.nextFloat() - 0.5f) * 1.7f * U
                py += (rnd2.nextFloat() - 0.5f) * 0.9f * U * D
                path.lineTo(px, py)
            }
            c.drawPath(path, stroke)
        }
        c.restore()

        // rim highlights
        tmpRect.set(cx - 10.2f * U, floorY - 5.2f * U * D, cx + 10.2f * U, floorY + 5.2f * U * D)
        stroke.strokeWidth = 2.4f
        stroke.color = withAlpha(0xFF9A8CFF.toInt(), 125)
        c.drawOval(tmpRect, stroke)
        tmpRect.set(cx - 10.86f * U, floorY - 5.58f * U * D, cx + 10.86f * U, floorY + 5.58f * U * D)
        stroke.strokeWidth = 1.4f
        stroke.color = withAlpha(0xFF5C4EA8.toInt(), 130)
        c.drawOval(tmpRect, stroke)

        // rune stones on the rim
        paint.style = Paint.Style.FILL
        for (i in 0 until 16) {
            val a = Math.toRadians(i * 22.5 + 11.25)
            val x = (cx + cos(a) * 10.55 * U).toFloat()
            val y = (floorY + sin(a) * 5.42 * U * D).toFloat()
            paint.color = 0xFF2A2742.toInt()
            c.drawOval(x - 6f, y - 3.5f, x + 6f, y + 3.5f, paint)
            paint.color = withAlpha(0xFFB08CFF.toInt(), 150)
            c.drawCircle(x, y - 2f, 1.8f, paint)
        }

        // stone braziers along the far edge
        for (b in brazierWorld) {
            drawBrazier(c, cx + b.x * U, floorY + b.y * U * D)
        }

        // vignette
        paint.shader = RadialGradient(
            cx, floorY, W * 0.72f,
            intArrayOf(0x00000000, 0x00000000, 0xAA000000.toInt()),
            floatArrayOf(0f, 0.60f, 1f), Shader.TileMode.CLAMP
        )
        c.drawRect(0f, 0f, W, H, paint)
        paint.shader = null

        bgBitmap = bmp
    }

    private fun drawTower(c: Canvas, baseX: Float, baseY: Float, w: Float, h: Float) {
        paint.style = Paint.Style.FILL
        paint.color = 0xFF0A0918.toInt()
        c.drawRect(baseX - w / 2f, baseY - h * 0.72f, baseX + w / 2f, baseY, paint)
        val roof = Path()
        roof.moveTo(baseX - w * 0.62f, baseY - h * 0.72f)
        roof.lineTo(baseX, baseY - h)
        roof.lineTo(baseX + w * 0.62f, baseY - h * 0.72f)
        roof.close()
        c.drawPath(roof, paint)
        c.drawRect(baseX - w * 0.08f, baseY - h * 1.12f, baseX + w * 0.08f, baseY - h, paint)
        // faint lit windows
        paint.color = withAlpha(0xFFB08CFF.toInt(), 140)
        val rows = 4
        for (r in 0 until rows) {
            for (col in intArrayOf(-1, 1)) {
                val wy = baseY - h * (0.18f + r * 0.13f)
                c.drawRoundRect(RectF(baseX + col * w * 0.18f - 1.6f, wy, baseX + col * w * 0.18f + 1.6f, wy + 5f), 1f, 1f, paint)
            }
        }
    }

    private fun drawBrazier(c: Canvas, sx: Float, sy: Float) {
        paint.style = Paint.Style.FILL
        paint.shader = null
        paint.color = withAlpha(0xFF000000.toInt(), 120)
        c.drawOval(sx - 22f, sy - 6f, sx + 22f, sy + 6f, paint)
        paint.color = 0xFF1E1B30.toInt()
        c.drawRect(sx - 9f, sy - 46f, sx + 9f, sy, paint)
        paint.color = 0xFF2C2846.toInt()
        c.drawRect(sx - 13f, sy - 52f, sx + 13f, sy - 44f, paint)
        val bowl = Path()
        bowl.moveTo(sx - 19f, sy - 66f)
        bowl.lineTo(sx + 19f, sy - 66f)
        bowl.lineTo(sx + 12f, sy - 50f)
        bowl.lineTo(sx - 12f, sy - 50f)
        bowl.close()
        c.drawPath(bowl, paint)
        paint.color = 0xFF3A345C.toInt()
        c.drawRect(sx - 20f, sy - 70f, sx + 20f, sy - 64f, paint)
    }

    // ------------------------------------------------------------------ dynamic backdrop

    private fun drawDynamicBackdrop(c: Canvas, world: RaidWorld) {
        // eclipse glow pulse (turns crimson when Fenrir enrages)
        val p2 = world.boss.phase == 2
        val pulse = 0.5f + 0.5f * sin(clock * 1.6f)
        val glowColor = if (p2) 0xFFFF3D3D.toInt() else 0xFF9A6BFF.toInt()
        paint.style = Paint.Style.FILL
        paint.shader = RadialGradient(
            cx, floorY - 36f, 320f,
            intArrayOf(withAlpha(glowColor, (50 + 50 * pulse).toInt()), 0x00000000), null, Shader.TileMode.CLAMP
        )
        c.drawCircle(cx, floorY - 36f, 320f, paint)
        paint.shader = null

        // rotating rune ring glow on the arena floor
        stroke.style = Paint.Style.STROKE
        stroke.strokeWidth = 3.5f
        stroke.color = withAlpha(if (p2) 0xFFFF5A6B.toInt() else 0xFFB08CFF.toInt(), (70 + 50 * pulse).toInt())
        tmpRect.set(cx - 10.2f * U * 0.55f, floorY - 5.2f * U * D * 0.55f, cx + 10.2f * U * 0.55f, floorY + 5.2f * U * D * 0.55f)
        c.drawArc(tmpRect, clock * 16f, 70f, false, stroke)
        c.drawArc(tmpRect, clock * 16f + 180f, 45f, false, stroke)

        // brazier flames
        for ((i, b) in brazierWorld.withIndex()) {
            val sx = cx + b.x * U
            val sy = floorY + b.y * U * D - 70f
            val flick = 0.75f + 0.25f * sin(clock * 11f + i * 2.1f)
            paint.style = Paint.Style.FILL
            paint.shader = RadialGradient(
                sx, sy - 6f, 54f,
                intArrayOf(withAlpha(0xFFFF8A3D.toInt(), (110 * flick).toInt()), 0x00000000), null, Shader.TileMode.CLAMP
            )
            c.drawCircle(sx, sy - 6f, 54f, paint)
            paint.shader = null
            // flame tongues
            paint.color = withAlpha(0xFFFF6B2E.toInt(), 220)
            val f1 = Path()
            f1.moveTo(sx - 10f, sy)
            f1.quadTo(sx - 13f * flick, sy - 20f * flick, sx + sin(clock * 9f + i) * 4f, sy - 34f * flick)
            f1.quadTo(sx + 13f * flick, sy - 18f * flick, sx + 10f, sy)
            f1.close()
            c.drawPath(f1, paint)
            paint.color = withAlpha(0xFFFFD45E.toInt(), 230)
            val f2 = Path()
            f2.moveTo(sx - 5f, sy)
            f2.quadTo(sx - 7f * flick, sy - 12f * flick, sx + sin(clock * 12f + i) * 2f, sy - 21f * flick)
            f2.quadTo(sx + 7f * flick, sy - 11f * flick, sx + 5f, sy)
            f2.close()
            c.drawPath(f2, paint)
        }

        // drifting embers
        paint.style = Paint.Style.FILL
        for (i in 0 until 26) {
            val t = (clock * 0.055f + i * 0.137f) % 1f
            val x = ((i * 97) % 100) / 100f * designW + sin(clock * 0.7f + i) * 22f
            val y = designH * (1.02f - t)
            val a = (140 * (1f - t) * (0.5f + 0.5f * sin(clock * 2.4f + i * 1.7f))).toInt().coerceIn(0, 255)
            paint.color = withAlpha(if (i % 3 == 0) 0xFFB08CFF.toInt() else 0xFFFF9A4D.toInt(), a)
            c.drawCircle(x, y, 1.6f + 1.4f * (1f - t), paint)
        }
    }

    // ------------------------------------------------------------------ main draw

    fun draw(canvas: Canvas, world: RaidWorld, touch: HudTouchState, dt: Float) {
        clock += dt
        val s = scale
        canvas.drawColor(0xFF07060F.toInt())
        canvas.save()
        canvas.translate(world.shakeX * s, world.shakeY * s)
        bgBitmap?.let { canvas.drawBitmap(it, 0f, 0f, null) }
        canvas.scale(s, s)
        camX = cx
        camY = floorY
        drawDynamicBackdrop(canvas, world)
        drawGroundLayer(canvas, world)
        drawEntities(canvas, world)
        drawWorldFx(canvas, world)
        canvas.restore()

        canvas.save()
        canvas.scale(s, s)
        drawHud(canvas, world, touch)
        canvas.restore()
    }

    // ------------------------------------------------------------------ ground layer

    private fun drawGroundLayer(c: Canvas, world: RaidWorld) {
        val boss = world.boss
        // boss shadow
        paint.style = Paint.Style.FILL
        paint.shader = null
        if (boss.state != BossState.DEAD) {
            val bx = wx(boss.pos.x)
            val by = wy(boss.pos.y) + 8f
            val rx = RaidBalance.BOSS_RADIUS * U * 1.05f
            val ry = RaidBalance.BOSS_RADIUS * U * D * 0.68f
            paint.color = 0x88000000.toInt()
            c.drawOval(bx - rx, by - ry, bx + rx, by + ry, paint)
        }

        // fighter shadows + aura rings under feet
        for (f in world.party) {
            if (f.dead) continue
            val fx = wx(f.pos.x)
            val fy = wy(f.pos.y)
            val wing = f.outfit.wing
            if (wing.kind != WingKind.NONE) {
                drawFootAura(c, fx, fy, U * 0.62f, wing, clock + f.id)
            }
            if (f.isPlayer && f.alive) {
                stroke.style = Paint.Style.STROKE
                stroke.strokeWidth = 2.4f
                stroke.color = withAlpha(0xFFF0C36A.toInt(), 190)
                c.drawOval(fx - 26f, fy - 10f, fx + 26f, fy + 10f, stroke)
            }
        }

        // hazards and telegraphs are drawn in world coordinates (ellipse-compressed ground plane)
        c.save()
        c.translate(camX, camY)
        c.scale(U, U * D)
        for (h in world.hazards) drawHazard(c, h)
        for (t in world.telegraphs) drawTelegraph(c, t)
        c.restore()
    }

    private fun drawFootAura(c: Canvas, x: Float, y: Float, r: Float, wing: WingItem, t: Float) {
        stroke.style = Paint.Style.STROKE
        stroke.strokeWidth = 2.2f
        stroke.color = withAlpha(wing.primary, 150)
        c.drawOval(x - r, y - r * D, x + r, y + r * D, stroke)
        stroke.strokeWidth = 3.4f
        stroke.color = withAlpha(wing.secondary, 110)
        val a = (t * 90f) % 360f
        c.drawArc(RectF(x - r, y - r * D, x + r, y + r * D), a, 70f, false, stroke)
        c.drawArc(RectF(x - r, y - r * D, x + r, y + r * D), a + 180f, 50f, false, stroke)
    }

    private fun drawTelegraph(c: Canvas, t: Telegraph) {
        val progress = (1f - t.timer / max(t.windup, 0.01f)).coerceIn(0f, 1f)
        val urgent = t.timer <= 0.16f
        val pulse = 0.5f + 0.5f * sin(clock * 24f)
        val fillBase = if (urgent) 0xFFFF4D5E.toInt() else 0xFFFF2D4D.toInt()
        val fillAlpha = (55f + 80f * progress + (if (urgent) 70f * pulse else 0f)).toInt().coerceIn(0, 255)
        val strokeAlpha = (175f + 80f * progress).toInt().coerceIn(0, 255)
        when (val shape = t.shape) {
            is FanShape -> {
                val rect = RectF(shape.origin.x - shape.radius, shape.origin.y - shape.radius, shape.origin.x + shape.radius, shape.origin.y + shape.radius)
                val startDeg = Math.toDegrees((shape.dirAngle - shape.halfAngle).toDouble()).toFloat()
                val sweep = Math.toDegrees((shape.halfAngle * 2f).toDouble()).toFloat()
                paint.style = Paint.Style.FILL
                paint.color = withAlpha(fillBase, fillAlpha)
                c.drawArc(rect, startDeg, sweep, true, paint)
                val r2 = shape.radius * (0.22f + 0.78f * progress)
                paint.color = withAlpha(0xFFFF6474.toInt(), (fillAlpha * 0.75f).toInt())
                c.drawArc(RectF(shape.origin.x - r2, shape.origin.y - r2, shape.origin.x + r2, shape.origin.y + r2), startDeg, sweep, true, paint)
                stroke.style = Paint.Style.STROKE
                stroke.strokeWidth = 0.09f
                stroke.color = withAlpha(0xFFFF9AA5.toInt(), strokeAlpha)
                c.drawArc(rect, startDeg, sweep, true, stroke)
            }
            is CircleShape -> {
                paint.style = Paint.Style.FILL
                paint.color = withAlpha(fillBase, fillAlpha)
                c.drawCircle(shape.mid.x, shape.mid.y, shape.radius, paint)
                paint.color = withAlpha(0xFFFF6474.toInt(), (fillAlpha * 0.75f).toInt())
                c.drawCircle(shape.mid.x, shape.mid.y, shape.radius * (0.18f + 0.82f * progress), paint)
                stroke.style = Paint.Style.STROKE
                stroke.strokeWidth = 0.09f
                stroke.color = withAlpha(0xFFFF9AA5.toInt(), strokeAlpha)
                c.drawCircle(shape.mid.x, shape.mid.y, shape.radius, stroke)
                stroke.strokeWidth = 0.06f
                stroke.color = withAlpha(0xFFFFFFFF.toInt(), (60 + 150 * progress).toInt().coerceIn(0, 255))
                val start = clock * 130f
                for (i in 0 until 8) {
                    c.drawArc(
                        RectF(shape.mid.x - shape.radius * 0.88f, shape.mid.y - shape.radius * 0.88f, shape.mid.x + shape.radius * 0.88f, shape.mid.y + shape.radius * 0.88f),
                        start + i * 45f, 18f, false, stroke
                    )
                }
            }
            is LaneShape -> {
                val dir = Vec2.fromAngle(shape.dirAngle)
                val perp = Vec2(-dir.y, dir.x)
                val hw = shape.width / 2f
                val c1 = shape.origin + perp * hw
                val c2 = shape.origin - perp * hw
                val e1 = c1 + dir * shape.length
                val e2 = c2 + dir * shape.length
                val path = Path()
                path.moveTo(c1.x, c1.y); path.lineTo(e1.x, e1.y); path.lineTo(e2.x, e2.y); path.lineTo(c2.x, c2.y); path.close()
                paint.style = Paint.Style.FILL
                paint.color = withAlpha(fillBase, fillAlpha)
                c.drawPath(path, paint)
                val len = shape.length * (0.12f + 0.88f * progress)
                val m1 = c1 + dir * len
                val m2 = c2 + dir * len
                val inner = Path()
                inner.moveTo(c1.x, c1.y); inner.lineTo(m1.x, m1.y); inner.lineTo(m2.x, m2.y); inner.lineTo(c2.x, c2.y); inner.close()
                paint.color = withAlpha(0xFFFF6474.toInt(), (fillAlpha * 0.8f).toInt())
                c.drawPath(inner, paint)
                stroke.style = Paint.Style.STROKE
                stroke.strokeWidth = 0.09f
                stroke.color = withAlpha(0xFFFF9AA5.toInt(), strokeAlpha)
                c.drawPath(path, stroke)
                // marching chevrons
                paint.style = Paint.Style.FILL
                paint.color = withAlpha(0xFFFFD6DB.toInt(), (110 + 130 * pulse).toInt().coerceIn(0, 255))
                for (i in 0 until 4) {
                    val u = shape.length * (0.4f + i * 0.16f) + (clock * 2.5f % 1f) * 1.2f
                    if (u > shape.length - 0.6f) continue
                    val base = shape.origin + dir * (u - 0.55f)
                    val tip = shape.origin + dir * u
                    val a1 = base + perp * 0.55f
                    val a2 = base - perp * 0.55f
                    val tri = Path()
                    tri.moveTo(tip.x, tip.y); tri.lineTo(a1.x, a1.y); tri.lineTo(a2.x, a2.y); tri.close()
                    c.drawPath(tri, paint)
                }
            }
        }
    }

    private fun drawHazard(c: Canvas, h: Hazard) {
        val shape = h.shape as? CircleShape ?: return
        val r = shape.radius
        val mx = shape.mid.x
        val my = shape.mid.y
        if (h.ticksLeft > 0) {
            val remainFrac = if (h.age <= h.delayTotal) (h.delay / max(h.delayTotal, 0.01f)).coerceIn(0f, 1f) else 1f
            val prog = 1f - remainFrac
            paint.style = Paint.Style.FILL
            paint.color = withAlpha(h.color, 55)
            c.drawCircle(mx, my, r, paint)
            paint.color = withAlpha(h.color, (80 + 90 * prog).toInt().coerceIn(0, 255))
            c.drawCircle(mx, my, r * (0.15f + 0.85f * prog), paint)
            stroke.style = Paint.Style.STROKE
            stroke.color = withAlpha(h.color, 230)
            stroke.strokeWidth = 0.10f
            c.drawCircle(mx, my, r, stroke)
            stroke.color = withAlpha(0xFFFFFFFF.toInt(), 190)
            stroke.strokeWidth = 0.055f
            for (i in 0 until 6) {
                c.drawArc(RectF(mx - r * 0.82f, my - r * 0.82f, mx + r * 0.82f, my + r * 0.82f), clock * 160f + i * 60f, 26f, false, stroke)
            }
        } else {
            val a = (1f - h.fade / 0.35f).coerceIn(0f, 1f)
            paint.style = Paint.Style.FILL
            paint.color = withAlpha(0xFFFFFFFF.toInt(), (180 * a).toInt().coerceIn(0, 255))
            c.drawCircle(mx, my, r * (0.9f + 0.2f * (1f - a)), paint)
            stroke.style = Paint.Style.STROKE
            stroke.color = withAlpha(h.color, (230 * a).toInt().coerceIn(0, 255))
            stroke.strokeWidth = 0.14f
            c.drawCircle(mx, my, r * (1f + 0.25f * (1f - a)), stroke)
        }
    }

    // ------------------------------------------------------------------ entities

    private fun drawEntities(c: Canvas, world: RaidWorld) {
        // sort by ground depth (y) so closer characters overlap farther ones; boss included
        val items = ArrayList<Any>(5)
        items.add(world.boss)
        for (f in world.party) {
            if (f.dead) continue
            items.add(f)
        }
        items.sortBy { if (it is Boss) it.pos.y - 0.15f else (it as Fighter).pos.y }
        for (item in items) {
            if (item is Boss) drawBoss(c, world, item) else drawFighter(c, world, item as Fighter)
        }
    }

    private fun drawFighter(c: Canvas, world: RaidWorld, f: Fighter) {
        val sx = wx(f.pos.x)
        val sy = wy(f.pos.y)
        if (f.downed) {
            drawDowned(c, f, sx, sy)
            return
        }
        val t = clock
        val bmp = Art.battleSprite(f.classId)
        val h = 142f
        val w = bmp.width * (h / bmp.height)

        // shadow
        paint.style = Paint.Style.FILL
        paint.shader = null
        paint.color = 0x66000000
        c.drawOval(sx - w * 0.30f, sy - 7f, sx + w * 0.30f, sy + 7f, paint)

        // wings behind the sprite
        val wing = f.outfit.wing
        if (wing.kind == WingKind.WINGS) {
            drawWingsSmall(c, sx, sy - h * 0.56f, w * 0.95f, wing, t + f.id)
        }

        // pose
        var bobY = 0f
        when (f.state) {
            FighterState.IDLE, FighterState.HIT -> {
                if (f.isMoving) bobY = -abs(sin(t * 11f + f.id)) * 5f else bobY = sin(t * 2.2f + f.id) * 1.6f
            }
            else -> {}
        }
        var rotation = 0f
        var scl = 1f
        var offsetX = 0f
        val flip = f.facing.x < 0f
        val forward = if (flip) -1f else 1f
        when (f.state) {
            FighterState.ATTACK -> {
                val atk = f.attack
                if (atk != null) {
                    val p = f.stateTime
                    if (p < atk.windup) {
                        val k = (p / max(atk.windup, 0.01f)).coerceIn(0f, 1f)
                        rotation = -7f * k
                        offsetX = -4f * k * forward
                    } else {
                        val k = ((p - atk.windup) / max(atk.active + 0.12f, 0.01f)).coerceIn(0f, 1f)
                        rotation = 8f + 9f * k
                        offsetX = (if (atk.role == AttackRole.COMBO) 10f else 16f) * k * forward
                    }
                }
            }
            FighterState.DODGE -> {
                val p = (f.stateTime / RaidBalance.DODGE_TIME).coerceIn(0f, 1f)
                rotation = 360f * p
                scl = 0.86f
            }
            FighterState.HIT -> {
                offsetX = -5f * forward
                rotation = -5f
            }
            else -> {}
        }

        c.save()
        c.translate(sx + offsetX, sy + bobY)
        if (flip) c.scale(-1f, 1f)
        c.rotate(rotation, 0f, -h * (if (f.state == FighterState.DODGE) 0.5f else 0.42f))
        if (scl != 1f) c.scale(scl, scl)
        tmpRect.set(-w / 2f, -h, w / 2f, 0f)
        spritePaint.alpha = if (f.invuln > 0f && f.state == FighterState.IDLE && !f.isPlayer) 235 else 255
        spritePaint.colorFilter = tintFilterFor(f.outfit.armor)
        c.drawBitmap(bmp, null, tmpRect, spritePaint)
        if (f.hitFlash > 0f) {
            silhouettePaint.colorFilter = silFilter(0xFFFFFFFF.toInt())
            silhouettePaint.alpha = ((f.hitFlash / 0.3f).coerceIn(0f, 1f) * 210f).toInt()
            c.drawBitmap(bmp, null, tmpRect, silhouettePaint)
        }
        if (f.invuln > 0f && f.state == FighterState.IDLE) {
            silhouettePaint.colorFilter = silFilter(0xFF7FE9FF.toInt())
            silhouettePaint.alpha = 80
            c.drawBitmap(bmp, null, tmpRect, silhouettePaint)
        }
        if (f.state == FighterState.DODGE) {
            silhouettePaint.colorFilter = silFilter(0xFFBFF4FF.toInt())
            silhouettePaint.alpha = 70
            c.drawBitmap(bmp, null, tmpRect, silhouettePaint)
        }
        c.restore()

        // attack slash / cast effects
        if (f.state == FighterState.ATTACK) {
            drawAttackFx(c, f, sx, sy - h * 0.52f, h)
        }

        // AI name label
        if (!f.isPlayer) {
            drawText(c, f.name, sx, sy - h - 6f, 14f, 0xFFD8D2F5.toInt(), Paint.Align.CENTER, bold = false, shadow = true)
            if (f.alive && f.classId == ClassId.MAGE) {
                // subtle marker so ranged ally is easy to find
                drawText(c, "원거리", sx, sy - h - 22f, 11f, 0xFF9A94B8.toInt(), Paint.Align.CENTER, bold = false, shadow = false)
            }
        }

        // revive channel prompt on the reviver
        if (f.alive) {
            var reviving = false
            for (o in world.party) {
                if (o.downed && !o.dead && o.id != f.id && o.pos.distTo(f.pos) <= RaidBalance.REVIVE_RADIUS) {
                    reviving = true
                    break
                }
            }
            if (reviving) {
                drawText(c, "부활 중…", sx, sy + 22f, 15f, 0xFF7CFF9E.toInt(), Paint.Align.CENTER, bold = true, shadow = true)
            }
        }
    }

    private fun drawDowned(c: Canvas, f: Fighter, sx: Float, sy: Float) {
        val bmp = Art.battleSprite(f.classId)
        val h = 142f
        val w = bmp.width * (h / bmp.height)
        paint.style = Paint.Style.FILL
        paint.color = 0x55000000
        c.drawOval(sx - w * 0.42f, sy - 8f, sx + w * 0.42f, sy + 8f, paint)
        c.save()
        c.translate(sx, sy - 8f)
        c.rotate(if (f.facing.x < 0f) 84f else -84f)
        tmpRect.set(-w / 2f, -h * 0.5f, w / 2f, h * 0.5f)
        spritePaint.colorFilter = grayFilter
        spritePaint.alpha = 200
        c.drawBitmap(bmp, null, tmpRect, spritePaint)
        c.restore()

        if (f.dead) {
            drawText(c, "전투 불능", sx, sy - 34f, 16f, 0xFF8FA2C8.toInt(), Paint.Align.CENTER, bold = true, shadow = true)
            return
        }
        // revive progress ring + countdown
        val cy = sy - 46f
        paint.style = Paint.Style.FILL
        paint.color = 0xCC120F24.toInt()
        c.drawCircle(sx, cy, 17f, paint)
        stroke.style = Paint.Style.STROKE
        stroke.strokeWidth = 3.5f
        stroke.color = 0xFF4A4468.toInt()
        c.drawCircle(sx, cy, 17f, stroke)
        if (f.reviveProgress > 0f) {
            stroke.color = 0xFF7CFF9E.toInt()
            stroke.strokeWidth = 5f
            c.drawArc(RectF(sx - 17f, cy - 17f, sx + 17f, cy + 17f), -90f, 360f * f.reviveProgress.coerceIn(0f, 1f), false, stroke)
        }
        drawText(c, "${ceil(f.downedTimer).toInt()}s", sx, cy + 6f, 15f, 0xFFFFFFFF.toInt(), Paint.Align.CENTER, bold = true, shadow = false)
        drawText(c, "쓰러짐", sx, cy - 26f, 15f, 0xFFFF6B7A.toInt(), Paint.Align.CENTER, bold = true, shadow = true)
    }

    private fun drawWingsSmall(c: Canvas, cx0: Float, cy0: Float, span: Float, wing: WingItem, t: Float) {
        val flap = sin(t * 2.2f) * 0.10f
        val ts = floatArrayOf(0.12f, 0.30f, 0.48f, 0.66f, 0.84f, 0.98f)
        val angs = floatArrayOf(14f, 4f, -8f, -21f, -35f, -50f)
        val lens = floatArrayOf(0.52f, 0.72f, 0.86f, 0.88f, 0.76f, 0.56f)
        paint.style = Paint.Style.FILL
        for (side in intArrayOf(-1, 1)) {
            c.save()
            c.translate(cx0 + side * span * 0.10f, cy0)
            c.scale(side.toFloat(), 1f)
            val ex = span * 0.62f
            val cxp = span * 0.34f
            val cyp = -span * 0.42f
            val sy0 = span * 0.06f
            val ey = -span * 0.55f + flap * span * 0.12f
            for (i in ts.indices.reversed()) {
                val u = ts[i]
                val iu = 1f - u
                val rx = 2f * iu * u * cxp + u * u * ex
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
                val wdt = len * 0.22f
                val mx = rx + ca * len * 0.5f
                val my = ry + sa * len * 0.5f
                val path = Path()
                path.moveTo(rx, ry)
                path.quadTo(mx + px * wdt, my + py * wdt, tipX, tipY)
                path.quadTo(mx - px * wdt, my - py * wdt, rx, ry)
                path.close()
                paint.shader = LinearGradient(
                    rx, ry, tipX, tipY,
                    intArrayOf(withAlpha(wing.secondary, 230), withAlpha(wing.primary, 195), withAlpha(wing.primary, 55)),
                    floatArrayOf(0f, 0.45f, 1f), Shader.TileMode.CLAMP
                )
                c.drawPath(path, paint)
                paint.shader = null
            }
            c.restore()
        }
    }

    private fun drawAttackFx(c: Canvas, f: Fighter, chestX: Float, chestY: Float, h: Float) {
        val atk = f.attack ?: return
        val p = f.stateTime
        val start = atk.windup - 0.03f
        val end = atk.windup + atk.active + 0.16f
        if (p < start || p > end) return
        val k = ((p - start) / (end - start)).coerceIn(0f, 1f)
        val skin = f.outfit.weapon
        val facingAngle = Math.toDegrees(atan2((f.facing.y * D).toDouble(), f.facing.x.toDouble())).toFloat()

        when (atk.mode) {
            AttackMode.MELEE -> when (atk.shape) {
                AttackShape.FAN -> {
                    val r = atk.range * U * 0.72f
                    val half = atk.halfAngleDeg * 0.62f
                    val startAng = facingAngle - half
                    val sweep = half * 2f * min(1f, k * 1.55f)
                    val alpha = (255f * (1f - 0.45f * k)).toInt().coerceIn(0, 255)
                    val rect = RectF(chestX - r, chestY - r * 0.78f, chestX + r, chestY + r * 0.78f)
                    stroke.style = Paint.Style.STROKE
                    stroke.shader = null
                    val big = atk.role == AttackRole.ULTIMATE
                    val skill = atk.role == AttackRole.SKILL1
                    stroke.strokeWidth = if (big) 26f else if (skill) 18f else 11f
                    stroke.color = withAlpha(skin.mainColor, (alpha * 0.38f).toInt())
                    c.drawArc(rect, startAng, sweep, false, stroke)
                    stroke.strokeWidth = if (big) 12f else if (skill) 8f else 5f
                    stroke.color = withAlpha(0xFFFFFFFF.toInt(), (alpha * 0.85f).toInt())
                    c.drawArc(rect, startAng, sweep, false, stroke)
                    if (f.classId == ClassId.TWINBLADE) {
                        // second crossing blade
                        stroke.strokeWidth = 6f
                        stroke.color = withAlpha(skin.mainColor, (alpha * 0.9f).toInt())
                        c.drawArc(rect, startAng + 22f, sweep * 0.8f, false, stroke)
                        stroke.strokeWidth = 3f
                        stroke.color = withAlpha(0xFFFFFFFF.toInt(), alpha)
                        c.drawArc(rect, startAng + 24f, sweep * 0.8f, false, stroke)
                    }
                    stroke.strokeWidth = 3f
                    stroke.color = withAlpha(skin.glowColor, (alpha * 0.9f).toInt())
                    c.drawArc(rect, startAng + sweep - 0.5f, 0.5f, false, stroke)
                }
                AttackShape.CIRCLE -> {
                    val r = atk.range * U * 0.66f
                    val alpha = ((1f - k) * 200f + 40f).toInt().coerceIn(0, 255)
                    val rect = RectF(chestX - r, chestY - r * 0.62f, chestX + r, chestY + r * 0.62f)
                    stroke.style = Paint.Style.STROKE
                    stroke.strokeWidth = 16f * (1f - k * 0.45f)
                    stroke.color = withAlpha(skin.mainColor, (alpha * 0.4f).toInt())
                    c.drawOval(rect, stroke)
                    stroke.strokeWidth = 6f * (1f - k * 0.4f)
                    stroke.color = withAlpha(0xFFFFFFFF.toInt(), alpha)
                    c.drawArc(rect, facingAngle - 30f + 240f * k, 120f, false, stroke)
                    c.drawArc(rect, facingAngle + 150f + 240f * k, 120f, false, stroke)
                }
                AttackShape.LINE -> {
                    val len = atk.range * U * 0.7f
                    val dirX = f.facing.x
                    val dirY = f.facing.y * D
                    val ox = wx(f.attackOrigin.x)
                    val oy = wy(f.attackOrigin.y) - h * 0.5f
                    val prog = min(1f, k * 1.5f)
                    val ex = ox + dirX * len * prog
                    val ey = oy + dirY * len * prog
                    stroke.style = Paint.Style.STROKE
                    stroke.strokeCap = Paint.Cap.ROUND
                    stroke.strokeWidth = 22f * (1f - k * 0.5f)
                    stroke.color = withAlpha(skin.mainColor, 100)
                    c.drawLine(ox, oy, ex, ey, stroke)
                    stroke.strokeWidth = 8f * (1f - k * 0.5f)
                    stroke.color = withAlpha(0xFFFFFFFF.toInt(), 225)
                    c.drawLine(ox, oy, ex, ey, stroke)
                    stroke.strokeCap = Paint.Cap.BUTT
                }
            }
            AttackMode.PROJECTILE, AttackMode.HAZARD -> {
                val castProg = (p / max(atk.windup, 0.01f)).coerceIn(0f, 1f)
                val fx = wx(f.pos.x)
                val fy = wy(f.pos.y)
                val r = (0.7f + 0.6f * castProg) * U * 0.6f
                stroke.style = Paint.Style.STROKE
                stroke.strokeWidth = 2.6f
                stroke.color = withAlpha(skin.glowColor, (190 * castProg).toInt().coerceIn(0, 255))
                c.drawOval(fx - r, fy - r * D - 2f, fx + r, fy + r * D - 2f, stroke)
                paint.style = Paint.Style.FILL
                for (i in 0 until 5) {
                    val a = clock * 4.2f + i * 1.256f
                    val rr = r * 0.82f
                    paint.color = withAlpha(skin.glowColor, (215 * castProg).toInt().coerceIn(0, 255))
                    c.drawCircle(fx + cos(a).toFloat() * rr, fy - 18f - 34f * castProg - 10f * sin(a * 1.7f), 3f, paint)
                }
            }
        }
    }

    private fun drawBoss(c: Canvas, world: RaidWorld, boss: Boss) {
        val sx = wx(boss.pos.x)
        val sy = wy(boss.pos.y)
        val bmp = Art.boss()
        val hFull = 228f
        val tall = if (boss.state == BossState.GROGGY || boss.state == BossState.STUNNED) 0.84f else 1f
        val h = hFull * tall
        val w = bmp.width * (h / bmp.height)

        // enrage / groggy aura behind the body
        paint.style = Paint.Style.FILL
        paint.shader = null
        if (boss.phase == 2 && !boss.isDead) {
            val pulse = 0.5f + 0.5f * sin(clock * 5f)
            paint.shader = RadialGradient(
                sx, sy - h * 0.45f, 150f,
                intArrayOf(withAlpha(0xFFFF3D3D.toInt(), (55 + 45 * pulse).toInt()), 0x00000000), null, Shader.TileMode.CLAMP
            )
            c.drawCircle(sx, sy - h * 0.45f, 150f, paint)
            paint.shader = null
        }
        if (boss.isGroggy) {
            val pulse = 0.5f + 0.5f * sin(clock * 7f)
            paint.shader = RadialGradient(
                sx, sy - 30f, 170f,
                intArrayOf(withAlpha(0xFFFFE066.toInt(), (45 + 40 * pulse).toInt()), 0x00000000), null, Shader.TileMode.CLAMP
            )
            c.drawCircle(sx, sy - 30f, 170f, paint)
            paint.shader = null
            stroke.style = Paint.Style.STROKE
            stroke.strokeWidth = 3.5f
            stroke.color = withAlpha(0xFFFFE066.toInt(), 190)
            c.drawOval(sx - 120f, sy - 34f, sx + 120f, sy + 30f, stroke)
        }

        var rot = 0f
        var scX = 1f
        var scY = 1f
        var dx = 0f
        when (boss.state) {
            BossState.TELEGRAPH -> {
                val p = 0.5f + 0.5f * sin(clock * 20f)
                scX = 1f + 0.02f * p
                scY = 1f - 0.02f * p
            }
            BossState.CHARGING -> {
                rot = if (boss.chargeDir.x >= 0f) 9f else -9f
                dx = if (boss.chargeDir.x >= 0f) 8f else -8f
            }
            BossState.RECOVER -> scY = 0.95f
            BossState.GROGGY -> {
                rot = 3f * sin(clock * 2.2f)
            }
            BossState.STUNNED -> rot = 4f * sin(clock * 24f)
            BossState.DEAD -> {
                rot = 4f
                scY = 0.95f
            }
            else -> {}
        }
        val bob = if (boss.state == BossState.IDLE) sin(clock * 2.0f) * 3f else 0f
        c.save()
        c.translate(sx + dx, sy + bob)
        c.rotate(rot, 0f, -h * 0.30f)
        c.scale(scX, scY)
        tmpRect.set(-w / 2f, -h, w / 2f, 0f)
        spritePaint.alpha = 255
        spritePaint.colorFilter = if (boss.phase == 2) phase2Filter else null
        c.drawBitmap(bmp, null, tmpRect, spritePaint)
        if (boss.hitFlash > 0f) {
            silhouettePaint.colorFilter = silFilter(0xFFFFFFFF.toInt())
            silhouettePaint.alpha = ((boss.hitFlash / 0.10f).coerceIn(0f, 1f) * 95f).toInt()
            c.drawBitmap(bmp, null, tmpRect, silhouettePaint)
        }
        if (boss.isGroggy) {
            silhouettePaint.colorFilter = silFilter(0xFFFFE066.toInt())
            silhouettePaint.alpha = 55
            c.drawBitmap(bmp, null, tmpRect, silhouettePaint)
        }
        c.restore()

        // breakable part markers
        if (!boss.isDead) {
            for (p in boss.parts) {
                val px = wx(boss.pos.x + p.offset.x)
                val py = wy(boss.pos.y + p.offset.y) - 26f
                val d = 6.5f
                val path = Path()
                path.moveTo(px, py - d); path.lineTo(px + d, py); path.lineTo(px, py + d); path.lineTo(px - d, py); path.close()
                if (p.broken) {
                    paint.style = Paint.Style.FILL
                    paint.color = withAlpha(0xFF6B6785.toInt(), 130)
                    c.drawPath(path, paint)
                } else {
                    val pulse = 0.5f + 0.5f * sin(clock * 4f + p.offset.x)
                    paint.style = Paint.Style.FILL
                    paint.color = withAlpha(0xFFFFB347.toInt(), (110 + 90 * pulse).toInt())
                    c.drawPath(path, paint)
                    stroke.style = Paint.Style.STROKE
                    stroke.strokeWidth = 1.6f
                    stroke.color = withAlpha(0xFFFFFFFF.toInt(), 150)
                    c.drawPath(path, stroke)
                }
            }
        }
    }

    // ------------------------------------------------------------------ projectiles, bursts, particles, texts

    private fun drawWorldFx(c: Canvas, world: RaidWorld) {
        // projectiles (mage bolts)
        paint.style = Paint.Style.FILL
        paint.shader = null
        for (p in world.projectiles) {
            val x = wx(p.pos.x)
            val y = wy(p.pos.y) - 58f
            val tx = x - p.dir.x * 30f
            val ty = y - p.dir.y * 30f * D
            paint.shader = null
            paint.color = withAlpha(p.color, 70)
            c.drawCircle(tx, ty, 12f, paint)
            paint.color = withAlpha(p.color, 130)
            c.drawCircle((x + tx) / 2f, (y + ty) / 2f, 11f, paint)
            paint.shader = RadialGradient(
                x, y, 22f,
                intArrayOf(withAlpha(p.color, 240), withAlpha(p.color, 90), 0x00000000),
                floatArrayOf(0f, 0.5f, 1f), Shader.TileMode.CLAMP
            )
            c.drawCircle(x, y, 22f, paint)
            paint.shader = null
            paint.color = 0xFFFFFFFF.toInt()
            c.drawCircle(x, y, 6f, paint)
        }

        // afterimages (dodge rolls)
        for (a in world.afterimages) {
            val alpha = ((a.life / a.maxLife) * 120f).toInt().coerceIn(0, 255)
            if (alpha <= 2) continue
            val bmp = Art.battleSprite(a.classId)
            val h = 142f
            val w = bmp.width * (h / bmp.height)
            val x = wx(a.pos.x)
            val y = wy(a.pos.y)
            c.save()
            c.translate(x, y)
            if (a.facing.x < 0f) c.scale(-1f, 1f)
            tmpRect.set(-w / 2f, -h, w / 2f, 0f)
            silhouettePaint.colorFilter = silFilter(a.tint)
            silhouettePaint.alpha = alpha
            c.drawBitmap(bmp, null, tmpRect, silhouettePaint)
            c.restore()
        }

        // expanding ground/impact bursts
        for (b in world.bursts) {
            val p = 1f - (b.life / b.maxLife).coerceIn(0f, 1f)
            val alpha = ((1f - p) * 235f).toInt().coerceIn(0, 255)
            val x = wx(b.pos.x)
            val y = wy(b.pos.y)
            val rx = (0.35f + 0.95f * p) * b.radius * U
            paint.style = Paint.Style.FILL
            paint.shader = null
            if (b.kind >= 1) {
                // vertical glow column
                paint.shader = LinearGradient(
                    0f, y - 190f * (0.4f + p), 0f, y,
                    intArrayOf(0x00000000, withAlpha(b.color, (alpha * 0.45f).toInt())), null, Shader.TileMode.CLAMP
                )
                c.drawRect(x - rx * 0.55f, y - 190f * (0.4f + p), x + rx * 0.55f, y, paint)
                paint.shader = null
            }
            stroke.style = Paint.Style.STROKE
            stroke.strokeWidth = if (b.kind >= 1) 6f * (1f - p * 0.6f) else 4f * (1f - p * 0.6f)
            stroke.color = withAlpha(b.color, alpha)
            c.drawOval(x - rx, y - rx * D, x + rx, y + rx * D, stroke)
            if (b.kind == 2) {
                paint.style = Paint.Style.FILL
                paint.color = withAlpha(0xFFFFFFFF.toInt(), (alpha * 0.30f).toInt())
                c.drawOval(x - rx * 0.6f, y - rx * 0.6f * D, x + rx * 0.6f, y + rx * 0.6f * D, paint)
            }
        }

        // particles
        paint.style = Paint.Style.FILL
        paint.shader = null
        for (p in world.particles) {
            val a = ((p.life / p.maxLife).coerceIn(0f, 1f) * 255f).toInt().coerceIn(0, 255)
            if (a <= 3) continue
            val x = wx(p.pos.x)
            val y = wy(p.pos.y) - p.z
            paint.color = withAlpha(p.color, a)
            if (p.shape == 1) {
                c.drawRect(x - p.size * 0.5f, y - p.size * 0.5f, x + p.size * 0.5f, y + p.size * 0.5f, paint)
            } else {
                c.drawCircle(x, y, p.size * (0.4f + 0.6f * (p.life / p.maxLife)), paint)
            }
        }

        // floating damage / callout texts
        for (ft in world.floatTexts) {
            val frac = 1f - (ft.life / ft.maxLife).coerceIn(0f, 1f)
            val x = wx(ft.pos.x)
            val y = wy(ft.pos.y) - 44f - frac * 52f
            val alpha = (min(1f, ft.life / 0.28f) * 255f).toInt().coerceIn(0, 255)
            val isCrit = ft.bold && ft.text.endsWith("!")
            val pop = if (isCrit) 1f + 0.25f * max(0f, 1f - frac * 5f) else 1f
            drawText(c, ft.text, x, y, ft.size * pop, withAlpha(ft.color, alpha), Paint.Align.CENTER, bold = ft.bold, shadow = true)
        }
    }

    // ------------------------------------------------------------------ HUD

    private fun drawHud(c: Canvas, world: RaidWorld, touch: HudTouchState) {
        val p = world.player
        val W = designW
        val H = designH

        // low-HP vignette / hit flash
        if (world.result == null) {
            if (p.alive && p.hpRatio < 0.32f) {
                val pul = 0.5f + 0.5f * sin(clock * 5f)
                paint.style = Paint.Style.FILL
                paint.shader = LinearGradient(0f, 0f, 90f, 0f, intArrayOf(withAlpha(0xFFFF2030.toInt(), (110 + 70 * pul).toInt()), 0x00000000), null, Shader.TileMode.CLAMP)
                c.drawRect(0f, 0f, 90f, H, paint)
                paint.shader = LinearGradient(W, 0f, W - 90f, 0f, intArrayOf(withAlpha(0xFFFF2030.toInt(), (110 + 70 * pul).toInt()), 0x00000000), null, Shader.TileMode.CLAMP)
                c.drawRect(W - 90f, 0f, W, H, paint)
                paint.shader = null
            }
            if (p.hitFlash > 0f) {
                paint.color = withAlpha(0xFFFF2030.toInt(), ((p.hitFlash / 0.3f).coerceIn(0f, 1f) * 90f).toInt())
                c.drawRect(0f, 0f, W, H, paint)
            }
        }

        drawBossHud(c, world)
        drawPartyHud(c, world)
        drawTopRightHud(c, world)
        drawJoystick(c, touch)
        drawActionButtons(c, world, touch)

        // onboarding hint during the first seconds
        if (world.raidTime < 5f && world.result == null) {
            val a = (1f - max(0f, world.raidTime - 3.5f) / 1.5f).coerceIn(0f, 1f)
            drawText(
                c, "왼쪽 조이스틱: 이동  ·  오른쪽 버튼: 공격 / 회피 / 부위파괴 / 궁극기  —  붉은 장판은 즉시 벗어나라!",
                cx, H - 18f, 17f, withAlpha(0xFFE8E0FF.toInt(), (a * 230f).toInt()), Paint.Align.CENTER, bold = false, shadow = true
            )
        }
    }

    private fun drawBossHud(c: Canvas, world: RaidWorld) {
        val boss = world.boss
        val barW = 520f
        val bx = cx - barW / 2f

        // name
        drawText(c, "${boss.name}  ·  ${boss.epithet}", cx, 24f, 22f, 0xFFFFE9E9.toInt(), Paint.Align.CENTER, bold = true, shadow = true)
        if (boss.phase == 2) {
            val blink = 0.55f + 0.45f * sin(clock * 8f)
            drawText(c, "광폭화", bx + barW + 8f, 24f, 17f, withAlpha(0xFFFF4D5E.toInt(), (255 * blink).toInt()), Paint.Align.LEFT, bold = true, shadow = true)
        }

        // hp ghost smoothing
        val hr = boss.hpRatio
        if (hr > lastBossHp) bossGhostHp = hr
        else bossGhostHp = max(hr, bossGhostHp - 0.07f * (1f / 60f) * 6f)
        lastBossHp = hr

        // bar frame
        paint.style = Paint.Style.FILL
        paint.shader = null
        paint.color = 0xF00D0A1A.toInt()
        c.drawRoundRect(bx - 3f, 31f, bx + barW + 3f, 51f, 10f, 10f, paint)
        stroke.style = Paint.Style.STROKE
        stroke.strokeWidth = 1.6f
        stroke.color = 0xFF5C4A94.toInt()
        c.drawRoundRect(bx - 3f, 31f, bx + barW + 3f, 51f, 10f, 10f, stroke)

        paint.style = Paint.Style.FILL
        if (bossGhostHp > 0.002f) {
            paint.color = 0xFFFFE9A8.toInt()
            c.drawRoundRect(bx, 34f, bx + barW * bossGhostHp, 48f, 7f, 7f, paint)
        }
        if (hr > 0.002f) {
            paint.shader = LinearGradient(
                bx, 0f, bx + barW, 0f,
                if (boss.phase == 2) intArrayOf(0xFFFF3D2E.toInt(), 0xFFFFA23D.toInt()) else intArrayOf(0xFFE0364F.toInt(), 0xFFFF7A6B.toInt()),
                null, Shader.TileMode.CLAMP
            )
            c.drawRoundRect(bx, 34f, bx + barW * hr, 48f, 7f, 7f, paint)
            paint.shader = null
        }
        // segment ticks at 25/50/75%
        stroke.strokeWidth = 1.4f
        stroke.color = 0x66000000
        for (f in floatArrayOf(0.25f, 0.5f, 0.75f)) {
            c.drawLine(bx + barW * f, 34f, bx + barW * f, 48f, stroke)
        }
        drawText(c, "${(hr * 100).roundToInt()}%", bx + barW + 10f, 47f, 16f, 0xFFFFD9D9.toInt(), Paint.Align.LEFT, bold = true, shadow = true)

        // stagger / groggy gauge
        val gy = 56f
        paint.color = 0xF00D0A1A.toInt()
        c.drawRoundRect(bx, gy, bx + barW, gy + 9f, 4.5f, 4.5f, paint)
        if (boss.isGroggy) {
            val blink = 0.6f + 0.4f * sin(clock * 10f)
            paint.color = withAlpha(0xFFFFE066.toInt(), (255 * blink).toInt())
            c.drawRoundRect(bx, gy, bx + barW * boss.groggyRatio, gy + 9f, 4.5f, 4.5f, paint)
            drawText(c, "그로기!", bx - 8f, gy + 9f, 16f, 0xFFFFE066.toInt(), Paint.Align.RIGHT, bold = true, shadow = true)
            drawText(c, "딜 타임 ${String.format(Locale.US, "%.1f", boss.groggyTimer)}s", bx + barW + 10f, gy + 10f, 15f, 0xFFFFE066.toInt(), Paint.Align.LEFT, bold = true, shadow = true)
        } else {
            val sr = boss.staggerRatio
            if (sr > 0.002f) {
                paint.shader = LinearGradient(bx, 0f, bx + barW, 0f, intArrayOf(0xFFFF9A3D.toInt(), 0xFFFFE066.toInt()), null, Shader.TileMode.CLAMP)
                c.drawRoundRect(bx, gy, bx + barW * sr, gy + 9f, 4.5f, 4.5f, paint)
                paint.shader = null
            }
            drawText(c, "그로기", bx - 8f, gy + 9f, 15f, 0xFFFFC24A.toInt(), Paint.Align.RIGHT, bold = true, shadow = true)
        }

        // part break status chips
        val chipW = 128f
        val gap = 8f
        val totalW = chipW * 3 + gap * 2
        val x0 = cx - totalW / 2f
        val cy = 72f
        for ((i, part) in boss.parts.withIndex()) {
            val x = x0 + i * (chipW + gap)
            paint.style = Paint.Style.FILL
            paint.shader = null
            paint.color = if (part.broken) 0xB01A0E16.toInt() else 0xCC141126.toInt()
            c.drawRoundRect(x, cy, x + chipW, cy + 26f, 7f, 7f, paint)
            stroke.style = Paint.Style.STROKE
            stroke.strokeWidth = 1.3f
            stroke.color = if (part.broken) 0xFF7A2A36.toInt() else 0xFF8A6E3A.toInt()
            c.drawRoundRect(x, cy, x + chipW, cy + 26f, 7f, 7f, stroke)
            if (part.broken) {
                drawText(c, "${part.name} ✕", x + chipW / 2f, cy + 18f, 15f, 0xFF8A8298.toInt(), Paint.Align.CENTER, bold = true, shadow = false)
            } else {
                drawText(c, part.name, x + 10f, cy + 18f, 15f, 0xFFFFE2B8.toInt(), Paint.Align.LEFT, bold = true, shadow = false)
                val bw = 36f
                val bx2 = x + chipW - bw - 8f
                paint.style = Paint.Style.FILL
                paint.color = 0xFF2A2340.toInt()
                c.drawRoundRect(bx2, cy + 9f, bx2 + bw, cy + 17f, 3f, 3f, paint)
                paint.color = 0xFFFFB347.toInt()
                c.drawRoundRect(bx2, cy + 9f, bx2 + bw * part.hpRatio, cy + 17f, 3f, 3f, paint)
            }
        }
    }

    private fun drawPartyHud(c: Canvas, world: RaidWorld) {
        val px0 = 16f
        var py = 14f
        for (f in world.party) {
            // row plate
            paint.style = Paint.Style.FILL
            paint.shader = null
            paint.color = if (f.isPlayer) 0x99130F2A.toInt() else 0x770B0A16
            c.drawRoundRect(px0, py, px0 + 238f, py + 50f, 12f, 12f, paint)
            if (f.isPlayer) {
                stroke.style = Paint.Style.STROKE
                stroke.strokeWidth = 1.2f
                stroke.color = 0x88F0C36A.toInt()
                c.drawRoundRect(px0, py, px0 + 238f, py + 50f, 12f, 12f, stroke)
            }

            // circular portrait crop from the avatar art
            val pcx = px0 + 27f
            val pcy = py + 25f
            val portrait = Art.portrait(f.classId)
            c.save()
            val clip = Path()
            clip.addCircle(pcx, pcy, 21f, Path.Direction.CW)
            c.clipPath(clip)
            tmpRect.set(pcx - 22f, pcy - 22f, pcx + 22f, pcy + 22f)
            spritePaint.alpha = if (f.downed || f.dead) 120 else 255
            spritePaint.colorFilter = if (f.downed || f.dead) grayFilter else tintFilterFor(f.outfit.armor)
            c.drawBitmap(portrait, null, tmpRect, spritePaint)
            c.restore()
            spritePaint.colorFilter = null
            stroke.style = Paint.Style.STROKE
            stroke.strokeWidth = 2.4f
            stroke.color = if (f.isPlayer) 0xFFF0C36A.toInt() else f.classId.color
            c.drawCircle(pcx, pcy, 21f, stroke)
            if (f.downed && !f.dead) {
                stroke.strokeWidth = 4f
                stroke.color = 0xFF7CFF9E.toInt()
                c.drawArc(RectF(pcx - 22f, pcy - 22f, pcx + 22f, pcy + 22f), -90f, 360f * f.reviveProgress.coerceIn(0f, 1f), false, stroke)
            }

            // name + role tag
            drawText(c, f.name, px0 + 56f, py + 19f, 17f, if (f.isPlayer) 0xFFF0C36A.toInt() else 0xFFEDE8FF.toInt(), Paint.Align.LEFT, bold = true, shadow = false)
            drawText(
                c,
                if (f.isPlayer) "YOU" else f.classId.displayName,
                px0 + 231f, py + 18f, 13f,
                if (f.isPlayer) 0xFFF0C36A.toInt() else 0xFF9A94B8.toInt(),
                Paint.Align.RIGHT, bold = true, shadow = false
            )

            // hp bar
            val hx = px0 + 56f
            val hbw = 176f
            paint.style = Paint.Style.FILL
            paint.color = 0xCC17132C.toInt()
            c.drawRoundRect(hx, py + 24f, hx + hbw, py + 33f, 3f, 3f, paint)
            if (f.alive) {
                val ratio = f.hpRatio
                paint.color = when {
                    ratio > 0.5f -> 0xFF6FE3A0.toInt()
                    ratio > 0.25f -> 0xFFFFD45E.toInt()
                    else -> 0xFFFF5A6E.toInt()
                }
                if (ratio > 0.01f) c.drawRoundRect(hx, py + 24f, hx + hbw * ratio, py + 33f, 3f, 3f, paint)
            } else {
                drawText(
                    c,
                    if (f.dead) "전투 불능" else "쓰러짐  ${ceil(f.downedTimer).toInt()}s",
                    hx + 3f, py + 32f, 13f,
                    if (f.dead) 0xFF8FA2C8.toInt() else 0xFFFF6B7A.toInt(), Paint.Align.LEFT, bold = true, shadow = false
                )
            }

            // ultimate gauge + (player) stamina
            paint.color = 0xCC17132C.toInt()
            c.drawRoundRect(hx, py + 36f, hx + hbw, py + 40f, 2f, 2f, paint)
            if (f.ultRatio > 0.01f) {
                paint.color = if (f.ultRatio >= 1f) 0xFFFFE066.toInt() else 0xFFB08CFF.toInt()
                c.drawRoundRect(hx, py + 36f, hx + hbw * f.ultRatio, py + 40f, 2f, 2f, paint)
            }
            if (f.isPlayer) {
                paint.color = 0xCC17132C.toInt()
                c.drawRoundRect(hx, py + 42f, hx + hbw, py + 46f, 2f, 2f, paint)
                paint.color = if (f.stamina >= RaidBalance.DODGE_COST) 0xFF6FD8FF.toInt() else 0xFFFF6B7A.toInt()
                if (f.staminaRatio > 0.01f) c.drawRoundRect(hx, py + 42f, hx + hbw * f.staminaRatio, py + 46f, 2f, 2f, paint)
            }
            py += 56f
        }
    }

    private fun drawTopRightHud(c: Canvas, world: RaidWorld) {
        val W = designW
        // pause button
        paint.style = Paint.Style.FILL
        paint.shader = null
        paint.color = 0xCC141126.toInt()
        c.drawCircle(W - 44f, 44f, 23f, paint)
        stroke.style = Paint.Style.STROKE
        stroke.strokeWidth = 2f
        stroke.color = 0xFF8A7FB8.toInt()
        c.drawCircle(W - 44f, 44f, 23f, stroke)
        paint.style = Paint.Style.FILL
        paint.color = 0xFFEDE8FF.toInt()
        VectorIcons.draw(c, VectorIcons.PAUSE, W - 44f, 44f, 11f, paint)

        drawText(c, ProfileCodec.mmss(world.raidTime), W - 78f, 42f, 22f, 0xFFF2EEFF.toInt(), Paint.Align.RIGHT, bold = true, shadow = true)
        drawText(c, "누적 피해 ${world.totalDamage.roundToInt()}", W - 78f, 64f, 14f, 0xFFC9C2E8.toInt(), Paint.Align.RIGHT, bold = false, shadow = true)
        drawText(c, "부위 파괴 ${world.partBreaks}/3", W - 78f, 82f, 14f, 0xFFFFC24A.toInt(), Paint.Align.RIGHT, bold = true, shadow = true)
        world.partyCode?.let {
            drawText(c, "파티 $it", W - 78f, 100f, 13f, 0xFF8FD8FF.toInt(), Paint.Align.RIGHT, bold = true, shadow = true)
        }
    }

    private fun drawJoystick(c: Canvas, touch: HudTouchState) {
        val defX = 110f
        val defY = designH - 112f
        val baseX = if (touch.joyActive) touch.joyBaseX else defX
        val baseY = if (touch.joyActive) touch.joyBaseY else defY
        val alpha = if (touch.joyActive) 255 else 140
        paint.style = Paint.Style.FILL
        paint.shader = null
        paint.color = withAlpha(0xFFFFFFFF.toInt(), ((alpha * 0.13f).toInt()).coerceIn(0, 255))
        c.drawCircle(baseX, baseY, 78f, paint)
        stroke.style = Paint.Style.STROKE
        stroke.strokeWidth = 2.6f
        stroke.color = withAlpha(0xFFC9B8FF.toInt(), (alpha * 0.55f).toInt().coerceIn(0, 255))
        c.drawCircle(baseX, baseY, 78f, stroke)
        // direction ticks
        stroke.strokeWidth = 2f
        stroke.color = withAlpha(0xFFC9B8FF.toInt(), (alpha * 0.35f).toInt().coerceIn(0, 255))
        for (i in 0 until 4) {
            val a = Math.toRadians(i * 90.0)
            c.drawLine(
                baseX + cos(a).toFloat() * 62f, baseY + sin(a).toFloat() * 62f,
                baseX + cos(a).toFloat() * 72f, baseY + sin(a).toFloat() * 72f, stroke
            )
        }
        var kx = baseX
        var ky = baseY
        if (touch.joyActive) {
            val dx = touch.joyCurX - touch.joyBaseX
            val dy = touch.joyCurY - touch.joyBaseY
            val len = hypot(dx.toDouble(), dy.toDouble()).toFloat()
            val clamped = min(len, 52f)
            if (len > 0.001f) {
                kx = baseX + dx / len * clamped
                ky = baseY + dy / len * clamped
            }
        }
        paint.color = withAlpha(0xFF9A8CFF.toInt(), (alpha * 0.78f).toInt().coerceIn(0, 255))
        c.drawCircle(kx, ky, 30f, paint)
        stroke.strokeWidth = 2.6f
        stroke.color = withAlpha(0xFFE8DFFF.toInt(), alpha)
        c.drawCircle(kx, ky, 30f, stroke)
        paint.color = withAlpha(0xFFFFFFFF.toInt(), (alpha * 0.35f).toInt().coerceIn(0, 255))
        c.drawCircle(kx, ky, 11f, paint)
    }

    private fun drawActionButtons(c: Canvas, world: RaidWorld, touch: HudTouchState) {
        val p = world.player
        val alive = p.alive
        for (b in hudButtons) {
            if (b.id == HudIds.PAUSE) continue
            val pressed = (touch.pressedMask and b.id) != 0
            when (b.id) {
                HudIds.ATTACK -> {
                    val comboN = p.comboLength
                    val step = if (p.state == FighterState.ATTACK && p.attack?.role == AttackRole.COMBO) p.attack?.comboStep ?: 0 else if (p.comboWindow > 0f) p.comboIndex else 0
                    drawActionButton(
                        c, b.x, b.y, b.r, 0xFFE0614F.toInt(), 0xFFFFB9A8.toInt(), VectorIcons.SWORD,
                        cooldownRatio = 0f, cdText = null, gaugeRatio = -1f, readyGlow = false, label = "공격", enabled = alive, pressed = pressed
                    )
                    // combo step dots
                    for (i in 0 until comboN) {
                        val dx = (i - (comboN - 1) / 2f) * 13f
                        paint.style = Paint.Style.FILL
                        paint.color = if (i == step && alive) 0xFFFFE066.toInt() else 0xFF5A5570.toInt()
                        c.drawCircle(b.x + dx, b.y + b.r - 13f, 3.4f, paint)
                    }
                }
                HudIds.DODGE -> {
                    val ok = alive && p.stamina >= RaidBalance.DODGE_COST && p.dodgeCooldown <= 0f
                    val cdRatio = (p.dodgeCooldown / (RaidBalance.DODGE_TIME + RaidBalance.DODGE_COOLDOWN)).coerceIn(0f, 1f)
                    drawActionButton(
                        c, b.x, b.y, b.r, 0xFF39A8FF.toInt(), 0xFFB8E8FF.toInt(), VectorIcons.DODGE,
                        cooldownRatio = if (p.dodgeCooldown > 0f) cdRatio else 0f, cdText = null, gaugeRatio = -1f,
                        readyGlow = false, label = "회피", enabled = ok, pressed = pressed
                    )
                    // stamina ring
                    stroke.style = Paint.Style.STROKE
                    stroke.strokeWidth = 4f
                    stroke.color = if (p.stamina >= RaidBalance.DODGE_COST) 0xFF6FD8FF.toInt() else 0xFFFF6B7A.toInt()
                    c.drawArc(RectF(b.x - b.r - 5f, b.y - b.r - 5f, b.x + b.r + 5f, b.y + b.r + 5f), -90f, 360f * p.staminaRatio, false, stroke)
                }
                HudIds.SKILL1 -> {
                    val cd = p.skill1Cooldown
                    val maxCd = RaidBalance.skill1(p.classId).cooldown
                    val ok = alive && cd <= 0f
                    drawActionButton(
                        c, b.x, b.y, b.r, 0xFFFFB347.toInt(), 0xFFFFE0A8.toInt(), VectorIcons.BREAK,
                        cooldownRatio = (cd / maxCd).coerceIn(0f, 1f), cdText = if (cd > 0f) String.format(Locale.US, if (cd >= 1f) "%.0f" else "%.1f", cd) else null,
                        gaugeRatio = -1f, readyGlow = ok, label = "부위파괴", enabled = ok, pressed = pressed
                    )
                }
                HudIds.ULT -> {
                    val ready = alive && p.ult >= RaidBalance.ULT_MAX
                    drawActionButton(
                        c, b.x, b.y, b.r, 0xFFB06BFF.toInt(), 0xFFE3C8FF.toInt(), VectorIcons.ULT,
                        cooldownRatio = 0f, cdText = null, gaugeRatio = p.ultRatio, readyGlow = ready,
                        label = "궁극기", enabled = alive, pressed = pressed
                    )
                }
            }
        }
    }

    private fun drawActionButton(
        c: Canvas,
        x: Float,
        y: Float,
        r: Float,
        baseColor: Int,
        ringColor: Int,
        icon: Int,
        cooldownRatio: Float,
        cdText: String?,
        gaugeRatio: Float,
        readyGlow: Boolean,
        label: String,
        enabled: Boolean,
        pressed: Boolean
    ) {
        paint.style = Paint.Style.FILL
        paint.shader = null
        if (readyGlow) {
            val pulse = 0.5f + 0.5f * sin(clock * 6f)
            paint.shader = RadialGradient(
                x, y, r * 1.7f,
                intArrayOf(withAlpha(ringColor, (95 + 70 * pulse).toInt()), 0x00000000), null, Shader.TileMode.CLAMP
            )
            c.drawCircle(x, y, r * 1.7f, paint)
            paint.shader = null
        }
        paint.color = 0xCC120F24.toInt()
        c.drawCircle(x, y, r, paint)
        paint.color = withAlpha(baseColor, if (enabled) 70 else 28)
        c.drawCircle(x, y, r - 3f, paint)

        stroke.style = Paint.Style.STROKE
        stroke.strokeWidth = 3.5f
        stroke.color = if (enabled) ringColor else 0xFF5A5570.toInt()
        c.drawCircle(x, y, r, stroke)

        if (gaugeRatio >= 0f) {
            stroke.strokeWidth = 5.5f
            stroke.color = if (gaugeRatio >= 1f) 0xFFFFE066.toInt() else 0xFF8C6BE0.toInt()
            c.drawArc(RectF(x - r - 7f, y - r - 7f, x + r + 7f, y + r + 7f), -90f, 360f * gaugeRatio.coerceIn(0f, 1f), false, stroke)
        }

        if (cooldownRatio > 0.001f) {
            paint.style = Paint.Style.FILL
            paint.color = 0xBB05040C.toInt()
            c.drawArc(RectF(x - r, y - r, x + r, y + r), -90f, 360f * cooldownRatio.coerceIn(0f, 1f), true, paint)
        }

        paint.style = Paint.Style.FILL
        paint.color = if (enabled) 0xFFF4F0FF.toInt() else 0xFF77728F.toInt()
        VectorIcons.draw(c, icon, x, y, r * 0.5f, paint)

        if (!cdText.isNullOrEmpty()) {
            drawText(c, cdText, x, y + 8f, r * 0.62f, 0xFFFFFFFF.toInt(), Paint.Align.CENTER, bold = true, shadow = true)
        }
        if (pressed) {
            stroke.style = Paint.Style.STROKE
            stroke.strokeWidth = 4f
            stroke.color = 0xFFFFFFFF.toInt()
            c.drawCircle(x, y, r - 2f, stroke)
        }
        drawText(c, label, x, y + r + 19f, 15f, 0xFFE4DEF8.toInt(), Paint.Align.CENTER, bold = true, shadow = true)
    }

    // ------------------------------------------------------------------ text helper

    private fun drawText(
        c: Canvas,
        text: String,
        x: Float,
        y: Float,
        size: Float,
        color: Int,
        align: Paint.Align,
        bold: Boolean,
        shadow: Boolean
    ) {
        textPaint.textAlign = align
        textPaint.textSize = size
        textPaint.color = color
        textPaint.typeface = if (bold) Typeface.DEFAULT_BOLD else Typeface.DEFAULT
        if (shadow) {
            textPaint.setShadowLayer(size * 0.16f, 0f, size * 0.09f, 0xCC000000.toInt())
        } else {
            textPaint.clearShadowLayer()
        }
        c.drawText(text, x, y, textPaint)
        textPaint.clearShadowLayer()
    }
}
