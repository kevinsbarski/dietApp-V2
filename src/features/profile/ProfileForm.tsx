import { StyleSheet, View } from 'react-native';

import { Card, Field, NumberField, SectionHeader, Segmented, Txt } from '@/components/ui';
import { ACTIVITY_FACTOR, baseGoal, bmr, dailyDeficit, maintenance } from '@/domain/energy';
import type { ActivityLevel, BodyField, Profile } from '@/domain/types';

type Props = {
  value: Profile;
  onChange: (p: Profile) => void;
  compact?: boolean;
  /** Newest weigh-in came from Apple Health. */
  weightFromHealth?: boolean;
};

const ACTIVITY_OPTIONS: { value: ActivityLevel; label: string; hint: string }[] = [
  { value: 'sedentary', label: 'Seated', hint: 'Mostly sitting — desk job, little walking' },
  { value: 'light', label: 'Some', hint: 'On your feet part of the day' },
  { value: 'active', label: 'A lot', hint: 'On your feet most of the day' },
  { value: 'very', label: 'Physical', hint: 'Physical job or very active' },
];

export function GoalBreakdown({ p }: { p: Profile }) {
  const resting = Math.round(bmr(p));
  const factor = ACTIVITY_FACTOR[p.activityLevel ?? 'sedentary'];
  const everyday = Math.round(maintenance(p));
  const deficit = Math.round(dailyDeficit(p));
  const goal = baseGoal(p);
  if (p.calorieMode === 'fixed') {
    return <Txt variant="caption">You set {goal.toLocaleString()} kcal yourself. Burned calories are shown separately and don’t change it.</Txt>;
  }
  const floored = goal > everyday - deficit;
  return (
    <Txt variant="caption">
      Resting {resting.toLocaleString()} (Mifflin–St Jeor) × {factor} everyday activity = {everyday.toLocaleString()}, − {deficit.toLocaleString()} for{' '}
      {p.weeklyLossKg} kg/week = {Math.round(everyday - deficit).toLocaleString()}
      {floored ? `, raised to the safe minimum ${goal.toLocaleString()}` : ''}. Burned calories are shown separately and don’t change it.
    </Txt>
  );
}

export function ProfileForm({ value: p, onChange, compact, weightFromHealth }: Props) {
  const set = (patch: Partial<Profile>) => onChange({ ...p, ...patch });
  // Typing over a Health value makes it yours: the next sync won't overwrite it.
  const setBody = (field: BodyField, patch: Partial<Profile>) =>
    onChange({ ...p, ...patch, bodySource: { ...p.bodySource, [field]: 'manual' } });
  const fromHealth = (field: BodyField) => p.bodySource?.[field] === 'health';
  const label = (text: string, health: boolean) => (health ? `${text} · Health` : text);
  const anyHealth = fromHealth('heightCm') || fromHealth('age') || fromHealth('sex') || weightFromHealth;
  return (
    <View>
      <SectionHeader title="About you" style={{ marginTop: compact ? 8 : 20 }} />
      <Card padded style={styles.card}>
        <Field label="Name" value={p.name} onChangeText={(name) => set({ name })} placeholder="Your first name" autoCapitalize="words" />
        <View>
          <Txt variant="label" style={styles.label}>
            {label('Sex (for the resting-energy formula)', fromHealth('sex'))}
          </Txt>
          <Segmented
            options={[
              { value: 'male', label: 'Male' },
              { value: 'female', label: 'Female' },
            ]}
            value={p.sex}
            onChange={(sex) => setBody('sex', { sex })}
          />
        </View>
        <View style={styles.row}>
          <NumberField label={label('Age', fromHealth('age'))} value={p.age} onChange={(age) => setBody('age', { age })} containerStyle={styles.flex} suffix="y" />
          <NumberField label={label('Height', fromHealth('heightCm'))} value={p.heightCm} onChange={(heightCm) => setBody('heightCm', { heightCm })} containerStyle={styles.flex} suffix="cm" />
        </View>
        <View style={styles.row}>
          <NumberField label={label('Weight', !!weightFromHealth)} value={p.weightKg} digits={1} onChange={(weightKg) => set({ weightKg })} containerStyle={styles.flex} suffix="kg" />
          <NumberField label="Goal weight" value={p.goalWeightKg} digits={1} onChange={(goalWeightKg) => set({ goalWeightKg })} containerStyle={styles.flex} suffix="kg" />
        </View>
        {anyHealth && (
          <Txt variant="caption" style={{ marginTop: -4 }}>
            Fields marked “Health” come from Apple Health and update on their own. Type over one to use your own value instead.
          </Txt>
        )}
      </Card>

      <SectionHeader title="Calorie goal" />
      <Card padded style={styles.card}>
        <Segmented
          options={[
            { value: 'smart', label: 'From my body' },
            { value: 'fixed', label: 'My own number' },
          ]}
          value={p.calorieMode}
          onChange={(calorieMode) => set({ calorieMode })}
        />
        {p.calorieMode === 'smart' ? (
          <View>
            <Txt variant="label" style={styles.label}>
              Lose per week
            </Txt>
            <Segmented
              options={[
                { value: '0', label: 'Keep' },
                { value: '0.25', label: '0.25 kg' },
                { value: '0.5', label: '0.5 kg' },
                { value: '0.75', label: '0.75 kg' },
                { value: '1', label: '1 kg' },
              ]}
              value={`${p.weeklyLossKg}`}
              onChange={(v) => set({ weeklyLossKg: parseFloat(v) })}
            />
          </View>
        ) : (
          <NumberField label="Daily goal" value={p.fixedGoal} onChange={(fixedGoal) => set({ fixedGoal })} suffix="kcal" />
        )}
        {p.calorieMode === 'smart' && (
          <View>
            <Txt variant="label" style={styles.label}>
              Everyday activity, not counting workouts
            </Txt>
            <Segmented
              options={ACTIVITY_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
              value={p.activityLevel ?? 'sedentary'}
              onChange={(activityLevel) => set({ activityLevel })}
            />
            <Txt variant="caption" style={styles.hint}>
              {ACTIVITY_OPTIONS.find((o) => o.value === (p.activityLevel ?? 'sedentary'))?.hint}
            </Txt>
          </View>
        )}
        <GoalBreakdown p={p} />
      </Card>

      <SectionHeader title="Daily targets" />
      <Card padded style={styles.card}>
        <View style={styles.row}>
          <NumberField label="Protein" value={p.proteinTarget} onChange={(proteinTarget) => set({ proteinTarget })} containerStyle={styles.flex} suffix="g" />
          <NumberField label="Steps" value={p.stepGoal} onChange={(stepGoal) => set({ stepGoal })} containerStyle={styles.flex} />
        </View>
        <NumberField label="Active calories goal" value={p.burnGoal} onChange={(burnGoal) => set({ burnGoal })} suffix="kcal" />
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { gap: 14 },
  row: { flexDirection: 'row', gap: 10 },
  label: { marginBottom: 6, marginLeft: 4 },
  hint: { marginTop: 6, marginLeft: 4 },
});
