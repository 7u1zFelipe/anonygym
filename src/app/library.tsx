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
import { useApp } from '../context/AppContext';
import { EXERCISES, getExerciseById } from '../data/exercises';
import { radii, spacing, typography } from '../theme/tokens';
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
      <View style={[styles.card, { backgroundColor: themeColors.surface }]}>
        <Pressable
          onPress={() => setExpandedId(expanded ? null : item.id)}
          style={styles.cardTop}
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          accessibilityLabel={`${item.name}, ${item.primaryMuscle}, toque para ${
            expanded ? 'recolher' : 'ver'
          } detalhes`}
        >
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[typography.titleMd, { color: themeColors.textPrimary }]}>
              {item.name}
            </Text>
            <Text style={[typography.bodyMd, { color: themeColors.textSecondary }]}>
              {item.primaryMuscle} • {item.difficulty} •{' '}
              {item.equipments.includes('nenhum') ? 'Sem equipamento' : item.equipments.join(', ')}
            </Text>
          </View>
          <Ionicons
            name={expanded ? 'chevron-up' : 'chevron-down'}
            size={20}
            color={themeColors.textSecondary}
          />
        </Pressable>

        {expanded && (
          <View style={[styles.details, { borderTopColor: themeColors.border + '33' }]}>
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
            <Text style={[typography.labelSm, { color: themeColors.primary, marginTop: 4 }]}>
              EXECUÇÃO
            </Text>
            {item.instructions.map((step, idx) => (
              <Text key={idx} style={[typography.bodyMd, { color: themeColors.textPrimary }]}>
                {idx + 1}. {step}
              </Text>
            ))}
            {altNames.length > 0 && (
              <Text style={[typography.bodyMd, { color: themeColors.textSecondary, marginTop: 4 }]}>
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
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Buscar exercício ou músculo..."
          placeholderTextColor={themeColors.textSecondary}
          style={[
            styles.searchInput,
            typography.bodyLg,
            {
              backgroundColor: themeColors.surface,
              borderColor: themeColors.border + '66',
              color: themeColors.textPrimary,
            },
          ]}
          accessibilityLabel="Buscar exercício"
        />

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsRow}
        >
          <Pressable
            onPress={() => setOnlyNoEquipment((v) => !v)}
            style={[
              styles.chip,
              {
                backgroundColor: onlyNoEquipment ? themeColors.success : themeColors.surface,
                borderColor: onlyNoEquipment ? themeColors.success : themeColors.border,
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
                    ? themeColors.primaryContrast
                    : themeColors.textPrimary,
                },
              ]}
            >
              Sem equipamento
            </Text>
          </Pressable>

          {MUSCLE_FILTERS.map((m) => {
            const active = selectedMuscle === m;
            return (
              <Pressable
                key={m}
                onPress={() => setSelectedMuscle(m)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? themeColors.primary : themeColors.surface,
                    borderColor: active ? themeColors.primary : themeColors.border,
                  },
                ]}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <Text
                  style={[
                    typography.labelSm,
                    {
                      color: active ? themeColors.primaryContrast : themeColors.textPrimary,
                    },
                  ]}
                >
                  {m}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Text style={[typography.bodyLg, { color: themeColors.textSecondary }]}>
              Nenhum exercício encontrado com esses filtros.
            </Text>
            <Pressable
              onPress={() => {
                setSearch('');
                setSelectedMuscle('Todos');
                setOnlyNoEquipment(false);
              }}
              style={[styles.clearBtn, { backgroundColor: themeColors.primary }]}
            >
              <Text style={[typography.labelSm, { color: themeColors.primaryContrast }]}>
                Limpar filtros
              </Text>
            </Pressable>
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
    gap: spacing.xs,
  },
  searchInput: {
    minHeight: 48,
    borderRadius: radii.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
  },
  chipsRow: {
    gap: spacing.xs,
    paddingVertical: spacing.xxs,
  },
  chip: {
    minHeight: 40,
    borderRadius: radii.pill,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    padding: spacing.md,
    gap: spacing.sm,
    paddingBottom: spacing.xxl,
  },
  card: {
    borderRadius: radii.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  details: {
    borderTopWidth: 1,
    paddingTop: spacing.sm,
    gap: 4,
  },
  emptyBox: {
    padding: spacing.xl,
    alignItems: 'center',
    gap: spacing.md,
  },
  clearBtn: {
    minHeight: 44,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
