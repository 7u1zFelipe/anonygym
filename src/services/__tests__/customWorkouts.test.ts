import {
  applyDayAssignment,
  buildDayPlanFromAppPreset,
  buildDayPlanFromCustomWorkout,
  buildDefaultPlannedExercise,
  buildRestDayPlan,
  countCustomWeekDays,
  createCustomWorkout,
  CUSTOM_WORKOUT_NAME_MAX,
  deriveMuscleGroups,
  duplicateCustomWorkout,
  getAssignedWeekdaysForCustom,
  hasCustomWeekAssignments,
  mergeRegeneratedWeek,
  normalizeCustomWorkouts,
  removeCustomWorkoutFromWeeklyPlan,
  reorderList,
  syncCustomWorkoutIntoWeeklyPlan,
  updateCustomWorkout,
  validateCustomWorkoutDraft,
  VALIDATION_ERRORS,
} from '../customWorkouts';
import { getTodayHeadingPT } from '../dateUtils';
import { calculateCurrentStreak, getCalendarDayStatus } from '../statsAndCalendar';
import { generateWeeklyPlan } from '../workoutGenerator';
import { PlannedExercise, UserProfile, WorkoutHistoryEntry } from '../../types';

const sampleProfile: UserProfile = {
  age: 28,
  weightKg: 76,
  heightCm: 176,
  sex: null,
  level: 'intermediario',
  goal: 'ganhar_massa',
  timePerWorkoutMin: 40,
  equipments: ['nenhum', 'halteres'],
  onboardingCompleted: true,
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
};

function makePlanned(exerciseId: string, overrides?: Partial<PlannedExercise>): PlannedExercise {
  const base = buildDefaultPlannedExercise(exerciseId, 60);
  if (!base) throw new Error(`Unknown test exercise: ${exerciseId}`);
  return { ...base, ...overrides };
}

