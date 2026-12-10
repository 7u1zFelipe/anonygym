import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  ActiveWorkoutSession,
  AppSettings,
  CustomWorkout,
  RestTimerState,
  UserProfile,
  WeeklyPlan,
  WeightEntry,
  WorkoutHistoryEntry,
} from '../types';
import { normalizeCustomWorkouts } from './customWorkouts';

const KEYS = {
  PROFILE: '@anonygym/profile',
  WEEKLY_PLAN: '@anonygym/weekly_plan',
  PRESET_WEEKLY_PLAN: '@anonygym/preset_weekly_plan',
  CUSTOM_WORKOUTS: '@anonygym/custom_workouts',
  HISTORY: '@anonygym/history',
  WEIGHTS: '@anonygym/weights',
  ACTIVE_SESSION: '@anonygym/active_session',
  REST_TIMER: '@anonygym/rest_timer',
  SETTINGS: '@anonygym/settings',
  DISMISSED_UPDATE_VERSION: '@anonygym/dismissed_update_version',
} as const;

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  defaultRestSec: 60,
  soundEnabled: true,
  uiSoundsEnabled: true,
  hapticsEnabled: true,
  notificationsEnabled: true,
};

export function normalizeSettings(raw: Partial<AppSettings> | null | undefined): AppSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_SETTINGS };
  }
  return {
    theme: raw.theme === 'light' || raw.theme === 'dark' ? raw.theme : DEFAULT_SETTINGS.theme,
    defaultRestSec:
      typeof raw.defaultRestSec === 'number' &&
      Number.isFinite(raw.defaultRestSec) &&
      raw.defaultRestSec >= 10
        ? Math.round(raw.defaultRestSec)
        : DEFAULT_SETTINGS.defaultRestSec,
    soundEnabled:
      typeof raw.soundEnabled === 'boolean' ? raw.soundEnabled : DEFAULT_SETTINGS.soundEnabled,
    uiSoundsEnabled:
      typeof raw.uiSoundsEnabled === 'boolean'
        ? raw.uiSoundsEnabled
        : DEFAULT_SETTINGS.uiSoundsEnabled,
    hapticsEnabled:
      typeof raw.hapticsEnabled === 'boolean'
        ? raw.hapticsEnabled
        : DEFAULT_SETTINGS.hapticsEnabled,
    notificationsEnabled:
      typeof raw.notificationsEnabled === 'boolean'
        ? raw.notificationsEnabled
        : DEFAULT_SETTINGS.notificationsEnabled,
  };
}

async function safeGetJSON<T>(key: string): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch (error) {
    console.warn(`[storage] Failed to read ${key}:`, error);
    return null;
  }
}

async function safeSetJSON<T>(key: string, value: T): Promise<boolean> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    console.warn(`[storage] Failed to write ${key}:`, error);
    return false;
  }
}

export const storage = {
  async loadAll(): Promise<{
    profile: UserProfile | null;
    weeklyPlan: WeeklyPlan | null;
    presetWeeklyPlan: WeeklyPlan | null;
    customWorkouts: CustomWorkout[];
    history: WorkoutHistoryEntry[];
    weights: WeightEntry[];
    activeSession: ActiveWorkoutSession | null;
    restTimer: RestTimerState | null;
    settings: AppSettings;
    dismissedUpdateVersion: string | null;
  }> {
    const [
      profile,
      weeklyPlan,
      presetWeeklyPlan,
      rawCustomWorkouts,
      history,
      weights,
      activeSession,
      restTimer,
      settings,
      dismissedUpdateVersion,
    ] = await Promise.all([
      safeGetJSON<UserProfile>(KEYS.PROFILE),
      safeGetJSON<WeeklyPlan>(KEYS.WEEKLY_PLAN),
      safeGetJSON<WeeklyPlan>(KEYS.PRESET_WEEKLY_PLAN),
      safeGetJSON<CustomWorkout[]>(KEYS.CUSTOM_WORKOUTS),
      safeGetJSON<WorkoutHistoryEntry[]>(KEYS.HISTORY),
      safeGetJSON<WeightEntry[]>(KEYS.WEIGHTS),
      safeGetJSON<ActiveWorkoutSession>(KEYS.ACTIVE_SESSION),
      safeGetJSON<RestTimerState>(KEYS.REST_TIMER),
      safeGetJSON<AppSettings>(KEYS.SETTINGS),
      AsyncStorage.getItem(KEYS.DISMISSED_UPDATE_VERSION).catch(() => null),
    ]);

    return {
      profile,
      weeklyPlan,
      presetWeeklyPlan,
      customWorkouts: normalizeCustomWorkouts(rawCustomWorkouts),
      history: Array.isArray(history) ? history : [],
      weights: Array.isArray(weights) ? weights : [],
      activeSession,
      restTimer,
      settings: normalizeSettings(settings),
      dismissedUpdateVersion,
    };
  },

  saveProfile: (profile: UserProfile) => safeSetJSON(KEYS.PROFILE, profile),
  saveWeeklyPlan: (plan: WeeklyPlan) => safeSetJSON(KEYS.WEEKLY_PLAN, plan),
  savePresetWeeklyPlan: (plan: WeeklyPlan) => safeSetJSON(KEYS.PRESET_WEEKLY_PLAN, plan),
  saveCustomWorkouts: (workouts: CustomWorkout[]) => safeSetJSON(KEYS.CUSTOM_WORKOUTS, workouts),
  saveHistory: (history: WorkoutHistoryEntry[]) => safeSetJSON(KEYS.HISTORY, history),
  saveWeights: (weights: WeightEntry[]) => safeSetJSON(KEYS.WEIGHTS, weights),
  saveSettings: (settings: AppSettings) => safeSetJSON(KEYS.SETTINGS, settings),

  async saveDismissedUpdateVersion(version: string | null): Promise<boolean> {
    try {
      if (!version) {
        await AsyncStorage.removeItem(KEYS.DISMISSED_UPDATE_VERSION);
      } else {
        await AsyncStorage.setItem(KEYS.DISMISSED_UPDATE_VERSION, version);
      }
      return true;
    } catch {
      return false;
    }
  },

  async saveActiveSession(session: ActiveWorkoutSession | null): Promise<boolean> {
    if (!session) {
      try {
        await AsyncStorage.removeItem(KEYS.ACTIVE_SESSION);
        return true;
      } catch {
        return false;
      }
    }
    return safeSetJSON(KEYS.ACTIVE_SESSION, session);
  },

  async saveRestTimer(timer: RestTimerState | null): Promise<boolean> {
    if (!timer) {
      try {
        await AsyncStorage.removeItem(KEYS.REST_TIMER);
        return true;
      } catch {
        return false;
      }
    }
    return safeSetJSON(KEYS.REST_TIMER, timer);
  },

  async clearAll(): Promise<void> {
    await AsyncStorage.multiRemove(Object.values(KEYS));
  },
};
