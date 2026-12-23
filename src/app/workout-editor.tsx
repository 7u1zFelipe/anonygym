import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams, useNavigation, usePreventRemove } from 'expo-router';
import { ExercisePickerModal } from '../components/ExercisePickerModal';
import { MetricStrip } from '../components/MetricStrip';
import { MotionPressable } from '../components/MotionPressable';
import { useApp } from '../context/AppContext';
import { getExerciseById } from '../data/exercises';
import { a11yAnnounce } from '../services/a11yAnnounce';
import {
  buildDefaultPlannedExercise,
  CUSTOM_WORKOUT_NAME_MAX,
  deriveMuscleGroups,
  DURATION_MAX_SEC,
  DURATION_MIN_SEC,
  getAssignedWeekdaysForCustom,
  reorderList,
  REPS_MAX,
  REPS_MIN,
  REST_MAX_SEC,
  REST_MIN_SEC,
  SETS_MAX,
  SETS_MIN,
  validateCustomWorkoutDraft,
} from '../services/customWorkouts';
import { getWeekdayNamePT, toLocalDateKey } from '../services/dateUtils';
import { recalculateDayEstimatedMinutes } from '../services/workoutGenerator';
import { borders, elevation, fonts, radii, spacing, typography } from '../theme/tokens';
import { PlannedExercise } from '../types';

interface DraftExerciseRow {
  rowKey: string;
  planned: PlannedExercise;
}

function parseAssignDay(raw: string | string[] | undefined): number | undefined {
  const val = Array.isArray(raw) ? raw[0] : raw;
  if (val === undefined || val === '') return undefined;
  const num = Number(val);
  if (Number.isInteger(num) && num >= 0 && num <= 6) return num;
  return undefined;
}

