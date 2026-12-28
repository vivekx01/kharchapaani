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
        enableEdgeToEdge()
    }
}
