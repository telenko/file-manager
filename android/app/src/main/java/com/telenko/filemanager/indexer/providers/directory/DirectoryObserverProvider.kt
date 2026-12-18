package com.telenko.filemanager.indexer.providers.directory

import android.content.Context
import android.os.FileObserver
import com.telenko.filemanager.indexer.getStorageRoots
import com.telenko.filemanager.indexer.providers.FileIndexEventDispatcher
import com.telenko.filemanager.indexer.providers.FileIndexProviderEvent
import com.telenko.filemanager.indexer.providers.FileIndexProviderInterface
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import java.io.File

// TODO Andrii - Observer provider can be removed. needs to test if app behaves ok without it
class DirectoryObserverProvider(
    private val context: Context
) : FileIndexProviderInterface {
    private data class FileSystemChange(val event: Int, val path: String)

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val changes = Channel<FileSystemChange>(Channel.UNLIMITED)
    private val observers = mutableListOf<RecursiveDirectoryObserver>()
    private var dispatcher: FileIndexEventDispatcher? = null
    private var registrationJob: Job? = null
    private var changeJob: Job? = null

    override fun setEventDispatcher(dispatcher: FileIndexEventDispatcher) {
        this.dispatcher = dispatcher
    }

    fun start() {
        if (registrationJob?.isActive == true) return

        changeJob = scope.launch { dispatchChanges() }
        registrationJob = scope.launch {
            val directories = getStorageRoots(context)
                .flatMap { root ->
                    listOf("Download", "Documents", "Bluetooth", "Recordings")
                        .map { File(root, it) }
                }
                .distinctBy { it.absolutePath }

            directories.filter(File::exists).forEach { directory ->
                RecursiveDirectoryObserver(directory) { event, path ->
                    changes.trySend(FileSystemChange(event, path))
                }.also { observer ->
                    observer.start()
                    observers.add(observer)
                }
            }
        }
    }

    fun stop() {
        registrationJob?.cancel()
        registrationJob = null
        changeJob?.cancel()
        changeJob = null
        observers.forEach(RecursiveDirectoryObserver::stop)
        observers.clear()
    }

    private suspend fun dispatchChanges() {
        while (true) {
            val first = changes.receive()
            val addedPaths = linkedSetOf<String>()
            val removedPaths = linkedSetOf<String>()
            collectChange(first, addedPaths, removedPaths)

            while (true) {
                val next = withTimeoutOrNull(FILE_EVENT_DEBOUNCE_MS) {
                    changes.receive()
                } ?: break
                collectChange(next, addedPaths, removedPaths)
            }

            try {
                requireNotNull(dispatcher) {
                    "Directory observer provider has not been initialized"
                }.onEvent(
                    FileIndexProviderEvent(
                        newPaths = addedPaths.toList(),
                        removedPaths = removedPaths.toList()
                    )
                )
            } catch (error: CancellationException) {
                throw error
            }
        }
    }

    private fun collectChange(
        change: FileSystemChange,
        addedPaths: MutableSet<String>,
        removedPaths: MutableSet<String>
    ) {
        when (change.event and FileObserver.ALL_EVENTS) {
            FileObserver.CREATE, FileObserver.CLOSE_WRITE, FileObserver.MOVED_TO ->
                addedPaths.add(change.path)
            FileObserver.DELETE, FileObserver.MOVED_FROM ->
                removedPaths.add(change.path)
        }
    }

    private companion object {
        const val FILE_EVENT_DEBOUNCE_MS = 300L
    }
}
