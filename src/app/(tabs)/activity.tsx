import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, RefreshControl, StyleSheet, View } from 'react-native';

import { Bars, Card, Icon, ListRow, Rings, SectionHeader, TabScreen, Txt, AnimatedNumber } from '@/components/ui';
import { WORKOUT_META } from '@/components/workoutMeta';
import { DAY_LETTERS, formatRelative, formatTime, isSameDay, startOfWeek } from '@/domain/dates';
import { formatDistance, formatMinutes } from '@/domain/geo';
import { pullActivityNow } from '@/hooks/useActivitySync';
import { useDay, useWeek } from '@/hooks/useDay';
import { BurnSources } from '@/features/activity/BurnSources';
import { StepsSection } from '@/features/activity/StepsSection';
import { beginWorkout, StartButtons } from '@/features/workout/WorkoutStarter';
import { useActivity } from '@/store/activity';
import { useApp } from '@/store/app';
import { useColors } from '@/theme';
import { useToday } from '@/store/clock';

type RecentItem =
  | { kind: 'app'; id: string; at: number; title: string; sub: string; kcal: number; icon: (typeof WORKOUT_META)[keyof typeof WORKOUT_META]['icon'] }
  | { kind: 'health'; id: string; at: number; title: string; sub: string; kcal: number; icon: (typeof WORKOUT_META)[keyof typeof WORKOUT_META]['icon'] };

export default function ActivityScreen() {
  const c = useColors();
  const todayStart = useToday();
  const today = useDay(new Date(todayStart));
  const week = useWeek(startOfWeek(todayStart));
  const workouts = useApp((s) => s.workouts);
  const healthEnabled = useApp((s) => s.healthEnabled);
  const burnGoal = useApp((s) => s.profile.burnGoal);
  const healthWorkouts = useActivity((s) => s.healthWorkouts);
  const stepProgress = today.steps / Math.max(1, today.stepGoal);

  const recent = useMemo<RecentItem[]>(() => {
    const items: RecentItem[] = [
      ...workouts.map((w) => ({
        kind: 'app' as const,
        id: w.id,
        at: w.startedAt,
        title: w.name,
        sub: `${formatRelative(w.startedAt)} · ${w.distanceM ? formatDistance(w.distanceM) : formatMinutes(w.activeSec)}`,
        kcal: w.kcal,
        icon: WORKOUT_META[w.type].icon,
      })),
      ...healthWorkouts.map((w) => ({
        kind: 'health' as const,
        id: w.id,
        at: w.startedAt,
        title: w.name,
        sub: `${formatRelative(w.startedAt)} · Health${w.source && w.source !== 'Health' ? ` (${w.source})` : ''}`,
        kcal: w.kcal,
        icon: WORKOUT_META[w.type].icon,
      })),
    ];
    return items.sort((a, b) => b.at - a.at).slice(0, 12);
  }, [workouts, healthWorkouts]);

  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => {
    setRefreshing(true);
    await pullActivityNow().catch(() => {});
    setRefreshing(false);
  };

  // Spell out where today's figure comes from, so it can be checked against Health.
  const { burn } = today;
  const workoutsKcal = Math.round(burn.fromWorkouts).toLocaleString();
  const baseText =
    burn.baseSource === 'health'
      ? `${Math.round(burn.base).toLocaleString()} measured by your devices (Apple Health active energy)`
      : burn.baseSource === 'steps'
        ? `≈ ${Math.round(burn.base).toLocaleString()} from ${today.steps.toLocaleString()} steps`
        : burn.fromWorkouts >= 1
          ? `${workoutsKcal} from workouts — no Health or step data yet`
          : 'No activity yet today';
  const workoutText =
    burn.baseSource !== 'none' && burn.fromWorkouts >= 1
      ? ` + ${workoutsKcal} from workouts${burn.baseSource === 'health' ? ' they didn’t measure' : ''}`
      : '';
  const stepsFrom =
    today.stepsSource === 'health' ? ' Steps from Apple Health.' : today.stepsSource === 'pedometer' ? ' Steps from iPhone motion.' : '';
  const updated = today.lastRefresh ? ` Updated ${formatTime(today.lastRefresh)}.` : '';
  const source = `${baseText}${workoutText}.${stepsFrom}${updated} Burned calories are for information and don’t change your budget.`;

  return (
    <TabScreen
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
      header={
        <Txt variant="title" style={{ marginTop: 4 }}>
          Activity
        </Txt>
      }
    >
      <View style={styles.hero}>
        <View style={styles.heroLeft}>
          <AnimatedNumber value={today.active} variant="display" />
          <Txt variant="sub" style={{ marginTop: -4 }}>
            kcal burned so far today
          </Txt>
        </View>
        <Rings size={150} rings={[{ progress: stepProgress, color: c.activity, width: 12 }]}>
          <AnimatedNumber value={today.steps} variant="serif" />
          <Txt variant="caption" center>
            of {today.stepGoal.toLocaleString()}
            {'\n'}steps
          </Txt>
        </Rings>
      </View>
      <Pressable onPress={!healthEnabled ? () => router.navigate('/profile') : undefined}>
        <Txt variant="caption" style={styles.source}>
          {source}
        </Txt>
      </Pressable>

      <StepsSection />

      <BurnSources burn={burn} steps={today.steps} />

      <SectionHeader title="Start a workout" />
      <StartButtons onStart={beginWorkout} />
      <Pressable onPress={() => router.push('/log/workout')} style={styles.pastLink} hitSlop={8}>
        <Icon name="square.and.pencil" size={14} color={c.blue} />
        <Txt variant="label" color="blue" style={{ fontWeight: '600' }}>
          Log a past workout
        </Txt>
      </Pressable>

      <SectionHeader title="Calories burned this week" />
      <Card padded>
        <Bars
          color={c.activity}
          softColor={c.activitySoft}
          bars={week.days.map((d, i) => ({
            key: d.key,
            label: DAY_LETTERS[i],
            value: d.future ? 0 : d.active,
            highlight: isSameDay(d.date, todayStart),
          }))}
        />
        <View style={styles.weekFoot}>
          <Txt variant="caption">Total {Math.round(week.days.reduce((s, d) => s + (d.future ? 0 : d.active), 0)).toLocaleString()} kcal</Txt>
          <Txt variant="caption">Goal {burnGoal} / day</Txt>
        </View>
      </Card>

      <SectionHeader title="Recent" />
      {recent.length === 0 ? (
        <Txt variant="sub" style={{ paddingHorizontal: 4 }}>
          Workouts you record or log show up here{healthEnabled ? ', along with those from Apple Health' : ''}.
        </Txt>
      ) : (
        <Card animated>
          {recent.map((r) => (
            <ListRow
              key={`${r.kind}-${r.id}`}
              icon={r.icon}
              tone="activity"
              title={r.title}
              subtitle={r.sub}
              right={
                <Txt variant="bodyStrong" tabular>
                  {Math.round(r.kcal)} kcal
                </Txt>
              }
              chevron={r.kind === 'app'}
              onPress={r.kind === 'app' ? () => router.push({ pathname: '/workout/[id]', params: { id: r.id } }) : undefined}
            />
          ))}
        </Card>
      )}
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  hero: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 18 },
  heroLeft: { flexShrink: 1 },
  source: { marginTop: 14, paddingHorizontal: 4 },
  pastLink: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'center', marginTop: 18 },
  weekFoot: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 },
});
