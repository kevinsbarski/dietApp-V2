import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Platform, StyleSheet, View } from 'react-native';

import { Button, Card, Field, Icon, ListRow, SectionHeader, TabScreen, Txt, toast, AnimatedNumber } from '@/components/ui';
import { baseGoal } from '@/domain/energy';
import { GoalBreakdown } from '@/features/profile/ProfileForm';
import { AI_MODELS, getApiKey, hasStoredKey, setApiKey } from '@/services/ai';
import { listItems } from '@/domain/body';
import { formatTime } from '@/domain/dates';
import { syncBodyFromHealth } from '@/services/bodySync';
import { isHealthSupported, requestHealthAccess } from '@/services/health';
import { pullActivityNow } from '@/hooks/useActivitySync';
import { useApp } from '@/store/app';
import { useColors } from '@/theme';

export default function ProfileScreen() {
  const c = useColors();
  const profile = useApp((s) => s.profile);
  const aiModel = useApp((s) => s.aiModel);
  const corrections = useApp((s) => s.corrections);
  const healthEnabled = useApp((s) => s.healthEnabled);
  const bodySync = useApp((s) => s.bodySync);
  const weightFromHealth = useApp((s) => s.weights[s.weights.length - 1]?.source === 'health');
  const [syncing, setSyncing] = useState(false);
  const entryCount = useApp((s) => s.entries.length);
  const savedCount = useApp((s) => s.savedMeals.length);
  const workoutCount = useApp((s) => s.workouts.length);
  const [keyState, setKeyState] = useState<'none' | 'stored' | 'env'>('none');
  const [notes, setNotes] = useState(profile.foodNotes);

  useFocusEffect(
    useCallback(() => {
      (async () => {
        if (await hasStoredKey()) setKeyState('stored');
        else setKeyState((await getApiKey()) ? 'env' : 'none');
      })();
    }, []),
  );

  const editKey = () => {
    const saveKey = async (value?: string) => {
      if (!value?.trim()) return;
      await setApiKey(value);
      setKeyState('stored');
      toast('API key saved to the Keychain', { icon: 'key.fill' });
    };
    if (Platform.OS === 'ios') {
      Alert.prompt('Anthropic API key', 'Stored in the iOS Keychain on this phone only.', [
        { text: 'Cancel', style: 'cancel' },
        ...(keyState === 'stored'
          ? [{ text: 'Remove', style: 'destructive' as const, onPress: async () => { await setApiKey(null); setKeyState((await getApiKey()) ? 'env' : 'none'); } }]
          : []),
        { text: 'Save', onPress: saveKey },
      ], 'secure-text');
    }
  };

  const syncBody = async (force = false) => {
    setSyncing(true);
    const r = await syncBodyFromHealth({ force });
    setSyncing(false);
    if (!r) return toast('Apple Health isn’t connected', { icon: 'info.circle', haptic: false });
    if (r.applied.length) toast(`Updated your ${listItems(r.applied)} from Apple Health`, { icon: 'heart.fill' });
    else toast('No body data found in Apple Health', { icon: 'info.circle', haptic: false });
  };

  const connectHealth = async () => {
    const ok = await requestHealthAccess();
    useApp.getState().setHealthEnabled(ok);
    if (!ok) return toast('Apple Health isn’t available', { icon: 'info.circle', haptic: false });
    await pullActivityNow();
    await syncBody(true);
  };

  const fromHealth = (field: 'heightCm' | 'age' | 'sex') => healthEnabled && profile.bodySource?.[field] === 'health';
  const bodySummary = (() => {
    if (!bodySync) return 'Not synced yet';
    const parts: string[] = [];
    if (bodySync.applied.length) parts.push(`${listItems(bodySync.applied)} from Health`);
    if (bodySync.kept.length) parts.push(`your own ${listItems(bodySync.kept)}`);
    if (bodySync.missing.length) parts.push(`no ${listItems(bodySync.missing)} in Health`);
    return `${parts.join(' · ')} · ${formatTime(bodySync.at)}`;
  })();

  const header = (
    <View style={styles.titleRow}>
      <Txt variant="title">{profile.name ? profile.name : 'Profile'}</Txt>
      <Button title="Edit" kind="secondary" small onPress={() => router.push('/profile-edit')} />
    </View>
  );

  return (
    <TabScreen header={header}>
      <View style={styles.goal}>
        <AnimatedNumber value={baseGoal(profile)} variant="display" />
        <Txt variant="sub" style={{ marginTop: -4 }}>
          kcal daily goal
        </Txt>
        <View style={{ marginTop: 10 }}>
          <GoalBreakdown p={profile} />
        </View>
      </View>

      <SectionHeader title="Body" />
      <Card>
        <ListRow title="Weight" subtitle={healthEnabled && weightFromHealth ? 'Apple Health' : undefined} icon="scalemass" right={<Txt variant="body" tabular>{profile.weightKg.toFixed(1)} kg</Txt>} chevron onPress={() => router.push('/weight')} />
        <ListRow title="Goal weight" right={<Txt variant="body" tabular>{profile.goalWeightKg.toFixed(1)} kg</Txt>} chevron onPress={() => router.push('/profile-edit')} />
        <ListRow title="Losing per week" right={<Txt variant="body" tabular>{profile.weeklyLossKg ? `${profile.weeklyLossKg} kg` : 'Maintain'}</Txt>} chevron onPress={() => router.push('/profile-edit')} />
        <ListRow
          title="Height · age · sex"
          subtitle={
            fromHealth('heightCm') && fromHealth('age') && fromHealth('sex')
              ? 'Apple Health'
              : fromHealth('heightCm') || fromHealth('age') || fromHealth('sex')
                ? 'Partly from Apple Health'
                : undefined
          }
          right={<Txt variant="body" tabular>{profile.heightCm} cm · {profile.age} · {profile.sex === 'male' ? 'M' : 'F'}</Txt>}
          chevron
          onPress={() => router.push('/profile-edit')}
        />
      </Card>

      <SectionHeader title="Targets" />
      <Card>
        <ListRow title="Protein" right={<Txt variant="body" tabular>{profile.proteinTarget} g</Txt>} chevron onPress={() => router.push('/profile-edit')} />
        <ListRow title="Steps" right={<Txt variant="body" tabular>{profile.stepGoal.toLocaleString()}</Txt>} chevron onPress={() => router.push('/profile-edit')} />
        <ListRow title="Active calories" right={<Txt variant="body" tabular>{profile.burnGoal} kcal</Txt>} chevron onPress={() => router.push('/profile-edit')} />
      </Card>

      <SectionHeader title="Apple Health" />
      <Card>
        <ListRow
          title={healthEnabled ? 'Connected' : isHealthSupported() ? 'Not connected' : 'Not available here'}
          subtitle={healthEnabled ? 'Steps, active calories, workouts, weight' : 'Without it, burn is estimated from iPhone steps'}
          icon="heart.fill"
          tone={healthEnabled ? 'activity' : 'neutral'}
          right={
            !healthEnabled && isHealthSupported() ? <Button title="Connect" small onPress={connectHealth} /> : undefined
          }
        />
        {healthEnabled && (
          <ListRow
            title="Body data"
            subtitle={bodySummary}
            numberOfLines={1}
            icon="figure.stand"
            tone="neutral"
            right={<Button title={syncing ? 'Syncing…' : 'Sync'} kind="secondary" small onPress={() => syncBody(false)} disabled={syncing} />}
          />
        )}
        {healthEnabled && bodySync && bodySync.kept.length > 0 && (
          <ListRow
            title="Use Apple Health values"
            subtitle={`Replace your own ${listItems(bodySync.kept)}`}
            icon="arrow.triangle.2.circlepath"
            tone="blue"
            onPress={() => syncBody(true)}
          />
        )}
      </Card>
      {healthEnabled && (
        <Txt variant="caption" style={styles.caption}>
          Health never says when access is denied — if numbers stay at 0, check Settings › Health › Data Access › myWay.
        </Txt>
      )}

      <SectionHeader title="AI estimates" />
      <Card>
        {AI_MODELS.map((m) => (
          <ListRow
            key={m.id}
            title={m.label}
            subtitle={m.detail}
            onPress={() => useApp.getState().setAiModel(m.id)}
            right={aiModel === m.id ? <Icon name="checkmark" size={17} color={c.blue} weight="semibold" /> : undefined}
          />
        ))}
        <ListRow
          title="Anthropic API key"
          subtitle={keyState === 'stored' ? 'Saved in Keychain' : keyState === 'env' ? 'From .env.local (dev build)' : 'Needed for AI estimates'}
          icon="key"
          tone={keyState === 'none' ? 'alert' : 'neutral'}
          chevron
          onPress={editKey}
        />
      </Card>

      <SectionHeader title="Food notes for the AI" />
      <Field
        value={notes}
        onChangeText={setNotes}
        onBlur={() => useApp.getState().setProfile({ foodNotes: notes })}
        multiline
        placeholder={'Facts about what you eat, e.g.\n“My bread is Angel light, 45 kcal a slice”\n“I cook with 1 tsp olive oil”'}
      />
      <Txt variant="caption" style={styles.caption}>
        Sent with every estimate, together with your saved meals’ values{corrections.length ? ` and ${corrections.length} learned ${corrections.length === 1 ? 'correction' : 'corrections'}` : ''}.
      </Txt>
      {corrections.length > 0 && (
        <Button
          title="Forget learned corrections"
          kind="plain"
          small
          onPress={() =>
            Alert.alert('Forget corrections?', 'The AI will stop using the values you fixed.', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Forget', style: 'destructive', onPress: () => useApp.getState().clearCorrections() },
            ])
          }
          style={{ alignSelf: 'flex-start' }}
        />
      )}

      <SectionHeader title="Your data" />
      <Card>
        <ListRow title="Logged foods" right={<Txt variant="body" tabular>{entryCount}</Txt>} />
        <ListRow title="Saved meals" right={<Txt variant="body" tabular>{savedCount}</Txt>} />
        <ListRow title="Workouts" right={<Txt variant="body" tabular>{workoutCount}</Txt>} />
      </Card>
      <Txt variant="caption" style={styles.caption}>
        Everything is stored on this phone.
      </Txt>
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  goal: { marginTop: 18 },
  caption: { marginTop: 8, paddingHorizontal: 4 },
});
