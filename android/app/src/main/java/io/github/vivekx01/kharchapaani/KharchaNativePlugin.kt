package io.github.vivekx01.kharchapaani

import android.Manifest
import android.provider.Telephony
import android.util.Base64
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import java.lang.ref.WeakReference
import kotlin.concurrent.thread
import org.json.JSONObject

/** The bridge declared in `src/store/native.ts`. */
@CapacitorPlugin(
    name = "KharchaNative",
    permissions = [
        Permission(alias = "receiveSms", strings = [Manifest.permission.RECEIVE_SMS]),
        Permission(alias = "readSms", strings = [Manifest.permission.READ_SMS]),
    ],
)
class KharchaNativePlugin : Plugin() {
    private val database get() = Database.get(context)

    override fun load() {
        current = WeakReference(this)
    }

    /** Reports failures to the app instead of crashing it. */
    private inline fun PluginCall.attempt(work: () -> Unit) {
        try {
            work()
        } catch (e: Exception) {
            reject(e.message ?: "Unexpected error", e)
        }
    }

    @PluginMethod
    fun load(call: PluginCall) = call.attempt {
        val records = JSArray()
        for (r in database.load()) {
            records.put(JSObject().put("collection", r.collection).put("id", r.id).put("json", r.json))
        }
        call.resolve(JSObject().put("records", records))
    }

    @PluginMethod
    fun apply(call: PluginCall) = call.attempt {
        val puts = call.getArray("puts").toList<JSONObject>()
            .map { Record(it.getString("collection"), it.getString("id"), it.getString("json")) }
        val deletes = call.getArray("deletes").toList<JSONObject>()
            .map { it.getString("collection") to it.getString("id") }
        database.apply(puts, deletes)
        call.resolve()
    }

    private fun granted(alias: String) = getPermissionState(alias) == PermissionState.GRANTED

    private fun PluginCall.resolveSmsStatus() =
        resolve(JSObject().put("enabled", SmsSettings.isEnabled(context) && granted("receiveSms")))

    @PluginMethod
    fun smsStatus(call: PluginCall) = call.resolveSmsStatus()

    @PluginMethod
    fun setSmsEnabled(call: PluginCall) {
        if (call.getBoolean("enabled") != true) {
            SmsSettings.setEnabled(context, false)
            call.attempt {
                database.clearSms()
                call.resolveSmsStatus()
            }
        } else if (granted("receiveSms")) {
            onReceivePermission(call)
        } else {
            requestPermissionForAlias("receiveSms", call, "onReceivePermission")
        }
    }

    @PermissionCallback
    private fun onReceivePermission(call: PluginCall) {
        SmsSettings.setEnabled(context, granted("receiveSms"))
        call.resolveSmsStatus()
    }

    @PluginMethod
    fun queuedSms(call: PluginCall) = call.attempt { call.resolve(messages(database.queuedSms())) }

    @PluginMethod
    fun acknowledgeSms(call: PluginCall) = call.attempt {
        val ids = call.getArray("ids")
        database.deleteSms((0 until ids.length()).map(ids::getLong))
        call.resolve()
    }

    @PluginMethod
    fun readInbox(call: PluginCall) {
        if (granted("readSms")) onReadPermission(call)
        else requestPermissionForAlias("readSms", call, "onReadPermission")
    }

    @PermissionCallback
    private fun onReadPermission(call: PluginCall) = call.attempt {
        if (!granted("readSms")) {
            call.resolve(messages(emptyList()).put("granted", false))
            return@attempt
        }
        val since = call.getDouble("since")?.toLong() ?: 0L
        val found = mutableListOf<QueuedSms>()
        context.contentResolver.query(
            Telephony.Sms.Inbox.CONTENT_URI,
            arrayOf(Telephony.Sms._ID, Telephony.Sms.ADDRESS, Telephony.Sms.BODY, Telephony.Sms.DATE),
            "${Telephony.Sms.DATE} >= ?",
            arrayOf(since.toString()),
            "${Telephony.Sms.DATE} ASC",
        )?.use { c ->
            while (c.moveToNext()) {
                val text = c.getString(2).orEmpty()
                if (BankSmsFilter.accepts(c.getString(1), text)) found += QueuedSms(c.getLong(0), text, c.getLong(3))
            }
        }
        call.resolve(messages(found).put("granted", true))
    }

    /** On its own thread, so a slow connection cannot hold up saving. */
    @PluginMethod
    fun latestVersion(call: PluginCall) {
        thread { call.attempt { call.resolve(JSObject().put("version", UpdateCheck.latestVersion())) } }
    }

    @PluginMethod
    fun savePicture(call: PluginCall) {
        val name = call.getString("name") ?: return call.reject("No name")
        val data = call.getString("data") ?: return call.reject("No picture")
        thread {
            call.attempt {
                val saved = Pictures.save(context, name, Base64.decode(data, Base64.DEFAULT))
                call.resolve(JSObject().put("saved", saved))
            }
        }
    }

    private fun messages(list: List<QueuedSms>): JSObject {
        val out = JSArray()
        for (m in list) out.put(JSObject().put("id", m.id).put("text", m.text).put("at", m.at))
        return JSObject().put("messages", out)
    }

    companion object {
        @Volatile private var current: WeakReference<KharchaNativePlugin>? = null

        fun notifySmsQueued() {
            current?.get()?.notifyListeners("smsQueued", JSObject())
        }
    }
}
