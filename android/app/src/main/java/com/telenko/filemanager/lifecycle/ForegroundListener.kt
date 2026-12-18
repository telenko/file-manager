package com.telenko.filemanager.lifecycle

import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import androidx.lifecycle.DefaultLifecycleObserver
import androidx.lifecycle.LifecycleOwner
import androidx.lifecycle.ProcessLifecycleOwner
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicLong

class ForegroundListener(
    private val debounceMs: Long = DEFAULT_DEBOUNCE_MS,
    private val skipInitialStart: Boolean = true,
    private val lifecycleOwner: LifecycleOwner = ProcessLifecycleOwner.get(),
    private val onTriggerScan: () -> Unit
) {
    private val mainHandler = Handler(Looper.getMainLooper())
    private val desiredActive = AtomicBoolean(false)
    private var isAttached = false
    private val observer = ForegroundObserver()

    fun start() {
        desiredActive.set(true)
        runOnMain {
            if (!desiredActive.get() || isAttached) return@runOnMain
            lifecycleOwner.lifecycle.addObserver(observer)
            isAttached = true
        }
    }

    fun stop() {
        desiredActive.set(false)
        runOnMain {
            if (desiredActive.get() || !isAttached) return@runOnMain
            lifecycleOwner.lifecycle.removeObserver(observer)
            isAttached = false
        }
    }

    private fun runOnMain(block: () -> Unit) {
        if (Looper.myLooper() == Looper.getMainLooper()) {
            block()
        } else {
            mainHandler.post(block)
        }
    }

    private inner class ForegroundObserver : DefaultLifecycleObserver {
        private val isFirstStart = AtomicBoolean(true)
        private val lastTriggerElapsedMs = AtomicLong(Long.MIN_VALUE)

        override fun onStart(owner: LifecycleOwner) {
            if (skipInitialStart && isFirstStart.compareAndSet(true, false)) {
                return
            }

            val now = SystemClock.elapsedRealtime()
            while (true) {
                val previous = lastTriggerElapsedMs.get()
                if (previous != Long.MIN_VALUE && now - previous < debounceMs) {
                    return
                }
                if (lastTriggerElapsedMs.compareAndSet(previous, now)) {
                    break
                }
            }

            onTriggerScan()
        }
    }

    companion object {
        const val DEFAULT_DEBOUNCE_MS = 5_000L
    }
}