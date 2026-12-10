import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  BackHandler,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { ExerciseIllustration } from '../components/ExerciseIllustration';
import { ExerciseSubstitutionModal } from '../components/ExerciseSubstitutionModal';
import { MetricStrip } from '../components/MetricStrip';
import { MotionPressable } from '../components/MotionPressable';
import { RestTimerSheet } from '../components/RestTimerSheet';
import { useApp } from '../context/AppContext';
import { getExerciseById } from '../data/exercises';
import { borders, radii, spacing, typography } from '../theme/tokens';

export default function WorkoutExecutionScreen() {
  const {
    themeColors,
    activeSession,
    toggleSetCompleted,
    setCurrentExerciseIndex,
    substituteExercise,
    discardActiveSession,
    skipRest,
  } = useApp();

  const [instructionsOpen, setInstructionsOpen] = useState(true);
  const [subModalVisible, setSubModalVisible] = useState(false);

  const totalExercises = activeSession?.exercises.length ?? 0;
  const currentIndex = activeSession?.currentExerciseIndex ?? 0;
  const currentPlanned = activeSession?.exercises[currentIndex];
  const currentExercise = currentPlanned
    ? getExerciseById(currentPlanned.exerciseId)
    : undefined;

  const totalCompletedSets = useMemo(() => {
    if (!activeSession) return 0;
    return Object.values(activeSession.completedSetsByExercise).reduce(
      (sum, arr) => sum + arr.length,
      0
    );
  }, [activeSession]);

  const handleExitAttempt = useCallback(() => {
    if (!activeSession || totalCompletedSets === 0) {
      discardActiveSession().then(() => router.back());
      return true;
    }

    Alert.alert(
      'Sair do treino agora?',
      'Você já marcou séries neste treino. Deseja pausar para continuar depois ou encerrar?',
      [
        { text: 'Continuar treinando', style: 'cancel' },
        {
          text: 'Pausar e retomar depois',
          onPress: async () => {
            await skipRest();
            router.back();
          },
        },
        {
          text: 'Descartar treino',
          style: 'destructive',
          onPress: async () => {
            await discardActiveSession();
            router.back();
          },
        },
      ]
    );
    return true;
  }, [activeSession, totalCompletedSets, discardActiveSession, skipRest]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', handleExitAttempt);
    return () => sub.remove();
  }, [handleExitAttempt]);

  if (!activeSession || !currentPlanned || !currentExercise) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: themeColors.background }]}>
        <View style={styles.emptyWrap}>
          <Text style={[typography.titleMd, { color: themeColors.textPrimary }]}>
            Nenhum treino ativo no momento.
          </Text>
          <MotionPressable
            preset="primaryCta"
            sound="click"
            onPress={() => router.replace('/(tabs)')}
            contentStyle={[
              styles.navPrimaryBtn,
              { backgroundColor: themeColors.primary, paddingHorizontal: spacing.xl },
            ]}
          >
            <Text style={[typography.labelLg, { color: themeColors.primaryContrast }]}>
              VOLTAR AO INÍCIO
            </Text>
          </MotionPressable>
        </View>
      </SafeAreaView>
    );
  }

  const completedSetsForCurrent = activeSession.completedSetsByExercise[currentIndex] ?? [];
  const isLastExercise = currentIndex === totalExercises - 1;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: themeColors.background }]}>
      {/* Clean Top Bar */}
      <View style={styles.topBar}>
        <MotionPressable
          preset="iconAction"
          borderRadius={radii.md}
          onPress={handleExitAttempt}
          contentStyle={[
            styles.iconSquircle,
            {
              backgroundColor: themeColors.surfaceElevated,
              borderColor: themeColors.borderSubtle,
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Sair ou pausar treino"
        >
          <Ionicons name="close" size={20} color={themeColors.textPrimary} />
        </MotionPressable>

        <View style={{ flex: 1, alignItems: 'center', paddingHorizontal: spacing.xs }}>
          <Text
            style={[typography.kicker, { color: themeColors.textMuted }]}
            numberOfLines={1}
          >
            {activeSession.title}
          </Text>
          <Text style={[typography.metricSm, { color: themeColors.primary }]}>
            {String(currentIndex + 1).padStart(2, '0')} /{' '}
            {String(totalExercises).padStart(2, '0')}
          </Text>
        </View>

        <MotionPressable
          preset="iconAction"
          sound="click"
          borderRadius={radii.md}
          onPress={() => setSubModalVisible(true)}
          contentStyle={[
            styles.iconSquircle,
            {
              backgroundColor: themeColors.surfaceElevated,
              borderColor: themeColors.borderSubtle,
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Substituir este exercício"
        >
          <Ionicons name="swap-horizontal" size={20} color={themeColors.primary} />
        </MotionPressable>
      </View>

      {/* Segmented Session Progress Bar */}
      <View style={styles.segmentedRow}>
        {activeSession.exercises.map((ex, idx) => {
          const doneCount = activeSession.completedSetsByExercise[idx]?.length ?? 0;
          const isComplete = doneCount >= ex.sets;
          const isCurrent = idx === currentIndex;
          return (
            <View
              key={`${ex.exerciseId}-${idx}`}
              style={[
                styles.segment,
                {
                  backgroundColor: isCurrent
                    ? themeColors.primary
                    : isComplete
                    ? themeColors.success
                    : themeColors.surfaceElevated,
                },
              ]}
            />
          );
        })}
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Exercise Stage Card */}
        <View
          style={[
            styles.card,
            {
              backgroundColor: themeColors.surface,
              borderColor: themeColors.borderSubtle,
            },
          ]}
        >
          <View style={styles.titleBlock}>
            <Text
              style={[typography.displaySm, { color: themeColors.textPrimary }]}
              accessibilityRole="header"
            >
              {currentExercise.name}
            </Text>
            <View style={styles.muscleTagsRow}>
              <View
                style={[
                  styles.primaryMuscleTag,
                  { backgroundColor: themeColors.primarySoft },
                ]}
              >
                <Text style={[typography.caption, { color: themeColors.primary, fontWeight: '700' }]}>
                  {currentExercise.primaryMuscle}
                </Text>
              </View>
              {currentExercise.secondaryMuscles.length > 0 && (
                <Text style={[typography.caption, { color: themeColors.textSecondary }]}>
                  + {currentExercise.secondaryMuscles.join(', ')}
                </Text>
              )}
            </View>
          </View>

          <ExerciseIllustration
            illustrationKey={currentExercise.illustrationKey}
            exerciseName={currentExercise.name}
            paused={subModalVisible}
          />

          {/* 3-Column Metric Strip */}
          <MetricStrip
            items={[
              { label: 'Séries', value: String(currentPlanned.sets) },
              {
                label: 'Meta',
                value: currentPlanned.isTimeBased
                  ? `${currentPlanned.durationSec} seg`
                  : `${currentPlanned.reps} reps`,
                accent: true,
              },
              { label: 'Descanso', value: `${currentPlanned.restSec}s` },
            ]}
          />

          {/* Sets Checklist */}
          <View style={styles.setsList}>
            {Array.from({ length: currentPlanned.sets }, (_, setIdx) => {
              const checked = completedSetsForCurrent.includes(setIdx);
              return (
                <MotionPressable
                  key={setIdx}
                  preset="setRow"
                  sound={checked ? 'none' : 'check'}
                  haptic="light"
                  borderRadius={radii.md}
                  onPress={() => toggleSetCompleted(currentIndex, setIdx)}
                  rippleColor={
                    checked ? themeColors.primarySoft : themeColors.successSoft
                  }
                  contentStyle={[
                    styles.setRow,
                    {
                      backgroundColor: checked
                        ? themeColors.successSoft
                        : themeColors.surfaceElevated,
                      borderColor: checked
                        ? themeColors.success
                        : themeColors.borderSubtle,
                    },
                  ]}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked }}
                  accessibilityLabel={`Série ${setIdx + 1} de ${currentPlanned.sets}, ${
                    currentPlanned.isTimeBased
                      ? `${currentPlanned.durationSec} segundos`
                      : `${currentPlanned.reps} repetições`
                  }`}
                >
                  <View
                    style={[
                      styles.setIndexBadge,
                      {
                        backgroundColor: checked
                          ? themeColors.success
                          : themeColors.surface,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        typography.metricSm,
                        {
                          color: checked
                            ? themeColors.successContrast
                            : themeColors.textSecondary,
                        },
                      ]}
                    >
                      {String(setIdx + 1).padStart(2, '0')}
                    </Text>
                  </View>

                  <Text
                    style={[
                      typography.bodyLg,
                      {
                        color: themeColors.textPrimary,
                        flex: 1,
                        fontWeight: '600',
                        fontVariant: ['tabular-nums'],
                      },
                    ]}
                  >
                    {currentPlanned.isTimeBased
                      ? `${currentPlanned.durationSec} segundos`
                      : `${currentPlanned.reps} repetições`}
                  </Text>

                  <View
                    style={[
                      styles.checkboxCircle,
                      {
                        backgroundColor: checked ? themeColors.success : 'transparent',
                        borderColor: checked ? themeColors.success : themeColors.border,
                      },
                    ]}
                  >
                    {checked && (
                      <Ionicons
                        name="checkmark"
                        size={17}
                        color={themeColors.successContrast}
                      />
                    )}
                  </View>
                </MotionPressable>
              );
            })}
          </View>

          {/* Expandable Execution Steps */}
          <View
            style={[
              styles.instructionsDivider,
              { borderTopColor: themeColors.borderSubtle },
            ]}
          >
            <MotionPressable
              preset="card"
              haptic="selection"
              onPress={() => setInstructionsOpen((prev) => !prev)}
              contentStyle={styles.instructionsHeader}
              accessibilityRole="button"
              accessibilityState={{ expanded: instructionsOpen }}
            >
              <Text style={[typography.kicker, { color: themeColors.textMuted }]}>
                Como executar
              </Text>
              <Ionicons
                name={instructionsOpen ? 'chevron-up' : 'chevron-down'}
                size={18}
                color={themeColors.textMuted}
              />
            </MotionPressable>

            {instructionsOpen && (
              <View style={styles.instructionsList}>
                {currentExercise.instructions.map((step, i) => (
                  <View key={i} style={styles.stepRow}>
                    <Text style={[typography.metricSm, { color: themeColors.primary, width: 22 }]}>
                      {String(i + 1).padStart(2, '0')}
                    </Text>
                    <Text
                      style={[
                        typography.bodyMd,
                        { color: themeColors.textSecondary, flex: 1 },
                      ]}
                    >
                      {step}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        </View>

        {/* Rest Timer Console */}
        <RestTimerSheet
          exerciseName={currentExercise.name}
          recommendedRestSec={currentPlanned.restSec}
        />

        {/* Navigation Buttons */}
        <View style={styles.navRow}>
          <MotionPressable
            preset="primaryCta"
            sound="click"
            disabled={currentIndex === 0}
            onPress={() => setCurrentExerciseIndex(currentIndex - 1)}
            contentStyle={[
              styles.navSecondaryBtn,
              {
                backgroundColor: themeColors.surface,
                borderColor: themeColors.borderSubtle,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Exercício anterior"
          >
            <Ionicons name="arrow-back" size={18} color={themeColors.textPrimary} />
            <Text style={[typography.labelLg, { color: themeColors.textPrimary }]}>
              Anterior
            </Text>
          </MotionPressable>

          {isLastExercise ? (
            <MotionPressable
              preset="primaryCta"
              sound="check"
              style={{ flex: 1 }}
              onPress={() => router.push('/summary')}
              rippleColor={themeColors.successContrast + '2E'}
              contentStyle={[
                styles.navPrimaryBtn,
                { backgroundColor: themeColors.success },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Finalizar treino"
            >
              <Ionicons
                name="checkmark-done"
                size={20}
                color={themeColors.successContrast}
              />
              <Text
                style={[
                  typography.labelLg,
                  styles.uppercase,
                  { color: themeColors.successContrast },
                ]}
              >
                Finalizar treino
              </Text>
            </MotionPressable>
          ) : (
            <MotionPressable
              preset="primaryCta"
              sound="click"
              style={{ flex: 1 }}
              onPress={() => setCurrentExerciseIndex(currentIndex + 1)}
              rippleColor={themeColors.primaryContrast + '2E'}
              contentStyle={[
                styles.navPrimaryBtn,
                { backgroundColor: themeColors.primary },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Próximo exercício"
            >
              <Text
                style={[
                  typography.labelLg,
                  styles.uppercase,
                  { color: themeColors.primaryContrast },
                ]}
              >
                Próximo
              </Text>
              <Ionicons
                name="arrow-forward"
                size={18}
                color={themeColors.primaryContrast}
              />
            </MotionPressable>
          )}
        </View>
      </ScrollView>

      <ExerciseSubstitutionModal
        visible={subModalVisible}
        exerciseId={currentPlanned.exerciseId}
        allowWeekScope={!activeSession.isAdHocCustom && !activeSession.sourceCustomWorkoutId}
        onClose={() => setSubModalVisible(false)}
        onSelect={async (newId, scope) => {
          await substituteExercise(currentIndex, newId, scope);
          setSubModalVisible(false);
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    gap: spacing.xs,
  },
  iconSquircle: {
    width: 44,
    height: 44,
    borderWidth: borders.thin,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentedRow: {
    flexDirection: 'row',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.xs,
    gap: 4,
  },
  segment: {
    flex: 1,
    height: 4,
    borderRadius: radii.pill,
  },
  scrollContent: {
    padding: spacing.md,
    gap: spacing.md,
    paddingBottom: spacing.xxl,
    maxWidth: 640,
    width: '100%',
    alignSelf: 'center',
  },
  card: {
    borderRadius: radii.xl,
    borderWidth: borders.thin,
    padding: spacing.md,
    gap: spacing.md,
  },
  titleBlock: {
    gap: 6,
  },
  muscleTagsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  primaryMuscleTag: {
    paddingHorizontal: spacing.xs,
    paddingVertical: 3,
    borderRadius: radii.xs,
  },
  setsList: {
    gap: spacing.xs,
  },
  setRow: {
    minHeight: 56,
    borderWidth: borders.thin,
    paddingHorizontal: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  setIndexBadge: {
    width: 32,
    height: 32,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxCircle: {
    width: 28,
    height: 28,
    borderRadius: radii.pill,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  instructionsDivider: {
    borderTopWidth: borders.hairline,
    paddingTop: spacing.xs,
  },
  instructionsHeader: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  instructionsList: {
    gap: 8,
    paddingTop: spacing.xxs,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.xs,
  },
  navRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  navSecondaryBtn: {
    minHeight: 54,
    borderWidth: borders.thin,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  navPrimaryBtn: {
    minHeight: 54,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  uppercase: {
    textTransform: 'uppercase',
  },
  emptyWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
    gap: spacing.md,
  },
});
