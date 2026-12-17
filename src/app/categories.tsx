import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';

import { Backdrop, Button, Card, Field, Icon, IconCircle, ListRow, PressableScale, SectionHeader, SheetHeader, Txt } from '@/components/ui';
import type { IconName } from '@/components/ui';
import { BUILT_IN_CATEGORIES } from '@/domain/seed';
import { useApp } from '@/store/app';
import { useColors } from '@/theme';

const ICONS: IconName[] = ['fork.knife', 'cup.and.saucer', 'takeoutbag.and.cup.and.straw', 'birthday.cake', 'leaf', 'fish', 'carrot', 'flame'];

export default function CategoriesScreen() {
  const c = useColors();
  const custom = useApp((s) => s.categories);
  const [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [icon, setIcon] = useState<IconName>('fork.knife');

  const startNew = () => {
    setEditing('new');
    setName('');
    setIcon('fork.knife');
  };

  const save = () => {
    const store = useApp.getState();
    if (!name.trim()) return;
    if (editing === 'new') store.addCategory(name, icon);
    else if (editing) store.updateCategory(editing, { name: name.trim(), icon });
    setEditing(null);
  };

  const remove = (id: string, label: string) =>
    Alert.alert(`Delete “${label}”?`, 'Meals in it move to Snack.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => useApp.getState().deleteCategory(id) },
    ]);

  return (
    <View style={styles.flex}>
      <Backdrop />
      <SheetHeader title="Categories" right={{ label: 'Done', onPress: () => router.back() }} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <SectionHeader title="Built in" style={{ marginTop: 4 }} />
        <Card>
          {BUILT_IN_CATEGORIES.map((cat) => (
            <ListRow key={cat.id} title={cat.name} icon={cat.icon as IconName} tone="food" />
          ))}
        </Card>

        <SectionHeader title="Yours" />
        {custom.length > 0 && (
          <Card>
            {custom.map((cat) => (
              <ListRow
                key={cat.id}
                title={cat.name}
                icon={cat.icon as IconName}
                tone="food"
                onPress={() => {
                  setEditing(cat.id);
                  setName(cat.name);
                  setIcon(cat.icon as IconName);
                }}
                right={
                  <PressableScale onPress={() => remove(cat.id, cat.name)} hitSlop={10} accessibilityLabel={`Delete ${cat.name}`}>
                    <Icon name="trash" size={16} color={c.alert} />
                  </PressableScale>
                }
              />
            ))}
          </Card>
        )}

        {editing ? (
          <Card padded style={styles.editor}>
            <Field label="Name" value={name} onChangeText={setName} placeholder="e.g. Pre-workout" autoFocus returnKeyType="done" onSubmitEditing={save} />
            <View style={styles.icons}>
              {ICONS.map((i) => (
                <PressableScale key={i} haptic="selection" onPress={() => setIcon(i)} accessibilityLabel={i}>
                  <View style={[styles.iconPick, i === icon && { borderColor: c.blue }]}>
                    <IconCircle icon={i} tone={i === icon ? 'blue' : 'neutral'} size={40} />
                  </View>
                </PressableScale>
              ))}
            </View>
            <View style={styles.row}>
              <Button title="Cancel" kind="secondary" small onPress={() => setEditing(null)} style={styles.flex} />
              <Button title={editing === 'new' ? 'Add' : 'Save'} small onPress={save} disabled={!name.trim()} style={styles.flex} />
            </View>
          </Card>
        ) : (
          <Button title="New category" icon="plus" kind="secondary" onPress={startNew} style={custom.length > 0 && { marginTop: 12 }} />
        )}
        <Txt variant="caption" style={{ marginTop: 10, paddingHorizontal: 4 }}>
          Categories group your saved meals and logged food.
        </Txt>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingHorizontal: 20, paddingBottom: 40, gap: 0 },
  editor: { gap: 14, marginTop: 12 },
  icons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  iconPick: { borderRadius: 24, borderWidth: 2, borderColor: 'transparent', padding: 2 },
  row: { flexDirection: 'row', gap: 10 },
});
