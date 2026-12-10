import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  ActiveWorkoutSession,
  AppSettings,
  RestTimerState,
  UserProfile,
  WeeklyPlan,
  WeightEntry,
  WorkoutHistoryEntry,
} from '../types';

const KEYS = {
  PROFILE: '@anonygym/profile',
  WEEKLY_PLAN: '@anonygym/weekly_plan',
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
  hapticsEnabled: true,
  notificationsEnabled: true,
};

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
      history,
      weights,
      activeSession,
      restTimer,
      settings,
      dismissedUpdateVersion,
    ] = await Promise.all([
      safeGetJSON<UserProfile>(KEYS.PROFILE),
      safeGetJSON<WeeklyPlan>(KEYS.WEEKLY_PLAN),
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
      history: Array.isArray(history) ? history : [],
      weights: Array.isArray(weights) ? weights : [],
      activeSession,
      restTimer,
      settings: settings ? { ...DEFAULT_SETTINGS, ...settings } : DEFAULT_SETTINGS,
      dismissedUpdateVersion,
    };
  },

  saveProfile: (profile: UserProfile) => safeSetJSON(KEYS.PROFILE, profile),
  saveWeeklyPlan: (plan: WeeklyPlan) => safeSetJSON(KEYS.WEEKLY_PLAN, plan),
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
