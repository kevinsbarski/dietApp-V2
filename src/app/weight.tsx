import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Backdrop, Button, Card, Icon, ListRow, NumberField, PressableScale, SectionHeader, SheetHeader, Txt } from '@/components/ui';
import { formatDayLabel } from '@/domain/dates';
import { syncBodyFromHealth } from '@/services/bodySync';
import { useApp } from '@/store/app';
import { useColors } from '@/theme';

export default function WeightScreen() {
  const c = useColors();
  const weights = useApp((s) => s.weights);
  const profile = useApp((s) => s.profile);
  const healthEnabled = useApp((s) => s.healthEnabled);
  const [kg, setKg] = useState(profile.weightKg);
  const [msg, setMsg] = useState<string | null>(null);
  const sorted = [...weights].sort((a, b) => b.at - a.at);
  const first = weights[0];
  const change = first ? profile.weightKg - first.kg : 0;
  const toGo = profile.weightKg - profile.goalWeightKg;

  const add = () => {
    useApp.getState().addWeight(kg, Date.now());
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setMsg(`Saved ${kg} kg — your goal now uses it.`);
  };

  const importHealth = async () => {
    const r = await syncBodyFromHealth();
    if (!r) return setMsg('Apple Health isn’t connected.');
    if (r.missing.includes('weight')) return setMsg('No weigh-ins found in Apple Health (or access is off).');
    setKg(useApp.getState().profile.weightKg);
    setMsg(r.importedWeights ? `Imported ${r.importedWeights} weigh-in${r.importedWeights === 1 ? '' : 's'} from Apple Health.` : 'Already up to date with Apple Health.');
  };

  return (
    <View style={styles.flex}>
      <Backdrop />
      <SheetHeader title="Weight" right={{ label: 'Done', onPress: () => router.back() }} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        <View style={styles.hero}>
          <View>
            <Txt variant="hero" tabular>
              {profile.weightKg.toFixed(1)}
            </Txt>
            <Txt variant="sub">kg now</Txt>
          </View>
          <View style={styles.heroRight}>
            <Txt variant="heading" tabular color={change <= 0 ? 'activity' : 'food'}>
              {first ? `${change > 0 ? '+' : change < 0 ? '−' : ''}${Math.abs(change).toFixed(1)} kg` : '–'}
            </Txt>
            <Txt variant="caption">since {first ? formatDayLabel(first.at) : 'start'}</Txt>
            <Txt variant="caption" tabular>
              {toGo > 0 ? `${toGo.toFixed(1)} kg to goal` : 'Goal reached'}
            </Txt>
          </View>
        </View>

        <Card padded style={styles.add}>
          <NumberField value={kg} digits={1} onChange={setKg} suffix="kg" containerStyle={styles.flex} accessibilityLabel="Weight in kg" />
          <Button title="Save" small onPress={add} disabled={kg < 30} />
        </Card>
        {healthEnabled && (
          <PressableScale onPress={importHealth} style={styles.link}>
            <Icon name="heart" size={14} color={c.blue} />
            <Txt variant="label" color="blue" style={{ fontWeight: '600' }}>
              Sync weigh-ins from Apple Health
            </Txt>
          </PressableScale>
        )}
        {msg && (
          <Txt variant="caption" center style={{ marginTop: 10 }}>
            {msg}
          </Txt>
        )}

        <SectionHeader title="History" />
        {sorted.length === 0 ? (
          <Txt variant="sub">No weigh-ins yet.</Txt>
        ) : (
          <Card animated>
            {sorted.slice(0, 30).map((w) => (
              <ListRow
                key={w.id}
                title={`${w.kg.toFixed(1)} kg`}
                subtitle={`${formatDayLabel(w.at)}${w.source === 'health' ? ' · Apple Health' : ''}`}
                right={
                  sorted.length > 1 ? (
                    <PressableScale onPress={() => useApp.getState().deleteWeight(w.id)} hitSlop={10} accessibilityLabel="Delete weigh-in">
                      <Icon name="xmark.circle" size={18} color={c.text3} />
                    </PressableScale>
                  ) : undefined
                }
              />
            ))}
          </Card>
        )}
        <Txt variant="caption" style={{ marginTop: 10, paddingHorizontal: 4 }}>
          Weigh yourself in the morning, same conditions. The newest weigh-in — typed here or from a scale that saves to Apple Health — sets your resting-energy calculation.
        </Txt>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingHorizontal: 20, paddingBottom: 40 },
  hero: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 8 },
  heroRight: { alignItems: 'flex-end', gap: 2 },
  add: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 20 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'center', marginTop: 14 },
});
