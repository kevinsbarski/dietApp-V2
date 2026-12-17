import { router } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View, type LayoutRectangle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';

import { useApp } from '@/store/app';
import { useColors } from '@/theme';
import { Glass } from './Glass';
import { LiveWorkoutPill } from './LiveWorkoutPill';
import { GlassGroup, GlassSurface, Icon, type IconName, Txt } from './ui';

const TABS: Record<string, { label: string; icon: IconName; iconSelected: IconName }> = {
  index: { label: 'Today', icon: 'house', iconSelected: 'house.fill' },
  activity: { label: 'Activity', icon: 'figure.walk', iconSelected: 'figure.walk' },
  meals: { label: 'Meals', icon: 'fork.knife', iconSelected: 'fork.knife' },
  profile: { label: 'Profile', icon: 'person.crop.circle', iconSelected: 'person.crop.circle.fill' },
};

function Avatar({ selected }: { selected: boolean }) {
  const c = useColors();
  const name = useApp((s) => s.profile.name);
  const initial = name.trim().charAt(0).toUpperCase();
  if (!initial) return <Icon name={selected ? 'person.crop.circle.fill' : 'person.crop.circle'} size={24} color={selected ? c.blue : c.text2} />;
  return (
    <View
      style={[
        styles.avatar,
        { borderColor: selected ? c.blue : c.text2, backgroundColor: selected ? c.blueSoft : 'transparent' },
      ]}
    >
      <Txt variant="caption" color={selected ? c.blue : c.text2} style={{ fontWeight: '700', fontSize: 11 }}>
        {initial}
      </Txt>
    </View>
  );
}

/**
 * Floating Liquid Glass pill: Today · Activity · (+ Log) · Meals · Profile.
 * Tab switches don't animate — tabs are peers, and you switch them dozens of times a day.
 */
export function GlassTabBar({ state, navigation, insets }: BottomTabBarProps) {
  const c = useColors();
  const reduced = useReducedMotion();
  const routes = state.routes.filter((r) => TABS[r.name]);
  const left = routes.slice(0, 2);
  const right = routes.slice(2);
  const focusedKey = state.routes[state.index]?.key;

  // The selection lens: a glass capsule that slides to the focused tab, like the system tab bar.
  const [layouts, setLayouts] = useState<Record<string, LayoutRectangle>>({});
  const lensX = useSharedValue(0);
  const lensW = useSharedValue(0);
  const lensReady = useSharedValue(0);
  useEffect(() => {
    const l = focusedKey ? layouts[focusedKey] : undefined;
    if (!l) return;
    const first = lensReady.get() === 0;
    const spring = { duration: 320, dampingRatio: 0.82 };
    lensX.set(first || reduced ? l.x : withSpring(l.x, spring));
    lensW.set(first || reduced ? l.width : withSpring(l.width, spring));
    lensReady.set(1);
  }, [focusedKey, layouts, reduced, lensX, lensW, lensReady]);
  const lensStyle = useAnimatedStyle(() => ({
    opacity: lensReady.get(),
    width: lensW.get(),
    transform: [{ translateX: lensX.get() }],
  }));

  const renderTab = (route: (typeof routes)[number]) => {
    const meta = TABS[route.name];
    const index = state.routes.findIndex((r) => r.key === route.key);
    const focused = state.index === index;
    const color = focused ? c.blue : c.text2;
    return (
      <Pressable
        key={route.key}
        style={styles.tab}
        onLayout={(e) => {
          const layout = e.nativeEvent.layout;
          setLayouts((prev) => ({ ...prev, [route.key]: layout }));
        }}
        accessibilityRole="tab"
        accessibilityState={{ selected: focused }}
        accessibilityLabel={meta.label}
        onPress={() => {
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) {
            Haptics.selectionAsync();
            navigation.navigate(route.name, route.params);
          }
        }}
      >
        {route.name === 'profile' ? (
          <Avatar selected={focused} />
        ) : (
          <Icon name={focused ? meta.iconSelected : meta.icon} size={22} color={color} weight={focused ? 'semibold' : 'regular'} />
        )}
        <Txt variant="caption" color={color} style={[styles.label, focused && { fontWeight: '600' }]}>
          {meta.label}
        </Txt>
      </Pressable>
    );
  };

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { paddingBottom: Math.max(insets.bottom - 6, 10) }]}>
      <LiveWorkoutPill />
      {/* One glass group: bar, lens and the + melt together as a single Liquid Glass shape. */}
      <GlassGroup spacing={14} style={styles.barRow}>
        <Glass radius={34} style={styles.bar}>
          <Animated.View pointerEvents="none" style={[styles.lens, lensStyle]}>
            <GlassSurface radius={26} interactive style={styles.lensGlass} tint={c.blueSoft} />
          </Animated.View>
          <View style={styles.inner}>
            {left.map(renderTab)}
            <View style={styles.centerSlot} />
            {right.map(renderTab)}
          </View>
        </Glass>
        <View pointerEvents="box-none" style={styles.centerWrap}>
          <Pressable
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              router.push('/log');
            }}
            accessibilityRole="button"
            accessibilityLabel="Log food or a workout"
          >
            <GlassSurface radius={29} interactive tint={c.blue} style={styles.plus}>
              <View style={styles.plusInner}>
                <Icon name="plus" size={26} color={c.onBlue} weight="bold" />
              </View>
            </GlassSurface>
          </Pressable>
          <Txt variant="caption" color="blue" style={styles.plusLabel}>
            Log
          </Txt>
        </View>
      </GlassGroup>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16 },
  barRow: { justifyContent: 'center' },
  bar: { height: 68 },
  inner: { flex: 1, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, height: '100%' },
  label: { fontSize: 11 },
  centerSlot: { width: 72 },
  centerWrap: { position: 'absolute', left: 0, right: 0, top: -14, alignItems: 'center' },
  plus: { width: 58, height: 58 },
  plusInner: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  lens: { position: 'absolute', top: 6, bottom: 6, left: 0 },
  lensGlass: { flex: 1 },
  plusLabel: { fontSize: 11, fontWeight: '600', marginTop: 3 },
  avatar: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
});
