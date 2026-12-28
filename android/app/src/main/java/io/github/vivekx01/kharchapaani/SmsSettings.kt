package io.github.vivekx01.kharchapaani

import android.content.Context
import androidx.core.content.edit

/** Whether the user has turned capture on. Off until they do. */
object SmsSettings {
    private const val KEY = "sms_enabled"

    private fun prefs(context: Context) = context.getSharedPreferences("settings", Context.MODE_PRIVATE)

    fun isEnabled(context: Context): Boolean = prefs(context).getBoolean(KEY, false)

    fun setEnabled(context: Context, enabled: Boolean) = prefs(context).edit { putBoolean(KEY, enabled) }
}
