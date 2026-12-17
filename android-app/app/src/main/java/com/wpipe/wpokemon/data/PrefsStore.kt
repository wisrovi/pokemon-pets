package com.wpipe.wpokemon.data

import android.content.Context
import android.content.SharedPreferences

/** Persistent local preferences and cached wallet/progression state for wPokemon Android. */
class PrefsStore(context: Context) {
    private val prefs: SharedPreferences = context.getSharedPreferences("wpokemon_prefs", Context.MODE_PRIVATE)

    var teamCode: String
        get() = prefs.getString("team_code", "TEAM1") ?: "TEAM1"
        set(value) = prefs.edit().putString("team_code", value.trim().uppercase()).apply()

    var trainerId: String
        get() = prefs.getString("trainer_id", "mobile_trainer") ?: "mobile_trainer"
        set(value) = prefs.edit().putString("trainer_id", value.trim()).apply()

    var displayName: String
        get() = prefs.getString("display_name", "Mobile Trainer") ?: "Mobile Trainer"
        set(value) = prefs.edit().putString("display_name", value.trim()).apply()

    var token: String
        get() = prefs.getString("token", "android-companion-token") ?: "android-companion-token"
        set(value) = prefs.edit().putString("token", value.trim()).apply()

    var raiderSpecie: String
        get() = prefs.getString("raider_specie", "Pikachu") ?: "Pikachu"
        set(value) = prefs.edit().putString("raider_specie", value.trim()).apply()

    var raiderName: String
        get() = prefs.getString("raider_name", "Pikachu") ?: "Pikachu"
        set(value) = prefs.edit().putString("raider_name", value.trim()).apply()

    var money: Int
        get() = prefs.getInt("money", 5000)
        set(value) = prefs.edit().putInt("money", value.coerceAtLeast(0)).apply()

    var raidStars: Int
        get() = prefs.getInt("raid_stars", 0)
        set(value) = prefs.edit().putInt("raid_stars", value.coerceAtLeast(0)).apply()

    var lastEtag: String?
        get() = prefs.getString("last_etag", null)
        set(value) = prefs.edit().putString("last_etag", value).apply()

    var gameStateJson: String?
        get() = prefs.getString("game_state_json", null)
        set(value) = prefs.edit().putString("game_state_json", value).apply()
}
