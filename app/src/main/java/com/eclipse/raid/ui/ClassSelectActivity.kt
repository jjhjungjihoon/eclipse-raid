package com.eclipse.raid.ui

import android.content.res.ColorStateList
import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import com.eclipse.raid.R
import com.eclipse.raid.battle.Art
import com.eclipse.raid.core.ClassId
import com.eclipse.raid.core.RaidBalance
import com.eclipse.raid.data.ProfileStore
import com.google.android.material.button.MaterialButton

/** Choose one of the three classes; the high-res avatar art sells the pick. */
class ClassSelectActivity : BaseGameActivity() {

    private lateinit var store: ProfileStore

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_class_select)
        store = ProfileStore(this)
        applySafeInsets(findViewById(R.id.classRoot))
        findViewById<MaterialButton>(R.id.btnBack).setOnClickListener { finish() }

        val container = findViewById<LinearLayout>(R.id.cardContainer)
        val current = store.load().classId
        val inflater = LayoutInflater.from(this)
        for (c in ClassId.entries) {
            val card = inflater.inflate(R.layout.layout_class_card, container, false)
            card.findViewById<ImageView>(R.id.imgAvatar).setImageBitmap(Art.avatar(c))
            card.findViewById<TextView>(R.id.txtName).text = c.displayName
            val role = card.findViewById<TextView>(R.id.txtRole)
            role.text = c.role
            role.setTextColor(c.color)
            card.findViewById<TextView>(R.id.txtStats).text = statLine(c)
            card.findViewById<TextView>(R.id.txtDesc).text = c.description
            card.findViewById<TextView>(R.id.txtSkills).text =
                "부위파괴 ${RaidBalance.skill1(c).label} · 궁극기 ${RaidBalance.ultimate(c).label}"
            val btn = card.findViewById<MaterialButton>(R.id.btnSelect)
            val selected = c == current
            if (selected) card.setBackgroundResource(R.drawable.bg_panel_gold)
            if (selected) {
                btn.text = "선택됨 ✓"
                btn.backgroundTintList = ColorStateList.valueOf(0xFF8A6AC0.toInt())
                btn.setTextColor(0xFFFFF3D6.toInt())
            }
            btn.setOnClickListener {
                if (!selected) {
                    store.save(store.load().withClass(c))
                }
                finish()
            }
            container.addView(card)
        }
    }

    private fun statLine(c: ClassId): String {
        val s = RaidBalance.stats(c)
        val hp = when {
            s.maxHp >= 1500f -> "상"
            s.maxHp >= 1250f -> "중"
            else -> "하"
        }
        val spd = when {
            s.moveSpeed >= 4.3f -> "상"
            s.moveSpeed >= 3.8f -> "중"
            else -> "하"
        }
        val atk = when (c) {
            ClassId.GREATSWORD -> "상 (광역)"
            ClassId.TWINBLADE -> "상 (연타)"
            ClassId.MAGE -> "중상 (원거리)"
        }
        val stars = "★".repeat(s.difficulty) + "☆".repeat(5 - s.difficulty)
        return "체력 $hp · 공격 $atk · 속도 $spd · 난이도 $stars"
    }
}
