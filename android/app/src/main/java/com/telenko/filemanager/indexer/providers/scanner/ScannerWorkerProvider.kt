package com.telenko.filemanager.indexer.providers.scanner

import android.content.Context
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingWorkPolicy
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import androidx.work.workDataOf
import com.telenko.filemanager.indexer.FileIndexEntity
import com.telenko.filemanager.indexer.FileIndexerFacade
import com.telenko.filemanager.indexer.FileSystemScanner
import com.telenko.filemanager.indexer.getStorageRoots
import com.telenko.filemanager.indexer.providers.FileIndexEventDispatcher
import com.telenko.filemanager.indexer.providers.FileIndexProviderEvent
import com.telenko.filemanager.indexer.providers.FileIndexProviderInterface
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.util.concurrent.TimeUnit

class ScannerWorkerProvider(
    private val context: Context,
    private val scanner: FileSystemScanner
) : FileIndexProviderInterface {
    private var dispatcher: FileIndexEventDispatcher? = null

    override fun setEventDispatcher(dispatcher: FileIndexEventDispatcher) {
        this.dispatcher = dispatcher
    }

    fun start() {
        val request = OneTimeWorkRequestBuilder<FileSystemScanWorker>()
            .setConstraints(
                Constraints.Builder()
                    .setRequiresBatteryNotLow(true)
                    .setRequiresStorageNotLow(true)
                    .build()
            )
            .setInitialDelay(5, TimeUnit.SECONDS)
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
            .build()

        WorkManager.getInstance(context.applicationContext)
            .enqueueUniqueWork(WORK_NAME, ExistingWorkPolicy.KEEP, request)
    }

    suspend fun scanFileSystem(
        onProgress: suspend (processedCount: Long, changedCount: Long) -> Unit
    ): Long = scanner.scan(
        rootDirectories = getStorageRoots(context),
        onBatch = { candidates: List<FileIndexEntity> ->
            requireNotNull(dispatcher) {
                "Scanner worker provider has not been initialized"
            }.onEvent(FileIndexProviderEvent(candidates = candidates)).changedCount.toLong()
        },
        onProgress = onProgress
    )

    private companion object {
        const val WORK_NAME = "file-system-reconciliation-scan"
    }
}

class FileSystemScanWorker(
    appContext: Context,
    params: WorkerParameters
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result = withContext(Dispatchers.IO) {
        try {
            val facade = FileIndexerFacade.getInstance(applicationContext)
            facade.scanFileSystem { processed, changed ->
                setProgress(
                    workDataOf(
                        "processedCount" to processed,
                        "changedCount" to changed
                    )
                )
            }
            Result.success()
        } catch (error: CancellationException) {
            throw error
        } catch (_: IllegalStateException) {
            Result.failure()
        } catch (_: Exception) {
            Result.retry()
        }
    }
}
