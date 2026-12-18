package com.telenko.filemanager.indexer

import android.util.Log
import kotlin.time.TimeSource

object LogTimer {
    private val marks = HashMap<String, TimeSource.Monotonic.ValueTimeMark>()

    fun time(label: String, tag: String = "Timer") {
        marks[label] = TimeSource.Monotonic.markNow()
        Log.d(tag, "$label: started")
    }

    fun timeEnd(label: String, tag: String = "Timer") {
        val start = marks.remove(label)
        if (start == null) {
            Log.w(tag, "$label: timer does not exist")
            return
        }
        Log.d(tag, "$label: ${start.elapsedNow()}")
    }
}