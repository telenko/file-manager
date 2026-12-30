package com.telenko.filemanager.images

import android.graphics.PointF
import android.util.Log
import android.view.MotionEvent
import android.view.ViewGroup
import android.widget.FrameLayout
import com.davemorrissey.labs.subscaleview.ImageSource
import com.davemorrissey.labs.subscaleview.SubsamplingScaleImageView
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.bridge.WritableMap
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.annotations.ReactProp
import com.facebook.react.uimanager.events.RCTEventEmitter

class NativeZoomImageView(context: ThemedReactContext) : SubsamplingScaleImageView(context) {

    companion object {
        const val REACT_CLASS = "RNCSubsamplingScaleImageView"
        const val TAG = "NativeZoomDebug"
    }

    var reactMinScale = 0.5f
    var reactMaxScale = 5f
    var reactDoubleTapScale = 3f
    var minPanPointers = 1
    var panGesturesEnabled = true
    var doubleTapEnabled = true
    var baseScale: Float? = null
    var onZoomChange: ((Float) -> Unit)? = null
    var onPinchStart: (() -> Unit)? = null
    var onDoubleTap: ((Boolean) -> Unit)? = null
    var onResetAnimationEnd: (() -> Unit)? = null

    private var zoomActive = false
    private var activePointerCount = 0

    init {
        setOrientation(ORIENTATION_USE_EXIF)
        setMinimumScaleType(SCALE_TYPE_CENTER_INSIDE)
        setQuickScaleEnabled(true)
        setDoubleTapZoomScale(3f)

        setOnStateChangedListener(object : OnStateChangedListener {
            override fun onScaleChanged(newScale: Float, origin: Int) {
                val relativeScale = currentRelativeScale(newScale)
                onZoomChange?.invoke(relativeScale)

                val isDoubleTapOrigin = origin == ORIGIN_DOUBLE_TAP_ZOOM

                if (relativeScale > 1.05f) {
                    if (!zoomActive) {
                        zoomActive = true
                        if (isDoubleTapOrigin) {
                            onDoubleTap?.invoke(true)
                        }
                    }
                } else if (zoomActive) {
                    zoomActive = false
                    if (isDoubleTapOrigin) {
                        onDoubleTap?.invoke(false)
                    }
                    onResetAnimationEnd?.invoke()
                }
            }

            override fun onCenterChanged(newCenter: PointF, origin: Int) {
            }
        })

        setOnImageEventListener(object : OnImageEventListener {
            override fun onReady() {
                applyScaleLimits()
            }
            override fun onImageLoaded() = Unit
            override fun onPreviewLoadError(error: Exception) = Unit
            override fun onImageLoadError(error: Exception) = Unit
            override fun onTileLoadError(error: Exception) = Unit
            override fun onPreviewReleased() = Unit
        })
    }

    fun setImageUri(uri: String?) {
        if (uri.isNullOrBlank()) return
        zoomActive = false
        baseScale = null
        setImage(ImageSource.uri(uri))
    }

    fun applyScaleLimits() {
        val fittedScale = baseScale ?: minScale
        if (!fittedScale.isFinite() || fittedScale <= 0f) return

        baseScale = fittedScale
        val minimum = (fittedScale * reactMinScale).coerceAtLeast(0.01f)
        val maximum = (fittedScale * reactMaxScale).coerceAtLeast(minimum)
        setMinScale(minimum)
        setMaxScale(maximum)
        setDoubleTapZoomScale((fittedScale * reactDoubleTapScale).coerceIn(minimum, maximum))
        setScaleAndCenter(fittedScale, PointF(sWidth / 2f, sHeight / 2f))
    }

    fun resetScale() {
        val fittedScale = baseScale ?: minScale
        if (!isReady || !fittedScale.isFinite() || fittedScale <= 0f) {
            zoomActive = false
            return
        }
        val wasZoomed = zoomActive
        animateScaleAndCenter(fittedScale, PointF(sWidth / 2f, sHeight / 2f))
            ?.withDuration(220)
            ?.withEasing(EASE_OUT_QUAD)
            ?.withInterruptible(true)
            ?.start()
        if (!wasZoomed) {
            onZoomChange?.invoke(1f)
            onResetAnimationEnd?.invoke()
        }
    }

    fun zoomBy(scaleFactor: Float, focalX: Float, focalY: Float) {
        if (!isReady || !scaleFactor.isFinite() || scaleFactor <= 0f) {
            return
        }

        val targetScale = (scale * scaleFactor).coerceIn(minScale, maxScale)
        val focusX = focalX.coerceIn(0f, width.toFloat())
        val focusY = focalY.coerceIn(0f, height.toFloat())
        val sourceFocus = viewToSourceCoord(focusX, focusY) ?: return
        setScaleAndCenter(targetScale, sourceFocus)
    }
    
