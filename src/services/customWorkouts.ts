import { getExerciseById } from '../data/exercises';
import {
  CustomWorkout,
  DayPlan,
  MuscleGroup,
  PlannedExercise,
  WeeklyPlan,
  WorkoutSource,
} from '../types';
import { recalculateDayEstimatedMinutes } from './workoutGenerator';

export const CUSTOM_WORKOUT_NAME_MAX = 40;
export const SETS_MIN = 1;
export const SETS_MAX = 10;
export const REPS_MIN = 1;
export const REPS_MAX = 100;
export const DURATION_MIN_SEC = 10;
export const DURATION_MAX_SEC = 300;
export const REST_MIN_SEC = 15;
export const REST_MAX_SEC = 300;

export const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

export const VALIDATION_ERRORS = {
  nameRequired: 'Dê um nome ao treino para salvá-lo (ex.: "Segunda-feira bacana").',
  nameTooLong: `O nome pode ter no máximo ${CUSTOM_WORKOUT_NAME_MAX} caracteres. Encurte um pouco para continuar.`,
  nameDuplicate: 'Já existe um treino com esse nome. Escolha outro nome para evitar confusão.',
  exercisesRequired: 'Adicione pelo menos 1 exercício antes de salvar o treino.',
} as const;

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.round(value)));
}

export function sanitizePlannedExercise(item: PlannedExercise): PlannedExercise {
  const catalog = getExerciseById(item.exerciseId);
  const isTimeBased = Boolean(item.isTimeBased);
  return {
    exerciseId: item.exerciseId,
    sets: clampInt(item.sets, SETS_MIN, SETS_MAX),
    reps: isTimeBased
      ? 1
      : clampInt(item.reps || catalog?.defaultReps || 12, REPS_MIN, REPS_MAX),
    durationSec: clampInt(
      item.durationSec || catalog?.defaultDurationSec || 40,
      DURATION_MIN_SEC,
      DURATION_MAX_SEC
    ),
    isTimeBased,
    restSec: clampInt(
      item.restSec || catalog?.recommendedRestSec || 60,
      REST_MIN_SEC,
      REST_MAX_SEC
    ),
    ...(item.replacedFromId ? { replacedFromId: item.replacedFromId } : {}),
  };
}

export function buildDefaultPlannedExercise(
  exerciseId: string,
  defaultRestSec: number = 60
): PlannedExercise | null {
  const ex = getExerciseById(exerciseId);
  if (!ex) return null;
  return sanitizePlannedExercise({
    exerciseId: ex.id,
    sets: 3,
    reps: ex.isTimeBased ? 1 : ex.defaultReps,
    durationSec: ex.defaultDurationSec,
    isTimeBased: ex.isTimeBased,
    restSec: Math.min(REST_MAX_SEC, Math.max(REST_MIN_SEC, defaultRestSec || ex.recommendedRestSec)),
  });
}

/**
 * Derives unique primary muscle groups ordered by frequency (ties broken by first appearance).
 */
export function deriveMuscleGroups(exercises: PlannedExercise[]): MuscleGroup[] {
  const counts = new Map<MuscleGroup, number>();
  const firstSeen = new Map<MuscleGroup, number>();

  exercises.forEach((item, idx) => {
    const ex = getExerciseById(item.exerciseId);
    if (!ex) return;
    const muscle = ex.primaryMuscle;
    counts.set(muscle, (counts.get(muscle) ?? 0) + 1);
    if (!firstSeen.has(muscle)) {
      firstSeen.set(muscle, idx);
    }
  });

  return Array.from(counts.keys()).sort((a, b) => {
    const diff = (counts.get(b) ?? 0) - (counts.get(a) ?? 0);
    if (diff !== 0) return diff;
    return (firstSeen.get(a) ?? 0) - (firstSeen.get(b) ?? 0);
  });
}

export interface CustomWorkoutValidationResult {
  valid: boolean;
  trimmedName: string;
  nameError?: string;
  exercisesError?: string;
}

export function validateCustomWorkoutDraft(
  name: string,
  exercises: PlannedExercise[],
  existing: CustomWorkout[],
  editingId?: string
): CustomWorkoutValidationResult {
  const trimmedName = name.trim();
  let nameError: string | undefined;
  let exercisesError: string | undefined;

  if (!trimmedName) {
    nameError = VALIDATION_ERRORS.nameRequired;
  } else if (trimmedName.length > CUSTOM_WORKOUT_NAME_MAX) {
    nameError = VALIDATION_ERRORS.nameTooLong;
  } else {
    const normalized = trimmedName.toLocaleLowerCase('pt-BR');
    const hasDuplicate = existing.some(
      (cw) => cw.id !== editingId && cw.name.trim().toLocaleLowerCase('pt-BR') === normalized
    );
    if (hasDuplicate) {
      nameError = VALIDATION_ERRORS.nameDuplicate;
    }
  }

  const validExercises = exercises.filter((item) => Boolean(getExerciseById(item.exerciseId)));
  if (validExercises.length === 0) {
    exercisesError = VALIDATION_ERRORS.exercisesRequired;
  }

  return {
    valid: !nameError && !exercisesError,
    trimmedName,
    nameError,
    exercisesError,
  };
}

