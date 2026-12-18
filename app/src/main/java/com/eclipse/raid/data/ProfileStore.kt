package com.eclipse.raid.data

import android.content.Context
import com.eclipse.raid.core.HeroProfile
import com.eclipse.raid.core.ProfileCodec
import com.eclipse.raid.core.RaidResult

/** SharedPreferences persistence for the hero profile and the last party-room code. */
class ProfileStore(context: Context) {
    private val prefs = context.applicationContext.getSharedPreferences("eclipse_raid", Context.MODE_PRIVATE)

    fun load(): HeroProfile = ProfileCodec.decode(prefs.getString(KEY_PROFILE, null))

    fun save(profile: HeroProfile) {
        prefs.edit().putString(KEY_PROFILE, ProfileCodec.encode(profile)).apply()
    }

    fun applyResult(result: RaidResult): HeroProfile {
        val next = ProfileCodec.applyResult(load(), result)
        save(next)
        return next
    }

    fun lastPartyCode(): String? = prefs.getString(KEY_PARTY_CODE, null)

    fun savePartyCode(code: String?) {
        prefs.edit().putString(KEY_PARTY_CODE, code).apply()
    }

    companion object {
        private const val KEY_PROFILE = "hero_profile"
        private const val KEY_PARTY_CODE = "last_party_code"
    }
}
