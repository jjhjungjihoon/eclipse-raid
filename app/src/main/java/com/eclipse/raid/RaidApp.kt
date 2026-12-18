package com.eclipse.raid

import android.app.Application
import com.eclipse.raid.battle.Art

class RaidApp : Application() {
    override fun onCreate() {
        super.onCreate()
        Art.init(this)
    }
}
