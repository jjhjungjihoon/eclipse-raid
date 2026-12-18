package com.eclipse.raid.ui

import android.content.Intent
import android.os.Bundle
import android.widget.TextView
import com.eclipse.raid.R
import com.eclipse.raid.core.ProfileCodec
import com.eclipse.raid.data.ProfileStore
import com.google.android.material.button.MaterialButton

/** Lobby: hero card with live avatar, Asgard prologue, and the four entry buttons. */
class LobbyActivity : BaseGameActivity() {

    private lateinit var store: ProfileStore
    private lateinit var showcase: AvatarShowcaseView
    private lateinit var txtHeroName: TextView
    private lateinit var txtOutfit: TextView
    private lateinit var txtStats: TextView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_lobby)
        store = ProfileStore(this)
        applySafeInsets(findViewById(R.id.lobbyRoot))

        showcase = findViewById(R.id.showcase)
        txtHeroName = findViewById(R.id.txtHeroName)
        txtOutfit = findViewById(R.id.txtOutfit)
        txtStats = findViewById(R.id.txtStats)

        findViewById<MaterialButton>(R.id.btnSortie).setOnClickListener {
            startActivity(Intent(this, BattleActivity::class.java))
        }
        findViewById<MaterialButton>(R.id.btnParty).setOnClickListener {
            startActivity(Intent(this, PartyRoomActivity::class.java))
        }
        findViewById<MaterialButton>(R.id.btnClass).setOnClickListener {
            startActivity(Intent(this, ClassSelectActivity::class.java))
        }
        findViewById<MaterialButton>(R.id.btnWardrobe).setOnClickListener {
            startActivity(Intent(this, WardrobeActivity::class.java))
        }
    }

    override fun onResume() {
        super.onResume()
        refresh()
    }

    private fun refresh() {
        val p = store.load()
        showcase.setProfile(p)
        val o = p.outfit
        txtHeroName.text = "${p.classId.heroName} · ${p.classId.displayName}"
        txtOutfit.text = "${o.weapon.name} (${o.weapon.grade.label}) · ${o.armor.name} · ${o.wing.name}"
        val best = if (p.bestTimeSec > 0f) ProfileCodec.mmss(p.bestTimeSec) else "-"
        txtStats.text = "원정 기록  클리어 ${p.clears}회 · 최고 기록 $best · 골드 ${p.gold} G · 부위 파괴 ${p.totalPartBreaks}"
    }
}
