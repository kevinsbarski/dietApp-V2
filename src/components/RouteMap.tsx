import { useEffect, useMemo, useRef } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';

import { regionFor } from '@/domain/geo';
import type { RoutePoint } from '@/domain/types';
import { useColors, useIsDark } from '@/theme';

type Props = {
  points: readonly RoutePoint[];
  live?: boolean;
  dark?: boolean;
  style?: StyleProp<ViewStyle>;
  interactive?: boolean;
};

/** Apple Maps with the route in teal; start/end dots on finished routes, follows you while live. */
export function RouteMap({ points, live, dark, style, interactive = true }: Props) {
  const c = useColors();
  const systemDark = useIsDark();
  const ref = useRef<MapView>(null);
  const coords = useMemo(() => points.map(([latitude, longitude]) => ({ latitude, longitude })), [points]);
  const initial = useMemo(() => regionFor(points) ?? undefined, []); // eslint-disable-line react-hooks/exhaustive-deps

  // While live, keep the newest fix centred at street level (followsUserLocation alone stays zoomed out).
  const last = coords[coords.length - 1];
  useEffect(() => {
    if (!live || !last) return;
    ref.current?.animateToRegion({ ...last, latitudeDelta: 0.004, longitudeDelta: 0.004 }, 400);
  }, [live, last?.latitude, last?.longitude]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (live || coords.length < 2) return;
    const t = setTimeout(() => {
      ref.current?.fitToCoordinates(coords, { edgePadding: { top: 40, right: 40, bottom: 40, left: 40 }, animated: false });
    }, 50);
    return () => clearTimeout(t);
  }, [coords, live]);

  const start = coords[0];
  const end = coords[coords.length - 1];

  return (
    <View style={[styles.wrap, style]}>
      <MapView
        ref={ref}
        style={StyleSheet.absoluteFill}
        initialRegion={initial}
        showsUserLocation={live}
        followsUserLocation={live}
        userInterfaceStyle={dark || systemDark ? 'dark' : 'light'}
        showsCompass={false}
        showsPointsOfInterests={false}
        pitchEnabled={false}
        rotateEnabled={false}
        scrollEnabled={interactive}
        zoomEnabled={interactive}
        toolbarEnabled={false}
      >
        {coords.length > 1 && <Polyline coordinates={coords} strokeColor={c.activity} strokeWidth={5} lineCap="round" lineJoin="round" />}
        {!live && start && (
          <Marker coordinate={start} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
            <View style={[styles.dot, { backgroundColor: c.activity }]} />
          </Marker>
        )}
        {!live && end && coords.length > 1 && (
          <Marker coordinate={end} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
            <View style={[styles.dot, { backgroundColor: c.text }]} />
          </Marker>
        )}
      </MapView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { overflow: 'hidden', borderRadius: 20, borderCurve: 'continuous' },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 3, borderColor: '#FFFFFF' },
});
