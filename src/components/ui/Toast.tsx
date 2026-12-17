import * as Haptics from 'expo-haptics';
import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown, FadeOut, FadeOutDown, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';

import { useColors } from '@/theme';
import { Icon, type IconName } from './Icon';
import { Txt } from './Txt';

type Toast = {
  id: number;
  message: string;
  icon?: IconName;
  action?: { label: string; onPress: () => void };
};

const useToasts = create<{ current: Toast | null }>(() => ({ current: null }));
let seq = 0;
let timer: ReturnType<typeof setTimeout> | null = null;

export function toast(message: string, opts: { icon?: IconName; action?: Toast['action']; haptic?: boolean } = {}) {
  if (timer) clearTimeout(timer);
  const t: Toast = { id: ++seq, message, icon: opts.icon ?? 'checkmark.circle.fill', action: opts.action };
  useToasts.setState({ current: t });
  if (opts.haptic !== false) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  timer = setTimeout(() => useToasts.setState({ current: null }), opts.action ? 5000 : 2800);
}

export function dismissToast() {
  if (timer) clearTimeout(timer);
  useToasts.setState({ current: null });
}

// Module scope — layout-animation builders live outside the component. Exit ~20% faster than entry.
const ENTER = FadeInDown.duration(280).easing(Easing.bezier(0.23, 1, 0.32, 1));
const EXIT = FadeOutDown.duration(220).easing(Easing.bezier(0.23, 1, 0.32, 1));
const ENTER_REDUCED = FadeIn.duration(200);
const EXIT_REDUCED = FadeOut.duration(160);

export function ToastHost({ bottomOffset = 96 }: { bottomOffset?: number }) {
  const t = useToasts((s) => s.current);
  const insets = useSafeAreaInsets();
  const c = useColors();
  const reduced = useReducedMotion();
  useEffect(() => () => undefined, []);
  return (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { justifyContent: 'flex-end' }]}>
      {t && (
        <Animated.View
          key={t.id}
          entering={reduced ? ENTER_REDUCED : ENTER}
          exiting={reduced ? EXIT_REDUCED : EXIT}
          style={[styles.toast, { bottom: insets.bottom + bottomOffset, backgroundColor: c.text }]}
          accessibilityLiveRegion="polite"
        >
          {t.icon && <Icon name={t.icon} size={18} color={c.bg} />}
          <Txt variant="sub" color={c.bg} style={styles.msg} numberOfLines={2}>
            {t.message}
          </Txt>
          {t.action && (
            <Pressable
              hitSlop={10}
              onPress={() => {
                t.action?.onPress();
                dismissToast();
              }}
            >
              <Txt variant="sub" color={c.bg} style={styles.action}>
                {t.action.label}
              </Txt>
            </Pressable>
          )}
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: 'absolute',
    left: 16,
    right: 16,
    minHeight: 50,
    borderRadius: 16,
    borderCurve: 'continuous',
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  msg: { flex: 1, fontWeight: '500' },
  action: { fontWeight: '700', textDecorationLine: 'underline' },
});
