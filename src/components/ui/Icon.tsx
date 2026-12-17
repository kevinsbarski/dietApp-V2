import { SymbolView, type SymbolWeight } from 'expo-symbols';
import type { ComponentProps } from 'react';
import { Text, View, type ViewStyle } from 'react-native';

import { useColors } from '@/theme';

export type IconName = Extract<ComponentProps<typeof SymbolView>['name'], string>;

type Props = {
  name: IconName;
  size?: number;
  color?: string;
  weight?: SymbolWeight;
  style?: ViewStyle;
};

/** SF Symbols, monochrome outline by default (r2: one icon style everywhere). */
export function Icon({ name, size = 20, color, weight = 'regular', style }: Props) {
  const c = useColors();
  return (
    <SymbolView
      name={name}
      size={size}
      tintColor={color ?? c.text}
      weight={weight}
      resizeMode="scaleAspectFit"
      style={[{ width: size, height: size }, style]}
      fallback={<View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: color ?? c.text, fontSize: size * 0.7 }}>•</Text></View>}
    />
  );
}
