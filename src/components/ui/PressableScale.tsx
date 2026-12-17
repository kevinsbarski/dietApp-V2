import * as Haptics from 'expo-haptics';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { cubicBezier, useReducedMotion, type CSSStyle } from 'react-native-reanimated';


type Props = Omit<PressableProps, 'style' | 'children'> & {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** 0.97 by default; big surfaces (cards) use a gentler 0.985. */
  scale?: number;
  haptic?: 'selection' | 'light' | 'medium';
};

/**
 * Feedback on press-in, commit on press-out. Near-imperceptible (120 ms, 3%) because it is
 * touched tens of times a day; a CSS transition, no shared value needed.
 */
/** Layout props belong on the outer Pressable so `flex: 1` or margins size the touch target too. */
const OUTER_KEYS = ['flex', 'flexGrow', 'flexShrink', 'flexBasis', 'alignSelf', 'width', 'margin', 'marginTop', 'marginBottom', 'marginLeft', 'marginRight', 'marginHorizontal', 'marginVertical', 'position', 'top', 'left', 'right', 'bottom', 'zIndex'] as const;

function splitStyle(style: StyleProp<ViewStyle>) {
  const flat = (StyleSheet.flatten(style) ?? {}) as Record<string, unknown>;
  const outer: Record<string, unknown> = {};
  const inner: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(flat)) {
    if ((OUTER_KEYS as readonly string[]).includes(k)) outer[k] = v;
    else inner[k] = v;
  }
  if (outer.flex != null || outer.width != null) inner.flex = 1;
  return { outer: outer as ViewStyle, inner: inner as ViewStyle };
}

export function PressableScale({ children, style, scale = 0.97, haptic, onPress, disabled, ...rest }: Props) {
  const [pressed, setPressed] = useState(false);
  const reduced = useReducedMotion();
  const { outer, inner } = splitStyle(style);
  return (
    <Pressable
      {...rest}
      style={outer}
      disabled={disabled}
      hitSlop={rest.hitSlop ?? 6}
      pressRetentionOffset={16}
      onPressIn={(e) => {
        setPressed(true);
        rest.onPressIn?.(e);
      }}
      onPressOut={(e) => {
        setPressed(false);
        rest.onPressOut?.(e);
      }}
      onPress={(e) => {
        if (haptic === 'selection') Haptics.selectionAsync();
        else if (haptic === 'light') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        else if (haptic === 'medium') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        onPress?.(e);
      }}
    >
      <Animated.View
        style={[
          styles.base,
          inner,
          { transform: [{ scale: pressed && !reduced && !disabled ? scale : 1 }] },
          disabled && styles.disabled,
        ]}
      >
        {children}
      </Animated.View>
    </Pressable>
  );
}

const styles: { base: CSSStyle<ViewStyle>; disabled: ViewStyle } = {
  base: {
    transitionProperty: 'transform',
    transitionDuration: 120,
    transitionTimingFunction: cubicBezier(0.23, 1, 0.32, 1),
  },
  disabled: { opacity: 0.4 },
};
