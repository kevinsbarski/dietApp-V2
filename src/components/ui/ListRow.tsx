import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useColors } from '@/theme';
import { Icon, type IconName } from './Icon';
import { PressableScale } from './PressableScale';
import { Txt } from './Txt';

export type Tone = 'food' | 'activity' | 'neutral' | 'blue' | 'alert';

export function IconCircle({ icon, tone = 'neutral', size = 36 }: { icon: IconName; tone?: Tone; size?: number }) {
  const c = useColors();
  const map = {
    food: [c.foodSoft, c.food],
    activity: [c.activitySoft, c.activity],
    blue: [c.blueSoft, c.blue],
    alert: [c.alertSoft, c.alert],
    neutral: [c.input, c.text2],
  } as const;
  const [bg, fg] = map[tone];
  return (
    <View style={[styles.circle, { width: size, height: size, borderRadius: size / 2, backgroundColor: bg }]}>
      <Icon name={icon} size={size * 0.48} color={fg} />
    </View>
  );
}

type Props = {
  title: string;
  subtitle?: string;
  icon?: IconName;
  tone?: Tone;
  right?: ReactNode;
  chevron?: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
  numberOfLines?: number;
};

export function ListRow({ title, subtitle, icon, tone, right, chevron, onPress, onLongPress, numberOfLines = 1 }: Props) {
  const c = useColors();
  const body = (
    <View style={styles.row}>
      {icon && <IconCircle icon={icon} tone={tone} />}
      <View style={styles.text}>
        <Txt variant="bodyStrong" numberOfLines={numberOfLines}>
          {title}
        </Txt>
        {!!subtitle && (
          <Txt variant="sub" numberOfLines={1}>
            {subtitle}
          </Txt>
        )}
      </View>
      {right}
      {chevron && <Icon name="chevron.right" size={13} color={c.text3} weight="semibold" />}
    </View>
  );
  if (!onPress && !onLongPress) return body;
  return (
    <PressableScale scale={0.985} onPress={onPress} onLongPress={onLongPress} delayLongPress={350}>
      {body}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  circle: { alignItems: 'center', justifyContent: 'center' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    minHeight: 60,
  },
  text: { flex: 1, gap: 1 },
});
