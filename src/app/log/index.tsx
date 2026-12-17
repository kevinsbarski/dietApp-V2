import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { QuickAddButton } from '@/components/QuickAddButton';
import { Backdrop, Button, Card, Field, Icon, ListRow, SectionHeader, Segmented, SheetHeader, Txt, toast, GlassSurface } from '@/components/ui';
import { CATEGORY_ICON } from '@/components/workoutMeta';
import { formatDayLabel, isSameDay } from '@/domain/dates';
import { fromTotals, kcalOf, sumNutrients } from '@/domain/nutrition';
import { categoryForTime, uid } from '@/domain/seed';
import type { FoodEntry, SavedMeal } from '@/domain/types';
import { defaultLogTime, useDraft } from '@/features/meal/draft';
import { WorkoutStarter } from '@/features/workout/WorkoutStarter';
import { AiError, analyzeMeal } from '@/services/ai';
import { pickPhoto, type PickedPhoto } from '@/services/photo';
import { useApp } from '@/store/app';
import { setViewDay, useViewDay } from '@/store/view';
import { useColors } from '@/theme';
import { useToday } from '@/store/clock';

const IN = FadeIn.duration(180);
const OUT = FadeOut.duration(140);

export default function LogScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const viewDay = useViewDay((s) => s.day);
  const [mode, setMode] = useState<'meal' | 'workout'>('meal');
  const [text, setText] = useState('');
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AiError | Error | null>(null);
  const [query, setQuery] = useState('');
  const abort = useRef<AbortController | null>(null);
  const savedMeals = useApp((s) => s.savedMeals);
  const entries = useApp((s) => s.entries);
  const today = useToday();
  const isToday = isSameDay(viewDay, today);

  const saved = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...savedMeals]
      .filter((m) => !q || m.name.toLowerCase().includes(q) || (m.note ?? '').toLowerCase().includes(q))
      .sort((a, b) => Number(b.favorite) - Number(a.favorite) || (b.lastLoggedAt ?? 0) - (a.lastLoggedAt ?? 0) || a.name.localeCompare(b.name));
  }, [savedMeals, query]);

  // Recent = distinct by name, newest first, excluding things that are saved meals already.
  const recent = useMemo(() => {
    const savedNames = new Set(savedMeals.map((m) => m.name.toLowerCase()));
    const seen = new Set<string>();
    const out: FoodEntry[] = [];
    for (const e of [...entries].sort((a, b) => b.eatenAt - a.eatenAt)) {
      const key = e.name.trim().toLowerCase();
      if (seen.has(key) || savedNames.has(key)) continue;
      seen.add(key);
      out.push(e);
      if (out.length >= 8) break;
    }
    return out;
  }, [entries, savedMeals]);

  const estimate = async () => {
    setError(null);
    setBusy(true);
    abort.current = new AbortController();
    try {
      const result = await analyzeMeal({
        text,
        image: photo ? { base64: photo.base64, mediaType: 'image/jpeg' } : undefined,
        signal: abort.current.signal,
      });
      const eatenAt = defaultLogTime(viewDay);
      useDraft.setState({
        draft: {
          name: result.name,
          note: result.summary,
          category: categoryForTime(eatenAt),
          eatenAt,
          ingredients: result.ingredients,
          aiNotes: result.notes,
          source: photo ? 'ai-photo' : 'ai-text',
        },
        photoUri: photo?.uri ?? null,
      });
      router.push('/log/review');
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setError(e as Error);
    } finally {
      setBusy(false);
      abort.current = null;
    }
  };

  const manual = () => {
    const eatenAt = defaultLogTime(viewDay);
    useDraft.setState({
      draft: {
        name: text.trim(),
        category: categoryForTime(eatenAt),
        eatenAt,
        ingredients: [fromTotals({ id: uid(), name: text.trim() || '', amount: 1, unit: 'serving' }, { kcal: 0, protein: 0, carbs: 0, fat: 0 })],
        source: 'manual',
      },
      photoUri: null,
    });
    router.push({ pathname: '/log/review', params: { manual: '1' } });
  };

  const openSaved = (m: SavedMeal) => {
    const eatenAt = defaultLogTime(viewDay);
    useDraft.setState({
      draft: {
        name: m.name,
        note: m.note,
        category: m.category,
        eatenAt,
        ingredients: m.ingredients.map((i) => ({ ...i, id: uid() })),
        source: 'saved',
      },
      photoUri: null,
    });
    router.push({ pathname: '/log/review', params: { savedId: m.id } });
  };

  const quickSaved = (m: SavedMeal) => {
    const entry = useApp.getState().logSavedMeal(m.id, defaultLogTime(viewDay));
    if (entry) {
      toast(`Logged ${m.name} · ${kcalOf(m.ingredients)} kcal`, {
        action: { label: 'Undo', onPress: () => useApp.getState().deleteEntry(entry.id) },
      });
    }
  };

  const quickRecent = (e: FoodEntry) => {
    const entry = useApp.getState().relogEntry(e.id, defaultLogTime(viewDay));
    if (entry) {
      toast(`Logged ${e.name} · ${kcalOf(e.ingredients)} kcal`, {
        action: { label: 'Undo', onPress: () => useApp.getState().deleteEntry(entry.id) },
      });
    }
  };

  const choosePhoto = async (source: 'camera' | 'library') => {
    try {
      setError(null);
      const p = await pickPhoto(source);
      if (p) setPhoto(p);
    } catch (e) {
      setError(e as Error);
    }
  };

  const canEstimate = (text.trim().length > 1 || !!photo) && !busy;

  return (
    <View style={styles.flex}>
      <Backdrop />
      <SheetHeader title="Log" left={{ label: 'Close', onPress: () => router.back() }} />
      <View style={styles.segmentWrap}>
        <Segmented
          options={[
            { value: 'meal', label: 'Food' },
            { value: 'workout', label: 'Workout' },
          ]}
          value={mode}
          onChange={setMode}
        />
      </View>
      {!isToday && (
        <Pressable onPress={() => setViewDay(Date.now())} style={[styles.dayBanner, { backgroundColor: c.blueSoft }]}>
          <Icon name="calendar" size={14} color={c.blue} />
          <Txt variant="label" color="blue" style={{ flex: 1 }}>
            Logging to {formatDayLabel(viewDay)}
          </Txt>
          <Txt variant="label" color="blue" style={{ fontWeight: '700' }}>
            Use today
          </Txt>
        </Pressable>
      )}

      {mode === 'workout' ? (
        <WorkoutStarter />
      ) : (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          automaticallyAdjustKeyboardInsets
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 40 }]}
        >
          <GlassSurface radius={26} style={styles.composer}>
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder={'What did you eat?\n“2 eggs, toast with butter, coffee with milk”'}
              placeholderTextColor={c.text3}
              selectionColor={c.blue}
              multiline
              style={[styles.input, { color: c.text }]}
              accessibilityLabel="Describe your meal"
              editable={!busy}
            />
            {photo && (
              <Animated.View entering={IN} exiting={OUT} style={styles.photoWrap}>
                <Image source={{ uri: photo.uri }} style={styles.photo} contentFit="cover" />
                <Pressable onPress={() => setPhoto(null)} hitSlop={10} style={[styles.photoX, { backgroundColor: c.text }]}>
                  <Icon name="xmark" size={10} color={c.bg} weight="bold" />
                </Pressable>
              </Animated.View>
            )}
            <View style={styles.composerBar}>
              <Button title="" icon="camera" kind="secondary" small fill={false} onPress={() => choosePhoto('camera')} />
              <Button title="" icon="photo" kind="secondary" small fill={false} onPress={() => choosePhoto('library')} />
              <View style={styles.flex} />
              <Button
                title={busy ? 'Estimating…' : 'Estimate'}
                icon="sparkles"
                small
                loading={false}
                disabled={!canEstimate}
                onPress={estimate}
                haptic="light"
                fill={false}
              />
            </View>
          </GlassSurface>
          <Txt variant="caption" style={styles.tip}>
            Portions and cooking fat make the estimate accurate. Hebrew works too — tap the mic on the keyboard to dictate.
          </Txt>

          {busy && (
            <Animated.View entering={IN} exiting={OUT} style={styles.statusWrap}>
              <GlassSurface radius={18} style={styles.status}>
                <Icon name="sparkles" size={16} color={c.blue} />
                <Txt variant="sub" color="text" style={styles.flex}>
                  Breaking it into ingredients…
                </Txt>
                <Pressable onPress={() => abort.current?.abort()} hitSlop={8}>
                  <Txt variant="label" color="blue">
                    Cancel
                  </Txt>
                </Pressable>
              </GlassSurface>
            </Animated.View>
          )}

          {error && !busy && (
            <Animated.View entering={IN} style={[styles.status, styles.statusWrap, { backgroundColor: c.alertSoft, borderRadius: 18 }]}>
              <Icon name="exclamationmark.triangle" size={16} color={c.alert} />
              <Txt variant="sub" color="text" style={styles.flex}>
                {error.message}
              </Txt>
              {error instanceof AiError && error.kind === 'no-key' ? (
                <Pressable
                  onPress={() => {
                    router.back();
                    router.navigate('/profile');
                  }}
                  hitSlop={8}
                >
                  <Txt variant="label" color="blue">
                    Add key
                  </Txt>
                </Pressable>
              ) : (
                <Pressable onPress={estimate} hitSlop={8}>
                  <Txt variant="label" color="blue">
                    Retry
                  </Txt>
                </Pressable>
              )}
            </Animated.View>
          )}

          <Pressable onPress={manual} style={styles.manualWrap} accessibilityRole="button">
            <GlassSurface radius={24} interactive style={styles.manual}>
              <Icon name="square.and.pencil" size={18} color={c.text} />
              <View style={styles.flex}>
                <Txt variant="bodyStrong">Enter it yourself</Txt>
                <Txt variant="sub">Name and calories, or build it from ingredients</Txt>
              </View>
              <Icon name="chevron.right" size={13} color={c.text3} weight="semibold" />
            </GlassSurface>
          </Pressable>

          <SectionHeader title="Saved meals" />
          {savedMeals.length > 5 && (
            <Field
              value={query}
              onChangeText={setQuery}
              placeholder="Search saved meals"
              clearButtonMode="while-editing"
              containerStyle={{ marginBottom: 10 }}
              returnKeyType="search"
            />
          )}
          {saved.length === 0 ? (
            <Txt variant="sub" style={styles.empty}>
              {query ? 'No saved meal matches.' : 'Meals you save show up here for one-tap logging.'}
            </Txt>
          ) : (
            <Card>
              {saved.map((m) => {
                const n = sumNutrients(m.ingredients);
                return (
                  <ListRow
                    key={m.id}
                    icon={m.favorite ? 'star.fill' : (CATEGORY_ICON[m.category] ?? 'fork.knife')}
                    tone="food"
                    title={m.name}
                    subtitle={`${Math.round(n.kcal)} kcal · ${Math.round(n.protein)} g protein`}
                    onPress={() => openSaved(m)}
                    right={<QuickAddButton label={`Log ${m.name} now`} onPress={() => quickSaved(m)} />}
                  />
                );
              })}
            </Card>
          )}

          {recent.length > 0 && (
            <>
              <SectionHeader title="Recent" />
              <Card>
                {recent.map((e) => (
                  <ListRow
                    key={e.id}
                    icon={CATEGORY_ICON[e.category] ?? 'fork.knife'}
                    tone="food"
                    title={e.name}
                    subtitle={`${kcalOf(e.ingredients)} kcal · ${formatDayLabel(e.eatenAt)}`}
                    right={<QuickAddButton label={`Log ${e.name} again`} onPress={() => quickRecent(e)} />}
                  />
                ))}
              </Card>
            </>
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  segmentWrap: { paddingHorizontal: 20, paddingBottom: 8 },
  dayBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 20, marginBottom: 6, padding: 10, borderRadius: 12 },
  content: { paddingHorizontal: 20, paddingTop: 8 },
  composer: { padding: 14, gap: 12 },
  input: { fontSize: 17, lineHeight: 23, minHeight: 92, textAlignVertical: 'top' },
  composerBar: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  round: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  photoWrap: { alignSelf: 'flex-start' },
  photo: { width: 96, height: 96, borderRadius: 14 },
  photoX: { position: 'absolute', top: -6, right: -6, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  tip: { marginTop: 8, paddingHorizontal: 4 },
  statusWrap: { marginTop: 14 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14 },
  manualWrap: { marginTop: 16 },
  manual: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  empty: { paddingHorizontal: 4 },
});
