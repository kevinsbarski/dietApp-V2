import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Glass } from '@/components/Glass';
import { RouteMap } from '@/components/RouteMap';
import { Icon, PressableScale, Txt } from '@/components/ui';
import { WORKOUT_META } from '@/components/workoutMeta';
import { formatDuration, formatKm, formatPace, formatSpeed } from '@/domain/geo';
import { useNow } from '@/hooks/useNow';
import { Countdown } from '@/features/workout/Countdown';
import { HoldButton } from '@/features/workout/HoldButton';
import { WorkoutSummary } from '@/features/workout/WorkoutSummary';
import {
  activeSeconds,
  finishWorkout,
  GPS_TYPES,
  liveDistance,
  liveKcal,
  pauseWorkout,
  resumeWorkout,
  useTracker,
} from '@/services/tracker';
import { fonts } from '@/theme';

const NAVY = '#0B1020';
const TEAL = '#34C9A3';
const WHITE = '#FFFFFF';
const DIM = 'rgba(255,255,255,0.62)';

function Chip({ icon, value, unit, color = WHITE }: { icon: Parameters<typeof Icon>[0]['name']; value: string; unit: string; color?: string }) {
  return (
    <Glass radius={18} scheme="dark" style={styles.chip}>
      <View style={styles.chipInner}>
        <Icon name={icon} size={18} color={color} />
        <View>
          <Txt variant="heading" tabular color={WHITE}>
            {value}
          </Txt>
          <Txt variant="caption" color={DIM}>
            {unit}
          </Txt>
        </View>
      </View>
    </Glass>
  );
}

