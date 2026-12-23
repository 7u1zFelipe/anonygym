import React, { useMemo, useRef, useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { ExerciseIllustration } from '../../components/ExerciseIllustration';
import { ChooseWorkoutModal } from '../../components/ChooseWorkoutModal';
import {
  ExerciseLedgerItem,
  IndexedExerciseList,
} from '../../components/IndexedExerciseRow';
import { ChalkTally, Reveal } from '../../components/Motion';
import { MotionPressable } from '../../components/MotionPressable';
import { useApp } from '../../context/AppContext';
import { getExerciseById } from '../../data/exercises';
import {
  buildDayPlanFromCustomWorkout,
  getDayPlanSource,
} from '../../services/customWorkouts';
import { recalculateDayEstimatedMinutes } from '../../services/workoutGenerator';
import {
  addDaysToDateKey,
  formatDurationReadable,
  getTodayHeadingPT,
  getWeekdayNamePT,
  getWeekdayShortPT,
  getWeekStartDateKey,
  toLocalDateKey,
} from '../../services/dateUtils';
import { buildHistoryMap, getCalendarDayStatus } from '../../services/statsAndCalendar';
import { borders, elevation, fonts, radii, spacing, typography } from '../../theme/tokens';
import { DayPlan } from '../../types';

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const {
    themeColors,
    settings,
    weeklyPlan,
    customWorkouts,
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
  const dayOfWeek = now.getDay();

  const historyMap = useMemo(() => buildHistoryMap(history), [history]);
  const todayHistory = historyMap[todayKey];
  const todayPlan = weeklyPlan?.days.find((d) => d.dayOfWeek === dayOfWeek);
  const isRestDay = todayPlan ? todayPlan.isRest : dayOfWeek === 0;
  const isCompletedToday = !!todayHistory;
  const hasActiveToday = activeSession?.dateKey === todayKey;

  const greeting = getTodayHeadingPT(now, isCompletedToday, isRestDay && !hasActiveToday);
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
      const dow = (idx + 1) % 7;
      const status = getCalendarDayStatus(dateKey, todayKey, historyMap, weeklyPlan);
      return { dateKey, dow, status, isToday: dateKey === todayKey };
    });
  }, [weekStartKey, todayKey, historyMap, weeklyPlan]);

  const completedInWeekCount = useMemo(
    () => weekDays.filter((d) => d.status === 'completed').length,
    [weekDays]
  );

  const scheduledTrainingDaysCount = useMemo(() => {
    if (!weeklyPlan) return 6;
    return weeklyPlan.days.filter((d) => !d.isRest).length;
  }, [weeklyPlan]);

  const launchWorkout = async (
    planToStart: DayPlan,
    forceReplace: boolean,
    isAdHocCustom: boolean = false
  ) => {
    if (isStartingRef.current) return;
    isStartingRef.current = true;
    try {
      await startOrResumeWorkout(planToStart, todayKey, forceReplace, {
        isAdHocCustom,
      });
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
    await launchWorkout(todayPlan, false, false);
  };

  const handleSelectOtherWorkout = async (
    selectedDay: DayPlan,
    isAdHocCustom: boolean = false
  ) => {
    if (hasActiveToday && activeSession) {
      const sameActive = isAdHocCustom
        ? Boolean(activeSession.isAdHocCustom) &&
          activeSession.sourceCustomWorkoutId === selectedDay.customWorkoutId
        : !activeSession.isAdHocCustom &&
          activeSession.dayOfWeek === selectedDay.dayOfWeek &&
          activeSession.sourceCustomWorkoutId === selectedDay.customWorkoutId;

      if (sameActive) {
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
              onPress: () => launchWorkout(selectedDay, true, isAdHocCustom),
            },
          ]
        );
        return;
      }

      await launchWorkout(selectedDay, true, isAdHocCustom);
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
            onPress: () => launchWorkout(selectedDay, true, isAdHocCustom),
          },
        ]
      );
      return;
    }

    await launchWorkout(selectedDay, false, isAdHocCustom);
  };

  const handleResetActiveWorkout = () => {
    if (!activeSession) return;
    let planForActive: DayPlan | undefined;
    const isAdHoc = Boolean(activeSession.isAdHocCustom);

    if (isAdHoc && activeSession.sourceCustomWorkoutId) {
      const cw = customWorkouts.find((c) => c.id === activeSession.sourceCustomWorkoutId);
      if (cw) {
        planForActive = buildDayPlanFromCustomWorkout(-1, cw);
      }
    }
    if (!planForActive) {
      planForActive =
        weeklyPlan?.days.find((d) => d.dayOfWeek === activeSession.dayOfWeek) ??
        todayPlan;
    }
    // Fallback to activeSession's own exercises if the original weekday was changed to Rest
    if (!planForActive || planForActive.isRest) {
      planForActive = {
        dayOfWeek: activeSession.dayOfWeek,
        isRest: false,
        title: activeSession.title,
        muscleGroups: activeSession.muscleGroups,
        intensity: 'moderada',
        estimatedMinutes: recalculateDayEstimatedMinutes(activeSession.exercises),
        exercises: activeSession.exercises,
        source: activeSession.sourceCustomWorkoutId ? 'custom' : 'app',
        customWorkoutId: activeSession.sourceCustomWorkoutId,
      };
    }

    const resolvedPlan = planForActive;

    if (activeDoneSets > 0) {
      Alert.alert(
        'Recomeçar treino do início?',
        `As ${activeDoneSets} séries já marcadas em "${activeSession.title}" serão zeradas para começar do primeiro exercício.`,
        [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: 'Recomeçar',
            style: 'destructive',
            onPress: () => launchWorkout(resolvedPlan, true, isAdHoc),
          },
        ]
      );
      return;
    }

    launchWorkout(resolvedPlan, true, isAdHoc);
  };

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

  const isDisplayedAdHocCustom = hasActiveToday
    ? Boolean(activeSession.isAdHocCustom)
    : displayedOriginDow < 0;

  const isDifferentDayWorkout =
    !isDisplayedAdHocCustom &&
    displayedOriginDow >= 0 &&
    displayedOriginDow !== dayOfWeek;

  const isDisplayedCustom = hasActiveToday
    ? Boolean(activeSession.sourceCustomWorkoutId)
    : !isCompletedToday && todayPlan
    ? getDayPlanSource(todayPlan) === 'custom'
    : false;

  const ledgerItems: ExerciseLedgerItem[] = useMemo(() => {
    const source = hasActiveToday
      ? activeSession.exercises
      : todayPlan?.exercises ?? [];
    return source.map((item, idx) => {
      const ex = getExerciseById(item.exerciseId);
      const doneSets = hasActiveToday
        ? activeSession.completedSetsByExercise[idx]?.length ?? 0
        : 0;
      return {
        key: `${item.exerciseId}-${idx}`,
        name: ex?.name ?? item.exerciseId,
        prescription: item.isTimeBased
          ? `${item.sets}×${item.durationSec}s`
          : `${item.sets}×${item.reps}`,
        completed: hasActiveToday && doneSets >= item.sets,
        sets: hasActiveToday ? { done: doneSets, total: item.sets } : undefined,
      };
    });
  }, [hasActiveToday, activeSession, todayPlan]);

  // Next unfinished exercise of the session, or the one that opens today's workout.
  const featuredExercise = useMemo(() => {
    const planned = hasActiveToday ? activeSession.exercises : todayPlan?.exercises ?? [];
    const nextIdx = ledgerItems.findIndex((item) => !item.completed);
    const next = planned[Math.max(0, nextIdx)];
    return next ? getExerciseById(next.exerciseId) : undefined;
  }, [hasActiveToday, activeSession, todayPlan, ledgerItems]);

  const cardElevation = settings.theme === 'light' ? elevation.sm : elevation.none;
  const heroAccentColor = isCompletedToday
    ? themeColors.success
    : hasActiveToday
    ? themeColors.warning
    : themeColors.primary;

  return (
    <View
      style={[
        styles.safe,
        { backgroundColor: themeColors.background, paddingTop: insets.top },
      ]}
    >
      <ScrollView contentContainerStyle={styles.container}>
        <Reveal style={styles.greetingBlock}>
          <Text
            style={[typography.displaySm, { color: themeColors.textPrimary }]}
            accessibilityRole="header"
          >
            {greeting.title}
          </Text>
          <Text style={[typography.bodyLg, { color: themeColors.textSecondary }]}>
            {greeting.subtitle}
          </Text>
        </Reveal>

        {/* Non-blocking notification permission banner */}
        {!notificationGranted && (
          <MotionPressable
            preset="card"
            haptic="selection"
            borderRadius={radii.md}
            onPress={requestNotifications}
            contentStyle={[
              styles.banner,
              {
                backgroundColor: themeColors.surface,
                borderColor: themeColors.borderSubtle,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Ativar notificações para avisos de descanso em segundo plano"
          >
            <Ionicons name="notifications-outline" size={20} color={themeColors.textSecondary} />
            <Text style={[typography.bodyMd, { color: themeColors.textPrimary, flex: 1 }]}>
              Receba o aviso de descanso com a tela bloqueada
            </Text>
            <Text style={[typography.labelSm, { color: themeColors.textPrimary }]}>Ativar</Text>
          </MotionPressable>
        )}

        {/* Today's Hero Card or Rest Day Card */}
        <Reveal order={1}>
        {isRestDay && !hasActiveToday && !isCompletedToday ? (
          <View
            style={[
              styles.heroCard,
              cardElevation,
              {
                backgroundColor: themeColors.surface,
                borderColor: themeColors.borderSubtle,
              },
            ]}
          >
            <View style={styles.heroBody}>
              <Text style={[typography.titleLg, { color: themeColors.textPrimary }]}>
                Recuperação muscular
              </Text>
              <Text style={[typography.bodyMd, { color: themeColors.textSecondary }]}>
                {dayOfWeek === 0
                  ? 'O domingo é reservado para o seu corpo se recuperar e ganhar força para a próxima semana.'
                  : 'Hoje está configurado como dia de descanso na sua programação semanal.'}
              </Text>

              <View style={styles.restActions}>
                <MotionPressable
                  preset="primaryCta"
                  sound="click"
                  onPress={() => router.push('/(tabs)/calendar')}
                  contentStyle={[
                    styles.secondaryBtn,
                    {
                      backgroundColor: themeColors.surfaceElevated,
                      borderColor: themeColors.borderSubtle,
                    },
                  ]}
                  accessibilityRole="button"
                >
                  <Text style={[typography.labelSm, { color: themeColors.textPrimary }]}>
                    Ver histórico da semana
                  </Text>
                </MotionPressable>

                <MotionPressable
                  preset="chip"
                  sound="click"
                  onPress={() => setChooseModalVisible(true)}
                  contentStyle={styles.ghostBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Escolher outro treino da semana para fazer hoje"
                >
                  <Text style={[typography.labelSm, { color: themeColors.textSecondary }]}>
                    Escolher outro treino mesmo assim
                  </Text>
                </MotionPressable>
              </View>
            </View>
          </View>
        ) : todayPlan || hasActiveToday || isCompletedToday ? (
          <View
            style={[
              styles.heroCard,
              cardElevation,
              {
                backgroundColor: themeColors.surface,
                borderColor: themeColors.borderSubtle,
              },
            ]}
          >
            <View style={styles.heroBody}>
              <View style={styles.cardHeaderRow}>
                <View style={styles.statusRow}>
                  {(isCompletedToday || hasActiveToday) && (
                    <View style={[styles.pillDot, { backgroundColor: heroAccentColor }]} />
                  )}
                  <Text style={[typography.kicker, { color: themeColors.textSecondary }]}>
                    {isCompletedToday
                      ? 'Concluído hoje'
                      : hasActiveToday
                      ? `Em andamento, ${activeDoneSets} de ${activeTotalSets} séries`
                      : 'Treino de hoje'}
                  </Text>
                </View>

                <Text style={[typography.metricSm, { color: themeColors.textSecondary }]}>
                  {displayedExercisesCount} {displayedExercisesCount === 1 ? 'exercício' : 'exercícios'}
                  {!isCompletedToday && todayPlan && !hasActiveToday
                    ? ` · ${todayPlan.estimatedMinutes} min`
                    : ''}
                </Text>
              </View>

              {isDisplayedAdHocCustom ? (
                <Text style={[typography.labelSm, { color: themeColors.textSecondary }]}>
                  {isCompletedToday
                    ? 'Treino personalizado · concluído hoje'
                    : 'Treino personalizado · fazendo hoje'}
                </Text>
              ) : isDifferentDayWorkout ? (
                <Text style={[typography.labelSm, { color: themeColors.textSecondary }]}>
                  Treino de {getWeekdayNamePT(displayedOriginDow)} ·{' '}
                  {isCompletedToday ? 'concluído hoje' : 'fazendo hoje'}
                </Text>
              ) : isDisplayedCustom ? (
                <Text style={[typography.labelSm, { color: themeColors.textSecondary }]}>
                  Treino personalizado
                </Text>
              ) : null}

              <Text style={[typography.titleLg, { color: themeColors.textPrimary }]}>
                {displayedTitle}
              </Text>

              <Text style={[typography.bodyMd, styles.muscles, { color: themeColors.textSecondary }]}>
                {displayedMuscles.join(', ')}
              </Text>

              {/* The next movement, performed by the athlete */}
              {!isCompletedToday && featuredExercise && (
                <Reveal key={featuredExercise.id} order={2}>
                  <ExerciseIllustration
                    illustrationKey={featuredExercise.illustrationKey}
                    exerciseName={featuredExercise.name}
                    size={208}
                    paused={chooseModalVisible}
                    showCaption={false}
                  />
                </Reveal>
              )}

              {!isCompletedToday && <IndexedExerciseList items={ledgerItems} />}

              {isCompletedToday ? (
                <View style={styles.completedFooter}>
                  <View style={styles.completedRow}>
                    <Ionicons name="checkmark-circle" size={20} color={themeColors.success} />
                    <Text
                      style={[
                        typography.bodyMd,
                        { color: themeColors.success, fontFamily: fonts.medium },
                      ]}
                    >
                      Duração registrada: {formatDurationReadable(todayHistory.durationSec)}
                    </Text>
                  </View>
                  <View style={styles.iconActionsRow}>
                    <MotionPressable
                      preset="primaryCta"
                      sound="click"
                      style={{ flex: 1 }}
                      onPress={() => router.push('/(tabs)/calendar')}
                      contentStyle={[
                        styles.secondaryBtn,
                        {
                          backgroundColor: themeColors.surfaceElevated,
                          borderColor: themeColors.borderSubtle,
                        },
                      ]}
                      accessibilityRole="button"
                    >
                      <Text style={[typography.labelLg, { color: themeColors.textPrimary }]}>
                        Ver no calendário
                      </Text>
                    </MotionPressable>
                    <MotionPressable
                      preset="iconAction"
                      sound="click"
                      onPress={() => setChooseModalVisible(true)}
                      contentStyle={[
                        styles.iconActionBtn,
                        {
                          backgroundColor: themeColors.surfaceElevated,
                          borderColor: themeColors.borderSubtle,
                        },
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel="Escolher outro treino da semana"
                    >
                      <Ionicons name="swap-horizontal" size={22} color={themeColors.textSecondary} />
                    </MotionPressable>
                  </View>
                </View>
              ) : (
                /* Icon-only action cluster requested by user (Play, Swap, Reset) */
                <View style={styles.iconActionsRow}>
                  <MotionPressable
                    preset="primaryCta"
                    sound="click"
                    style={{ flex: 1 }}
                    onPress={handleStartToday}
                    rippleColor={themeColors.primaryContrast + '2E'}
                    contentStyle={[
                      styles.iconPrimaryBtn,
                      { backgroundColor: themeColors.primary },
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={
                      hasActiveToday
                        ? `Continuar treino, ${activeDoneSets} de ${activeTotalSets} séries concluídas`
                        : 'Iniciar treino de hoje'
                    }
                  >
                    <Ionicons name="play" size={24} color={themeColors.primaryContrast} />
                  </MotionPressable>

                  <MotionPressable
                    preset="iconAction"
                    sound="click"
                    onPress={() => setChooseModalVisible(true)}
                    contentStyle={[
                      styles.iconActionBtn,
                      {
                        backgroundColor: themeColors.surface,
                        borderColor: themeColors.borderSubtle,
                      },
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel="Escolher outro treino da semana para fazer hoje"
                  >
                    <Ionicons name="swap-horizontal" size={22} color={themeColors.textSecondary} />
                  </MotionPressable>

                  {hasActiveToday && (
                    <MotionPressable
                      preset="iconAction"
                      sound="click"
                      onPress={handleResetActiveWorkout}
                      rippleColor={themeColors.dangerSoft}
                      contentStyle={[
                        styles.iconActionBtn,
                        {
                          backgroundColor: themeColors.dangerSoft,
                          borderColor: themeColors.danger,
                        },
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel="Recomeçar treino do início"
                    >
                      <Ionicons name="refresh" size={22} color={themeColors.danger} />
                    </MotionPressable>
                  )}
                </View>
              )}
            </View>
          </View>
        ) : null}
        </Reveal>

        {/* Weekly overview, Monday to Sunday */}
        <Reveal
          order={2}
          style={[
            styles.sectionCard,
            cardElevation,
            {
              backgroundColor: themeColors.surface,
              borderColor: themeColors.borderSubtle,
            },
          ]}
        >
          <View style={styles.weekHeader}>
            <Text style={[typography.kicker, { color: themeColors.textMuted }]}>
              Sua semana
            </Text>
            <View style={styles.weekHeaderRight}>
              <View
                accessible
                accessibilityLabel={`${completedInWeekCount} de ${scheduledTrainingDaysCount} treinos feitos na semana`}
              >
                <ChalkTally
                  done={completedInWeekCount}
                  total={scheduledTrainingDaysCount}
                  color={themeColors.textPrimary}
                  mutedColor={themeColors.border}
                />
              </View>
              <MotionPressable
                preset="chip"
                sound="click"
                haptic="selection"
                borderRadius={radii.sm}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                onPress={() => router.push('/my-workouts?tab=week')}
                contentStyle={[
                  styles.weekEditPill,
                  {
                    backgroundColor: themeColors.surfaceElevated,
                  },
                ]}
                accessibilityRole="button"
                accessibilityLabel="Montar ou editar treinos da semana"
              >
                <Ionicons
                  name="create-outline"
                  size={13}
                  color={themeColors.textSecondary}
                  importantForAccessibility="no"
                />
                <Text style={[typography.labelSm, { color: themeColors.textSecondary }]}>
                  Montar
                </Text>
              </MotionPressable>
            </View>
          </View>

          <View style={styles.weekStrip}>
            {weekDays.map((item) => (
              <View
                key={item.dateKey}
                style={[
                  styles.weekDayCell,
                  {
                    backgroundColor: item.isToday ? themeColors.surfaceElevated : 'transparent',
                  },
                ]}
              >
                <Text
                  style={[
                    typography.caption,
                    {
                      color: item.isToday ? themeColors.textPrimary : themeColors.textMuted,
                      fontFamily: item.isToday ? fonts.semibold : fonts.medium,
                    },
                  ]}
                >
                  {getWeekdayShortPT(item.dow)}
                </Text>

                {item.status === 'completed' ? (
                  <View
                    style={[
                      styles.weekStatusCircle,
                      { backgroundColor: themeColors.success },
                    ]}
                  >
                    <Ionicons
                      name="checkmark"
                      size={13}
                      color={themeColors.successContrast}
                    />
                  </View>
                ) : item.isToday ? (
                  <View
                    style={[
                      styles.weekStatusCircle,
                      {
                        borderWidth: 2,
                        borderColor: themeColors.primary,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.todayCoreDot,
                        { backgroundColor: themeColors.primary },
                      ]}
                    />
                  </View>
                ) : item.status === 'missed' ? (
                  <View
                    style={[
                      styles.weekStatusCircle,
                      { backgroundColor: themeColors.restDaySoft },
                    ]}
                  >
                    <Ionicons name="close" size={12} color={themeColors.textMuted} />
                  </View>
                ) : item.status === 'rest' ? (
                  <View
                    style={[
                      styles.weekStatusCircle,
                      { backgroundColor: themeColors.restDaySoft },
                    ]}
                  >
                    <View
                      style={[
                        styles.restDash,
                        { backgroundColor: themeColors.restDay },
                      ]}
                    />
                  </View>
                ) : (
                  <View
                    style={[
                      styles.weekStatusCircle,
                      {
                        borderWidth: 1.5,
                        borderColor: themeColors.borderSubtle,
                      },
                    ]}
                  />
                )}
              </View>
            ))}
          </View>
        </Reveal>

        {/* Quick Shortcut to Custom Workouts & Weekly Builder */}
        <MotionPressable
          preset="card"
          sound="click"
          borderRadius={radii.lg}
          onPress={() => router.push('/my-workouts')}
          contentStyle={[
            styles.shortcutCard,
            cardElevation,
            {
              backgroundColor: themeColors.surface,
              borderColor: themeColors.borderSubtle,
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Abrir Meus Treinos e Montar Semana"
        >
          <Ionicons name="create-outline" size={20} color={themeColors.textSecondary} />
          <View style={{ flex: 1 }}>
            <Text style={[typography.titleMd, { color: themeColors.textPrimary }]}>
              Meus treinos e semana
            </Text>
            <Text style={[typography.bodyMd, { color: themeColors.textSecondary }]}>
              {customWorkouts.length > 0
                ? `${customWorkouts.length} ${
                    customWorkouts.length === 1 ? 'treino criado' : 'treinos criados'
                  } para usar em qualquer dia`
                : 'Crie seus próprios treinos e monte sua semana'}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={themeColors.textMuted} />
        </MotionPressable>

        {/* Quick Shortcut to Library */}
        <MotionPressable
          preset="card"
          sound="click"
          borderRadius={radii.lg}
          onPress={() => router.push('/library')}
          contentStyle={[
            styles.shortcutCard,
            cardElevation,
            {
              backgroundColor: themeColors.surface,
              borderColor: themeColors.borderSubtle,
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Abrir biblioteca de exercícios"
        >
          <Ionicons name="book-outline" size={20} color={themeColors.textSecondary} />
          <View style={{ flex: 1 }}>
            <Text style={[typography.titleMd, { color: themeColors.textPrimary }]}>
              Biblioteca de exercícios
            </Text>
            <Text style={[typography.bodyMd, { color: themeColors.textSecondary }]}>
              Animações, execução e alternativas sem equipamentos
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={themeColors.textMuted} />
        </MotionPressable>
      </ScrollView>

      <ChooseWorkoutModal
        visible={chooseModalVisible}
        onClose={() => setChooseModalVisible(false)}
        onSelectDay={handleSelectOtherWorkout}
        onOpenMyWorkouts={() => {
          setChooseModalVisible(false);
          router.push('/my-workouts');
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: {
    padding: spacing.md,
    gap: spacing.md,
    paddingTop: spacing.xl,
    paddingBottom: spacing.xxl,
    maxWidth: 640,
    width: '100%',
    alignSelf: 'center',
  },
  greetingBlock: {
    gap: 4,
  },
  banner: {
    borderWidth: borders.thin,
    padding: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 52,
  },
  heroCard: {
    borderRadius: radii.xl,
    borderWidth: borders.thin,
    overflow: 'hidden',
  },
  heroBody: {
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
  pillDot: {
    width: 6,
    height: 6,
    borderRadius: radii.pill,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  muscles: {
    marginTop: -spacing.sm,
  },
  iconActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  iconPrimaryBtn: {
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconActionBtn: {
    width: 54,
    height: 54,
    borderWidth: borders.thin,
    alignItems: 'center',
    justifyContent: 'center',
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
    minHeight: 52,
    borderWidth: borders.thin,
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
    borderWidth: borders.thin,
    padding: spacing.md,
    gap: spacing.sm,
  },
  weekHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  weekHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  weekEditPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 8,
    minHeight: 36,
  },
  weekStrip: {
    flexDirection: 'row',
    gap: 4,
  },
  weekDayCell: {
    flex: 1,
    minHeight: 64,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  weekStatusCircle: {
    width: 24,
    height: 24,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  todayCoreDot: {
    width: 6,
    height: 6,
    borderRadius: radii.pill,
  },
  restDash: {
    width: 8,
    height: 2,
    borderRadius: radii.pill,
  },
  shortcutCard: {
    borderWidth: borders.thin,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 76,
  },
});
