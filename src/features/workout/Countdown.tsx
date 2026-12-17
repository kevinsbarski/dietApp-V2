import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, FadeOut, Keyframe, useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';

import { Glass } from '@/components/Glass';
import { PressableScale, Txt } from '@/components/ui';
import { WORKOUT_META } from '@/components/workoutMeta';
import { useNow } from '@/hooks/useNow';
import { cancelCountdown, startNow, useTracker } from '@/services/tracker';
import { fonts } from '@/theme';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const SIZE = 220;
const STROKE = 6;
const R = SIZE / 2 - STROKE;
const CIRCUMFERENCE = 2 * Math.PI * R;

// Each number lands from slightly larger as it fades up — never from nothing.
const NUMBER_IN = new Keyframe({
  0: { opacity: 0, transform: [{ scale: 1.25 }] },
  100: { opacity: 1, transform: [{ scale: 1 }], easing: Easing.bezierFn(0.23, 1, 0.32, 1) },
}).duration(300);
const NUMBER_OUT = FadeOut.duration(150);

/** 3 · 2 · 1 before a workout starts, inside a ring that runs out. Tap the ring to start now. */
export function Countdown({ text, accent, dim }: { text: string; accent: string; dim: string }) {
  const insets = useSafeAreaInsets();
  const type = useTracker((s) => s.type);
  const endsAt = useTracker((s) => s.countdownEndsAt);
  const now = useNow(endsAt ? 100 : null);
  const n = endsAt ? Math.min(3, Math.max(1, Math.ceil((endsAt - now) / 1000))) : 3;
  const remaining = useSharedValue(1);

  // The ring empties at a constant rate over exactly the time left.
  useEffect(() => {
    if (!endsAt) return;
    remaining.set(withTiming(0, { duration: Math.max(0, endsAt - Date.now()), easing: Easing.linear }));
  }, [endsAt, remaining]);

  // A light tick as each number lands (the tap that started the countdown already gave the "3").
  useEffect(() => {
    if (n < 3) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, [n]);

  // Leaving because the workout started: a firmer "go".
  useEffect(
    () => () => {
      if (useTracker.getState().status === 'running') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    },
    [],
  );

  const ringProps = useAnimatedProps(() => ({ strokeDashoffset: CIRCUMFERENCE * (1 - remaining.get()) }));

  const cancel = () => {
    cancelCountdown();
    router.back();
  };

  return (
    <View style={[styles.flex, { paddingTop: insets.top + 90, paddingBottom: insets.bottom + 24 }]}>
      <Txt variant="label" color={dim} style={styles.caps}>
        {WORKOUT_META[type].label.toUpperCase()}
      </Txt>
      <Pressable
        onPress={startNow}
        accessibilityRole="button"
        accessibilityLabel={`Starting in ${n}`}
        accessibilityHint="Starts the workout now"
        style={styles.ring}
      >
        <Svg width={SIZE} height={SIZE} style={StyleSheet.absoluteFill}>
          <Circle cx={SIZE / 2} cy={SIZE / 2} r={R} stroke="rgba(255,255,255,0.12)" strokeWidth={STROKE} fill="none" />
          <AnimatedCircle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={R}
            stroke={accent}
            strokeWidth={STROKE}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${CIRCUMFERENCE} ${CIRCUMFERENCE}`}
            animatedProps={ringProps}
            transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
          />
        </Svg>
        <Animated.View key={n} entering={NUMBER_IN} exiting={NUMBER_OUT} style={[StyleSheet.absoluteFill, styles.center]}>
          <Txt style={[styles.number, { color: text }]} tabular>
            {n}
          </Txt>
        </Animated.View>
      </Pressable>
      <Txt variant="sub" color={dim}>
        Tap to start now
      </Txt>

      <View style={styles.flex} />
      <PressableScale onPress={cancel} accessibilityLabel="Cancel workout">
        <Glass radius={26} scheme="dark" interactive style={styles.cancel}>
          <View style={styles.center}>
            <Txt variant="bodyStrong" color={text}>
              Cancel
            </Txt>
          </View>
        </Glass>
      </PressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, alignItems: 'center' },
  caps: { letterSpacing: 3, fontWeight: '600' },
  ring: { width: SIZE, height: SIZE, marginTop: 28, marginBottom: 20 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  number: { fontFamily: fonts.serif, fontSize: 120, lineHeight: 132, fontWeight: '700', letterSpacing: -2 },
  cancel: { width: 160, height: 52 },
});
