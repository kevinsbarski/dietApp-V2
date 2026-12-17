import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Field, Icon, NumberField, Stepper, Txt } from '@/components/ui';
import { formatPortion, gramsOf, ingredientNutrients, setAmount, setTotal, stepFor } from '@/domain/nutrition';
import type { Ingredient } from '@/domain/types';
import { useColors } from '@/theme';

const PANEL_IN = FadeIn.duration(180);

type Props = {
  ing: Ingredient;
  expanded: boolean;
  onToggle: () => void;
  onChange: (next: Ingredient) => void;
  onRemove?: () => void;
};

export function IngredientRow({ ing, expanded, onToggle, onChange, onRemove }: Props) {
  const c = useColors();
  const n = ingredientNutrients(ing);
  const grams = gramsOf(ing);
  const portion = formatPortion(ing);
  const scaled = ing.ai && ing.ai.unit === ing.unit && ing.ai.amount > 0 && Math.abs(ing.amount - ing.ai.amount) > 1e-6;
  const pct = scaled && ing.ai ? Math.round((ing.amount / ing.ai.amount) * 100) : null;

  return (
    <View>
      <Pressable onPress={onToggle} style={styles.row} accessibilityRole="button" accessibilityState={{ expanded }}>
        <View style={styles.text}>
          <Txt variant="bodyStrong" numberOfLines={1}>
            {ing.name || 'New ingredient'}
          </Txt>
          <View style={styles.subRow}>
            <Txt variant="sub" tabular>
              {portion}
              {grams && ing.unit !== 'g' ? ` · ≈ ${Math.round(grams)} g` : ''}
            </Txt>
            {pct != null && (
              <View style={[styles.badge, { backgroundColor: c.blueSoft }]}>
                <Txt variant="caption" color="blue" style={styles.badgeText}>
                  {pct}%
                </Txt>
              </View>
            )}
            {ing.confidence === 'low' && (
              <View style={[styles.badge, { backgroundColor: c.foodSoft }]}>
                <Txt variant="caption" color="food" style={styles.badgeText}>
                  guess — check
                </Txt>
              </View>
            )}
          </View>
        </View>
        <View style={styles.right}>
          <Txt variant="bodyStrong" tabular>
            {Math.round(n.kcal)}
          </Txt>
          <Txt variant="caption" tabular>
            P{Math.round(n.protein)} C{Math.round(n.carbs)} F{Math.round(n.fat)}
          </Txt>
        </View>
        <Icon name={expanded ? 'chevron.up' : 'chevron.down'} size={12} color={c.text3} weight="semibold" />
      </Pressable>

      {expanded && (
        <Animated.View entering={PANEL_IN} style={styles.panel}>
          <Field
            label="Name"
            value={ing.name}
            onChangeText={(name) => onChange({ ...ing, name })}
            placeholder="e.g. Cottage cheese 5%"
            returnKeyType="done"
          />
          <View>
            <Txt variant="label" style={styles.label}>
              Quantity
            </Txt>
            <View style={styles.qtyRow}>
              <NumberField
                value={ing.amount}
                digits={2}
                onChange={(amount) => onChange(setAmount(ing, amount))}
                containerStyle={styles.amount}
                accessibilityLabel="Amount"
              />
              <Field
                value={ing.unit}
                onChangeText={(unit) => onChange({ ...ing, unit })}
                containerStyle={styles.unit}
                placeholder="g"
                autoCapitalize="none"
                accessibilityLabel="Unit"
              />
              <Stepper value={ing.amount} step={stepFor(ing.unit)} onChange={(amount) => onChange(setAmount(ing, amount))} />
            </View>
            <Txt variant="caption" style={styles.hint}>
              Changing the quantity rescales calories and macros.
            </Txt>
          </View>
          <View style={styles.macros}>
            <NumberField label="kcal" value={n.kcal} onChange={(v) => onChange(setTotal(ing, 'kcal', v))} containerStyle={styles.macro} />
            <NumberField label="Protein" value={n.protein} digits={1} onChange={(v) => onChange(setTotal(ing, 'protein', v))} containerStyle={styles.macro} />
            <NumberField label="Carbs" value={n.carbs} digits={1} onChange={(v) => onChange(setTotal(ing, 'carbs', v))} containerStyle={styles.macro} />
            <NumberField label="Fat" value={n.fat} digits={1} onChange={(v) => onChange(setTotal(ing, 'fat', v))} containerStyle={styles.macro} />
          </View>
          {onRemove && (
            <Pressable onPress={onRemove} hitSlop={8} style={styles.remove}>
              <Icon name="trash" size={15} color={c.alert} />
              <Txt variant="label" color="alert">
                Remove ingredient
              </Txt>
            </Pressable>
          )}
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 12, minHeight: 60 },
  text: { flex: 1, gap: 2 },
  subRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  badge: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: 6 },
  badgeText: { fontWeight: '600', fontSize: 11 },
  right: { alignItems: 'flex-end' },
  panel: { paddingHorizontal: 16, paddingBottom: 16, gap: 14 },
  label: { marginBottom: 6, marginLeft: 4 },
  qtyRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  amount: { flex: 1 },
  unit: { width: 84 },
  hint: { marginTop: 6, marginLeft: 4 },
  macros: { flexDirection: 'row', gap: 8 },
  macro: { flex: 1 },
  remove: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingVertical: 4 },
});
