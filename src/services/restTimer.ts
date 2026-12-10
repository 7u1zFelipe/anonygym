import { RestTimerState } from '../types';

export function createIdleRestTimer(defaultDurationSec: number = 60): RestTimerState {
  const safeDefault = Math.max(10, Math.round(defaultDurationSec));
  return {
    status: 'idle',
    defaultDurationSec: safeDefault,
    targetDurationSec: safeDefault,
    restEndAtMs: null,
    pausedRemainingSec: null,
    notificationId: null,
  };
}

export function startRestTimer(
  defaultDurationSec: number,
  nowMs: number = Date.now(),
  exerciseName?: string,
  customDurationSec?: number
): RestTimerState {
  const duration = Math.max(5, Math.round(customDurationSec ?? defaultDurationSec));
  return {
    status: 'running',
    defaultDurationSec: Math.max(10, Math.round(defaultDurationSec)),
    targetDurationSec: duration,
    restEndAtMs: nowMs + duration * 1000,
    pausedRemainingSec: null,
    notificationId: null,
    exerciseName,
  };
}

export function resolveStartRestDuration(
  currentState: RestTimerState,
  configuredDefaultSec: number,
  customDurationSec?: number
): number {
  if (typeof customDurationSec === 'number' && Number.isFinite(customDurationSec)) {
    return Math.max(5, Math.round(customDurationSec));
  }
  if (currentState.status === 'idle') {
    const idleTarget =
      Number.isFinite(currentState.targetDurationSec) && currentState.targetDurationSec > 0
        ? currentState.targetDurationSec
        : configuredDefaultSec;
    return Math.max(5, Math.round(idleTarget));
  }
  return Math.max(5, Math.round(configuredDefaultSec));
}

export function getRemainingSeconds(
  state: RestTimerState,
  nowMs: number = Date.now()
): number {
  if (state.status === 'idle') {
    return Math.max(0, state.targetDurationSec || state.defaultDurationSec);
  }
  if (state.status === 'finished') {
    return 0;
  }
  if (state.status === 'paused') {
    return Math.max(0, state.pausedRemainingSec ?? 0);
  }
  if (state.restEndAtMs === null) {
    return 0;
  }
  return Math.max(0, Math.ceil((state.restEndAtMs - nowMs) / 1000));
}

export function pauseRestTimer(
  state: RestTimerState,
  nowMs: number = Date.now()
): RestTimerState {
  if (state.status !== 'running') return state;
  const remaining = getRemainingSeconds(state, nowMs);
  if (remaining <= 0) {
    return {
      ...state,
      status: 'finished',
      restEndAtMs: null,
      pausedRemainingSec: 0,
    };
  }
  return {
    ...state,
    status: 'paused',
    restEndAtMs: null,
    pausedRemainingSec: remaining,
    notificationId: null,
  };
}

export function resumeRestTimer(
  state: RestTimerState,
  nowMs: number = Date.now()
): RestTimerState {
  if (state.status !== 'paused') return state;
  const remaining = Math.max(0, state.pausedRemainingSec ?? 0);
  if (remaining <= 0) {
    return {
      ...state,
      status: 'finished',
      restEndAtMs: null,
      pausedRemainingSec: 0,
    };
  }
  return {
    ...state,
    status: 'running',
    restEndAtMs: nowMs + remaining * 1000,
    pausedRemainingSec: null,
  };
}

export function adjustRestTimer(
  state: RestTimerState,
  deltaSec: number,
  nowMs: number = Date.now()
): RestTimerState {
  if (state.status === 'idle') {
    const base = state.targetDurationSec || state.defaultDurationSec;
    const nextTarget = Math.max(5, base + deltaSec);
    return {
      ...state,
      targetDurationSec: nextTarget,
    };
  }

  if (state.status === 'finished' && deltaSec > 0) {
    const nextTarget = Math.max(5, state.defaultDurationSec + deltaSec);
    return {
      ...createIdleRestTimer(state.defaultDurationSec),
      targetDurationSec: nextTarget,
      exerciseName: state.exerciseName,
    };
  }

  if (state.status === 'paused') {
    const current = state.pausedRemainingSec ?? 0;
    const next = Math.max(0, current + deltaSec);
    if (next <= 0) {
      return {
        ...state,
        status: 'finished',
        restEndAtMs: null,
        pausedRemainingSec: 0,
        notificationId: null,
      };
    }
    return {
      ...state,
      pausedRemainingSec: next,
      targetDurationSec: Math.max(state.targetDurationSec, next),
    };
  }

  if (state.status === 'running' && state.restEndAtMs !== null) {
    const nextEndAt = state.restEndAtMs + deltaSec * 1000;
    const remaining = Math.max(0, Math.ceil((nextEndAt - nowMs) / 1000));
    if (remaining <= 0) {
      return {
        ...state,
        status: 'finished',
        restEndAtMs: null,
        pausedRemainingSec: 0,
        notificationId: null,
      };
    }
    return {
      ...state,
      restEndAtMs: nextEndAt,
      targetDurationSec: Math.max(state.targetDurationSec, remaining),
    };
  }

  return state;
}

export function resetRestTimer(
  state: RestTimerState,
  autoStart: boolean = false,
  nowMs: number = Date.now()
): RestTimerState {
  if (autoStart) {
    return startRestTimer(state.defaultDurationSec, nowMs, state.exerciseName);
  }
  return {
    ...createIdleRestTimer(state.defaultDurationSec),
    exerciseName: state.exerciseName,
  };
}

export function markRestTimerFinished(state: RestTimerState): RestTimerState {
  return {
    ...state,
    status: 'finished',
    restEndAtMs: null,
    pausedRemainingSec: 0,
    notificationId: null,
  };
}

export function formatMMSS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
