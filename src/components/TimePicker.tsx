import { Platform, StyleSheet, View } from 'react-native';

import { endOfDay, formatTime } from '@/domain/dates';
import { useIsDark } from '@/theme';
import { Button, Txt } from './ui';
import { useToday } from '@/store/clock';

/** Native SwiftUI compact date/time pill on iOS; simple ±15 min on other platforms. */
export function TimePicker({
  value,
  onChange,
  withDate,
}: {
  value: number;
  onChange: (ts: number) => void;
  withDate?: boolean;
}) {
  const dark = useIsDark();
  const today = useToday();
  if (Platform.OS === 'ios') {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Host, DatePicker } = require('@expo/ui/swift-ui') as typeof import('@expo/ui/swift-ui');
    return (
      <Host matchContents colorScheme={dark ? 'dark' : 'light'}>
        <DatePicker
          selection={new Date(value)}
          displayedComponents={withDate ? ['date', 'hourAndMinute'] : ['hourAndMinute']}
          range={{ end: new Date(Math.max(endOfDay(today).getTime() - 60_000, value)) }}
          onDateChange={(d) => onChange(d.getTime())}
        />
      </Host>
    );
  }
  return (
    <View style={styles.row}>
      <Button title="−15" kind="secondary" small onPress={() => onChange(value - 15 * 60_000)} />
      <Txt variant="bodyStrong" tabular>
        {formatTime(value)}
      </Txt>
      <Button title="+15" kind="secondary" small onPress={() => onChange(Math.min(Date.now(), value + 15 * 60_000))} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
