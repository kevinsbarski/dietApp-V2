import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedProps, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';

import { RouteMap } from '@/components/RouteMap';
import { Backdrop, Button, Field, Icon, Txt, toast, GlassBar, TopFade } from '@/components/ui';
import { WORKOUT_META } from '@/components/workoutMeta';
import { formatKm, formatMinutes, formatPace, formatSpeed } from '@/domain/geo';
import type { WorkoutType } from '@/domain/types';
import { discardWorkout, resetTracker, useTracker } from '@/services/tracker';
import { useApp } from '@/store/app';
import { EASE_OUT, useColors } from '@/theme';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export function defaultWorkoutName(type: WorkoutType, at: number): string {
  const h = new Date(at).getHours();
  const part = h < 5 ? 'Night' : h < 12 ? 'Morning' : h < 17 ? 'Afternoon' : h < 21 ? 'Evening' : 'Night';
  const label = WORKOUT_META[type].label;
  return `${part} ${type === 'strength' || type === 'hiit' || type === 'yoga' ? label : label.toLowerCase()}`;
}

/** The one place the app celebrates: a ring closing around a check. Rare, earned, under a second. */
function DoneRing({ color }: { color: string }) {
  const reduced = useReducedMotion();
  const size = 120;
  const r = size / 2 - 6;
  const circ = 2 * Math.PI * r;
  const p = useSharedValue(reduced ? 1 : 0);
  const check = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (reduced) return;
    p.set(withTiming(1, { duration: 700, easing: EASE_OUT }));
    check.set(withDelay(450, withSpring(1, { duration: 400, dampingRatio: 0.7 })));
  }, [reduced, p, check]);
  const ring = useAnimatedProps(() => ({ strokeDashoffset: circ * (1 - p.get()) }));
  const checkStyle = useAnimatedStyle(() => ({ opacity: check.get(), transform: [{ scale: 0.9 + 0.1 * check.get() }] }));
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={8}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${circ} ${circ}`}
          animatedProps={ring}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <Animated.View style={[StyleSheet.absoluteFill, styles.center, checkStyle]}>
        <Icon name="checkmark" size={46} color={color} weight="bold" />
      </Animated.View>
    </View>
  );
}

export function WorkoutSummary() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const f = useTracker((s) => s.finished);
  const weight = useApp((s) => s.profile.weightKg);
  const [name, setName] = useState(() => (f ? defaultWorkoutName(f.type, f.startedAt) : ''));
  const [saving, setSaving] = useState(false);
  if (!f) return null;

  const gps = f.points.length > 1;
  const showDistance = f.distanceM > 0;

  const save = async () => {
    setSaving(true);
    const w = await useApp.getState().addWorkout(
      {
        type: f.type,
        name: name.trim() || defaultWorkoutName(f.type, f.startedAt),
        startedAt: f.startedAt,
        endedAt: f.endedAt,
        activeSec: f.activeSec,
        distanceM: showDistance ? f.distanceM : undefined,
        estimatedM: f.estimatedM > 0 ? f.estimatedM : undefined,
        kcal: f.kcal,
        steps: f.steps || undefined,
        elevationGainM: f.elevationGainM || undefined,
        source: 'tracked',
        hasRoute: gps,
      },
      f.points,
    );
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    resetTracker();
    router.back();
    toast(`Saved ${w.name} · ${w.kcal} kcal`, { haptic: false });
  };

  const discard = () =>
    Alert.alert('Discard this workout?', 'It won’t be saved.', [
      { text: 'Keep', style: 'cancel' },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: async () => {
          await discardWorkout();
          router.back();
        },
      },
    ]);

  const stats: { value: string; unit: string }[] = [
    { value: `${f.kcal}`, unit: 'kcal' },
    { value: `${Math.round(f.activeSec / 60)}`, unit: 'min' },
    ...(showDistance ? [{ value: formatKm(f.distanceM), unit: 'km' }] : []),
    ...(showDistance && f.type !== 'cycle' ? [{ value: formatPace(f.distanceM, f.activeSec), unit: 'avg /km' }] : []),
    ...(showDistance && f.type === 'cycle' ? [{ value: formatSpeed(f.distanceM, f.activeSec), unit: 'km/h' }] : []),
  ];

  return (
    <View style={styles.flex}>
      <Backdrop />
      <StatusBar style="auto" />
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 140 }]} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        <View style={styles.center}>
          <DoneRing color={c.activity} />
          <Txt variant="title" center style={{ marginTop: 16 }}>
            {WORKOUT_META[f.type].label} · {formatMinutes(f.activeSec)}
          </Txt>
        </View>

        <View style={[styles.stats, { borderColor: c.hairline }]}>
          {stats.slice(0, 4).map((s, i) => (
            <View key={s.unit} style={[styles.stat, i > 0 && { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: c.hairline }]}>
              <Txt variant="serif" tabular>
                {s.value}
              </Txt>
              <Txt variant="caption">{s.unit}</Txt>
            </View>
          ))}
        </View>
        <View style={styles.subStats}>
          {f.steps > 0 && <Txt variant="sub" tabular>{f.steps.toLocaleString()} steps</Txt>}
          {f.elevationGainM > 0 && <Txt variant="sub" tabular>↑ {f.elevationGainM} m climb</Txt>}
        </View>

        {gps && <RouteMap points={f.points} style={styles.map} />}
        {f.estimatedM >= 50 && (
          <Txt variant="caption" style={styles.note}>
            GPS had no signal for part of this {f.type}, so {formatKm(f.estimatedM)} km of the distance comes from your steps{gps ? ' and isn’t drawn on the map' : ''}.
          </Txt>
        )}

        <Field label="Name" value={name} onChangeText={setName} containerStyle={{ marginTop: 20 }} returnKeyType="done" />
        <Txt variant="caption" style={styles.note}>
          Active calories, net of resting — {f.type === 'walk' || f.type === 'run' ? 'ACSM walking/running equations from your speed' : f.type === 'cycle' ? 'cycling METs from your speed' : 'METs for this activity'} and your {Math.round(weight)} kg. Shown in your burned calories for information — it doesn’t change your calorie budget.
        </Txt>
      </ScrollView>
      <TopFade />
      <GlassBar absolute style={{ gap: 4 }}>
        <Button title="Save workout" onPress={save} loading={saving} />
        <Button title="Discard" kind="plain" onPress={discard} small />
      </GlassBar>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  content: { paddingHorizontal: 20 },
  stats: { flexDirection: 'row', marginTop: 24 },
  stat: { flex: 1, alignItems: 'center', gap: 2, paddingVertical: 4 },
  subStats: { flexDirection: 'row', justifyContent: 'center', gap: 16, marginTop: 10 },
  map: { height: 220, marginTop: 22 },
  note: { marginTop: 10, paddingHorizontal: 4 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 12, gap: 4 },
});
