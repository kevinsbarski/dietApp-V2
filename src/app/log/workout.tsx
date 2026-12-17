import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router, useNavigation } from 'expo-router';
import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TimePicker } from '@/components/TimePicker';
import {
  Backdrop,
  Button,
  Card,
  Field,
  GlassSurface,
  Icon,
  NumberField,
  PressableScale,
  SectionHeader,
  Segmented,
  SheetHeader,
  Stepper,
  Txt,
  toast,
} from '@/components/ui';
import { WORKOUT_META, WORKOUT_TYPES } from '@/components/workoutMeta';
import { activeFromDisplay, bmr, MET, metActiveKcal } from '@/domain/energy';
import type { Intensity, MachineReading, WorkoutType } from '@/domain/types';
import { defaultLogTime } from '@/features/meal/draft';
import { AiError, readWorkoutPhoto } from '@/services/ai';
import { pickPhoto, type PickedPhoto } from '@/services/photo';
import { deleteWorkoutPhoto, keepWorkoutPhoto } from '@/services/workoutPhotos';
import { useApp } from '@/store/app';
import { useViewDay } from '@/store/view';
import { EASE_OUT, useColors } from '@/theme';

const DISTANCE_TYPES: WorkoutType[] = ['walk', 'run', 'cycle', 'swim'];
const IN = FadeIn.duration(200).easing(EASE_OUT);
const OUT = FadeOut.duration(150);

type ReadState = { status: 'idle' | 'reading' | 'done' } | { status: 'error'; message: string; noKey?: boolean };

/** The stats a reading found, as short chips ("32 min", "3.10 km", "320 kcal shown"). */
function readingChips(r: MachineReading): string[] {
  const out: string[] = [];
  if (r.durationMin) out.push(`${Math.round(r.durationMin)} min`);
  if (r.distanceKm) out.push(`${r.distanceKm.toFixed(2)} km`);
  if (r.displayKcal) out.push(`${Math.round(r.displayKcal)} kcal shown`);
  if (r.avgSpeed) out.push(r.avgSpeed);
  if (r.inclinePct) out.push(`${r.inclinePct}% incline`);
  if (r.level) out.push(`level ${r.level}`);
  if (r.avgHeartRate) out.push(`${Math.round(r.avgHeartRate)} bpm`);
  return out;
}

