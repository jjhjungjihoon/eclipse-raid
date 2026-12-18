package com.eclipse.raid.ui

import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.LinearLayout
import android.widget.TextView
import com.eclipse.raid.R
import com.eclipse.raid.core.Wardrobe
import com.eclipse.raid.core.WingKind
import com.eclipse.raid.data.ProfileStore
import com.google.android.material.button.MaterialButton

/** Avatar customization: weapon skins, armor color themes, wings/auras — applied live to the preview. */
class WardrobeActivity : BaseGameActivity() {

    private lateinit var store: ProfileStore
    private lateinit var showcase: AvatarShowcaseView
    private lateinit var txtGold: TextView
    private lateinit var txtEquipped: TextView
    private lateinit var rowWeapons: LinearLayout
    private lateinit var rowArmors: LinearLayout
    private lateinit var rowWings: LinearLayout

    private data class ChipData(
        val id: String,
        val name: String,
        val grade: String,
        val gradeColor: Int,
        val swatch: Int,
        val selected: Boolean
    )

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_wardrobe)
        store = ProfileStore(this)
        applySafeInsets(findViewById(R.id.wardrobeRoot))
        findViewById<MaterialButton>(R.id.btnBack).setOnClickListener { finish() }

        showcase = findViewById(R.id.showcase)
        txtGold = findViewById(R.id.txtGold)
        txtEquipped = findViewById(R.id.txtEquipped)
        rowWeapons = findViewById(R.id.rowWeapons)
        rowArmors = findViewById(R.id.rowArmors)
        rowWings = findViewById(R.id.rowWings)
        refresh()
    }

    private fun refresh() {
        val p = store.load()
        showcase.setProfile(p)
        txtGold.text = "보유 골드 ${p.gold} G"
        val o = p.outfit
        txtEquipped.text = "${o.weapon.name} (${o.weapon.grade.label}) · ${o.armor.name} · ${o.wing.name}"

        buildRow(
            rowWeapons,
            Wardrobe.weaponSkinsFor(p.classId).map {
                ChipData(it.id, it.name, it.grade.label, it.grade.color, it.mainColor, it.id == o.weapon.id)
            }
        ) { id ->
            store.save(p.withWeapon(id))
            refresh()
        }
        buildRow(
            rowArmors,
            Wardrobe.armorThemes.map {
                ChipData(it.id, it.name, it.grade.label, it.grade.color, it.color, it.id == o.armor.id)
            }
        ) { id ->
            store.save(p.withArmor(id))
            refresh()
        }
        buildRow(
            rowWings,
            Wardrobe.wingItems.map {
                ChipData(
                    it.id, it.name, it.grade.label, it.grade.color,
                    if (it.kind == WingKind.NONE) 0xFF55506E.toInt() else it.primary,
                    it.id == o.wing.id
                )
            }
        ) { id ->
            store.save(p.withWing(id))
            refresh()
        }
    }

    private fun buildRow(row: LinearLayout, items: List<ChipData>, onClick: (String) -> Unit) {
        row.removeAllViews()
        val dens = resources.displayMetrics.density
        for (item in items) {
            val chip = LinearLayout(this)
            chip.orientation = LinearLayout.HORIZONTAL
            chip.gravity = Gravity.CENTER_VERTICAL
            chip.setPadding((10 * dens).toInt(), (7 * dens).toInt(), (12 * dens).toInt(), (7 * dens).toInt())
            chip.background = chipBackground(item.gradeColor, item.selected, dens)

            val sw = View(this)
            val sz = (12 * dens).toInt()
            sw.layoutParams = LinearLayout.LayoutParams(sz, sz).apply { marginEnd = (7 * dens).toInt() }
            sw.background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(item.swatch)
                setStroke((1.5f * dens).toInt().coerceAtLeast(1), 0xFFFFFFFF.toInt())
            }
            chip.addView(sw)

            val tv = TextView(this)
            tv.text = "${item.name}\n${item.grade}"
            tv.textSize = 12f
            tv.includeFontPadding = false
            tv.maxLines = 2
            tv.setTextColor(if (item.selected) 0xFFFFF3D6.toInt() else 0xFFE6E1FA.toInt())
            chip.addView(tv)

            chip.layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT
            ).apply { marginEnd = (8 * dens).toInt() }
            chip.setOnClickListener { onClick(item.id) }
            row.addView(chip)
        }
    }

    private fun chipBackground(gradeColor: Int, selected: Boolean, dens: Float): GradientDrawable {
        val bg = GradientDrawable()
        bg.cornerRadius = 16f * dens
        if (selected) {
            bg.setColor(Color.argb(96, Color.red(gradeColor), Color.green(gradeColor), Color.blue(gradeColor)))
            bg.setStroke((2f * dens).toInt().coerceAtLeast(2), 0xFFF0C36A.toInt())
        } else {
            bg.setColor(0xFF1E1A36.toInt())
            bg.setStroke((1.2f * dens).toInt().coerceAtLeast(1), gradeColor)
        }
        return bg
    }
}
