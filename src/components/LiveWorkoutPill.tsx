import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';

import { formatDuration } from '@/domain/geo';
import { useNow } from '@/hooks/useNow';
import { activeSeconds, useTracker } from '@/services/tracker';
import { EASE_OUT, useColors } from '@/theme';
import { Glass } from './Glass';
import { Icon, PressableScale, Txt } from './ui';
import { WORKOUT_META } from './workoutMeta';

const ENTER = FadeInDown.duration(260).easing(EASE_OUT);
const EXIT = FadeOutDown.duration(200).easing(EASE_OUT);

/** Slim glass pill above the tab bar while a workout runs: "● Walk · 18:42 ›". */
export function LiveWorkoutPill() {
  const c = useColors();
  const status = useTracker((s) => s.status);
  const type = useTracker((s) => s.type);
  const startedAt = useTracker((s) => s.startedAt);
  const pauses = useTracker((s) => s.pauses);
  const live = status === 'running' || status === 'paused';
  const now = useNow(live ? 1000 : null);
  if (!live) return null;
  const sec = activeSeconds({ startedAt, pauses }, now);
  return (
    <Animated.View entering={ENTER} exiting={EXIT} style={styles.wrap}>
      <PressableScale onPress={() => router.push('/workout/live')} accessibilityLabel="Open live workout">
        <Glass radius={22} style={styles.pill}>
          <View style={styles.row}>
            <View style={[styles.dot, { backgroundColor: status === 'paused' ? c.text3 : c.activity }]} />
            <Txt variant="sub" style={{ fontWeight: '600' }}>
              {WORKOUT_META[type].label}
            </Txt>
            <Txt variant="sub" color="text2">
              ·
            </Txt>
            <Txt variant="sub" tabular style={{ fontWeight: '600' }}>
              {status === 'paused' ? 'Paused' : formatDuration(sec)}
            </Txt>
            <Icon name="chevron.right" size={12} color={c.text2} weight="semibold" />
          </View>
        </Glass>
      </PressableScale>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', marginBottom: 22 },
  pill: { height: 44 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 18, height: '100%' },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
