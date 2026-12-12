package com.telenko.filemanager.indexer

import android.content.Context
import com.telenko.filemanager.db.ObjectBoxStore
import com.telenko.filemanager.infiniteapi.MediaType
import com.telenko.filemanager.infiniteapi.PagedFileRepository
import com.telenko.filemanager.infiniteapi.UiFileEntity
import com.telenko.filemanager.search.SearchIndexWorkScheduler
import io.objectbox.Box
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.io.File

class FileIndexerFacade private constructor(
    private val context: Context,
    private val stateBox: Box<IndexerStateEntity>
) : PagedFileRepository {

    private val scope = CoroutineScope(Dispatchers.IO)
    private var liveSearchIndexEnqueueJob: Job? = null
    @Volatile
    private var indexEventListener: ((IndexerEvent) -> Unit)? = null

    private val indexMediator = IndexMediator(context, ::onIndexMutation)
    private val liveIndexManager = LiveIndexManager(
        context,
        stateBox,
        indexMediator
    )
    val reactBridgeProvider get() = liveIndexManager.reactBridgeProvider
    val garbageCollectorProvider get() = liveIndexManager.garbageCollectorProvider

    companion object {
        private const val LIVE_SEARCH_INDEX_DEBOUNCE_MS = 500L
        private const val SEARCH_INDEX_PAGE_SIZE = 200

        @Volatile
        private var INSTANCE: FileIndexerFacade? = null

        fun getInstance(context: Context, stateBox: Box<IndexerStateEntity>): FileIndexerFacade {
            return INSTANCE ?: synchronized(this) {
                INSTANCE ?: FileIndexerFacade(context.applicationContext, stateBox).also {
                    INSTANCE = it 
                }
            }
        }

        fun getInstance(context: Context): FileIndexerFacade {
            val store = ObjectBoxStore.get(context.applicationContext)
            return getInstance(
                context,
                store.boxFor(IndexerStateEntity::class.java)
            )
        }
    }

    fun countAllIndexes(): Long = indexMediator.countAllIndexes()

    fun countPendingSearchIndexes(): Long = indexMediator.countPendingSearchIndexes()

    fun countCompletedSearchIndexes(): Long = indexMediator.countCompletedSearchIndexes()

    suspend fun resetSearchIndexTimestamps() =
        indexMediator.resetSearchIndexTimestamps()

    fun getSearchIndexPageAfterId(lastSeenId: Long): List<FileIndexEntity> =
        indexMediator.getSearchIndexPageAfterId(lastSeenId, SEARCH_INDEX_PAGE_SIZE)

    fun isPendingSearchIndex(entity: FileIndexEntity): Boolean =
        indexMediator.isPendingSearchIndex(entity)

    fun searchIndexPercentage(indexedCount: Long, totalCount: Long): Int =
        if (totalCount == 0L) 100 else ((indexedCount * 100) / totalCount).toInt().coerceIn(0, 100)

    suspend fun markSearchIndexCompleted(
        entity: FileIndexEntity,
        timestampToleranceMs: Long
    ): SearchIndexMarkResult =
        indexMediator.markSearchIndexCompleted(entity, timestampToleranceMs)

    fun startIndexing(onEvent: ((IndexerEvent) -> Unit)? = null) {
        indexEventListener = onEvent
        liveIndexManager.startListening()
    }

    suspend fun scanFileSystem(
        onProgress: suspend (processedCount: Long, changedCount: Long) -> Unit
    ): Long = liveIndexManager.scanFileSystem(onProgress)

    @Synchronized
    private fun onIndexMutation(result: IndexMutationResult) {
        if (result.changedCount > 0) {
            liveSearchIndexEnqueueJob?.cancel()
            liveSearchIndexEnqueueJob = scope.launch {
                delay(LIVE_SEARCH_INDEX_DEBOUNCE_MS)
                SearchIndexWorkScheduler.enqueue(context, appendIfRunning = true)
            }
        }

        indexEventListener?.invoke(
            IndexerEvent(
                name = "INDEX_CHANGED",
                count = result.changedCount.takeIf { it > 0 },
                removedPaths = result.removedPaths.takeIf { it.isNotEmpty() }
            )
        )
    }

    fun stopIndexing() {
        liveIndexManager.stopListening()
    }

    fun indexFile(filePath: String) {
        scope.launch {
            liveIndexManager.reactBridgeProvider.onEvent(listOf(filePath), emptyList())
        }
    }

    fun indexDirectory(dirPath: String) {
        scope.launch {
            liveIndexManager.reactBridgeProvider.onEvent(listOf(dirPath), emptyList())
        }
    }

    // --- Реалізація PagedFileRepository для infiniteapi ---

    override fun getFilesPaged(
        mediaTypes: List<MediaType>?, 
        offset: Long, 
        pageSize: Int
    ): List<UiFileEntity> = indexMediator.getFilesPaged(mediaTypes, offset, pageSize)

}