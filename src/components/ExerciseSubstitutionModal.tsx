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
import { radii, spacing, typography } from '../theme/tokens';

interface Props {
  visible: boolean;
  exerciseId: string;
  onClose: () => void;
  onSelect: (newExerciseId: string, scope: 'today' | 'week') => void;
}

export const ExerciseSubstitutionModal: React.FC<Props> = ({
  visible,
  exerciseId,
  onClose,
  onSelect,
}) => {
  const { themeColors, profile } = useApp();
  const [scope, setScope] = useState<'today' | 'week'>('today');

  const currentExercise = getExerciseById(exerciseId);
  const alternatives = findExerciseAlternatives(
    exerciseId,
    profile?.equipments ?? ['nenhum']
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      accessibilityViewIsModal={true}
    >
      <View style={styles.backdrop}>
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: themeColors.surface,
              borderColor: themeColors.border + '40',
            },
          ]}
        >
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={[typography.titleMd, { color: themeColors.textPrimary }]}>
                Substituir exercício
              </Text>
              <Text style={[typography.bodyMd, { color: themeColors.textSecondary }]}>
                Atual: {currentExercise?.name ?? ''}
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel="Fechar janela de substituição"
            >
              <Ionicons name="close" size={24} color={themeColors.textPrimary} />
            </Pressable>
          </View>

          {/* Scope selector */}
          <View style={styles.scopeRow}>
            <Pressable
              onPress={() => setScope('today')}
              style={[
                styles.scopeChip,
                {
                  backgroundColor:
                    scope === 'today' ? themeColors.primary : themeColors.surfaceElevated,
                  borderColor: scope === 'today' ? themeColors.primary : themeColors.border,
                },
              ]}
              accessibilityRole="button"
              accessibilityState={{ selected: scope === 'today' }}
            >
              <Text
                style={[
                  typography.labelSm,
                  {
                    color:
                      scope === 'today' ? themeColors.primaryContrast : themeColors.textPrimary,
                  },
                ]}
              >
                Apenas hoje
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setScope('week')}
              style={[
                styles.scopeChip,
                {
                  backgroundColor:
                    scope === 'week' ? themeColors.primary : themeColors.surfaceElevated,
                  borderColor: scope === 'week' ? themeColors.primary : themeColors.border,
                },
              ]}
              accessibilityRole="button"
              accessibilityState={{ selected: scope === 'week' }}
            >
              <Text
                style={[
                  typography.labelSm,
                  {
                    color:
                      scope === 'week' ? themeColors.primaryContrast : themeColors.textPrimary,
                  },
                ]}
              >
                Para toda a semana
              </Text>
            </Pressable>
          </View>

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
                <Pressable
                  key={alt.id}
                  onPress={() => onSelect(alt.id, scope)}
                  android_ripple={{ color: themeColors.primary + '22' }}
                  style={[
                    styles.altCard,
                    {
                      backgroundColor: themeColors.surfaceElevated,
                      borderColor: themeColors.border + '40',
                    },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={`Substituir por ${alt.name}, dificuldade ${alt.difficulty}`}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[typography.titleMd, { color: themeColors.textPrimary }]}>
                      {alt.name}
                    </Text>
                    <Text style={[typography.bodyMd, { color: themeColors.textSecondary }]}>
                      {alt.primaryMuscle} • {alt.difficulty} •{' '}
                      {alt.isTimeBased
                        ? `${alt.defaultDurationSec}s`
                        : `${alt.defaultReps} reps`}
                    </Text>
                  </View>
                  <Ionicons name="swap-horizontal" size={22} color={themeColors.primary} />
                </Pressable>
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
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '80%',
    borderTopLeftRadius: radii.lg,
    borderTopRightRadius: radii.lg,
    borderTopWidth: 1,
    padding: spacing.lg,
    gap: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  closeBtn: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scopeRow: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  scopeChip: {
    flex: 1,
    minHeight: 48,
    borderRadius: radii.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
  list: {
    gap: spacing.sm,
    paddingBottom: spacing.xl,
  },
  altCard: {
    minHeight: 64,
    borderRadius: radii.md,
    borderWidth: 1,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  emptyBox: {
    padding: spacing.xl,
    alignItems: 'center',
  },
});