export function createCustomWorkout(
  name: string,
  exercises: PlannedExercise[],
  nowIso: string = new Date().toISOString()
): CustomWorkout {
  const sanitized = exercises
    .filter((item) => Boolean(getExerciseById(item.exerciseId)))
    .map(sanitizePlannedExercise);
  return {
    id: `cw-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: name.trim().slice(0, CUSTOM_WORKOUT_NAME_MAX),
    exercises: sanitized,
    muscleGroups: deriveMuscleGroups(sanitized),
    estimatedMinutes: recalculateDayEstimatedMinutes(sanitized),
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function updateCustomWorkout(
  existing: CustomWorkout,
  name: string,
  exercises: PlannedExercise[],
  nowIso: string = new Date().toISOString()
): CustomWorkout {
  const sanitized = exercises
    .filter((item) => Boolean(getExerciseById(item.exerciseId)))
    .map(sanitizePlannedExercise);
  return {
    ...existing,
    name: name.trim().slice(0, CUSTOM_WORKOUT_NAME_MAX),
    exercises: sanitized,
    muscleGroups: deriveMuscleGroups(sanitized),
    estimatedMinutes: recalculateDayEstimatedMinutes(sanitized),
    updatedAt: nowIso,
  };
}

function formatCopyName(baseName: string, copyNum: number): string {
  const suffix = ` (${copyNum})`;
  const maxBase = Math.max(1, CUSTOM_WORKOUT_NAME_MAX - suffix.length);
  return `${baseName.slice(0, maxBase).trim()}${suffix}`;
}

export function duplicateCustomWorkout(
  source: CustomWorkout,
  allExisting: CustomWorkout[],
  nowIso: string = new Date().toISOString()
): CustomWorkout {
  const existingNames = new Set(
    allExisting.map((cw) => cw.name.trim().toLocaleLowerCase('pt-BR'))
  );
  const baseName = source.name.trim().replace(/\s*\(\d+\)$/, '');

  let copyNum = 2;
  let candidate = formatCopyName(baseName, copyNum);
  while (existingNames.has(candidate.toLocaleLowerCase('pt-BR')) && copyNum < 99) {
    copyNum++;
    candidate = formatCopyName(baseName, copyNum);
  }

  return createCustomWorkout(
    candidate,
    source.exercises.map((item) => ({ ...item })),
    nowIso
  );
}

export function reorderList<T>(items: T[], fromIndex: number, toIndex: number): T[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length
  ) {
    return items;
  }
  const next = [...items];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

export function getDayPlanSource(day: DayPlan): WorkoutSource {
  if (day.source) return day.source;
  return day.isRest ? 'rest' : 'app';
}

export function buildRestDayPlan(dayOfWeek: number): DayPlan {
  return {
    dayOfWeek,
    isRest: true,
    title: 'Descanso e Recuperação',
    muscleGroups: [],
    intensity: 'leve',
    estimatedMinutes: 0,
    exercises: [],
    source: 'rest',
  };
}

export function buildDayPlanFromCustomWorkout(
  dayOfWeek: number,
  custom: CustomWorkout
): DayPlan {
  return {
    dayOfWeek,
    isRest: false,
    title: custom.name,
    muscleGroups: [...custom.muscleGroups],
    intensity: 'moderada',
    estimatedMinutes: custom.estimatedMinutes,
    exercises: custom.exercises.map((ex) => ({ ...ex })),
    source: 'custom',
    customWorkoutId: custom.id,
  };
}

export function buildDayPlanFromAppPreset(dayOfWeek: number, presetDay: DayPlan): DayPlan {
  if (presetDay.isRest) {
    return buildRestDayPlan(dayOfWeek);
  }
  return {
    ...presetDay,
    dayOfWeek,
    isRest: false,
    muscleGroups: [...presetDay.muscleGroups],
    exercises: presetDay.exercises.map((ex) => ({ ...ex })),
    source: 'app',
    customWorkoutId: undefined,
    presetDayOfWeek: presetDay.presetDayOfWeek ?? presetDay.dayOfWeek,
  };
}

export function applyDayAssignment(
  weeklyPlan: WeeklyPlan,
  dayOfWeek: number,
  nextDay: DayPlan
): WeeklyPlan {
  return {
    ...weeklyPlan,
    days: weeklyPlan.days.map((d) => (d.dayOfWeek === dayOfWeek ? nextDay : d)),
  };
}

export function syncCustomWorkoutIntoWeeklyPlan(
  weeklyPlan: WeeklyPlan,
  updated: CustomWorkout
): WeeklyPlan {
  let changed = false;
  const days = weeklyPlan.days.map((day) => {
    if (getDayPlanSource(day) === 'custom' && day.customWorkoutId === updated.id) {
      changed = true;
      return buildDayPlanFromCustomWorkout(day.dayOfWeek, updated);
    }
    return day;
  });
  return changed ? { ...weeklyPlan, days } : weeklyPlan;
}

export function removeCustomWorkoutFromWeeklyPlan(
  weeklyPlan: WeeklyPlan,
  customWorkoutId: string,
  presetWeeklyPlan: WeeklyPlan | null
): WeeklyPlan {
  let changed = false;
  const days = weeklyPlan.days.map((day) => {
    if (getDayPlanSource(day) === 'custom' && day.customWorkoutId === customWorkoutId) {
      changed = true;
      if (day.dayOfWeek === 0) {
        return buildRestDayPlan(0);
      }
      const preset = presetWeeklyPlan?.days.find((p) => p.dayOfWeek === day.dayOfWeek);
      if (preset && !preset.isRest && preset.exercises.length > 0) {
        return buildDayPlanFromAppPreset(day.dayOfWeek, preset);
      }
      return buildRestDayPlan(day.dayOfWeek);
    }
    return day;
  });
  return changed ? { ...weeklyPlan, days } : weeklyPlan;
}

export function getAssignedWeekdaysForCustom(
  weeklyPlan: WeeklyPlan | null,
  customWorkoutId: string
): number[] {
  if (!weeklyPlan) return [];
  const dows = weeklyPlan.days
    .filter((d) => getDayPlanSource(d) === 'custom' && d.customWorkoutId === customWorkoutId)
    .map((d) => d.dayOfWeek);
  return WEEKDAY_ORDER.filter((dow) => dows.includes(dow));
}

export function isDayCustomized(day: DayPlan): boolean {
  const source = getDayPlanSource(day);
  if (source === 'custom') return true;
  if (day.dayOfWeek === 0) {
    return !day.isRest;
  }
  if (day.isRest) return true;
  if (day.presetDayOfWeek !== undefined && day.presetDayOfWeek !== day.dayOfWeek) {
    return true;
  }
  return false;
}

export function countCustomWeekDays(weeklyPlan: WeeklyPlan | null): number {
  if (!weeklyPlan) return 0;
  return weeklyPlan.days.filter(isDayCustomized).length;
}

export function hasCustomWeekAssignments(weeklyPlan: WeeklyPlan | null): boolean {
  return countCustomWeekDays(weeklyPlan) > 0;
}

/**
 * Refreshes app-generated days while optionally preserving every customized weekday slot.
 */
export function mergeRegeneratedWeek(
  newPresetPlan: WeeklyPlan,
  currentPlan: WeeklyPlan | null,
  preserveCustomDays: boolean
): WeeklyPlan {
  if (!preserveCustomDays || !currentPlan) {
    return newPresetPlan;
  }

  const days = newPresetPlan.days.map((newDay) => {
    const existing = currentPlan.days.find((d) => d.dayOfWeek === newDay.dayOfWeek);
    if (!existing) return newDay;

    const existingSource = getDayPlanSource(existing);
    if (existingSource === 'custom') {
      return existing;
    }
    if (existing.dayOfWeek === 0 && !existing.isRest) {
      // Sunday had an app preset reassigned to it
      if (existing.presetDayOfWeek !== undefined) {
        const refreshedPreset = newPresetPlan.days.find(
          (p) => p.dayOfWeek === existing.presetDayOfWeek
        );
        if (refreshedPreset && !refreshedPreset.isRest) {
          return buildDayPlanFromAppPreset(0, refreshedPreset);
        }
      }
      return existing;
    }
    if (existing.dayOfWeek !== 0 && existing.isRest) {
      return buildRestDayPlan(existing.dayOfWeek);
    }
    if (
      existing.presetDayOfWeek !== undefined &&
      existing.presetDayOfWeek !== existing.dayOfWeek
    ) {
      const refreshedPreset = newPresetPlan.days.find(
        (p) => p.dayOfWeek === existing.presetDayOfWeek
      );
      if (refreshedPreset && !refreshedPreset.isRest) {
        return buildDayPlanFromAppPreset(existing.dayOfWeek, refreshedPreset);
      }
    }
    return newDay;
  });

  return {
    ...newPresetPlan,
    days,
  };
}

export function normalizeCustomWorkouts(raw: unknown): CustomWorkout[] {
  if (!Array.isArray(raw)) return [];
  const result: CustomWorkout[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<CustomWorkout>;
    if (typeof obj.id !== 'string' || !obj.id.trim()) continue;
    if (typeof obj.name !== 'string' || !obj.name.trim()) continue;
    if (!Array.isArray(obj.exercises)) continue;

    const sanitized = obj.exercises
      .filter((ex) => ex && typeof ex.exerciseId === 'string' && Boolean(getExerciseById(ex.exerciseId)))
      .map(sanitizePlannedExercise);
    if (sanitized.length === 0) continue;

    const nowIso = new Date().toISOString();
    result.push({
      id: obj.id,
      name: obj.name.trim().slice(0, CUSTOM_WORKOUT_NAME_MAX),
      exercises: sanitized,
      muscleGroups: deriveMuscleGroups(sanitized),
      estimatedMinutes: recalculateDayEstimatedMinutes(sanitized),
      createdAt: typeof obj.createdAt === 'string' ? obj.createdAt : nowIso,
      updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : nowIso,
    });
  }
  return result;
}
