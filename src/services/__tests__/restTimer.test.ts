import {
  adjustRestTimer,
  createIdleRestTimer,
  formatMMSS,
  getRemainingSeconds,
  pauseRestTimer,
  resetRestTimer,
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
});
