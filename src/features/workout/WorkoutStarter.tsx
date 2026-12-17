import { router, useNavigation } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { GlassSurface, Icon, SectionHeader, Txt } from '@/components/ui';
import { WORKOUT_META } from '@/components/workoutMeta';
import type { WorkoutType } from '@/domain/types';
import { startWorkout, useTracker } from '@/services/tracker';
import { useColors } from '@/theme';

const QUICK: WorkoutType[] = ['walk', 'run', 'strength', 'cycle'];

/** Four round outlined buttons with teal icons (r2 Activity hero). */
export function StartButtons({ onStart }: { onStart: (t: WorkoutType) => void }) {
  const c = useColors();
  return (
    <View style={styles.buttons}>
      {QUICK.map((t) => (
        <Pressable
          key={t}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            onStart(t);
          }}
          style={styles.btnWrap}
          accessibilityRole="button"
          accessibilityLabel={`Start ${WORKOUT_META[t].label}`}
        >
          <GlassSurface radius={32} interactive style={styles.round}>
            <View style={styles.roundInner}>
              <Icon name={WORKOUT_META[t].icon} size={26} color={c.activity} />
            </View>
          </GlassSurface>
          <Txt variant="label" color="text">
            {WORKOUT_META[t].label}
          </Txt>
        </Pressable>
      ))}
    </View>
  );
}

export async function beginWorkout(type: WorkoutType) {
  const status = useTracker.getState().status;
  if (status === 'countdown' || status === 'running' || status === 'paused') {
    router.push('/workout/live');
    return;
  }
  // Sets the countdown synchronously, so the live screen opens straight onto it.
  const started = startWorkout(type);
  router.push('/workout/live');
  await started;
}

/** Workout half of the Log sheet. */
export function WorkoutStarter() {
  const c = useColors();
  const navigation = useNavigation();
  const status = useTracker((s) => s.status);
  const live = status === 'countdown' || status === 'running' || status === 'paused';

  const start = (t: WorkoutType) => {
    navigation.getParent()?.goBack();
    setTimeout(() => beginWorkout(t), 350);
  };

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <SectionHeader title={live ? 'Workout in progress' : 'Start a workout'} style={{ marginTop: 12 }} />
      {live ? (
        <Pressable
          onPress={() => {
            navigation.getParent()?.goBack();
            setTimeout(() => router.push('/workout/live'), 350);
          }}
        >
          <GlassSurface radius={24} interactive style={styles.row}>
            <Icon name="record.circle" size={20} color={c.activity} />
            <Txt variant="bodyStrong" style={{ flex: 1 }}>
              Open the live workout
            </Txt>
            <Icon name="chevron.right" size={13} color={c.text3} weight="semibold" />
          </GlassSurface>
        </Pressable>
      ) : (
        <StartButtons onStart={start} />
      )}
      <Txt variant="caption" style={styles.caption}>
        Walk, Run and Cycle map your route with GPS — keep the phone in your pocket, it keeps recording when locked.
      </Txt>

      <SectionHeader title="Already done it?" />
      <Pressable onPress={() => router.push('/log/workout')} accessibilityRole="button">
        <GlassSurface radius={24} interactive style={styles.row}>
          <Icon name="square.and.pencil" size={18} color={c.text} />
          <View style={{ flex: 1 }}>
            <Txt variant="bodyStrong">Log a past workout</Txt>
            <Txt variant="sub">Type and duration, or a photo of the machine display</Txt>
          </View>
          <Icon name="chevron.right" size={13} color={c.text3} weight="semibold" />
        </GlassSurface>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingBottom: 40 },
  buttons: { flexDirection: 'row', justifyContent: 'space-between' },
  btnWrap: { alignItems: 'center', gap: 8, width: 72 },
  round: { width: 64, height: 64 },
  roundInner: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  caption: { marginTop: 14, paddingHorizontal: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
});
