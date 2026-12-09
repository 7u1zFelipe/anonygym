import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  BackHandler,
  Pressable,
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
import { RestTimerSheet } from '../components/RestTimerSheet';
import { useApp } from '../context/AppContext';
import { getExerciseById } from '../data/exercises';
import { radii, spacing, typography } from '../theme/tokens';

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
          <Pressable
            onPress={() => router.replace('/(tabs)')}
            style={[styles.navPrimaryBtn, { backgroundColor: themeColors.primary }]}
          >
            <Text style={[typography.labelLg, { color: themeColors.primaryContrast }]}>
              VOLTAR AO INÍCIO
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const completedSetsForCurrent = activeSession.completedSetsByExercise[currentIndex] ?? [];
  const isLastExercise = currentIndex === totalExercises - 1;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: themeColors.background }]}>
      {/* Top Bar */}
      <View style={[styles.topBar, { borderBottomColor: themeColors.border + '33' }]}>
        <Pressable
          onPress={handleExitAttempt}
          style={styles.iconBtn}
          accessibilityRole="button"
          accessibilityLabel="Sair ou pausar treino"
        >
          <Ionicons name="close" size={24} color={themeColors.textPrimary} />
        </Pressable>

        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={[typography.labelSm, { color: themeColors.primary }]}>
            Exercício {currentIndex + 1} de {totalExercises}
          </Text>
          <Text
            style={[typography.bodyMd, { color: themeColors.textSecondary }]}
            numberOfLines={1}
          >
            {activeSession.title}
          </Text>
        </View>

        <Pressable
          onPress={() => setSubModalVisible(true)}
          style={styles.iconBtn}
          accessibilityRole="button"
          accessibilityLabel="Substituir este exercício"
        >
          <Ionicons name="swap-horizontal" size={22} color={themeColors.primary} />
        </Pressable>
      </View>

      {/* Session Progress Bar */}
      <View style={[styles.progressTrack, { backgroundColor: themeColors.surfaceElevated }]}>
        <View
          style={[
            styles.progressFill,
            {
              width: `${Math.round(((currentIndex + 1) / totalExercises) * 100)}%`,
              backgroundColor: themeColors.primary,
            },
          ]}
        />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Exercise Card */}
        <View style={[styles.card, { backgroundColor: themeColors.surface }]}>
          <Text
            style={[typography.titleLg, { color: themeColors.textPrimary }]}
            accessibilityRole="header"
          >
            {currentExercise.name}
          </Text>
          <Text style={[typography.bodyMd, { color: themeColors.textSecondary }]}>
            Principal: {currentExercise.primaryMuscle}
            {currentExercise.secondaryMuscles.length > 0
              ? ` • Secundários: ${currentExercise.secondaryMuscles.join(', ')}`
              : ''}
          </Text>

          <ExerciseIllustration
            illustrationKey={currentExercise.illustrationKey}
            exerciseName={currentExercise.name}
            paused={subModalVisible}
          />

          {/* Target Summary */}
          <View style={styles.metaRow}>
            <View style={[styles.metaChip, { backgroundColor: themeColors.surfaceElevated }]}>
              <Text style={[typography.labelSm, { color: themeColors.textPrimary }]}>
                {currentPlanned.sets} séries
              </Text>
            </View>
            <View style={[styles.metaChip, { backgroundColor: themeColors.surfaceElevated }]}>
              <Text style={[typography.labelSm, { color: themeColors.textPrimary }]}>
                {currentPlanned.isTimeBased
                  ? `${currentPlanned.durationSec}s por série`
                  : `${currentPlanned.reps} repetições`}
              </Text>
            </View>
            <View style={[styles.metaChip, { backgroundColor: themeColors.surfaceElevated }]}>
              <Text style={[typography.labelSm, { color: themeColors.textSecondary }]}>
                Descanso: {currentPlanned.restSec}s
              </Text>
            </View>
          </View>

          {/* Sets Checklist */}
          <View style={styles.setsList}>
            {Array.from({ length: currentPlanned.sets }, (_, setIdx) => {
              const checked = completedSetsForCurrent.includes(setIdx);
              return (
                <Pressable
                  key={setIdx}
                  onPress={() => toggleSetCompleted(currentIndex, setIdx)}
                  android_ripple={{ color: themeColors.primary + '22' }}
                  style={[
                    styles.setRow,
                    {
                      backgroundColor: checked
                        ? themeColors.success + '24'
                        : themeColors.surfaceElevated,
                      borderColor: checked ? themeColors.success : themeColors.border + '66',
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
                  <Text style={[typography.labelLg, { color: themeColors.textSecondary }]}>
                    Série {setIdx + 1}
                  </Text>
                  <Text
                    style={[
                      typography.bodyLg,
                      {
                        color: themeColors.textPrimary,
                        flex: 1,
                        fontVariant: ['tabular-nums'],
                      },
                    ]}
                  >
                    {currentPlanned.isTimeBased
                      ? `${currentPlanned.durationSec} seg`
                      : `${currentPlanned.reps} reps`}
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
                      <Ionicons name="checkmark" size={18} color={themeColors.primaryContrast} />
                    )}
                  </View>
                </Pressable>
              );
            })}
          </View>

          {/* Expandable Instructions */}
          <Pressable
            onPress={() => setInstructionsOpen((prev) => !prev)}
            style={styles.instructionsHeader}
            accessibilityRole="button"
            accessibilityState={{ expanded: instructionsOpen }}
          >
            <Text style={[typography.titleMd, { color: themeColors.textPrimary }]}>
              Como executar
            </Text>
            <Ionicons
              name={instructionsOpen ? 'chevron-up' : 'chevron-down'}
              size={20}
              color={themeColors.textSecondary}
            />
          </Pressable>

          {instructionsOpen && (
            <View style={styles.instructionsList}>
              {currentExercise.instructions.map((step, i) => (
                <Text
                  key={i}
                  style={[typography.bodyMd, { color: themeColors.textSecondary }]}
                >
                  {i + 1}. {step}
                </Text>
              ))}
            </View>
          )}
        </View>

        {/* Rest Timer Widget */}
        <RestTimerSheet
          exerciseName={currentExercise.name}
          recommendedRestSec={currentPlanned.restSec}
        />

        {/* Navigation Buttons */}
        <View style={styles.navRow}>
          <Pressable
            onPress={() => setCurrentExerciseIndex(currentIndex - 1)}
            disabled={currentIndex === 0}
            style={[
              styles.navSecondaryBtn,
              {
                backgroundColor: themeColors.surface,
                borderColor: themeColors.border,
                opacity: currentIndex === 0 ? 0.4 : 1,
              },
            ]}
            accessibilityRole="button"
            accessibilityState={{ disabled: currentIndex === 0 }}
            accessibilityLabel="Exercício anterior"
          >
            <Ionicons name="arrow-back" size={18} color={themeColors.textPrimary} />
            <Text style={[typography.labelLg, { color: themeColors.textPrimary }]}>
              Anterior
            </Text>
          </Pressable>

          {isLastExercise ? (
            <Pressable
              onPress={() => router.push('/summary')}
              style={[styles.navPrimaryBtn, { backgroundColor: themeColors.success }]}
              accessibilityRole="button"
              accessibilityLabel="Finalizar treino"
            >
              <Ionicons name="checkmark-done" size={20} color={themeColors.primaryContrast} />
              <Text style={[typography.labelLg, { color: themeColors.primaryContrast }]}>
                FINALIZAR TREINO
              </Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={() => setCurrentExerciseIndex(currentIndex + 1)}
              style={[styles.navPrimaryBtn, { backgroundColor: themeColors.primary }]}
              accessibilityRole="button"
              accessibilityLabel="Próximo exercício"
            >
              <Text style={[typography.labelLg, { color: themeColors.primaryContrast }]}>
                PRÓXIMO
              </Text>
              <Ionicons name="arrow-forward" size={18} color={themeColors.primaryContrast} />
            </Pressable>
          )}
        </View>
      </ScrollView>

      <ExerciseSubstitutionModal
        visible={subModalVisible}
        exerciseId={currentPlanned.exerciseId}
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
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderBottomWidth: 1,
  },
  iconBtn: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressTrack: {
    height: 4,
    width: '100%',
  },
  progressFill: {
    height: '100%',
  },
  scrollContent: {
    padding: spacing.md,
    gap: spacing.md,
    paddingBottom: spacing.xxl,
  },
  card: {
    borderRadius: radii.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  metaChip: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: radii.sm,
  },
  setsList: {
    gap: spacing.xs,
    marginTop: spacing.xxs,
  },
  setRow: {
    minHeight: 52,
    borderRadius: radii.sm,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  checkboxCircle: {
    width: 28,
    height: 28,
    borderRadius: radii.pill,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  instructionsHeader: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.xs,
  },
  instructionsList: {
    gap: 6,
  },
  navRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  navSecondaryBtn: {
    minHeight: 52,
    borderRadius: radii.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  navPrimaryBtn: {
    flex: 1,
    minHeight: 52,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  emptyWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
    gap: spacing.md,
  },
});