    override fun onSizeChanged(
        w: Int,
        h: Int,
        oldw: Int,
        oldh: Int
    ) {
        super.onSizeChanged(w, h, oldw, oldh)

        if (w == oldw && h == oldh) return
        if (w <= 0 || h <= 0) return

        post {
            if (!isReady) return@post

            // The previous fitted scale is no longer valid.
            baseScale = null

            // Recalculate the fit using the new view dimensions.
            applyScaleLimits()

            zoomActive = false
            onZoomChange?.invoke(1f)
            onResetAnimationEnd?.invoke()
        }
    }

    // Перевизначаємо головний перехоплювач подій дотику
    override fun onTouchEvent(event: MotionEvent): Boolean {
        val currentRelScale = currentRelativeScale()
        val actionStr = when (event.actionMasked) {
            MotionEvent.ACTION_DOWN -> "ACTION_DOWN"
            MotionEvent.ACTION_UP -> "ACTION_UP"
            MotionEvent.ACTION_MOVE -> "ACTION_MOVE"
            MotionEvent.ACTION_CANCEL -> "ACTION_CANCEL"
            MotionEvent.ACTION_POINTER_DOWN -> "ACTION_POINTER_DOWN"
            MotionEvent.ACTION_POINTER_UP -> "ACTION_POINTER_UP"
            else -> "OTHER(${event.actionMasked})"
        }


        when (event.actionMasked) {
            MotionEvent.ACTION_DOWN, MotionEvent.ACTION_POINTER_DOWN -> {
                activePointerCount = event.pointerCount
                val shouldDisallow = currentRelScale > 1.05f || activePointerCount >= 2
                parent?.requestDisallowInterceptTouchEvent(shouldDisallow)

                setPanEnabled(panGesturesEnabled && event.pointerCount >= minPanPointers)

                if (event.actionMasked == MotionEvent.ACTION_POINTER_DOWN && event.pointerCount >= 2) {
                    onPinchStart?.invoke()
                }
            }
            MotionEvent.ACTION_POINTER_UP -> {
                activePointerCount = event.pointerCount - 1
                setPanEnabled(panGesturesEnabled && event.pointerCount - 1 >= minPanPointers)
            }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                activePointerCount = 0
                parent?.requestDisallowInterceptTouchEvent(false)
                setPanEnabled(panGesturesEnabled)
            }
        }

        val result = super.onTouchEvent(event)
        // Логуємо також стан після виконання обробки бібліотекою, чи вона випадково не перезаписала наш запит
        return result
    }

    private fun currentRelativeScale(currentScale: Float = this.scale): Float {
        val fittedScale = baseScale ?: return 1f
        return if (fittedScale > 0f) currentScale / fittedScale else 1f
    }

    fun isZoomed(): Boolean = currentRelativeScale() > 1.05f

    fun hasMultiplePointers(): Boolean = activePointerCount >= 2
}

class NativeZoomImageContainer(context: ThemedReactContext) : FrameLayout(context) {
    val imageView = NativeZoomImageView(context)

    init {
        addView(
            imageView,
            LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT),
        )
    }

    override fun requestDisallowInterceptTouchEvent(disallowIntercept: Boolean) {
        if (imageView.isZoomed() || imageView.hasMultiplePointers()) {
            super.requestDisallowInterceptTouchEvent(disallowIntercept)
        }
    }
}

class SubsamplingScaleImageViewManager : SimpleViewManager<NativeZoomImageContainer>() {
    override fun getName(): String = NativeZoomImageView.REACT_CLASS

    override fun getCommandsMap(): MutableMap<String, Int> = mutableMapOf(
        COMMAND_ZOOM_BY to COMMAND_ZOOM_BY_ID,
        COMMAND_RESET_SCALE to COMMAND_RESET_SCALE_ID,
    )

    override fun receiveCommand(
        root: NativeZoomImageContainer,
        commandId: String,
        args: ReadableArray?,
    ) {
        when (commandId) {
            COMMAND_ZOOM_BY -> {
                requireNotNull(args) { "zoomBy command requires scale factor and focal coordinates" }
                require(args.size() >= 3) { "zoomBy command requires scale factor and focal coordinates" }
                root.imageView.zoomBy(
                    args.getDouble(0).toFloat(),
                    args.getDouble(1).toFloat() * root.resources.displayMetrics.density,
                    args.getDouble(2).toFloat() * root.resources.displayMetrics.density,
                )
            }
            COMMAND_RESET_SCALE -> {
                root.post {
                    root.imageView.resetScale()
                }
            }
        }
    }

