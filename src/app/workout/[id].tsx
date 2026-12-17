import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActionSheetIOS, Alert, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { RouteMap } from '@/components/RouteMap';
import { Backdrop, Button, Card, Icon, ListRow, Txt, toast, TopFade } from '@/components/ui';
import { WORKOUT_META } from '@/components/workoutMeta';
import { formatDayLabel, formatTime } from '@/domain/dates';
import { formatKm, formatMinutes, formatPace, formatSpeed, gpsCoverage, intervalSeconds, routeStats } from '@/domain/geo';
import type { RoutePoint } from '@/domain/types';
import { useActivity } from '@/store/activity';
import { deleteWorkoutRoute, useApp } from '@/store/app';
import { loadRoute } from '@/store/storage';
import { pickPhoto } from '@/services/photo';
import { fillGpsGaps } from '@/services/tracker';
import { deleteWorkoutPhoto, keepWorkoutPhoto, workoutPhotoUri } from '@/services/workoutPhotos';
import { useColors } from '@/theme';

export default function WorkoutDetailScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const w = useApp((s) => s.workouts.find((x) => x.id === id));
  const overlap = useActivity((s) => (id ? s.windows[id] : undefined));
  const [points, setPoints] = useState<RoutePoint[]>([]);

  useEffect(() => {
    if (w?.hasRoute) loadRoute(w.id).then(setPoints);
  }, [w?.id, w?.hasRoute]);

  if (!w) {
    return (
      <View style={[styles.flex, { paddingTop: insets.top + 20, paddingHorizontal: 20 }]}>
      <Backdrop />
        <Pressable onPress={() => router.back()} hitSlop={10}>
          <Txt variant="body" color="blue">
            Back
          </Txt>
        </Pressable>
        <Txt variant="sub" center style={{ marginTop: 40 }}>
          This workout was deleted.
        </Txt>
      </View>
    );
  }

  const added = overlap != null ? Math.max(0, w.kcal - overlap) : w.kcal;

  const remove = () =>
    Alert.alert(`Delete ${w.name}?`, 'It will be removed from your burned calories.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          const removed = useApp.getState().deleteWorkout(w.id);
          router.back();
          if (removed) {
            toast(`Deleted ${removed.name}`, {
              icon: 'trash',
              action: { label: 'Undo', onPress: () => useApp.getState().restoreWorkout(removed) },
            });
            // Route and photo are only removed for good once the undo window has passed.
            setTimeout(() => {
              if (useApp.getState().workouts.some((x) => x.id === removed.id)) return;
              deleteWorkoutRoute(removed.id);
              if (removed.photo) deleteWorkoutPhoto(removed.photo);
            }, 6000);
          }
        },
      },
    ]);

  const attachPhoto = () => {
    const pick = async (source: 'camera' | 'library') => {
      try {
        const p = await pickPhoto(source);
        if (!p) return;
        const old = w.photo;
        useApp.getState().updateWorkout(w.id, { photo: keepWorkoutPhoto(p.uri) });
        if (old) deleteWorkoutPhoto(old);
        toast('Photo saved with the workout', { icon: 'photo' });
      } catch (e) {
        Alert.alert('Couldn’t add the photo', (e as Error).message);
      }
    };
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        { options: ['Take photo', 'Choose from library', 'Cancel'], cancelButtonIndex: 2 },
        (i) => (i === 0 ? pick('camera') : i === 1 ? pick('library') : undefined),
      );
    } else pick('library');
  };

  const removePhoto = () =>
    Alert.alert('Remove the photo?', 'The workout and its numbers stay.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          const old = w.photo;
          useApp.getState().updateWorkout(w.id, { photo: undefined });
          if (old) deleteWorkoutPhoto(old);
        },
      },
    ]);

  const r = w.reading;

  // A recorded walk/run whose route covers much less than its duration: GPS missed part of it.
  const missedSec =
    w.source === 'tracked' && (w.type === 'walk' || w.type === 'run') && !w.estimatedM && points.length > 1
      ? intervalSeconds(gpsCoverage(points, w.startedAt, w.endedAt).gaps)
      : 0;
  const fillFromSteps = async () => {
    const weight = useApp.getState().profile.weightKg;
    const gpsOnly = routeStats(points, [], w.type, weight);
    const filled = await fillGpsGaps({ type: w.type, points, startedAt: w.startedAt, endedAt: w.endedAt, gpsDistanceM: gpsOnly.distanceM, gpsKcal: gpsOnly.kcal });
    if (!filled) {
      Alert.alert('Nothing to add', 'The iPhone has no step history for the missing part (it keeps about 7 days).');
      return;
    }
    useApp.getState().updateWorkout(w.id, {
      distanceM: Math.round(filled.distanceM),
      estimatedM: Math.round(filled.estimatedM),
      kcal: Math.round(filled.kcal),
    });
    toast(`Updated to ${formatKm(filled.distanceM)} km · ${Math.round(filled.kcal)} kcal`);
  };

  const stats = [
    { value: `${Math.round(w.kcal)}`, unit: 'kcal' },
    { value: `${Math.round(w.activeSec / 60)}`, unit: 'min' },
    ...(w.distanceM ? [{ value: formatKm(w.distanceM), unit: 'km' }] : []),
    ...(w.distanceM ? [w.type === 'cycle' ? { value: formatSpeed(w.distanceM, w.activeSec), unit: 'km/h' } : { value: formatPace(w.distanceM, w.activeSec), unit: 'avg /km' }] : []),
  ];

  return (
    <View style={styles.flex}>
      <Backdrop />
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 40 }]}>
        <Pressable onPress={() => router.back()} hitSlop={10} style={styles.back}>
          <Icon name="chevron.left" size={17} color={c.blue} weight="semibold" />
          <Txt variant="body" color="blue">
            Back
          </Txt>
        </Pressable>
        <Txt variant="title" style={{ marginTop: 10 }}>
          {w.name}
        </Txt>
        <Txt variant="sub">
          {formatDayLabel(w.startedAt)} · {formatTime(w.startedAt)}–{formatTime(w.endedAt)} · {w.source === 'tracked' ? 'Recorded' : 'Logged'}
        </Txt>

        <View style={styles.stats}>
          {stats.map((s, i) => (
            <View key={s.unit} style={[styles.stat, i > 0 && { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: c.hairline }]}>
              <Txt variant="serif" tabular>
                {s.value}
              </Txt>
              <Txt variant="caption">{s.unit}</Txt>
            </View>
          ))}
        </View>

        {w.hasRoute && points.length > 1 && <RouteMap points={points} style={styles.map} />}
        {missedSec >= 120 && (
          <Card padded style={styles.missed}>
            <Txt variant="bodyStrong">GPS missed {formatMinutes(missedSec)} of this {w.type}</Txt>
            <Txt variant="sub">The route only covers part of it, so distance and calories are too low. Your iPhone counted the steps for the rest.</Txt>
            <Button title="Fill in from steps" icon="shoeprints.fill" small onPress={fillFromSteps} />
          </Card>
        )}
        {!!w.estimatedM && w.estimatedM >= 50 && (
          <Txt variant="caption" style={styles.estimated}>
            GPS had no signal for part of this workout: {formatKm(w.estimatedM)} km of the distance comes from your steps.
          </Txt>
        )}

        {w.photo ? (
          <View style={styles.photoWrap}>
            <Image source={{ uri: workoutPhotoUri(w.photo) }} style={styles.photo} contentFit="cover" accessibilityLabel="Workout photo" />
            <View style={styles.photoActions}>
              <Pressable hitSlop={8} onPress={attachPhoto}>
                <Txt variant="label" color="blue">
                  Replace photo
                </Txt>
              </Pressable>
              <Pressable hitSlop={8} onPress={removePhoto}>
                <Txt variant="label" color="alert">
                  Remove
                </Txt>
              </Pressable>
            </View>
          </View>
        ) : (
          <Button title="Add a photo" icon="camera" kind="secondary" onPress={attachPhoto} style={{ marginTop: 22 }} />
        )}

        {r && (
          <>
            <Txt variant="section" style={styles.readingTitle}>
              From the {r.machine.toLowerCase()} display
            </Txt>
            <Card>
              {r.displayKcal != null && (
                <ListRow
                  title="Calories shown"
                  subtitle="Machine figure, includes resting energy"
                  right={<Txt variant="body" tabular>{Math.round(r.displayKcal)} kcal</Txt>}
                />
              )}
              {!!r.avgSpeed && <ListRow title="Average speed" right={<Txt variant="body" tabular>{r.avgSpeed}</Txt>} />}
              {r.inclinePct != null && <ListRow title="Incline" right={<Txt variant="body" tabular>{r.inclinePct}%</Txt>} />}
              {r.level != null && <ListRow title="Level" right={<Txt variant="body" tabular>{r.level}</Txt>} />}
              {r.avgHeartRate != null && <ListRow title="Average heart rate" right={<Txt variant="body" tabular>{Math.round(r.avgHeartRate)} bpm</Txt>} />}
              {!!r.notes && <ListRow title="Notes" subtitle={r.notes} numberOfLines={2} />}
            </Card>
          </>
        )}

        <Card style={{ marginTop: 22 }}>
          <ListRow title="Type" icon={WORKOUT_META[w.type].icon} tone="activity" right={<Txt variant="body">{WORKOUT_META[w.type].label}</Txt>} />
          {!!w.steps && <ListRow title="Steps" right={<Txt variant="body" tabular>{w.steps.toLocaleString()}</Txt>} />}
          {!!w.elevationGainM && <ListRow title="Climb" right={<Txt variant="body" tabular>{w.elevationGainM} m</Txt>} />}
          <ListRow title="Moving time" right={<Txt variant="body" tabular>{formatMinutes(w.activeSec)}</Txt>} />
          <ListRow
            title="Added to burned today"
            subtitle={
              overlap != null && overlap > 0
                ? `Apple Health had already counted ${Math.round(overlap)} kcal of it · not counted in your budget`
                : 'For information · not counted in your budget'
            }
            right={
              <Txt variant="bodyStrong" tabular color="activity">
                {Math.round(added)} kcal
              </Txt>
            }
          />
        </Card>

        <Button title="Delete workout" kind="danger" icon="trash" onPress={remove} style={{ marginTop: 24 }} />
      </ScrollView>
      <TopFade />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingHorizontal: 20 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 44 },
  stats: { flexDirection: 'row', marginTop: 22 },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  map: { height: 260, marginTop: 22 },
  estimated: { marginTop: 10, paddingHorizontal: 4 },
  missed: { marginTop: 14, gap: 8 },
  photoWrap: { marginTop: 22, gap: 10 },
  photo: { width: '100%', aspectRatio: 3 / 4, borderRadius: 22, borderCurve: 'continuous' },
  photoActions: { flexDirection: 'row', gap: 20, paddingHorizontal: 4 },
  readingTitle: { marginTop: 24, marginBottom: 10, paddingHorizontal: 4 },
});
