import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GlassSurface } from './glass';

/** Floating Liquid Glass action bar at the bottom of a sheet, like iOS 26 bottom toolbars. */
export function GlassBar({ children, absolute, style }: { children: ReactNode; absolute?: boolean; style?: StyleProp<ViewStyle> }) {
  const insets = useSafeAreaInsets();
  return (
    <View
      pointerEvents="box-none"
      style={[
        absolute && { position: 'absolute', left: 0, right: 0, bottom: 0 },
        { paddingHorizontal: 12, paddingTop: 8, paddingBottom: Math.max(insets.bottom - 4, 12) },
      ]}
    >
      <GlassSurface radius={30} style={[{ padding: 12, gap: 10 }, style]}>
        {children}
      </GlassSurface>
    </View>
  );
}
