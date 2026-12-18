package com.eclipse.raid.core

import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.asin
import kotlin.math.atan2
import kotlin.math.min
import kotlin.math.sqrt

/** Ground-plane geometry helpers: arena bounds and boss telegraph shapes. */
object Geometry {
    private const val PI_F = PI.toFloat()
    private const val TWO_PI_F = (PI * 2.0).toFloat()

    fun normalizeAngle(a: Float): Float {
        var x = a
        while (x <= -PI_F) x += TWO_PI_F
        while (x > PI_F) x -= TWO_PI_F
        return x
    }

    /** Projects a point back into the oval arena if it left the ellipse (x/a)^2 + (y/b)^2 <= 1. */
    fun clampArena(p: Vec2, a: Float, b: Float): Vec2 {
        val q = (p.x / a) * (p.x / a) + (p.y / b) * (p.y / b)
        if (q <= 1f) return p
        val s = 1f / sqrt(q)
        return Vec2(p.x * s, p.y * s)
    }

    fun insideArena(p: Vec2, a: Float, b: Float): Boolean =
        (p.x / a) * (p.x / a) + (p.y / b) * (p.y / b) <= 1f

    fun deg(d: Float): Float = (d * PI / 180.0).toFloat()
}

/** A shape lying on the battle ground plane. All boss telegraphs and player hitboxes use these. */
sealed class GroundShape {
    abstract fun contains(p: Vec2): Boolean

    /** Same test with the shape inflated by [margin] (used for large boss bodies and safety margins). */
    open fun containsWithMargin(p: Vec2, margin: Float): Boolean = contains(p)

    abstract fun center(): Vec2

    /** Approximate radius from [center], for escape heuristics and visuals. */
    abstract fun extent(): Float
}

data class FanShape(
    val origin: Vec2,
    val dirAngle: Float,
    val halfAngle: Float,
    val radius: Float
) : GroundShape() {
    override fun contains(p: Vec2): Boolean = containsWithMargin(p, 0f)

    override fun containsWithMargin(p: Vec2, margin: Float): Boolean {
        val d = p - origin
        val dist = d.length()
        if (dist > radius + margin) return false
        if (dist < 0.001f) return true
        val ang = abs(Geometry.normalizeAngle(atan2(d.y, d.x) - dirAngle))
        val extra = if (margin > 0f) asin(min(1f, margin / dist)) else 0f
        return ang <= halfAngle + extra
    }

    override fun center(): Vec2 = origin + Vec2.fromAngle(dirAngle) * (radius * 0.55f)
    override fun extent(): Float = radius
}

data class CircleShape(val mid: Vec2, val radius: Float) : GroundShape() {
    override fun contains(p: Vec2): Boolean = p.distSqTo(mid) <= radius * radius

    override fun containsWithMargin(p: Vec2, margin: Float): Boolean {
        val r = radius + margin
        return p.distSqTo(mid) <= r * r
    }

    override fun center(): Vec2 = mid
    override fun extent(): Float = radius
}

/** A rectangle lane: starts at [origin], extends [length] along [dirAngle], total thickness [width]. */
data class LaneShape(
    val origin: Vec2,
    val dirAngle: Float,
    val length: Float,
    val width: Float
) : GroundShape() {
    private val dir = Vec2.fromAngle(dirAngle)
    private val perp = Vec2(-dir.y, dir.x)

    override fun contains(p: Vec2): Boolean = containsWithMargin(p, 0f)

    override fun containsWithMargin(p: Vec2, margin: Float): Boolean {
        val d = p - origin
        val u = d.dot(dir)
        val v = abs(d.dot(perp))
        return u >= -margin && u <= length + margin && v <= width / 2f + margin
    }

    override fun center(): Vec2 = origin + dir * (length * 0.5f)
    override fun extent(): Float = length * 0.5f
}
