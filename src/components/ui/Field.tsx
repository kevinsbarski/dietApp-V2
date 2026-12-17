import { forwardRef, useState } from 'react';
import { StyleSheet, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';

import { radius, useColors } from '@/theme';
import { Icon } from './Icon';
import { PressableScale } from './PressableScale';
import { Txt } from './Txt';

type FieldProps = TextInputProps & { label?: string; containerStyle?: StyleProp<ViewStyle>; suffix?: string };

export const Field = forwardRef<TextInput, FieldProps>(function Field({ label, containerStyle, suffix, style, ...rest }, ref) {
  const c = useColors();
  return (
    <View style={containerStyle}>
      {!!label && (
        <Txt variant="label" style={styles.label}>
          {label}
        </Txt>
      )}
      <View style={[styles.box, { backgroundColor: c.input }]}>
        <TextInput
          ref={ref}
          placeholderTextColor={c.text3}
          selectionColor={c.blue}
          {...rest}
          style={[styles.input, { color: c.text }, rest.multiline && styles.multiline, style]}
        />
        {!!suffix && <Txt variant="sub">{suffix}</Txt>}
      </View>
    </View>
  );
});

function parse(text: string): number | null {
  const n = parseFloat(text.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

function show(n: number, digits: number): string {
  if (!Number.isFinite(n)) return '';
  const r = Math.round(n * 10 ** digits) / 10 ** digits;
  return `${r}`;
}

type NumberFieldProps = Omit<FieldProps, 'value' | 'onChangeText' | 'onChange'> & {
  value: number;
  onChange: (n: number) => void;
  digits?: number;
};

/** Numeric input that keeps the user's in-progress text ("1." / "") instead of fighting it. */
export function NumberField({ value, onChange, digits = 0, ...rest }: NumberFieldProps) {
  // While typing, the field shows exactly what was typed; otherwise it shows the value.
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <Field
      {...rest}
      value={draft ?? show(value, digits)}
      keyboardType={digits > 0 ? 'decimal-pad' : 'number-pad'}
      inputMode={digits > 0 ? 'decimal' : 'numeric'}
      selectTextOnFocus
      onFocus={(e) => {
        setDraft(show(value, digits));
        rest.onFocus?.(e);
      }}
      onBlur={(e) => {
        setDraft(null);
        rest.onBlur?.(e);
      }}
      onChangeText={(t) => {
        setDraft(t);
        const n = parse(t);
        if (n != null) onChange(Math.max(0, n));
        else if (t.trim() === '') onChange(0);
      }}
    />
  );
}

/** −/+ around a number; steps that feel right for the unit. */
export function Stepper({
  value,
  step,
  onChange,
  min = 0,
}: {
  value: number;
  step: number;
  onChange: (n: number) => void;
  min?: number;
}) {
  const c = useColors();
  const btn = (dir: -1 | 1) => (
    <PressableScale
      haptic="selection"
      onPress={() => onChange(Math.max(min, Math.round((value + dir * step) * 100) / 100))}
      disabled={dir === -1 && value - step < min}
      style={[styles.stepBtn, { backgroundColor: c.input }]}
      accessibilityLabel={dir === 1 ? 'Increase' : 'Decrease'}
    >
      <Icon name={dir === 1 ? 'plus' : 'minus'} size={16} color={c.text} weight="semibold" />
    </PressableScale>
  );
  return (
    <View style={styles.stepper}>
      {btn(-1)}
      {btn(1)}
    </View>
  );
}

const styles = StyleSheet.create({
  label: { marginBottom: 6, marginLeft: 4 },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.field,
    borderCurve: 'continuous',
    paddingHorizontal: 14,
    minHeight: 48,
    gap: 8,
  },
  input: { flex: 1, fontSize: 16, paddingVertical: 12 },
  multiline: { minHeight: 96, textAlignVertical: 'top', paddingTop: 14 },
  stepper: { flexDirection: 'row', gap: 8 },
  stepBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
