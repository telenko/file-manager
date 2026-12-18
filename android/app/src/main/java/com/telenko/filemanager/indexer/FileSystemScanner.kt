package com.telenko.filemanager.indexer

import android.content.Context
import androidx.core.content.ContextCompat
import com.telenko.filemanager.infiniteapi.MediaTypeResolver
import android.util.Log
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.delay
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withContext
import java.io.File
import java.io.IOException
import java.util.Locale

internal object FileSystemScanPolicy {
    private const val SHARED_STORAGE_ROOT = "/storage/emulated/0"
    private val mediaStoreDirectories =
        setOf("Android", "DCIM", "Pictures", "Movies", "Music", "Podcasts")
    private val oemDirectoryNames = setOf(
        "MUI",
        "MIUI",
        "Xiaomi",
        "Samsung",
        "OPPO",
        "ColorOS",
        "OnePlus",
        "Huawei",
        "HONOR",
        "vivo",
        "realme",
        "Motorola",
        "Nothing"
    )
    private val diagnosticDirectoryNames = setOf(
        "bugreport",
        "bugreports",
        "cache",
        "caches",
        "crash",
        "crashes",
        "debug",
        "debug_log",
        "diagnostic",
        "diagnostics",
        "dump",
        "dumps",
        "log",
        "logs",
        "mcrash_history",
        "result_reason",
        "temp",
        "tmp"
    ).mapTo(mutableSetOf()) { it.lowercase(Locale.ROOT) }

    val ignoredScanRoots =
        listOf("$SHARED_STORAGE_ROOT/LOST.DIR") +
            oemDirectoryNames.map { "$SHARED_STORAGE_ROOT/$it" }

    fun isIgnoredPath(path: String): Boolean {
        val normalizedPath = File(path).absolutePath.trimEnd(File.separatorChar)
        val rootPrefix = "$SHARED_STORAGE_ROOT${File.separator}"
        if (!normalizedPath.startsWith(rootPrefix)) {
            return false
        }

        val pathSegments = normalizedPath.removePrefix(rootPrefix)
            .split(File.separatorChar)
        if (pathSegments.firstOrNull().equals("LOST.DIR", ignoreCase = true)) {
            return true
        }
        if (pathSegments.firstOrNull() !in oemDirectoryNames) {
            return false
        }

        return pathSegments.drop(1).any {
            it.lowercase(Locale.ROOT) in diagnosticDirectoryNames
        }
    }

    fun shouldSkipDirectory(directory: File, skipMediaStoreDirectories: Boolean): Boolean =
        directory.name.startsWith(".") ||
            isIgnoredPath(directory.absolutePath) ||
            (skipMediaStoreDirectories && directory.name in mediaStoreDirectories)
}

internal fun getStorageRoots(context: Context): List<File> {
    val appSpecificPath = "/Android/data/${context.packageName}/files"
    val roots = ContextCompat.getExternalFilesDirs(context, null)
        .mapNotNull { externalFilesDirectory ->
            externalFilesDirectory?.absolutePath
                ?.takeIf { it.endsWith(appSpecificPath) }
                ?.removeSuffix(appSpecificPath)
                ?.let(::File)
                ?.takeIf { it.isDirectory }
        }
        .distinctBy { it.absolutePath }

    return roots.ifEmpty {
        listOf(File("/storage/emulated/0")).filter { it.isDirectory }
    }
}

internal suspend fun findConfirmedMissingFiles(paths: List<String>): List<String> {
    val initiallyMissing = paths.filterNot { File(it).isFile }
    if (initiallyMissing.isEmpty()) {
        return emptyList()
    }

    delay(1_500L)
    return initiallyMissing.filterNot { File(it).isFile }
}

class FileSystemScanner {
    companion object {
        private const val BATCH_SIZE = 300
        private const val BATCH_DELAY_MS = 25L
        private const val FULL_SCAN_BATCH_SIZE = 800
        private const val FULL_SCAN_BATCH_DELAY_MS = 100L
    }

    suspend fun scan(
        rootDirectory: File,
        onBatch: suspend (List<FileIndexEntity>) -> Long,
        onProgress: suspend (processedCount: Long, changedCount: Long) -> Unit = { _, _ -> }
    ): Long = scan(listOf(rootDirectory), onBatch, onProgress)

