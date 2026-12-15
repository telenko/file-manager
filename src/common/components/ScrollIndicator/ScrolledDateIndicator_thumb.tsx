import React, { forwardRef, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  useDerivedValue,
  withTiming,
  runOnJS,
  useAnimatedReaction,
  withDelay,
} from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { Icon } from 'react-native-paper';
import ReactNativeHapticFeedback from 'react-native-haptic-feedback';
import dayjs from 'dayjs';
import { ScrollIndicatorContextType } from './ScrollIndicatorProvider';
import { useTheme } from '../../../theme';

const hapticFallbackOptions = {
  enableVibrateFallback: true,
  ignoreAndroidSystemSettings: false,
};
const selectVibrate = () => {
  ReactNativeHapticFeedback.trigger('impactLight', hapticFallbackOptions);
};

const SCROLL_WAIT_TIME = 16;

export interface ScrolledDateIndicatorRef {
  setProgress: (progress: number) => void;
}

interface Props {
  onScroll?: (progress: number) => void; // викликається коли юзер тягне повзунок
  scrollIndicator: ScrollIndicatorContextType;
}

const HIT_SLOP_WIDTH = 30; // draggable area
const THUMB_EXPANDED_WIDTH = 30; // while dragging
const THUMB_HEIGHT = 48;
const DRAG_ACTIVATION_DISTANCE = 10;
const INDICATOR_WIDTH = 28;
const DATE_BUBBLE_WIDTH = 90;

export const ScrolledDateIndicator = forwardRef<
  ScrolledDateIndicatorRef,
  Props
>(({ onScroll, scrollIndicator }, ref) => {
  const theme = useTheme();
  const {
    dateMs: dateStartMs,
    clamped,
    isUserDragging,
    scrollY,
  } = scrollIndicator;
  const containerHeight = useSharedValue(1);
  const dragStartProgress = useSharedValue(0);

  const [timestamp, setTimestamp] = useState<number | null>(null);
  const timeBubbleText = useMemo(() => {
    if (!timestamp) return '';
    return dayjs(timestamp).format('MMM YYYY');
  }, [timestamp]);
  // === DATE CALCULATION ===
  useDerivedValue(() => {
    const timestamp = dateStartMs.value; // 👈 shared value
    if (!timestamp) {
      return;
    }
    runOnJS(setTimestamp)(timestamp);
    return timestamp;
  });
  // === GESTURE ===
  const panGesture = Gesture.Pan()
    .activeOffsetY([-DRAG_ACTIVATION_DISTANCE, DRAG_ACTIVATION_DISTANCE])
    .onStart(e => {
      const trackHeight = Math.max(containerHeight.value - THUMB_HEIGHT, 1);
      dragStartProgress.value = scrollY.value - e.translationY / trackHeight;
    })
    .onUpdate(e => {
      if (isUserDragging.value !== 1) {
        isUserDragging.value = 1;
      }
      const trackHeight = Math.max(containerHeight.value - THUMB_HEIGHT, 1);
      const progress = Math.max(
        0,
        Math.min(1, dragStartProgress.value + e.translationY / trackHeight),
      );
      scrollY.value = progress;
      clamped.value = progress;
    })
    .onEnd(() => {
      isUserDragging.value = withDelay(400, withTiming(0));
    });

  // === INDICATOR POSITION ===
  const indicatorStyle = useAnimatedStyle(() => {
    return {
      transform: [
        {
          translateY:
            scrollY.value * Math.max(containerHeight.value - THUMB_HEIGHT, 0),
        },
      ], // center on finger
      opacity: withTiming(isUserDragging.value === 1 ? 1 : 0.5, {
        duration: 180,
      }),
    };
  });

  const lastSent = useSharedValue(0);
  const whiteListClamped = [0, 1];
  const lastSentProgress = useSharedValue(0);

  useAnimatedReaction(
    () => clamped.value,
    clamped => {
      if (isUserDragging.value !== 1) {
        return;
      }

      const now = Date.now();

      if (
        (whiteListClamped.includes(clamped) &&
          clamped !== lastSentProgress.value) ||
        now - lastSent.value > SCROLL_WAIT_TIME
      ) {
        // ~30 FPS
        lastSent.value = now;
        lastSentProgress.value = clamped;
        // @ts-ignore
        runOnJS(onScroll)(clamped);
      }
    },
  );

  // === DATE BUBBLE ===
  const bubbleStyle = useAnimatedStyle(() => ({
    opacity: withTiming(
      isUserDragging.value === 1 && dateStartMs.value ? 1 : 0,
      {
        duration: 150,
      },
    ),
    transform: [
      {
        translateY:
          scrollY.value * Math.max(containerHeight.value - THUMB_HEIGHT, 0) +
          10,
      },
      {
        scale: withTiming(isUserDragging.value === 1 ? 1 : 0.8, {
          duration: 150,
        }),
      },
    ],
  }));

  useEffect(() => {
    if (timeBubbleText && isUserDragging.value === 1) {
      selectVibrate();
    }
  }, [timeBubbleText]);

  return (
    <View style={[{ position: 'absolute', top: 0, right: -10, bottom: 0 }]}>
      <Animated.View
        style={styles.container}
        onLayout={e => {
          containerHeight.value = e.nativeEvent.layout.height;
        }}>
        <Animated.View
          style={[
            styles.dateBubble,
            {
              borderRadius: theme.radii.large,
              backgroundColor: theme.indicatorBubbleColor,
            },
            bubbleStyle,
          ]}>
          <Animated.Text style={[styles.dateText, { color: theme.negativeColor }]}>
            {timeBubbleText}
          </Animated.Text>
        </Animated.View>

        <GestureDetector gesture={panGesture}>
          <Animated.View
            style={[
              styles.indicator,
              {
                borderRadius: theme.radii.pill,
                backgroundColor: theme.indicatorColor,
              },
              indicatorStyle,
            ]}>
            <Icon
              source="drag-vertical"
              size={25}
              color={theme.onImageColor}
            />
          </Animated.View>
        </GestureDetector>
      </Animated.View>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: HIT_SLOP_WIDTH,
    alignItems: 'flex-end', // 👈 keeps visual thumb on the edge
    justifyContent: 'flex-start',
  },
  indicator: {
    position: 'absolute',
    right: 10 + 2,
    height: THUMB_HEIGHT,
    width: THUMB_EXPANDED_WIDTH,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateBubble: {
    position: 'absolute',
    right: INDICATOR_WIDTH + 8,
    width: DATE_BUBBLE_WIDTH,
    paddingVertical: 6,
    marginRight: 10,
    alignItems: 'center',
  },
  dateText: {
    fontWeight: '600',
  },
});
