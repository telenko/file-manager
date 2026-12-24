package com.telenko.filemanager.search

import android.content.Context
import android.util.Log
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingWorkPolicy
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import androidx.work.workDataOf
import com.facebook.react.bridge.Arguments
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.telenko.filemanager.indexer.FileIndexEntity
import com.telenko.filemanager.indexer.FileIndexerFacade
import com.telenko.filemanager.MainApplication
import com.telenko.filemanager.indexer.SearchIndexMarkResult
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/** Owns the unique WorkManager chain for search indexing. */
object SearchIndexWorkScheduler {
    private const val WORK_NAME = "search-file-indexing-battery-not-low"
    private const val LEGACY_WORK_NAME = "search-file-indexing"
    // Keep scheduled enqueue coroutines alive independently of their callers.
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val legacyWorkCancellationRequested = AtomicBoolean(false)

    /** Cancels any ongoing or scheduled search indexing work. */
    fun forceStop(context: Context) {
        val appContext = context.applicationContext
        scope.launch {
            try {
                val workManager = WorkManager.getInstance(appContext)
                workManager.cancelUniqueWork(WORK_NAME)
                workManager.cancelUniqueWork(LEGACY_WORK_NAME)
                Log.i(TAG, "Forced stop of search indexing work")
            } catch (error: Exception) {
                Log.e(TAG, "Unable to force stop search indexing work", error)
            }
        }
    }

    /** Queues indexing work, optionally replacing the chain or appending after current work. */
    fun enqueue(
        context: Context,
        replaceExisting: Boolean = false,
        appendIfRunning: Boolean = false
    ) {
        val appContext = context.applicationContext
        scope.launch {
            try {
                val workManager = WorkManager.getInstance(appContext)
                if (legacyWorkCancellationRequested.compareAndSet(false, true)) {
                    // Retire persisted requests created before the battery constraint was added.
                    workManager.cancelUniqueWork(LEGACY_WORK_NAME)
                }
                val fileIndexer = FileIndexerFacade.getInstance(appContext)
                val pendingCount = fileIndexer.countPendingSearchIndexes()
                val totalCount = fileIndexer.countAllIndexes()
                val request = OneTimeWorkRequestBuilder<SearchIndexWorker>()
                    .setConstraints(
                        Constraints.Builder()
                            // WorkManager applies Android's system threshold, not a custom percentage.
                            .setRequiresBatteryNotLow(true)
                            .build()
                    )
                    .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
                    .build()

                // Unique work prevents startup and live-scan triggers from creating parallel chains.
                val policy = when {
                    replaceExisting -> ExistingWorkPolicy.REPLACE
                    appendIfRunning -> ExistingWorkPolicy.APPEND_OR_REPLACE
                    else -> ExistingWorkPolicy.KEEP
                }
                Log.i(
                    TAG,
                    "Scheduling search indexing: pending=$pendingCount/$totalCount, " +
                        "policy=$policy, workId=${request.id}"
                )
                workManager.enqueueUniqueWork(WORK_NAME, policy, request)
            } catch (error: Exception) {
                Log.e(TAG, "Unable to schedule search indexing", error)
            }
        }
    }

    private const val TAG = "SearchIndexScheduler"
}

