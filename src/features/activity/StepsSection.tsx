import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { AnimatedNumber, Bars, Card, SectionHeader, Segmented, Txt } from '@/components/ui';
import { DAY_LETTERS, formatShortDate } from '@/domain/dates';
import { useStepRange, type StepRange } from '@/hooks/useDay';
import { useApp } from '@/store/app';
import { useToday } from '@/store/clock';
import { EASE_OUT, useColors } from '@/theme';

const SWAP = FadeIn.duration(200).easing(EASE_OUT);

const RANGES: { value: StepRange; label: string }[] = [
  { value: 'week', label: 'This week' },
  { value: 'lastWeek', label: 'Last week' },
  { value: 'month', label: '30 days' },
];

function sourceLabel(sources: Set<string>): string {
  if (sources.has('health') && sources.size === 1) return 'From Apple Health — iPhone and Watch merged the way the Health app does, so overlapping steps count once.';
  if (sources.has('pedometer') && sources.size === 1) return 'From the iPhone’s motion sensor (Apple Health isn’t sharing steps). It keeps about 7 days of history.';
  if (sources.size === 0) return 'No step data for this range yet.';
  return 'From Apple Health where available, otherwise the iPhone’s motion sensor.';
}

/** Steps for this week, last week or 30 days: total, daily average, best day and a bar per day. */
export function StepsSection() {
  const c = useColors();
  const today = useToday();
  const stepGoal = useApp((s) => s.profile.stepGoal);
  const [range, setRange] = useState<StepRange>('week');
  const { days, summary, sources } = useStepRange(range);
  const month = range === 'month';

  return (
    <View>
      <SectionHeader title="Steps" />
      <Segmented options={RANGES} value={range} onChange={setRange} />
      <Animated.View key={range} entering={SWAP}>
        <View style={styles.stats}>
          <View style={styles.stat}>
            <AnimatedNumber value={summary.total} variant="heading" />
            <Txt variant="caption">total</Txt>
          </View>
          <View style={styles.stat}>
            <AnimatedNumber value={summary.dailyAverage} variant="heading" />
            <Txt variant="caption">daily average</Txt>
          </View>
          <View style={styles.stat}>
            <Txt variant="heading" tabular>
              {summary.best ? summary.best.steps.toLocaleString() : '–'}
            </Txt>
            <Txt variant="caption" numberOfLines={1}>
              {summary.best ? `best · ${formatShortDate(days.find((d) => d.key === summary.best!.key)!.date)}` : 'best day'}
            </Txt>
          </View>
        </View>
        <Card padded>
          <Bars
            color={c.activity}
            softColor={c.activitySoft}
            barWidth={month ? 6 : 18}
            showValueOn={month ? 'none' : 'all'}
            bars={days.map((d, i) => ({
              key: d.key,
              label: month ? (i % 7 === 0 ? `${d.date.getDate()}` : '') : DAY_LETTERS[i],
              value: d.future ? 0 : d.steps,
              target: stepGoal,
              highlight: d.date.getTime() === today,
            }))}
          />
          <Txt variant="caption" style={styles.caption}>
            Grey line = your {stepGoal.toLocaleString()}-step goal. {sourceLabel(sources)}
          </Txt>
        </Card>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', gap: 8, marginTop: 16, marginBottom: 12, paddingHorizontal: 4 },
  stat: { flex: 1, gap: 2 },
  caption: { marginTop: 12 },
});
