import { BlurView } from 'expo-blur';
import { GlassContainer, GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import type { ReactNode } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useColors, useIsDark } from '@/theme';

/** iOS 26+: real Liquid Glass (UIGlassEffect). Everything else gets a frosted fallback. */
export const LIQUID_GLASS = Platform.OS === 'ios' && isLiquidGlassAvailable();

type SurfaceProps = {
  children?: ReactNode;
  radius?: number;
  /** Native touch response: the glass flexes and highlights under the finger. */
  interactive?: boolean;
  tint?: string;
  variant?: 'regular' | 'clear';
  scheme?: 'auto' | 'light' | 'dark';
  style?: StyleProp<ViewStyle>;
};

/**
 * A Liquid Glass surface. On iOS 26 this is `UIGlassEffect` — the same material SwiftUI's
 * `glassEffect` draws — so it refracts whatever scrolls beneath it and adapts light/dark itself.
 */
export function GlassSurface({ children, radius = 22, interactive, tint, variant = 'regular', scheme = 'auto', style }: SurfaceProps) {
  const c = useColors();
  const dark = useIsDark();
  if (LIQUID_GLASS) {
    return (
      <GlassView
        glassEffectStyle={variant}
        isInteractive={interactive}
        tintColor={tint}
        colorScheme={scheme}
        style={[{ borderRadius: radius, borderCurve: 'continuous' }, style]}
      >
        {children}
      </GlassView>
    );
  }
  const darkSurface = scheme === 'dark' || (scheme === 'auto' && dark);
  return (
    <View style={[{ borderRadius: radius, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: c.border }, style]}>
      <BlurView intensity={50} tint={darkSurface ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
      <View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: tint ?? (darkSurface ? 'rgba(22,29,47,0.62)' : 'rgba(255,255,255,0.72)') },
        ]}
      />
      {children}
    </View>
  );
}

/**
 * Groups glass shapes so they render as one material and melt into each other when they come
 * within `spacing` points — `UIGlassContainerEffect`, the UIKit side of `GlassEffectContainer`.
 */
export function GlassGroup({ children, spacing = 12, style }: { children: ReactNode; spacing?: number; style?: StyleProp<ViewStyle> }) {
  if (LIQUID_GLASS) {
    return (
      <GlassContainer spacing={spacing} style={style}>
        {children}
      </GlassContainer>
    );
  }
  return <View style={style}>{children}</View>;
}
