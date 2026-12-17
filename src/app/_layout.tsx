import '@/dev/trigger';

import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { useReducedMotion } from 'react-native-reanimated';

import { ToastHost } from '@/components/ui';
import { useActivitySync } from '@/hooks/useActivitySync';
import { useClockSync } from '@/store/clock';
import { reattachTracker } from '@/services/tracker';
import { useApp } from '@/store/app';
import { useColors } from '@/theme';

SplashScreen.preventAutoHideAsync();

export const unstable_settings = { initialRouteName: '(tabs)' };

export default function RootLayout() {
  const scheme = useColorScheme();
  const c = useColors();
  const reduced = useReducedMotion();
  const hydrated = useApp((s) => s.hydrated);
  const onboarded = useApp((s) => s.onboarded);
  useActivitySync(hydrated);
  useClockSync();

  useEffect(() => {
    if (!hydrated) return;
    SplashScreen.hideAsync();
    reattachTracker();
  }, [hydrated]);

  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const theme = { ...base, colors: { ...base.colors, background: c.bg, card: c.card, text: c.text, border: c.border, primary: c.blue } };

  if (!hydrated) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <KeyboardProvider>
        <ThemeProvider value={theme}>
          <StatusBar style="auto" />
          <Stack screenOptions={{ headerShown: false, animation: reduced ? 'fade' : 'default', contentStyle: { backgroundColor: c.bg } }}>
            <Stack.Protected guard={onboarded}>
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="log" options={{ presentation: 'modal' }} />
              <Stack.Screen name="meal/[id]" options={{ presentation: 'modal' }} />
              <Stack.Screen name="saved/[id]" options={{ presentation: 'modal' }} />
              <Stack.Screen name="workout/live" options={{ presentation: 'fullScreenModal', gestureEnabled: false, animation: reduced ? 'fade' : 'slide_from_bottom' }} />
              <Stack.Screen name="workout/[id]" />
              <Stack.Screen name="weight" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.75, 1], sheetGrabberVisible: true }} />
              <Stack.Screen name="categories" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.75, 1], sheetGrabberVisible: true }} />
              <Stack.Screen name="profile-edit" options={{ presentation: 'modal' }} />
            </Stack.Protected>
            <Stack.Protected guard={!onboarded}>
              <Stack.Screen name="setup" options={{ gestureEnabled: false }} />
            </Stack.Protected>
          </Stack>
          <ToastHost />
        </ThemeProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}