export default function WorkoutEditorScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const params = useLocalSearchParams<{ id?: string; assignDay?: string }>();
  const editingId = Array.isArray(params.id) ? params.id[0] : params.id;
  const assignDay = parseAssignDay(params.assignDay);

  const {
    themeColors,
    settings,
    customWorkouts,
    weeklyPlan,
    activeSession,
    saveCustomWorkout,
    deleteCustomWorkout,
  } = useApp();

  const existingWorkout = useMemo(
    () => (editingId ? customWorkouts.find((cw) => cw.id === editingId) : undefined),
    [editingId, customWorkouts]
  );

  const isEditing = Boolean(existingWorkout);

  const [name, setName] = useState<string>(() => existingWorkout?.name ?? '');
  const [nameFocused, setNameFocused] = useState(false);
  const [rows, setRows] = useState<DraftExerciseRow[]>(() =>
    existingWorkout
      ? existingWorkout.exercises.map((planned, idx) => ({
          rowKey: `${planned.exerciseId}-init-${idx}`,
          planned: { ...planned },
        }))
      : []
  );
  const [pickerVisible, setPickerVisible] = useState(false);
  const [nameError, setNameError] = useState<string | undefined>(undefined);
  const [exercisesError, setExercisesError] = useState<string | undefined>(undefined);
  const [saving, setSaving] = useState(false);
  const [allowExit, setAllowExit] = useState(false);

  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const nameInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const savingLockRef = useRef(false);
  const nextKeyCounterRef = useRef(0);

  // Sync navigation header title cleanly
  useEffect(() => {
    navigation.setOptions({
      title: isEditing ? 'Editar treino' : 'Criar treino',
    });
  }, [navigation, isEditing]);

  // Snapshot initial state to accurately track dirty status
  const initialSnapshot = useMemo(() => {
    const initName = existingWorkout?.name ?? '';
    const initExercises = existingWorkout?.exercises ?? [];
    return JSON.stringify({ name: initName.trim(), exercises: initExercises });
  }, [existingWorkout]);

  const currentSnapshot = useMemo(
    () =>
      JSON.stringify({
        name: name.trim(),
        exercises: rows.map((r) => r.planned),
      }),
    [name, rows]
  );

  const isDirty = currentSnapshot !== initialSnapshot;

  // Unsaved-changes guard via Expo Router SDK 58 usePreventRemove (Header Back, swipe & Android Back)
  const disableRemovePrevention = usePreventRemove(isDirty && !allowExit, ({ repeat }) => {
    Alert.alert(
      'Descartar alterações?',
      'Você fez mudanças neste treino que ainda não foram salvas. Se sair agora, elas serão perdidas.',
      [
        { text: 'Continuar editando', style: 'cancel' },
        {
          text: 'Descartar alterações',
          style: 'destructive',
          onPress: () => {
            setAllowExit(true);
            repeat();
          },
        },
      ]
    );
  });

  const plannedList = useMemo(() => rows.map((r) => r.planned), [rows]);
  const derivedMuscles = useMemo(() => deriveMuscleGroups(plannedList), [plannedList]);
  const estimatedMinutes = useMemo(
    () => recalculateDayEstimatedMinutes(plannedList),
    [plannedList]
  );
  const totalSets = useMemo(
    () => plannedList.reduce((sum, item) => sum + item.sets, 0),
    [plannedList]
  );

  const summaryItems = useMemo(
    () => [
      { label: 'Exercícios', value: String(rows.length), accent: true },
      { label: 'Séries', value: String(totalSets) },
      { label: 'Duração est.', value: rows.length > 0 ? `${estimatedMinutes} min` : '0 min' },
    ],
    [rows.length, totalSets, estimatedMinutes]
  );

  const handleAddExercises = (orderedIds: string[]) => {
    const additions: DraftExerciseRow[] = [];
    for (const id of orderedIds) {
      const built = buildDefaultPlannedExercise(id, settings.defaultRestSec);
      if (!built) continue;
      nextKeyCounterRef.current += 1;
      additions.push({
        rowKey: `${id}-${Date.now()}-${nextKeyCounterRef.current}`,
        planned: built,
      });
    }
    if (additions.length > 0) {
      const nextTotal = rows.length + additions.length;
      setRows((prev) => [...prev, ...additions]);
      a11yAnnounce.addExercises(additions.length, nextTotal);
      setExercisesError(undefined);
    }
    setPickerVisible(false);
  };

  const updateRowPlanned = useCallback(
    (rowKey: string, updater: (prev: PlannedExercise) => PlannedExercise) => {
      setRows((prev) =>
        prev.map((row) =>
          row.rowKey === rowKey ? { ...row, planned: updater(row.planned) } : row
        )
      );
    },
    []
  );

  const handleMoveRow = (fromIdx: number, toIdx: number, exName: string) => {
    if (toIdx < 0 || toIdx >= rows.length) return;
    const total = rows.length;
    setRows((prev) => reorderList(prev, fromIdx, toIdx));
    a11yAnnounce.reorder(exName, toIdx, total);
  };

  const handleRemoveRow = (rowKey: string, exName: string) => {
    const remaining = Math.max(0, rows.length - 1);
    setRows((prev) => prev.filter((r) => r.rowKey !== rowKey));
    a11yAnnounce.removeExercise(exName, remaining);
  };

  const persistWorkout = async (replaceActiveIfMatching: boolean) => {
    if (savingLockRef.current) return;
    savingLockRef.current = true;
    setSaving(true);
    try {
      await saveCustomWorkout(
        {
          id: existingWorkout?.id,
          name,
          exercises: plannedList,
        },
        {
          assignToDayOfWeek: assignDay,
          replaceActiveIfMatching,
        }
      );
      setAllowExit(true);
      disableRemovePrevention();
      router.back();
    } catch {
      Alert.alert(
        'Não foi possível salvar',
        'Não foi possível salvar no aparelho. Tente novamente em alguns segundos.'
      );
    } finally {
      savingLockRef.current = false;
      setSaving(false);
    }
  };

  const handleSave = async () => {
    if (savingLockRef.current || saving) return;

    const validation = validateCustomWorkoutDraft(
      name,
      plannedList,
      customWorkouts,
      existingWorkout?.id
    );

    setNameError(validation.nameError);
    setExercisesError(validation.exercisesError);

    if (!validation.valid) {
      const firstErr = validation.nameError ?? validation.exercisesError ?? '';
      if (firstErr) a11yAnnounce.validationError(firstErr);
      if (validation.nameError) {
        scrollRef.current?.scrollTo({ y: 0, animated: true });
        nameInputRef.current?.focus();
      }
      return;
    }

    const todayKey = toLocalDateKey();
    const todayDow = new Date().getDay();
    const activeMatchesThisCustom =
      activeSession?.dateKey === todayKey &&
      ((existingWorkout && activeSession.sourceCustomWorkoutId === existingWorkout.id) ||
        (assignDay !== undefined && assignDay === todayDow));

    if (activeMatchesThisCustom && activeSession) {
      Alert.alert(
        'Treino em andamento hoje',
        `Você tem "${activeSession.title}" pausado hoje. Deseja manter a sessão pausada como estava ou reiniciá-la com suas alterações?`,
        [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: 'Manter pausado',
            onPress: () => persistWorkout(false),
          },
          {
            text: 'Aplicar agora',
            style: 'destructive',
            onPress: () => persistWorkout(true),
          },
        ]
      );
      return;
    }

    await persistWorkout(false);
  };

  const handleDelete = () => {
    if (!existingWorkout) return;
    const assignedDows = getAssignedWeekdaysForCustom(weeklyPlan, existingWorkout.id);
    const todayKey = toLocalDateKey();
    const isRunningToday =
      activeSession?.dateKey === todayKey &&
      activeSession.sourceCustomWorkoutId === existingWorkout.id;

    let message =
      'Esta ação remove o treino da sua lista. Seu histórico de treinos concluídos não será afetado.';
    let confirmText = 'Excluir treino';

    if (isRunningToday) {
      message =
        'Este treino está em andamento hoje. Excluir vai descartar o progresso pausado de hoje e restaurar o treino padrão do app nos dias em que estava atribuído.';
      confirmText = 'Excluir e descartar';
    } else if (assignedDows.length > 0) {
      const daysText = assignedDows.map((d) => getWeekdayNamePT(d)).join(', ');
      message = `Este treino está atribuído a ${daysText}. Ao excluir, esses dias voltarão ao treino padrão do app (ou descanso no domingo). Seu histórico já concluído será mantido.`;
      confirmText = 'Excluir e restaurar dias';
    }

    Alert.alert(`Excluir "${existingWorkout.name}"?`, message, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: confirmText,
        style: 'destructive',
        onPress: async () => {
          if (savingLockRef.current) return;
          savingLockRef.current = true;
          setSaving(true);
          try {
            await deleteCustomWorkout(existingWorkout.id, isRunningToday);
            setAllowExit(true);
            disableRemovePrevention();
            router.back();
          } finally {
            savingLockRef.current = false;
            setSaving(false);
          }
        },
      },
    ]);
  };

  const cardElevation = settings.theme === 'light' ? elevation.sm : elevation.none;
  const footerElevation = settings.theme === 'light' ? elevation.md : elevation.none;

  const saveButtonLabel =
    assignDay !== undefined
      ? `Salvar para ${getWeekdayNamePT(assignDay).toLowerCase()}`
      : isEditing
      ? 'Salvar alterações'
      : 'Salvar treino';

  return (
    <KeyboardAvoidingView
      style={[styles.safe, { backgroundColor: themeColors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
      >
        {assignDay !== undefined && (
          <View
            style={[
              styles.assignBanner,
              {
                backgroundColor: themeColors.surfaceAccent,
                borderColor: themeColors.primary,
              },
            ]}
          >
            <Ionicons
              name="calendar-outline"
              size={18}
              color={themeColors.textSecondary}
              importantForAccessibility="no"
            />
            <Text style={[typography.bodyMd, { color: themeColors.textPrimary, flex: 1 }]}>
              Ao salvar, este treino será atribuído automaticamente a{' '}
              <Text style={{ fontFamily: fonts.medium, color: themeColors.primary }}>
                {getWeekdayNamePT(assignDay)}
              </Text>
              .
            </Text>
          </View>
        )}

        {/* 1. Workout Name Card */}
        <View
          style={[
            styles.card,
            cardElevation,
            {
              backgroundColor: themeColors.surface,
              borderColor: themeColors.borderSubtle,
            },
          ]}
        >
          <View style={styles.fieldHeaderRow}>
            <Text style={[typography.kicker, { color: themeColors.textMuted }]}>
              Nome do treino
            </Text>
            <Text
              style={[
                typography.metricSm,
                {
                  color:
                    name.trim().length > CUSTOM_WORKOUT_NAME_MAX
                      ? themeColors.danger
                      : themeColors.textMuted,
                },
              ]}
            >
              {name.trim().length}/{CUSTOM_WORKOUT_NAME_MAX}
            </Text>
          </View>

          <View
            style={[
              styles.inputWrap,
              {
                backgroundColor: themeColors.surfaceElevated,
                borderColor: nameError
                  ? themeColors.danger
                  : nameFocused
                  ? themeColors.primary
                  : themeColors.border,
                borderWidth: nameError || nameFocused ? borders.focus : borders.thin,
              },
            ]}
          >
            <TextInput
              ref={nameInputRef}
              value={name}
              onChangeText={(txt) => {
                setName(txt);
                if (nameError) setNameError(undefined);
              }}
              onFocus={() => setNameFocused(true)}
              onBlur={() => setNameFocused(false)}
              maxLength={CUSTOM_WORKOUT_NAME_MAX}
              placeholder="Ex: Segunda-feira bacana"
              placeholderTextColor={themeColors.textMuted}
              style={[
                typography.titleMd,
                styles.nameInput,
                { color: themeColors.textPrimary },
              ]}
              accessibilityLabel="Nome do treino, até 40 caracteres"
              returnKeyType="done"
            />
            {name.length > 0 && (
              <MotionPressable
                preset="iconAction"
                haptic="selection"
                borderRadius={radii.sm}
                onPress={() => setName('')}
                contentStyle={styles.clearNameBtn}
                accessibilityRole="button"
                accessibilityLabel="Limpar nome do treino"
              >
                <Ionicons name="close-circle" size={18} color={themeColors.textMuted} />
              </MotionPressable>
            )}
          </View>

          {nameError && (
            <View
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
              style={styles.errorRow}
            >
              <Ionicons
                name="alert-circle"
                size={16}
                color={themeColors.danger}
                importantForAccessibility="no"
              />
              <Text style={[typography.bodyMd, { color: themeColors.danger, flex: 1 }]}>
                {nameError}
              </Text>
            </View>
          )}

          {/* Live Summary Strip + Auto-detected Muscle Chips */}
          <MetricStrip items={summaryItems} />

          {derivedMuscles.length > 0 ? (
            <View style={styles.muscleRow}>
              {derivedMuscles.map((muscle) => (
                <View
                  key={muscle}
                  style={[
                    styles.muscleChip,
                    { backgroundColor: themeColors.surfaceElevated },
                  ]}
                >
                  <Text style={[typography.labelSm, { color: themeColors.textSecondary }]}>
                    {muscle}
                  </Text>
                </View>
              ))}
            </View>
          ) : (
            <Text style={[typography.caption, { color: themeColors.textMuted }]}>
              Os grupos musculares e o tempo estimado serão calculados automaticamente conforme
              você escolher os exercícios.
            </Text>
          )}
        </View>

        {/* 2. Ordered Exercise Sequence Section */}
        <View style={styles.sequenceHeader}>
          <Text
            style={[typography.kicker, { color: themeColors.textMuted }]}
            accessibilityRole="header"
          >
            Sequência de exercícios ({rows.length})
          </Text>
          {rows.length > 1 && (
            <Text style={[typography.caption, { color: themeColors.textSecondary }]}>
              Use ↑ e ↓ para reordenar
            </Text>
          )}
        </View>

        {exercisesError && (
          <View
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            style={[
              styles.errorBox,
              {
                backgroundColor: themeColors.dangerSoft,
                borderColor: themeColors.danger,
              },
            ]}
          >
            <Ionicons
              name="alert-circle"
              size={18}
              color={themeColors.danger}
              importantForAccessibility="no"
            />
            <Text style={[typography.bodyMd, { color: themeColors.danger, flex: 1 }]}>
              {exercisesError}
            </Text>
          </View>
        )}

        {rows.length === 0 ? (
          <View
            style={[
              styles.emptyExercisesCard,
              cardElevation,
              {
                backgroundColor: themeColors.surface,
                borderColor: themeColors.borderSubtle,
              },
            ]}
          >
            <View
              style={[
                styles.emptyIconBox,
                { backgroundColor: themeColors.surfaceElevated },
              ]}
              accessible={false}
              importantForAccessibility="no-hide-descendants"
            >
              <Ionicons name="barbell-outline" size={24} color={themeColors.textSecondary} />
            </View>
            <Text style={[typography.titleMd, { color: themeColors.textPrimary }]}>
              Nenhum exercício adicionado
            </Text>
            <Text
              style={[
                typography.bodyMd,
                { color: themeColors.textSecondary, textAlign: 'center' },
              ]}
            >
              Acesse a biblioteca e monte a ordem exata dos exercícios do seu treino.
            </Text>
          </View>
        ) : (
          <View style={styles.rowsStack}>
            {rows.map((row, index) => {
              const ex = getExerciseById(row.planned.exerciseId);
              const exName = ex?.name ?? row.planned.exerciseId;
              const indexLabel = String(index + 1);
              const isFirst = index === 0;
              const isLast = index === rows.length - 1;
              const { sets, reps, durationSec, isTimeBased, restSec } = row.planned;

              return (
                <View
                  key={row.rowKey}
                  style={[
                    styles.exerciseCard,
                    cardElevation,
                    {
                      backgroundColor: themeColors.surface,
                      borderColor: themeColors.borderSubtle,
                    },
                  ]}
                >
                  {/* Band 1: Index + Name + Isolated Top-Right Remove */}
                  <View style={styles.band1}>
                    <View
                      style={[
                        styles.indexBadge,
                        { backgroundColor: themeColors.surfaceElevated },
                      ]}
                      accessible={false}
                      importantForAccessibility="no-hide-descendants"
                    >
                      <Text style={[typography.metricSm, { color: themeColors.textSecondary }]}>
                        {indexLabel}
                      </Text>
                    </View>

                    <View style={{ flex: 1, gap: 2 }}>
                      <Text
                        style={[typography.titleMd, { color: themeColors.textPrimary }]}
                        numberOfLines={2}
                      >
                        {exName}
                      </Text>
                      <Text style={[typography.caption, { color: themeColors.textSecondary }]}>
                        {ex?.primaryMuscle ?? 'Treino'} · posição {index + 1} de {rows.length}
                      </Text>
                    </View>

                    <MotionPressable
                      preset="iconAction"
                      sound="click"
                      borderRadius={radii.sm}
                      onPress={() => handleRemoveRow(row.rowKey, exName)}
                      contentStyle={[
                        styles.removeBtn,
                        { backgroundColor: themeColors.dangerSoft },
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={`Remover ${exName} do treino`}
                    >
                      <Ionicons name="trash-outline" size={18} color={themeColors.danger} />
                    </MotionPressable>
                  </View>

                  {/* Band 2: Stacked Full-Width Stepper Rows (zero 360dp overflow at up to 1.5x font scale) */}
                  <View style={styles.steppersStack}>
                    {/* Row A: Sets */}
                    <View
                      style={[
                        styles.stepperRowCard,
                        {
                          backgroundColor: themeColors.surfaceElevated,
                          borderColor: themeColors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[typography.labelSm, styles.stepperRowLabel, { color: themeColors.textPrimary }]}
                      >
                        Séries
                      </Text>
                      <View style={styles.stepperControls}>
                        <MotionPressable
                          preset="iconAction"
                          haptic="selection"
                          disabled={sets <= SETS_MIN}
                          borderRadius={radii.xs}
                          onPress={() => {
                            const nextVal = Math.max(SETS_MIN, sets - 1);
                            updateRowPlanned(row.rowKey, (p) => ({ ...p, sets: nextVal }));
                            a11yAnnounce.stepperChange('Séries', nextVal);
                          }}
                          contentStyle={[
                            styles.stepBtn,
                            {
                              backgroundColor: themeColors.surface,
                              borderColor: themeColors.border,
                            },
                          ]}
                          accessibilityRole="button"
                          accessibilityLabel={`Diminuir séries de ${exName}`}
                          accessibilityHint={`Valor atual: ${sets} séries`}
                        >
                          <Ionicons name="remove" size={18} color={themeColors.textPrimary} />
                        </MotionPressable>

                        <Text
                          style={[
                            typography.metricMd,
                            styles.stepperValue,
                            { color: themeColors.textPrimary },
                          ]}
                          accessibilityLabel={`${sets} séries`}
                        >
                          {sets}
                        </Text>

                        <MotionPressable
                          preset="iconAction"
                          haptic="selection"
                          disabled={sets >= SETS_MAX}
                          borderRadius={radii.xs}
                          onPress={() => {
                            const nextVal = Math.min(SETS_MAX, sets + 1);
                            updateRowPlanned(row.rowKey, (p) => ({ ...p, sets: nextVal }));
                            a11yAnnounce.stepperChange('Séries', nextVal);
                          }}
                          contentStyle={[
                            styles.stepBtn,
                            {
                              backgroundColor: themeColors.surface,
                              borderColor: themeColors.border,
                            },
                          ]}
                          accessibilityRole="button"
                          accessibilityLabel={`Aumentar séries de ${exName}`}
                          accessibilityHint={`Valor atual: ${sets} séries`}
                        >
                          <Ionicons name="add" size={18} color={themeColors.textPrimary} />
                        </MotionPressable>
                      </View>
                    </View>

                    {/* Row B: Reps / Duration with Mode Toggle */}
                    <View
                      style={[
                        styles.stepperRowCard,
                        {
                          backgroundColor: themeColors.surfaceElevated,
                          borderColor: themeColors.border,
                        },
                      ]}
                    >
                      <View style={styles.modeLabelWrap}>
                        <Text style={[typography.labelSm, { color: themeColors.textPrimary }]}>
                          {isTimeBased ? 'Duração' : 'Reps'}
                        </Text>
                        <MotionPressable
                          preset="chip"
                          haptic="selection"
                          borderRadius={radii.xs}
                          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                          onPress={() => {
                            const nextTimeBased = !isTimeBased;
                            updateRowPlanned(row.rowKey, (p) => ({
                              ...p,
                              isTimeBased: nextTimeBased,
                              reps: nextTimeBased ? 1 : Math.max(REPS_MIN, ex?.defaultReps ?? 12),
                              durationSec: nextTimeBased
                                ? Math.max(DURATION_MIN_SEC, ex?.defaultDurationSec ?? 40)
                                : p.durationSec,
                            }));
                            a11yAnnounce.modeToggle(exName, nextTimeBased);
                          }}
                          contentStyle={[
                            styles.modeTogglePill,
                            { backgroundColor: themeColors.surfaceElevated },
                          ]}
                          accessibilityRole="button"
                          accessibilityLabel={
                            isTimeBased
                              ? `Mudar meta de ${exName} para repetições`
                              : `Mudar meta de ${exName} para tempo em segundos`
                          }
                        >
                          <Text
                            style={[
                              typography.labelSm,
                              { color: themeColors.textSecondary },
                            ]}
                          >
                            {isTimeBased ? 'Seg ⇄' : 'Reps ⇄'}
                          </Text>
                        </MotionPressable>
                      </View>

                      <View style={styles.stepperControls}>
                        <MotionPressable
                          preset="iconAction"
                          haptic="selection"
                          disabled={
                            isTimeBased
                              ? durationSec <= DURATION_MIN_SEC
                              : reps <= REPS_MIN
                          }
                          borderRadius={radii.xs}
                          onPress={() => {
                            if (isTimeBased) {
                              const nextVal = Math.max(DURATION_MIN_SEC, durationSec - 5);
                              updateRowPlanned(row.rowKey, (p) => ({
                                ...p,
                                durationSec: nextVal,
                              }));
                              a11yAnnounce.stepperChange('Duração', nextVal, 'segundos');
                            } else {
                              const nextVal = Math.max(REPS_MIN, reps - 1);
                              updateRowPlanned(row.rowKey, (p) => ({ ...p, reps: nextVal }));
                              a11yAnnounce.stepperChange('Repetições', nextVal);
                            }
                          }}
                          contentStyle={[
                            styles.stepBtn,
                            {
                              backgroundColor: themeColors.surface,
                              borderColor: themeColors.border,
                            },
                          ]}
                          accessibilityRole="button"
                          accessibilityLabel={
                            isTimeBased
                              ? `Diminuir duração de ${exName}`
                              : `Diminuir repetições de ${exName}`
                          }
                        >
                          <Ionicons name="remove" size={18} color={themeColors.textPrimary} />
                        </MotionPressable>

                        <Text
                          style={[
                            typography.metricMd,
                            styles.stepperValue,
                            { color: themeColors.textPrimary },
                          ]}
                          accessibilityLabel={
                            isTimeBased ? `${durationSec} segundos` : `${reps} repetições`
                          }
                        >
                          {isTimeBased ? `${durationSec}s` : reps}
                        </Text>

                        <MotionPressable
                          preset="iconAction"
                          haptic="selection"
                          disabled={
                            isTimeBased
                              ? durationSec >= DURATION_MAX_SEC
                              : reps >= REPS_MAX
                          }
                          borderRadius={radii.xs}
                          onPress={() => {
                            if (isTimeBased) {
                              const nextVal = Math.min(DURATION_MAX_SEC, durationSec + 5);
                              updateRowPlanned(row.rowKey, (p) => ({
                                ...p,
                                durationSec: nextVal,
                              }));
                              a11yAnnounce.stepperChange('Duração', nextVal, 'segundos');
                            } else {
                              const nextVal = Math.min(REPS_MAX, reps + 1);
                              updateRowPlanned(row.rowKey, (p) => ({ ...p, reps: nextVal }));
                              a11yAnnounce.stepperChange('Repetições', nextVal);
                            }
                          }}
                          contentStyle={[
                            styles.stepBtn,
                            {
                              backgroundColor: themeColors.surface,
                              borderColor: themeColors.border,
                            },
                          ]}
                          accessibilityRole="button"
                          accessibilityLabel={
                            isTimeBased
                              ? `Aumentar duração de ${exName}`
                              : `Aumentar repetições de ${exName}`
                          }
                        >
                          <Ionicons name="add" size={18} color={themeColors.textPrimary} />
                        </MotionPressable>
                      </View>
                    </View>

                    {/* Row C: Rest Duration */}
                    <View
                      style={[
                        styles.stepperRowCard,
                        {
                          backgroundColor: themeColors.surfaceElevated,
                          borderColor: themeColors.border,
                        },
                      ]}
                    >
                      <View style={styles.restLabelWrap}>
                        <Ionicons
                          name="timer-outline"
                          size={16}
                          color={themeColors.textMuted}
                          importantForAccessibility="no"
                        />
                        <Text style={[typography.labelSm, { color: themeColors.textPrimary }]}>
                          Descanso
                        </Text>
                      </View>

                      <View style={styles.stepperControls}>
                        <MotionPressable
                          preset="iconAction"
                          haptic="selection"
                          disabled={restSec <= REST_MIN_SEC}
                          borderRadius={radii.xs}
                          onPress={() => {
                            const nextVal = Math.max(REST_MIN_SEC, restSec - 15);
                            updateRowPlanned(row.rowKey, (p) => ({ ...p, restSec: nextVal }));
                            a11yAnnounce.stepperChange('Descanso', nextVal, 'segundos');
                          }}
                          contentStyle={[
                            styles.stepBtn,
                            {
                              backgroundColor: themeColors.surface,
                              borderColor: themeColors.border,
                            },
                          ]}
                          accessibilityRole="button"
                          accessibilityLabel={`Diminuir descanso de ${exName}`}
                          accessibilityHint={`Descanso atual: ${restSec} segundos`}
                        >
                          <Ionicons name="remove" size={18} color={themeColors.textPrimary} />
                        </MotionPressable>

                        <Text
                          style={[
                            typography.metricMd,
                            styles.stepperValue,
                            { color: themeColors.textPrimary },
                          ]}
                          accessibilityLabel={`Descanso de ${restSec} segundos`}
                        >
                          {restSec}s
                        </Text>

                        <MotionPressable
                          preset="iconAction"
                          haptic="selection"
                          disabled={restSec >= REST_MAX_SEC}
                          borderRadius={radii.xs}
                          onPress={() => {
                            const nextVal = Math.min(REST_MAX_SEC, restSec + 15);
                            updateRowPlanned(row.rowKey, (p) => ({ ...p, restSec: nextVal }));
                            a11yAnnounce.stepperChange('Descanso', nextVal, 'segundos');
                          }}
                          contentStyle={[
                            styles.stepBtn,
                            {
                              backgroundColor: themeColors.surface,
                              borderColor: themeColors.border,
                            },
                          ]}
                          accessibilityRole="button"
                          accessibilityLabel={`Aumentar descanso de ${exName}`}
                          accessibilityHint={`Descanso atual: ${restSec} segundos`}
                        >
                          <Ionicons name="add" size={18} color={themeColors.textPrimary} />
                        </MotionPressable>
                      </View>
                    </View>
                  </View>

                  {/* Band 3: Dedicated Reorder Footer Bar */}
                  <View style={styles.reorderFooter}>
                    <Text style={[typography.caption, { color: themeColors.textSecondary }]}>
                      Ordem na sequência
                    </Text>

                    <View style={styles.reorderGroup}>
                      <MotionPressable
                        preset="iconAction"
                        haptic="selection"
                        disabled={isFirst}
                        borderRadius={radii.sm}
                        onPress={() => handleMoveRow(index, index - 1, exName)}
                        contentStyle={[
                          styles.reorderBtn,
                          {
                            backgroundColor: themeColors.surfaceElevated,
                            borderColor: themeColors.border,
                          },
                        ]}
                        accessibilityRole="button"
                        accessibilityLabel={`Mover ${exName} para cima`}
                        accessibilityHint={
                          isFirst
                            ? 'Já está na primeira posição'
                            : `Move para posição ${index} de ${rows.length}`
                        }
                      >
                        <Ionicons
                          name="chevron-up"
                          size={20}
                          color={themeColors.textPrimary}
                        />
                      </MotionPressable>

                      <MotionPressable
                        preset="iconAction"
                        haptic="selection"
                        disabled={isLast}
                        borderRadius={radii.sm}
                        onPress={() => handleMoveRow(index, index + 1, exName)}
                        contentStyle={[
                          styles.reorderBtn,
                          {
                            backgroundColor: themeColors.surfaceElevated,
                            borderColor: themeColors.border,
                          },
                        ]}
                        accessibilityRole="button"
                        accessibilityLabel={`Mover ${exName} para baixo`}
                        accessibilityHint={
                          isLast
                            ? 'Já está na última posição'
                            : `Move para posição ${index + 2} de ${rows.length}`
                        }
                      >
                        <Ionicons
                          name="chevron-down"
                          size={20}
                          color={themeColors.textPrimary}
                        />
                      </MotionPressable>
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        )}

        {/* Prominent Add from Library CTA */}
        <MotionPressable
          preset="primaryCta"
          sound="click"
          borderRadius={radii.lg}
          onPress={() => setPickerVisible(true)}
          contentStyle={[
            styles.addFromLibBtn,
            {
              backgroundColor: themeColors.surfaceAccent,
              borderColor: themeColors.primary,
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Adicionar exercícios da biblioteca"
        >
          <Ionicons
            name="add-circle-outline"
            size={20}
            color={themeColors.textSecondary}
            importantForAccessibility="no"
          />
          <Text style={[typography.labelLg, { color: themeColors.primary }]}>
            Adicionar da biblioteca
          </Text>
        </MotionPressable>

        {/* Destructive Delete Button in Edit Mode (safely separated from sticky Save CTA) */}
        {isEditing && (
          <MotionPressable
            preset="primaryCta"
            sound="click"
            borderRadius={radii.md}
            disabled={saving}
            onPress={handleDelete}
            contentStyle={[
              styles.deleteWorkoutBtn,
              {
                backgroundColor: themeColors.dangerSoft,
                borderColor: themeColors.danger,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel={`Excluir treino ${existingWorkout?.name ?? ''}`}
          >
            <Ionicons
              name="trash-outline"
              size={18}
              color={themeColors.danger}
              importantForAccessibility="no"
            />
            <Text style={[typography.labelSm, { color: themeColors.danger }]}>
              Excluir este treino
            </Text>
          </MotionPressable>
        )}
      </ScrollView>

      {/* Sticky Bottom Save Footer */}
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
        <View style={styles.footerInner}>
          <MotionPressable
            preset="primaryCta"
            sound="click"
            disabled={saving}
            borderRadius={radii.md}
            rippleColor={themeColors.primaryContrast + '2E'}
            onPress={handleSave}
            contentStyle={[
              styles.saveBtn,
              { backgroundColor: themeColors.primary },
            ]}
            accessibilityRole="button"
            accessibilityLabel={saveButtonLabel}
          >
            {saving ? (
              <ActivityIndicator color={themeColors.primaryContrast} />
            ) : (
              <Text
                style={[typography.labelLg, { color: themeColors.primaryContrast }]}
                numberOfLines={1}
              >
                {saveButtonLabel}
              </Text>
            )}
          </MotionPressable>
        </View>
      </View>

      <ExercisePickerModal
        visible={pickerVisible}
        existingExerciseIds={plannedList.map((p) => p.exerciseId)}
        onClose={() => setPickerVisible(false)}
        onConfirmAdd={handleAddExercises}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: {
    padding: spacing.md,
    gap: spacing.md,
    paddingBottom: 120,
    maxWidth: 640,
    width: '100%',
    alignSelf: 'center',
  },
  assignBanner: {
    borderRadius: radii.md,
    borderWidth: borders.thin,
    padding: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  card: {
    borderRadius: radii.xl,
    borderWidth: borders.thin,
    padding: spacing.md,
    gap: spacing.sm,
  },
  fieldHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  inputWrap: {
    minHeight: 48,
    borderRadius: radii.md,
    paddingLeft: spacing.md,
    paddingRight: spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  nameInput: {
    flex: 1,
    paddingVertical: spacing.xs,
  },
  clearNameBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  errorBox: {
    borderRadius: radii.md,
    borderWidth: borders.thin,
    padding: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  muscleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  muscleChip: {
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.xxs,
    borderRadius: radii.xs,
  },
  sequenceHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  emptyExercisesCard: {
    borderRadius: radii.xl,
    borderWidth: borders.thin,
    padding: spacing.xl,
    alignItems: 'center',
    gap: spacing.xs,
  },
  emptyIconBox: {
    width: 48,
    height: 48,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xxs,
  },
  rowsStack: {
    gap: spacing.sm,
  },
  exerciseCard: {
    borderRadius: radii.lg,
    borderWidth: borders.thin,
    padding: spacing.md,
    gap: spacing.sm,
  },
  band1: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  indexBadge: {
    width: 30,
    height: 30,
    borderRadius: radii.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  steppersStack: {
    gap: spacing.xs,
  },
  stepperRowCard: {
    minHeight: 52,
    borderRadius: radii.sm,
    borderWidth: borders.thin,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xxs,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  stepperRowLabel: {
    flex: 1,
  },
  modeLabelWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  restLabelWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modeTogglePill: {
    paddingHorizontal: spacing.xs,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  stepperValue: {
    minWidth: 48,
    textAlign: 'center',
  },
  stepBtn: {
    width: 44,
    height: 44,
    borderWidth: borders.thin,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reorderFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  reorderGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  reorderBtn: {
    width: 44,
    height: 44,
    borderWidth: borders.thin,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addFromLibBtn: {
    minHeight: 52,
    borderWidth: borders.focus,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
  },
  deleteWorkoutBtn: {
    minHeight: 48,
    borderWidth: borders.thin,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  footer: {
    borderTopWidth: borders.thin,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
  },
  footerInner: {
    maxWidth: 640,
    width: '100%',
    alignSelf: 'center',
  },
  saveBtn: {
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
});
