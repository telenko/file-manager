package com.telenko.filemanager.indexer

import android.content.Context
import android.util.Log
import com.telenko.filemanager.db.ObjectBoxStore
import com.telenko.filemanager.infiniteapi.MediaType
import com.telenko.filemanager.infiniteapi.UiFileEntity
import io.objectbox.Box
import io.objectbox.query.QueryBuilder.StringOrder
import io.objectbox.kotlin.inValues
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.io.File
import kotlin.math.abs

enum class SearchIndexMarkResult {
    UPDATED,
    ENTITY_MISSING,
    CHANGED_DURING_INDEXING
}

data class IndexMutationResult(
    val changedCount: Int = 0,
    val removedPaths: List<String> = emptyList()
)

private const val TAG = "IndexMediator"

class IndexMediator(
    context: Context,
    private val onChanged: (IndexMutationResult) -> Unit
) {
    companion object {
        private const val MAX_BATCH_SIZE = 300
        private const val MILLIS_PER_SECOND = 1000L
    }

    private val writeMutex = Mutex()
    private val fileIndexBox: Box<FileIndexEntity> =
        ObjectBoxStore.get(context.applicationContext).boxFor(FileIndexEntity::class.java)

    fun countAllIndexes(): Long = fileIndexBox.count()

    fun countPendingSearchIndexes(): Long =
        countSearchIndexes(::isPending)

    fun countCompletedSearchIndexes(): Long =
        countSearchIndexes { entity ->
            entity.searchTimeStamp?.let { it >= entity.lastModified } == true
        }

    fun getSearchIndexPageAfterId(lastSeenId: Long, pageSize: Int): List<FileIndexEntity> {
        val query = fileIndexBox.query()
            .greater(FileIndexEntity_.id, lastSeenId)
            .order(FileIndexEntity_.id)
            .build()
        return try {
            query.find(0, pageSize.toLong())
        } finally {
            query.close()
        }
    }

    fun isPendingSearchIndex(entity: FileIndexEntity): Boolean = isPending(entity)

    fun getFilesPaged(
        mediaTypes: List<MediaType>?,
        offset: Long,
        pageSize: Int
    ): List<UiFileEntity> {
        val queryBuilder = fileIndexBox.query()
        if (!mediaTypes.isNullOrEmpty()) {
            queryBuilder.inValues(
                FileIndexEntity_.mediaType,
                mediaTypes.map { it.name }.toTypedArray(),
                StringOrder.CASE_SENSITIVE
            )
        }
        queryBuilder.orderDesc(FileIndexEntity_.lastModified)

        val query = queryBuilder.build()
        return try {
            query.find(offset, pageSize.toLong()).map { entity ->
                UiFileEntity(
                    filePath = entity.filePath,
                    lastModified = entity.lastModified,
                    mediaType = entity.mediaType,
                    fileSize = entity.fileSize
                )
            }
        } finally {
            query.close()
        }
    }

    private fun countSearchIndexes(predicate: (FileIndexEntity) -> Boolean): Long {
        val query = fileIndexBox.query().build()
        try {
            var offset = 0L
            var matchingCount = 0L
            while (true) {
                val rows = query.find(offset, MAX_BATCH_SIZE.toLong())
                if (rows.isEmpty()) break
                matchingCount += rows.count(predicate)
                offset += rows.size
            }
            return matchingCount
        } finally {
            query.close()
        }
    }

    private fun isPending(entity: FileIndexEntity): Boolean =
        entity.searchTimeStamp?.let { it < entity.lastModified } ?: true

    suspend fun applyChanges(
        candidates: List<FileIndexEntity>,
        removedPaths: List<String>
    ): IndexMutationResult = withContext(Dispatchers.IO) {
        val result = writeMutex.withLock {
            val removed = removePathsLocked(removedPaths.distinct())
            IndexMutationResult(upsertCandidatesLocked(candidates), removed)
        }
        publish(result)
        result
    }

    suspend fun upsertCandidates(candidates: List<FileIndexEntity>): IndexMutationResult =
        applyChanges(candidates, emptyList())

    suspend fun resetSearchIndexTimestamps() = withContext(Dispatchers.IO) {
        writeMutex.withLock {
            val query = fileIndexBox.query().build()
            try {
                var offset = 0L
                while (true) {
                    val rows = query.find(offset, MAX_BATCH_SIZE.toLong())
                    if (rows.isEmpty()) break
                    rows.forEach { it.searchTimeStamp = null }
                    save(rows)
                    offset += rows.size
                }
            } finally {
                query.close()
            }
        }
    }

    suspend fun markSearchIndexCompleted(
        entity: FileIndexEntity,
        timestampToleranceMs: Long
    ): SearchIndexMarkResult = withContext(Dispatchers.IO) {
        writeMutex.withLock {
            val current = fileIndexBox.get(entity.id)
                ?: return@withLock SearchIndexMarkResult.ENTITY_MISSING
            val file = File(current.filePath)
            val isFile = file.isFile
            val fileLastModified = if (isFile) file.lastModified() else null
            val databaseTimestampChanged = current.lastModified != entity.lastModified
            val fileTimestampDifferenceMs = fileLastModified?.let { abs(it - entity.lastModified) }
            val fileTimestampChanged = fileTimestampDifferenceMs == null ||
                fileTimestampDifferenceMs > timestampToleranceMs

            if (databaseTimestampChanged || !isFile || fileTimestampChanged) {
                return@withLock SearchIndexMarkResult.CHANGED_DURING_INDEXING
            }

            current.searchTimeStamp = System.currentTimeMillis()
            save(listOf(current))
            SearchIndexMarkResult.UPDATED
        }
    }

    suspend fun removeIgnoredPaths(): Long = withContext(Dispatchers.IO) {
        val result = writeMutex.withLock {
            val removedPaths = mutableListOf<String>()
            for (root in FileSystemScanPolicy.ignoredScanRoots) {
                var lastSeenId = 0L
                while (true) {
                    val query = fileIndexBox.query()
                        .greater(FileIndexEntity_.id, lastSeenId)
                        .startsWith(
                            FileIndexEntity_.filePath,
                            "$root${File.separator}",
                            StringOrder.CASE_SENSITIVE
                        )
                        .order(FileIndexEntity_.id)
                        .build()
                    val rows = try {
                        query.find(0, MAX_BATCH_SIZE.toLong())
                    } finally {
                        query.close()
                    }
                    if (rows.isEmpty()) break

                    lastSeenId = rows.last().id
                    val ignoredEntities = rows.filter {
                        FileSystemScanPolicy.isIgnoredPath(it.filePath)
                    }
                    if (ignoredEntities.isNotEmpty()) {
                        delete(ignoredEntities)
                        val paths = ignoredEntities.map { it.filePath }
                        removedPaths += paths
                        emitRemovalEvent(paths)
                    }
                }
            }
            IndexMutationResult(removedPaths = removedPaths.distinct())
        }
        publish(result)
        result.removedPaths.size.toLong()
    }
    
    private fun resolveLastModified(
        candidate: FileIndexEntity,
        existing: Map<String, FileIndexEntity>
    ): Long {
        if (candidate.lastModified != 0L && candidate.lastModified != null) {
            return candidate.lastModified
        }
        val previousFromDb = existing[candidate.filePath]?.lastModified
        if (previousFromDb != null && previousFromDb != 0L) {
            return previousFromDb
        }
        val fsLastModified = File(candidate.filePath).lastModified()
        return if (fsLastModified != 0L) fsLastModified else 0L
    }

    private fun upsertCandidatesLocked(candidates: List<FileIndexEntity>): Int {
        var changedCount = 0
        for (batch in candidates
            .distinctBy { it.filePath }
            .chunked(MAX_BATCH_SIZE)
        ) {
            val paths = batch.map { it.filePath }.toTypedArray()
            val query = fileIndexBox.query()
                .inValues(FileIndexEntity_.filePath, paths, StringOrder.CASE_SENSITIVE)
                .build()
            val existing = try {
                query.find().associateBy { it.filePath }
            } finally {
                query.close()
            }

            val normalizedBatch = batch.map { candidate ->
                val resolvedLastModified = resolveLastModified(candidate, existing)
                candidate.copy(
                    lastModified = normalizeLastModified(resolvedLastModified)
                )
            }

            val normalizedOnly = mutableListOf<FileIndexEntity>()
            val changedEntities = normalizedBatch.mapNotNull { candidate ->
                val current = existing[candidate.filePath]
                val currentNormalizedModified = current?.let { normalizeLastModified(it.lastModified) }
                if (
                    current != null &&
                    current.fileName == candidate.fileName &&
                    current.mediaType == candidate.mediaType &&
                    currentNormalizedModified == candidate.lastModified &&
                    current.fileSize == candidate.fileSize &&
                    current.parentPath == candidate.parentPath
                ) {
                    if (current.lastModified != candidate.lastModified) {
                        normalizedOnly.add(
                            candidate.copy(
                                id = current.id,
                                searchTimeStamp = current.searchTimeStamp
                            )
                        )
                    }
                    null
                } else {
                    candidate.copy(
                        id = current?.id ?: 0,
                        searchTimeStamp = null
                    )
                }
            }
            if (normalizedOnly.isNotEmpty()) {
                save(normalizedOnly)
            }
            if (changedEntities.isNotEmpty()) {
                save(changedEntities)
                changedCount += changedEntities.size
            }
        }
        return changedCount
    }

    private fun save(entities: List<FileIndexEntity>) {
        if (entities.isNotEmpty()) {
            fileIndexBox.put(entities)
        }
    }

    private fun normalizeLastModified(lastModified: Long): Long =
        Math.floorDiv(lastModified, MILLIS_PER_SECOND) * MILLIS_PER_SECOND

    private fun removePathsLocked(
        paths: List<String>,
        includeDescendants: Boolean = true
    ): List<String> {
        if (paths.isEmpty()) {
            return emptyList()
        }

        val entitiesToRemove = if (includeDescendants) {
            paths.flatMap { path ->
                val exactQuery = fileIndexBox.query()
                    .equal(FileIndexEntity_.filePath, path, StringOrder.CASE_SENSITIVE)
                    .build()
                val exact = try {
                    exactQuery.find()
                } finally {
                    exactQuery.close()
                }

                val descendantQuery = fileIndexBox.query()
                    .startsWith(
                        FileIndexEntity_.filePath,
                        "$path${File.separator}",
                        StringOrder.CASE_SENSITIVE
                    )
                    .build()
                val descendants = try {
                    descendantQuery.find()
                } finally {
                    descendantQuery.close()
                }
                exact + descendants
            }.distinctBy { it.id }
        } else {
            paths.chunked(MAX_BATCH_SIZE).flatMap { batch ->
                val query = fileIndexBox.query()
                    .inValues(
                        FileIndexEntity_.filePath,
                        batch.toTypedArray(),
                        StringOrder.CASE_SENSITIVE
                    )
                    .build()
                try {
                    query.find()
                } finally {
                    query.close()
                }
            }.distinctBy { it.id }
        }

        if (entitiesToRemove.isNotEmpty()) {
            delete(entitiesToRemove)
        }

        emitRemovalEvent((entitiesToRemove.map { it.filePath } + paths).distinct())
        return paths
    }

    private fun emitRemovalEvent(paths: List<String>) {
        IndexRemovalEventBridge.emit(IndexRemovalEvent(paths))
    }

    private fun delete(entities: List<FileIndexEntity>) {
        if (entities.isNotEmpty()) {
            fileIndexBox.remove(entities)
        }
    }

    private fun publish(result: IndexMutationResult) {
        if (result.changedCount > 0 || result.removedPaths.isNotEmpty()) {
            onChanged(result)
        }
    }
}