export default function LogWorkoutScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const profile = useApp((s) => s.profile);
  const weight = profile.weightKg;
  const viewDay = useViewDay((s) => s.day);
  const [type, setType] = useState<WorkoutType>('strength');
  const [name, setName] = useState('');
  const [minutes, setMinutes] = useState(45);
  const [intensity, setIntensity] = useState<Intensity>('medium');
  const [distanceKm, setDistanceKm] = useState(0);
  const [start, setStart] = useState(() => defaultLogTime(viewDay) - 45 * 60_000);
  const [kcalOverride, setKcalOverride] = useState<number | null>(null);
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const [reading, setReading] = useState<MachineReading | null>(null);
  const [readState, setReadState] = useState<ReadState>({ status: 'idle' });
  const abort = useRef<AbortController | null>(null);

  const estimate = Math.round(metActiveKcal(type, intensity, minutes, weight));
  const resting = bmr(profile);
  // A machine's calories are gross; the resting share for the duration comes off so it matches
  // the app's other burned numbers (active calories).
  const fromDisplay = reading?.displayKcal ? Math.round(activeFromDisplay(reading.displayKcal, minutes, resting)) : null;
  const kcal = kcalOverride ?? fromDisplay ?? estimate;

  const applyReading = (r: MachineReading) => {
    setReading(r);
    setKcalOverride(null);
    if (r.type) setType(r.type);
    setName((n) => n || r.machine);
    if (r.durationMin) {
      const m = Math.max(1, Math.round(r.durationMin));
      setMinutes(m);
      setStart(defaultLogTime(viewDay) - m * 60_000);
    }
    if (r.distanceKm) setDistanceKm(Math.round(r.distanceKm * 100) / 100);
  };

  const read = async (p: PickedPhoto) => {
    setReadState({ status: 'reading' });
    abort.current = new AbortController();
    try {
      const r = await readWorkoutPhoto({ image: { base64: p.base64, mediaType: 'image/jpeg' }, signal: abort.current.signal });
      applyReading(r);
      setReadState({ status: 'done' });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e) {
      if ((e as Error).name === 'AbortError') {
        setReadState({ status: 'idle' });
        return;
      }
      const noKey = e instanceof AiError && e.kind === 'no-key';
      setReadState({
        status: 'error',
        noKey,
        message: noKey
          ? 'Photo attached. Add your Anthropic API key in Profile to read the numbers automatically — or type them below.'
          : (e as Error).message,
      });
    } finally {
      abort.current = null;
    }
  };

  const choosePhoto = async (source: 'camera' | 'library') => {
    try {
      const p = await pickPhoto(source);
      if (!p) return;
      setPhoto(p);
      setReading(null);
      read(p);
    } catch (e) {
      setReadState({ status: 'error', message: (e as Error).message });
    }
  };

  const removePhoto = () => {
    abort.current?.abort();
    setPhoto(null);
    setReading(null);
    setReadState({ status: 'idle' });
  };

  const save = async () => {
    const label = name.trim() || WORKOUT_META[type].label;
    const photoName = photo ? keepWorkoutPhoto(photo.uri) : undefined;
    const w = await useApp.getState().addWorkout({
      type,
      name: label,
      startedAt: start,
      endedAt: start + minutes * 60_000,
      activeSec: minutes * 60,
      distanceM: DISTANCE_TYPES.includes(type) && distanceKm > 0 ? distanceKm * 1000 : undefined,
      kcal,
      intensity,
      source: 'manual',
      hasRoute: false,
      photo: photoName,
      reading: reading ?? undefined,
    });
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    navigation.getParent()?.goBack();
    toast(`Logged ${label} · ${kcal} kcal burned`, {
      haptic: false,
      action: {
        label: 'Undo',
        onPress: () => {
          const removed = useApp.getState().deleteWorkout(w.id);
          if (removed?.photo) deleteWorkoutPhoto(removed.photo);
        },
      },
    });
  };

  return (
    <View style={styles.flex}>
      <Backdrop />
      <SheetHeader title="Log a workout" left={{ label: 'Back', onPress: () => router.back() }} right={{ label: 'Save', onPress: save, disabled: minutes <= 0 }} />
      <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 40 }]}>
        <GlassSurface radius={24} style={styles.photoCard}>
          {photo ? (
            <View style={styles.photoRow}>
              <Animated.View entering={IN}>
                <Image source={{ uri: photo.uri }} style={styles.photo} contentFit="cover" accessibilityLabel="Attached workout photo" />
              </Animated.View>
              <View style={styles.flex}>
                {readState.status === 'reading' && (
                  <Animated.View entering={IN} exiting={OUT} style={styles.readingRow}>
                    <ActivityIndicator color={c.activity} />
                    <Txt variant="sub" color="text" style={styles.flex}>
                      Reading the display…
                    </Txt>
                  </Animated.View>
                )}
                {readState.status === 'done' && reading && (
                  <Animated.View entering={IN} style={styles.readingInfo}>
                    <Txt variant="bodyStrong">{reading.machine}</Txt>
                    <View style={styles.chips}>
                      {readingChips(reading).map((chip) => (
                        <View key={chip} style={[styles.chip, { backgroundColor: c.activitySoft }]}>
                          <Txt variant="caption" color="activity" style={styles.chipText}>
                            {chip}
                          </Txt>
                        </View>
                      ))}
                    </View>
                    <Txt variant="caption">
                      Filled in below{reading.confidence < 0.6 ? ' — the photo was hard to read, so check the numbers' : ''}.
                    </Txt>
                  </Animated.View>
                )}
                {readState.status === 'error' && (
                  <Animated.View entering={IN} style={styles.readingInfo}>
                    <Txt variant="sub" color="text">
                      {readState.message}
                    </Txt>
                    {readState.noKey ? (
                      <Pressable
                        hitSlop={8}
                        onPress={() => {
                          navigation.getParent()?.goBack();
                          router.navigate('/profile');
                        }}
                      >
                        <Txt variant="label" color="blue">
                          Add key
                        </Txt>
                      </Pressable>
                    ) : (
                      <Pressable hitSlop={8} onPress={() => read(photo)}>
                        <Txt variant="label" color="blue">
                          Try reading again
                        </Txt>
                      </Pressable>
                    )}
                  </Animated.View>
                )}
                <View style={styles.photoActions}>
                  <Pressable hitSlop={8} onPress={() => choosePhoto('camera')}>
                    <Txt variant="label" color="blue">
                      Retake
                    </Txt>
                  </Pressable>
                  <Pressable hitSlop={8} onPress={removePhoto}>
                    <Txt variant="label" color="alert">
                      Remove
                    </Txt>
                  </Pressable>
                </View>
              </View>
            </View>
          ) : (
            <View style={styles.emptyPhoto}>
              <View style={styles.photoIntro}>
                <Icon name="camera.viewfinder" size={22} color={c.activity} />
                <View style={styles.flex}>
                  <Txt variant="bodyStrong">Photo of the machine display</Txt>
                  <Txt variant="sub">Optional. Snap the treadmill, bike or app summary — time, distance and calories are filled in, and the photo is kept with the workout.</Txt>
                </View>
              </View>
              <View style={styles.photoButtons}>
                <Button title="Take photo" icon="camera" kind="secondary" small onPress={() => choosePhoto('camera')} style={styles.flex} />
                <Button title="Choose" icon="photo" kind="secondary" small onPress={() => choosePhoto('library')} style={styles.flex} />
              </View>
              {readState.status === 'error' && (
                <Txt variant="caption" color="alert">
                  {readState.message}
                </Txt>
              )}
            </View>
          )}
        </GlassSurface>

        <View style={styles.grid}>
          {WORKOUT_TYPES.map((t) => {
            const selected = t === type;
            return (
              <PressableScale
                key={t}
                haptic="selection"
                onPress={() => {
                  setType(t);
                  setKcalOverride(null);
                }}
                style={styles.typeWrap}
                accessibilityState={{ selected }}
                accessibilityLabel={WORKOUT_META[t].label}
              >
                <GlassSurface radius={30} interactive tint={selected ? c.activity : undefined} style={styles.type}>
                  <View style={styles.typeInner}>
                    <Icon name={WORKOUT_META[t].icon} size={24} color={selected ? '#FFFFFF' : c.text2} />
                  </View>
                </GlassSurface>
                <Txt variant="label" color={selected ? 'text' : 'text2'}>
                  {WORKOUT_META[t].label}
                </Txt>
              </PressableScale>
            );
          })}
        </View>

        <Field label="Name" value={name} onChangeText={setName} placeholder={WORKOUT_META[type].label} containerStyle={{ marginTop: 20 }} />

        <SectionHeader title="When and how long" />
        <Card padded style={styles.card}>
          <View style={styles.between}>
            <Txt variant="bodyStrong">Started</Txt>
            <TimePicker value={start} onChange={setStart} withDate />
          </View>
          <View style={styles.between}>
            <View style={styles.flex}>
              <Txt variant="bodyStrong">Duration</Txt>
              <Txt variant="sub" tabular>
                {minutes} min
              </Txt>
            </View>
            <NumberField
              value={minutes}
              onChange={(m) => {
                setMinutes(Math.min(600, m));
                setKcalOverride(null);
              }}
              containerStyle={styles.small}
              accessibilityLabel="Minutes"
            />
            <Stepper
              value={minutes}
              step={5}
              min={5}
              onChange={(m) => {
                setMinutes(m);
                setKcalOverride(null);
              }}
            />
          </View>
          <View>
            <Txt variant="bodyStrong" style={{ marginBottom: 8 }}>
              Intensity
            </Txt>
            <Segmented
              options={[
                { value: 'low', label: 'Easy' },
                { value: 'medium', label: 'Moderate' },
                { value: 'high', label: 'Hard' },
              ]}
              value={intensity}
              onChange={(i) => {
                setIntensity(i);
                setKcalOverride(null);
              }}
            />
          </View>
          {DISTANCE_TYPES.includes(type) && (
            <View style={styles.between}>
              <Txt variant="bodyStrong" style={styles.flex}>
                Distance
              </Txt>
              <NumberField value={distanceKm} digits={2} onChange={setDistanceKm} suffix="km" containerStyle={styles.medium} accessibilityLabel="Distance in km" />
            </View>
          )}
        </Card>

        <SectionHeader title="Calories burned" />
        <Card padded style={styles.card}>
          <View style={styles.between}>
            <View style={styles.flex}>
              <Txt variant="hero" tabular color="activity">
                {kcal}
              </Txt>
              <Txt variant="sub">
                active kcal{kcalOverride != null ? ' · your number' : fromDisplay != null ? ' · from the display' : ''}
              </Txt>
            </View>
            <NumberField value={kcal} onChange={(v) => setKcalOverride(v)} containerStyle={styles.medium} accessibilityLabel="Calories burned" />
          </View>
          <Txt variant="caption">
            {fromDisplay != null && reading?.displayKcal
              ? `The display showed ${Math.round(reading.displayKcal)} kcal. Machines count the ~${Math.round((resting * minutes) / 1440)} kcal you’d burn resting anyway; without it that’s ${fromDisplay} active kcal.`
              : `Estimate: (${MET[type][intensity].toFixed(1)} MET − 1 resting) × ${Math.round(weight)} kg × ${(minutes / 60).toFixed(2)} h = ${estimate} kcal. If a watch measured it, type its active calories instead.`}{' '}
            Shown as calories burned for information — it doesn’t change your calorie budget.
          </Txt>
          {kcalOverride != null && (
            <Button
              title={fromDisplay != null ? 'Use the display’s number' : 'Use the estimate'}
              kind="plain"
              small
              onPress={() => setKcalOverride(null)}
              style={{ alignSelf: 'flex-start', paddingHorizontal: 0 }}
            />
          )}
        </Card>

        <Button title={`Save · ${kcal} kcal burned`} onPress={save} style={{ marginTop: 24 }} haptic="light" />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 8 },
  photoCard: { padding: 14, marginBottom: 20 },
  emptyPhoto: { gap: 12 },
  photoIntro: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  photoButtons: { flexDirection: 'row', gap: 10 },
  photoRow: { flexDirection: 'row', gap: 14 },
  photo: { width: 96, height: 128, borderRadius: 14, borderCurve: 'continuous' },
  readingRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40 },
  readingInfo: { gap: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  chipText: { fontWeight: '600' },
  photoActions: { flexDirection: 'row', gap: 18, marginTop: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 14, justifyContent: 'space-between' },
  typeWrap: { width: '23%', alignItems: 'center', gap: 6 },
  type: { width: 60, height: 60 },
  typeInner: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  card: { gap: 16 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  small: { width: 76 },
  medium: { width: 110 },
});