class SearchIndexWorker(
    appContext: Context,
    params: WorkerParameters
) : CoroutineWorker(appContext, params) {

    /** Processes one bounded chunk; WorkManager enforces the battery-not-low constraint. */
    override suspend fun doWork(): Result = withContext(Dispatchers.IO) {
        Log.i(TAG, "Worker started: id=$id, attempt=${runAttemptCount + 1}")
        try {
            val fileIndexer = FileIndexerFacade.getInstance(applicationContext)
            val totalFileCount = fileIndexer.countAllIndexes()
            val pendingCount = fileIndexer.countPendingSearchIndexes()
            Log.i(TAG, "Indexing status: pending=$pendingCount, total=$totalFileCount")

            // Handle an empty database separately from a populated index that is already complete.
            if (pendingCount == 0L) {
                if (totalFileCount == 0L) {
                    Log.i(TAG, "No files found for search indexing")
                    SearchIndexProgressEmitter.emit(
                        applicationContext,
                        0,
                        0,
                        0
                    )
                    return@withContext Result.success()
                }
                Log.i(TAG, "No files require search indexing")
                SearchIndexProgressEmitter.emit(
                    applicationContext,
                    100,
                    totalFileCount.toInt(),
                    totalFileCount.toInt()
                )
                return@withContext Result.success()
            }

            val indexer = SearchIndexRuntimeProvider.getOrInitialize(applicationContext)
                .fileSearchIndexer

            Log.i(TAG, "Starting file indexing: batchSize=$BATCH_SIZE, delayBetweenBatchesMs=$BATCH_DELAY_MS")
            val runState = IndexingRunState()
            var batch = ArrayList<FileIndexEntity>(BATCH_SIZE)
            var lastSeenId = 0L
            // Advance by stable entity ID because marking rows complete changes their pending status.
            while (runState.processedFilesInJob < WORKER_JOB_SIZE) {
                val rows = fileIndexer.getSearchIndexPageAfterId(lastSeenId)
                if (rows.isEmpty()) break
                lastSeenId = rows.last().id
                for (entity in rows) {
                    if (fileIndexer.isPendingSearchIndex(entity)) {
                        batch.add(entity)
                        val targetBatchSize = minOf(
                            BATCH_SIZE,
                            WORKER_JOB_SIZE - runState.processedFilesInJob
                        )
                        if (batch.size == targetBatchSize) {
                            processBatch(fileIndexer, indexer, batch, runState)
                            batch = ArrayList(BATCH_SIZE)
                            if (runState.processedFilesInJob >= WORKER_JOB_SIZE) break
                        }
                    }
                }
            }
            if (batch.isNotEmpty() && runState.processedFilesInJob < WORKER_JOB_SIZE) {
                processBatch(fileIndexer, indexer, batch, runState)
            }

            return@withContext finalizeIndexing(fileIndexer, runState)
        } catch (error: CancellationException) {
            throw error
        } catch (error: Exception) {
            // Unexpected exceptions are real failures, so let WorkManager apply exponential backoff.
            Log.e(TAG, "Search indexing worker failed", error)
            return@withContext Result.retry()
        }
    }

    /** Indexes a batch and publishes its updated global progress. */
    private suspend fun processBatch(
        fileIndexer: FileIndexerFacade,
        indexer: FileSearchIndexer,
        files: List<FileIndexEntity>,
        runState: IndexingRunState
    ) {
        if (runState.completedBatches > 0) {
            Log.d(
                TAG,
                "Waiting ${BATCH_DELAY_MS}ms before batch ${runState.completedBatches + 1}"
            )
            delay(BATCH_DELAY_MS)
        }
        val batchNumber = runState.completedBatches + 1
        Log.i(TAG, "Starting batch $batchNumber with ${files.size} files")
        var indexedInBatch = 0
        var changedDuringIndexing = 0
        for (entity in files) {
            val indexed = indexer.indexFile(entity.filePath)
            if (!indexed) {
                Log.w(TAG, "Search indexing failed for ${entity.filePath}; it will be retried")
                runState.indexingFailed = true
                continue
            }

            when (fileIndexer.markSearchIndexCompleted(entity, LAST_MODIFIED_TOLERANCE_MS)) {
                SearchIndexMarkResult.UPDATED -> indexedInBatch++
                SearchIndexMarkResult.CHANGED_DURING_INDEXING -> changedDuringIndexing++
                SearchIndexMarkResult.ENTITY_MISSING -> Unit
            }
        }
        runState.processedFilesInJob += files.size
        runState.completedBatches++

        val totalCount = fileIndexer.countAllIndexes()
        val indexedCount = fileIndexer.countCompletedSearchIndexes()
        val percentage = fileIndexer.searchIndexPercentage(indexedCount, totalCount)
        Log.i(
            TAG,
            "Finished batch $batchNumber: indexed=$indexedInBatch/${files.size}, " +
                "changedOrRemoved=$changedDuringIndexing, globalProgress=$percentage% " +
                "($indexedCount/$totalCount)"
        )
        SearchIndexProgressEmitter.emit(
            applicationContext,
            percentage,
            indexedCount.toInt(),
            totalCount.toInt()
        )
        setProgress(
            workDataOf(
                "percentage" to percentage,
                "indexedFiles" to indexedCount.toInt(),
                "totalFiles" to totalCount.toInt()
            )
        )
    }

    /** Emits final progress and decides whether to retry failures, append another chunk, or finish. */
    private suspend fun finalizeIndexing(
        fileIndexer: FileIndexerFacade,
        runState: IndexingRunState
    ): Result {
        val totalCount = fileIndexer.countAllIndexes()
        val indexedCount = fileIndexer.countCompletedSearchIndexes()
        val pendingCount = fileIndexer.countPendingSearchIndexes()
        val percentage = fileIndexer.searchIndexPercentage(indexedCount, totalCount)
        SearchIndexProgressEmitter.emit(
            applicationContext,
            percentage,
            indexedCount.toInt(),
            totalCount.toInt()
        )

        if (runState.indexingFailed) {
            Log.w(
                TAG,
                "Indexing incomplete; retrying: failed=${runState.indexingFailed}, " +
                    "remainingPending=$pendingCount, batches=${runState.completedBatches}"
            )
            return Result.retry()
        }

        if (pendingCount > 0) {
            Log.i(
                TAG,
                "Worker chunk completed: processed=${runState.processedFilesInJob}/" +
                    "$WORKER_JOB_SIZE, remainingPending=$pendingCount; scheduling next chunk"
            )
            SearchIndexWorkScheduler.enqueue(applicationContext, appendIfRunning = true)
            return Result.success()
        }

        Log.i(
            TAG,
            "Search indexing completed: indexed=$indexedCount/$totalCount, " +
                "batches=${runState.completedBatches}"
        )
        return Result.success()
    }

    companion object {
        private const val TAG = "SearchIndexWorker"
        private const val BATCH_SIZE = 25
        private const val BATCH_DELAY_MS = 3_000L
        private const val WORKER_JOB_SIZE = 300
        private val LAST_MODIFIED_TOLERANCE_MS = TimeUnit.SECONDS.toMillis(5)
    }

    /** Tracks aggregate outcomes across the batches handled by one worker attempt. */
    private data class IndexingRunState(
        var completedBatches: Int = 0,
        var processedFilesInJob: Int = 0,
        var indexingFailed: Boolean = false
    )

}

/** Persists indexing progress and forwards updates to an active React Native instance. */
internal object SearchIndexProgressEmitter {
    const val PREFERENCES_NAME = "search_index_progress"
    private const val EVENT_NAME = "onSearchIndexProgress"

    /** Stores progress for later UI hydration and emits it immediately when JavaScript is active. */
    fun emit(
        context: Context,
        percentage: Int,
        indexedFiles: Int,
        totalFiles: Int
    ) {
        val safePercentage = percentage.coerceIn(0, 100)
        context.getSharedPreferences(PREFERENCES_NAME, Context.MODE_PRIVATE).edit()
            .putInt("percentage", safePercentage)
            .putInt("indexedFiles", indexedFiles)
            .putInt("totalFiles", totalFiles)
            .apply()

        val application = context.applicationContext as? MainApplication ?: return
        val reactContext = application.reactNativeHost.reactInstanceManager.currentReactContext
            ?: return
        if (!reactContext.hasActiveCatalystInstance()) return

        val params = Arguments.createMap().apply {
            putInt("percentage", safePercentage)
            putInt("indexedFiles", indexedFiles)
            putInt("totalFiles", totalFiles)
        }
        reactContext.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            .emit(EVENT_NAME, params)
    }
}
