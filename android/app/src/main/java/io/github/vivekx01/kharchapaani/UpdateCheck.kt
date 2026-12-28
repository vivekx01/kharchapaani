package io.github.vivekx01.kharchapaani

import java.io.IOException
import java.net.URL
import javax.net.ssl.HttpsURLConnection
import org.json.JSONObject

/**
 * The only code in the app that uses the internet. It asks GitHub for the
 * newest version number, at a fixed address, and sends nothing about the user.
 */
object UpdateCheck {
    private const val LATEST = "https://api.github.com/repos/vivekx01/kharchapaani/releases/latest"

    fun latestVersion(): String {
        val connection = URL(LATEST).openConnection() as HttpsURLConnection
        try {
            connection.connectTimeout = 10_000
            connection.readTimeout = 10_000
            connection.useCaches = false
            // Replaces Android's default, which names the phone model.
            connection.setRequestProperty("User-Agent", "KharchaPaani")
            connection.setRequestProperty("Accept", "application/vnd.github+json")
            if (connection.responseCode != 200) throw IOException("GitHub answered ${connection.responseCode}")
            val body = connection.inputStream.bufferedReader().use { it.readText() }
            return JSONObject(body).getString("tag_name").removePrefix("v")
        } finally {
            connection.disconnect()
        }
    }
}
