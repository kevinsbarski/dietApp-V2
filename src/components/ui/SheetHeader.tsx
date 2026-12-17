import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useColors } from '@/theme';
import { Button } from './Button';
import { swiftUI } from './swiftui';
import { Txt } from './Txt';

type Props = {
  title?: string;
  left?: { label: string; onPress: () => void };
  right?: { label: string; onPress: () => void; disabled?: boolean; bold?: boolean };
  children?: ReactNode;
};

/**
 * Cancel · Title · Done. On iOS 26 the actions are glass capsules like the system's sheet
 * toolbars (the confirming one is prominent glass); elsewhere plain text buttons.
 */
export function SheetHeader({ title, left, right, children }: Props) {
  const c = useColors();
  return (
    <View style={styles.bar}>
      <View style={styles.side}>
        {left &&
          (swiftUI ? (
            <Button title={left.label} kind="secondary" small fill={false} onPress={left.onPress} />
          ) : (
            <Pressable hitSlop={12} onPress={left.onPress}>
              <Txt variant="body" color="blue">
                {left.label}
              </Txt>
            </Pressable>
          ))}
      </View>
      <View style={styles.center}>
        {title ? (
          <Txt variant="bodyStrong" numberOfLines={1}>
            {title}
          </Txt>
        ) : (
          children
        )}
      </View>
      <View style={[styles.side, styles.right]}>
        {right &&
          (swiftUI ? (
            <Button
              title={right.label}
              kind={right.bold === false ? 'secondary' : 'primary'}
              small
              fill={false}
              disabled={right.disabled}
              onPress={right.onPress}
            />
          ) : (
            <Pressable hitSlop={12} onPress={right.onPress} disabled={right.disabled}>
              <Txt variant={right.bold === false ? 'body' : 'bodyStrong'} color={right.disabled ? c.text3 : 'blue'}>
                {right.label}
              </Txt>
            </Pressable>
          ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', height: 60, paddingHorizontal: 16 },
  side: { width: 100, alignItems: 'flex-start' },
  right: { alignItems: 'flex-end' },
  center: { flex: 1, alignItems: 'center' },
});
