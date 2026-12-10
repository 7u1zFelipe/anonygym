import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AccessibilityInfo, AppState, AppStateStatus } from 'react-native';
import { AudioPlayer, createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import Constants from 'expo-constants';
import * as Haptics from 'expo-haptics';
import { getExerciseById } from '../data/exercises';
import {
  AppUpdateInfo,
  checkForAppUpdate,
  UpdateCheckResult,
} from '../services/appUpdate';
import {
  applyDayAssignment,
  buildDayPlanFromAppPreset,
  buildDayPlanFromCustomWorkout,
  buildRestDayPlan,
  createCustomWorkout,
  duplicateCustomWorkout,
  mergeRegeneratedWeek,
  removeCustomWorkoutFromWeeklyPlan,
  syncCustomWorkoutIntoWeeklyPlan,
  updateCustomWorkout,
} from '../services/customWorkouts';
import { toLocalDateKey } from '../services/dateUtils';
import {
  cancelScheduledNotification,
  getNotificationPermissionGranted,
  requestNotificationPermission,
  scheduleRestNotification,
} from '../services/notifications';
import {
  adjustRestTimer,
  createIdleRestTimer,
  formatMMSS,
  getRemainingSeconds,
  markRestTimerFinished,
  pauseRestTimer,
  resetRestTimer,
  resolveStartRestDuration,
  resumeRestTimer,
  startRestTimer,
} from '../services/restTimer';
import { DEFAULT_SETTINGS, storage } from '../services/storage';
import {
  generateWeeklyPlan,
  recalculateDayEstimatedMinutes,
} from '../services/workoutGenerator';
import { colors, ColorTokens } from '../theme/tokens';
import {
  ActiveWorkoutSession,
  AppSettings,
  CustomWorkout,
  DayPlan,
  ExerciseExecutionSnapshot,
  PlannedExercise,
  RestTimerState,
  UserProfile,
  WeeklyPlan,
  WeightEntry,
  WorkoutHistoryEntry,
} from '../types';

const REST_DONE_SOUND = require('../../assets/sounds/rest-done.wav');
const UI_CLICK_SOUND = require('../../assets/sounds/ui-click.wav');
const SET_CHECK_SOUND = require('../../assets/sounds/set-check.wav');

export type UiSoundKind = 'click' | 'check';

export interface UiFeedbackContextValue {
  themeColors: ColorTokens;
  theme: AppSettings['theme'];
  hapticsEnabled: boolean;
  uiSoundsEnabled: boolean;
  reduceMotionEnabled: boolean;
  playUiSound: (kind?: UiSoundKind, force?: boolean) => void;
}

export interface RestTimerContextValue {
  restTimer: RestTimerState;
  restRemainingSec: number;
  startRest: (customSec?: number, exerciseName?: string) => Promise<void>;
  pauseRest: () => Promise<void>;
  resumeRest: () => Promise<void>;
  adjustRest: (deltaSec: number) => Promise<void>;
  resetRest: (autoStart?: boolean) => Promise<void>;
  skipRest: () => Promise<void>;
}

export type DayAssignmentSelection =
  | { kind: 'custom'; customWorkoutId: string }
  | { kind: 'app'; presetDayOfWeek: number }
  | { kind: 'rest' };

interface AppContextValue {
  isHydrated: boolean;
  profile: UserProfile | null;
  weeklyPlan: WeeklyPlan | null;
  presetWeeklyPlan: WeeklyPlan | null;
  customWorkouts: CustomWorkout[];
  history: WorkoutHistoryEntry[];
  weights: WeightEntry[];
  activeSession: ActiveWorkoutSession | null;
  settings: AppSettings;
  themeColors: ColorTokens;
  reduceMotionEnabled: boolean;
  notificationGranted: boolean;
  currentAppVersion: string;
  availableUpdate: AppUpdateInfo | null;
  updateModalVisible: boolean;
  isCheckingUpdate: boolean;

  // Actions
  playUiSound: (kind?: UiSoundKind, force?: boolean) => void;
  checkUpdates: (manual?: boolean) => Promise<UpdateCheckResult>;
  dismissUpdateModal: () => Promise<void>;
  openUpdateModal: () => void;
  completeOnboarding: (profileData: Omit<UserProfile, 'onboardingCompleted' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  updateProfileAndRegenerate: (
    profileData: Omit<UserProfile, 'onboardingCompleted' | 'createdAt' | 'updatedAt'>,
    discardInProgress?: boolean,
    preserveCustomDays?: boolean
  ) => Promise<void>;
  regenerateWeek: (preserveCustomDays?: boolean) => Promise<void>;
  saveCustomWorkout: (
    draft: { id?: string; name: string; exercises: PlannedExercise[] },
    options?: { assignToDayOfWeek?: number; replaceActiveIfMatching?: boolean }
  ) => Promise<CustomWorkout>;
  duplicateCustomWorkoutById: (id: string) => Promise<CustomWorkout | null>;
  deleteCustomWorkout: (id: string, discardActiveIfMatching?: boolean) => Promise<void>;
  assignDayWorkout: (
    dayOfWeek: number,
    selection: DayAssignmentSelection,
    discardActiveIfToday?: boolean
  ) => Promise<void>;
  restoreDefaultWeek: (discardActive?: boolean) => Promise<void>;
  startOrResumeWorkout: (
    dayPlan: DayPlan,
    dateKey?: string,
    forceReplace?: boolean,
    options?: { isAdHocCustom?: boolean }
  ) => Promise<void>;
  toggleSetCompleted: (exerciseIndex: number, setIndex: number) => void;
  setCurrentExerciseIndex: (index: number) => void;
  substituteExercise: (
    exerciseIndex: number,
    newExerciseId: string,
    scope: 'today' | 'week'
  ) => Promise<void>;
  finishWorkout: (effortRating?: 'facil' | 'moderado' | 'intenso') => Promise<WorkoutHistoryEntry | null>;
  discardActiveSession: () => Promise<void>;
  addWeightEntry: (weightKg: number, dateKey?: string) => Promise<void>;
  deleteWeightEntry: (id: string) => Promise<void>;
  updateSettings: (partial: Partial<AppSettings>) => Promise<void>;
  requestNotifications: () => Promise<boolean>;
  resetAllData: () => Promise<void>;
  skipRest: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);
const UiFeedbackContext = createContext<UiFeedbackContextValue | null>(null);
const RestTimerContext = createContext<RestTimerContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isHydrated, setIsHydrated] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [weeklyPlan, setWeeklyPlan] = useState<WeeklyPlan | null>(null);
  const [presetWeeklyPlan, setPresetWeeklyPlan] = useState<WeeklyPlan | null>(null);
  const [customWorkouts, setCustomWorkouts] = useState<CustomWorkout[]>([]);
  const [history, setHistory] = useState<WorkoutHistoryEntry[]>([]);
  const [weights, setWeights] = useState<WeightEntry[]>([]);
  const [activeSession, setActiveSession] = useState<ActiveWorkoutSession | null>(null);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [notificationGranted, setNotificationGranted] = useState(false);
  const [restTimer, setRestTimer] = useState<RestTimerState>(
    createIdleRestTimer(DEFAULT_SETTINGS.defaultRestSec)
  );
  const [restRemainingSec, setRestRemainingSec] = useState<number>(DEFAULT_SETTINGS.defaultRestSec);
  const [availableUpdate, setAvailableUpdate] = useState<AppUpdateInfo | null>(null);
  const [updateModalVisible, setUpdateModalVisible] = useState(false);
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
  const [reduceMotionEnabled, setReduceMotionEnabled] = useState(false);

  const currentAppVersion = Constants.expoConfig?.version ?? '1.0.0';
  const dismissedUpdateRef = useRef<string | null>(null);
  const updateCheckInFlightRef = useRef(false);
  const autoCheckedRef = useRef(false);

  const playerRef = useRef<AudioPlayer | null>(null);
  const uiClickPoolRef = useRef<AudioPlayer[]>([]);
  const uiClickCursorRef = useRef<number>(0);
  const setCheckPlayerRef = useRef<AudioPlayer | null>(null);
  const announcedTenSecRef = useRef<boolean>(false);
  const restTimerRef = useRef<RestTimerState>(restTimer);
  const settingsRef = useRef<AppSettings>(settings);

  useEffect(() => {
    restTimerRef.current = restTimer;
  }, [restTimer]);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  // Single centralized Reduce Motion listener for the entire app
  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mounted) setReduceMotionEnabled(enabled);
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotionEnabled);
    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);

  // Initialize singleton audio player pool with mixWithOthers so workout music never pauses
  // playsInSilentMode: true ensures Android media volume controls sound even when ringer is on Vibrate
  useEffect(() => {
    setAudioModeAsync({
      interruptionMode: 'mixWithOthers',
      playsInSilentMode: true,
      shouldRouteThroughEarpiece: false,
    }).catch(() => {});

    try {
      const restPlayer = createAudioPlayer(REST_DONE_SOUND, { downloadFirst: true });
      restPlayer.volume = 1;
      playerRef.current = restPlayer;

      // 2-slot pool for crisp rapid button clicks without overlap cutoffs
      const clickA = createAudioPlayer(UI_CLICK_SOUND, { downloadFirst: true });
      const clickB = createAudioPlayer(UI_CLICK_SOUND, { downloadFirst: true });
      clickA.volume = 1;
      clickB.volume = 1;
      uiClickPoolRef.current = [clickA, clickB];

      const checkPlayer = createAudioPlayer(SET_CHECK_SOUND, { downloadFirst: true });
      checkPlayer.volume = 1;
      setCheckPlayerRef.current = checkPlayer;
    } catch (error) {
      console.warn('[audio] Failed to initialize players:', error);
    }
    return () => {
      const allPlayers = [
        playerRef.current,
        ...uiClickPoolRef.current,
        setCheckPlayerRef.current,
      ];
      for (const p of allPlayers) {
        try {
          p?.release();
        } catch {
          // ignore cleanup error
        }
      }
      playerRef.current = null;
      uiClickPoolRef.current = [];
      setCheckPlayerRef.current = null;
    };
  }, []);

  const playUiSound = useCallback((kind: UiSoundKind = 'click', force: boolean = false) => {
    if (!force && !settingsRef.current.uiSoundsEnabled) return;
    let player: AudioPlayer | null = null;
    if (kind === 'check') {
      player = setCheckPlayerRef.current;
    } else if (uiClickPoolRef.current.length > 0) {
      const idx = uiClickCursorRef.current % uiClickPoolRef.current.length;
      uiClickCursorRef.current = idx + 1;
      player = uiClickPoolRef.current[idx];
    }
    if (!player) return;
    Promise.resolve(player.seekTo(0))
      .then(() => {
        player?.play();
      })
      .catch(() => {
        try {
          player?.play();
        } catch {
          // ignore playback error
        }
      });
  }, []);

  const triggerRestCompleteFeedback = useCallback(async () => {
    const currentSettings = settingsRef.current;
    if (currentSettings.soundEnabled && playerRef.current) {
      try {
        await playerRef.current.seekTo(0);
        playerRef.current.play();
      } catch (error) {
        console.warn('[audio] Failed to play alert sound:', error);
      }
    }
    if (currentSettings.hapticsEnabled) {
      try {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch {
        // ignore haptics error on unsupported devices
      }
    }
    AccessibilityInfo.announceForAccessibility('Descanso finalizado. Hora da próxima série.');
  }, []);

  // Hydrate persisted state on mount
  useEffect(() => {
    let mounted = true;
    (async () => {
      const [data, notifGranted] = await Promise.all([
        storage.loadAll(),
        getNotificationPermissionGranted(),
      ]);
      if (!mounted) return;

      setProfile(data.profile);
      setWeeklyPlan(data.weeklyPlan);
      const resolvedPreset = data.presetWeeklyPlan ?? data.weeklyPlan;
      setPresetWeeklyPlan(resolvedPreset);
      if (!data.presetWeeklyPlan && resolvedPreset) {
        storage.savePresetWeeklyPlan(resolvedPreset);
      }
      setCustomWorkouts(data.customWorkouts);
      setHistory(data.history);
      setWeights(data.weights);
      setActiveSession(data.activeSession);
      setSettings(data.settings);
      setNotificationGranted(notifGranted);
      dismissedUpdateRef.current = data.dismissedUpdateVersion;

      if (data.restTimer) {
        const rem = getRemainingSeconds(data.restTimer, Date.now());
        if (data.restTimer.status === 'running' && rem <= 0) {
          const finished = markRestTimerFinished(data.restTimer);
          setRestTimer(finished);
          setRestRemainingSec(0);
          storage.saveRestTimer(finished);
        } else {
          setRestTimer(data.restTimer);
          setRestRemainingSec(rem);
        }
      } else {
        const idle = createIdleRestTimer(data.settings.defaultRestSec);
        setRestTimer(idle);
        setRestRemainingSec(idle.defaultDurationSec);
      }

      setIsHydrated(true);
    })();

    return () => {
      mounted = false;
    };
  }, []);

  // Sync timer tick in foreground & immediately on AppState return from background
  const syncTimerNow = useCallback(async () => {
    const current = restTimerRef.current;
    if (current.status !== 'running') {
      setRestRemainingSec(getRemainingSeconds(current, Date.now()));
      return;
    }

    const remaining = getRemainingSeconds(current, Date.now());
    setRestRemainingSec(remaining);

    if (remaining === 10 && !announcedTenSecRef.current) {
      announcedTenSecRef.current = true;
      AccessibilityInfo.announceForAccessibility('10 segundos restantes.');
    }

    if (remaining <= 0) {
      announcedTenSecRef.current = false;
      const notifId = current.notificationId;
      const finished = markRestTimerFinished(current);
      setRestTimer(finished);
      setRestRemainingSec(0);
      await storage.saveRestTimer(finished);
      if (notifId) {
        await cancelScheduledNotification(notifId);
      }
      await triggerRestCompleteFeedback();
    }
  }, [triggerRestCompleteFeedback]);

  useEffect(() => {
    if (restTimer.status !== 'running') {
      return;
    }

    const interval = setInterval(() => {
      syncTimerNow();
    }, 250);

    return () => clearInterval(interval);
  }, [restTimer.status, restTimer.restEndAtMs, syncTimerNow]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if (nextState === 'active') {
        syncTimerNow();
        getNotificationPermissionGranted().then(setNotificationGranted);
      }
    });
    return () => sub.remove();
  }, [syncTimerNow]);

  const persistTimerAndNotify = useCallback(
    async (next: RestTimerState, scheduleNotif: boolean) => {
      if (restTimerRef.current.notificationId) {
        await cancelScheduledNotification(restTimerRef.current.notificationId);
      }
      let finalState = next;
      if (scheduleNotif && next.status === 'running' && next.restEndAtMs && settingsRef.current.notificationsEnabled) {
        const notifId = await scheduleRestNotification(next.restEndAtMs, next.exerciseName);
        finalState = { ...next, notificationId: notifId };
      }
      setRestTimer(finalState);
      setRestRemainingSec(getRemainingSeconds(finalState, Date.now()));
      await storage.saveRestTimer(finalState);
    },
    []
  );

  const startRest = useCallback(
    async (customSec?: number, exerciseName?: string) => {
      announcedTenSecRef.current = false;
      const baseDefault = settingsRef.current.defaultRestSec;
      const resolvedDuration = resolveStartRestDuration(
        restTimerRef.current,
        baseDefault,
        customSec
      );
      const next = startRestTimer(baseDefault, Date.now(), exerciseName, resolvedDuration);
      await persistTimerAndNotify(next, true);
      AccessibilityInfo.announceForAccessibility(
        `Descanso iniciado: ${resolvedDuration} segundos.`
      );
    },
    [persistTimerAndNotify]
  );

  const pauseRest = useCallback(async () => {
    const next = pauseRestTimer(restTimerRef.current, Date.now());
    await persistTimerAndNotify(next, false);
    const rem = getRemainingSeconds(next, Date.now());
    AccessibilityInfo.announceForAccessibility(`Descanso pausado em ${rem} segundos.`);
  }, [persistTimerAndNotify]);

  const resumeRest = useCallback(async () => {
    const next = resumeRestTimer(restTimerRef.current, Date.now());
    await persistTimerAndNotify(next, next.status === 'running');
    AccessibilityInfo.announceForAccessibility('Descanso retomado.');
  }, [persistTimerAndNotify]);

  const adjustRest = useCallback(
    async (deltaSec: number) => {
      const next = adjustRestTimer(restTimerRef.current, deltaSec, Date.now());
      if (next.status === 'finished') {
        await persistTimerAndNotify(next, false);
        await triggerRestCompleteFeedback();
        return;
      }
      await persistTimerAndNotify(next, next.status === 'running');
      const rem = getRemainingSeconds(next, Date.now());
      AccessibilityInfo.announceForAccessibility(`Tempo ajustado para ${formatMMSS(rem)}.`);
    },
    [persistTimerAndNotify, triggerRestCompleteFeedback]
  );

  const resetRest = useCallback(
    async (autoStart: boolean = false) => {
      announcedTenSecRef.current = false;
      const syncedState: RestTimerState = {
        ...restTimerRef.current,
        defaultDurationSec: settingsRef.current.defaultRestSec,
      };
      const next = resetRestTimer(syncedState, autoStart, Date.now());
      await persistTimerAndNotify(next, autoStart);
    },
    [persistTimerAndNotify]
  );

  const skipRest = useCallback(async () => {
    announcedTenSecRef.current = false;
    const next = createIdleRestTimer(settingsRef.current.defaultRestSec);
    await persistTimerAndNotify(next, false);
  }, [persistTimerAndNotify]);

  const completeOnboarding = useCallback(
    async (profileData: Omit<UserProfile, 'onboardingCompleted' | 'createdAt' | 'updatedAt'>) => {
      const nowIso = new Date().toISOString();
      const newProfile: UserProfile = {
        ...profileData,
        onboardingCompleted: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      const plan = generateWeeklyPlan(newProfile, 1, settingsRef.current.defaultRestSec);
      const initialWeight: WeightEntry = {
        id: `w-${Date.now()}`,
        dateKey: toLocalDateKey(),
        weightKg: newProfile.weightKg,
        recordedAt: nowIso,
      };

      setProfile(newProfile);
      setWeeklyPlan(plan);
      setPresetWeeklyPlan(plan);
      setWeights([initialWeight]);

      await Promise.all([
        storage.saveProfile(newProfile),
        storage.saveWeeklyPlan(plan),
        storage.savePresetWeeklyPlan(plan),
        storage.saveWeights([initialWeight]),
      ]);
    },
    []
  );

  const updateProfileAndRegenerate = useCallback(
    async (
      profileData: Omit<UserProfile, 'onboardingCompleted' | 'createdAt' | 'updatedAt'>,
      discardInProgress: boolean = false,
      preserveCustomDays: boolean = false
    ) => {
      const nowIso = new Date().toISOString();
      const updatedProfile: UserProfile = {
        ...profileData,
        onboardingCompleted: true,
        createdAt: profile?.createdAt ?? nowIso,
        updatedAt: nowIso,
      };
      const nextWeekNum = (weeklyPlan?.weekNumber ?? 0) + 1;
      const newPresetPlan = generateWeeklyPlan(
        updatedProfile,
        nextWeekNum,
        settingsRef.current.defaultRestSec
      );
      const nextWeeklyPlan = mergeRegeneratedWeek(
        newPresetPlan,
        weeklyPlan,
        preserveCustomDays
      );

      setProfile(updatedProfile);
      setPresetWeeklyPlan(newPresetPlan);
      setWeeklyPlan(nextWeeklyPlan);

      const writes: Promise<unknown>[] = [
        storage.saveProfile(updatedProfile),
        storage.savePresetWeeklyPlan(newPresetPlan),
        storage.saveWeeklyPlan(nextWeeklyPlan),
      ];
      if (discardInProgress) {
        setActiveSession(null);
        await skipRest();
        writes.push(storage.saveActiveSession(null));
      }
      await Promise.all(writes);
    },
    [profile, weeklyPlan, skipRest]
  );

  const regenerateWeek = useCallback(
    async (preserveCustomDays: boolean = false) => {
      if (!profile) return;
      const nextWeekNum = (weeklyPlan?.weekNumber ?? 0) + 1;
      const newPresetPlan = generateWeeklyPlan(
        profile,
        nextWeekNum,
        settingsRef.current.defaultRestSec
      );
      const nextWeeklyPlan = mergeRegeneratedWeek(
        newPresetPlan,
        weeklyPlan,
        preserveCustomDays
      );
      setPresetWeeklyPlan(newPresetPlan);
      setWeeklyPlan(nextWeeklyPlan);
      await Promise.all([
        storage.savePresetWeeklyPlan(newPresetPlan),
        storage.saveWeeklyPlan(nextWeeklyPlan),
      ]);
    },
    [profile, weeklyPlan]
  );

  const saveCustomWorkout = useCallback(
    async (
      draft: { id?: string; name: string; exercises: PlannedExercise[] },
      options?: { assignToDayOfWeek?: number; replaceActiveIfMatching?: boolean }
    ): Promise<CustomWorkout> => {
      const existing = draft.id
        ? customWorkouts.find((cw) => cw.id === draft.id)
        : undefined;
      const saved = existing
        ? updateCustomWorkout(existing, draft.name, draft.exercises)
        : createCustomWorkout(draft.name, draft.exercises);

      const nextCustomWorkouts = existing
        ? customWorkouts.map((cw) => (cw.id === saved.id ? saved : cw))
        : [saved, ...customWorkouts];

      let nextWeeklyPlan = weeklyPlan;
      if (nextWeeklyPlan) {
        nextWeeklyPlan = syncCustomWorkoutIntoWeeklyPlan(nextWeeklyPlan, saved);
        if (options?.assignToDayOfWeek !== undefined) {
          nextWeeklyPlan = applyDayAssignment(
            nextWeeklyPlan,
            options.assignToDayOfWeek,
            buildDayPlanFromCustomWorkout(options.assignToDayOfWeek, saved)
          );
        }
      }

      setCustomWorkouts(nextCustomWorkouts);
      const writes: Promise<unknown>[] = [storage.saveCustomWorkouts(nextCustomWorkouts)];

      if (nextWeeklyPlan && nextWeeklyPlan !== weeklyPlan) {
        setWeeklyPlan(nextWeeklyPlan);
        writes.push(storage.saveWeeklyPlan(nextWeeklyPlan));
      }

      if (
        options?.replaceActiveIfMatching &&
        activeSession &&
        activeSession.dateKey === toLocalDateKey() &&
        (activeSession.sourceCustomWorkoutId === saved.id ||
          (options.assignToDayOfWeek !== undefined &&
            options.assignToDayOfWeek === new Date().getDay()))
      ) {
        setActiveSession(null);
        await skipRest();
        writes.push(storage.saveActiveSession(null));
      }

      await Promise.all(writes);
      return saved;
    },
    [customWorkouts, weeklyPlan, activeSession, skipRest]
  );

  const duplicateCustomWorkoutById = useCallback(
    async (id: string): Promise<CustomWorkout | null> => {
      const source = customWorkouts.find((cw) => cw.id === id);
      if (!source) return null;
      const copy = duplicateCustomWorkout(source, customWorkouts);
      const nextList = [copy, ...customWorkouts];
      setCustomWorkouts(nextList);
      await storage.saveCustomWorkouts(nextList);
      return copy;
    },
    [customWorkouts]
  );

  const deleteCustomWorkout = useCallback(
    async (id: string, discardActiveIfMatching: boolean = false) => {
      const nextList = customWorkouts.filter((cw) => cw.id !== id);
      setCustomWorkouts(nextList);

      const writes: Promise<unknown>[] = [storage.saveCustomWorkouts(nextList)];

      if (weeklyPlan) {
        const nextWeekly = removeCustomWorkoutFromWeeklyPlan(
          weeklyPlan,
          id,
          presetWeeklyPlan
        );
        if (nextWeekly !== weeklyPlan) {
          setWeeklyPlan(nextWeekly);
          writes.push(storage.saveWeeklyPlan(nextWeekly));
        }
      }

      if (
        discardActiveIfMatching &&
        activeSession &&
        activeSession.sourceCustomWorkoutId === id
      ) {
        setActiveSession(null);
        await skipRest();
        writes.push(storage.saveActiveSession(null));
      }

      await Promise.all(writes);
    },
    [customWorkouts, weeklyPlan, presetWeeklyPlan, activeSession, skipRest]
  );

  const assignDayWorkout = useCallback(
    async (
      dayOfWeek: number,
      selection: DayAssignmentSelection,
      discardActiveIfToday: boolean = false
    ) => {
      if (!weeklyPlan) return;

      let nextDay: DayPlan | null = null;
      if (selection.kind === 'rest') {
        nextDay = buildRestDayPlan(dayOfWeek);
      } else if (selection.kind === 'custom') {
        const cw = customWorkouts.find((item) => item.id === selection.customWorkoutId);
        if (!cw) return;
        nextDay = buildDayPlanFromCustomWorkout(dayOfWeek, cw);
      } else if (selection.kind === 'app') {
        const basePlan =
          presetWeeklyPlan ??
          (profile
            ? generateWeeklyPlan(
                profile,
                weeklyPlan.weekNumber,
                settingsRef.current.defaultRestSec
              )
            : null);
        const presetDay = basePlan?.days.find(
          (d) => d.dayOfWeek === selection.presetDayOfWeek
        );
        if (!presetDay) return;
        nextDay = buildDayPlanFromAppPreset(dayOfWeek, presetDay);
      }

      if (!nextDay) return;
      const nextWeekly = applyDayAssignment(weeklyPlan, dayOfWeek, nextDay);
      setWeeklyPlan(nextWeekly);

      const writes: Promise<unknown>[] = [storage.saveWeeklyPlan(nextWeekly)];

      if (discardActiveIfToday && activeSession && activeSession.dateKey === toLocalDateKey()) {
        setActiveSession(null);
        await skipRest();
        writes.push(storage.saveActiveSession(null));
      }

      await Promise.all(writes);
    },
    [weeklyPlan, customWorkouts, presetWeeklyPlan, profile, activeSession, skipRest]
  );

  const restoreDefaultWeek = useCallback(
    async (discardActive: boolean = false) => {
      const restored =
        presetWeeklyPlan ??
        (profile
          ? generateWeeklyPlan(
              profile,
              weeklyPlan?.weekNumber ?? 1,
              settingsRef.current.defaultRestSec
            )
          : null);
      if (!restored) return;

      setWeeklyPlan(restored);
      setPresetWeeklyPlan(restored);

      const writes: Promise<unknown>[] = [
        storage.saveWeeklyPlan(restored),
        storage.savePresetWeeklyPlan(restored),
      ];

      if (discardActive && activeSession) {
        setActiveSession(null);
        await skipRest();
        writes.push(storage.saveActiveSession(null));
      }

      await Promise.all(writes);
    },
    [presetWeeklyPlan, profile, weeklyPlan, activeSession, skipRest]
  );

  const startOrResumeWorkout = useCallback(
    async (
      dayPlan: DayPlan,
      dateKey: string = toLocalDateKey(),
      forceReplace: boolean = false,
      options?: { isAdHocCustom?: boolean }
    ) => {
      const isAdHoc = Boolean(options?.isAdHocCustom);
      if (!forceReplace && activeSession && activeSession.dateKey === dateKey) {
        const sameSession = isAdHoc
          ? Boolean(activeSession.isAdHocCustom) &&
            activeSession.sourceCustomWorkoutId === dayPlan.customWorkoutId
          : !activeSession.isAdHocCustom &&
            activeSession.dayOfWeek === dayPlan.dayOfWeek &&
            activeSession.sourceCustomWorkoutId === dayPlan.customWorkoutId;
        if (sameSession) {
          return;
        }
      }
      if (activeSession && activeSession.dateKey === dateKey) {
        await skipRest();
      }
      const session: ActiveWorkoutSession = {
        dateKey,
        dayOfWeek: dayPlan.dayOfWeek,
        title: dayPlan.title,
        muscleGroups: dayPlan.muscleGroups,
        startedAtMs: Date.now(),
        currentExerciseIndex: 0,
        exercises: dayPlan.exercises,
        completedSetsByExercise: {},
        sourceCustomWorkoutId: dayPlan.customWorkoutId,
        isAdHocCustom: isAdHoc,
      };
      setActiveSession(session);
      await storage.saveActiveSession(session);
    },
    [activeSession, skipRest]
  );

  const toggleSetCompleted = useCallback((exerciseIndex: number, setIndex: number) => {
    setActiveSession((prev) => {
      if (!prev) return prev;
      const currentSets = prev.completedSetsByExercise[exerciseIndex] ?? [];
      const exists = currentSets.includes(setIndex);
      const nextSets = exists
        ? currentSets.filter((s) => s !== setIndex)
        : [...currentSets, setIndex].sort((a, b) => a - b);

      const updated: ActiveWorkoutSession = {
        ...prev,
        completedSetsByExercise: {
          ...prev.completedSetsByExercise,
          [exerciseIndex]: nextSets,
        },
      };
      storage.saveActiveSession(updated);
      return updated;
    });
  }, []);

  const setCurrentExerciseIndex = useCallback((index: number) => {
    setActiveSession((prev) => {
      if (!prev) return prev;
      const bounded = Math.max(0, Math.min(index, prev.exercises.length - 1));
      const updated = { ...prev, currentExerciseIndex: bounded };
      storage.saveActiveSession(updated);
      return updated;
    });
  }, []);

  const substituteExercise = useCallback(
    async (exerciseIndex: number, newExerciseId: string, scope: 'today' | 'week') => {
      const newEx = getExerciseById(newExerciseId);
      if (!newEx) return;

      if (activeSession) {
        const updatedExercises = activeSession.exercises.map((item, idx) => {
          if (idx !== exerciseIndex) return item;
          return {
            ...item,
            exerciseId: newEx.id,
            isTimeBased: newEx.isTimeBased,
            reps: newEx.isTimeBased ? 1 : newEx.defaultReps,
            durationSec: newEx.defaultDurationSec,
            replacedFromId: item.exerciseId,
          };
        });
        const updatedSession: ActiveWorkoutSession = {
          ...activeSession,
          exercises: updatedExercises,
          completedSetsByExercise: {
            ...activeSession.completedSetsByExercise,
            [exerciseIndex]: [],
          },
        };
        setActiveSession(updatedSession);
        await storage.saveActiveSession(updatedSession);
      }

      if (
        scope === 'week' &&
        weeklyPlan &&
        activeSession &&
        !activeSession.isAdHocCustom &&
        !activeSession.sourceCustomWorkoutId
      ) {
        const updatedDays = weeklyPlan.days.map((day) => {
          if (day.dayOfWeek !== activeSession.dayOfWeek) return day;
          const nextExercises = day.exercises.map((item, idx) => {
            if (idx !== exerciseIndex) return item;
            return {
              ...item,
              exerciseId: newEx.id,
              isTimeBased: newEx.isTimeBased,
              reps: newEx.isTimeBased ? 1 : newEx.defaultReps,
              durationSec: newEx.defaultDurationSec,
              replacedFromId: item.exerciseId,
            };
          });
          return {
            ...day,
            exercises: nextExercises,
            estimatedMinutes: recalculateDayEstimatedMinutes(nextExercises),
          };
        });
        const nextPlan: WeeklyPlan = { ...weeklyPlan, days: updatedDays };
        setWeeklyPlan(nextPlan);
        await storage.saveWeeklyPlan(nextPlan);
      }
    },
    [activeSession, weeklyPlan]
  );

  const finishWorkout = useCallback(
    async (effortRating?: 'facil' | 'moderado' | 'intenso'): Promise<WorkoutHistoryEntry | null> => {
      if (!activeSession) return null;

      const durationSec = Math.max(1, Math.round((Date.now() - activeSession.startedAtMs) / 1000));
      let totalSets = 0;
      let completedSets = 0;

      const snapshots: ExerciseExecutionSnapshot[] = activeSession.exercises.map((planned, idx) => {
        const ex = getExerciseById(planned.exerciseId);
        const doneIndices = activeSession.completedSetsByExercise[idx] ?? [];
        totalSets += planned.sets;
        completedSets += doneIndices.length;
        return {
          exerciseId: planned.exerciseId,
          exerciseName: ex?.name ?? planned.exerciseId,
          primaryMuscle: ex?.primaryMuscle ?? 'Condicionamento',
          setsTotal: planned.sets,
          setsCompleted: doneIndices.length,
          reps: planned.reps,
          durationSec: planned.durationSec,
          isTimeBased: planned.isTimeBased,
          completedSetIndices: doneIndices,
        };
      });

      const entry: WorkoutHistoryEntry = {
        id: `wh-${Date.now()}`,
        dateKey: activeSession.dateKey,
        dayOfWeek: activeSession.dayOfWeek,
        title: activeSession.title,
        muscleGroups: activeSession.muscleGroups,
        durationSec,
        status: completedSets >= totalSets ? 'completed' : 'partial',
        effortRating,
        exercises: snapshots,
        completedAt: new Date().toISOString(),
      };

      // Replace if same dateKey already exists, otherwise prepend
      const filteredHistory = history.filter((h) => h.dateKey !== entry.dateKey);
      const nextHistory = [entry, ...filteredHistory];

      setHistory(nextHistory);
      setActiveSession(null);
      await skipRest();
      await Promise.all([
        storage.saveHistory(nextHistory),
        storage.saveActiveSession(null),
      ]);

      return entry;
    },
    [activeSession, history, skipRest]
  );

  const discardActiveSession = useCallback(async () => {
    setActiveSession(null);
    await skipRest();
    await storage.saveActiveSession(null);
  }, [skipRest]);

  const addWeightEntry = useCallback(
    async (weightKg: number, dateKey: string = toLocalDateKey()) => {
      const entry: WeightEntry = {
        id: `w-${Date.now()}`,
        dateKey,
        weightKg: Number(weightKg.toFixed(1)),
        recordedAt: new Date().toISOString(),
      };
      const nextWeights = [...weights, entry].sort((a, b) => a.dateKey.localeCompare(b.dateKey));
      setWeights(nextWeights);
      await storage.saveWeights(nextWeights);

      if (profile) {
        const updatedProfile = {
          ...profile,
          weightKg: entry.weightKg,
          updatedAt: new Date().toISOString(),
        };
        setProfile(updatedProfile);
        await storage.saveProfile(updatedProfile);
      }
    },
    [weights, profile]
  );

  const deleteWeightEntry = useCallback(
    async (id: string) => {
      const nextWeights = weights.filter((w) => w.id !== id);
      setWeights(nextWeights);
      await storage.saveWeights(nextWeights);
    },
    [weights]
  );

  const updateSettings = useCallback(
    async (partial: Partial<AppSettings>) => {
      const next = { ...settingsRef.current, ...partial };
      setSettings(next);
      await storage.saveSettings(next);

      if (partial.defaultRestSec !== undefined) {
        const currentTimer = restTimerRef.current;
        if (currentTimer.status === 'idle' || currentTimer.status === 'finished') {
          const idle = createIdleRestTimer(partial.defaultRestSec);
          setRestTimer(idle);
          setRestRemainingSec(idle.targetDurationSec);
          await storage.saveRestTimer(idle);
        } else {
          const updatedTimer: RestTimerState = {
            ...currentTimer,
            defaultDurationSec: Math.max(10, Math.round(partial.defaultRestSec)),
          };
          setRestTimer(updatedTimer);
          await storage.saveRestTimer(updatedTimer);
        }
      }
    },
    []
  );

  const requestNotifications = useCallback(async () => {
    const granted = await requestNotificationPermission();
    setNotificationGranted(granted);
    return granted;
  }, []);

  const resetAllData = useCallback(async () => {
    await skipRest();
    await storage.clearAll();
    setProfile(null);
    setWeeklyPlan(null);
    setPresetWeeklyPlan(null);
    setCustomWorkouts([]);
    setHistory([]);
    setWeights([]);
    setActiveSession(null);
    setSettings(DEFAULT_SETTINGS);
  }, [skipRest]);

  const checkUpdates = useCallback(
    async (manual: boolean = false): Promise<UpdateCheckResult> => {
      if (updateCheckInFlightRef.current) {
        return { status: 'up-to-date', currentVersion: currentAppVersion };
      }
      updateCheckInFlightRef.current = true;
      setIsCheckingUpdate(true);
      try {
        const result = await checkForAppUpdate(currentAppVersion);
        if (result.status === 'update-available') {
          setAvailableUpdate(result.update);
          const alreadyDismissed =
            dismissedUpdateRef.current === result.update.latestVersion;
          if (manual || !alreadyDismissed) {
            setUpdateModalVisible(true);
          }
        } else if (result.status === 'up-to-date') {
          setAvailableUpdate(null);
        }
        return result;
      } finally {
        updateCheckInFlightRef.current = false;
        setIsCheckingUpdate(false);
      }
    },
    [currentAppVersion]
  );

  const dismissUpdateModal = useCallback(async () => {
    setUpdateModalVisible(false);
    if (availableUpdate) {
      dismissedUpdateRef.current = availableUpdate.latestVersion;
      await storage.saveDismissedUpdateVersion(availableUpdate.latestVersion);
    }
  }, [availableUpdate]);

  const openUpdateModal = useCallback(() => {
    if (availableUpdate) {
      setUpdateModalVisible(true);
    }
  }, [availableUpdate]);

  // Run one silent background check per app session after hydration
  useEffect(() => {
    if (!isHydrated || autoCheckedRef.current) return;
    autoCheckedRef.current = true;
    checkUpdates(false);
  }, [isHydrated, checkUpdates]);

  const themeColors = useMemo(() => colors[settings.theme], [settings.theme]);

  const uiFeedbackValue = useMemo<UiFeedbackContextValue>(
    () => ({
      themeColors,
      theme: settings.theme,
      hapticsEnabled: settings.hapticsEnabled,
      uiSoundsEnabled: settings.uiSoundsEnabled,
      reduceMotionEnabled,
      playUiSound,
    }),
    [
      themeColors,
      settings.theme,
      settings.hapticsEnabled,
      settings.uiSoundsEnabled,
      reduceMotionEnabled,
      playUiSound,
    ]
  );

  const restTimerValue = useMemo<RestTimerContextValue>(
    () => ({
      restTimer,
      restRemainingSec,
      startRest,
      pauseRest,
      resumeRest,
      adjustRest,
      resetRest,
      skipRest,
    }),
    [
      restTimer,
      restRemainingSec,
      startRest,
      pauseRest,
      resumeRest,
      adjustRest,
      resetRest,
      skipRest,
    ]
  );

  const value = useMemo<AppContextValue>(
    () => ({
      isHydrated,
      profile,
      weeklyPlan,
      presetWeeklyPlan,
      customWorkouts,
      history,
      weights,
      activeSession,
      settings,
      themeColors,
      reduceMotionEnabled,
      notificationGranted,
      currentAppVersion,
      availableUpdate,
      updateModalVisible,
      isCheckingUpdate,
      playUiSound,
      checkUpdates,
      dismissUpdateModal,
      openUpdateModal,
      completeOnboarding,
      updateProfileAndRegenerate,
      regenerateWeek,
      saveCustomWorkout,
      duplicateCustomWorkoutById,
      deleteCustomWorkout,
      assignDayWorkout,
      restoreDefaultWeek,
      startOrResumeWorkout,
      toggleSetCompleted,
      setCurrentExerciseIndex,
      substituteExercise,
      finishWorkout,
      discardActiveSession,
      addWeightEntry,
      deleteWeightEntry,
      updateSettings,
      requestNotifications,
      resetAllData,
      skipRest,
    }),
    [
      isHydrated,
      profile,
      weeklyPlan,
      presetWeeklyPlan,
      customWorkouts,
      history,
      weights,
      activeSession,
      settings,
      themeColors,
      reduceMotionEnabled,
      notificationGranted,
      currentAppVersion,
      availableUpdate,
      updateModalVisible,
      isCheckingUpdate,
      playUiSound,
      checkUpdates,
      dismissUpdateModal,
      openUpdateModal,
      completeOnboarding,
      updateProfileAndRegenerate,
      regenerateWeek,
      saveCustomWorkout,
      duplicateCustomWorkoutById,
      deleteCustomWorkout,
      assignDayWorkout,
      restoreDefaultWeek,
      startOrResumeWorkout,
      toggleSetCompleted,
      setCurrentExerciseIndex,
      substituteExercise,
      finishWorkout,
      discardActiveSession,
      addWeightEntry,
      deleteWeightEntry,
      updateSettings,
      requestNotifications,
      resetAllData,
      skipRest,
    ]
  );

  return (
    <UiFeedbackContext.Provider value={uiFeedbackValue}>
      <AppContext.Provider value={value}>
        <RestTimerContext.Provider value={restTimerValue}>
          {children}
        </RestTimerContext.Provider>
      </AppContext.Provider>
    </UiFeedbackContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}

export function useUiFeedback(): UiFeedbackContextValue {
  const ctx = useContext(UiFeedbackContext);
  if (!ctx) {
    throw new Error('useUiFeedback must be used inside AppProvider');
  }
  return ctx;
}

export function useRestTimer(): RestTimerContextValue {
  const ctx = useContext(RestTimerContext);
  if (!ctx) {
    throw new Error('useRestTimer must be used inside AppProvider');
  }
  return ctx;
}
