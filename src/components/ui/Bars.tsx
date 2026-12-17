import { Pressable, StyleSheet, View } from 'react-native';

import { useColors } from '@/theme';
import { Txt } from './Txt';

export type Bar = {
  key: string;
  label: string;
  value: number;
  /** Optional target line for this bar (e.g. that day's budget). */
  target?: number;
  highlight?: boolean;
  muted?: boolean;
};

type Props = {
  bars: Bar[];
  color: string;
  softColor: string;
  height?: number;
  showValueOn?: 'highlight' | 'all' | 'none';
  onPressBar?: (key: string) => void;
  selectedKey?: string;
  /** Bar thickness; slimmer for long ranges (default 18). */
  barWidth?: number;
};

/** Seven slim rounded bars. Highlighted bar is solid with its value above it. No animation: it's read, not watched. */
export function Bars({ bars, color, softColor, height = 120, showValueOn = 'highlight', onPressBar, selectedKey, barWidth = 18 }: Props) {
  const c = useColors();
  const max = Math.max(1, ...bars.map((b) => Math.max(b.value, b.target ?? 0)));
  return (
    <View style={styles.wrap}>
      <View style={[styles.plot, { height: height + 22 }]}>
        {bars.map((b) => {
          const h = b.value > 0 ? Math.max(6, (b.value / max) * height) : 4;
          const solid = b.highlight || b.key === selectedKey;
          const over = b.target != null && b.value > b.target;
          const showValue = showValueOn === 'all' ? b.value > 0 : showValueOn === 'highlight' && solid && b.value > 0;
          return (
            <Pressable
              key={b.key}
              style={styles.col}
              onPress={onPressBar ? () => onPressBar(b.key) : undefined}
              accessibilityLabel={`${b.label}: ${Math.round(b.value)}`}
            >
              <View style={[styles.barArea, { height: height + 22 }]}>
                {showValue && (
                  <Txt variant="caption" tabular color={solid ? 'text' : 'text2'} style={styles.value}>
                    {Math.round(b.value).toLocaleString()}
                  </Txt>
                )}
                {b.target != null && b.target > 0 && (
                  <View style={[styles.target, { bottom: (b.target / max) * height, backgroundColor: c.text3 }]} />
                )}
                <View
                  style={[
                    styles.bar,
                    {
                      width: barWidth,
                      borderRadius: barWidth / 2,
                      height: h,
                      backgroundColor: b.muted ? c.track : solid ? color : softColor,
                      borderWidth: over ? 1.5 : 0,
                      borderColor: c.alert,
                    },
                  ]}
                />
              </View>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.labels}>
        {bars.map((b) => (
          <Txt
            key={b.key}
            variant="caption"
            color={b.highlight || b.key === selectedKey ? 'text' : 'text2'}
            numberOfLines={1}
            style={[styles.label, (b.highlight || b.key === selectedKey) && { fontWeight: '700' }]}
          >
            {b.label}
          </Txt>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 8 },
  plot: { flexDirection: 'row', alignItems: 'flex-end' },
  col: { flex: 1, alignItems: 'center' },
  barArea: { width: '100%', alignItems: 'center', justifyContent: 'flex-end' },
  bar: { width: 18, borderRadius: 9, borderCurve: 'continuous' },
  value: { marginBottom: 4, fontWeight: '600' },
  target: { position: 'absolute', left: 4, right: 4, height: 2, borderRadius: 1, opacity: 0.55 },
  labels: { flexDirection: 'row', marginTop: 8 },
  label: { flex: 1, textAlign: 'center' },
});
