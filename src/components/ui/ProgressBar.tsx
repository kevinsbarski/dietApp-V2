import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { EASE_IN_OUT, useColors } from '@/theme';

/** Thin bar. The fill is absolute and childless, so animating its width is cheap and keeps the radius. */
export function ProgressBar({ progress, color, height = 6 }: { progress: number; color: string; height?: number }) {
  const c = useColors();
  const reduced = useReducedMotion();
  const [width, setWidth] = useState(0);
  const clamped = Math.max(0, Math.min(1, progress));
  const fill = useSharedValue(clamped);
  useEffect(() => {
    fill.set(withTiming(clamped, { duration: reduced ? 0 : 380, easing: EASE_IN_OUT }));
  }, [clamped, reduced, fill]);
  const style = useAnimatedStyle(() => ({ width: Math.max(height, width * fill.get()) }));
  return (
    <View
      style={[styles.track, { height, borderRadius: height / 2, backgroundColor: c.track }]}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
    >
      {width > 0 && clamped > 0 && (
        <Animated.View style={[styles.fill, { height, borderRadius: height / 2, backgroundColor: color }, style]} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { overflow: 'hidden', width: '100%' },
  fill: { position: 'absolute', left: 0, top: 0 },
});
