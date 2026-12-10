import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  findNodeHandle,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { EXERCISES } from '../data/exercises';
import { borders, elevation, radii, spacing, typography } from '../theme/tokens';
import { Exercise, MuscleGroup } from '../types';
import { ExerciseIllustration } from './ExerciseIllustration';
import { MotionPressable } from './MotionPressable';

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

interface Props {
  visible: boolean;
  existingExerciseIds: string[];
  onClose: () => void;
  onConfirmAdd: (orderedExerciseIds: string[]) => void;
}

const ExercisePickerInner: React.FC<Omit<Props, 'visible'>> = ({
  existingExerciseIds,
  onClose,
  onConfirmAdd,
}) => {
  const insets = useSafeAreaInsets();
  const { themeColors, settings, reduceMotionEnabled } = useApp();

  const [search, setSearch] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [selectedMuscle, setSelectedMuscle] = useState<'Todos' | MuscleGroup>('Todos');
  const [onlyNoEquipment, setOnlyNoEquipment] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [selectedQueue, setSelectedQueue] = useState<string[]>([]);

  const titleRef = useRef<React.ComponentRef<typeof Text>>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      const tag = findNodeHandle(titleRef.current);
      if (tag) AccessibilityInfo.setAccessibilityFocus(tag);
    }, 150);
    return () => clearTimeout(timer);
  }, []);

  const existingCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const id of existingExerciseIds) {
      map.set(id, (map.get(id) ?? 0) + 1);
    }
    return map;
  }, [existingExerciseIds]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return EXERCISES.filter((ex) => {
      if (selectedMuscle !== 'Todos' && ex.primaryMuscle !== selectedMuscle) return false;
      if (onlyNoEquipment && !ex.equipments.includes('nenhum')) return false;
      if (q) {
        return (
          ex.name.toLowerCase().includes(q) ||
          ex.primaryMuscle.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [search, selectedMuscle, onlyNoEquipment]);

  const toggleSelect = (exerciseId: string) => {
    setSelectedQueue((prev) => {
      const idx = prev.indexOf(exerciseId);
      if (idx >= 0) {
        return prev.filter((id) => id !== exerciseId);
      }
      return [...prev, exerciseId];
    });
  };

  const clearFilters = () => {
    setSearch('');
    setSelectedMuscle('Todos');
    setOnlyNoEquipment(false);
  };

  const footerElevation = settings.theme === 'light' ? elevation.md : elevation.none;

  const renderItem = ({ item }: { item: Exercise }) => {
    const queueIdx = selectedQueue.indexOf(item.id);
    const isQueued = queueIdx >= 0;
    const alreadyCount = existingCounts.get(item.id) ?? 0;
    const isExpanded = expandedId === item.id;

    return (
      <View
        style={[
          styles.exerciseCard,
          {
            backgroundColor: isQueued
              ? themeColors.surfaceAccent
              : themeColors.surfaceElevated,
            borderColor: isQueued ? themeColors.primary : themeColors.borderSubtle,
            borderWidth: isQueued ? borders.focus : borders.thin,
          },
        ]}
      >
        <View style={styles.rowMain}>
          <Pressable
            onPress={() => toggleSelect(item.id)}
            android_ripple={{ color: themeColors.primarySoft }}
            style={styles.selectArea}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: isQueued }}
            accessibilityLabel={`${item.name}, ${item.primaryMuscle}${
              alreadyCount > 0 ? ', já adicionado ao treino' : ''
            }${
              isQueued
                ? `, selecionado na posição ${queueIdx + 1} da fila`
                : ', toque para selecionar na ordem'
            }`}
          >
            {/* Order indicator / checkbox */}
            <View
              style={[
                styles.orderBadge,
                {
                  backgroundColor: isQueued
                    ? themeColors.primary
                    : themeColors.surface,
                  borderColor: isQueued ? themeColors.primary : themeColors.border,
                },
              ]}
              accessible={false}
              importantForAccessibility="no-hide-descendants"
            >
              {isQueued ? (
                <Text
                  style={[typography.metricSm, { color: themeColors.primaryContrast }]}
                >
                  {queueIdx + 1}
                </Text>
              ) : (
                <Ionicons name="add" size={18} color={themeColors.textSecondary} />
              )}
            </View>

            <View style={{ flex: 1, gap: 4 }}>
              <Text
                style={[typography.titleMd, { color: themeColors.textPrimary }]}
                numberOfLines={2}
              >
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

                {alreadyCount > 0 && (
                  <View
                    style={[
                      styles.alreadyTag,
                      { backgroundColor: themeColors.successSoft },
                    ]}
                  >
                    <Ionicons
                      name="checkmark-circle"
                      size={12}
                      color={themeColors.success}
                      importantForAccessibility="no"
                    />
                    <Text style={[typography.labelSm, { color: themeColors.success }]}>
                      {alreadyCount === 1 ? 'No treino' : `${alreadyCount}× no treino`}
                    </Text>
                  </View>
                )}

                <Text
                  style={[typography.caption, { color: themeColors.textSecondary }]}
                  numberOfLines={1}
                >
                  {item.equipments.includes('nenhum')
                    ? 'Sem equipamento'
                    : item.equipments.join(', ')}
                </Text>
              </View>
            </View>
          </Pressable>

          {/* Preview animation toggle */}
          <MotionPressable
            preset="iconAction"
            haptic="selection"
            borderRadius={radii.sm}
            onPress={() => setExpandedId(isExpanded ? null : item.id)}
            contentStyle={[
              styles.previewBtn,
              {
                backgroundColor: isExpanded
                  ? themeColors.primarySoft
                  : themeColors.surface,
                borderColor: isExpanded
                  ? themeColors.primary
                  : themeColors.border,
              },
            ]}
            accessibilityRole="button"
            accessibilityState={{ expanded: isExpanded }}
            accessibilityLabel={
              isExpanded
                ? `Ocultar demonstração de ${item.name}`
                : `Ver demonstração de ${item.name}`
            }
          >
            <Ionicons
              name={isExpanded ? 'chevron-up' : 'eye-outline'}
              size={18}
              color={isExpanded ? themeColors.primary : themeColors.textSecondary}
            />
          </MotionPressable>
        </View>

        {isExpanded && (
          <View
            style={[
              styles.previewDrawer,
              {
                backgroundColor: themeColors.surface,
                borderTopColor: themeColors.borderSubtle,
              },
            ]}
          >
            <ExerciseIllustration
              illustrationKey={item.illustrationKey}
              exerciseName={item.name}
              size={156}
            />
            {item.secondaryMuscles.length > 0 && (
              <Text style={[typography.caption, { color: themeColors.textSecondary }]}>
                Músculos secundários: {item.secondaryMuscles.join(', ')}
              </Text>
            )}
          </View>
        )}
      </View>
    );
  };

  const selectedCount = selectedQueue.length;
  const confirmLabel =
    selectedCount === 0
      ? 'SELECIONE EXERCÍCIOS'
      : selectedCount === 1
      ? 'ADICIONAR 1 EXERCÍCIO'
      : `ADICIONAR (${selectedCount}) NA ORDEM`;

  return (
    <View style={[styles.backdrop, { backgroundColor: themeColors.backdrop }]}>
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={onClose}
        accessible={false}
        importantForAccessibility="no"
      />

      <View
        style={[
          styles.sheet,
          {
            backgroundColor: themeColors.surface,
            borderColor: themeColors.borderSubtle,
          },
        ]}
      >
        <View
          style={[styles.dragHandle, { backgroundColor: themeColors.border }]}
          accessible={false}
          importantForAccessibility="no"
        />

        {/* Sheet Header */}
        <View style={styles.header}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[typography.kicker, { color: themeColors.primary }]}>
              Catálogo
            </Text>
            <Text
              ref={titleRef}
              style={[typography.titleLg, { color: themeColors.textPrimary }]}
              accessibilityRole="header"
            >
              Adicionar exercícios
            </Text>
            <Text style={[typography.bodyMd, { color: themeColors.textSecondary }]}>
              Toque na ordem que deseja executar (1º, 2º, 3º...).
            </Text>
          </View>

          <MotionPressable
            preset="iconAction"
            borderRadius={radii.md}
            onPress={onClose}
            contentStyle={[
              styles.closeBtn,
              {
                backgroundColor: themeColors.surfaceElevated,
                borderColor: themeColors.border,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Fechar seleção de exercícios"
          >
            <Ionicons name="close" size={20} color={themeColors.textPrimary} />
          </MotionPressable>
        </View>

        {/* Search Input */}
        <View style={styles.filterBlock}>
          <View
            style={[
              styles.searchBox,
              {
                backgroundColor: themeColors.surfaceElevated,
                borderColor: searchFocused ? themeColors.primary : themeColors.border,
                borderWidth: searchFocused ? borders.focus : borders.thin,
              },
            ]}
          >
            <Ionicons
              name="search-outline"
              size={18}
              color={themeColors.textMuted}
              importantForAccessibility="no"
            />
            <TextInput
              value={search}
              onChangeText={setSearch}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setSearchFocused(false)}
              placeholder="Buscar exercício ou grupo muscular"
              placeholderTextColor={themeColors.textMuted}
              style={[typography.bodyLg, styles.searchInput, { color: themeColors.textPrimary }]}
              accessibilityLabel="Buscar exercício ou grupo muscular"
              returnKeyType="search"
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
                <Ionicons name="close-circle" size={18} color={themeColors.textMuted} />
              </MotionPressable>
            )}
          </View>

          {/* Horizontal Filter Pills */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterScroll}
          >
            <MotionPressable
              preset="chip"
              haptic="selection"
              borderRadius={radii.pill}
              onPress={() => setOnlyNoEquipment((v) => !v)}
              contentStyle={[
                styles.filterPill,
                {
                  backgroundColor: onlyNoEquipment
                    ? themeColors.success
                    : themeColors.surfaceElevated,
                  borderColor: onlyNoEquipment
                    ? themeColors.success
                    : themeColors.border,
                },
              ]}
              accessibilityRole="button"
              accessibilityState={{ selected: onlyNoEquipment }}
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

            {MUSCLE_FILTERS.map((muscle) => {
              const active = selectedMuscle === muscle;
              return (
                <MotionPressable
                  key={muscle}
                  preset="chip"
                  haptic="selection"
                  borderRadius={radii.pill}
                  onPress={() => setSelectedMuscle(muscle)}
                  contentStyle={[
                    styles.filterPill,
                    {
                      backgroundColor: active
                        ? themeColors.primary
                        : themeColors.surfaceElevated,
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
                        color: active
                          ? themeColors.primaryContrast
                          : themeColors.textPrimary,
                      },
                    ]}
                  >
                    {muscle}
                  </Text>
                </MotionPressable>
              );
            })}
          </ScrollView>

          <View style={styles.resultMetaRow}>
            <Text style={[typography.caption, { color: themeColors.textSecondary }]}>
              {filtered.length}{' '}
              {filtered.length === 1 ? 'exercício encontrado' : 'exercícios encontrados'}
            </Text>
            {selectedCount > 0 && (
              <MotionPressable
                preset="chip"
                haptic="selection"
                borderRadius={radii.xs}
                onPress={() => setSelectedQueue([])}
                contentStyle={styles.clearQueueBtn}
                accessibilityRole="button"
                accessibilityLabel="Limpar seleção atual"
              >
                <Text style={[typography.labelSm, { color: themeColors.primary }]}>
                  Limpar fila ({selectedCount})
                </Text>
              </MotionPressable>
            )}
          </View>
        </View>

        {/* Filtered List */}
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          extraData={{ selectedQueue, expandedId, reduceMotionEnabled }}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Ionicons
                name="search-outline"
                size={28}
                color={themeColors.textMuted}
                importantForAccessibility="no"
              />
              <Text style={[typography.titleMd, { color: themeColors.textPrimary }]}>
                Nenhum exercício encontrado
              </Text>
              <Text
                style={[
                  typography.bodyMd,
                  { color: themeColors.textSecondary, textAlign: 'center' },
                ]}
              >
                Tente outro termo ou limpe os filtros de grupo muscular e equipamento.
              </Text>
              <MotionPressable
                preset="chip"
                sound="click"
                borderRadius={radii.md}
                onPress={clearFilters}
                contentStyle={[
                  styles.clearFiltersBtn,
                  {
                    backgroundColor: themeColors.primarySoft,
                    borderColor: themeColors.primary,
                  },
                ]}
                accessibilityRole="button"
              >
                <Text style={[typography.labelSm, { color: themeColors.primary }]}>
                  Limpar filtros
                </Text>
              </MotionPressable>
            </View>
          }
        />

        {/* Sticky Confirm Footer */}
        <View
          style={[
            styles.footer,
            footerElevation,
            {
              backgroundColor: themeColors.surface,
              borderTopColor: themeColors.borderSubtle,
              paddingBottom: Math.max(spacing.md, insets.bottom),
            },
          ]}
        >
          <MotionPressable
            preset="primaryCta"
            sound="click"
            disabled={selectedCount === 0}
            borderRadius={radii.md}
            rippleColor={themeColors.primaryContrast + '2E'}
            onPress={() => onConfirmAdd(selectedQueue)}
            contentStyle={[
              styles.confirmBtn,
              { backgroundColor: themeColors.primary },
            ]}
            accessibilityRole="button"
            accessibilityLabel={
              selectedCount === 0
                ? 'Selecione ao menos um exercício para adicionar'
                : `Adicionar ${selectedCount} ${
                    selectedCount === 1 ? 'exercício' : 'exercícios'
                  } na ordem escolhida`
            }
          >
            <Text style={[typography.labelLg, { color: themeColors.primaryContrast }]}>
              {confirmLabel}
            </Text>
          </MotionPressable>
        </View>
      </View>
    </View>
  );
};

