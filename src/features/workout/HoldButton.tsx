import * as Haptics from 'expo-haptics';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedProps, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { EASE_OUT } from '@/theme';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/**
 * Hold to end: slow and deliberate while pressing (1.5 s linear fill), snappy on release
 * (200 ms ease-out) — so a pocket tap can never end a workout.
 */
export function HoldButton({
  size,
  color,
  onComplete,
  children,
  label,
}: {
  size: number;
  color: string;
  onComplete: () => void;
  children: ReactNode;
  label: string;
}) {
  const progress = useSharedValue(0);
  const pressed = useSharedValue(0);
  const r = size / 2 - 3;
  const circumference = 2 * Math.PI * r;

  const finish = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onComplete();
  };

  const ringProps = useAnimatedProps(() => ({ strokeDashoffset: circumference * (1 - progress.get()) }));
  const scaleStyle = useAnimatedStyle(() => ({ transform: [{ scale: 1 - pressed.get() * 0.04 }] }));

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint="Press and hold"
      onPressIn={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        pressed.set(withTiming(1, { duration: 120, easing: EASE_OUT }));
        progress.set(
          withTiming(1, { duration: 1500, easing: Easing.linear }, (done) => {
            if (done) scheduleOnRN(finish);
          }),
        );
      }}
      onPressOut={() => {
        pressed.set(withTiming(0, { duration: 160, easing: EASE_OUT }));
        if (progress.get() < 1) {
          cancelAnimation(progress);
          progress.set(withTiming(0, { duration: 200, easing: EASE_OUT }));
        }
      }}
    >
      <Animated.View style={[{ width: size, height: size }, scaleStyle]}>
        <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
          <AnimatedCircle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={color}
            strokeWidth={4}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${circumference} ${circumference}`}
            animatedProps={ringProps}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        </Svg>
        <View style={[StyleSheet.absoluteFill, styles.center]}>{children}</View>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
});
