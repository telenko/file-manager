package com.telenko.filemanager.indexer.providers.directory

import android.os.Build
import android.os.FileObserver
import com.telenko.filemanager.indexer.FileSystemScanPolicy
import java.io.File
import android.util.Log

class RecursiveDirectoryObserver(
    private val rootDirectory: File,
    private val onFileEvent: (event: Int, path: String) -> Unit
) {
    companion object {
        private const val MAX_OBSERVED_DIRECTORIES = 256
    }

    private val observers = LinkedHashMap<String, FileObserver>()

    private val eventMask =
        FileObserver.CREATE or
            FileObserver.CLOSE_WRITE or
            FileObserver.DELETE or
            FileObserver.DELETE_SELF or
            FileObserver.MOVED_FROM or
            FileObserver.MOVED_TO or
            FileObserver.MOVE_SELF

    @Synchronized
    fun start() {
        watchDirectoryTree(rootDirectory)
    }

    @Synchronized
    fun stop() {
        observers.values.forEach(FileObserver::stopWatching)
        observers.clear()
    }

    @Synchronized
    private fun watchDirectoryTree(directory: File) {
        if (
            !directory.isDirectory ||
            FileSystemScanPolicy.shouldSkipDirectory(
                directory,
                skipMediaStoreDirectories = false
            )
        ) {
            return
        }

        val absolutePath = directory.absoluteFile.path
        if (observers.containsKey(absolutePath)) {
            return
        }
        if (observers.size >= MAX_OBSERVED_DIRECTORIES) {
            return
        }

        @Suppress("DEPRECATION")
        val observer = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            object : FileObserver(directory, eventMask) {
                override fun onEvent(event: Int, path: String?) {
                    dispatchEvent(directory, event, path)
                }
            }
        } else {
            object : FileObserver(absolutePath, eventMask) {
                override fun onEvent(event: Int, path: String?) {
                    dispatchEvent(directory, event, path)
                }
            }
        }

        observers[absolutePath] = observer
        try {
            observer.startWatching()
        } catch (error: Exception) {
            observers.remove(absolutePath)
            throw error
        }
        directory.listFiles()
            ?.filter { it.isDirectory }
            ?.forEach(::watchDirectoryTree)
    }

    private fun dispatchEvent(directory: File, event: Int, relativePath: String?) {
        Log.d("RecursiveDirectoryObserver", "dispatchEvent: event=$event, relativePath=$relativePath, directory=${directory.absolutePath}")
        val eventType = event and FileObserver.ALL_EVENTS
        val changedPath = relativePath?.let { File(directory, it) } ?: directory

        if (
            eventType == FileObserver.CREATE ||
            eventType == FileObserver.CLOSE_WRITE ||
            eventType == FileObserver.MOVED_TO ||
            eventType == FileObserver.DELETE ||
            eventType == FileObserver.MOVED_FROM
        ) {
            onFileEvent(event, changedPath.absolutePath)
        }

        when (eventType) {
            FileObserver.CREATE, FileObserver.MOVED_TO -> {
                if (changedPath.isDirectory) {
                    watchDirectoryTree(changedPath)
                }
            }
            FileObserver.DELETE, FileObserver.MOVED_FROM -> stopDirectoryTree(changedPath)
            FileObserver.DELETE_SELF, FileObserver.MOVE_SELF -> stopDirectoryTree(directory)
        }
    }

    @Synchronized
    private fun stopDirectoryTree(directory: File) {
        val prefix = directory.absoluteFile.path + File.separator
        val pathsToStop = observers.keys.filter {
            it == directory.absoluteFile.path || it.startsWith(prefix)
        }
        pathsToStop.forEach { path ->
            observers.remove(path)?.stopWatching()
        }
    }
}