    suspend fun scan(
        rootDirectories: List<File>,
        onBatch: suspend (List<FileIndexEntity>) -> Long,
        onProgress: suspend (processedCount: Long, changedCount: Long) -> Unit = { _, _ -> }
    ): Long = withContext(Dispatchers.IO) {
        val roots = rootDirectories
            .map { it.absoluteFile }
            .filter { it.exists() && it.isDirectory }
            .distinctBy { it.absolutePath }
        if (roots.isEmpty()) {
            throw IllegalStateException("No available file system scan roots")
        }

        val batch = ArrayList<FileIndexEntity>(FULL_SCAN_BATCH_SIZE)
        var processedCount = 0L
        var changedCount = 0L

        for (candidate in collectCandidates(
            roots = roots,
            skipMediaStoreDirectories = true
        )) {
            currentCoroutineContext().ensureActive()
            batch.add(candidate)
            processedCount++

            if (batch.size >= FULL_SCAN_BATCH_SIZE) {
                changedCount += onBatch(batch.toList())
                batch.clear()
                onProgress(processedCount, changedCount)
                delay(FULL_SCAN_BATCH_DELAY_MS)
            }
        }

        if (batch.isNotEmpty()) {
            changedCount += onBatch(batch.toList())
            onProgress(processedCount, changedCount)
        }

        changedCount
    }

    suspend fun scanPaths(
        newPaths: List<String>,
        onBatch: suspend (List<FileIndexEntity>) -> Long
    ): Long = withContext(Dispatchers.IO) {
        val roots = minimizeRoots(newPaths)
        val batch = ArrayList<FileIndexEntity>(BATCH_SIZE)
        var changedCount = 0L

        for (candidate in collectCandidates(roots, skipMediaStoreDirectories = false)) {
            currentCoroutineContext().ensureActive()
            batch.add(candidate)
            if (batch.size >= BATCH_SIZE) {
                changedCount += onBatch(batch.toList())
                batch.clear()
                delay(BATCH_DELAY_MS)
            }
        }

        if (batch.isNotEmpty()) {
            changedCount += onBatch(batch.toList())
        }
        changedCount
    }

    private fun collectCandidates(
        roots: List<File>,
        skipMediaStoreDirectories: Boolean,
        onFailure: (File, IOException) -> Unit = { _, _ -> }
    ): Sequence<FileIndexEntity> = sequence {
        for (root in roots) {
            if (root.isFile) {
                candidateForFile(root)?.let { yield(it) }
            } else if (
                root.isDirectory &&
                !FileSystemScanPolicy.shouldSkipDirectory(root, skipMediaStoreDirectories)
            ) {
                val walk = root.walkTopDown()
                    .onEnter { directory ->
                        !FileSystemScanPolicy.shouldSkipDirectory(
                            directory,
                            skipMediaStoreDirectories
                        )
                    }
                    .onFail(onFailure)
                for (file in walk) {
                    if (file.isFile) {
                        candidateForFile(file)?.let { yield(it) }
                    }
                }
            }
        }
    }

    private fun candidateForFile(file: File): FileIndexEntity? {
        if (
            !file.isFile ||
            file.name.startsWith(".") ||
            FileSystemScanPolicy.isIgnoredPath(file.absolutePath)
        ) {
            return null
        }

        return FileIndexEntity(
            filePath = file.absolutePath,
            fileName = file.name,
            mediaType = MediaTypeResolver.resolve(file),
            lastModified = file.lastModified(),
            fileSize = file.length(),
            parentPath = file.parent ?: ""
        )
    }

    private fun normalizePaths(paths: List<String>): List<String> =
        paths.asSequence()
            .filter { it.isNotBlank() }
            .map { File(it).absolutePath.trimEnd(File.separatorChar).ifEmpty { File.separator } }
            .distinct()
            .toList()

    private fun minimizeRoots(paths: List<String>): List<File> {
        val roots = ArrayList<String>()
        for (path in normalizePaths(paths).sortedBy { it.length }) {
            if (roots.none { root -> path.startsWith("$root${File.separator}") }) {
                roots.add(path)
            }
        }
        return roots.map(::File)
    }
}
