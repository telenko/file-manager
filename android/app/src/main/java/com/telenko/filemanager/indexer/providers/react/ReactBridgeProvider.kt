package com.telenko.filemanager.indexer.providers.react

import com.telenko.filemanager.indexer.IndexMutationResult
import com.telenko.filemanager.indexer.providers.FileIndexEventDispatcher
import com.telenko.filemanager.indexer.providers.FileIndexProviderEvent
import com.telenko.filemanager.indexer.providers.FileIndexProviderInterface

class ReactBridgeProvider : FileIndexProviderInterface {
    private var dispatcher: FileIndexEventDispatcher? = null

    override fun setEventDispatcher(dispatcher: FileIndexEventDispatcher) {
        this.dispatcher = dispatcher
    }

    suspend fun onEvent(
        newPaths: List<String>,
        removedPaths: List<String>
    ): IndexMutationResult =
        requireNotNull(dispatcher) { "React bridge provider has not been initialized" }
            .onEvent(
                FileIndexProviderEvent(
                    newPaths = newPaths,
                    removedPaths = removedPaths
                )
            )
}
