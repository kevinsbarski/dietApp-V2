import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View, type LayoutRectangle, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { EASE_IN_OUT, useColors, useIsDark } from '@/theme';
import { swiftUI } from './swiftui';
import { Txt } from './Txt';

type Props<T extends string> = {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  style?: StyleProp<ViewStyle>;
};

/** iOS 26: the system segmented Picker, drawn in Liquid Glass with its own sliding selection. */
export function Segmented<T extends string>(props: Props<T>) {
  if (swiftUI) return <NativeSegmented {...props} />;
  return <FallbackSegmented {...props} />;
}

function NativeSegmented<T extends string>({ options, value, onChange, style }: Props<T>) {
  const dark = useIsDark();
  const { ui, m } = swiftUI!;
  return (
    <ui.Host matchContents={{ vertical: true }} colorScheme={dark ? 'dark' : 'light'} style={[{ alignSelf: 'stretch' }, style]}>
      <ui.Picker
        selection={value}
        onSelectionChange={(v) => {
          if (v === value || v == null) return;
          Haptics.selectionAsync();
          onChange(v as T);
        }}
        modifiers={[m.pickerStyle('segmented'), m.controlSize('large')]}
      >
        {options.map((o) => (
          <ui.Text key={o.value} modifiers={[m.tag(o.value), m.lineLimit(1)]}>
            {o.label}
          </ui.Text>
        ))}
      </ui.Picker>
    </ui.Host>
  );
}

/**
 * Measure once, then animate transforms. The pill is absolutely positioned and childless, so
 * animating its width is the sanctioned exception. ease-in-out: it moves across the screen.
 */
function FallbackSegmented<T extends string>({ options, value, onChange, style }: Props<T>) {
  const c = useColors();
  const reduced = useReducedMotion();
  const [layouts, setLayouts] = useState<Record<string, LayoutRectangle>>({});
  const x = useSharedValue(0);
  const w = useSharedValue(0);
  const ready = useSharedValue(0);

  useEffect(() => {
    const l = layouts[value];
    if (!l) return;
    const first = ready.get() === 0;
    const cfg = { duration: first || reduced ? 0 : 240, easing: EASE_IN_OUT };
    x.set(withTiming(l.x, cfg));
    w.set(withTiming(l.width, cfg));
    ready.set(1);
  }, [value, layouts, reduced, x, w, ready]);

  const pill = useAnimatedStyle(() => ({
    transform: [{ translateX: x.get() }],
    width: w.get(),
    opacity: ready.get(),
  }));

  return (
    <View style={[styles.track, { backgroundColor: c.input }, style]}>
      <Animated.View style={[styles.pill, { backgroundColor: c.card }, pill]} />
      {options.map((o) => (
        <Pressable
          key={o.value}
          style={styles.option}
          onLayout={(e) => {
            const layout = e.nativeEvent.layout;
            setLayouts((prev) => ({ ...prev, [o.value]: layout }));
          }}
          onPress={() => {
            if (o.value === value) return;
            Haptics.selectionAsync();
            onChange(o.value);
          }}
          accessibilityRole="tab"
          accessibilityState={{ selected: o.value === value }}
        >
          <Txt variant="label" color={o.value === value ? 'text' : 'text2'} style={{ fontWeight: '600' }}>
            {o.label}
          </Txt>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', borderRadius: 12, padding: 3, borderCurve: 'continuous' },
  pill: {
    position: 'absolute',
    top: 3,
    bottom: 3,
    left: 0,
    borderRadius: 9,
    borderCurve: 'continuous',
    shadowColor: '#0E1525',
    shadowOpacity: 0.08,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
  },
  option: { flex: 1, height: 32, alignItems: 'center', justifyContent: 'center' },
});
