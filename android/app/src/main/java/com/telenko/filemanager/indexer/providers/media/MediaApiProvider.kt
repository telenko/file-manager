package com.telenko.filemanager.indexer.providers.media

import android.content.Context
import android.net.Uri
import android.provider.MediaStore
import android.util.Log
import com.telenko.filemanager.indexer.FileIndexEntity
import com.telenko.filemanager.indexer.FileSystemScanPolicy
import com.telenko.filemanager.indexer.IndexerStateEntity
import com.telenko.filemanager.infiniteapi.MediaType
import com.telenko.filemanager.indexer.providers.FileIndexEventDispatcher
import com.telenko.filemanager.indexer.providers.FileIndexProviderEvent
import com.telenko.filemanager.indexer.providers.FileIndexProviderInterface
import io.objectbox.Box
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext

class MediaApiProvider(
    private val context: Context,
    private val stateBox: Box<IndexerStateEntity>
) : FileIndexProviderInterface {
    private data class CategoryImportResult(
        val changedCount: Int,
        val maxModifiedDate: Long,
        val maxAddedDate: Long
    )

    companion object {
        private const val IMPORT_BATCH_SIZE = 1000
        private const val OBSERVER_DEBOUNCE_MS = 2000L
    }

    private val importMutex = Mutex()
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var dispatcher: FileIndexEventDispatcher? = null
    private var observer: MediaContentObserver? = null
    private var importJob: Job? = null
    private var debounceJob: Job? = null

    override fun setEventDispatcher(dispatcher: FileIndexEventDispatcher) {
        this.dispatcher = dispatcher
    }

    fun start() {
        if (observer == null) {
            observer = MediaContentObserver(
                context,
                onChangeTriggered = ::onMediaChanged
            ).also {
                it.register()
            }
        }
        importJob?.cancel()
        importJob = scope.launch {
            val state = stateBox.get(1) ?: IndexerStateEntity()
            val isFirstScan = !state.isFirstScanCompleted
            importMedia(isFirstScan)
            if (isFirstScan) {
                val updatedState = stateBox.get(1) ?: IndexerStateEntity()
                updatedState.isFirstScanCompleted = true
                stateBox.put(updatedState)
            }
        }
    }

    fun stop() {
        observer?.unregister()
        observer = null
        importJob?.cancel()
        importJob = null
        debounceJob?.cancel()
        debounceJob = null
    }

    private fun onMediaChanged(@Suppress("UNUSED_PARAMETER") uri: Uri?) {
        debounceJob?.cancel()
        debounceJob = scope.launch {
            delay(OBSERVER_DEBOUNCE_MS)
            importMedia(isFirstScan = false)
        }
    }

    private suspend fun importMedia(isFirstScan: Boolean): Int = importMutex.withLock {
        withContext(Dispatchers.IO) {
            val state = stateBox.get(1) ?: IndexerStateEntity()

            val lastSavedDate = if (isFirstScan) 0L else state.mediaLastModifiedDate
            val lastSavedAddedDate = if (isFirstScan) 0L else state.mediaLastAddedDate

            var maxObservedDate = lastSavedDate
            var maxObservedAddedDate = lastSavedAddedDate
            var totalImported = 0

            val categories = listOf(
                MediaStore.Images.Media.EXTERNAL_CONTENT_URI to MediaType.IMAGE,
                MediaStore.Video.Media.EXTERNAL_CONTENT_URI to MediaType.VIDEO,
                MediaStore.Audio.Media.EXTERNAL_CONTENT_URI to MediaType.MUSIC
            )

            for ((uri, type) in categories) {
                val result = importCategory(
                    contentUri = uri,
                    mediaType = type,
                    modifiedAfterSeconds = (lastSavedDate / 1000L - 2L).coerceAtLeast(0L),
                    addedAfterSeconds = (lastSavedAddedDate / 1000L - 2L).coerceAtLeast(0L),
                    isFirstScan = isFirstScan
                )
                totalImported += result.changedCount
                maxObservedDate = maxOf(maxObservedDate, result.maxModifiedDate)
                maxObservedAddedDate = maxOf(maxObservedAddedDate, result.maxAddedDate)
            }

            if (
                maxObservedDate > state.mediaLastModifiedDate ||
                maxObservedAddedDate > state.mediaLastAddedDate
            ) {
                state.mediaLastModifiedDate = maxObservedDate
                state.mediaLastAddedDate = maxObservedAddedDate
                stateBox.put(state)
            }

            return@withContext totalImported
        }
    }

    private suspend fun importCategory(
        contentUri: android.net.Uri,
        mediaType: MediaType,
        modifiedAfterSeconds: Long,
        addedAfterSeconds: Long,
        isFirstScan: Boolean
    ): CategoryImportResult {
        val projection = arrayOf(
            MediaStore.MediaColumns.DATA,
            MediaStore.MediaColumns.DISPLAY_NAME,
            MediaStore.MediaColumns.DATE_MODIFIED,
            MediaStore.MediaColumns.DATE_ADDED,
            MediaStore.MediaColumns.SIZE
        )

        val selection = if (isFirstScan) {
            null
        } else {
            "(${MediaStore.MediaColumns.DATE_MODIFIED} >= ? OR " +
                "${MediaStore.MediaColumns.DATE_ADDED} >= ?)"
        }
        val selectionArgs = if (isFirstScan) {
            null
        } else {
            arrayOf(modifiedAfterSeconds.toString(), addedAfterSeconds.toString())
        }

        val sortOrder = "${MediaStore.MediaColumns.DATE_MODIFIED} DESC"

        val cursor = try {
            context.contentResolver.query(
                contentUri,
                projection,
                selection,
                selectionArgs,
                sortOrder
            )
        } catch (e: Exception) {
            throw IllegalStateException("Unable to query MediaStore for $mediaType", e)
        }

        if (cursor == null) {
            throw IllegalStateException("MediaStore returned no cursor for $mediaType")
        }

        val buffer = ArrayList<FileIndexEntity>(IMPORT_BATCH_SIZE)
        var categoryImported = 0
        var maxCategoryDate = 0L
        var maxCategoryAddedDate = 0L

        cursor.use { c ->
            val dataColumn = c.getColumnIndexOrThrow(MediaStore.MediaColumns.DATA)
            val nameColumn = c.getColumnIndexOrThrow(MediaStore.MediaColumns.DISPLAY_NAME)
            val dateColumn = c.getColumnIndexOrThrow(MediaStore.MediaColumns.DATE_MODIFIED)
            val addedDateColumn = c.getColumnIndexOrThrow(MediaStore.MediaColumns.DATE_ADDED)
            val sizeColumn = c.getColumnIndexOrThrow(MediaStore.MediaColumns.SIZE)
            
            while (c.moveToNext()) {
                val rawPath = c.getString(dataColumn)
                if (rawPath == null) {
                    continue
                }
                
                val fileName = c.getString(nameColumn) ?: rawPath.substringAfterLast('/')
                val parentPath = rawPath.substringBeforeLast('/', "")
                val lastModified = c.getLong(dateColumn) * 1000L
                val dateAdded = c.getLong(addedDateColumn) * 1000L
                val fileSize = c.getLong(sizeColumn)

                if (lastModified > maxCategoryDate) {
                    maxCategoryDate = lastModified
                }
                if (dateAdded > maxCategoryAddedDate) {
                    maxCategoryAddedDate = dateAdded
                }

                if (FileSystemScanPolicy.isIgnoredPath(rawPath)) {
                    continue
                }

                val entity = FileIndexEntity(
                    filePath = rawPath,
                    fileName = fileName,
                    mediaType = mediaType,
                    lastModified = lastModified,
                    fileSize = fileSize,
                    parentPath = parentPath
                )

                buffer.add(entity)

                if (buffer.size >= IMPORT_BATCH_SIZE) {
                    categoryImported += requireNotNull(dispatcher) {
                        "Media API provider has not been initialized"
                    }.onEvent(FileIndexProviderEvent(candidates = buffer.toList())).changedCount
                    buffer.clear()
                }
            }

            if (buffer.isNotEmpty()) {
                categoryImported += requireNotNull(dispatcher) {
                    "Media API provider has not been initialized"
                }.onEvent(FileIndexProviderEvent(candidates = buffer.toList())).changedCount
                buffer.clear()
            }
        }

        return CategoryImportResult(
            changedCount = categoryImported,
            maxModifiedDate = maxCategoryDate,
            maxAddedDate = maxCategoryAddedDate
        )
    }
}