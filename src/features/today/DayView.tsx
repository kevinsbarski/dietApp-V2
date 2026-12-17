import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AnimatedNumber, Card, ListRow, ProgressBar, Rings, SectionHeader, Txt } from '@/components/ui';
import { isSameDay } from '@/domain/dates';
import { useDay } from '@/hooks/useDay';
import { useColors } from '@/theme';
import { Timeline } from './Timeline';
import { useToday } from '@/store/clock';

function Dot({ color }: { color: string }) {
  return <View style={[styles.dot, { backgroundColor: color }]} />;
}

export function DayView({ date }: { date: Date }) {
  const c = useColors();
  const day = useDay(date);
  const over = day.left < 0;
  const isToday = isSameDay(date, useToday());

  return (
    <View>
      <View style={styles.hero}>
        <Rings
          size={252}
          gap={8}
          rings={[{ progress: day.goal > 0 ? day.eaten.kcal / day.goal : 0, color: over ? c.alert : c.food, width: 22 }]}
        >
          <AnimatedNumber value={Math.abs(day.left)} color={over ? c.alert : c.text} />
          <Txt variant="sub" style={{ marginTop: -2 }}>
            {over ? 'kcal over' : 'kcal left'}
          </Txt>
        </Rings>

        <View style={styles.legend}>
          <Dot color={c.food} />
          <Txt variant="sub" tabular color="text">
            {Math.round(day.eaten.kcal).toLocaleString()} eaten
          </Txt>
          <Txt variant="sub" color="text3">
            ·
          </Txt>
          <Txt variant="sub" tabular>
            Goal {day.goal.toLocaleString()}
          </Txt>
        </View>
      </View>

      <View style={styles.macro}>
        <View style={styles.macroRow}>
          <Txt variant="bodyStrong">Protein</Txt>
          <Txt variant="body" tabular>
            <Txt variant="bodyStrong" tabular>
              {Math.round(day.eaten.protein)}
            </Txt>
            <Txt variant="body" color="text2">
              {' '}
              / {day.proteinTarget} g
            </Txt>
          </Txt>
        </View>
        <ProgressBar progress={day.eaten.protein / Math.max(1, day.proteinTarget)} color={c.food} />
        <View style={styles.subMacros}>
          <Txt variant="caption" tabular>
            Carbs {Math.round(day.eaten.carbs)} g
          </Txt>
          <Txt variant="caption" tabular>
            Fat {Math.round(day.eaten.fat)} g
          </Txt>
          <Txt variant="caption" tabular>
            Steps {day.steps.toLocaleString()}
          </Txt>
        </View>
      </View>

      {/* Burned calories are their own figure — for information, never part of the budget above. */}
      <Card style={styles.burned}>
        <ListRow
          icon="flame"
          tone="activity"
          title="Calories burned"
          subtitle="Info only — not in your budget"
          right={<AnimatedNumber value={day.active} variant="heading" color={c.activity} />}
          chevron
          onPress={() => router.navigate('/activity')}
        />
      </Card>

      <SectionHeader title="Timeline" />
      <Timeline
        key={day.key}
        items={day.timeline}
        emptyLabel={isToday ? 'Nothing logged yet today' : 'Nothing logged this day'}
        onAdd={() => router.push('/log')}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', marginTop: 18 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 18, flexWrap: 'wrap', justifyContent: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  macro: { marginTop: 26, gap: 10, paddingHorizontal: 4 },
  macroRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  subMacros: { flexDirection: 'row', gap: 16 },
  burned: { marginTop: 22 },
});
