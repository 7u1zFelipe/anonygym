import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { getExerciseById } from '../data/exercises';
import { findExerciseAlternatives } from '../services/workoutGenerator';
import { DIFFICULTY_LABELS } from '../services/exerciseLabels';
import { borders, radii, spacing, typography } from '../theme/tokens';
import { MotionPressable } from './MotionPressable';

interface Props {
  visible: boolean;
  exerciseId: string;
  allowWeekScope?: boolean;
  onClose: () => void;
  onSelect: (newExerciseId: string, scope: 'today' | 'week') => void;
}

export const ExerciseSubstitutionModal: React.FC<Props> = ({
  visible,
  exerciseId,
  allowWeekScope = true,
  onClose,
  onSelect,
}) => {
  const { themeColors, reduceMotionEnabled, profile } = useApp();
  const [scope, setScope] = useState<'today' | 'week'>('today');
  const effectiveScope: 'today' | 'week' = allowWeekScope ? scope : 'today';

  const currentExercise = getExerciseById(exerciseId);
  const alternatives = findExerciseAlternatives(
    exerciseId,
    profile?.equipments ?? ['nenhum']
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduceMotionEnabled ? 'none' : 'slide'}
      onRequestClose={onClose}
      accessibilityViewIsModal={true}
    >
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

          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={[typography.kicker, { color: themeColors.textSecondary }]}>
                Alternativas equivalentes
              </Text>
              <Text
                style={[typography.titleLg, { color: themeColors.textPrimary }]}
                accessibilityRole="header"
              >
                Substituir exercício
              </Text>
              <Text style={[typography.bodyMd, { color: themeColors.textSecondary }]}>
                Atual: {currentExercise?.name ?? ''}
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
                  borderColor: themeColors.borderSubtle,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Fechar janela de substituição"
            >
              <Ionicons name="close" size={20} color={themeColors.textPrimary} />
            </MotionPressable>
          </View>

          {/* Scope selector */}
          {allowWeekScope && (
            <View style={styles.scopeRow}>
              <MotionPressable
                preset="chip"
                haptic="selection"
                style={{ flex: 1 }}
                borderRadius={radii.md}
                onPress={() => setScope('today')}
                contentStyle={[
                  styles.scopeChip,
                  {
                    backgroundColor:
                      effectiveScope === 'today' ? themeColors.primary : themeColors.surfaceElevated,
                    borderColor:
                      effectiveScope === 'today' ? themeColors.primary : themeColors.borderSubtle,
                  },
                ]}
                accessibilityRole="button"
                accessibilityState={{ selected: effectiveScope === 'today' }}
              >
                <Text
                  style={[
                    typography.labelSm,
                    {
                      color:
                        effectiveScope === 'today'
                          ? themeColors.primaryContrast
                          : themeColors.textPrimary,
                    },
                  ]}
                >
                  Apenas hoje
                </Text>
              </MotionPressable>

              <MotionPressable
                preset="chip"
                haptic="selection"
                style={{ flex: 1 }}
                borderRadius={radii.md}
                onPress={() => setScope('week')}
                contentStyle={[
                  styles.scopeChip,
                  {
                    backgroundColor:
                      effectiveScope === 'week' ? themeColors.primary : themeColors.surfaceElevated,
                    borderColor:
                      effectiveScope === 'week' ? themeColors.primary : themeColors.borderSubtle,
                  },
                ]}
                accessibilityRole="button"
                accessibilityState={{ selected: effectiveScope === 'week' }}
              >
                <Text
                  style={[
                    typography.labelSm,
                    {
                      color:
                        effectiveScope === 'week'
                          ? themeColors.primaryContrast
                          : themeColors.textPrimary,
                    },
                  ]}
                >
                  Para toda a semana
                </Text>
              </MotionPressable>
            </View>
          )}

          <ScrollView contentContainerStyle={styles.list}>
            {alternatives.length === 0 ? (
              <View style={styles.emptyBox}>
                <Text
                  style={[
                    typography.bodyMd,
                    { color: themeColors.textSecondary, textAlign: 'center' },
                  ]}
                >
                  Nenhuma alternativa disponível no mesmo grupo muscular para seus equipamentos atuais.
                </Text>
              </View>
            ) : (
              alternatives.map((alt) => (
                <MotionPressable
                  key={alt.id}
                  preset="card"
                  sound="click"
                  borderRadius={radii.lg}
                  onPress={() => onSelect(alt.id, effectiveScope)}
                  contentStyle={[
                    styles.altCard,
                    {
                      backgroundColor: themeColors.surfaceElevated,
                      borderColor: themeColors.borderSubtle,
                    },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={`Substituir por ${alt.name}, dificuldade ${DIFFICULTY_LABELS[alt.difficulty] ?? alt.difficulty}`}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={[typography.titleMd, { color: themeColors.textPrimary }]}>
                      {alt.name}
                    </Text>
                    <Text style={[typography.metricSm, { color: themeColors.textSecondary }]}>
                      {alt.primaryMuscle} · {DIFFICULTY_LABELS[alt.difficulty] ?? alt.difficulty} ·{' '}
                      {alt.isTimeBased
                        ? `${alt.defaultDurationSec}s`
                        : `${alt.defaultReps} reps`}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.swapBadge,
                      { backgroundColor: themeColors.surfaceElevated },
                    ]}
                  >
                    <Ionicons name="swap-horizontal" size={18} color={themeColors.textSecondary} />
                  </View>
                </MotionPressable>
              ))
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '82%',
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    borderTopWidth: borders.thin,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.lg,
    gap: spacing.md,
  },
  dragHandle: {
    width: 38,
    height: 4,
    borderRadius: radii.pill,
    alignSelf: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  closeBtn: {
    width: 44,
    height: 44,
    borderWidth: borders.thin,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scopeRow: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  scopeChip: {
    minHeight: 48,
    borderWidth: borders.thin,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
  list: {
    gap: spacing.sm,
    paddingBottom: spacing.xl,
  },
  altCard: {
    minHeight: 68,
    borderWidth: borders.thin,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  swapBadge: {
    width: 36,
    height: 36,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBox: {
    padding: spacing.xl,
    alignItems: 'center',
  },
});
