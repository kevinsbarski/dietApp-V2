import { StyleSheet, View } from 'react-native';

import { Card, ListRow, SectionHeader, Txt } from '@/components/ui';
import { stepsOnlyKcal, type BurnBreakdown } from '@/domain/activity';
import { dayKey } from '@/domain/dates';
import { useActivity } from '@/store/activity';
import { useApp } from '@/store/app';
import { useToday } from '@/store/clock';

/**
 * Where today's burned figure comes from: what your iPhone / Watch measured, which other apps
 * also wrote calories into Health (and aren't counted), what myWay's workouts add, and the
 * walking-only number a step counter shows — so a difference between apps can be traced.
 */
export function BurnSources({ burn, steps }: { burn: BurnBreakdown; steps: number }) {
  const profile = useApp((s) => s.profile);
  const today = useToday();
  const sources = useActivity((s) => (s.todaySources?.day === dayKey(today) ? s.todaySources : null));
  const walkingOnly = Math.round(stepsOnlyKcal(steps, profile));
  const active = sources?.active ?? [];
  const devices = active.filter((r) => r.device);
  const others = active.filter((r) => !r.device);
  // With no Apple device source, every source is used (see services/health).
  const othersCounted = devices.length === 0;
  const healthAll = sources?.activeAllSources;

  return (
    <>
      <SectionHeader title="Where today’s calories come from" />
      <Card>
        {burn.baseSource === 'health' ? (
          <ListRow
            icon="heart.fill"
            tone="activity"
            title="Measured by your devices"
            subtitle="Active energy in Apple Health — movement beyond resting"
            right={<Txt variant="bodyStrong" tabular>{Math.round(burn.base)}</Txt>}
          />
        ) : (
          <ListRow
            icon="figure.walk"
            tone="activity"
            title="Estimated from your steps"
            subtitle={burn.baseSource === 'steps' ? 'No Health active energy for today' : 'No Health or step data yet'}
            right={<Txt variant="bodyStrong" tabular>{Math.round(burn.base)}</Txt>}
          />
        )}
        {/* Who recorded it, aligned under the row's title. */}
        {active.length > 0 && (
          <View style={styles.sources}>
            {devices.map((r) => (
              <View key={r.bundleId} style={styles.sourceRow}>
                <Txt variant="sub" numberOfLines={1} style={styles.sourceName}>
                  {r.name}
                </Txt>
                <Txt variant="sub" tabular>
                  {Math.round(r.value)}
                </Txt>
              </View>
            ))}
            {others.map((r) => (
              <View key={r.bundleId} style={styles.sourceRow}>
                <Txt variant="sub" numberOfLines={1} style={styles.sourceName}>
                  {r.name}
                  {othersCounted ? '' : ' — not counted'}
                </Txt>
                <Txt variant="sub" tabular style={!othersCounted && styles.struck}>
                  {Math.round(r.value)}
                </Txt>
              </View>
            ))}
          </View>
        )}
        {burn.fromWorkouts >= 1 && (
          <ListRow
            icon="dumbbell"
            tone="activity"
            title="Workouts logged here"
            subtitle={burn.baseSource === 'health' ? 'Only the part your devices didn’t already measure' : 'Beyond what their steps already cover'}
            right={<Txt variant="bodyStrong" tabular>+{Math.round(burn.fromWorkouts)}</Txt>}
          />
        )}
        <ListRow
          icon="shoeprints.fill"
          tone="neutral"
          title="Walking only, from steps"
          subtitle={`${steps.toLocaleString()} steps — roughly what a step counter shows`}
          right={<Txt variant="body" tabular color="text2">≈ {walkingOnly}</Txt>}
        />
      </Card>
      <Txt variant="caption" style={styles.caption}>
        {burn.baseSource === 'health'
          ? `Resting energy is never included.${
              others.length > 0 && !othersCounted
                ? ` ${others.map((r) => r.name).join(', ')} also ${others.length === 1 ? 'writes its' : 'write their'} own calorie estimates into Apple Health for activity your ${devices.length > 1 ? 'devices' : 'iPhone'} already measured, so the Health app’s Active Energy${healthAll != null ? ` (${Math.round(healthAll)})` : ''} counts part of it twice. myWay uses the device measurement only.`
                : ''
            }`
          : 'Connect Apple Health in Profile to use your iPhone and Watch’s measured active energy.'}
      </Txt>
    </>
  );
}

const styles = StyleSheet.create({
  caption: { marginTop: 8, paddingHorizontal: 4 },
  sources: { paddingLeft: 64, paddingRight: 16, paddingVertical: 10, gap: 6 },
  sourceRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  sourceName: { flex: 1 },
  struck: { textDecorationLine: 'line-through' },
});
