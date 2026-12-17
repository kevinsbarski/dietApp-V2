import { ActionSheetIOS, Alert, Platform } from 'react-native';

import { toast } from '@/components/ui';
import { kcalOf } from '@/domain/nutrition';
import type { SavedMeal } from '@/domain/types';
import { useApp } from '@/store/app';

export function savedMealActions(m: SavedMeal) {
  const store = useApp.getState();
  const options = ['Eat now', m.favorite ? 'Remove from favorites' : 'Add to favorites', 'Duplicate', 'Delete', 'Cancel'];
  const run = (i: number) => {
    if (i === 0) eatNow(m);
    else if (i === 1) store.toggleFavorite(m.id);
    else if (i === 2) {
      const copy = store.duplicateSavedMeal(m.id);
      if (copy) toast(`Duplicated as “${copy.name}”`, { icon: 'plus.square.on.square' });
    } else if (i === 3) {
      const removed = store.deleteSavedMeal(m.id);
      if (removed) toast(`Deleted ${removed.name}`, { icon: 'trash', action: { label: 'Undo', onPress: () => useApp.getState().restoreSavedMeal(removed) } });
    }
  };
  if (Platform.OS === 'ios') {
    ActionSheetIOS.showActionSheetWithOptions({ options, destructiveButtonIndex: 3, cancelButtonIndex: 4, title: m.name }, run);
  } else {
    Alert.alert(m.name, undefined, [
      ...options.slice(0, 4).map((text, i) => ({ text, style: i === 3 ? ('destructive' as const) : undefined, onPress: () => run(i) })),
      { text: 'Cancel', style: 'cancel' as const },
    ]);
  }
}

export function eatNow(m: SavedMeal) {
  const entry = useApp.getState().logSavedMeal(m.id, Date.now());
  if (entry) {
    toast(`Logged ${m.name} · ${kcalOf(m.ingredients)} kcal`, {
      action: { label: 'Undo', onPress: () => useApp.getState().deleteEntry(entry.id) },
    });
  }
}
