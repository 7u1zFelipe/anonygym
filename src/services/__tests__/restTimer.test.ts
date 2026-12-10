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
} from '../restTimer';

describe('restTimer (timestamp-based)', () => {
  it('computes remaining seconds accurately from timestamp after background elapsed time', () => {
    const t0 = 1_700_000_000_000;
    const state = startRestTimer(60, t0, 'Flexão de braço');

    expect(getRemainingSeconds(state, t0)).toBe(60);
    expect(getRemainingSeconds(state, t0 + 25_000)).toBe(35);
    expect(getRemainingSeconds(state, t0 + 70_000)).toBe(0);
  });

  it('handles +15s and -15s adjustments and clamps at 0 without negative values', () => {
    const t0 = 1_700_000_000_000;
    let state = startRestTimer(60, t0);

    state = adjustRestTimer(state, 15, t0);
    expect(getRemainingSeconds(state, t0)).toBe(75);

    // Advance 65s so 10s remain, then subtract 15s -> clamps to 0 and finishes
    const t1 = t0 + 65_000;
    state = adjustRestTimer(state, -15, t1);
    expect(state.status).toBe('finished');
    expect(getRemainingSeconds(state, t1)).toBe(0);
  });

  it('preserves remaining time across pause, resume, and reset', () => {
    const t0 = 1_700_000_000_000;
    let state = startRestTimer(60, t0);

    state = pauseRestTimer(state, t0 + 20_000);
    expect(state.status).toBe('paused');
    expect(getRemainingSeconds(state, t0 + 50_000)).toBe(40);

    state = resumeRestTimer(state, t0 + 50_000);
    expect(state.status).toBe('running');
    expect(getRemainingSeconds(state, t0 + 60_000)).toBe(30);

    state = resetRestTimer(state, false, t0 + 60_000);
    expect(state.status).toBe('idle');
    expect(getRemainingSeconds(state, t0 + 60_000)).toBe(60);
  });

  it('formats MM:SS properly', () => {
    expect(formatMMSS(60)).toBe('01:00');
    expect(formatMMSS(59)).toBe('00:59');
    expect(formatMMSS(0)).toBe('00:00');
    expect(formatMMSS(-5)).toBe('00:00');
  });

  it('initializes idle state with safe minimum duration', () => {
    const idle = createIdleRestTimer(60);
    expect(idle.status).toBe('idle');
    expect(idle.defaultDurationSec).toBe(60);
  });

  it('starts with exact pre-selected duration after idle +15s/-15s adjustments (e.g. 01:30)', () => {
    const t0 = 1_700_000_000_000;
    let state = createIdleRestTimer(60);

    // User bumps idle timer twice (+15s +15s = 90s / 01:30) before pressing Play
    state = adjustRestTimer(state, 15, t0);
    state = adjustRestTimer(state, 15, t0);
    expect(getRemainingSeconds(state, t0)).toBe(90);
    expect(state.defaultDurationSec).toBe(60); // configured profile default stays intact

    // Pressing Play resolves to 90s instead of clamping or resetting to 45s/60s
    const startDuration = resolveStartRestDuration(state, 60);
    expect(startDuration).toBe(90);

    const running = startRestTimer(60, t0, 'Agachamento', startDuration);
    expect(getRemainingSeconds(running, t0)).toBe(90);
    expect(running.targetDurationSec).toBe(90);

    // Resetting returns to configured profile default (60s)
    const afterReset = resetRestTimer(running, false, t0 + 10_000);
    expect(afterReset.status).toBe('idle');
    expect(getRemainingSeconds(afterReset, t0 + 10_000)).toBe(60);
  });

  it('respects user configured default (e.g. 90s) when starting from idle or finished', () => {
    const t0 = 1_700_000_000_000;
    const idle90 = createIdleRestTimer(90);
    expect(resolveStartRestDuration(idle90, 90)).toBe(90);

    const running = startRestTimer(90, t0);
    const finished = markRestTimerFinished(running);
    expect(resolveStartRestDuration(finished, 90)).toBe(90);

    // Explicit custom duration still works when tapped intentionally
    expect(resolveStartRestDuration(idle90, 90, 45)).toBe(45);
  });
});
