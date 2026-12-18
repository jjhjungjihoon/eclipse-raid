package com.eclipse.raid

import com.eclipse.raid.core.CircleShape
import com.eclipse.raid.core.FanShape
import com.eclipse.raid.core.Geometry
import com.eclipse.raid.core.LaneShape
import com.eclipse.raid.core.Vec2
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class GeometryTest {

    @Test
    fun normalizeAngleWrapsIntoMinusPiToPi() {
        assertEquals(0f, Geometry.normalizeAngle(0f), 1e-5f)
        assertEquals(-3.0f, Geometry.normalizeAngle(-3.0f), 1e-5f)
        val wrapped = Geometry.normalizeAngle((Math.PI * 2 + 0.5).toFloat())
        assertEquals(0.5f, wrapped, 1e-4f)
        val back = Geometry.normalizeAngle((-Math.PI * 2 - 0.5).toFloat())
        assertEquals(-0.5f, back, 1e-4f)
    }

    @Test
    fun clampArenaProjectsOutsidePointsBackToTheEllipse() {
        val inside = Vec2(2f, 1f)
        assertEquals(inside, Geometry.clampArena(inside, 10f, 5f))
        val out = Vec2(30f, 0f)
        val clamped = Geometry.clampArena(out, 10f, 5f)
        assertEquals(10f, clamped.x, 1e-3f)
        assertEquals(0f, clamped.y, 1e-3f)
        assertTrue(Geometry.insideArena(clamped, 10f, 5f))
        val corner = Vec2(30f, 30f)
        val c2 = Geometry.clampArena(corner, 10f, 5f)
        assertTrue(((c2.x / 10f) * (c2.x / 10f) + (c2.y / 5f) * (c2.y / 5f)) <= 1.0001f)
    }

    @Test
    fun fanShapeCoversArcAndRejectsOutside() {
        val fan = FanShape(Vec2.ZERO, 0f, Geometry.deg(60f), 5f)
        assertTrue(fan.contains(Vec2(3f, 0f)))
        assertTrue(fan.contains(Vec2(2.4f, 1.2f)))  // ~26°, inside the 60° half angle
        assertFalse(fan.contains(Vec2(0f, 1f)))    // 90° is outside
        assertFalse(fan.contains(Vec2(-1f, 0f)))
        assertFalse(fan.contains(Vec2(6f, 0f)))
        assertTrue(fan.containsWithMargin(Vec2(5.2f, 0f), 0.5f))
    }

    @Test
    fun fanShapeAngleBoundary() {
        val fan = FanShape(Vec2.ZERO, 0f, Geometry.deg(45f), 5f)
        assertTrue(fan.contains(Vec2(1f, 0.9f)))     // ~42°
        assertFalse(fan.contains(Vec2(0.2f, 1f)))    // ~79°
    }

    @Test
    fun circleShapeAndMargin() {
        val c = CircleShape(Vec2(1f, 1f), 2f)
        assertTrue(c.contains(Vec2(2f, 1f)))
        assertFalse(c.contains(Vec2(4f, 1f)))
        assertTrue(c.containsWithMargin(Vec2(3.8f, 1f), 1f))
    }

    @Test
    fun laneShapeCoversRectangleAlongDirection() {
        val lane = LaneShape(Vec2.ZERO, 0f, 10f, 2f)
        assertTrue(lane.contains(Vec2(5f, 0.9f)))
        assertTrue(lane.contains(Vec2(0f, -0.9f)))
        assertFalse(lane.contains(Vec2(-0.5f, 0f)))
        assertFalse(lane.contains(Vec2(5f, 1.2f)))
        assertTrue(lane.containsWithMargin(Vec2(5f, 1.4f), 0.5f))
        assertTrue(lane.containsWithMargin(Vec2(10.4f, 0f), 0.5f))
    }
}
