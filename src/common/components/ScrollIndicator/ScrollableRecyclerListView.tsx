import React, {
  forwardRef,
  useCallback,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
} from 'react';
import Animated, {
  runOnJS,
  useAnimatedScrollHandler,
} from 'react-native-reanimated';
import { RecyclerListView } from 'recyclerlistview';
import { ScrollIndicatorContextType } from './ScrollIndicatorProvider';
import { View } from 'react-native';
import { ScrolledDateIndicator } from './ScrolledDateIndicator_thumb';
import { getTimestampAtOffset } from './scrollIndicatorUtils';

const AnimatedRecyclerListView =
  Animated.createAnimatedComponent(RecyclerListView);

export type ScrollableRecyclerListViewRef = {
  forceRerender: () => void;
  scrollToOffset: RecyclerListView<any, any>['scrollToOffset'];
  scrollToIndex: RecyclerListView<any, any>['scrollToIndex'];
};

export const ScrollableRecyclerListView = forwardRef<
  ScrollableRecyclerListViewRef,
  React.ComponentProps<typeof RecyclerListView> & {
    timestamps: (number | undefined)[];
    minIndicatorFactor?: number;
    scrollKey?: string;
    scrollIndicator: ScrollIndicatorContextType;
  }
>(
  (
    {
      timestamps,
      minIndicatorFactor = 3,
      scrollKey,
      scrollIndicator,
      ...props
    },
    forwardedRef,
  ) => {
    const ref = useRef<RecyclerListView<any, any>>(null);
    const [indicatorVisible, setIndicatorVisible] = React.useState(false);
    const scrollOffsetRef = useRef(0);
    const ignoreScrollResetRef = useRef(false);
    const {
      layoutHeight,
      contentHeight,
      scrollY,
      isUserDragging,
      clamped,
      dateMs,
    } = scrollIndicator;

    const maxVisibleRef = useRef(0);

    useImperativeHandle(
      forwardedRef,
      () => ({
        forceRerender: () => ref.current?.forceRerender(),
        scrollToOffset: (...args) => ref.current?.scrollToOffset(...args),
        scrollToIndex: (...args) => ref.current?.scrollToIndex(...args),
      }),
      [],
    );

    const saveScrollOffset = useCallback((offset: number) => {
      if (ignoreScrollResetRef.current && offset === 0) {
        return;
      }
      scrollOffsetRef.current = offset;
    }, []);

    const restoreScrollOffset = useCallback(() => {
      const offset = scrollOffsetRef.current;
      if (offset <= 0) {
        return;
      }

      ignoreScrollResetRef.current = true;
      ref.current?.scrollToOffset(0, offset, false);
      requestAnimationFrame(() => {
        ignoreScrollResetRef.current = false;
      });
    }, []);

    useLayoutEffect(() => {
      scrollOffsetRef.current = 0;
    }, [scrollKey]);

    const scrollHandler = useAnimatedScrollHandler({
      onScroll: e => {
        if (isUserDragging.value === 1) {
          return;
        }

        runOnJS(saveScrollOffset)(e.contentOffset.y);
        const maxScrollOffset = Math.max(
          e.contentSize.height - e.layoutMeasurement.height,
          0,
        );
        scrollY.value =
          maxScrollOffset > 0
            ? Math.min(e.contentOffset.y / maxScrollOffset, 1)
            : 0;
        clamped.value = scrollY.value;
        contentHeight.value = e.contentSize.height;
        layoutHeight.value = e.layoutMeasurement.height;
      },
    });

    const updateIndicatorVisibility = useCallback(
      (viewportHeight: number) => {
        const contentHeight = ref.current?.getContentDimension().height ?? 0;
        const shouldShow =
          viewportHeight > 0 &&
          contentHeight >= viewportHeight * minIndicatorFactor;
        setIndicatorVisible(current =>
          current === shouldShow ? current : shouldShow,
        );
      },
      [minIndicatorFactor],
    );

    useLayoutEffect(() => {
      requestAnimationFrame(() =>
        updateIndicatorVisibility(layoutHeight.value),
      );
    }, [layoutHeight, timestamps, updateIndicatorVisibility]);

    const scrollToOffsetPercentage = useCallback(
      (offsetPercentage: number) => {
        const list = ref.current;
        if (!list) {
          return;
        }

        const contentHeight = list.getContentDimension().height;
        const maxScrollOffset = Math.max(contentHeight - layoutHeight.value, 0);
        const progress = Math.max(0, Math.min(1, offsetPercentage));
        const offset = progress * maxScrollOffset;
        scrollOffsetRef.current = offset;

        dateMs.value =
          getTimestampAtOffset(
            timestamps,
            index => list.getLayout(index)?.y,
            offset,
          ) ?? 0;
        list.scrollToOffset(0, offset, false);
      },
      [dateMs, layoutHeight, timestamps],
    );

    const handleScrollViewLayout = useCallback(
      (e: any) => {
        const viewportHeight = e.nativeEvent.layout.height;
        layoutHeight.value = viewportHeight;
        // @ts-ignore
        props.scrollViewProps?.onLayout?.(e);
        updateIndicatorVisibility(viewportHeight);
        requestAnimationFrame(restoreScrollOffset);
      },
      [
        layoutHeight,
        props.scrollViewProps,
        restoreScrollOffset,
        updateIndicatorVisibility,
      ],
    );

    const handleContentSizeChange = useCallback(
      (_: any, h: number) => {
        contentHeight.value = h;
        // @ts-ignore
        props.scrollViewProps?.onContentSizeChange?.(_, h);
        updateIndicatorVisibility(layoutHeight.value);
        requestAnimationFrame(restoreScrollOffset);
      },
      [
        contentHeight,
        layoutHeight,
        props.scrollViewProps,
        restoreScrollOffset,
        updateIndicatorVisibility,
      ],
    );

    const handleVisibleIndicesChanged = useCallback(
      (indices: number[], ...rest: any[]) => {
        const visibleCount = indices.length;
        if (visibleCount > maxVisibleRef.current) {
          maxVisibleRef.current = visibleCount;
        }
        const stableVisibleCount = Math.max(visibleCount, maxVisibleRef.current);
        const totalCount = timestamps.length;
        const shouldShow = totalCount >= stableVisibleCount * minIndicatorFactor;
        setIndicatorVisible(current =>
          current === shouldShow ? current : shouldShow,
        );
        // @ts-ignore
        props.onVisibleIndicesChanged?.(indices, ...rest);
      },
      [minIndicatorFactor, timestamps.length, props.onVisibleIndicesChanged],
    );

    const scrollViewProps = useMemo(
      () => ({
        ...props.scrollViewProps,
        showsVerticalScrollIndicator: false,
        showsHorizontalScrollIndicator: false,
        onLayout: handleScrollViewLayout,
        onContentSizeChange: handleContentSizeChange,
      }),
      [
        handleContentSizeChange,
        handleScrollViewLayout,
        props.scrollViewProps,
      ],
    );

    return (
      <View style={{ position: 'relative', flex: 1 }}>
        <AnimatedRecyclerListView
          {...props}
          onVisibleIndicesChanged={handleVisibleIndicesChanged}
          scrollViewProps={scrollViewProps}
          // @ts-ignore
          onScroll={scrollHandler}
          // @ts-ignore
          ref={ref}
          scrollEventThrottle={16}
        />
        {indicatorVisible ? (
          <ScrolledDateIndicator
            onScroll={scrollToOffsetPercentage}
            scrollIndicator={scrollIndicator}
          />
        ) : null}
      </View>
    );
  },
);
