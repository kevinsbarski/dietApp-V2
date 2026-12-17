import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { TimePicker } from '@/components/TimePicker';
import { AnimatedNumber, Card, Chip, Field, GlassGroup, Icon, SectionHeader, Txt } from '@/components/ui';
import { fromTotals, sumNutrients } from '@/domain/nutrition';
import { uid } from '@/domain/seed';
import type { Ingredient } from '@/domain/types';
import { allCategories, useApp } from '@/store/app';
import { fonts, useColors } from '@/theme';
import type { MealDraft } from './draft';
import { IngredientRow } from './IngredientRow';

type Props = {
  draft: MealDraft;
  onChange: (d: MealDraft) => void;
  showTime?: boolean;
  withDate?: boolean;
  photoUri?: string | null;
  /** Expand the first ingredient on mount (manual entry). */
  startExpanded?: boolean;
};

export function MealEditor({ draft, onChange, showTime = true, withDate, photoUri, startExpanded }: Props) {
  const c = useColors();
  const custom = useApp((s) => s.categories);
  const [expanded, setExpanded] = useState<string | null>(startExpanded ? (draft.ingredients[0]?.id ?? null) : null);
  const totals = sumNutrients(draft.ingredients);

  const setIngredient = (next: Ingredient) =>
    onChange({ ...draft, ingredients: draft.ingredients.map((i) => (i.id === next.id ? next : i)) });

  const addIngredient = () => {
    const ing = fromTotals({ id: uid(), name: '', amount: 100, unit: 'g' }, { kcal: 0, protein: 0, carbs: 0, fat: 0 });
    onChange({ ...draft, ingredients: [...draft.ingredients, ing] });
    setExpanded(ing.id);
  };

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={styles.content}
    >
      {photoUri && <Image source={{ uri: photoUri }} style={styles.photo} contentFit="cover" />}

      <TextInput
        value={draft.name}
        onChangeText={(name) => onChange({ ...draft, name })}
        placeholder="Meal name"
        placeholderTextColor={c.text3}
        selectionColor={c.blue}
        style={[styles.name, { color: c.text }]}
        multiline
        submitBehavior="blurAndSubmit"
        returnKeyType="done"
        accessibilityLabel="Meal name"
      />

      <View style={styles.totals}>
        <View style={styles.kcal}>
          <AnimatedNumber value={totals.kcal} />
          <Txt variant="sub" style={styles.kcalUnit}>
            kcal
          </Txt>
        </View>
        <View style={styles.macroCol}>
          <Macro label="Protein" value={totals.protein} />
          <Macro label="Carbs" value={totals.carbs} />
          <Macro label="Fat" value={totals.fat} />
        </View>
      </View>

      {!!draft.aiNotes && (
        <View style={[styles.note, { backgroundColor: c.blueSoft }]}>
          <Icon name="sparkles" size={15} color={c.blue} />
          <Txt variant="sub" color="text" style={{ flex: 1 }}>
            {draft.aiNotes}
          </Txt>
        </View>
      )}

      <SectionHeader
        title="Ingredients"
        right={
          <Pressable onPress={addIngredient} hitSlop={10} style={styles.addLink}>
            <Icon name="plus" size={14} color={c.blue} weight="semibold" />
            <Txt variant="label" color="blue" style={{ fontWeight: '600' }}>
              Add
            </Txt>
          </Pressable>
        }
      />
      <Card animated>
        {draft.ingredients.map((ing) => (
          <IngredientRow
            key={ing.id}
            ing={ing}
            expanded={expanded === ing.id}
            onToggle={() => setExpanded((cur) => (cur === ing.id ? null : ing.id))}
            onChange={setIngredient}
            onRemove={
              draft.ingredients.length > 1
                ? () => onChange({ ...draft, ingredients: draft.ingredients.filter((i) => i.id !== ing.id) })
                : undefined
            }
          />
        ))}
      </Card>
      <Txt variant="caption" style={styles.caption}>
        Tap an ingredient to fix its quantity or calories. Your fixes teach the AI your portions.
      </Txt>

      <SectionHeader title="When" />
      <Card padded style={styles.whenCard}>
        {showTime && (
          <View style={styles.timeRow}>
            <Txt variant="bodyStrong">{withDate ? 'Eaten' : 'Time'}</Txt>
            <TimePicker value={draft.eatenAt} onChange={(eatenAt) => onChange({ ...draft, eatenAt })} withDate={withDate} />
          </View>
        )}
        <GlassGroup spacing={4} style={styles.chips}>
          {allCategories(custom).map((cat) => (
            <Chip
              key={cat.id}
              label={cat.name}
              selected={draft.category === cat.id}
              onPress={() => onChange({ ...draft, category: cat.id })}
            />
          ))}
        </GlassGroup>
      </Card>

      <Field
        label="Note"
        value={draft.note ?? ''}
        onChangeText={(note) => onChange({ ...draft, note })}
        placeholder="Optional — e.g. at Mom's, half portion"
        containerStyle={{ marginTop: 20 }}
      />
    </ScrollView>
  );
}

function Macro({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.macro}>
      <Txt variant="sub">{label}</Txt>
      <Txt variant="bodyStrong" tabular>
        {Math.round(value)} g
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingBottom: 60 },
  photo: { height: 180, borderRadius: 20, marginBottom: 16, borderCurve: 'continuous' },
  name: { fontFamily: fonts.serif, fontSize: 28, fontWeight: '700', lineHeight: 34, paddingVertical: 4 },
  totals: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 10 },
  kcal: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  kcalUnit: { marginBottom: 9 },
  macroCol: { flexDirection: 'row', gap: 14 },
  macro: { alignItems: 'flex-end' },
  note: { flexDirection: 'row', gap: 10, padding: 12, borderRadius: 14, marginTop: 16, alignItems: 'flex-start' },
  addLink: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  caption: { marginTop: 8, paddingHorizontal: 4 },
  whenCard: { gap: 14 },
  timeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 36 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
