import { UserProfile, WeightEntry, WorkoutHistoryEntry } from '../../types';
import {
  buildHistoryMap,
  calculateCurrentStreak,
  calculateProgressStats,
  getCalendarDayStatus,
  prepareWeightChartData,
} from '../statsAndCalendar';
import { generateWeeklyPlan } from '../workoutGenerator';

const profile: UserProfile = {
  age: 30,
  weightKg: 80,
  heightCm: 178,
  sex: null,
  level: 'intermediario',
  goal: 'manter_forma',
  timePerWorkoutMin: 35,
  equipments: ['nenhum'],
  onboardingCompleted: true,
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
};

const plan = generateWeeklyPlan(profile, 1, 60);

const makeEntry = (dateKey: string, durationSec = 1800): WorkoutHistoryEntry => ({
  id: `h-${dateKey}`,
  dateKey,
  dayOfWeek: 1,
  title: 'Treino',
  muscleGroups: ['Peito'],
  durationSec,
  status: 'completed',
  exercises: [],
  completedAt: `${dateKey}T12:00:00.000Z`,
});

describe('statsAndCalendar', () => {
  it('does not break streak over Sunday rest day, but breaks on missed workout day', () => {
    // 2026-11-28 is Saturday, 2026-11-29 is Sunday (rest), 2026-11-30 is Monday, 2026-12-01 is Tuesday
    const history = [
      makeEntry('2026-11-28'),
      makeEntry('2026-11-30'),
      makeEntry('2026-12-01'),
    ];
    expect(calculateCurrentStreak(history, plan, '2026-12-01')).toBe(3);

    // If 2026-11-30 (Monday) was missed, streak is only 1 (Tuesday)
    const missedMonday = [makeEntry('2026-11-28'), makeEntry('2026-12-01')];
    expect(calculateCurrentStreak(missedMonday, plan, '2026-12-01')).toBe(1);
  });

  it('returns accurate calendar statuses: completed, rest, missed, future', () => {
    const history = [makeEntry('2026-11-28')];
    const map = buildHistoryMap(history);
    const today = '2026-12-01'; // Tuesday

    expect(getCalendarDayStatus('2026-11-28', today, map, plan)).toBe('completed');
    expect(getCalendarDayStatus('2026-11-29', today, map, plan)).toBe('rest'); // Sunday
    expect(getCalendarDayStatus('2026-11-30', today, map, plan)).toBe('missed'); // Monday not done
    expect(getCalendarDayStatus('2026-12-02', today, map, plan)).toBe('future');
  });

  it('only enables weight chart when >= 2 real entries exist and handles equal weights safely', () => {
    expect(prepareWeightChartData([]).canRenderChart).toBe(false);
    const one: WeightEntry[] = [
      { id: '1', dateKey: '2026-11-01', weightKg: 80, recordedAt: '2026-11-01T10:00:00Z' },
    ];
    expect(prepareWeightChartData(one).canRenderChart).toBe(false);

    const twoEqual: WeightEntry[] = [
      ...one,
      { id: '2', dateKey: '2026-11-15', weightKg: 80, recordedAt: '2026-11-15T10:00:00Z' },
    ];
    const chart = prepareWeightChartData(twoEqual);
    expect(chart.canRenderChart).toBe(true);
    expect(chart.maxY).toBeGreaterThan(chart.minY);
  });

  it('computes progress stats from real history only', () => {
    const now = new Date(2026, 11, 1, 18, 0, 0); // 2026-12-01 (Tuesday)
    const history = [makeEntry('2026-11-30', 1800), makeEntry('2026-12-01', 2400)];
    const stats = calculateProgressStats(history, plan, now);
    expect(stats.totalWorkouts).toBe(2);
    expect(stats.workoutsThisWeek).toBe(2);
    expect(stats.totalMinutes).toBe(70);
    expect(stats.currentStreak).toBe(2);
  });
});
