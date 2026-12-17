import { useReducedMotion } from 'react-native-reanimated';

import { useColors, useIsDark } from '@/theme';
import { swiftUI } from './swiftui';
import { Txt } from './Txt';

const SIZES = { display: 64, hero: 48, title: 34, serif: 26, heading: 20 } as const;

type Props = {
  value: number;
  variant?: keyof typeof SIZES;
  color?: string;
};

/**
 * A number that rolls digit by digit when it changes — SwiftUI's `numericText` content
 * transition, the same one the system uses for timers and scores. Tabular digits, so the width
 * never jumps. Falls back to plain text off iOS 26.
 */
export function AnimatedNumber({ value, variant = 'hero', color }: Props) {
  const c = useColors();
  const dark = useIsDark();
  const reduced = useReducedMotion();
  const text = Math.round(value).toLocaleString();
  if (!swiftUI) {
    return (
      <Txt variant={variant} tabular color={color}>
        {text}
      </Txt>
    );
  }
  const { ui, m } = swiftUI;
  const serif = variant !== 'heading';
  return (
    <ui.Host matchContents colorScheme={dark ? 'dark' : 'light'}>
      <ui.Text
        modifiers={[
          m.font({ size: SIZES[variant], weight: 'bold', design: serif ? 'serif' : 'default' }),
          m.monospacedDigit(),
          m.foregroundStyle(color ?? c.text),
          m.contentTransition('numericText'),
          m.animation(reduced ? m.Animation.linear({ duration: 0 }) : m.Animation.snappy({ duration: 0.4 }), value),
        ]}
      >
        {text}
      </ui.Text>
    </ui.Host>
  );
}
