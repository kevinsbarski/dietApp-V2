import { router } from 'expo-router';
import { ActionSheetIOS, Alert, Platform, StyleSheet, View } from 'react-native';

import { Button, Card, Icon, IconCircle, ListRow, Txt, toast } from '@/components/ui';
import { CATEGORY_ICON, WORKOUT_META } from '@/components/workoutMeta';
import { formatTime } from '@/domain/dates';
import { formatDistance } from '@/domain/geo';
import type { FoodEntry } from '@/domain/types';
import type { TimelineItem } from '@/hooks/useDay';
import { categoryName, useApp } from '@/store/app';
import { useColors } from '@/theme';

export function entryActions(entry: FoodEntry) {
  const { relogEntry, saveMeal, deleteEntry, restoreEntry } = useApp.getState();
  const options = ['Log again now', 'Save as meal', 'Delete', 'Cancel'];
  const run = (i: number) => {
    if (i === 0) {
      relogEntry(entry.id, Date.now());
      toast(`Logged ${entry.name}`);
    } else if (i === 1) {
      saveMeal({ name: entry.name, note: entry.note, category: entry.category, ingredients: entry.ingredients });
      toast(`Saved “${entry.name}” to Meals`, { icon: 'bookmark.fill' });
    } else if (i === 2) {
      const removed = deleteEntry(entry.id);
      if (removed) toast(`Deleted ${entry.name}`, { icon: 'trash', action: { label: 'Undo', onPress: () => restoreEntry(removed) } });
    }
  };
  if (Platform.OS === 'ios') {
    ActionSheetIOS.showActionSheetWithOptions(
      { options, destructiveButtonIndex: 2, cancelButtonIndex: 3, title: entry.name },
      run,
    );
  } else {
    Alert.alert(entry.name, undefined, [
      { text: options[0], onPress: () => run(0) },
      { text: options[1], onPress: () => run(1) },
      { text: options[2], style: 'destructive', onPress: () => run(2) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }
}

/** Burned calories read as their own figure (flame), not as a minus against the food total. */
function Burned({ kcal }: { kcal: number }) {
  const c = useColors();
  return (
    <View style={styles.burned}>
      <Icon name="flame" size={13} color={c.activity} />
      <Txt variant="bodyStrong" tabular color="activity">
        {Math.round(kcal)}
      </Txt>
    </View>
  );
}

export function Timeline({ items, emptyLabel, onAdd }: { items: TimelineItem[]; emptyLabel: string; onAdd: () => void }) {
  const categories = useApp((s) => s.categories);

  if (items.length === 0) {
    return (
      <Card padded style={styles.empty}>
        <IconCircle icon="fork.knife" tone="food" size={44} />
        <Txt variant="bodyStrong" center>
          {emptyLabel}
        </Txt>
        <Txt variant="sub" center>
          Describe a meal, snap a photo, or pick a saved meal.
        </Txt>
        <Button title="Log something" icon="plus" small onPress={onAdd} style={{ marginTop: 6 }} />
      </Card>
    );
  }

  return (
    <Card animated>
      {items.map((item) => {
        if (item.kind === 'food') {
          const e = item.entry;
          return (
            <ListRow
              key={e.id}
              icon={CATEGORY_ICON[e.category] ?? 'fork.knife'}
              tone="food"
              title={e.name}
              subtitle={`${formatTime(e.eatenAt)} · ${categoryName(e.category, categories)}`}
              right={
                <Txt variant="bodyStrong" tabular>
                  {Math.round(item.kcal).toLocaleString()}
                </Txt>
              }
              onPress={() => router.push({ pathname: '/meal/[id]', params: { id: e.id } })}
              onLongPress={() => entryActions(e)}
            />
          );
        }
        if (item.kind === 'workout') {
          const w = item.workout;
          const detail = w.distanceM ? formatDistance(w.distanceM) : `${Math.round(w.activeSec / 60)} min`;
          return (
            <ListRow
              key={w.id}
              icon={WORKOUT_META[w.type].icon}
              tone="activity"
              title={w.name}
              subtitle={`${formatTime(w.startedAt)} · ${detail}`}
              right={<Burned kcal={w.kcal} />}
              onPress={() => router.push({ pathname: '/workout/[id]', params: { id: w.id } })}
            />
          );
        }
        const w = item.workout;
        return (
          <ListRow
            key={w.id}
            icon={WORKOUT_META[w.type].icon}
            tone="activity"
            title={w.name}
            subtitle={`${formatTime(w.startedAt)} · Health`}
            right={<Burned kcal={w.kcal} />}
          />
        );
      })}
      <View style={styles.footer}>
        <Txt variant="caption">Long-press a meal to log it again, save it, or delete it. Burned calories (flame) are for information and don’t change your budget.</Txt>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  empty: { alignItems: 'center', gap: 8, paddingVertical: 28 },
  burned: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  footer: { paddingHorizontal: 16, paddingVertical: 10 },
});
