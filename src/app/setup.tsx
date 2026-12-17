import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Backdrop, Button, Card, Icon, Txt, GlassBar, TopFade } from '@/components/ui';
import { listItems, type BodySyncResult } from '@/domain/body';
import { baseGoal } from '@/domain/energy';
import type { Profile } from '@/domain/types';
import { ProfileForm } from '@/features/profile/ProfileForm';
import { syncBodyFromHealth } from '@/services/bodySync';
import { isHealthSupported, requestHealthAccess } from '@/services/health';
import { useApp } from '@/store/app';
import { fonts, useColors } from '@/theme';

/** Body fields Health may have just filled, copied from the store into the form being edited. */
function withHealthFields(local: Profile, synced: Profile): Profile {
  return {
    ...local,
    heightCm: synced.heightCm,
    age: synced.age,
    birthDate: synced.birthDate,
    sex: synced.sex,
    weightKg: synced.weightKg,
    bodySource: synced.bodySource,
  };
}

export default function SetupScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [profile, setProfile] = useState<Profile>(useApp.getState().profile);
  const healthEnabled = useApp((s) => s.healthEnabled);
  const weights = useApp((s) => s.weights);
  const [connecting, setConnecting] = useState(false);
  const [result, setResult] = useState<BodySyncResult | null>(null);
  const [failed, setFailed] = useState(false);
  const supported = isHealthSupported();
  const newestFromHealth = weights[weights.length - 1]?.source === 'health';

  const connect = async () => {
    setConnecting(true);
    setFailed(false);
    const ok = await requestHealthAccess();
    useApp.getState().setHealthEnabled(ok);
    if (!ok) {
      setFailed(true);
      setConnecting(false);
      return;
    }
    const r = await syncBodyFromHealth({ force: true });
    if (r) {
      setResult(r);
      setProfile((local) => withHealthFields(local, useApp.getState().profile));
      if (r.applied.length) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
    setConnecting(false);
  };

  const finish = () => {
    const store = useApp.getState();
    store.setProfile(profile);
    // Only log a weigh-in if the number was typed here — Health's own samples are already in the log.
    const newest = store.weights[store.weights.length - 1];
    if (!newest || Math.abs(newest.kg - profile.weightKg) >= 0.05) store.addWeight(profile.weightKg, Date.now());
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    store.completeOnboarding();
  };

  const healthCard = supported && (
    <Card padded style={styles.health}>
      <View style={styles.healthTop}>
        <Icon name="heart.fill" size={22} color={c.alert} />
        <View style={styles.flex}>
          <Txt variant="bodyStrong">{result ? 'Apple Health connected' : 'Fill this in from Apple Health'}</Txt>
          <Txt variant="sub">
            {result
              ? result.applied.length
                ? `Filled in your ${listItems(result.applied)}.`
                : 'Health didn’t share any body data.'
              : 'Weight, height, age and sex — plus steps, active calories and workouts for accurate burn numbers.'}
          </Txt>
        </View>
      </View>
      {result && result.missing.length > 0 && (
        <Txt variant="caption">
          {result.applied.length ? `No ${listItems(result.missing)} in Health — enter ${result.missing.length === 1 ? 'it' : 'them'} below.` : 'Enter your details below.'}{' '}
          If you turned access off, you can change it in Settings › Health › Data Access & Devices › myWay.
        </Txt>
      )}
      {failed && <Txt variant="caption">Apple Health isn’t available right now. Enter your details below.</Txt>}
      {!result && (
        <Button title="Connect Apple Health" icon="heart" onPress={connect} loading={connecting} small disabled={connecting} />
      )}
      {result && result.missing.length > 0 && !result.applied.length && (
        <Pressable onPress={() => Linking.openURL('x-apple-health://')} hitSlop={8}>
          <Txt variant="label" color="blue">
            Open the Health app
          </Txt>
        </Pressable>
      )}
    </Card>
  );

  return (
    <View style={styles.flex}>
      <Backdrop />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 120 }]}
      >
        <Txt style={styles.wordmark}>
          <Txt style={[styles.wordmark, { color: c.text }]}>my</Txt>
          <Txt style={[styles.wordmark, { color: c.blue }]}>Way</Txt>
        </Txt>
        <Txt variant="body" color="text2" style={{ marginTop: 8 }}>
          Your calorie goal is calculated from your body, not a generic 2,000.
          {supported ? ' Connect Apple Health and most of this fills itself in.' : ''}
        </Txt>

        {healthCard}

        <ProfileForm value={profile} onChange={setProfile} compact weightFromHealth={newestFromHealth && healthEnabled} />
      </ScrollView>
      <TopFade />
      <GlassBar absolute>
        <Txt variant="sub" center tabular>
          Your daily goal: <Txt variant="bodyStrong" tabular>{baseGoal(profile).toLocaleString()} kcal</Txt>
        </Txt>
        <Button title="Start" onPress={finish} disabled={profile.weightKg < 30 || profile.heightCm < 100 || profile.age < 13} />
      </GlassBar>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingHorizontal: 20 },
  wordmark: { fontFamily: fonts.serif, fontSize: 40, lineHeight: 50, fontWeight: '700', letterSpacing: -0.5 },
  health: { gap: 12, marginTop: 22 },
  healthTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 12, gap: 10, borderTopWidth: StyleSheet.hairlineWidth },
});
