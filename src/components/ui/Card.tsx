import { Children, Fragment, isValidElement, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { FadeIn, FadeOut, LayoutAnimationConfig, LinearTransition } from 'react-native-reanimated';

import { EASE_OUT, useColors } from '@/theme';
import { GlassSurface } from './glass';
import { Txt } from './Txt';

// Module scope: builders rebuilt in render cost every re-render.
const ROW_IN = FadeIn.duration(220).easing(EASE_OUT);
const ROW_OUT = FadeOut.duration(160).easing(EASE_OUT);
const ROW_MOVE = LinearTransition.duration(240).easing(EASE_OUT);

type CardProps = {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  padded?: boolean;
  /**
   * Rows fade in when added, fade out when removed, and the rest slide to close the gap.
   * The first render is skipped — content that was already there doesn't animate in.
   */
  animated?: boolean;
};

/** A Liquid Glass card; rows inside are split by hairlines. */
export function Card({ children, style, padded, animated }: CardProps) {
  const items = Children.toArray(children).filter(isValidElement);
  return (
    <GlassSurface radius={24} style={[padded && styles.padded, style]}>
      {padded ? (
        children
      ) : animated ? (
        <LayoutAnimationConfig skipEntering>
          {items.map((child, i) => (
            <Animated.View key={child.key ?? i} entering={ROW_IN} exiting={ROW_OUT} layout={ROW_MOVE}>
              {i > 0 && <Hairline inset={16} />}
              {child}
            </Animated.View>
          ))}
        </LayoutAnimationConfig>
      ) : (
        items.map((child, i) => (
          <Fragment key={child.key ?? i}>
            {i > 0 && <Hairline inset={16} />}
            {child}
          </Fragment>
        ))
      )}
    </GlassSurface>
  );
}

export function Hairline({ inset = 0 }: { inset?: number }) {
  const c = useColors();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.hairline, marginLeft: inset }} />;
}

/** Section heading — SF Pro semibold (serif only for titles and big numbers). */
export function SectionHeader({ title, right, style }: { title: string; right?: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.section, style]}>
      <Txt variant="section">{title}</Txt>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  padded: { padding: 16 },
  section: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 28,
    marginBottom: 10,
    paddingHorizontal: 4,
  },
});
