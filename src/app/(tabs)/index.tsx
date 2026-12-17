import { useState } from 'react';
import { Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInLeft, FadeInRight, useReducedMotion } from 'react-native-reanimated';

import { Icon, Segmented, TabScreen, Txt } from '@/components/ui';
import { addDays, formatDayLabel, formatWeekRange, isSameDay, startOfWeek } from '@/domain/dates';
import { DayView } from '@/features/today/DayView';
import { pullActivityNow } from '@/hooks/useActivitySync';
import { WeekView } from '@/features/today/WeekView';
import { setViewDay, setViewMode, useViewDay } from '@/store/view';
import { EASE_OUT, fonts, useColors } from '@/theme';
import { useToday } from '@/store/clock';

// Day ↔ Week cross-fades; stepping days slides a few points in the direction you moved, so it
// reads as moving along time. Short and ease-out: you do this many times a day.
const MODE_IN = FadeIn.duration(200).easing(EASE_OUT);
const NEXT_IN = FadeInRight.duration(220).easing(EASE_OUT);
const PREV_IN = FadeInLeft.duration(220).easing(EASE_OUT);
const REDUCED_IN = FadeIn.duration(150);

function Wordmark() {
  const c = useColors();
  return (
    <Txt style={styles.wordmark}>
      <Txt style={[styles.wordmark, { color: c.text }]}>my</Txt>
      <Txt style={[styles.wordmark, { color: c.blue }]}>Way</Txt>
    </Txt>
  );
}

function Stepper({ label, onPrev, onNext, nextDisabled }: { label: string; onPrev: () => void; onNext: () => void; nextDisabled: boolean }) {
  const c = useColors();
  return (
    <View style={styles.stepper}>
      <Pressable hitSlop={10} onPress={onPrev} accessibilityLabel="Previous">
        <Icon name="chevron.left" size={15} color={c.text2} weight="semibold" />
      </Pressable>
      <Txt variant="sub" tabular style={styles.stepLabel}>
        {label}
      </Txt>
      <Pressable hitSlop={10} onPress={onNext} disabled={nextDisabled} accessibilityLabel="Next">
        <Icon name="chevron.right" size={15} color={nextDisabled ? c.track : c.text2} weight="semibold" />
      </Pressable>
    </View>
  );
}

export default function TodayScreen() {
  const day = useViewDay((s) => s.day);
  const mode = useViewDay((s) => s.mode);
  const date = new Date(day);
  const weekStart = startOfWeek(date);
  const today = useToday();
  const isToday = isSameDay(date, today);
  const isThisWeek = isSameDay(weekStart, startOfWeek(today));
  const reduced = useReducedMotion();
  const direction = useViewDay((s) => s.dir);
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => {
    setRefreshing(true);
    await pullActivityNow().catch(() => {});
    setRefreshing(false);
  };
  const entering = reduced ? REDUCED_IN : direction === 'next' ? NEXT_IN : direction === 'prev' ? PREV_IN : MODE_IN;

  const header = (
    <View>
      <View style={styles.top}>
        <Wordmark />
        {mode === 'day' ? (
          <Stepper
            label={formatDayLabel(date)}
            onPrev={() => setViewDay(addDays(date, -1))}
            onNext={() => setViewDay(addDays(date, 1))}
            nextDisabled={isToday}
          />
        ) : (
          <Stepper
            label={isThisWeek ? 'This week' : formatWeekRange(weekStart)}
            onPrev={() => setViewDay(addDays(date, -7))}
            onNext={() => {
              const next = addDays(date, 7);
              setViewDay(next.getTime() > today ? today : next);
            }}
            nextDisabled={isThisWeek}
          />
        )}
      </View>
      <Segmented
        style={styles.segment}
        options={[
          { value: 'day', label: 'Day' },
          { value: 'week', label: 'Week' },
        ]}
        value={mode}
        onChange={setViewMode}
      />
      {mode === 'day' && !isToday && (
        <Pressable onPress={() => setViewDay(Date.now())} style={styles.backToday} hitSlop={8}>
          <Txt variant="label" color="blue">
            Back to today
          </Txt>
        </Pressable>
      )}
    </View>
  );

  return (
    <TabScreen header={header} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}>
      <Animated.View key={`${mode}-${mode === 'day' ? day : weekStart.getTime()}`} entering={entering}>
        {mode === 'day' ? (
          <DayView date={date} />
        ) : (
          <WeekView
            weekStart={weekStart}
            onOpenDay={(d) => {
              setViewDay(d);
              setViewMode('day');
            }}
          />
        )}
      </Animated.View>
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 44 },
  wordmark: { fontFamily: fonts.serif, fontSize: 28, lineHeight: 36, fontWeight: '700', letterSpacing: -0.3 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepLabel: { minWidth: 92, textAlign: 'center', fontWeight: '500' },
  segment: { marginTop: 12 },
  backToday: { alignSelf: 'center', marginTop: 10 },
});
