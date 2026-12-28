package io.github.vivekx01.kharchapaani

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Telephony
import kotlin.concurrent.thread

/** Queues bank messages as they arrive, whether or not the app is open. */
class SmsReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return
        if (!SmsSettings.isEnabled(context)) return

        // Long messages arrive in parts.
        val parts = Telephony.Sms.Intents.getMessagesFromIntent(intent)?.filterNotNull().orEmpty()
        val sender = parts.firstOrNull()?.displayOriginatingAddress ?: return
        val text = parts.joinToString("") { it.messageBody.orEmpty() }

        // Emulators can only send from phone numbers, so debug builds allow them.
        val accepted = BankSmsFilter.accepts(sender, text) ||
            (BuildConfig.DEBUG && BankSmsFilter.isTransaction(text))
        if (!accepted) return

        val pending = goAsync()
        thread {
            try {
                Database.get(context).enqueueSms(text, System.currentTimeMillis())
                KharchaNativePlugin.notifySmsQueued()
            } finally {
                pending.finish()
            }
        }
    }
}
