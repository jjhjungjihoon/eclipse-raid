package com.eclipse.raid.battle

import android.content.Context
import android.graphics.Canvas
import android.util.AttributeSet
import android.view.MotionEvent
import android.view.SurfaceHolder
import android.view.SurfaceView
import com.eclipse.raid.core.HeroProfile
import com.eclipse.raid.core.PlayerInput
import com.eclipse.raid.core.RaidResult
import com.eclipse.raid.core.RaidWorld
import kotlin.math.hypot

/**
 * SurfaceView that runs the 60fps battle loop on its own thread and feeds multitouch input
 * (left floating joystick + right action buttons) into the pure-Kotlin [RaidWorld].
 */
class BattleSurfaceView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null
) : SurfaceView(context, attrs), SurfaceHolder.Callback {

    private val renderer = BattleRenderer()
    private val touchState = HudTouchState()
    private val input = PlayerInput()
    private val lock = Any()

    @Volatile private var world: RaidWorld? = null
    @Volatile private var running = false
    @Volatile private var paused = false

    var onResult: ((RaidResult) -> Unit)? = null
    var onPauseRequest: (() -> Unit)? = null

    private var resultNotified = false
    private var thread: Thread? = null

    // pointer bookkeeping (UI thread only, guarded by lock)
    private var joyPointer = -1
    private val buttonPointers = HashMap<Int, Int>()
    private var pausePointer = -1

    init {
        holder.addCallback(this)
        isFocusable = true
    }

    fun startRaid(profile: HeroProfile, partyCode: String? = null, seed: Long = System.nanoTime()) {
        synchronized(lock) {
            paused = false
            resultNotified = false
            world = RaidWorld(profile, seed, partyCode)
            resetInput()
            joyPointer = -1
            pausePointer = -1
            buttonPointers.clear()
            touchState.joyActive = false
            touchState.pressedMask = 0
        }
    }

    fun setPaused(p: Boolean) {
        synchronized(lock) {
            paused = p
            if (p) {
                resetInput()
                joyPointer = -1
                pausePointer = -1
                buttonPointers.clear()
                touchState.joyActive = false
                touchState.pressedMask = 0
            }
        }
    }

    private fun resetInput() {
        input.moveX = 0f
        input.moveY = 0f
        input.attackPressed = false
        input.attackHeld = false
        input.dodgePressed = false
        input.skill1Pressed = false
        input.skill2Pressed = false
    }

    // ------------------------------------------------------------------ SurfaceHolder

    override fun surfaceCreated(holder: SurfaceHolder) {
        startLoop()
    }

    override fun surfaceChanged(holder: SurfaceHolder, format: Int, width: Int, height: Int) {
        synchronized(lock) {
            if (width > 0 && height > 0) renderer.resize(width, height)
        }
    }

    override fun surfaceDestroyed(holder: SurfaceHolder) {
        stopLoop()
    }

    private fun startLoop() {
        if (running) return
        running = true
        thread = Thread({ gameLoop() }, "eclipse-raid-loop").also { it.start() }
    }

    private fun stopLoop() {
        running = false
        val t = thread
        thread = null
        try {
            t?.join(900)
        } catch (_: InterruptedException) {
        }
    }

    private fun gameLoop() {
        var last = System.nanoTime()
        while (running) {
            val frameStart = System.nanoTime()
            var dt = ((frameStart - last) / 1_000_000_000.0).toFloat()
            last = frameStart
            if (dt > 0.05f) dt = 0.05f
            if (dt < 0f) dt = 0f

            synchronized(lock) {
                val w = world
                if (w != null) {
                    if (renderer.screenW <= 1 && width > 0 && height > 0) renderer.resize(width, height)
                    if (!paused) {
                        if (touchState.joyActive) {
                            val dx = touchState.joyCurX - touchState.joyBaseX
                            val dy = touchState.joyCurY - touchState.joyBaseY
                            val len = hypot(dx.toDouble(), dy.toDouble()).toFloat()
                            if (len > 6f) {
                                val mag = (len / 52f).coerceIn(0f, 1f)
                                input.moveX = dx / len * mag
                                input.moveY = dy / len * mag
                            } else {
                                input.moveX = 0f
                                input.moveY = 0f
                            }
                        } else {
                            input.moveX = 0f
                            input.moveY = 0f
                        }
                        w.update(dt, input)
                        if (w.result != null && !resultNotified) {
                            resultNotified = true
                            val res = w.result!!
                            post { onResult?.invoke(res) }
                        }
                    }
                    drawFrame(w, if (paused) 0f else dt)
                }
            }

            val sleepMs = 16 - (System.nanoTime() - frameStart) / 1_000_000
            if (sleepMs > 0) {
                try {
                    Thread.sleep(sleepMs)
                } catch (_: InterruptedException) {
                    break
                }
            }
        }
    }

    private fun drawFrame(w: RaidWorld, dt: Float) {
        val h = holder
        var canvas: Canvas? = null
        try {
            canvas = h.lockHardwareCanvas()
        } catch (_: Throwable) {
            canvas = null
        }
        if (canvas == null) {
            try {
                canvas = h.lockCanvas()
            } catch (_: Throwable) {
                canvas = null
            }
        }
        if (canvas == null) return
        try {
            renderer.draw(canvas, w, touchState, dt)
        } catch (_: Throwable) {
            // never let one bad frame kill the loop
        } finally {
            try {
                h.unlockCanvasAndPost(canvas)
            } catch (_: Throwable) {
            }
        }
    }

    // ------------------------------------------------------------------ touch input

    override fun onTouchEvent(event: MotionEvent): Boolean {
        val s = renderer.scale
        if (s <= 0f) return true
        when (event.actionMasked) {
            MotionEvent.ACTION_DOWN, MotionEvent.ACTION_POINTER_DOWN -> {
                val idx = event.actionIndex
                val id = event.getPointerId(idx)
                val x = event.getX(idx) / s
                val y = event.getY(idx) / s
                synchronized(lock) { handleDown(id, x, y) }
            }
            MotionEvent.ACTION_MOVE -> {
                synchronized(lock) {
                    for (i in 0 until event.pointerCount) {
                        val id = event.getPointerId(i)
                        val x = event.getX(i) / s
                        val y = event.getY(i) / s
                        if (id == joyPointer) {
                            touchState.joyCurX = x
                            touchState.joyCurY = y
                        } else {
                            val btnId = buttonPointers[id]
                            if (btnId != null) {
                                val b = renderer.buttonById(btnId)
                                if (b != null && hypot((x - b.x).toDouble(), (y - b.y).toDouble()) > b.r * 1.9) {
                                    buttonPointers.remove(id)
                                    if (btnId == HudIds.ATTACK && buttonPointers.values.none { it == HudIds.ATTACK }) {
                                        input.attackHeld = false
                                        touchState.pressedMask = touchState.pressedMask and HudIds.ATTACK.inv()
                                    }
                                }
                            }
                        }
                    }
                }
            }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_POINTER_UP -> {
                val idx = event.actionIndex
                val id = event.getPointerId(idx)
                synchronized(lock) { handleUp(id) }
            }
            MotionEvent.ACTION_CANCEL -> {
                synchronized(lock) {
                    joyPointer = -1
                    pausePointer = -1
                    buttonPointers.clear()
                    touchState.joyActive = false
                    touchState.pressedMask = 0
                    input.attackHeld = false
                }
            }
        }
        return true
    }

    private fun handleDown(id: Int, x: Float, y: Float) {
        // left 42% of the screen is the floating joystick zone
        if (joyPointer == -1 && x < renderer.designW * 0.42f) {
            joyPointer = id
            touchState.joyBaseX = x.coerceIn(56f, renderer.designW * 0.40f)
            touchState.joyBaseY = y.coerceIn(96f, renderer.designH - 60f)
            touchState.joyCurX = x
            touchState.joyCurY = y
            touchState.joyActive = true
            return
        }
        val btn = renderer.hitButton(x, y) ?: return
        if (btn.id == HudIds.PAUSE) {
            pausePointer = id
            onPauseRequest?.invoke()
            return
        }
        buttonPointers[id] = btn.id
        touchState.pressedMask = touchState.pressedMask or btn.id
        when (btn.id) {
            HudIds.ATTACK -> {
                input.attackPressed = true
                input.attackHeld = true
            }
            HudIds.DODGE -> input.dodgePressed = true
            HudIds.SKILL1 -> input.skill1Pressed = true
            HudIds.ULT -> input.skill2Pressed = true
        }
    }

    private fun handleUp(id: Int) {
        if (id == joyPointer) {
            joyPointer = -1
            touchState.joyActive = false
            input.moveX = 0f
            input.moveY = 0f
        }
        if (id == pausePointer) pausePointer = -1
        val btnId = buttonPointers.remove(id)
        if (btnId != null) {
            if (btnId == HudIds.ATTACK) input.attackHeld = false
            if (buttonPointers.values.none { it == btnId }) {
                touchState.pressedMask = touchState.pressedMask and btnId.inv()
            }
        }
    }
}
