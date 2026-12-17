import { StyleSheet, View } from 'react-native';

import { Bars, Card, ListRow, SectionHeader, Txt, AnimatedNumber } from '@/components/ui';
import { DAY_LETTERS, formatShortDate, isSameDay } from '@/domain/dates';
import { KCAL_PER_KG, maintenance } from '@/domain/energy';
import { useWeek } from '@/hooks/useDay';
import { useApp } from '@/store/app';
import { useColors } from '@/theme';
import { useToday } from '@/store/clock';

function signedKg(kg: number): string {
  const v = Math.abs(kg) < 0.005 ? 0 : kg;
  return `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(2)} kg`;
}

export function WeekView({ weekStart, onOpenDay }: { weekStart: Date; onOpenDay: (d: Date) => void }) {
  const c = useColors();
  const week = useWeek(weekStart);
  const today = useToday();
  const profile = useApp((s) => s.profile);
  const everyday = Math.round(maintenance(profile));
  const losing = week.kgChange < 0;

  return (
    <View>
      <View style={styles.hero}>
        <View style={styles.heroCol}>
          <AnimatedNumber value={week.eatenTotal} />
          <Txt variant="sub">kcal eaten this week</Txt>
        </View>
        <View style={[styles.heroCol, styles.heroRight]}>
          <Txt variant="serif" tabular color={week.countedDays === 0 ? 'text3' : losing ? 'activity' : 'food'}>
            {week.countedDays === 0 ? '–' : signedKg(week.kgChange)}
          </Txt>
          <Txt variant="sub">estimated weight change</Txt>
        </View>
      </View>

      <View style={styles.statsRow}>
        <Stat label="Budget so far" value={Math.round(week.budgetTotal).toLocaleString()} />
        <Stat label="Daily average" value={week.loggedDays ? Math.round(week.avgEaten).toLocaleString() : '–'} />
        <Stat label="Days logged" value={`${week.loggedDays}/7`} />
      </View>
      <View style={styles.burnedRow}>
        <View style={[styles.burnDot, { backgroundColor: c.activity }]} />
        <Txt variant="sub" tabular style={{ flex: 1 }}>
          {week.steps.total.toLocaleString()} steps this week · {week.steps.dailyAverage.toLocaleString()} a day on average
        </Txt>
      </View>
      <View style={styles.burnedRow}>
        <View style={[styles.burnDot, { backgroundColor: c.activity }]} />
        <Txt variant="sub" tabular style={{ flex: 1 }}>
          {Math.round(week.burnedTotal).toLocaleString()} kcal burned this week — for information, not counted in the budget or the weight estimate.
        </Txt>
      </View>

      <SectionHeader title="Calories eaten" />
      <Card padded>
        <Bars
          color={c.food}
          softColor={c.foodSoft}
          bars={week.days.map((d, i) => ({
            key: d.key,
            label: DAY_LETTERS[i],
            value: d.eaten,
            target: d.future ? undefined : d.budget,
            highlight: isSameDay(d.date, today),
            muted: !d.logged && d.complete,
          }))}
          onPressBar={(key) => {
            const d = week.days.find((x) => x.key === key);
            if (d && !d.future) onOpenDay(d.date);
          }}
          showValueOn="all"
        />
        <Txt variant="caption" style={styles.legend}>
          Grey line = your daily goal. Tap a day to open it.
        </Txt>
      </Card>

      <SectionHeader title="What it means for your weight" />
      <Card>
        <ListRow
          title="Calorie deficit"
          subtitle={`${week.countedDays} completed ${week.countedDays === 1 ? 'day' : 'days'} counted`}
          right={
            <Txt variant="bodyStrong" tabular color={week.deficitTotal >= 0 ? 'activity' : 'food'}>
              {week.countedDays ? `${week.deficitTotal >= 0 ? '' : '+'}${Math.round(Math.abs(week.deficitTotal)).toLocaleString()} kcal` : '–'}
            </Txt>
          }
        />
        <ListRow
          title={losing || week.countedDays === 0 ? 'Fat lost' : 'Fat gained'}
          subtitle={`Deficit ÷ ${KCAL_PER_KG.toLocaleString()} kcal per kg`}
          right={
            <Txt variant="bodyStrong" tabular>
              {week.countedDays ? `${Math.abs(week.kgChange).toFixed(2)} kg` : '–'}
            </Txt>
          }
        />
        <ListRow
          title="Monthly pace"
          subtitle={week.countedDays >= 3 ? 'If every day went like these' : 'Shown after 3 logged days'}
          right={
            <Txt variant="bodyStrong" tabular>
              {week.countedDays >= 3 ? `${signedKg(week.monthlyPaceKg)} / mo` : '–'}
            </Txt>
          }
        />
      </Card>
      <Txt variant="caption" style={styles.explain}>
        Each finished day you logged counts as your everyday expenditure ({everyday.toLocaleString()} kcal: resting × everyday activity) − what you ate. Burned calories from steps and workouts aren’t added.
        {week.unloggedPastDays > 0
          ? ` ${week.unloggedPastDays} ${week.unloggedPastDays === 1 ? 'day has' : 'days have'} nothing logged and ${week.unloggedPastDays === 1 ? "isn't" : "aren't"} counted.`
          : ''}{' '}
        Today is added once it’s over. Water weight moves the scale day to day; this is the fat trend.
      </Txt>

      <SectionHeader title="Days" />
      <Card>
        {week.days
          .filter((d) => !d.future)
          .map((d) => {
            const diff = d.logged ? d.eaten - d.budget : null;
            return (
              <ListRow
                key={d.key}
                title={formatShortDate(d.date)}
                subtitle={
                  d.logged
                    ? `${Math.round(d.eaten).toLocaleString()} eaten · ${Math.round(d.active).toLocaleString()} burned`
                    : 'Nothing logged'
                }
                right={
                  diff == null ? undefined : (
                    <Txt variant="bodyStrong" tabular color={diff > 0 ? 'alert' : 'activity'}>
                      {diff > 0 ? `+${Math.round(diff).toLocaleString()}` : `−${Math.round(-diff).toLocaleString()}`}
                    </Txt>
                  )
                }
                chevron
                onPress={() => onOpenDay(d.date)}
              />
            );
          })}
      </Card>
      <Txt variant="caption" style={styles.explain}>
        Numbers on the right are against your daily goal: − under, + over.
      </Txt>
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Txt variant="heading" tabular>
        {value}
      </Txt>
      <Txt variant="caption">{label}</Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 22, gap: 12 },
  heroCol: { gap: 2, flexShrink: 1 },
  heroRight: { alignItems: 'flex-end' },
  statsRow: { flexDirection: 'row', marginTop: 20, gap: 8 },
  burnedRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 14, paddingRight: 8 },
  burnDot: { width: 8, height: 8, borderRadius: 4, marginTop: 6 },
  stat: { flex: 1, gap: 2 },
  legend: { marginTop: 12 },
  explain: { marginTop: 10, paddingHorizontal: 4 },
});
