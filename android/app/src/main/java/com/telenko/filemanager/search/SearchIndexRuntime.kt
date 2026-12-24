package com.telenko.filemanager.search

import ai.onnxruntime.OnnxTensor
import ai.onnxruntime.OrtEnvironment
import ai.onnxruntime.OrtSession
import android.content.Context
import com.telenko.filemanager.search.common.AndroidTokenizer
import com.telenko.filemanager.search.snapshot.TextEmbeddingIndexer
import com.tom_roush.pdfbox.android.PDFBoxResourceLoader
import java.io.File
import java.nio.FloatBuffer

internal data class SearchIndexRuntime(
    val fileSearchIndexer: FileSearchIndexer,
    val textEmbeddingIndexer: TextEmbeddingIndexer?,
    val searchIndexManager: SearchIndexManager,
    val visualSession: OrtSession? = null,
    val textSession: OrtSession? = null
) {
    fun close() {
        try { textSession?.close() } catch (_: Exception) {}
        try { visualSession?.close() } catch (_: Exception) {}
    }
}

internal object SearchIndexRuntimeProvider {
    private const val PREFERENCES_NAME = "ai_assistant_models"
    private const val MODEL_DIRECTORY_KEY = "model_directory"
    private const val MODELS_CONFIGURED_KEY = "models_configured"
    private const val DEFAULT_MODEL_DIRECTORY = "file-manager-models"
    private const val TEXT_MODEL_FILE = "model_text.onnx"
    private const val VISION_MODEL_FILE = "model_vision.onnx"
    private const val TOKENIZER_FILE = "text_tokenizer.json"

    @Volatile
    private var runtime: SearchIndexRuntime? = null

    @Synchronized
    fun isModelConfigured(context: Context): Boolean {
        val appContext = context.applicationContext
        val preferences = appContext.getSharedPreferences(
            PREFERENCES_NAME,
            Context.MODE_PRIVATE
        )
        return preferences.getBoolean(MODELS_CONFIGURED_KEY, false)
    }

    @Synchronized
    fun getOrInitialize(context: Context): SearchIndexRuntime {
        runtime?.let { return it }

        val appContext = context.applicationContext
        val preferences = appContext.getSharedPreferences(
            PREFERENCES_NAME,
            Context.MODE_PRIVATE
        )
        val isConfigured = preferences.getBoolean(MODELS_CONFIGURED_KEY, false)
        val configuredDirectory = if (isConfigured) resolveModelDirectory(appContext) else null
        return createRuntime(appContext, configuredDirectory).also {
            runtime = it
        }
    }

    @Synchronized
    fun initializeModels(context: Context): Boolean {
        val appContext = context.applicationContext
        val resolvedDirectory = resolveModelDirectory(appContext) ?: return false
        return initializeModels(appContext, resolvedDirectory)
    }

    @Synchronized
    fun initializeModels(context: Context, modelDirectory: String): Boolean {
        val appContext = context.applicationContext
        val normalizedDirectory = File(modelDirectory).absolutePath
        if (!hasModelFiles(normalizedDirectory)) {
            return false
        }

        val preferences = appContext.getSharedPreferences(
            PREFERENCES_NAME,
            Context.MODE_PRIVATE
        )
        val wasPreviouslyConfigured =
            preferences.getBoolean(MODELS_CONFIGURED_KEY, false)
        if (wasPreviouslyConfigured && runtime?.textEmbeddingIndexer != null) {
            return false
        }

        val nextRuntime = createRuntime(appContext, normalizedDirectory)
        runtime?.close()
        preferences.edit()
            .putString(MODEL_DIRECTORY_KEY, normalizedDirectory)
            .putBoolean(MODELS_CONFIGURED_KEY, true)
            .apply()
        runtime = nextRuntime
        return !wasPreviouslyConfigured
    }

    @Synchronized
    fun disableModels(context: Context) {
        val appContext = context.applicationContext
        SearchIndexWorkScheduler.forceStop(appContext)
        runtime?.close()
        val preferences = appContext.getSharedPreferences(
            PREFERENCES_NAME,
            Context.MODE_PRIVATE
        )
        preferences.edit()
            .putBoolean(MODELS_CONFIGURED_KEY, false)
            .apply()

        runtime = createRuntime(appContext, null)
    }

    private fun resolveModelDirectory(appContext: Context): String? {
        val preferences = appContext.getSharedPreferences(
            PREFERENCES_NAME,
            Context.MODE_PRIVATE
        )
        val candidate = preferences.getString(MODEL_DIRECTORY_KEY, null)
            ?: File(appContext.filesDir, DEFAULT_MODEL_DIRECTORY).absolutePath
        val normalized = File(candidate).absolutePath
        return normalized.takeIf(::hasModelFiles)
    }

    private fun createRuntime(
        appContext: Context,
        modelDirectory: String?
    ): SearchIndexRuntime {
        PDFBoxResourceLoader.init(appContext)
        if (modelDirectory == null) {
            return SearchIndexRuntime(
                fileSearchIndexer = FileSearchIndexer(appContext, null, null),
                textEmbeddingIndexer = null,
                searchIndexManager = SearchIndexManager(appContext)
            )
        }

        val ortEnv = OrtEnvironment.getEnvironment()
        val options = OrtSession.SessionOptions().apply {
            setIntraOpNumThreads(1)
            setInterOpNumThreads(1)
            setExecutionMode(OrtSession.SessionOptions.ExecutionMode.SEQUENTIAL)
        }

        val visualSession = ortEnv.createSession(
            File(modelDirectory, VISION_MODEL_FILE).absolutePath,
            options
        )
        val textSession = try {
            ortEnv.createSession(
                File(modelDirectory, TEXT_MODEL_FILE).absolutePath,
                options
            )
        } catch (error: Exception) {
            visualSession.close()
            throw error
        }

        try {
            val dummyBuffer = FloatBuffer.allocate(1 * 3 * 224 * 224)
            val dummyTensor = OnnxTensor.createTensor(
                ortEnv,
                dummyBuffer,
                longArrayOf(1, 3, 224, 224)
            )
            try {
                visualSession.run(mapOf("pixel_values" to dummyTensor)).close()
            } finally {
                dummyTensor.close()
            }

            val tokenizer = AndroidTokenizer(
                File(modelDirectory, TOKENIZER_FILE).absolutePath
            )
            val fileSearchIndexer = FileSearchIndexer(
                context = appContext,
                ortEnv = ortEnv,
                visualSession = visualSession
            )
            return SearchIndexRuntime(
                fileSearchIndexer = fileSearchIndexer,
                textEmbeddingIndexer = TextEmbeddingIndexer(ortEnv, textSession, tokenizer),
                searchIndexManager = SearchIndexManager(appContext),
                visualSession = visualSession,
                textSession = textSession
            )
        } catch (error: Exception) {
            textSession.close()
            visualSession.close()
            throw error
        }
    }

    private fun hasModelFiles(directory: String): Boolean =
        listOf(TEXT_MODEL_FILE, VISION_MODEL_FILE, TOKENIZER_FILE).all { fileName ->
            val file = File(directory, fileName)
            file.isFile && file.length() > 0
        }
}