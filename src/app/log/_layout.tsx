import { Stack } from 'expo-router';
import { View } from 'react-native';

import { ToastHost } from '@/components/ui';
import { useColors } from '@/theme';

export const unstable_settings = { initialRouteName: 'index' };

export default function LogLayout() {
  const c = useColors();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }} />
      <ToastHost bottomOffset={24} />
    </View>
  );
}
