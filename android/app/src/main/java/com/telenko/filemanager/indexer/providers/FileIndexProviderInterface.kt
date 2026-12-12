package com.telenko.filemanager.indexer.providers

import com.telenko.filemanager.indexer.FileIndexEntity
import com.telenko.filemanager.indexer.IndexMutationResult

data class FileIndexProviderEvent(
    val candidates: List<FileIndexEntity> = emptyList(),
    val newPaths: List<String> = emptyList(),
    val removedPaths: List<String> = emptyList()
)

fun interface FileIndexEventDispatcher {
    suspend fun onEvent(event: FileIndexProviderEvent): IndexMutationResult
}

interface FileIndexProviderInterface {
    fun setEventDispatcher(dispatcher: FileIndexEventDispatcher)
}
