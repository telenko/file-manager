import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleProp, ViewStyle } from 'react-native';
import { Icon } from 'react-native-paper';

export type MaterialLoaderProps = {
  /** Icon size in dp (passed to react-native-paper Icon) */
  size?: number;
  /** Icon color */
  color?: string;
  /**
   * Speed multiplier: `1` = default brisk spin (~650ms/rev),
   * `2` = twice as fast (~325ms/rev), `0.5` = half speed.
   */
  speed?: number;
  /** Optional style applied to the animated wrapper */
  style?: StyleProp<ViewStyle>;
};

const BASE_DURATION_MS = 650; // brisk default spin

export function MaterialLoader({
  size = 28,
  color,
  speed = 1.5,
  style,
}: MaterialLoaderProps) {
  const spinValue = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const safeSpeed = Math.max(0.05, speed);
    const duration = Math.round(BASE_DURATION_MS / safeSpeed);

    spinValue.setValue(0);

    const animation = Animated.loop(
      Animated.timing(spinValue, {
        toValue: 1,
        duration,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );

    animation.start();

    return () => {
      animation.stop();
    };
  }, [speed, spinValue]);

  const rotate = spinValue.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  return (
    <Animated.View
      style={[
        {
          width: size,
          height: size,
          alignItems: 'center',
          justifyContent: 'center',
          transform: [{ rotate }],
        },
        style,
      ]}
    >
      <Icon source="loading" size={size} color={color} />
    </Animated.View>
  );
}