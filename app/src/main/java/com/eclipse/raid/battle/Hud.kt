package com.eclipse.raid.battle

/** Live touch state shared between [BattleSurfaceView] (UI thread) and [BattleRenderer] (game thread). */
class HudTouchState {
    @Volatile var joyActive: Boolean = false
    @Volatile var joyBaseX: Float = 0f
    @Volatile var joyBaseY: Float = 0f
    @Volatile var joyCurX: Float = 0f
    @Volatile var joyCurY: Float = 0f
    @Volatile var pressedMask: Int = 0
}

data class HudButton(val id: Int, val x: Float, val y: Float, val r: Float)

object HudIds {
    const val ATTACK = 1
    const val DODGE = 2
    const val SKILL1 = 4
    const val ULT = 8
    const val PAUSE = 16
}
