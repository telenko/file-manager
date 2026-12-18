package com.telenko.filemanager.indexer

import android.content.Context
import com.telenko.filemanager.lifecycle.ForegroundListener
import com.telenko.filemanager.indexer.providers.FileIndexEventDispatcher
import com.telenko.filemanager.indexer.providers.FileIndexProviderEvent
import com.telenko.filemanager.indexer.providers.directory.DirectoryObserverProvider
import com.telenko.filemanager.indexer.providers.garbagecollector.GarbageCollectorProvider
import com.telenko.filemanager.indexer.providers.media.MediaApiProvider
import com.telenko.filemanager.indexer.providers.react.ReactBridgeProvider
import com.telenko.filemanager.indexer.providers.scanner.ScannerWorkerProvider
import io.objectbox.Box
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

class LiveIndexManager(
    context: Context,
    stateBox: Box<IndexerStateEntity>,
    private val indexMediator: IndexMediator
) {
    private val appContext = context.applicationContext
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val fileSystemScanner = FileSystemScanner()

    val reactBridgeProvider = ReactBridgeProvider()
    val garbageCollectorProvider = GarbageCollectorProvider()

    // TODO Andrii - observe provider can be removed
    // private val directoryObserverProvider = DirectoryObserverProvider(appContext)
    private val mediaApiProvider = MediaApiProvider(appContext, stateBox)
    private val scannerWorkerProvider = ScannerWorkerProvider(appContext, fileSystemScanner)
    private var scanScheduled = false
    private val foregroundListener = ForegroundListener {
        scope.launch {
            indexMediator.removeIgnoredPaths()
        }
        scannerWorkerProvider.start()
    }

    private val dispatcher = FileIndexEventDispatcher(::onProviderEvent)

    init {
        listOf(
            reactBridgeProvider,
            garbageCollectorProvider,
            // directoryObserverProvider,
            mediaApiProvider,
            scannerWorkerProvider
        ).forEach { it.setEventDispatcher(dispatcher) }
    }

    fun startListening() {
        // directoryObserverProvider.start()
        mediaApiProvider.start()
        foregroundListener.start()
        if (!scanScheduled) {
            scope.launch {
                indexMediator.removeIgnoredPaths()
            }
            scannerWorkerProvider.start()
            scanScheduled = true
        }
    }

    fun stopListening() {
        foregroundListener.stop()
        // directoryObserverProvider.stop()
        mediaApiProvider.stop()
    }

    suspend fun scanFileSystem(
        onProgress: suspend (processedCount: Long, changedCount: Long) -> Unit
    ): Long = scannerWorkerProvider.scanFileSystem(onProgress)

    private suspend fun onProviderEvent(event: FileIndexProviderEvent): IndexMutationResult =
        withContext(Dispatchers.IO) {
            var totalChanged = 0
            var removedPaths = emptyList<String>()

            if (event.removedPaths.isNotEmpty()) {
                val removal = indexMediator.applyChanges(
                    candidates = emptyList(),
                    removedPaths = event.removedPaths
                )
                removedPaths = removal.removedPaths
            }

            if (event.newPaths.isNotEmpty()) {
                fileSystemScanner.scanPaths(event.newPaths) { candidates ->
                    val result = indexMediator.upsertCandidates(candidates)
                    totalChanged += result.changedCount
                    result.changedCount.toLong()
                }
            }

            if (event.candidates.isNotEmpty()) {
                totalChanged += indexMediator.upsertCandidates(event.candidates).changedCount
            }

            IndexMutationResult(
                changedCount = totalChanged,
                removedPaths = removedPaths
            )
        }
}
