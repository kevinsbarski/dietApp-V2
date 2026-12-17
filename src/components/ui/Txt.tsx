import { StyleSheet, Text, type TextProps, type TextStyle } from 'react-native';

import { fonts, useColors, type Palette } from '@/theme';

type Variant =
  | 'display'
  | 'hero'
  | 'title'
  | 'serif'
  | 'heading'
  | 'section'
  | 'body'
  | 'bodyStrong'
  | 'sub'
  | 'caption'
  | 'label';

type Props = TextProps & {
  variant?: Variant;
  color?: keyof Palette | (string & {});
  tabular?: boolean;
  center?: boolean;
};

export function Txt({ variant = 'body', color, tabular, center, style, ...rest }: Props) {
  const c = useColors();
  const lookup = color ? (c as unknown as Record<string, unknown>)[color] : undefined;
  const resolved = color ? (typeof lookup === "string" ? lookup : color) : defaultColor(variant, c);
  return (
    <Text
      {...rest}
      style={[
        styles[variant],
        { color: resolved },
        tabular && styles.tabular,
        center && styles.center,
        style,
      ]}
    />
  );
}

function defaultColor(v: Variant, c: Palette) {
  if (v === 'sub' || v === 'caption' || v === 'label') return c.text2;
  return c.text;
}

const serif: TextStyle = { fontFamily: fonts.serif };

const styles = StyleSheet.create({
  display: { ...serif, fontSize: 64, lineHeight: 70, fontWeight: '700', letterSpacing: -1 },
  hero: { ...serif, fontSize: 48, lineHeight: 54, fontWeight: '700', letterSpacing: -0.5 },
  title: { ...serif, fontSize: 34, lineHeight: 40, fontWeight: '700', letterSpacing: -0.3 },
  serif: { ...serif, fontSize: 26, lineHeight: 32, fontWeight: '700' },
  heading: { fontSize: 20, lineHeight: 25, fontWeight: '600', letterSpacing: -0.2 },
  section: { fontSize: 17, lineHeight: 22, fontWeight: '600', letterSpacing: -0.2 },
  body: { fontSize: 16, lineHeight: 21 },
  bodyStrong: { fontSize: 16, lineHeight: 21, fontWeight: '600' },
  sub: { fontSize: 14, lineHeight: 19 },
  caption: { fontSize: 12.5, lineHeight: 16 },
  label: { fontSize: 13, lineHeight: 17, fontWeight: '500' },
  tabular: { fontVariant: ['tabular-nums'] },
  center: { textAlign: 'center' },
});
