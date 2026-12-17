import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { Backdrop, Button, SheetHeader, Txt, ToastHost, toast, GlassBar } from '@/components/ui';
import { correctionsFrom } from '@/domain/ai';
import type { FoodEntry } from '@/domain/types';
import type { MealDraft } from '@/features/meal/draft';
import { MealEditor } from '@/features/meal/MealEditor';
import { useApp } from '@/store/app';

function toDraft(e: FoodEntry): MealDraft {
  return { name: e.name, note: e.note, category: e.category, eatenAt: e.eatenAt, ingredients: e.ingredients, source: e.source };
}

export default function EditMealScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const entry = useApp((s) => s.entries.find((e) => e.id === id));
  const [draft, setDraft] = useState<MealDraft | null>(entry ? toDraft(entry) : null);

  if (!entry || !draft) {
    return (
      <View style={styles.flex}>
      <Backdrop />
        <SheetHeader title="Meal" left={{ label: 'Close', onPress: () => router.back() }} />
        <Txt variant="sub" center style={{ marginTop: 40 }}>
          This meal was deleted.
        </Txt>
      </View>
    );
  }

  const name = draft.name.trim() || 'Meal';

  const save = () => {
    const store = useApp.getState();
    store.updateEntry(entry.id, { name, note: draft.note, category: draft.category, eatenAt: draft.eatenAt, ingredients: draft.ingredients });
    if (entry.source === 'ai-text' || entry.source === 'ai-photo') {
      const learned = correctionsFrom(draft.ingredients);
      if (learned.length) store.addCorrections(learned);
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    router.back();
    toast(`Saved changes to ${name}`, { haptic: false });
  };

  const remove = () => {
    Alert.alert(`Delete ${entry.name}?`, undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          const removed = useApp.getState().deleteEntry(entry.id);
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          router.back();
          if (removed) toast(`Deleted ${removed.name}`, { icon: 'trash', haptic: false, action: { label: 'Undo', onPress: () => useApp.getState().restoreEntry(removed) } });
        },
      },
    ]);
  };

  const saveAsMeal = () => {
    useApp.getState().saveMeal({ name, note: draft.note, category: draft.category, ingredients: draft.ingredients });
    toast(`Saved “${name}” to Meals`, { icon: 'bookmark.fill' });
  };

  const logAgain = () => {
    useApp.getState().addEntry({
      name,
      note: draft.note,
      eatenAt: Date.now(),
      category: draft.category,
      ingredients: draft.ingredients.map((i) => ({ ...i, id: `${i.id}-r${Date.now()}` })),
      source: entry.source,
      savedMealId: entry.savedMealId,
    });
    toast(`Logged ${name} again`);
  };

  return (
    <View style={styles.flex}>
      <Backdrop />
      <SheetHeader title="Edit meal" left={{ label: 'Cancel', onPress: () => router.back() }} right={{ label: 'Save', onPress: save }} />
      <View style={styles.flex}>
        <MealEditor draft={draft} onChange={setDraft} withDate />
      </View>
      <GlassBar style={styles.bottomRow}>
        <Button title="Save as meal" kind="secondary" icon="bookmark" small onPress={saveAsMeal} style={styles.flex} />
        <Button title="Log again" kind="secondary" icon="arrow.clockwise" small onPress={logAgain} style={styles.flex} />
        <Button title="Delete" kind="danger" icon="trash" small onPress={remove} style={styles.delete} />
      </GlassBar>
      <ToastHost bottomOffset={80} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bottomRow: { flexDirection: 'row', gap: 8 },
  delete: { paddingHorizontal: 12 },
});
