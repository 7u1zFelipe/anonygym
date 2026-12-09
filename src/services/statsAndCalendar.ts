import {
  CalendarDayStatus,
  WeeklyPlan,
  WeightEntry,
  WorkoutHistoryEntry,
} from '../types';
import {
  addDaysToDateKey,
  getWeekStartDateKey,
  parseLocalDateKey,
  toLocalDateKey,
} from './dateUtils';

export interface ProgressStats {
  totalWorkouts: number;
  workoutsThisWeek: number;
  currentStreak: number;
  totalMinutes: number;
  weeklyFrequency: number;
}

export function getCalendarDayStatus(
  dateKey: string,
  todayKey: string,
  historyByDate: Record<string, WorkoutHistoryEntry>,
  plan: WeeklyPlan | null
): CalendarDayStatus {
  if (historyByDate[dateKey]) {
    return 'completed';
  }

  const date = parseLocalDateKey(dateKey);
  const dayOfWeek = date.getDay();
  const dayPlan = plan?.days.find((d) => d.dayOfWeek === dayOfWeek);
  const isRest = dayOfWeek === 0 || dayPlan?.isRest === true;

  if (dateKey > todayKey) {
    return 'future';
  }

  if (isRest) {
    return 'rest';
  }

  // Today before finishing is not marked missed yet
  if (dateKey === todayKey) {
    return 'future';
  }

  return 'missed';
}

export function buildHistoryMap(
  history: WorkoutHistoryEntry[]
): Record<string, WorkoutHistoryEntry> {
  const map: Record<string, WorkoutHistoryEntry> = {};
  for (const entry of history) {
    map[entry.dateKey] = entry;
  }
  return map;
}

/**
 * Calculates consecutive training streak ending at today (or yesterday if today is not yet done).
 * Scheduled rest days (like Sunday) do NOT break the streak; missed workout days DO reset it.
 */
export function calculateCurrentStreak(
  history: WorkoutHistoryEntry[],
  plan: WeeklyPlan | null,
  todayKey: string = toLocalDateKey()
): number {
  if (history.length === 0) return 0;

  const historyByDate = buildHistoryMap(history);
  let streak = 0;

  // Start from today if completed, otherwise start checking from yesterday
  let cursor = historyByDate[todayKey] ? todayKey : addDaysToDateKey(todayKey, -1);

  // Guard against infinite loops: check up to 365 days back
  for (let i = 0; i < 365; i++) {
    const entry = historyByDate[cursor];
    if (entry) {
      streak++;
      cursor = addDaysToDateKey(cursor, -1);
      continue;
    }

    const dayOfWeek = parseLocalDateKey(cursor).getDay();
    const dayPlan = plan?.days.find((d) => d.dayOfWeek === dayOfWeek);
    const isRest = dayOfWeek === 0 || dayPlan?.isRest === true;

    if (isRest) {
      // Rest day does not break streak, but doesn't add to workout count
      cursor = addDaysToDateKey(cursor, -1);
      continue;
    }

    // Missed a scheduled workout day -> streak ends
    break;
  }

  return streak;
}

export function calculateProgressStats(
  history: WorkoutHistoryEntry[],
  plan: WeeklyPlan | null,
  now: Date = new Date()
): ProgressStats {
  const todayKey = toLocalDateKey(now);
  const weekStartKey = getWeekStartDateKey(now);

  const totalWorkouts = history.length;
  const workoutsThisWeek = history.filter(
    (entry) => entry.dateKey >= weekStartKey && entry.dateKey <= todayKey
  ).length;

  const totalSec = history.reduce((acc, item) => acc + (item.durationSec || 0), 0);
  const totalMinutes = Math.round(totalSec / 60);

  const currentStreak = calculateCurrentStreak(history, plan, todayKey);

  // Weekly frequency: average workouts per active week since first workout (or this week if only 1 week)
  let weeklyFrequency = workoutsThisWeek;
  if (history.length > 0) {
    const sortedDates = [...history].map((h) => h.dateKey).sort();
    const firstDate = parseLocalDateKey(sortedDates[0]);
    const diffDays = Math.max(
      1,
      Math.floor((now.getTime() - firstDate.getTime()) / (1000 * 60 * 60 * 24)) + 1
    );
    const weeksSpan = Math.max(1, Math.ceil(diffDays / 7));
    weeklyFrequency = Number((totalWorkouts / weeksSpan).toFixed(1));
  }

  return {
    totalWorkouts,
    workoutsThisWeek,
    currentStreak,
    totalMinutes,
    weeklyFrequency,
  };
}

export interface WeightChartData {
  canRenderChart: boolean;
  entries: WeightEntry[];
  minY: number;
  maxY: number;
}

export function prepareWeightChartData(entries: WeightEntry[]): WeightChartData {
  const sorted = [...entries].sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  if (sorted.length < 2) {
    return {
      canRenderChart: false,
      entries: sorted,
      minY: 0,
      maxY: 0,
    };
  }

  const weights = sorted.map((e) => e.weightKg);
  const rawMin = Math.min(...weights);
  const rawMax = Math.max(...weights);

  // Prevent division by zero when all entries have identical weight (EC-04)
  const padding = rawMin === rawMax ? 2 : Math.max(0.5, (rawMax - rawMin) * 0.15);

  return {
    canRenderChart: true,
    entries: sorted,
    minY: Number((rawMin - padding).toFixed(1)),
    maxY: Number((rawMax + padding).toFixed(1)),
  };
}
