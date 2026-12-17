import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View, type ScrollViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

import { space, TAB_BAR_CLEARANCE, useColors, useIsDark } from '@/theme';

/**
 * Soft colour fields behind everything. Liquid Glass is a lens — over a flat background it has
 * nothing to bend, so the cards need light and colour underneath to read as glass. Blue (interactive),
 * teal (activity) and amber (food) echo the app's colour roles.
 */
export function Backdrop() {
  const c = useColors();
  const dark = useIsDark();
  const { width, height } = useWindowDimensions();
  const [blue, teal, amber] = c.aurora;
  const o = dark ? 0.55 : 0.7;
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: c.bg }]} pointerEvents="none">
      <Svg width={width} height={height}>
        <Defs>
          <RadialGradient id="b" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={blue} stopOpacity={o} />
            <Stop offset="1" stopColor={blue} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="t" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={teal} stopOpacity={o * 0.8} />
            <Stop offset="1" stopColor={teal} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="a" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={amber} stopOpacity={o * 0.7} />
            <Stop offset="1" stopColor={amber} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={width * 0.1} cy={height * 0.08} r={width * 0.75} fill="url(#b)" />
        <Circle cx={width * 1.0} cy={height * 0.42} r={width * 0.7} fill="url(#t)" />
        <Circle cx={width * 0.05} cy={height * 0.85} r={width * 0.75} fill="url(#a)" />
      </Svg>
    </View>
  );
}

/**
 * Fades content out under the status bar, so the clock and battery never sit on top of text or
 * fields as you scroll (full-screen scroll views have no navigation bar to do this).
 */
export function TopFade() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [a, b, z] = c.statusFade;
  return (
    <LinearGradient
      colors={[a, b, z]}
      locations={[0, 0.65, 1]}
      style={[StyleSheet.absoluteFill, { bottom: undefined, height: insets.top + 18 }]}
      pointerEvents="none"
    />
  );
}

type Props = ScrollViewProps & { children: ReactNode; tabBar?: boolean; header?: ReactNode };

/** Tab screen: scrolls over the backdrop, respects the notch, leaves room for the floating tab bar. */
export function TabScreen({ children, tabBar = true, header, contentContainerStyle, ...rest }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.flex}>
      <Backdrop />
      <ScrollView
        {...rest}
        contentInsetAdjustmentBehavior="never"
        keyboardDismissMode="on-drag"
        contentContainerStyle={[
          {
            paddingTop: insets.top + 8,
            paddingBottom: (tabBar ? TAB_BAR_CLEARANCE : 40) + insets.bottom,
            paddingHorizontal: space.gutter,
          },
          contentContainerStyle,
        ]}
      >
        {header}
        {children}
      </ScrollView>
      <TopFade />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
});
