import React, { useEffect, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import {
  ActivityIndicator,
  ActivityIndicatorProps,
} from 'react-native-paper';
import { useTheme } from '../../../theme';

const LoadingIndicator: React.FC<ActivityIndicatorProps> = props => {
  const theme = useTheme();
  const [fadeIn] = useState(new Animated.Value(0));
  useEffect(() => {
    Animated.timing(fadeIn, {
      toValue: 1,
      duration: 400,
      useNativeDriver: true,
    }).start();
  }, []);
  return (
    <View style={styles.loadingContainer}>
      <Animated.View style={{ opacity: fadeIn }}>
        <ActivityIndicator animating color={theme.selectionColor} {...props} />
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  loadingContainer: {
    flexDirection: 'column',
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
  },
});

export default LoadingIndicator;
