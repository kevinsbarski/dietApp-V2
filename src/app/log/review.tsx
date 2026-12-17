import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';

import { Backdrop, Button, SheetHeader, Txt, toast, GlassBar } from '@/components/ui';
import { correctionsFrom } from '@/domain/ai';
import { formatDayLabel, isSameDay } from '@/domain/dates';
import { kcalOf } from '@/domain/nutrition';
import { useDraft, type MealDraft } from '@/features/meal/draft';
import { MealEditor } from '@/features/meal/MealEditor';
import { useApp } from '@/store/app';
import { useColors } from '@/theme';
import { useToday } from '@/store/clock';

export default function ReviewScreen() {
  const c = useColors();
  const today = useToday();
  const navigation = useNavigation();
  const params = useLocalSearchParams<{ manual?: string; savedId?: string }>();
  const initial = useDraft((s) => s.draft);
  const photoUri = useDraft((s) => s.photoUri);
  const [draft, setDraft] = useState<MealDraft | null>(initial);
  const [alsoSave, setAlsoSave] = useState(false);
  const savedMeal = useApp((s) => (params.savedId ? s.savedMeals.find((m) => m.id === params.savedId) : undefined));

  if (!draft) {
    return (
      <View style={styles.flex}>
      <Backdrop />
        <SheetHeader title="Review" left={{ label: 'Back', onPress: () => router.back() }} />
      </View>
    );
  }

  const kcal = kcalOf(draft.ingredients);
  const name = draft.name.trim() || draft.ingredients[0]?.name || 'Meal';
  const isAi = draft.source === 'ai-text' || draft.source === 'ai-photo';
  const title = isAi ? 'Review estimate' : params.savedId ? 'Log saved meal' : 'New meal';

  const closeSheet = () => navigation.getParent()?.goBack();

  const learn = () => {
    if (!isAi) return;
    const learned = correctionsFrom(draft.ingredients);
    if (learned.length) useApp.getState().addCorrections(learned);
  };

  const saveToMeals = () => {
    const store = useApp.getState();
    if (savedMeal) {
      store.saveMeal({ id: savedMeal.id, name, note: draft.note, category: draft.category, ingredients: draft.ingredients });
    } else {
      store.saveMeal({ name, note: draft.note, category: draft.category, ingredients: draft.ingredients });
    }
  };

  const log = () => {
    const store = useApp.getState();
    const entry = store.addEntry({
      name,
      note: draft.note,
      eatenAt: draft.eatenAt,
      category: draft.category,
      ingredients: draft.ingredients,
      source: draft.source,
      savedMealId: savedMeal?.id,
    });
    if (savedMeal) {
      useApp.setState((s) => ({
        savedMeals: s.savedMeals.map((m) => (m.id === savedMeal.id ? { ...m, logCount: m.logCount + 1, lastLoggedAt: Date.now() } : m)),
      }));
    }
    learn();
    if (alsoSave) saveToMeals();
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    useDraft.setState({ draft: null, photoUri: null });
    closeSheet();
    const day = isSameDay(draft.eatenAt, Date.now()) ? '' : ` to ${formatDayLabel(draft.eatenAt)}`;
    toast(`Logged ${name}${day} · ${kcal} kcal`, {
      haptic: false,
      action: { label: 'Undo', onPress: () => useApp.getState().deleteEntry(entry.id) },
    });
  };

  const saveOnly = () => {
    learn();
    saveToMeals();
    toast(savedMeal ? `Updated “${name}”` : `Saved “${name}” to Meals`, { icon: 'bookmark.fill' });
    router.back();
  };

  return (
    <View style={styles.flex}>
      <Backdrop />
      <SheetHeader title={title} left={{ label: 'Back', onPress: () => router.back() }} />
      <View style={styles.flex}>
        <MealEditor
          draft={draft}
          onChange={setDraft}
          photoUri={photoUri}
          startExpanded={params.manual === '1'}
          withDate={!isSameDay(draft.eatenAt, today)}
        />
      </View>
      <GlassBar>
        <View style={styles.toggle}>
          <Txt variant="body" style={styles.flex}>
            {savedMeal ? 'Also update the saved meal' : 'Also save to Meals'}
          </Txt>
          <Switch value={alsoSave} onValueChange={setAlsoSave} trackColor={{ true: c.blue }} />
        </View>
        <View style={styles.actions}>
          <Button title={savedMeal ? 'Update only' : 'Save only'} kind="secondary" onPress={saveOnly} fill={false} style={styles.secondary} />
          <Button title={`Log · ${kcal.toLocaleString()} kcal`} onPress={log} style={styles.flex} disabled={draft.ingredients.length === 0} />
        </View>
      </GlassBar>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bottom: { paddingHorizontal: 20, paddingTop: 12, gap: 12, borderTopWidth: StyleSheet.hairlineWidth },
  toggle: { flexDirection: 'row', alignItems: 'center' },
  actions: { flexDirection: 'row', gap: 10 },
  secondary: { paddingHorizontal: 16 },
});