    override fun createViewInstance(reactContext: ThemedReactContext): NativeZoomImageContainer {
        val container = NativeZoomImageContainer(reactContext)
        val view = container.imageView
        view.onZoomChange = { scale ->
            val event = Arguments.createMap().apply {
                putDouble("scale", scale.toDouble())
            }
            emitEvent(reactContext, container, "onZoomChange", event)
        }
        view.onPinchStart = { emitEvent(reactContext, container, "onPinchStart") }
        view.onDoubleTap = { zoomIn ->
            val event = Arguments.createMap().apply {
                putString("zoomType", if (zoomIn) "ZOOM_IN" else "ZOOM_OUT")
            }
            emitEvent(reactContext, container, "onDoubleTap", event)
        }
        view.onResetAnimationEnd = { emitEvent(reactContext, container, "onResetAnimationEnd") }
        return container
    }

    @ReactProp(name = "uri")
    fun setUri(view: NativeZoomImageContainer, uri: String?) = view.imageView.setImageUri(uri)

    @ReactProp(name = "minScale", defaultFloat = 0.5f)
    fun setMinScale(container: NativeZoomImageContainer, scale: Float) {
        val view = container.imageView
        view.reactMinScale = scale
        if (view.isReady) view.applyScaleLimits()
    }

    @ReactProp(name = "maxScale", defaultFloat = 5f)
    fun setMaxScale(container: NativeZoomImageContainer, scale: Float) {
        val view = container.imageView
        view.reactMaxScale = scale
        if (view.isReady) view.applyScaleLimits()
    }

    @ReactProp(name = "doubleTapScale", defaultFloat = 3f)
    fun setDoubleTapScale(container: NativeZoomImageContainer, scale: Float) {
        val view = container.imageView
        view.reactDoubleTapScale = scale
        if (view.isReady) view.applyScaleLimits()
    }

    @ReactProp(name = "minPanPointers", defaultInt = 1)
    fun setMinPanPointers(container: NativeZoomImageContainer, pointers: Int) {
        val view = container.imageView
        view.minPanPointers = pointers.coerceAtLeast(1)
    }

    @ReactProp(name = "isSingleTapEnabled", defaultBoolean = true)
    fun setIsSingleTapEnabled(container: NativeZoomImageContainer, enabled: Boolean) {
        val view = container.imageView
        view.isClickable = enabled
    }

    @ReactProp(name = "isDoubleTapEnabled", defaultBoolean = true)
    fun setIsDoubleTapEnabled(container: NativeZoomImageContainer, enabled: Boolean) {
        val view = container.imageView
        view.doubleTapEnabled = enabled
        if (!enabled) {
            view.setDoubleTapZoomScale(0f)
        }
    }

    @ReactProp(name = "isPanEnabled", defaultBoolean = true)
    fun setIsPanEnabled(container: NativeZoomImageContainer, enabled: Boolean) {
        val view = container.imageView
        view.panGesturesEnabled = enabled
        view.setPanEnabled(enabled)
    }

    @ReactProp(name = "resizeMode")
    fun setResizeMode(container: NativeZoomImageContainer, resizeMode: String?) {
        val view = container.imageView
        view.setMinimumScaleType(when (resizeMode) {
            "cover" -> SubsamplingScaleImageView.SCALE_TYPE_CENTER_CROP
            "center" -> SubsamplingScaleImageView.SCALE_TYPE_CUSTOM
            else -> SubsamplingScaleImageView.SCALE_TYPE_CENTER_INSIDE
        })
    }

    private fun emitEvent(
        context: ThemedReactContext,
        view: NativeZoomImageContainer,
        eventName: String,
        params: WritableMap? = null
    ) {
        @Suppress("DEPRECATION")
        context.getJSModule(RCTEventEmitter::class.java).receiveEvent(view.id, eventName, params)
    }

    override fun getExportedCustomDirectEventTypeConstants(): MutableMap<String, Any> = mutableMapOf(
        "onZoomChange" to mapOf("registrationName" to "onZoomChange"),
        "onPinchStart" to mapOf("registrationName" to "onPinchStart"),
        "onDoubleTap" to mapOf("registrationName" to "onDoubleTap"),
        "onResetAnimationEnd" to mapOf("registrationName" to "onResetAnimationEnd")
    )

    companion object {
        private const val COMMAND_ZOOM_BY = "zoomBy"
        private const val COMMAND_ZOOM_BY_ID = 1
        private const val COMMAND_RESET_SCALE = "resetScale"
        private const val COMMAND_RESET_SCALE_ID = 2
    }
}