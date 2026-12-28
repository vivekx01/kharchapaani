package io.github.vivekx01.kharchapaani

import android.os.Bundle
import androidx.activity.enableEdgeToEdge
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import com.getcapacitor.BridgeActivity

class MainActivity : BridgeActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        registerPlugin(KharchaNativePlugin::class.java)
        super.onCreate(savedInstanceState)
        // Screens come from inside the app. Only UpdateCheck may use the internet.
        // Live reload during development is the exception.
        if (bridge.serverUrl == null) bridge.webView.settings.blockNetworkLoads = true
        enableEdgeToEdge()
    }
}
