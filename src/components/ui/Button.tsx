import * as Haptics from 'expo-haptics';
import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { radius, useColors, useIsDark } from '@/theme';
import { Icon, type IconName } from './Icon';
import { PressableScale } from './PressableScale';
import { swiftUI } from './swiftui';
import { Txt } from './Txt';

type Props = {
  title: string;
  onPress?: () => void;
  kind?: 'primary' | 'secondary' | 'plain' | 'danger';
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  small?: boolean;
  /** Stretch to the available width. Defaults to true for regular buttons, false for small ones. */
  fill?: boolean;
  haptic?: 'selection' | 'light' | 'medium';
};

function fire(haptic: Props['haptic']) {
  if (haptic === 'selection') Haptics.selectionAsync();
  else if (haptic === 'light') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  else if (haptic === 'medium') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
}

/**
 * iOS 26: a real SwiftUI button with `.glassProminent` (primary) or `.glass` (secondary) style —
 * the system's own Liquid Glass press response and morphing. Other platforms: the RN fallback.
 */
export function Button(props: Props) {
  if (swiftUI && props.kind !== 'plain') return <NativeGlassButton {...props} />;
  return <FallbackButton {...props} />;
}

function NativeGlassButton({ title, onPress, kind = 'primary', icon, loading, disabled, style, small, fill, haptic }: Props) {
  const c = useColors();
  const dark = useIsDark();
  const { ui, m } = swiftUI!;
  const flat = (StyleSheet.flatten(style) ?? {}) as ViewStyle;
  const stretch = fill ?? (flat.flex != null || !small);
  const prominent = kind === 'primary';
  const label = loading ? `${title}…` : title;
  const iconOnly = !title && !!icon;

  return (
    <ui.Host
      matchContents={stretch ? { vertical: true } : true}
      colorScheme={dark ? 'dark' : 'light'}
      style={[stretch && !flat.flex && styles.stretch, style]}
    >
      <ui.Button
        role={kind === 'danger' ? 'destructive' : undefined}
        onPress={() => {
          fire(haptic);
          onPress?.();
        }}
        modifiers={[
          m.buttonStyle(prominent ? 'glassProminent' : 'glass'),
          m.controlSize(small ? 'regular' : 'large'),
          m.tint(kind === 'danger' ? c.alert : c.blue),
          m.disabled(!!disabled || !!loading),
          ...(iconOnly ? [m.buttonBorderShape('circle')] : [m.buttonBorderShape('capsule')]),
        ]}
      >
        <ui.Label
          title={label}
          systemImage={icon as never}
          modifiers={[
            ...(stretch ? [m.frame({ maxWidth: 10_000 })] : []),
            ...(iconOnly ? [m.labelStyle('iconOnly')] : []),
            m.font({ size: small ? 15 : 17, weight: 'semibold' }),
            ...(prominent ? [] : [m.foregroundStyle(kind === 'danger' ? c.alert : c.blue)]),
          ]}
        />
      </ui.Button>
    </ui.Host>
  );
}

function FallbackButton({ title, onPress, kind = 'primary', icon, loading, disabled, style, small, haptic }: Props) {
  const c = useColors();
  const bg = kind === 'primary' ? c.blue : kind === 'secondary' || kind === 'danger' ? c.card : 'transparent';
  const fg = kind === 'primary' ? c.onBlue : kind === 'danger' ? c.alert : kind === 'plain' ? c.text2 : c.blue;
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled || loading}
      haptic={haptic}
      style={[
        styles.base,
        small && styles.small,
        { backgroundColor: bg },
        (kind === 'secondary' || kind === 'danger') && { borderColor: c.border, borderWidth: StyleSheet.hairlineWidth * 2 },
        style,
      ]}
    >
      <View style={styles.content}>
        {loading ? (
          <ActivityIndicator color={fg} />
        ) : (
          <>
            {icon && <Icon name={icon} size={small ? 15 : 17} color={fg} weight="semibold" />}
            {!!title && (
              <Txt variant="bodyStrong" color={fg} style={small && { fontSize: 15 }}>
                {title}
              </Txt>
            )}
          </>
        )}
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  stretch: { alignSelf: 'stretch' },
  base: {
    height: 54,
    borderRadius: radius.button,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  small: { height: 40, borderRadius: 12, paddingHorizontal: 14 },
  content: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
