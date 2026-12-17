import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Backdrop, SheetHeader, toast } from '@/components/ui';
import type { Profile } from '@/domain/types';
import { ProfileForm } from '@/features/profile/ProfileForm';
import { useApp } from '@/store/app';

export default function ProfileEditScreen() {
  const insets = useSafeAreaInsets();
  const [profile, setProfile] = useState<Profile>(useApp.getState().profile);
  const weightFromHealth = useApp((s) => s.healthEnabled && s.weights[s.weights.length - 1]?.source === 'health');

  const save = () => {
    const store = useApp.getState();
    const weightChanged = Math.abs(profile.weightKg - store.profile.weightKg) >= 0.05;
    store.setProfile(profile);
    if (weightChanged) store.addWeight(profile.weightKg, Date.now());
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    router.back();
    toast('Profile saved', { haptic: false });
  };

  return (
    <View style={styles.flex}>
      <Backdrop />
      <SheetHeader title="Edit profile" left={{ label: 'Cancel', onPress: () => router.back() }} right={{ label: 'Save', onPress: save }} />
      <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 40 }]}>
        <ProfileForm value={profile} onChange={setProfile} compact weightFromHealth={weightFromHealth} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingHorizontal: 20 },
});
