import React, { useMemo, useRef, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { ChooseWorkoutModal } from '../../components/ChooseWorkoutModal';
import { useApp } from '../../context/AppContext';
import { getExerciseById } from '../../data/exercises';
import {
  addDaysToDateKey,
  formatDurationReadable,
  formatReadableDatePT,
  getGreetingPT,
  getWeekdayNamePT,
  getWeekdayShortPT,
  getWeekStartDateKey,
  toLocalDateKey,
} from '../../services/dateUtils';
import { buildHistoryMap, getCalendarDayStatus } from '../../services/statsAndCalendar';
import { elevation, radii, spacing, typography } from '../../theme/tokens';
import { DayPlan } from '../../types';

export default function HomeScreen() {
  const {
    themeColors,
    weeklyPlan,
    history,
    activeSession,
    notificationGranted,
    requestNotifications,
    startOrResumeWorkout,
  } = useApp();

  const [chooseModalVisible, setChooseModalVisible] = useState(false);
  const isStartingRef = useRef(false);

  const now = useMemo(() => new Date(), []);
  const todayKey = toLocalDateKey(now);
  const dayOfWeek = now.getDay(); // 0 = Sunday

  const historyMap = useMemo(() => buildHistoryMap(history), [history]);
  const todayHistory = historyMap[todayKey];
  const todayPlan = weeklyPlan?.days.find((d) => d.dayOfWeek === dayOfWeek);
  const isRestDay = dayOfWeek === 0 || todayPlan?.isRest === true;
  const isCompletedToday = !!todayHistory;

  const greeting = getGreetingPT(now, isCompletedToday, isRestDay);

  const hasActiveToday = activeSession?.dateKey === todayKey;
  const activeDoneSets = useMemo(() => {
    if (!hasActiveToday || !activeSession) return 0;
    return Object.values(activeSession.completedSetsByExercise).reduce(
      (sum, arr) => sum + arr.length,
      0
    );
  }, [hasActiveToday, activeSession]);

  const activeTotalSets = useMemo(() => {
    if (!hasActiveToday || !activeSession) return 0;
    return activeSession.exercises.reduce((sum, ex) => sum + ex.sets, 0);
  }, [hasActiveToday, activeSession]);

  const weekStartKey = getWeekStartDateKey(now);
  const weekDays = useMemo(() => {
    return Array.from({ length: 7 }, (_, idx) => {
      const dateKey = addDaysToDateKey(weekStartKey, idx);
      const dow = (idx + 1) % 7; // Mon=1..Sat=6, Sun=0
      const status = getCalendarDayStatus(dateKey, todayKey, historyMap, weeklyPlan);
      return { dateKey, dow, status, isToday: dateKey === todayKey };
    });
  }, [weekStartKey, todayKey, historyMap, weeklyPlan]);

  const launchWorkout = async (planToStart: DayPlan, forceReplace: boolean) => {
    if (isStartingRef.current) return;
    isStartingRef.current = true;
    try {
      await startOrResumeWorkout(planToStart, todayKey, forceReplace);
      setChooseModalVisible(false);
      router.push('/workout');
    } finally {
      isStartingRef.current = false;
    }
  };

  const handleStartToday = async () => {
    if (hasActiveToday && activeSession) {
      if (isStartingRef.current) return;
      isStartingRef.current = true;
      try {
        router.push('/workout');
      } finally {
        isStartingRef.current = false;
      }
      return;
    }
    if (!todayPlan || todayPlan.isRest) return;
    await launchWorkout(todayPlan, false);
  };

  const handleSelectOtherWorkout = async (selectedDay: DayPlan) => {
    if (hasActiveToday && activeSession) {
      if (activeSession.dayOfWeek === selectedDay.dayOfWeek) {
        setChooseModalVisible(false);
        router.push('/workout');
        return;
      }

      if (activeDoneSets > 0) {
        Alert.alert(
          'Trocar treino em andamento?',
          `Você já concluiu ${activeDoneSets}/${activeTotalSets} séries de "${activeSession.title}". Deseja descartar esse progresso e iniciar "${selectedDay.title}"?`,
          [
            { text: 'Cancelar', style: 'cancel' },
            {
              text: 'Trocar treino',
              style: 'destructive',
              onPress: () => launchWorkout(selectedDay, true),
            },
          ]
        );
        return;
      }

      await launchWorkout(selectedDay, true);
      return;
    }

    if (isCompletedToday) {
      Alert.alert(
        'Treino de hoje já concluído',
        `Você já concluiu "${todayHistory.title}" hoje. Iniciar "${selectedDay.title}" substituirá o registro de hoje ao finalizar.`,
        [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: 'Iniciar mesmo assim',
            onPress: () => launchWorkout(selectedDay, true),
          },
        ]
      );
      return;
    }

    await launchWorkout(selectedDay, false);
  };

  const handleResetActiveWorkout = () => {
    if (!activeSession) return;
    const planForActive =
      weeklyPlan?.days.find((d) => d.dayOfWeek === activeSession.dayOfWeek) ??
      todayPlan;
    if (!planForActive || planForActive.isRest) return;

    if (activeDoneSets > 0) {
      Alert.alert(
        'Recomeçar treino do início?',
        `As ${activeDoneSets} séries já marcadas em "${activeSession.title}" serão zeradas para começar do primeiro exercício.`,
        [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: 'Recomeçar',
            style: 'destructive',
            onPress: () => launchWorkout(planForActive, true),
          },
        ]
      );
      return;
    }

    launchWorkout(planForActive, true);
  };

  // Source of truth for Today's Card display
  const displayedTitle = hasActiveToday
    ? activeSession.title
    : isCompletedToday
    ? todayHistory.title
    : todayPlan?.title ?? '';

  const displayedMuscles = hasActiveToday
    ? activeSession.muscleGroups
    : isCompletedToday
    ? todayHistory.muscleGroups
    : todayPlan?.muscleGroups ?? [];

  const displayedExercisesCount = hasActiveToday
    ? activeSession.exercises.length
    : isCompletedToday
    ? todayHistory.exercises.length
    : todayPlan?.exercises.length ?? 0;

  const displayedOriginDow = hasActiveToday
    ? activeSession.dayOfWeek
    : isCompletedToday
    ? todayHistory.dayOfWeek
    : dayOfWeek;

  const isDifferentDayWorkout = displayedOriginDow !== dayOfWeek;

  return (
    <SafeAreaView
      edges={['top']}
      style={[styles.safe, { backgroundColor: themeColors.background }]}
    >
      <ScrollView contentContainerStyle={styles.container}>
        {/* Header / Greeting */}
        <View style={styles.greetingBlock}>
          <Text style={[typography.labelSm, { color: themeColors.primary }]}>
            {formatReadableDatePT(now).toUpperCase()}
          </Text>
          <Text
            style={[typography.titleLg, { color: themeColors.textPrimary }]}
            accessibilityRole="header"
          >
            {greeting.title}
          </Text>
          <Text style={[typography.bodyMd, { color: themeColors.textSecondary }]}>
            {greeting.subtitle}
          </Text>
        </View>

        {/* Non-blocking notification permission banner */}
        {!notificationGranted && (
          <Pressable
            onPress={requestNotifications}
            style={[
              styles.banner,
              {
                backgroundColor: themeColors.warning + '1A',
                borderColor: themeColors.warning + '66',
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Ativar notificações para avisos de descanso em segundo plano"
          >
            <Ionicons name="notifications-outline" size={20} color={themeColors.warning} />
            <Text style={[typography.bodyMd, { color: themeColors.textPrimary, flex: 1 }]}>
              Ative as notificações para receber o alerta do cronômetro com a tela bloqueada.
            </Text>
            <Text style={[typography.labelSm, { color: themeColors.warning }]}>Ativar</Text>
          </Pressable>
        )}

        {/* Today's Workout Card or Rest Day Card */}
        {isRestDay && !hasActiveToday && !isCompletedToday ? (
          <View
            style={[
              styles.heroCard,
              elevation.sm,
              {
                backgroundColor: themeColors.surface,
                borderColor: themeColors.restDay + '55',
              },
            ]}
          >
            <View style={styles.cardHeaderRow}>
              <View style={[styles.pill, { backgroundColor: themeColors.surfaceElevated }]}>
                <Ionicons name="bed-outline" size={14} color={themeColors.restDay} />
                <Text style={[typography.labelSm, { color: themeColors.restDay }]}>
                  DESCANSO PROGRAMADO
                </Text>
              </View>
            </View>

            <Text style={[typography.titleLg, { color: themeColors.textPrimary }]}>
              Recuperação Muscular
            </Text>
            <Text style={[typography.bodyMd, { color: themeColors.textSecondary }]}>
              O domingo é reservado para o seu corpo se recuperar e ganhar força para a próxima
              semana.
            </Text>

            <View style={styles.restActions}>
              <Pressable
                onPress={() => router.push('/(tabs)/calendar')}
                style={[
                  styles.secondaryBtn,
                  {
                    backgroundColor: themeColors.surfaceElevated,
                    borderColor: themeColors.border,
                  },
                ]}
                accessibilityRole="button"
              >
                <Text style={[typography.labelSm, { color: themeColors.textPrimary }]}>
                  Ver histórico da semana
                </Text>
              </Pressable>

              <Pressable
                onPress={() => setChooseModalVisible(true)}
                style={styles.ghostBtn}
                accessibilityRole="button"
                accessibilityLabel="Escolher outro treino da semana para fazer hoje"
              >
                <Text style={[typography.labelSm, { color: themeColors.primary }]}>
                  Escolher outro treino mesmo assim
                </Text>
              </Pressable>
            </View>
          </View>
        ) : todayPlan || hasActiveToday || isCompletedToday ? (
          <View
            style={[
              styles.heroCard,
              elevation.sm,
              {
                backgroundColor: themeColors.surface,
                borderColor: isCompletedToday
                  ? themeColors.success + '66'
                  : themeColors.border + '40',
              },
            ]}
          >
            <View style={styles.cardHeaderRow}>
              <View
                style={[
                  styles.pill,
                  {
                    backgroundColor: isCompletedToday
                      ? themeColors.success + '22'
                      : hasActiveToday
                      ? themeColors.warning + '22'
                      : themeColors.surfaceElevated,
                  },
                ]}
              >
                <Text
                  style={[
                    typography.labelSm,
                    {
                      color: isCompletedToday
                        ? themeColors.success
                        : hasActiveToday
                        ? themeColors.warning
                        : themeColors.textSecondary,
                    },
                  ]}
                >
                  {isCompletedToday
                    ? 'CONCLUÍDO HOJE'
                    : hasActiveToday
                    ? 'EM ANDAMENTO'
                    : 'TREINO DE HOJE'}
                </Text>
              </View>

              <Text style={[typography.labelSm, { color: themeColors.textSecondary }]}>
                {displayedExercisesCount} exercícios
                {!isCompletedToday && todayPlan && !hasActiveToday
                  ? ` • ~${todayPlan.estimatedMinutes} min`
                  : ''}
              </Text>
            </View>

            {isDifferentDayWorkout && (
              <Text style={[typography.labelSm, { color: themeColors.primary }]}>
                Treino de {getWeekdayNamePT(displayedOriginDow)} • fazendo hoje
              </Text>
            )}

            <Text style={[typography.titleLg, { color: themeColors.textPrimary }]}>
              {displayedTitle}
            </Text>

            {/* Muscle group chips */}
            <View style={styles.muscleRow}>
              {displayedMuscles.map((muscle) => (
                <View
                  key={muscle}
                  style={[
                    styles.muscleChip,
                    { backgroundColor: themeColors.surfaceElevated },
                  ]}
                >
                  <Text style={[typography.labelSm, { color: themeColors.textPrimary }]}>
                    {muscle}
                  </Text>
                </View>
              ))}
            </View>

            {/* Full list of today's exercises */}
            {!isCompletedToday && (
              <View style={styles.previewList}>
                {(hasActiveToday ? activeSession.exercises : todayPlan?.exercises ?? []).map(
                  (item, idx) => {
                    const ex = getExerciseById(item.exerciseId);
                    return (
                      <Text
                        key={`${item.exerciseId}-${idx}`}
                        style={[typography.bodyMd, { color: themeColors.textSecondary }]}
                        numberOfLines={1}
                      >
                        • {ex?.name ?? item.exerciseId} ({item.sets}x{' '}
                        {item.isTimeBased ? `${item.durationSec}s` : `${item.reps}`})
                      </Text>
                    );
                  }
                )}
              </View>
            )}

            {isCompletedToday ? (
              <View style={styles.completedFooter}>
                <View style={styles.completedRow}>
                  <Ionicons name="checkmark-circle" size={20} color={themeColors.success} />
                  <Text style={[typography.bodyMd, { color: themeColors.success }]}>
                    Duração registrada: {formatDurationReadable(todayHistory.durationSec)}
                  </Text>
                </View>
                <Pressable
                  onPress={() => router.push('/(tabs)/calendar')}
                  style={[
                    styles.secondaryBtn,
                    {
                      backgroundColor: themeColors.surfaceElevated,
                      borderColor: themeColors.border,
                    },
                  ]}
                  accessibilityRole="button"
                >
                  <Text style={[typography.labelLg, { color: themeColors.textPrimary }]}>
                    VER NO CALENDÁRIO
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setChooseModalVisible(true)}
                  style={styles.ghostBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Escolher outro treino da semana"
                >
                  <Ionicons name="swap-horizontal" size={22} color={themeColors.primary} />
                </Pressable>
              </View>
            ) : (
              <View style={styles.iconActionsRow}>
                <Pressable
                  onPress={handleStartToday}
                  android_ripple={{ color: themeColors.primaryContrast + '29' }}
                  style={({ pressed }) => [
                    styles.iconPrimaryBtn,
                    elevation.md,
                    {
                      backgroundColor: themeColors.primary,
                      opacity: pressed ? 0.92 : 1,
                    },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={
                    hasActiveToday
                      ? `Continuar treino, ${activeDoneSets} de ${activeTotalSets} séries concluídas`
                      : 'Iniciar treino de hoje'
                  }
                >
                  <Ionicons name="play" size={24} color={themeColors.primaryContrast} />
                </Pressable>

                <Pressable
                  onPress={() => setChooseModalVisible(true)}
                  android_ripple={{ color: themeColors.primary + '1F' }}
                  style={({ pressed }) => [
                    styles.iconActionBtn,
                    {
                      backgroundColor: themeColors.surfaceElevated,
                      borderColor: themeColors.border,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="Escolher outro treino da semana para fazer hoje"
                >
                  <Ionicons name="swap-horizontal" size={22} color={themeColors.primary} />
                </Pressable>

                {hasActiveToday && (
                  <Pressable
                    onPress={handleResetActiveWorkout}
                    android_ripple={{ color: themeColors.danger + '22' }}
                    style={({ pressed }) => [
                      styles.iconActionBtn,
                      {
                        backgroundColor: themeColors.surfaceElevated,
                        borderColor: themeColors.border,
                        opacity: pressed ? 0.85 : 1,
                      },
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel="Recomeçar treino do início"
                  >
                    <Ionicons name="refresh" size={22} color={themeColors.danger} />
                  </Pressable>
                )}
              </View>
            )}
          </View>
        ) : null}

        {/* Weekly Overview Strip (Seg–Dom) */}
        <View style={[styles.sectionCard, { backgroundColor: themeColors.surface }]}>
          <Text style={[typography.titleMd, { color: themeColors.textPrimary }]}>
            Sua semana
          </Text>
          <View style={styles.weekStrip}>
            {weekDays.map((item) => {
              const dotColor =
                item.status === 'completed'
                  ? themeColors.success
                  : item.status === 'rest'
                  ? themeColors.restDay
                  : item.status === 'missed'
                  ? themeColors.danger
                  : themeColors.border + '55';

              return (
                <View
                  key={item.dateKey}
                  style={[
                    styles.weekDayCell,
                    {
                      backgroundColor: item.isToday
                        ? themeColors.primary + '22'
                        : themeColors.surfaceElevated,
                      borderColor: item.isToday ? themeColors.primary : 'transparent',
                    },
                  ]}
                >
                  <Text
                    style={[
                      typography.caption,
                      {
                        color: item.isToday ? themeColors.primary : themeColors.textSecondary,
                      },
                    ]}
                  >
                    {getWeekdayShortPT(item.dow)}
                  </Text>
                  <View style={[styles.statusDot, { backgroundColor: dotColor }]} />
                </View>
              );
            })}
          </View>
        </View>

        {/* Quick Shortcut to Library */}
        <Pressable
          onPress={() => router.push('/library')}
          android_ripple={{ color: themeColors.primary + '1F' }}
          style={[styles.shortcutCard, { backgroundColor: themeColors.surface }]}
          accessibilityRole="button"
          accessibilityLabel="Abrir biblioteca de exercícios"
        >
          <View style={[styles.iconCircle, { backgroundColor: themeColors.primary + '22' }]}>
            <Ionicons name="book-outline" size={22} color={themeColors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[typography.titleMd, { color: themeColors.textPrimary }]}>
              Biblioteca de Exercícios
            </Text>
            <Text style={[typography.bodyMd, { color: themeColors.textSecondary }]}>
              Consulte execução, músculos e alternativas sem equipamentos
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={themeColors.textSecondary} />
        </Pressable>
      </ScrollView>

      <ChooseWorkoutModal
        visible={chooseModalVisible}
        onClose={() => setChooseModalVisible(false)}
        onSelectDay={handleSelectOtherWorkout}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: {
    padding: spacing.md,
    gap: spacing.md,
    paddingBottom: spacing.xxl,
  },
  greetingBlock: {
    gap: 4,
  },
  banner: {
    borderRadius: radii.md,
    borderWidth: 1,
    padding: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 52,
  },
  heroCard: {
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.md,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: radii.pill,
  },
  muscleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  muscleChip: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: radii.sm,
  },
  previewList: {
    gap: 6,
  },
  iconActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  iconPrimaryBtn: {
    flex: 1,
    minHeight: 54,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconActionBtn: {
    minWidth: 56,
    minHeight: 54,
    borderRadius: radii.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  completedFooter: {
    gap: spacing.sm,
  },
  completedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  secondaryBtn: {
    minHeight: 48,
    borderRadius: radii.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  restActions: {
    gap: spacing.xs,
  },
  ghostBtn: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionCard: {
    borderRadius: radii.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  weekStrip: {
    flexDirection: 'row',
    gap: spacing.xxs,
  },
  weekDayCell: {
    flex: 1,
    minHeight: 52,
    borderRadius: radii.sm,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: radii.pill,
  },
  shortcutCard: {
    borderRadius: radii.lg,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 72,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
