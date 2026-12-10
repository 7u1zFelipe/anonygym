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
import { router, useLocalSearchParams } from 'expo-router';
import { AssignDayWorkoutModal } from '../components/AssignDayWorkoutModal';
import {
  ExerciseLedgerItem,
  IndexedExerciseList,
} from '../components/IndexedExerciseRow';
import { MetricStrip } from '../components/MetricStrip';
import { MotionPressable } from '../components/MotionPressable';
import { DayAssignmentSelection, useApp } from '../context/AppContext';
import { getExerciseById } from '../data/exercises';
import { a11yAnnounce } from '../services/a11yAnnounce';
import {
  buildDayPlanFromCustomWorkout,
  countCustomWeekDays,
  getAssignedWeekdaysForCustom,
  getDayPlanSource,
  hasCustomWeekAssignments,
  WEEKDAY_ORDER,
} from '../services/customWorkouts';
import {
  getWeekdayNamePT,
  getWeekdayShortPT,
  toLocalDateKey,
} from '../services/dateUtils';
import { borders, elevation, radii, spacing, typography } from '../theme/tokens';
import { CustomWorkout, DayPlan } from '../types';

type HubTab = 'week' | 'custom';

export default function MyWorkoutsHubScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ tab?: string }>();
  const initialTab: HubTab = params.tab === 'custom' ? 'custom' : 'week';

  const {
    themeColors,
    reduceMotionEnabled,
    settings,
    weeklyPlan,
    customWorkouts,
    activeSession,
    history,
    assignDayWorkout,
    restoreDefaultWeek,
    duplicateCustomWorkoutById,
    deleteCustomWorkout,
    startOrResumeWorkout,
  } = useApp();

  const [activeTab, setActiveTab] = useState<HubTab>(initialTab);
  const [assigningDow, setAssigningDow] = useState<number | null>(null);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const actionLockRef = useRef(false);

  const now = useMemo(() => new Date(), []);
  const todayDow = now.getDay();
  const todayKey = toLocalDateKey(now);
  const hasActiveToday = activeSession?.dateKey === todayKey;
  const completedToday = useMemo(
    () => history.some((h) => h.dateKey === todayKey),
    [history, todayKey]
  );

  const orderedDays = useMemo(() => {
    if (!weeklyPlan) return [];
    return WEEKDAY_ORDER.map((dow) =>
      weeklyPlan.days.find((d) => d.dayOfWeek === dow)
    ).filter((d): d is DayPlan => Boolean(d));
  }, [weeklyPlan]);

  const weekSummary = useMemo(() => {
    const trainingCount = orderedDays.filter((d) => !d.isRest).length;
    const restCount = orderedDays.filter((d) => d.isRest).length;
    const customCount = countCustomWeekDays(weeklyPlan);
    return {
      trainingCount,
      restCount,
      customCount,
      allRest: orderedDays.length > 0 && trainingCount === 0,
    };
  }, [orderedDays, weeklyPlan]);

  const weekMetricItems = useMemo(
    () => [
      { label: 'Treinos', value: String(weekSummary.trainingCount), accent: true },
      { label: 'Custom', value: String(weekSummary.customCount) },
      { label: 'Descanso', value: String(weekSummary.restCount) },
    ],
    [weekSummary]
  );

  const currentAssigningDayPlan = useMemo(
    () =>
      assigningDow !== null
        ? weeklyPlan?.days.find((d) => d.dayOfWeek === assigningDow) ?? null
        : null,
    [assigningDow, weeklyPlan]
  );

  const hasCustomizedWeek = useMemo(
    () => hasCustomWeekAssignments(weeklyPlan),
    [weeklyPlan]
  );

  const handleConfirmDayAssignment = async (
    selection: DayAssignmentSelection,
    label: string
  ) => {
    if (assigningDow === null || actionLockRef.current) return;
    const targetDow = assigningDow;
    const weekdayName = getWeekdayNamePT(targetDow);

    const apply = async (discardActiveIfToday: boolean) => {
      actionLockRef.current = true;
      try {
        await assignDayWorkout(targetDow, selection, discardActiveIfToday);
        setAssigningDow(null);
        a11yAnnounce.assignWeekday(weekdayName, label, selection.kind);
      } finally {
        actionLockRef.current = false;
      }
    };

    if (targetDow === todayDow && hasActiveToday && activeSession) {
      Alert.alert(
        'Treino de hoje em andamento',
        `Você já iniciou "${activeSession.title}" hoje. Deseja manter a sessão atual e salvar "${label}" na semana, ou descartar o progresso e aplicar agora?`,
        [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: 'Manter treino de hoje',
            onPress: () => apply(false),
          },
          {
            text: 'Descartar e aplicar hoje',
            style: 'destructive',
            onPress: () => apply(true),
          },
        ]
      );
      return;
    }

    await apply(false);
  };

  const handleRestoreDefaultWeek = () => {
    if (hasActiveToday && activeSession) {
      Alert.alert(
        'Treino em andamento',
        'Conclua ou descarte o treino pausado de hoje antes de restaurar toda a semana padrão.'
      );
      return;
    }

    Alert.alert(
      'Restaurar semana padrão do app?',
      'Todos os dias voltarão à programação automática do seu perfil (Segunda a Sábado com Domingo de descanso). Seus treinos criados em "Meus treinos" e seu histórico serão mantidos.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Restaurar semana',
          style: 'destructive',
          onPress: async () => {
            if (actionLockRef.current) return;
            actionLockRef.current = true;
            try {
              await restoreDefaultWeek(false);
            } finally {
              actionLockRef.current = false;
            }
          },
        },
      ]
    );
  };

  const handleStartCustomToday = async (cw: CustomWorkout) => {
    if (actionLockRef.current) return;
    const assignedDows = getAssignedWeekdaysForCustom(weeklyPlan, cw.id);
    const matchedDow = assignedDows.includes(todayDow)
      ? todayDow
      : assignedDows.length > 0
      ? assignedDows[0]
      : -1;
    const isAdHoc = matchedDow < 0;
    const dayPlan = buildDayPlanFromCustomWorkout(matchedDow, cw);

    const launch = async (forceReplace: boolean) => {
      actionLockRef.current = true;
      try {
        await startOrResumeWorkout(dayPlan, todayKey, forceReplace, {
          isAdHocCustom: isAdHoc,
        });
        router.push('/workout');
      } finally {
        actionLockRef.current = false;
      }
    };

    if (hasActiveToday && activeSession) {
      const sameRunning =
        activeSession.sourceCustomWorkoutId === cw.id &&
        Boolean(activeSession.isAdHocCustom) === isAdHoc;
      if (sameRunning) {
        router.push('/workout');
        return;
      }

      const doneSets = Object.values(activeSession.completedSetsByExercise).reduce(
        (sum, arr) => sum + arr.length,
        0
      );
      if (doneSets > 0) {
        Alert.alert(
          'Trocar treino em andamento?',
          `Você já concluiu ${doneSets} séries em "${activeSession.title}". Deseja descartar esse progresso e iniciar "${cw.name}"?`,
          [
            { text: 'Cancelar', style: 'cancel' },
            {
              text: 'Trocar treino',
              style: 'destructive',
              onPress: () => launch(true),
            },
          ]
        );
        return;
      }
      await launch(true);
      return;
    }

    if (completedToday) {
      Alert.alert(
        'Treino de hoje já concluído',
        `Você já concluiu um treino hoje. Iniciar "${cw.name}" substituirá o registro de hoje ao finalizar.`,
        [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: 'Iniciar mesmo assim',
            onPress: () => launch(true),
          },
        ]
      );
      return;
    }

    await launch(false);
  };

  const handleDuplicate = async (cw: CustomWorkout) => {
    if (actionLockRef.current) return;
    actionLockRef.current = true;
    try {
      await duplicateCustomWorkoutById(cw.id);
    } finally {
      actionLockRef.current = false;
    }
  };

  const handleDeleteCustom = (cw: CustomWorkout) => {
    const assignedDows = getAssignedWeekdaysForCustom(weeklyPlan, cw.id);
    const isRunningToday =
      hasActiveToday && activeSession?.sourceCustomWorkoutId === cw.id;

    let message =
      'Esta ação remove o treino da sua lista. Seu histórico de treinos concluídos não será afetado.';
    let confirmText = 'Excluir treino';

    if (isRunningToday) {
      message =
        'Este treino está em andamento hoje. Excluir vai descartar o progresso pausado de hoje e restaurar o treino padrão nos dias em que estava atribuído.';
      confirmText = 'Excluir e descartar';
    } else if (assignedDows.length > 0) {
      const daysText = assignedDows.map((d) => getWeekdayNamePT(d)).join(', ');
      message = `Este treino está definido para ${daysText}. Ao excluir, esses dias voltarão ao treino padrão do app (ou descanso no domingo). Seu histórico já concluído será mantido.`;
      confirmText = 'Excluir e restaurar dias';
    }

    Alert.alert(`Excluir "${cw.name}"?`, message, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: confirmText,
        style: 'destructive',
        onPress: async () => {
          if (actionLockRef.current) return;
          actionLockRef.current = true;
          try {
            await deleteCustomWorkout(cw.id, isRunningToday);
          } finally {
            actionLockRef.current = false;
          }
        },
      },
    ]);
  };

  const cardElevation = settings.theme === 'light' ? elevation.sm : elevation.none;

  return (
    <View
      style={[
        styles.safe,
        {
          backgroundColor: themeColors.background,
          paddingBottom: insets.bottom,
        },
      ]}
    >
      <ScrollView ref={scrollRef} contentContainerStyle={styles.container}>
        {/* Header Block */}
        <View style={styles.headerBlock}>
          <Text style={[typography.kicker, { color: themeColors.primary }]}>
            Planejamento
          </Text>
          <Text
            style={[typography.displaySm, { color: themeColors.textPrimary }]}
            accessibilityRole="header"
          >
            {activeTab === 'week' ? 'Montar Semana' : 'Meus Treinos'}
          </Text>
          <Text style={[typography.bodyMd, { color: themeColors.textSecondary }]}>
            {activeTab === 'week'
              ? 'Toque em qualquer dia para escolher um treino do app, um treino seu ou descanso.'
              : 'Crie seus próprios treinos na ordem que quiser usando a biblioteca do aplicativo.'}
          </Text>
        </View>

        {/* Accessible Segmented Control */}
        <View
          accessibilityRole="tablist"
          style={[
            styles.segmentedTrack,
            {
              backgroundColor: themeColors.surfaceElevated,
              borderColor: themeColors.borderSubtle,
            },
          ]}
        >
          {(
            [
              { key: 'week' as const, label: 'Semana' },
              {
                key: 'custom' as const,
                label:
                  customWorkouts.length > 0
                    ? `Meus treinos (${customWorkouts.length})`
                    : 'Meus treinos',
              },
            ] as const
          ).map((tab) => {
            const selected = activeTab === tab.key;
            return (
              <MotionPressable
                key={tab.key}
                preset="chip"
                haptic="selection"
                sound="click"
                style={{ flex: 1 }}
                borderRadius={radii.sm}
                onPress={() => setActiveTab(tab.key)}
                contentStyle={[
                  styles.segmentBtn,
                  {
                    backgroundColor: selected ? themeColors.primary : 'transparent',
                  },
                ]}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                accessibilityLabel={tab.label}
              >
                <Text
                  style={[
                    typography.labelSm,
                    {
                      color: selected
                        ? themeColors.primaryContrast
                        : themeColors.textSecondary,
                    },
                  ]}
                  allowFontScaling
                  maxFontSizeMultiplier={1.4}
                  numberOfLines={1}
                >
                  {tab.label}
                </Text>
              </MotionPressable>
            );
          })}
        </View>

        {activeTab === 'week' ? (
          <View style={styles.tabContent}>
            <MetricStrip items={weekMetricItems} />

            {weekSummary.allRest && (
              <View
                style={[
                  styles.infoBanner,
                  {
                    backgroundColor: themeColors.warningSoft,
                    borderColor: themeColors.warning,
                  },
                ]}
              >
                <Ionicons
                  name="information-circle-outline"
                  size={18}
                  color={themeColors.warning}
                  importantForAccessibility="no"
                />
                <Text style={[typography.bodyMd, { color: themeColors.textPrimary, flex: 1 }]}>
                  Todos os dias estão como descanso. Toque em um dia abaixo para adicionar um
                  treino.
                </Text>
              </View>
            )}

            {/* 7 Weekday Cards (Seg–Dom) */}
            <View style={styles.daysStack}>
              {orderedDays.map((day) => {
                const source = getDayPlanSource(day);
                const isToday = day.dayOfWeek === todayDow;
                const weekdayName = getWeekdayNamePT(day.dayOfWeek);
                const weekdayShort = getWeekdayShortPT(day.dayOfWeek).toUpperCase();

                const badgeBg =
                  source === 'custom'
                    ? themeColors.primarySoft
                    : source === 'rest'
                    ? themeColors.restDaySoft
                    : themeColors.surfaceElevated;
                const badgeColor =
                  source === 'custom'
                    ? themeColors.primary
                    : source === 'rest'
                    ? themeColors.restDay
                    : themeColors.textPrimary;
                const badgeIcon: keyof typeof Ionicons.glyphMap =
                  source === 'custom'
                    ? 'sparkles-outline'
                    : source === 'rest'
                    ? 'moon-outline'
                    : 'layers-outline';
                const badgeLabel =
                  source === 'custom'
                    ? 'Personalizado'
                    : source === 'rest'
                    ? 'Descanso'
                    : 'Do app';

                const a11yLabel = day.isRest
                  ? `${weekdayName}${isToday ? ', hoje' : ''}, Descanso`
                  : `${weekdayName}${isToday ? ', hoje' : ''}, ${day.title}, treino ${
                      source === 'custom' ? 'personalizado' : 'do app'
                    }, ${day.exercises.length} exercícios, aproximadamente ${
                      day.estimatedMinutes
                    } minutos`;

                return (
                  <MotionPressable
                    key={day.dayOfWeek}
                    preset="card"
                    sound="click"
                    borderRadius={radii.lg}
                    onPress={() => setAssigningDow(day.dayOfWeek)}
                    contentStyle={[
                      styles.dayCard,
                      cardElevation,
                      {
                        backgroundColor: isToday
                          ? themeColors.surfaceAccent
                          : themeColors.surface,
                        borderColor: isToday
                          ? themeColors.primary
                          : themeColors.borderSubtle,
                        borderWidth: isToday ? borders.focus : borders.thin,
                      },
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={a11yLabel}
                    accessibilityHint="Toque duas vezes para trocar o treino deste dia"
                  >
                    {/* Left Weekday Squircle */}
                    <View
                      style={[
                        styles.daySquircle,
                        {
                          backgroundColor: day.isRest
                            ? themeColors.restDaySoft
                            : isToday
                            ? themeColors.primarySoft
                            : themeColors.surfaceElevated,
                        },
                      ]}
                      accessible={false}
                      importantForAccessibility="no-hide-descendants"
                    >
                      <Text
                        style={[
                          typography.labelSm,
                          {
                            color: day.isRest
                              ? themeColors.restDay
                              : isToday
                              ? themeColors.primary
                              : themeColors.textPrimary,
                          },
                        ]}
                      >
                        {weekdayShort}
                      </Text>
                    </View>

                    {/* Center Details */}
                    <View style={styles.dayBody}>
                      <View style={styles.dayTopRow}>
                        <Text
                          style={[
                            typography.kicker,
                            {
                              color: isToday
                                ? themeColors.primary
                                : themeColors.textMuted,
                            },
                          ]}
                          numberOfLines={1}
                        >
                          {isToday ? `${weekdayName} · Hoje` : weekdayName}
                        </Text>

                        <View
                          style={[
                            styles.sourceBadge,
                            {
                              backgroundColor: badgeBg,
                              borderColor:
                                source === 'app' ? themeColors.border : 'transparent',
                              borderWidth: source === 'app' ? borders.thin : 0,
                            },
                          ]}
                        >
                          <Ionicons
                            name={badgeIcon}
                            size={12}
                            color={badgeColor}
                            importantForAccessibility="no"
                          />
                          <Text style={[typography.labelSm, { color: badgeColor }]}>
                            {badgeLabel}
                          </Text>
                        </View>
                      </View>

                      <Text
                        style={[
                          typography.titleMd,
                          {
                            color: day.isRest
                              ? themeColors.textSecondary
                              : themeColors.textPrimary,
                          },
                        ]}
                        numberOfLines={1}
                      >
                        {day.isRest ? 'Descanso e Recuperação' : day.title}
                      </Text>

                      {day.isRest ? (
                        <Text
                          style={[typography.bodyMd, { color: themeColors.textMuted }]}
                          numberOfLines={1}
                        >
                          Recuperação muscular programada
                        </Text>
                      ) : (
                        <Text
                          style={[typography.metricSm, { color: themeColors.textSecondary }]}
                          numberOfLines={1}
                        >
                          {day.muscleGroups.join(' · ')} — {day.exercises.length} ex · ~
                          {day.estimatedMinutes} min
                        </Text>
                      )}
                    </View>

                    {/* Right Swap Indicator */}
                    <View
                      style={[
                        styles.swapCircle,
                        {
                          backgroundColor: themeColors.surfaceElevated,
                          borderColor: themeColors.borderSubtle,
                        },
                      ]}
                      accessible={false}
                      importantForAccessibility="no-hide-descendants"
                    >
                      <Ionicons
                        name="swap-horizontal-outline"
                        size={16}
                        color={isToday ? themeColors.primary : themeColors.textSecondary}
                      />
                    </View>
                  </MotionPressable>
                );
              })}
            </View>

            {/* Quick Create CTA + Optional Restore Default */}
            <MotionPressable
              preset="primaryCta"
              sound="click"
              borderRadius={radii.md}
              onPress={() => router.push('/workout-editor')}
              rippleColor={themeColors.primaryContrast + '2E'}
              contentStyle={[
                styles.primaryCta,
                { backgroundColor: themeColors.primary },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Criar novo treino personalizado"
            >
              <Ionicons
                name="add"
                size={20}
                color={themeColors.primaryContrast}
                importantForAccessibility="no"
              />
              <Text style={[typography.labelLg, { color: themeColors.primaryContrast }]}>
                CRIAR TREINO PERSONALIZADO
              </Text>
            </MotionPressable>

            {hasCustomizedWeek && (
              <MotionPressable
                preset="primaryCta"
                sound="click"
                borderRadius={radii.md}
                onPress={handleRestoreDefaultWeek}
                contentStyle={[
                  styles.restoreBtn,
                  {
                    backgroundColor: themeColors.surface,
                    borderColor: themeColors.border,
                  },
                ]}
                accessibilityRole="button"
              >
                <Ionicons
                  name="refresh-outline"
                  size={18}
                  color={themeColors.textPrimary}
                  importantForAccessibility="no"
                />
                <Text style={[typography.labelSm, { color: themeColors.textPrimary }]}>
                  Restaurar semana padrão do app
                </Text>
              </MotionPressable>
            )}
          </View>
        ) : (
          /* TAB: MEUS TREINOS */
          <View style={styles.tabContent}>
            {customWorkouts.length === 0 ? (
              <View
                style={[
                  styles.emptyCard,
                  cardElevation,
                  {
                    backgroundColor: themeColors.surface,
                    borderColor: themeColors.borderSubtle,
                  },
                ]}
              >
                <View
                  style={[
                    styles.emptySquircle,
                    { backgroundColor: themeColors.primarySoft },
                  ]}
                  accessible={false}
                  importantForAccessibility="no-hide-descendants"
                >
                  <Ionicons name="barbell-outline" size={26} color={themeColors.primary} />
                </View>
                <Text style={[typography.titleLg, { color: themeColors.textPrimary, textAlign: 'center' }]}>
                  Nenhum treino personalizado ainda
                </Text>
                <Text
                  style={[
                    typography.bodyMd,
                    { color: themeColors.textSecondary, textAlign: 'center' },
                  ]}
                >
                  Monte sua própria sequência com o nome, exercícios, séries e descansos que
                  preferir — e use em qualquer dia da semana.
                </Text>
                <MotionPressable
                  preset="primaryCta"
                  sound="click"
                  borderRadius={radii.md}
                  onPress={() => router.push('/workout-editor')}
                  rippleColor={themeColors.primaryContrast + '2E'}
                  style={{ width: '100%', marginTop: spacing.xs }}
                  contentStyle={[
                    styles.primaryCta,
                    { backgroundColor: themeColors.primary },
                  ]}
                  accessibilityRole="button"
                >
                  <Ionicons
                    name="add"
                    size={20}
                    color={themeColors.primaryContrast}
                    importantForAccessibility="no"
                  />
                  <Text style={[typography.labelLg, { color: themeColors.primaryContrast }]}>
                    CRIAR PRIMEIRO TREINO
                  </Text>
                </MotionPressable>
              </View>
            ) : (
              <>
                <MotionPressable
                  preset="primaryCta"
                  sound="click"
                  borderRadius={radii.md}
                  onPress={() => router.push('/workout-editor')}
                  rippleColor={themeColors.primaryContrast + '2E'}
                  contentStyle={[
                    styles.primaryCta,
                    { backgroundColor: themeColors.primary },
                  ]}
                  accessibilityRole="button"
                >
                  <Ionicons
                    name="add"
                    size={20}
                    color={themeColors.primaryContrast}
                    importantForAccessibility="no"
                  />
                  <Text style={[typography.labelLg, { color: themeColors.primaryContrast }]}>
                    CRIAR NOVO TREINO
                  </Text>
                </MotionPressable>

                <View style={styles.customStack}>
                  {customWorkouts.map((cw) => {
                    const assignedDows = getAssignedWeekdaysForCustom(weeklyPlan, cw.id);
                    const previewItems: ExerciseLedgerItem[] = cw.exercises
                      .slice(0, 3)
                      .map((item, idx) => {
                        const ex = getExerciseById(item.exerciseId);
                        return {
                          key: `${cw.id}-${item.exerciseId}-${idx}`,
                          name: ex?.name ?? item.exerciseId,
                          prescription: item.isTimeBased
                            ? `${item.sets}×${item.durationSec}s`
                            : `${item.sets}×${item.reps}`,
                        };
                      });
                    const remainingCount = Math.max(0, cw.exercises.length - 3);

                    return (
                      <View
                        key={cw.id}
                        style={[
                          styles.customCard,
                          cardElevation,
                          {
                            backgroundColor: themeColors.surface,
                            borderColor: themeColors.borderSubtle,
                          },
                        ]}
                      >
                        <View
                          style={[
                            styles.accentBar,
                            { backgroundColor: themeColors.primary },
                          ]}
                        />
                        <View style={styles.customCardBody}>
                          {/* Title & Quick Action Icons */}
                          <View style={styles.customHeaderRow}>
                            <View style={{ flex: 1, gap: 4 }}>
                              <Text
                                style={[typography.titleLg, { color: themeColors.textPrimary }]}
                                numberOfLines={2}
                              >
                                {cw.name}
                              </Text>
                              <Text
                                style={[typography.metricSm, { color: themeColors.textSecondary }]}
                              >
                                {cw.exercises.length}{' '}
                                {cw.exercises.length === 1 ? 'exercício' : 'exercícios'} · ~
                                {cw.estimatedMinutes} min
                              </Text>
                            </View>

                            <View style={styles.quickIconsRow}>
                              <MotionPressable
                                preset="iconAction"
                                sound="click"
                                borderRadius={radii.sm}
                                onPress={() =>
                                  router.push({
                                    pathname: '/workout-editor',
                                    params: { id: cw.id },
                                  })
                                }
                                contentStyle={[
                                  styles.quickIconBtn,
                                  {
                                    backgroundColor: themeColors.surfaceElevated,
                                    borderColor: themeColors.border,
                                  },
                                ]}
                                accessibilityRole="button"
                                accessibilityLabel={`Editar treino ${cw.name}`}
                              >
                                <Ionicons
                                  name="create-outline"
                                  size={18}
                                  color={themeColors.textPrimary}
                                />
                              </MotionPressable>

                              <MotionPressable
                                preset="iconAction"
                                sound="click"
                                borderRadius={radii.sm}
                                onPress={() => handleDuplicate(cw)}
                                contentStyle={[
                                  styles.quickIconBtn,
                                  {
                                    backgroundColor: themeColors.surfaceElevated,
                                    borderColor: themeColors.border,
                                  },
                                ]}
                                accessibilityRole="button"
                                accessibilityLabel={`Duplicar treino ${cw.name}`}
                              >
                                <Ionicons
                                  name="copy-outline"
                                  size={18}
                                  color={themeColors.textSecondary}
                                />
                              </MotionPressable>

                              <MotionPressable
                                preset="iconAction"
                                sound="click"
                                borderRadius={radii.sm}
                                onPress={() => handleDeleteCustom(cw)}
                                contentStyle={[
                                  styles.quickIconBtn,
                                  {
                                    backgroundColor: themeColors.dangerSoft,
                                    borderColor: 'transparent',
                                  },
                                ]}
                                accessibilityRole="button"
                                accessibilityLabel={`Excluir treino ${cw.name}`}
                              >
                                <Ionicons
                                  name="trash-outline"
                                  size={18}
                                  color={themeColors.danger}
                                />
                              </MotionPressable>
                            </View>
                          </View>

                          {/* Muscle Chips + Assigned Weekdays */}
                          <View style={styles.tagsWrap}>
                            {cw.muscleGroups.map((muscle) => (
                              <View
                                key={muscle}
                                style={[
                                  styles.muscleChip,
                                  { backgroundColor: themeColors.primarySoft },
                                ]}
                              >
                                <Text
                                  style={[typography.labelSm, { color: themeColors.primary }]}
                                >
                                  {muscle}
                                </Text>
                              </View>
                            ))}

                            <View
                              style={[
                                styles.assignedChip,
                                {
                                  backgroundColor: themeColors.surfaceElevated,
                                  borderColor: themeColors.borderSubtle,
                                },
                              ]}
                            >
                              <Ionicons
                                name="calendar-outline"
                                size={12}
                                color={themeColors.textSecondary}
                                importantForAccessibility="no"
                              />
                              <Text
                                style={[
                                  typography.caption,
                                  { color: themeColors.textPrimary, fontWeight: '700' },
                                ]}
                              >
                                {assignedDows.length > 0
                                  ? assignedDows
                                      .map((d) => getWeekdayShortPT(d))
                                      .join(' · ')
                                  : 'Sem dia definido'}
                              </Text>
                            </View>
                          </View>

                          {/* Exercise Preview */}
                          <IndexedExerciseList items={previewItems} />
                          {remainingCount > 0 && (
                            <Text
                              style={[
                                typography.caption,
                                { color: themeColors.textSecondary, textAlign: 'center' },
                              ]}
                            >
                              + {remainingCount}{' '}
                              {remainingCount === 1
                                ? 'exercício neste treino'
                                : 'exercícios neste treino'}
                            </Text>
                          )}

                          {/* Bottom Card Actions */}
                          <View style={styles.customActionsRow}>
                            <MotionPressable
                              preset="primaryCta"
                              sound="click"
                              style={{ flex: 1 }}
                              borderRadius={radii.md}
                              onPress={() => handleStartCustomToday(cw)}
                              contentStyle={[
                                styles.cardActionBtn,
                                {
                                  backgroundColor: themeColors.primarySoft,
                                  borderColor: themeColors.primary,
                                },
                              ]}
                              accessibilityRole="button"
                              accessibilityLabel={`Iniciar treino ${cw.name} hoje`}
                            >
                              <Ionicons
                                name="play"
                                size={16}
                                color={themeColors.primary}
                                importantForAccessibility="no"
                              />
                              <Text style={[typography.labelSm, { color: themeColors.primary }]}>
                                Iniciar hoje
                              </Text>
                            </MotionPressable>

                            <MotionPressable
                              preset="primaryCta"
                              sound="click"
                              style={{ flex: 1 }}
                              borderRadius={radii.md}
                              onPress={() => {
                                setActiveTab('week');
                                scrollRef.current?.scrollTo({
                                  y: 0,
                                  animated: !reduceMotionEnabled,
                                });
                              }}
                              contentStyle={[
                                styles.cardActionBtn,
                                {
                                  backgroundColor: themeColors.surfaceElevated,
                                  borderColor: themeColors.border,
                                },
                              ]}
                              accessibilityRole="button"
                              accessibilityLabel={`Escolher dia da semana para ${cw.name}`}
                            >
                              <Ionicons
                                name="calendar-outline"
                                size={16}
                                color={themeColors.textPrimary}
                                importantForAccessibility="no"
                              />
                              <Text
                                style={[typography.labelSm, { color: themeColors.textPrimary }]}
                              >
                                Usar na semana
                              </Text>
                            </MotionPressable>
                          </View>
                        </View>
                      </View>
                    );
                  })}
                </View>
              </>
            )}
          </View>
        )}
      </ScrollView>

      <AssignDayWorkoutModal
        visible={assigningDow !== null}
        dayOfWeek={assigningDow}
        currentDayPlan={currentAssigningDayPlan}
        onClose={() => setAssigningDow(null)}
        onSelect={handleConfirmDayAssignment}
        onCreateNewForDay={(dow) => {
          setAssigningDow(null);
          router.push({
            pathname: '/workout-editor',
            params: { assignDay: String(dow) },
          });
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
  headerBlock: {
    gap: 4,
  },
  segmentedTrack: {
    flexDirection: 'row',
    borderRadius: radii.md,
    borderWidth: borders.thin,
    padding: spacing.xxs,
    gap: spacing.xxs,
  },
  segmentBtn: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
  tabContent: {
    gap: spacing.md,
  },
  infoBanner: {
    borderRadius: radii.md,
    borderWidth: borders.thin,
    padding: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  daysStack: {
    gap: spacing.sm,
  },
  dayCard: {
    minHeight: 82,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  daySquircle: {
    width: 44,
    height: 44,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayBody: {
    flex: 1,
    gap: 4,
  },
  dayTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
  },
  sourceBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radii.pill,
  },
  swapCircle: {
    width: 36,
    height: 36,
    borderRadius: radii.pill,
    borderWidth: borders.thin,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryCta: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
  },
  restoreBtn: {
    minHeight: 48,
    borderWidth: borders.thin,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
  },
  emptyCard: {
    borderRadius: radii.xl,
    borderWidth: borders.thin,
    padding: spacing.xl,
    alignItems: 'center',
    gap: spacing.sm,
  },
  emptySquircle: {
    width: 52,
    height: 52,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  customStack: {
    gap: spacing.md,
  },
  customCard: {
    borderRadius: radii.xl,
    borderWidth: borders.thin,
    overflow: 'hidden',
  },
  accentBar: {
    height: borders.accentBar,
    width: '100%',
  },
  customCardBody: {
    padding: spacing.md,
    gap: spacing.sm,
  },
  customHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.xs,
  },
  quickIconsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  quickIconBtn: {
    width: 44,
    height: 44,
    borderWidth: borders.thin,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tagsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  muscleChip: {
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.xxs,
    borderRadius: radii.xs,
  },
  assignedChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.xxs,
    borderRadius: radii.xs,
    borderWidth: borders.thin,
  },
  customActionsRow: {
    flexDirection: 'row',
    gap: spacing.xs,
    marginTop: spacing.xxs,
  },
  cardActionBtn: {
    minHeight: 46,
    borderWidth: borders.thin,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: spacing.sm,
  },
});
