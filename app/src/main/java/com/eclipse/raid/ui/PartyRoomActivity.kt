package com.eclipse.raid.ui

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.graphics.Outline
import android.graphics.Typeface
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.ViewOutlineProvider
import android.widget.EditText
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import com.eclipse.raid.R
import com.eclipse.raid.battle.Art
import com.eclipse.raid.core.PartyRoom
import com.eclipse.raid.core.PartyRooms
import com.eclipse.raid.core.SlotKind
import com.eclipse.raid.data.ProfileStore
import com.google.android.material.button.MaterialButton
import java.util.Random

/** 파티 방: create a room with a 6-char code, join by code, fill seats with AI mercenaries and start. */
class PartyRoomActivity : BaseGameActivity() {

    private lateinit var store: ProfileStore
    private var room: PartyRoom? = null

    private lateinit var editCode: EditText
    private lateinit var txtError: TextView
    private lateinit var txtEmptyRoom: TextView
    private lateinit var roomPanel: LinearLayout
    private lateinit var txtRoomCode: TextView
    private lateinit var slotContainer: LinearLayout

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_party_room)
        store = ProfileStore(this)
        applySafeInsets(findViewById(R.id.partyRoot))
        findViewById<MaterialButton>(R.id.btnBack).setOnClickListener { finish() }

        editCode = findViewById(R.id.editCode)
        txtError = findViewById(R.id.txtError)
        txtEmptyRoom = findViewById(R.id.txtEmptyRoom)
        roomPanel = findViewById(R.id.roomPanel)
        txtRoomCode = findViewById(R.id.txtRoomCode)
        slotContainer = findViewById(R.id.slotContainer)

        findViewById<MaterialButton>(R.id.btnCreate).setOnClickListener { createRoom() }
        findViewById<MaterialButton>(R.id.btnJoin).setOnClickListener { joinRoom() }
        findViewById<MaterialButton>(R.id.btnCopy).setOnClickListener { copyCode() }
        findViewById<MaterialButton>(R.id.btnFillAi).setOnClickListener {
            val r = room ?: return@setOnClickListener
            PartyRooms.fillAi(r)
            renderRoom()
        }
        findViewById<MaterialButton>(R.id.btnStartRaid).setOnClickListener {
            val r = room ?: return@setOnClickListener
            PartyRooms.fillAi(r)
            val intent = Intent(this, BattleActivity::class.java)
            intent.putExtra(BattleActivity.EXTRA_PARTY_CODE, r.code)
            startActivity(intent)
        }
    }

    private fun createRoom() {
        val p = store.load()
        var code = PartyRooms.generateCode(Random())
        var guard = 0
        while (code == store.lastPartyCode() && guard++ < 8) code = PartyRooms.generateCode(Random())
        room = PartyRooms.createRoom(code, p.classId, p.playerName)
        store.savePartyCode(code)
        txtError.text = ""
        renderRoom()
    }

    private fun joinRoom() {
        val p = store.load()
        val code = PartyRooms.normalize(editCode.text.toString())
        if (!PartyRooms.isValid(code)) {
            txtError.text = "6자리 파티 코드를 입력하세요 (헷갈리는 0/O/1/I 제외)"
            return
        }
        txtError.text = ""
        room = if (room?.code == code && room?.hostIsPlayer == true) room else PartyRooms.joinRoom(code, p.classId, p.playerName)
        editCode.setText(code)
        renderRoom()
    }

    private fun copyCode() {
        val r = room ?: return
        val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        cm.setPrimaryClip(ClipData.newPlainText("party_code", "ECLIPSE RAID 파티 코드: ${r.code}"))
        Toast.makeText(this, "파티 코드 ${r.code} 복사됨", Toast.LENGTH_SHORT).show()
    }

    private fun renderRoom() {
        val r = room ?: return
        txtEmptyRoom.visibility = View.GONE
        roomPanel.visibility = View.VISIBLE
        txtRoomCode.text = r.code
        slotContainer.removeAllViews()
        val dens = resources.displayMetrics.density
        for (slot in r.slots) {
            val row = LinearLayout(this)
            row.orientation = LinearLayout.HORIZONTAL
            row.gravity = Gravity.CENTER_VERTICAL
            row.setBackgroundResource(if (slot.kind == SlotKind.PLAYER) R.drawable.bg_slot_player else R.drawable.bg_slot)
            row.setPadding((8 * dens).toInt(), (2 * dens).toInt(), (8 * dens).toInt(), (2 * dens).toInt())
            row.layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, (36 * dens).toInt()
            ).apply { bottomMargin = (3 * dens).toInt() }

            val iv = ImageView(this)
            val sz = (26 * dens).toInt()
            iv.layoutParams = LinearLayout.LayoutParams(sz, sz)
            iv.scaleType = ImageView.ScaleType.CENTER_CROP
            iv.setImageBitmap(Art.portrait(slot.classId))
            iv.alpha = if (slot.waiting) 0.35f else 1f
            iv.outlineProvider = object : ViewOutlineProvider() {
                override fun getOutline(view: View, outline: Outline) {
                    outline.setOval(0, 0, view.width, view.height)
                }
            }
            iv.clipToOutline = true
            row.addView(iv)

            val col = LinearLayout(this)
            col.orientation = LinearLayout.VERTICAL
            col.layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
                .apply { marginStart = (10 * dens).toInt() }
            val name = TextView(this)
            name.text = slot.name
            name.textSize = 12.5f
            name.includeFontPadding = false
            name.setTypeface(null, Typeface.BOLD)
            name.setTextColor(if (slot.waiting) 0xFF9A94B8.toInt() else 0xFFF2EEFF.toInt())
            val role = TextView(this)
            role.text = slot.roleLabel
            role.textSize = 9.5f
            role.includeFontPadding = false
            role.setTextColor(0xFFB9B2D6.toInt())
            col.addView(name)
            col.addView(role)
            row.addView(col)

            val tag = TextView(this)
            val tagText: String
            val tagBg: Int
            val tagColor: Int
            when {
                slot.waiting -> {
                    tagText = "대기"; tagBg = R.drawable.bg_tag_wait; tagColor = 0xFFC9C4E0.toInt()
                }
                slot.kind == SlotKind.PLAYER -> {
                    tagText = "나"; tagBg = R.drawable.bg_tag_gold; tagColor = 0xFFF0C36A.toInt()
                }
                slot.kind == SlotKind.REMOTE_HOST -> {
                    tagText = "파티장"; tagBg = R.drawable.bg_tag_host; tagColor = 0xFFC9B8FF.toInt()
                }
                else -> {
                    tagText = "AI 용병"; tagBg = R.drawable.bg_tag_ai; tagColor = 0xFF6FD8FF.toInt()
                }
            }
            tag.text = tagText
            tag.textSize = 9.5f
            tag.setTypeface(null, Typeface.BOLD)
            tag.setTextColor(tagColor)
            tag.setBackgroundResource(tagBg)
            tag.setPadding((6 * dens).toInt(), (2 * dens).toInt(), (6 * dens).toInt(), (2 * dens).toInt())
            row.addView(tag)

            slotContainer.addView(row)
        }
    }
}