describe('customWorkouts domain service', () => {
  it('validates workout name (empty, too long, case-insensitive duplicate) and exercises count', () => {
    const existing = [
      createCustomWorkout('Segunda-feira bacana', [makePlanned('flexao-braco')]),
    ];

    const emptyName = validateCustomWorkoutDraft('   ', [makePlanned('flexao-braco')], existing);
    expect(emptyName.valid).toBe(false);
    expect(emptyName.nameError).toBe(VALIDATION_ERRORS.nameRequired);

    const tooLong = validateCustomWorkoutDraft(
      'A'.repeat(CUSTOM_WORKOUT_NAME_MAX + 1),
      [makePlanned('flexao-braco')],
      existing
    );
    expect(tooLong.valid).toBe(false);
    expect(tooLong.nameError).toBe(VALIDATION_ERRORS.nameTooLong);

    const dup = validateCustomWorkoutDraft(
      '  segunda-feira BACANA ',
      [makePlanned('flexao-braco')],
      existing
    );
    expect(dup.valid).toBe(false);
    expect(dup.nameError).toBe(VALIDATION_ERRORS.nameDuplicate);

    // Editing the same workout allows keeping its own name
    const editingSame = validateCustomWorkoutDraft(
      'Segunda-feira bacana',
      [makePlanned('flexao-braco')],
      existing,
      existing[0].id
    );
    expect(editingSame.valid).toBe(true);

    const noEx = validateCustomWorkoutDraft('Treino Novo', [], existing);
    expect(noEx.valid).toBe(false);
    expect(noEx.exercisesError).toBe(VALIDATION_ERRORS.exercisesRequired);
  });

  it('preserves exact exercise sequence, reorders immutably, and derives muscle groups by frequency', () => {
    const list = [
      makePlanned('flexao-braco'), // Peito
      makePlanned('agachamento-livre'), // Pernas
      makePlanned('afundo'), // Pernas
      makePlanned('prancha'), // Abdômen
    ];

    expect(deriveMuscleGroups(list)).toEqual(['Pernas', 'Peito', 'Abdômen']);

    const moved = reorderList(list, 3, 0);
    expect(moved.map((i) => i.exerciseId)).toEqual([
      'prancha',
      'flexao-braco',
      'agachamento-livre',
      'afundo',
    ]);
    // Original list untouched
    expect(list[0].exerciseId).toBe('flexao-braco');
    // Out-of-bounds returns original safely
    expect(reorderList(list, 0, -1)).toBe(list);
    expect(reorderList(list, 0, 99)).toBe(list);
  });

  it('duplicates custom workouts with unique incremented names capped at 40 chars', () => {
    const original = createCustomWorkout('Segunda-feira bacana', [
      makePlanned('flexao-braco'),
      makePlanned('prancha'),
    ]);
    const copy2 = duplicateCustomWorkout(original, [original]);
    expect(copy2.name).toBe('Segunda-feira bacana (2)');
    expect(copy2.id).not.toBe(original.id);
    expect(copy2.exercises).toHaveLength(2);

    const copy3 = duplicateCustomWorkout(copy2, [original, copy2]);
    expect(copy3.name).toBe('Segunda-feira bacana (3)');

    const maxLenWorkout = createCustomWorkout('T'.repeat(CUSTOM_WORKOUT_NAME_MAX), [
      makePlanned('flexao-braco'),
    ]);
    const cappedCopy2 = duplicateCustomWorkout(maxLenWorkout, [maxLenWorkout]);
    expect(cappedCopy2.name.length).toBeLessThanOrEqual(CUSTOM_WORKOUT_NAME_MAX);
    expect(cappedCopy2.name.endsWith('(2)')).toBe(true);

    // Duplicating the same 40-char original a second time must produce (3), never duplicate (2)
    const cappedCopy3 = duplicateCustomWorkout(maxLenWorkout, [maxLenWorkout, cappedCopy2]);
    expect(cappedCopy3.name.length).toBeLessThanOrEqual(CUSTOM_WORKOUT_NAME_MAX);
    expect(cappedCopy3.name.endsWith('(3)')).toBe(true);
    expect(cappedCopy3.name).not.toBe(cappedCopy2.name);
  });

  it('generates accurate rest-day greeting for Sunday vs custom Mon-Sat rest and completed rest days', () => {
    const sunday = new Date(2026, 10, 29, 10, 0, 0); // Sunday
    const wednesday = new Date(2026, 11, 2, 10, 0, 0); // Wednesday

    expect(getTodayHeadingPT(sunday, false, true)).toEqual({
      title: 'Domingo',
      subtitle: '29 de novembro, dia de descanso',
    });
    expect(getTodayHeadingPT(wednesday).title).toBe('Quarta-feira');
    expect(getTodayHeadingPT(wednesday).subtitle).toBe('2 de dezembro');
    // A workout done on a rest day counts as done, not as rest
    expect(getTodayHeadingPT(wednesday, true, true).subtitle).toBe('2 de dezembro, treino feito');
  });

  it('assigns custom workouts, app presets, and rest days, and syncs edits across assigned weekdays', () => {
    const presetPlan = generateWeeklyPlan(sampleProfile, 1, 60);
    const custom = createCustomWorkout('Segunda-feira bacana', [
      makePlanned('flexao-braco', { sets: 4, reps: 15 }),
      makePlanned('agachamento-livre', { sets: 3, reps: 12 }),
    ]);

    // Assign custom to Monday (1) and Thursday (4), and assign Monday's app preset to Sunday (0)
    let plan = applyDayAssignment(presetPlan, 1, buildDayPlanFromCustomWorkout(1, custom));
    plan = applyDayAssignment(plan, 4, buildDayPlanFromCustomWorkout(4, custom));
    const mondayPreset = presetPlan.days.find((d) => d.dayOfWeek === 1)!;
    plan = applyDayAssignment(plan, 0, buildDayPlanFromAppPreset(0, mondayPreset));
    plan = applyDayAssignment(plan, 6, buildRestDayPlan(6));

    expect(getAssignedWeekdaysForCustom(plan, custom.id)).toEqual([1, 4]);
    expect(hasCustomWeekAssignments(plan)).toBe(true);
    expect(countCustomWeekDays(plan)).toBe(4); // Mon(custom), Thu(custom), Sat(rest), Sun(app)

    // Editing custom workout syncs BOTH Monday and Thursday automatically
    const updatedCustom = updateCustomWorkout(custom, 'Segunda turbo', [
      makePlanned('burpee', { sets: 3, reps: 10 }),
    ]);
    const synced = syncCustomWorkoutIntoWeeklyPlan(plan, updatedCustom);
    const mon = synced.days.find((d) => d.dayOfWeek === 1)!;
    const thu = synced.days.find((d) => d.dayOfWeek === 4)!;
    expect(mon.title).toBe('Segunda turbo');
    expect(mon.exercises[0].exerciseId).toBe('burpee');
    expect(thu.title).toBe('Segunda turbo');
    expect(thu.exercises[0].exerciseId).toBe('burpee');

    // Deleting custom workout restores Monday & Thursday to app presets while keeping Saturday rest & Sunday app
    const afterDelete = removeCustomWorkoutFromWeeklyPlan(synced, custom.id, presetPlan);
    const monRestored = afterDelete.days.find((d) => d.dayOfWeek === 1)!;
    const thuRestored = afterDelete.days.find((d) => d.dayOfWeek === 4)!;
    expect(monRestored.source).toBe('app');
    expect(monRestored.title).toBe(mondayPreset.title);
    expect(thuRestored.source).toBe('app');
    expect(afterDelete.days.find((d) => d.dayOfWeek === 6)!.isRest).toBe(true);
  });

  it('preserves custom days when regenerating a week with preserveCustomDays=true', () => {
    const week1 = generateWeeklyPlan(sampleProfile, 1, 60);
    const custom = createCustomWorkout('Meu Treino A', [makePlanned('flexao-braco')]);

    let customized = applyDayAssignment(week1, 1, buildDayPlanFromCustomWorkout(1, custom));
    customized = applyDayAssignment(customized, 3, buildRestDayPlan(3));

    const week2Preset = generateWeeklyPlan(sampleProfile, 2, 60);
    const merged = mergeRegeneratedWeek(week2Preset, customized, true);

    expect(merged.weekNumber).toBe(2);
    expect(merged.days.find((d) => d.dayOfWeek === 1)!.customWorkoutId).toBe(custom.id);
    expect(merged.days.find((d) => d.dayOfWeek === 3)!.isRest).toBe(true);
    // Tuesday (2) was standard app day -> refreshed to week 2 preset
    expect(merged.days.find((d) => d.dayOfWeek === 2)).toEqual(
      week2Preset.days.find((d) => d.dayOfWeek === 2)
    );

    const overwritten = mergeRegeneratedWeek(week2Preset, customized, false);
    expect(overwritten.days.find((d) => d.dayOfWeek === 1)!.source).toBe('app');
    expect(overwritten.days.find((d) => d.dayOfWeek === 3)!.isRest).toBe(false);
  });

  it('respects custom rest weekdays and active custom Sundays in calendar status and streak', () => {
    const basePlan = generateWeeklyPlan(sampleProfile, 1, 60);
    const custom = createCustomWorkout('Domingo Ativo', [makePlanned('agachamento-livre')]);
    // 2026-11-28 Sat, 2026-11-29 Sun (custom active!), 2026-11-30 Mon (custom rest!), 2026-12-01 Tue
    let plan = applyDayAssignment(basePlan, 0, buildDayPlanFromCustomWorkout(0, custom));
    plan = applyDayAssignment(plan, 1, buildRestDayPlan(1));

    const makeHist = (dateKey: string, dow: number): WorkoutHistoryEntry => ({
      id: `h-${dateKey}`,
      dateKey,
      dayOfWeek: dow,
      title: 'Treino',
      muscleGroups: ['Pernas'],
      durationSec: 1200,
      status: 'completed',
      exercises: [],
      completedAt: `${dateKey}T12:00:00Z`,
    });

    // Sunday is now a training day -> missed if past and not completed!
    expect(getCalendarDayStatus('2026-11-29', '2026-12-01', {}, plan)).toBe('missed');
    // Monday is now a custom rest day -> 'rest' even if past and not completed!
    expect(getCalendarDayStatus('2026-11-30', '2026-12-01', {}, plan)).toBe('rest');

    // Streak continues over Monday custom rest when Sat, Sun, Tue were completed
    const hist = [
      makeHist('2026-11-28', 6),
      makeHist('2026-11-29', 0),
      makeHist('2026-12-01', 2),
    ];
    expect(calculateCurrentStreak(hist, plan, '2026-12-01')).toBe(3);
  });

  it('safely normalizes corrupted or partial custom workout storage payloads', () => {
    const normalized = normalizeCustomWorkouts([
      null,
      { id: '', name: 'Sem ID', exercises: [] },
      { id: 'bad-ex', name: 'Sem exercicios validos', exercises: [{ exerciseId: 'inexistente' }] },
      {
        id: 'cw-ok',
        name: '  Treino Valido  ',
        exercises: [{ exerciseId: 'flexao-braco', sets: 99, reps: -4, durationSec: 5, isTimeBased: false, restSec: 5 }],
      },
    ]);

    expect(normalized).toHaveLength(1);
    expect(normalized[0].id).toBe('cw-ok');
    expect(normalized[0].name).toBe('Treino Valido');
    expect(normalized[0].exercises[0].sets).toBe(10); // clamped
    expect(normalized[0].exercises[0].reps).toBeGreaterThanOrEqual(1);
    expect(normalized[0].exercises[0].restSec).toBe(15); // clamped to REST_MIN_SEC
  });
});
