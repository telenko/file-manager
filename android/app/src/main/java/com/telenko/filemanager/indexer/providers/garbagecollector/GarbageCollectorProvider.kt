package com.telenko.filemanager.indexer.providers.garbagecollector

import com.telenko.filemanager.indexer.findConfirmedMissingFiles
import com.telenko.filemanager.indexer.providers.FileIndexEventDispatcher
import com.telenko.filemanager.indexer.providers.FileIndexProviderEvent
import com.telenko.filemanager.indexer.providers.FileIndexProviderInterface
import java.io.File

class GarbageCollectorProvider : FileIndexProviderInterface {
    private var dispatcher: FileIndexEventDispatcher? = null

    override fun setEventDispatcher(dispatcher: FileIndexEventDispatcher) {
        this.dispatcher = dispatcher
    }

    suspend fun verifyFilesExists(paths: List<String>): Pair<Int, Int> {
        val normalizedPaths = paths.map { File(it).absolutePath }.distinct()
        val missingPaths = findConfirmedMissingFiles(normalizedPaths)
        val removedCount = if (missingPaths.isEmpty()) {
            0
        } else {
            requireNotNull(dispatcher) { "Garbage collector provider has not been initialized" }
                .onEvent(FileIndexProviderEvent(removedPaths = missingPaths))
                .removedPaths.size
        }
        return normalizedPaths.size to removedCount
    }
}
