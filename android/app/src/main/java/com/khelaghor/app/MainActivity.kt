package com.khelaghor.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import com.khelaghor.app.BuildConfig
import com.khelaghor.app.ui.KhelaghorApp

class MainActivity : ComponentActivity() {
    @Suppress("DEPRECATION")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = android.graphics.Color.rgb(6, 78, 59)
        window.navigationBarColor = android.graphics.Color.rgb(6, 78, 59)
        setContent {
            KhelaghorApp(baseUrl = BuildConfig.API_BASE_URL)
        }
    }
}
