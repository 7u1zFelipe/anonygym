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
import { ChooseWorkoutModal } from '../../components/ChooseWorkoutModal';
import {
  ExerciseLedgerItem,
  IndexedExerciseList,
} from '../../components/IndexedExerciseRow';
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
  formatReadableDatePT,
  getGreetingPT,
  getWeekdayNamePT,
  getWeekdayShortPT,
  getWeekStartDateKey,
  toLocalDateKey,
} from '../../services/dateUtils';
import { buildHistoryMap, getCalendarDayStatus } from '../../services/statsAndCalendar';
import { borders, elevation, radii, spacing, typography } from '../../theme/tokens';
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

  const greeting = getGreetingPT(now, isCompletedToday, isRestDay && !hasActiveToday);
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
      };
    });
  }, [hasActiveToday, activeSession, todayPlan]);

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
        {/* Editorial Greeting Header */}
        <View style={styles.greetingBlock}>
          <View style={styles.kickerRow}>
            <View style={[styles.kickerDash, { backgroundColor: themeColors.primary }]} />
            <Text style={[typography.kicker, { color: themeColors.primary }]}>
              {formatReadableDatePT(now)}
            </Text>
          </View>
          <Text
            style={[typography.displaySm, { color: themeColors.textPrimary }]}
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
          <MotionPressable
            preset="card"
            haptic="selection"
            borderRadius={radii.md}
            onPress={requestNotifications}
            contentStyle={[
              styles.banner,
              {
                backgroundColor: themeColors.warningSoft,
                borderColor: themeColors.warning,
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
          </MotionPressable>
        )}

        {/* Today's Hero Card or Rest Day Card */}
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
            <View style={[styles.heroAccentBar, { backgroundColor: themeColors.restDay }]} />
            <View style={styles.heroBody}>
              <View style={styles.cardHeaderRow}>
                <View style={[styles.pill, { backgroundColor: themeColors.restDaySoft }]}>
                  <Ionicons name="bed-outline" size={14} color={themeColors.restDay} />
                  <Text style={[typography.kicker, { color: themeColors.restDay }]}>
                    Descanso programado
                  </Text>
                </View>
              </View>

              <Text style={[typography.titleLg, { color: themeColors.textPrimary }]}>
                Recuperação Muscular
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
                  <Text style={[typography.labelSm, { color: themeColors.primary }]}>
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
                backgroundColor: isCompletedToday
                  ? themeColors.surface
                  : themeColors.surfaceAccent,
                borderColor: isCompletedToday
                  ? themeColors.success
                  : themeColors.borderSubtle,
              },
            ]}
          >
            <View style={[styles.heroAccentBar, { backgroundColor: heroAccentColor }]} />
            <View style={styles.heroBody}>
              <View style={styles.cardHeaderRow}>
                <View
                  style={[
                    styles.pill,
                    {
                      backgroundColor: isCompletedToday
                        ? themeColors.successSoft
                        : hasActiveToday
                        ? themeColors.warningSoft
                        : themeColors.primarySoft,
                    },
                  ]}
                >
                  <View
                    style={[styles.pillDot, { backgroundColor: heroAccentColor }]}
                  />
                  <Text style={[typography.kicker, { color: heroAccentColor }]}>
                    {isCompletedToday
                      ? 'Concluído hoje'
                      : hasActiveToday
                      ? `Em andamento · ${activeDoneSets}/${activeTotalSets}`
                      : 'Treino de hoje'}
                  </Text>
                </View>

                <Text style={[typography.metricSm, { color: themeColors.textSecondary }]}>
                  {displayedExercisesCount} EX
                  {!isCompletedToday && todayPlan && !hasActiveToday
                    ? ` · ~${todayPlan.estimatedMinutes} MIN`
                    : ''}
                </Text>
              </View>

              {isDisplayedAdHocCustom ? (
                <Text style={[typography.labelSm, { color: themeColors.primary }]}>
                  {isCompletedToday
                    ? 'Treino personalizado · concluído hoje'
                    : 'Treino personalizado · fazendo hoje'}
                </Text>
              ) : isDifferentDayWorkout ? (
                <Text style={[typography.labelSm, { color: themeColors.primary }]}>
                  Treino de {getWeekdayNamePT(displayedOriginDow)} ·{' '}
                  {isCompletedToday ? 'concluído hoje' : 'fazendo hoje'}
                </Text>
              ) : isDisplayedCustom ? (
                <Text style={[typography.labelSm, { color: themeColors.primary }]}>
                  Treino personalizado
                </Text>
              ) : null}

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
                      {
                        backgroundColor: themeColors.surface,
                        borderColor: themeColors.borderSubtle,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        typography.caption,
                        { color: themeColors.textPrimary, fontWeight: '700' },
                      ]}
                    >
                      {muscle}
                    </Text>
                  </View>
                ))}
              </View>

              {/* Full numbered exercise list (01, 02, 03...) */}
              {!isCompletedToday && <IndexedExerciseList items={ledgerItems} />}

              {isCompletedToday ? (
                <View style={styles.completedFooter}>
                  <View style={styles.completedRow}>
                    <Ionicons name="checkmark-circle" size={20} color={themeColors.success} />
                    <Text
                      style={[
                        typography.bodyMd,
                        { color: themeColors.success, fontWeight: '600' },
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
                        VER NO CALENDÁRIO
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
                      <Ionicons name="swap-horizontal" size={22} color={themeColors.primary} />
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
                    <Ionicons name="swap-horizontal" size={22} color={themeColors.primary} />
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

        {/* Tactile Weekly Overview Strip (Seg–Dom) */}
        <View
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
              <Text style={[typography.metricSm, { color: themeColors.primary }]}>
                {completedInWeekCount}/{scheduledTrainingDaysCount}
              </Text>
              <MotionPressable
                preset="chip"
                sound="click"
                haptic="selection"
                borderRadius={radii.pill}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                onPress={() => router.push('/my-workouts?tab=week')}
                contentStyle={[
                  styles.weekEditPill,
                  {
                    backgroundColor: themeColors.primarySoft,
                  },
                ]}
                accessibilityRole="button"
                accessibilityLabel="Montar ou editar treinos da semana"
              >
                <Ionicons
                  name="create-outline"
                  size={13}
                  color={themeColors.primary}
                  importantForAccessibility="no"
                />
                <Text style={[typography.labelSm, { color: themeColors.primary }]}>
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
                    backgroundColor: item.isToday
                      ? themeColors.surfaceAccent
                      : themeColors.surfaceElevated,
                    borderColor: item.isToday ? themeColors.primary : 'transparent',
                  },
                ]}
              >
                <Text
                  style={[
                    typography.caption,
                    {
                      color: item.isToday
                        ? themeColors.primary
                        : themeColors.textSecondary,
                      fontWeight: item.isToday ? '800' : '600',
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
                      { backgroundColor: themeColors.dangerSoft },
                    ]}
                  >
                    <Ionicons name="close" size={12} color={themeColors.danger} />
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
        </View>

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
          <View
            style={[
              styles.squircleIcon,
              { backgroundColor: themeColors.primarySoft },
            ]}
          >
            <Ionicons name="create-outline" size={22} color={themeColors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[typography.titleMd, { color: themeColors.textPrimary }]}>
              Meus Treinos & Semana
            </Text>
            <Text style={[typography.bodyMd, { color: themeColors.textSecondary }]}>
              {customWorkouts.length > 0
                ? `${customWorkouts.length} ${
                    customWorkouts.length === 1 ? 'treino criado' : 'treinos criados'
                  } · Personalize qualquer dia`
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
          <View
            style={[
              styles.squircleIcon,
              { backgroundColor: themeColors.primarySoft },
            ]}
          >
            <Ionicons name="book-outline" size={22} color={themeColors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[typography.titleMd, { color: themeColors.textPrimary }]}>
              Biblioteca de Exercícios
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
    paddingBottom: spacing.xxl,
    maxWidth: 640,
    width: '100%',
    alignSelf: 'center',
  },
  greetingBlock: {
    gap: 4,
  },
  kickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginBottom: 2,
  },
  kickerDash: {
    width: 14,
    height: 3,
    borderRadius: radii.pill,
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
  heroAccentBar: {
    height: borders.accentBar,
    width: '100%',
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
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: radii.pill,
  },
  pillDot: {
    width: 6,
    height: 6,
    borderRadius: radii.pill,
  },
  muscleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  muscleChip: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: radii.xs,
    borderWidth: borders.thin,
  },
  iconActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  iconPrimaryBtn: {
    minHeight: 54,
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
    paddingVertical: 6,
    minHeight: 36,
  },
  weekStrip: {
    flexDirection: 'row',
    gap: 5,
  },
  weekDayCell: {
    flex: 1,
    minHeight: 64,
    borderRadius: radii.md,
    borderWidth: borders.focus,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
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
    minHeight: 74,
  },
  squircleIcon: {
    width: 44,
    height: 44,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
