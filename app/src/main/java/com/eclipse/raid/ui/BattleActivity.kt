package com.eclipse.raid.ui

import android.app.Dialog
import android.os.Bundle
import android.view.ViewGroup
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.OnBackPressedCallback
import com.eclipse.raid.R
import com.eclipse.raid.battle.BattleSurfaceView
import com.eclipse.raid.core.ProfileCodec
import com.eclipse.raid.core.RaidBalance
import com.eclipse.raid.core.RaidResult
import com.eclipse.raid.data.ProfileStore
import com.google.android.material.button.MaterialButton
import kotlin.math.roundToInt

/** Hosts the SurfaceView battle and the XML pause/result dialogs. */
class BattleActivity : BaseGameActivity() {

    private lateinit var store: ProfileStore
    private lateinit var surface: BattleSurfaceView
    private var partyCode: String? = null
    private var resultDialog: Dialog? = null
    private var pauseDialog: Dialog? = null
    private var rewardApplied = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_battle)
        store = ProfileStore(this)
        surface = findViewById(R.id.battleSurface)
        partyCode = intent.getStringExtra(EXTRA_PARTY_CODE)
        surface.onPauseRequest = { showPauseDialog() }
        surface.onResult = { res -> handleResult(res) }
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                showPauseDialog()
            }
        })
        launchRaid()
    }

    private fun launchRaid() {
        rewardApplied = false
        surface.startRaid(store.load(), partyCode)
    }

    override fun onPause() {
        super.onPause()
        if (resultDialog?.isShowing != true) showPauseDialog()
    }

    override fun onDestroy() {
        pauseDialog?.dismiss()
        resultDialog?.dismiss()
        super.onDestroy()
    }

    private fun showPauseDialog() {
        if (isFinishing) return
        if (resultDialog?.isShowing == true || pauseDialog?.isShowing == true) return
        surface.setPaused(true)
        val d = Dialog(this, R.style.Theme_EclipseRaid_Dialog)
        d.setContentView(R.layout.dialog_pause)
        d.setCancelable(false)
        d.findViewById<MaterialButton>(R.id.btnResume).setOnClickListener {
            d.dismiss()
            surface.setPaused(false)
        }
        d.findViewById<MaterialButton>(R.id.btnAbandon).setOnClickListener {
            d.dismiss()
            finish()
        }
        d.setOnDismissListener { pauseDialog = null }
        pauseDialog = d
        d.show()
        val dens = resources.displayMetrics.density
        val sw = resources.displayMetrics.widthPixels
        val pw = maxOf((sw * 0.40f).toInt(), (270 * dens).toInt()).coerceAtMost((sw * 0.62f).toInt())
        d.window?.setLayout(pw, ViewGroup.LayoutParams.WRAP_CONTENT)
    }

    private fun handleResult(res: RaidResult) {
        if (!rewardApplied) {
            rewardApplied = true
            store.applyResult(res)
        }
        surface.setPaused(true)
        val dens = resources.displayMetrics.density
        val d = Dialog(this, R.style.Theme_EclipseRaid_Dialog)
        d.setContentView(R.layout.dialog_result)
        d.setCancelable(false)

        val title = d.findViewById<TextView>(R.id.txtResultTitle)
        title.text = if (res.victory) "원정 성공 — 사슬 끊긴 펜리르 격파!" else "원정 실패…"
        title.setTextColor(if (res.victory) 0xFFF0C36A.toInt() else 0xFFB9B2D6.toInt())
        d.findViewById<TextView>(R.id.txtResultSub).text = if (res.victory) {
            "아스가르드 성채의 유물이 원정대의 손에 들어왔다 — ${RaidBalance.STAGE_NAME}"
        } else {
            "펜리르의 사슬은 아직 끊기지 않았다. 다시 도전하라."
        }
        d.findViewById<TextView>(R.id.txtTime).text = ProfileCodec.mmss(res.timeSec)
        d.findViewById<TextView>(R.id.txtDamage).text = res.totalDamage.roundToInt().toString()
        d.findViewById<TextView>(R.id.txtParts).text = "${res.partBreaks} / ${res.revives}"
        d.findViewById<TextView>(R.id.txtGold).text = "+${res.goldReward} G"
        d.findViewById<TextView>(R.id.txtMvp).text = "MVP  ${res.mvpName} · ${res.mvpClass.displayName}"

        val box = d.findViewById<LinearLayout>(R.id.layoutBreakdown)
        box.removeAllViews()
        val topId = res.breakdown.maxByOrNull { it.damage }?.id
        for (fd in res.breakdown.sortedByDescending { it.damage }) {
            val tv = TextView(this)
            val pct = if (res.totalDamage > 0f) (fd.damage / res.totalDamage * 100f).roundToInt() else 0
            val sb = StringBuilder()
            sb.append(if (fd.id == topId) "★ " else "   ")
            sb.append(fd.name).append(" · ").append(fd.classId.displayName)
            if (fd.isPlayer) sb.append(" (나)")
            sb.append("  —  ").append(fd.damage.roundToInt()).append(" (").append(pct).append("%)")
            if (fd.revives > 0) sb.append("  · 부활 ").append(fd.revives)
            tv.text = sb.toString()
            tv.textSize = 12.5f
            tv.setTextColor(if (fd.isPlayer) 0xFFF0C36A.toInt() else 0xFFE8E4FF.toInt())
            tv.setPadding(0, (2 * dens).toInt(), 0, (2 * dens).toInt())
            box.addView(tv)
        }

        d.findViewById<MaterialButton>(R.id.btnRetry).setOnClickListener {
            d.dismiss()
            launchRaid()
        }
        d.findViewById<MaterialButton>(R.id.btnLobby).setOnClickListener {
            d.dismiss()
            finish()
        }
        d.setOnDismissListener { resultDialog = null }
        resultDialog = d
        d.show()
        val sw = resources.displayMetrics.widthPixels
        val rw = maxOf((sw * 0.56f).toInt(), (340 * dens).toInt()).coerceAtMost((sw * 0.80f).toInt())
        d.window?.setLayout(rw, ViewGroup.LayoutParams.WRAP_CONTENT)
    }

    companion object {
        const val EXTRA_PARTY_CODE = "party_code"
    }
}
