import { getExerciseById } from '../../data/exercises';
import { UserProfile } from '../../types';
import {
  findExerciseAlternatives,
  generateWeeklyPlan,
  isExerciseCompatibleWithEquipment,
} from '../workoutGenerator';

const baseProfile: UserProfile = {
  age: 28,
  weightKg: 75,
  heightCm: 175,
  sex: null,
  level: 'intermediario',
  goal: 'ganhar_massa',
  timePerWorkoutMin: 40,
  equipments: ['nenhum'],
  onboardingCompleted: true,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

describe('workoutGenerator', () => {
  it('always marks Sunday (dayOfWeek === 0) as rest across all levels and goals', () => {
    const levels = ['iniciante', 'intermediario', 'avancado'] as const;
    const goals = ['ganhar_massa', 'emagrecer', 'condicionamento', 'manter_forma'] as const;

    for (const level of levels) {
      for (const goal of goals) {
        const plan = generateWeeklyPlan({ ...baseProfile, level, goal }, 1, 60);
        expect(plan.days).toHaveLength(7);
        const sunday = plan.days.find((d) => d.dayOfWeek === 0);
        expect(sunday).toBeDefined();
        expect(sunday?.isRest).toBe(true);
        expect(sunday?.exercises).toHaveLength(0);
      }
    }
  });

  it('never includes exercises requiring equipment the user does not have', () => {
    const plan = generateWeeklyPlan({ ...baseProfile, equipments: ['nenhum'] }, 1, 60);
    for (const day of plan.days) {
      for (const planned of day.exercises) {
        const ex = getExerciseById(planned.exerciseId);
        expect(ex).toBeDefined();
        expect(isExerciseCompatibleWithEquipment(ex!, ['nenhum'])).toBe(true);
      }
    }
  });

  it('does not repeat the exact same primary muscle group set on consecutive workout days', () => {
    const plan = generateWeeklyPlan(baseProfile, 1, 60);
    const workDays = plan.days.filter((d) => !d.isRest).sort((a, b) => a.dayOfWeek - b.dayOfWeek);

    for (let i = 1; i < workDays.length; i++) {
      const prevPrimary = workDays[i - 1].muscleGroups[0];
      const currPrimary = workDays[i].muscleGroups[0];
      expect(currPrimary).not.toBe(prevPrimary);
    }
  });

  it('respects timePerWorkoutMin with +10% tolerance while keeping at least 2 exercises', () => {
    const plan = generateWeeklyPlan({ ...baseProfile, timePerWorkoutMin: 25 }, 1, 60);
    for (const day of plan.days.filter((d) => !d.isRest)) {
      expect(day.exercises.length).toBeGreaterThanOrEqual(2);
      expect(day.estimatedMinutes).toBeLessThanOrEqual(Math.ceil(25 * 1.1) + 2);
    }
  });

  it('finds no-equipment alternatives for dumbbell exercises', () => {
    const alts = findExerciseAlternatives('supino-halteres-chao', ['nenhum']);
    expect(alts.length).toBeGreaterThan(0);
    expect(alts.every((a) => isExerciseCompatibleWithEquipment(a, ['nenhum']))).toBe(true);
  });
});
