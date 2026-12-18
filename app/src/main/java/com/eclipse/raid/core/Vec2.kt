package com.eclipse.raid.core

import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.sin
import kotlin.math.sqrt

/** 2D vector used for the quarter-view ground plane (x = right, y = depth toward camera). */
data class Vec2(val x: Float, val y: Float) {
    operator fun plus(o: Vec2) = Vec2(x + o.x, y + o.y)
    operator fun minus(o: Vec2) = Vec2(x - o.x, y - o.y)
    operator fun times(s: Float) = Vec2(x * s, y * s)
    operator fun div(s: Float) = Vec2(x / s, y / s)
    operator fun unaryMinus() = Vec2(-x, -y)

    fun length(): Float = sqrt(x * x + y * y)
    fun lengthSq(): Float = x * x + y * y

    /** Returns ZERO for a zero-length vector so callers can detect a missing direction. */
    fun normalized(): Vec2 {
        val l = length()
        return if (l > 0.00001f) Vec2(x / l, y / l) else ZERO
    }

    fun dot(o: Vec2): Float = x * o.x + y * o.y
    fun angle(): Float = atan2(y, x)

    fun rotated(rad: Float): Vec2 {
        val c = cos(rad)
        val s = sin(rad)
        return Vec2(x * c - y * s, x * s + y * c)
    }

    fun distTo(o: Vec2): Float = (this - o).length()
    fun distSqTo(o: Vec2): Float = (this - o).lengthSq()

    companion object {
        val ZERO = Vec2(0f, 0f)
        fun fromAngle(rad: Float): Vec2 = Vec2(cos(rad), sin(rad))
    }
}
