package com.infinox.academy

import android.os.Bundle
import android.view.WindowManager
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

class MainActivity : FlutterActivity() {
    private val channelName = "infinox.academy/screen_security"
    private var secureFlagActive = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // Enforce secure blank snapshot whenever app boots into protected flows
        if (secureFlagActive) {
            window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        }
    }

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)

        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, channelName)
            .setMethodCallHandler { call, result ->
                when (call.method) {
                    "enableSecureMode" -> {
                        runOnUiThread {
                            secureFlagActive = true
                            window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
                            result.success(true)
                        }
                    }

                    "disableSecureMode" -> {
                        runOnUiThread {
                            secureFlagActive = false
                            window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
                            result.success(true)
                        }
                    }

                    "isScreenCaptured" -> {
                        // Android relies on FLAG_SECURE to block recording & screenshots directly
                        result.success(false)
                    }

                    "isSecureModeEnabled" -> {
                        result.success(secureFlagActive)
                    }

                    else -> result.notImplemented()
                }
            }
    }
}