export default function LiveWorkoutScreen() {
  const insets = useSafeAreaInsets();
  const s = useTracker();
  const live = s.status === 'running' || s.status === 'paused';
  const now = useNow(live ? 1000 : null);

  if (s.status === 'finished' && s.finished) return <WorkoutSummary />;

  if (s.status === 'countdown') {
    return (
      <View style={[styles.flex, { backgroundColor: NAVY }]}>
        <StatusBar style="light" />
        <LinearGradient colors={['rgba(52,201,163,0.22)', 'rgba(11,16,32,0)']} style={styles.glow} pointerEvents="none" />
        <Countdown text={WHITE} accent={TEAL} dim={DIM} />
      </View>
    );
  }

  if (!live) {
    // Normally only seen for a moment while the screen slides away (after cancelling, saving or
    // discarding), so the way out appears only if it's still here.
    return (
      <View style={[styles.flex, { backgroundColor: NAVY, paddingTop: insets.top + 20, alignItems: 'center' }]}>
        <StatusBar style="light" />
        <Animated.View entering={FadeIn.delay(800).duration(200)}>
          <Pressable onPress={() => router.back()} style={{ marginTop: 20 }}>
            <Txt variant="bodyStrong" color={TEAL}>
              Close
            </Txt>
          </Pressable>
        </Animated.View>
      </View>
    );
  }

  const gps = GPS_TYPES.includes(s.type);
  const sec = activeSeconds(s, now);
  const distance = liveDistance(s);
  const kcal = Math.round(liveKcal(s, now));
  const paused = s.status === 'paused';

  return (
    <View style={[styles.flex, { backgroundColor: NAVY }]}>
      <StatusBar style="light" />
      {gps ? (
        <RouteMap points={s.points} live dark interactive style={[styles.map, { height: 300 + insets.top }]} />
      ) : (
        <LinearGradient colors={['rgba(52,201,163,0.22)', 'rgba(11,16,32,0)']} style={styles.glow} pointerEvents="none" />
      )}
      {gps && <LinearGradient colors={['rgba(11,16,32,0)', NAVY]} style={[styles.mapFade, { top: 200 + insets.top }]} pointerEvents="none" />}

      <View style={[styles.topBar, { top: insets.top + 6 }]}>
        <PressableScale onPress={() => router.back()} accessibilityLabel="Minimize" style={styles.minimize}>
          <Glass radius={20} scheme="dark" interactive style={styles.minimizeGlass}>
            <View style={styles.center}>
              <Icon name="chevron.down" size={16} color={WHITE} weight="semibold" />
            </View>
          </Glass>
        </PressableScale>
      </View>

      <View style={[styles.body, { paddingTop: gps ? 300 + insets.top - 40 : insets.top + 90 }]}>
        <Txt variant="label" color={DIM} style={styles.caps}>
          {WORKOUT_META[s.type].label.toUpperCase()}
          {paused ? ' · PAUSED' : ''}
        </Txt>
        <Txt style={[styles.timer, { opacity: paused ? 0.55 : 1 }]} tabular>
          {formatDuration(sec)}
        </Txt>

        <View style={styles.chips}>
          <Chip icon="flame" value={`${kcal}`} unit="kcal" />
          {gps ? (
            <Chip icon="point.topleft.down.to.point.bottomright.curvepath" value={formatKm(distance)} unit="km" color={TEAL} />
          ) : (
            <Chip icon="shoeprints.fill" value={s.liveSteps.toLocaleString()} unit="steps" color={TEAL} />
          )}
        </View>
        {gps && (
          <View style={styles.chips}>
            {s.type === 'cycle' ? (
              <Chip icon="speedometer" value={formatSpeed(distance, sec)} unit="km/h" />
            ) : (
              <Chip icon="timer" value={formatPace(distance, sec)} unit="avg pace /km" />
            )}
            <Chip icon="shoeprints.fill" value={s.liveSteps.toLocaleString()} unit="steps" />
          </View>
        )}
        {!!s.gpsError && (
          <Txt variant="caption" color={DIM} center style={styles.gpsNote}>
            {s.gpsError}
          </Txt>
        )}
        {gps && !s.gpsError && s.points.length === 0 && sec > 10 && (
          <Txt variant="caption" color={DIM} center style={styles.gpsNote}>
            Waiting for a GPS signal — your steps are counting meanwhile.
          </Txt>
        )}
      </View>

      <View style={[styles.controls, { paddingBottom: insets.bottom + 24 }]}>
        <PressableScale
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            if (paused) resumeWorkout();
            else pauseWorkout();
          }}
          accessibilityLabel={paused ? 'Resume' : 'Pause'}
        >
          <Glass radius={48} scheme="dark" interactive style={styles.primary}>
            <View style={styles.center}>
              <Icon name={paused ? 'play.fill' : 'pause.fill'} size={30} color={WHITE} />
              <Txt variant="label" color={WHITE} style={{ marginTop: 4 }}>
                {paused ? 'Resume' : 'Pause'}
              </Txt>
            </View>
          </Glass>
        </PressableScale>
        <View style={styles.endWrap}>
          <HoldButton size={76} color={TEAL} label="End workout" onComplete={() => finishWorkout()}>
            <View style={styles.endInner}>
              <Icon name="stop.fill" size={22} color={WHITE} />
              <Txt variant="caption" color={WHITE} style={{ marginTop: 2 }}>
                End
              </Txt>
            </View>
          </HoldButton>
          <Txt variant="caption" color={DIM} style={{ marginTop: 8 }}>
            Hold to end
          </Txt>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  map: { position: 'absolute', top: 0, left: 0, right: 0, borderRadius: 0 },
  mapFade: { position: 'absolute', left: 0, right: 0, height: 100 },
  glow: { position: 'absolute', top: 0, left: 0, right: 0, height: 420 },
  topBar: { position: 'absolute', left: 16, zIndex: 2 },
  minimize: {},
  minimizeGlass: { width: 40, height: 40 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, alignItems: 'center', paddingHorizontal: 20 },
  caps: { letterSpacing: 3, fontWeight: '600' },
  timer: { fontFamily: fonts.serif, fontSize: 96, lineHeight: 104, fontWeight: '700', color: WHITE, letterSpacing: -2, marginTop: 6 },
  chips: { flexDirection: 'row', gap: 12, marginTop: 16 },
  chip: { width: 156, height: 68 },
  chipInner: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16 },
  gpsNote: { marginTop: 14, maxWidth: 300 },
  controls: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'center', gap: 36, paddingHorizontal: 20 },
  primary: { width: 96, height: 96 },
  endWrap: { alignItems: 'center', marginTop: 10 },
  endInner: { width: 64, height: 64, borderRadius: 32, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.5)', alignItems: 'center', justifyContent: 'center' },
});
