import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { useColors, useIsDark } from '@/theme';
import { Icon, PressableScale } from './ui';
import { swiftUI } from './ui/swiftui';

const SWAP = FadeIn.duration(140);

/** "+" that becomes a check for a moment after logging — the row itself confirms the action. */
export function QuickAddButton({ onPress, label }: { onPress: () => void; label: string }) {
  const c = useColors();
  const dark = useIsDark();
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => setDone(false), 1400);
    return () => clearTimeout(t);
  }, [done]);

  const press = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onPress();
    setDone(true);
  };

  if (swiftUI) {
    // Native glassProminent circle; SwiftUI cross-fades the symbol and tint when `done` flips.
    const { ui, m } = swiftUI;
    return (
      <ui.Host matchContents colorScheme={dark ? 'dark' : 'light'}>
        <ui.Button
          onPress={press}
          systemImage={done ? 'checkmark' : 'plus'}
          label={label}
          modifiers={[
            m.buttonStyle('glassProminent'),
            m.buttonBorderShape('circle'),
            m.labelStyle('iconOnly'),
            m.controlSize('regular'),
            m.tint(done ? c.activity : c.blue),
            m.animation(m.Animation.snappy({ duration: 0.25 }), done),
          ]}
        />
      </ui.Host>
    );
  }

  return (
    <PressableScale onPress={press} hitSlop={10} style={[styles.btn, { backgroundColor: done ? c.activity : c.blue }]} accessibilityLabel={label}>
      <Animated.View key={done ? 'done' : 'add'} entering={SWAP}>
        <Icon name={done ? 'checkmark' : 'plus'} size={16} color={c.onBlue} weight="bold" />
      </Animated.View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  btn: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
});
