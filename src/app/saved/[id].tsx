import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { Backdrop, Button, SheetHeader, Txt, ToastHost, toast, GlassBar } from '@/components/ui';
import { kcalOf, fromTotals } from '@/domain/nutrition';
import { uid } from '@/domain/seed';
import type { MealDraft } from '@/features/meal/draft';
import { MealEditor } from '@/features/meal/MealEditor';
import { useApp } from '@/store/app';

export default function SavedMealScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = id === 'new';
  const meal = useApp((s) => s.savedMeals.find((m) => m.id === id));
  const [draft, setDraft] = useState<MealDraft | null>(() => {
    if (isNew) {
      return {
        name: '',
        category: 'lunch',
        eatenAt: Date.now(),
        ingredients: [fromTotals({ id: uid(), name: '', amount: 100, unit: 'g' }, { kcal: 0, protein: 0, carbs: 0, fat: 0 })],
        source: 'manual',
      };
    }
    return meal
      ? { name: meal.name, note: meal.note, category: meal.category, eatenAt: Date.now(), ingredients: meal.ingredients, source: 'saved' }
      : null;
  });

  if (!draft || (!isNew && !meal)) {
    return (
      <View style={styles.flex}>
      <Backdrop />
        <SheetHeader title="Saved meal" left={{ label: 'Close', onPress: () => router.back() }} />
        <Txt variant="sub" center style={{ marginTop: 40 }}>
          This meal was deleted.
        </Txt>
      </View>
    );
  }

  const name = draft.name.trim();
  const persist = () =>
    useApp.getState().saveMeal({ id: meal?.id, name: name || 'Meal', note: draft.note, category: draft.category, ingredients: draft.ingredients });

  const save = () => {
    persist();
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    router.back();
    toast(isNew ? `Saved “${name || 'Meal'}” to Meals` : `Updated “${name || 'Meal'}”`, { icon: 'bookmark.fill', haptic: false });
  };

  const eatNow = () => {
    const saved = persist();
    const entry = useApp.getState().logSavedMeal(saved.id, Date.now());
    router.back();
    if (entry) {
      toast(`Logged ${saved.name} · ${kcalOf(saved.ingredients)} kcal`, {
        action: { label: 'Undo', onPress: () => useApp.getState().deleteEntry(entry.id) },
      });
    }
  };

  const remove = () => {
    if (!meal) return;
    Alert.alert(`Delete ${meal.name}?`, 'Meals you already logged stay in your history.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          const removed = useApp.getState().deleteSavedMeal(meal.id);
          router.back();
          if (removed) toast(`Deleted ${removed.name}`, { icon: 'trash', action: { label: 'Undo', onPress: () => useApp.getState().restoreSavedMeal(removed) } });
        },
      },
    ]);
  };

  return (
    <View style={styles.flex}>
      <Backdrop />
      <SheetHeader
        title={isNew ? 'New meal' : 'Saved meal'}
        left={{ label: 'Cancel', onPress: () => router.back() }}
        right={{ label: 'Save', onPress: save, disabled: !name }}
      />
      <View style={styles.flex}>
        <MealEditor draft={draft} onChange={setDraft} showTime={false} startExpanded={isNew} />
      </View>
      <GlassBar style={styles.bottomRow}>
        {meal && (
          <>
            <Button
              title={meal.favorite ? 'Favorited' : 'Favorite'}
              icon={meal.favorite ? 'star.fill' : 'star'}
              kind="secondary"
              small
              onPress={() => useApp.getState().toggleFavorite(meal.id)}
            />
            <Button title="" icon="trash" kind="danger" small onPress={remove} />
          </>
        )}
        <Button title={`Eat now · ${kcalOf(draft.ingredients)} kcal`} small onPress={eatNow} style={styles.flex} disabled={!name} haptic="light" />
      </GlassBar>
      <ToastHost bottomOffset={80} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bottomRow: { flexDirection: 'row', gap: 8 },
});
