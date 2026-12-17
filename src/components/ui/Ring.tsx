import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedProps, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { EASE_IN_OUT, useColors } from '@/theme';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

type RingSpec = { progress: number; color: string; width: number };

function Arc({ cx, r, spec, track }: { cx: number; r: number; spec: RingSpec; track: string }) {
  const reduced = useReducedMotion();
  const circumference = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(1, spec.progress));
  // First paint shows the value as-is: this screen opens many times a day, so no sweep on mount.
  const p = useSharedValue(clamped);
  useEffect(() => {
    // A logged meal moves the ring — state indication, on-screen motion → ease-in-out.
    p.set(withTiming(clamped, { duration: reduced ? 0 : 380, easing: EASE_IN_OUT }));
  }, [clamped, reduced, p]);
  const props = useAnimatedProps(() => ({
    strokeDashoffset: circumference * (1 - p.get()),
  }));
  return (
    <>
      <Circle cx={cx} cy={cx} r={r} stroke={track} strokeWidth={spec.width} fill="none" />
      <AnimatedCircle
        cx={cx}
        cy={cx}
        r={r}
        stroke={spec.color}
        strokeWidth={spec.width}
        fill="none"
        strokeLinecap="round"
        strokeDasharray={`${circumference} ${circumference}`}
        animatedProps={props}
        transform={`rotate(-90 ${cx} ${cx})`}
      />
    </>
  );
}

/** Concentric rings, outermost first. */
export function Rings({ size, rings, gap = 6, children }: { size: number; rings: RingSpec[]; gap?: number; children?: ReactNode }) {
  const c = useColors();
  const cx = size / 2;
  const arcs = rings.map((spec, i) => {
    const inset = rings.slice(0, i).reduce((sum, r) => sum + r.width + gap, 0);
    return <Arc key={i} cx={cx} r={cx - inset - spec.width / 2} spec={spec} track={c.track} />;
  });
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        {arcs}
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.center]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
});
