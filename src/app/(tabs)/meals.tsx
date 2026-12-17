import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { QuickAddButton } from '@/components/QuickAddButton';
import { Button, Card, Chip, Field, IconCircle, ListRow, SectionHeader, TabScreen, Txt, GlassGroup } from '@/components/ui';
import { CATEGORY_ICON } from '@/components/workoutMeta';
import { sumNutrients } from '@/domain/nutrition';
import type { SavedMeal } from '@/domain/types';
import { eatNow, savedMealActions } from '@/features/meals/actions';
import { allCategories, useApp } from '@/store/app';

function MealRow({ m }: { m: SavedMeal }) {
  const n = sumNutrients(m.ingredients);
  const items = m.ingredients.length;
  return (
    <ListRow
      icon={m.favorite ? 'star.fill' : (CATEGORY_ICON[m.category] ?? 'fork.knife')}
      tone="food"
      title={m.name}
      subtitle={`${Math.round(n.kcal)} kcal · ${Math.round(n.protein)} g protein${items > 1 ? ` · ${items} items` : ''}`}
      onPress={() => router.push({ pathname: '/saved/[id]', params: { id: m.id } })}
      onLongPress={() => savedMealActions(m)}
      right={<QuickAddButton label={`Eat ${m.name} now`} onPress={() => eatNow(m)} />}
    />
  );
}

export default function MealsScreen() {
  const savedMeals = useApp((s) => s.savedMeals);
  const custom = useApp((s) => s.categories);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<string>('all');
  const cats = allCategories(custom);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return savedMeals
      .filter((m) => !q || m.name.toLowerCase().includes(q) || (m.note ?? '').toLowerCase().includes(q) || m.ingredients.some((i) => i.name.toLowerCase().includes(q)))
      .filter((m) => filter === 'all' || (filter === 'fav' ? m.favorite : m.category === filter))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [savedMeals, query, filter]);

  const favorites = filtered.filter((m) => m.favorite);
  const sections = cats
    .map((cat) => ({ cat, meals: filtered.filter((m) => m.category === cat.id) }))
    .filter((s) => s.meals.length > 0);

  const header = (
    <View>
      <View style={styles.titleRow}>
        <Txt variant="title">Meals</Txt>
        <Button title="New" icon="plus" small onPress={() => router.push({ pathname: '/saved/[id]', params: { id: 'new' } })} />
      </View>
      <Field
        value={query}
        onChangeText={setQuery}
        placeholder="Search meals or ingredients"
        clearButtonMode="while-editing"
        returnKeyType="search"
        containerStyle={{ marginTop: 14 }}
      />
      <GlassGroup spacing={4} style={styles.chips}>
        <Chip label="All" selected={filter === 'all'} onPress={() => setFilter('all')} />
        <Chip label="Favorites" icon="star" selected={filter === 'fav'} onPress={() => setFilter(filter === 'fav' ? 'all' : 'fav')} />
        {cats.map((cat) => (
          <Chip key={cat.id} label={cat.name} selected={filter === cat.id} onPress={() => setFilter(filter === cat.id ? 'all' : cat.id)} />
        ))}
        <Chip label="Categories" icon="slider.horizontal.3" onPress={() => router.push('/categories')} />
      </GlassGroup>
    </View>
  );

  return (
    <TabScreen header={header}>
      {savedMeals.length === 0 ? (
        <Card padded style={styles.empty}>
          <IconCircle icon="bookmark" tone="food" size={48} />
          <Txt variant="bodyStrong" center>
            No saved meals yet
          </Txt>
          <Txt variant="sub" center>
            Save meals you eat often and log them with one tap.
          </Txt>
          <Button title="Create a meal" small onPress={() => router.push({ pathname: '/saved/[id]', params: { id: 'new' } })} />
        </Card>
      ) : filtered.length === 0 ? (
        <Txt variant="sub" center style={{ marginTop: 40 }}>
          Nothing matches.
        </Txt>
      ) : (
        <>
          {filter === 'all' && favorites.length > 0 && (
            <>
              <SectionHeader title="Favorites" />
              <Card animated>
                {favorites.map((m) => (
                  <MealRow key={m.id} m={m} />
                ))}
              </Card>
            </>
          )}
          {sections.map(({ cat, meals }) => (
            <View key={cat.id}>
              <SectionHeader
                title={cat.name}
                right={
                  <Txt variant="sub" tabular>
                    {meals.length}
                  </Txt>
                }
              />
              <Card animated>
                {meals.map((m) => (
                  <MealRow key={m.id} m={m} />
                ))}
              </Card>
            </View>
          ))}
          <Txt variant="caption" center style={{ marginTop: 16 }}>
            Tap + to log a meal now. Long-press for more.
          </Txt>
        </>
      )}
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  empty: { alignItems: 'center', gap: 10, paddingVertical: 32, marginTop: 20 },
});
