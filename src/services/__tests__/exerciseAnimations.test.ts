import { EXERCISES } from '../../data/exercises';
import {
  getExerciseAnimation,
  hasExerciseAnimation,
  JointPose,
  Point,
  sampleExercisePose,
} from '../exerciseAnimations';

const SAMPLE_TS = [0, 0.1, 0.2, 0.25, 0.4, 0.5, 0.6, 0.75, 0.9, 1];
const ISOMETRIC_IDS = new Set(['prancha', 'prancha-lateral', 'agachamento-isometrico']);

const JOINT_KEYS: (keyof Omit<JointPose, 'musclePulse'>)[] = [
  'head',
  'shoulderL',
  'shoulderR',
  'hipL',
  'hipR',
  'elbowL',
  'wristL',
  'elbowR',
  'wristR',
  'kneeL',
  'ankleL',
  'kneeR',
  'ankleR',
];

function dist(a: Point, b: Point): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function maxPoseDiff(a: JointPose, b: JointPose): number {
  let maxD = 0;
  for (const k of JOINT_KEYS) {
    const d = dist(a[k], b[k]);
    if (d > maxD) maxD = d;
  }
  return maxD;
}

describe('exerciseAnimations (biomechanical validation for all 41 exercises)', () => {
  it('covers 100% of all 41 registered exercises with unique, explicit animation keys', () => {
    expect(EXERCISES).toHaveLength(41);

    const keys = new Set<string>();
    for (const ex of EXERCISES) {
      expect(hasExerciseAnimation(ex.illustrationKey)).toBe(true);
      keys.add(ex.illustrationKey);
    }
    // Every single exercise has its own dedicated animation key (zero collisions)
    expect(keys.size).toBe(EXERCISES.length);
  });

  it('has valid durations, strictly increasing keyframes 0..1, and clean PT-BR captions', () => {
    for (const ex of EXERCISES) {
      const spec = getExerciseAnimation(ex.illustrationKey);
      expect(Number.isFinite(spec.durationMs)).toBe(true);
      expect(spec.durationMs).toBeGreaterThanOrEqual(800);
      expect(spec.durationMs).toBeLessThanOrEqual(6000);

      expect(spec.keyframes.length).toBeGreaterThanOrEqual(2);
      expect(spec.keyframes[0].t).toBe(0);
      expect(spec.keyframes[spec.keyframes.length - 1].t).toBe(1);
      for (let i = 1; i < spec.keyframes.length; i++) {
        expect(spec.keyframes[i].t).toBeGreaterThan(spec.keyframes[i - 1].t);
      }

      expect(spec.caption.trim().length).toBeGreaterThanOrEqual(10);
      expect(spec.caption).not.toContain('→');
    }
  });

  it('keeps all joint coordinates finite and strictly inside viewBox 200x120 safe bounds', () => {
    for (const ex of EXERCISES) {
      for (const t of SAMPLE_TS) {
        const pose = sampleExercisePose(ex.illustrationKey, t);
        for (const joint of JOINT_KEYS) {
          const [x, y] = pose[joint];
          expect(Number.isFinite(x)).toBe(true);
          expect(Number.isFinite(y)).toBe(true);
          expect(x).toBeGreaterThanOrEqual(4);
          expect(x).toBeLessThanOrEqual(196);
          expect(y).toBeGreaterThanOrEqual(4);
          expect(y).toBeLessThanOrEqual(116);
        }
        expect(pose.musclePulse).toBeGreaterThanOrEqual(0);
        expect(pose.musclePulse).toBeLessThanOrEqual(1);
      }
    }
  });

  it('maintains seamless loop continuity (pose(0) matches pose(1) within 0.5px)', () => {
    for (const ex of EXERCISES) {
      const p0 = sampleExercisePose(ex.illustrationKey, 0);
      const p1 = sampleExercisePose(ex.illustrationKey, 1);
      expect(maxPoseDiff(p0, p1)).toBeLessThanOrEqual(0.5);
    }
  });

  it('distinguishes dynamic exercises (> 8px movement) from isometric holds (<= 6px)', () => {
    for (const ex of EXERCISES) {
      const spec = getExerciseAnimation(ex.illustrationKey);
      const isIso = ISOMETRIC_IDS.has(ex.id);
      expect(spec.isIsometric).toBe(isIso);

      const base = sampleExercisePose(ex.illustrationKey, 0);
      let maxDisplacement = 0;
      for (const t of SAMPLE_TS) {
        const d = maxPoseDiff(base, sampleExercisePose(ex.illustrationKey, t));
        if (d > maxDisplacement) maxDisplacement = d;
      }

      if (isIso) {
        expect(maxDisplacement).toBeLessThanOrEqual(6);
      } else {
        expect(maxDisplacement).toBeGreaterThan(8);
      }
    }
  });

  it('preserves anatomical limb integrity (no collapsed segments < 4px at any t)', () => {
    const violations: string[] = [];
    for (const ex of EXERCISES) {
      for (const t of SAMPLE_TS) {
        const p = sampleExercisePose(ex.illustrationKey, t);
        if (dist(p.shoulderL, p.hipL) < 12) violations.push(`${ex.id}@${t}: torso=${dist(p.shoulderL, p.hipL).toFixed(1)}`);
        if (dist(p.shoulderL, p.elbowL) < 4) violations.push(`${ex.id}@${t}: upperArm=${dist(p.shoulderL, p.elbowL).toFixed(1)}`);
        if (dist(p.elbowL, p.wristL) < 4) violations.push(`${ex.id}@${t}: forearm=${dist(p.elbowL, p.wristL).toFixed(1)}`);
        if (dist(p.hipL, p.kneeL) < 4) violations.push(`${ex.id}@${t}: thigh=${dist(p.hipL, p.kneeL).toFixed(1)}`);
        if (dist(p.kneeL, p.ankleL) < 4) violations.push(`${ex.id}@${t}: shin=${dist(p.kneeL, p.ankleL).toFixed(1)}`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('handles out-of-range t values and unknown keys gracefully without throwing', () => {
    const badTs = [-1, -0.001, 1.5, 99, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];
    for (const badT of badTs) {
      const p1 = sampleExercisePose('pushup', badT);
      const p2 = sampleExercisePose('nonexistent_key', badT);
      for (const joint of JOINT_KEYS) {
        expect(Number.isFinite(p1[joint][0])).toBe(true);
        expect(Number.isFinite(p1[joint][1])).toBe(true);
        expect(Number.isFinite(p2[joint][0])).toBe(true);
        expect(Number.isFinite(p2[joint][1])).toBe(true);
      }
    }
  });
});
