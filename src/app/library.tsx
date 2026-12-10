import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { ExerciseIllustration } from '../components/ExerciseIllustration';
import { MotionPressable } from '../components/MotionPressable';
import { useApp } from '../context/AppContext';
import { EXERCISES, getExerciseById } from '../data/exercises';
import { borders, radii, spacing, typography } from '../theme/tokens';
import { Exercise, MuscleGroup } from '../types';

const MUSCLE_FILTERS: ('Todos' | MuscleGroup)[] = [
  'Todos',
  'Peito',
  'Ombros',
  'Tríceps',
  'Costas',
  'Bíceps',
  'Pernas',
  'Glúteos',
  'Abdômen',
  'Condicionamento',
];

export default function ExerciseLibraryScreen() {
  const { themeColors } = useApp();
  const [search, setSearch] = useState('');
  const [selectedMuscle, setSelectedMuscle] = useState<'Todos' | MuscleGroup>('Todos');
  const [onlyNoEquipment, setOnlyNoEquipment] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return EXERCISES.filter((ex) => {
      if (selectedMuscle !== 'Todos' && ex.primaryMuscle !== selectedMuscle) {
        return false;
      }
      if (onlyNoEquipment && !ex.equipments.includes('nenhum')) {
        return false;
      }
      if (query) {
        const matchName = ex.name.toLowerCase().includes(query);
        const matchMuscle = ex.primaryMuscle.toLowerCase().includes(query);
        return matchName || matchMuscle;
      }
      return true;
    });
  }, [search, selectedMuscle, onlyNoEquipment]);

  const renderItem = ({ item }: { item: Exercise }) => {
    const expanded = expandedId === item.id;
    const altNames = item.alternatives
      .map((id) => getExerciseById(id)?.name)
      .filter(Boolean);

    return (
      <View
        style={[
          styles.card,
          {
            backgroundColor: themeColors.surface,
            borderColor: expanded ? themeColors.primary : themeColors.borderSubtle,
          },
        ]}
      >
        <Pressable
          onPress={() => setExpandedId(expanded ? null : item.id)}
          android_ripple={{ color: themeColors.primarySoft }}
          style={styles.cardTop}
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          accessibilityLabel={`${item.name}, ${item.primaryMuscle}, toque para ${
            expanded ? 'recolher' : 'ver'
          } detalhes`}
        >
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={[typography.titleMd, { color: themeColors.textPrimary }]}>
              {item.name}
            </Text>
            <View style={styles.metaRow}>
              <View
                style={[
                  styles.muscleTag,
                  { backgroundColor: themeColors.primarySoft },
                ]}
              >
                <Text style={[typography.labelSm, { color: themeColors.primary }]}>
                  {item.primaryMuscle}
                </Text>
              </View>
              <Text style={[typography.caption, { color: themeColors.textSecondary }]}>
                {item.difficulty} •{' '}
                {item.equipments.includes('nenhum')
                  ? 'Sem equipamento'
                  : item.equipments.join(', ')}
              </Text>
            </View>
          </View>
          <View
            style={[
              styles.chevronCircle,
              {
                backgroundColor: themeColors.surfaceElevated,
                borderColor: themeColors.borderSubtle,
              },
            ]}
          >
            <Ionicons
              name={expanded ? 'chevron-up' : 'chevron-down'}
              size={18}
              color={expanded ? themeColors.primary : themeColors.textSecondary}
            />
          </View>
        </Pressable>

        {expanded && (
          <View
            style={[
              styles.details,
              { borderTopColor: themeColors.borderSubtle },
            ]}
          >
            <ExerciseIllustration
              illustrationKey={item.illustrationKey}
              exerciseName={item.name}
              size={172}
            />
            {item.secondaryMuscles.length > 0 && (
              <Text style={[typography.bodyMd, { color: themeColors.textSecondary }]}>
                Músculos secundários: {item.secondaryMuscles.join(', ')}
              </Text>
            )}
            <Text
              style={[
                typography.kicker,
                { color: themeColors.primary, marginTop: spacing.xs },
              ]}
            >
              EXECUÇÃO
            </Text>
            {item.instructions.map((step, idx) => (
              <View key={idx} style={styles.stepRow}>
                <Text style={[typography.metricSm, { color: themeColors.primary, width: 22 }]}>
                  {String(idx + 1).padStart(2, '0')}
                </Text>
                <Text
                  style={[
                    typography.bodyMd,
                    { color: themeColors.textPrimary, flex: 1 },
                  ]}
                >
                  {step}
                </Text>
              </View>
            ))}
            {altNames.length > 0 && (
              <Text
                style={[
                  typography.bodyMd,
                  { color: themeColors.textSecondary, marginTop: spacing.xs },
                ]}
              >
                Alternativas: {altNames.join(', ')}
              </Text>
            )}
          </View>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView
      edges={['bottom']}
      style={[styles.safe, { backgroundColor: themeColors.background }]}
    >
      <View style={styles.filtersBox}>
        <View
          style={[
            styles.searchWrap,
            {
              backgroundColor: themeColors.surfaceElevated,
              borderColor: themeColors.borderSubtle,
            },
          ]}
        >
          <Ionicons
            name="search-outline"
            size={18}
            color={themeColors.textMuted}
          />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Buscar exercício ou músculo..."
            placeholderTextColor={themeColors.textMuted}
            style={[
              styles.searchInput,
              typography.bodyLg,
              { color: themeColors.textPrimary },
            ]}
            accessibilityLabel="Buscar exercício"
          />
          {search.length > 0 && (
            <MotionPressable
              preset="iconAction"
              haptic="selection"
              borderRadius={radii.pill}
              onPress={() => setSearch('')}
              contentStyle={styles.clearSearchBtn}
              accessibilityRole="button"
              accessibilityLabel="Limpar busca"
            >
              <Ionicons
                name="close-circle"
                size={18}
                color={themeColors.textSecondary}
              />
            </MotionPressable>
          )}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsRow}
        >
          <MotionPressable
            preset="chip"
            haptic="selection"
            borderRadius={radii.pill}
            onPress={() => setOnlyNoEquipment((v) => !v)}
            contentStyle={[
              styles.chip,
              {
                backgroundColor: onlyNoEquipment
                  ? themeColors.success
                  : themeColors.surface,
                borderColor: onlyNoEquipment
                  ? themeColors.success
                  : themeColors.borderSubtle,
              },
            ]}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: onlyNoEquipment }}
          >
            <Text
              style={[
                typography.labelSm,
                {
                  color: onlyNoEquipment
                    ? themeColors.successContrast
                    : themeColors.textPrimary,
                },
              ]}
            >
              Sem equipamento
            </Text>
          </MotionPressable>

          {MUSCLE_FILTERS.map((m) => {
            const active = selectedMuscle === m;
            return (
              <MotionPressable
                key={m}
                preset="chip"
                haptic="selection"
                borderRadius={radii.pill}
                onPress={() => setSelectedMuscle(m)}
                contentStyle={[
                  styles.chip,
                  {
                    backgroundColor: active
                      ? themeColors.primary
                      : themeColors.surface,
                    borderColor: active
                      ? themeColors.primary
                      : themeColors.borderSubtle,
                  },
                ]}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <Text
                  style={[
                    typography.labelSm,
                    {
                      color: active
                        ? themeColors.primaryContrast
                        : themeColors.textPrimary,
                    },
                  ]}
                >
                  {m}
                </Text>
              </MotionPressable>
            );
          })}
        </ScrollView>

        <Text style={[typography.kicker, { color: themeColors.textMuted }]}>
          {filtered.length} {filtered.length === 1 ? 'EXERCÍCIO' : 'EXERCÍCIOS'}
        </Text>
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Ionicons
              name="barbell-outline"
              size={34}
              color={themeColors.textMuted}
            />
            <Text
              style={[
                typography.bodyLg,
                { color: themeColors.textSecondary, textAlign: 'center' },
              ]}
            >
              Nenhum exercício encontrado com esses filtros.
            </Text>
            <MotionPressable
              preset="primaryCta"
              sound="click"
              borderRadius={radii.md}
              onPress={() => {
                setSearch('');
                setSelectedMuscle('Todos');
                setOnlyNoEquipment(false);
              }}
              contentStyle={[
                styles.clearBtn,
                { backgroundColor: themeColors.primary },
              ]}
              accessibilityRole="button"
            >
              <Text
                style={[
                  typography.labelSm,
                  { color: themeColors.primaryContrast },
                ]}
              >
                Limpar filtros
              </Text>
            </MotionPressable>
          </View>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  filtersBox: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs,
    gap: spacing.xs,
  },
  searchWrap: {
    minHeight: 48,
    borderRadius: radii.md,
    borderWidth: borders.thin,
    paddingHorizontal: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  searchInput: {
    flex: 1,
    minHeight: 46,
  },
  clearSearchBtn: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipsRow: {
    gap: spacing.xs,
    paddingVertical: spacing.xxs,
  },
  chip: {
    minHeight: 38,
    borderRadius: radii.pill,
    borderWidth: borders.thin,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.xs,
    gap: spacing.sm,
    paddingBottom: spacing.xxl,
  },
  card: {
    borderRadius: radii.lg,
    borderWidth: borders.thin,
    overflow: 'hidden',
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  muscleTag: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radii.xs,
  },
  chevronCircle: {
    width: 34,
    height: 34,
    borderRadius: radii.pill,
    borderWidth: borders.thin,
    alignItems: 'center',
    justifyContent: 'center',
  },
  details: {
    borderTopWidth: borders.thin,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    gap: spacing.xs,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.xs,
  },
  emptyBox: {
    padding: spacing.xl,
    alignItems: 'center',
    gap: spacing.md,
  },
  clearBtn: {
    minHeight: 44,
    borderRadius: radii.md,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