export const ExercisePickerModal: React.FC<Props> = ({
  visible,
  existingExerciseIds,
  onClose,
  onConfirmAdd,
}) => {
  const { reduceMotionEnabled } = useApp();

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduceMotionEnabled ? 'none' : 'slide'}
      onRequestClose={onClose}
      accessibilityViewIsModal={true}
    >
      <ExercisePickerInner
        existingExerciseIds={existingExerciseIds}
        onClose={onClose}
        onConfirmAdd={onConfirmAdd}
      />
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    height: '92%',
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    borderTopWidth: borders.thin,
    paddingTop: spacing.sm,
    overflow: 'hidden',
  },
  dragHandle: {
    width: 38,
    height: 4,
    borderRadius: radii.pill,
    alignSelf: 'center',
    marginBottom: spacing.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.sm,
  },
  closeBtn: {
    width: 48,
    height: 48,
    borderWidth: borders.thin,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterBlock: {
    paddingHorizontal: spacing.lg,
    gap: spacing.xs,
    marginBottom: spacing.xs,
  },
  searchBox: {
    minHeight: 48,
    borderRadius: radii.md,
    paddingHorizontal: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  searchInput: {
    flex: 1,
    paddingVertical: spacing.xs,
  },
  clearSearchBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterScroll: {
    gap: spacing.xs,
    paddingVertical: 2,
  },
  filterPill: {
    minHeight: 44,
    paddingHorizontal: spacing.sm,
    borderWidth: borders.thin,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resultMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
  },
  clearQueueBtn: {
    minHeight: 44,
    paddingHorizontal: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContent: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xs,
    paddingBottom: spacing.xxl,
    gap: spacing.xs,
  },
  exerciseCard: {
    borderRadius: radii.lg,
    overflow: 'hidden',
  },
  rowMain: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: spacing.xs,
  },
  selectArea: {
    flex: 1,
    minHeight: 68,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  orderBadge: {
    width: 32,
    height: 32,
    borderRadius: radii.sm,
    borderWidth: borders.thin,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  muscleTag: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radii.xs,
  },
  alreadyTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radii.xs,
  },
  previewBtn: {
    width: 44,
    height: 44,
    borderWidth: borders.thin,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewDrawer: {
    borderTopWidth: borders.hairline,
    padding: spacing.md,
    gap: spacing.xs,
  },
  emptyBox: {
    padding: spacing.xl,
    alignItems: 'center',
    gap: spacing.sm,
  },
  clearFiltersBtn: {
    minHeight: 44,
    paddingHorizontal: spacing.md,
    borderWidth: borders.thin,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.xs,
  },
  footer: {
    borderTopWidth: borders.thin,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  confirmBtn: {
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
});
