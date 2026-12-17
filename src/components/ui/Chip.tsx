import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, View } from 'react-native';

import { useColors } from '@/theme';
import { GlassSurface } from './glass';
import { Icon, type IconName } from './Icon';
import { Txt } from './Txt';

/** Glass capsule; the selected one is tinted blue glass. Interactive glass gives the press response. */
export function Chip({
  label,
  selected,
  onPress,
  icon,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: IconName;
}) {
  const c = useColors();
  return (
    <Pressable
      hitSlop={4}
      onPress={() => {
        Haptics.selectionAsync();
        onPress?.();
      }}
      accessibilityRole="button"
      accessibilityState={{ selected }}
    >
      <GlassSurface radius={18} interactive tint={selected ? c.blue : undefined}>
        <View style={styles.chip}>
          {icon && <Icon name={icon} size={14} color={selected ? c.onBlue : c.text2} />}
          <Txt variant="label" color={selected ? c.onBlue : 'text'} style={{ fontWeight: '600' }}>
            {label}
          </Txt>
        </View>
      </GlassSurface>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 14 },
});
