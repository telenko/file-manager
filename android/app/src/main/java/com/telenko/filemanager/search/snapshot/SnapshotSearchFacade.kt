package com.telenko.filemanager.search.snapshot

import android.content.Context
import com.telenko.filemanager.db.ObjectBoxStore
import com.telenko.filemanager.infiniteapi.MediaType
import com.telenko.filemanager.search.common.SearchFacade
import com.telenko.filemanager.search.common.SearchFilter
import com.telenko.filemanager.search.common.SearchResult
import io.objectbox.Box
import io.objectbox.query.QueryCondition
import io.objectbox.query.QueryBuilder

class SnapshotSearchFacade(
    context: Context,
    private val targetFolder: String? = null
) : SearchFacade<String> {

    companion object {
        const val searchFactor: Int = 30
    }

    override val searchFactor: Int = Companion.searchFactor

    private val box: Box<FileTextSnapshotEntity> =
        ObjectBoxStore.get(context).boxFor(FileTextSnapshotEntity::class.java)

    override fun search(query: String, filter: SearchFilter): List<SearchResult> {
        val tokens = tokenizeQuery(query)
        if (tokens.isEmpty()) return emptyList()

        fun textMatchCondition(token: String): QueryCondition<FileTextSnapshotEntity> =
            FileTextSnapshotEntity_.text
                .contains(token, QueryBuilder.StringOrder.CASE_INSENSITIVE)
                .or(
                    FileTextSnapshotEntity_.fileName
                        .contains(token, QueryBuilder.StringOrder.CASE_INSENSITIVE)
                )

        var queryCondition: QueryCondition<FileTextSnapshotEntity> =
            textMatchCondition(tokens.first())
        tokens.drop(1).forEach { token ->
            queryCondition = queryCondition.or(textMatchCondition(token))
        }

        if (filter.mediaTypes.isNotEmpty()) {
            var mediaTypeCondition: QueryCondition<FileTextSnapshotEntity> =
                FileTextSnapshotEntity_.mediaType.equal(
                    filter.mediaTypes.first().name,
                    QueryBuilder.StringOrder.CASE_SENSITIVE
                )
            filter.mediaTypes.drop(1).forEach { mediaType ->
                mediaTypeCondition = mediaTypeCondition.or(
                    FileTextSnapshotEntity_.mediaType.equal(
                        mediaType.name,
                        QueryBuilder.StringOrder.CASE_SENSITIVE
                    )
                )
            }
            queryCondition = queryCondition.and(mediaTypeCondition)
        }

        if (!targetFolder.isNullOrBlank()) {
            val formattedFolder =
                if (targetFolder.endsWith("/")) targetFolder else "$targetFolder/"
            val folderCondition = FileTextSnapshotEntity_.filePath.startsWith(
                formattedFolder,
                QueryBuilder.StringOrder.CASE_SENSITIVE
            )
            queryCondition = queryCondition.and(folderCondition)
        }

        return box.query(queryCondition)
            .build()
            .find()
            .map { snapshot ->
                val textContent = "${snapshot.text} ${snapshot.fileName}"
                SearchResult(
                    filePath = snapshot.filePath,
                    fileName = snapshot.fileName,
                    score = calculateTextMatchScore(tokens, textContent),
                    mediaType = snapshot.mediaType,
                    pageIndex = snapshot.pageIndex,
                    frameTimeMs = 0L
                )
            }
            .filter { it.score > 0.0f }
            .groupBy { it.filePath }
            .map { (_, results) -> results.maxByOrNull { it.score }!! }
            .sortedByDescending { it.score }
    }

    private fun tokenizeQuery(query: String): List<String> {
        if (query.isBlank()) return emptyList()
        return query
            .lowercase()
            .split("[\\s\\p{Punct}]+".toRegex())
            .filter { it.length > 1 }
            .distinct()
    }

    private fun calculateTextMatchScore(
        tokens: List<String>,
        textContent: String
    ): Float {
        if (tokens.isEmpty() || textContent.isBlank()) return 0.0f
        val textLower = textContent.lowercase()
        val matchedCount = tokens.count { textLower.contains(it) }
        return matchedCount.toFloat() / tokens.size.toFloat()
    }
}
