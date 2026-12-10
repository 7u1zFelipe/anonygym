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
// Only exercises whose arms purposefully move along the out-of-plane Z-axis (3D orthographic foreshortening)
const OUT_OF_PLANE_ARM_KEYS = new Set(['elastic_chest_fly', 'dumbbell_press']);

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

function sampleSeries(key: string, steps: number): JointPose[] {
  return Array.from({ length: steps + 1 }, (_, i) => sampleExercisePose(key, i / steps));
}

function jointAngleDeg(a: Point, vertex: Point, b: Point): number {
  const v1x = a[0] - vertex[0];
  const v1y = a[1] - vertex[1];
  const v2x = b[0] - vertex[0];
  const v2y = b[1] - vertex[1];
  const mag = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
  if (mag < 1e-6) return 0;
  const cos = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / mag));
  return (Math.acos(cos) * 180) / Math.PI;
}

describe('exerciseAnimations (biomechanical validation for all 41 exercises)', () => {
  it('covers 100% of all 41 registered exercises with unique, explicit animation keys', () => {
    expect(EXERCISES).toHaveLength(41);

    const keys = new Set<string>();
    for (const ex of EXERCISES) {
      expect(hasExerciseAnimation(ex.illustrationKey)).toBe(true);
      keys.add(ex.illustrationKey);
    }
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

  it('keeps all joint coordinates, head radius, and equipment strictly inside viewBox 200x120 and above floorY', () => {
    const violations: string[] = [];
    for (const ex of EXERCISES) {
      const spec = getExerciseAnimation(ex.illustrationKey);
      const poses = sampleSeries(ex.illustrationKey, 100);
      for (let i = 0; i < poses.length; i++) {
        const pose = poses[i];
        for (const joint of JOINT_KEYS) {
          const [x, y] = pose[joint];
          if (!Number.isFinite(x) || !Number.isFinite(y) || x < 4 || x > 196 || y < 4 || y > 116) {
            violations.push(`${ex.illustrationKey}@${(i / 100).toFixed(2)} ${joint}=(${x.toFixed(1)},${y.toFixed(1)})`);
          }
          if (spec.scene.floorY !== undefined && y > spec.scene.floorY + 2) {
            violations.push(`${ex.illustrationKey}@${(i / 100).toFixed(2)} ${joint}.y=${y.toFixed(1)}>floor(${spec.scene.floorY})`);
          }
        }
        // Head circle radius = 7.5px must clear top/bottom edges
        if (pose.head[1] - 7.5 < 1.5 || pose.head[1] + 7.5 > 118.5) {
          violations.push(`${ex.illustrationKey}@${(i / 100).toFixed(2)} head edge clipped (y=${pose.head[1].toFixed(1)})`);
        }
        // Dynamic dumbbell equipment bounds
        if (spec.equipment === 'dumbbell_single' && pose.wristL[1] - 9 < 1.5) {
          violations.push(`${ex.illustrationKey}@${(i / 100).toFixed(2)} dumbbell_single top clipped`);
        }
        if (spec.equipment === 'dumbbells' && pose.wristL[1] - 5 < 1.5) {
          violations.push(`${ex.illustrationKey}@${(i / 100).toFixed(2)} dumbbell top clipped`);
        }
        expect(pose.musclePulse).toBeGreaterThanOrEqual(0);
        expect(pose.musclePulse).toBeLessThanOrEqual(1);
      }
    }
    expect(violations).toEqual([]);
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
        // WCAG 2.3.3 / 2.2.2: static peak pose must differ distinctly from ghost pose(0)
        const peakPose = sampleExercisePose(ex.illustrationKey, spec.staticPeakT);
        expect(maxPoseDiff(base, peakPose)).toBeGreaterThan(8);
      }
    }
  });

  it('preserves rigid anatomical bone lengths across the full cycle (zero rubber-limb shrinkage)', () => {
    const violations: string[] = [];
    const segments: { name: string; fn: (p: JointPose) => number; isArm: boolean }[] = [
      { name: 'torsoL', fn: (p) => dist(p.shoulderL, p.hipL), isArm: false },
      { name: 'uArmL', fn: (p) => dist(p.shoulderL, p.elbowL), isArm: true },
      { name: 'fArmL', fn: (p) => dist(p.elbowL, p.wristL), isArm: true },
      { name: 'uArmR', fn: (p) => dist(p.shoulderR, p.elbowR), isArm: true },
      { name: 'fArmR', fn: (p) => dist(p.elbowR, p.wristR), isArm: true },
      { name: 'thighL', fn: (p) => dist(p.hipL, p.kneeL), isArm: false },
      { name: 'shinL', fn: (p) => dist(p.kneeL, p.ankleL), isArm: false },
      { name: 'thighR', fn: (p) => dist(p.hipR, p.kneeR), isArm: false },
      { name: 'shinR', fn: (p) => dist(p.kneeR, p.ankleR), isArm: false },
    ];

    for (const ex of EXERCISES) {
      const key = ex.illustrationKey;
      const poses = sampleSeries(key, 100);
      for (const seg of segments) {
        if (seg.isArm && OUT_OF_PLANE_ARM_KEYS.has(key)) continue;
        let minLen = Number.POSITIVE_INFINITY;
        let maxLen = 0;
        for (const p of poses) {
          const len = seg.fn(p);
          if (len < minLen) minLen = len;
          if (len > maxLen) maxLen = len;
        }
        const ratio = maxLen / Math.max(0.001, minLen);
        if (minLen < 5 || ratio > 1.08) {
          violations.push(`${key}.${seg.name}: ${minLen.toFixed(1)}..${maxLen.toFixed(1)} (${ratio.toFixed(2)}x)`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('has smooth frame-to-frame motion with zero joint teleports or FK/IK seam jumps', () => {
    const N = 200;
    const violations: string[] = [];
    for (const ex of EXERCISES) {
      const poses = sampleSeries(ex.illustrationKey, N);
      for (let i = 0; i < N; i++) {
        for (const jk of JOINT_KEYS) {
          const step = dist(poses[i][jk], poses[i + 1][jk]);
          if (step > 4.0) {
            violations.push(`${ex.illustrationKey}@${(i / N).toFixed(3)} ${jk} jumped ${step.toFixed(2)}px`);
          }
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('eliminates mid-rep velocity stalls on continuous cardio and sweeping exercises', () => {
    const N = 200;
    const totalSpeeds = (key: string): number[] => {
      const poses = sampleSeries(key, N);
      return Array.from({ length: N }, (_, i) =>
        JOINT_KEYS.reduce((acc, jk) => acc + dist(poses[i][jk], poses[i + 1][jk]), 0)
      );
    };

    // Continuous cyclic cardio must maintain strong momentum right through t=0.25 & t=0.75
    for (const key of ['jumping_jack', 'high_knees', 'mountain_climber', 'bicycle_crunch']) {
      const v = totalSpeeds(key);
      const peak = Math.max(...v);
      expect(v[Math.round(0.25 * N)] / peak).toBeGreaterThanOrEqual(0.75);
      expect(v[Math.round(0.75 * N)] / peak).toBeGreaterThanOrEqual(0.75);
    }

    // Continuous single-arc sweeps must accelerate smoothly through mid-stroke (t=0.20) without stalling
    for (const key of [
      'lateral_raise',
      'dumbbell_curl',
      'overhead_tricep_ext',
      'leg_raise',
      'donkey_kick',
      'reverse_snow_angel',
    ]) {
      const v = totalSpeeds(key);
      const peak = Math.max(...v);
      expect(v[Math.round(0.2 * N)] / peak).toBeGreaterThanOrEqual(0.8);
    }
  });

  it('enforces real biomechanical posture & contact constraints for key exercises', () => {
    // 1. Pushup vs Diamond pushup are distinctly positioned; elbows stay above floor and behind shoulders
    const pushPeak = sampleExercisePose('pushup', 0.5);
    const diamondPeak = sampleExercisePose('diamond_pushup', 0.5);
    expect(diamondPeak.wristL[0]).toBeLessThan(pushPeak.wristL[0] - 4);
    expect(pushPeak.elbowL[1]).toBeLessThan(98);
    expect(pushPeak.elbowL[0]).toBeLessThan(pushPeak.shoulderL[0]);
    expect(diamondPeak.elbowL[1]).toBeLessThan(98);

    // 2. Overhead tricep extension sweeps forearm BEHIND head (never forward through face) and keeps dumbbell inside bounds
    const frenchMid = sampleExercisePose('overhead_tricep_ext', 0.2);
    const frenchTop = sampleExercisePose('overhead_tricep_ext', 0.44);
    expect(frenchMid.wristL[0]).toBeLessThan(frenchMid.elbowL[0]);
    expect(frenchTop.wristL[1]).toBeGreaterThanOrEqual(13);

    // 3. Squat & Goblet Squat lock feet to floor and bend knees forward
    for (const key of ['squat', 'goblet_squat']) {
      const p0 = sampleExercisePose(key, 0);
      const pPeak = sampleExercisePose(key, 0.5);
      expect(dist(p0.ankleL, pPeak.ankleL)).toBeLessThanOrEqual(0.5);
      expect(pPeak.kneeL[0]).toBeGreaterThan(pPeak.hipL[0]);
    }

    // 4. Glute bridge & Single-leg bridge lock feet to mat and raise knees above hips
    for (const key of ['glute_bridge', 'single_leg_bridge']) {
      const p0 = sampleExercisePose(key, 0);
      const pPeak = sampleExercisePose(key, 0.44);
      expect(dist(p0.ankleL, pPeak.ankleL)).toBeLessThanOrEqual(0.5);
      expect(pPeak.kneeL[1]).toBeLessThan(pPeak.hipL[1]);
    }

    // 5. Pullup & Chinup keep hands welded to bar at y=16 across full cycle
    for (const key of ['pullup', 'chinup']) {
      for (const t of [0, 0.25, 0.5, 0.75]) {
        const p = sampleExercisePose(key, t);
        expect(Math.abs(p.wristL[1] - 16)).toBeLessThanOrEqual(0.5);
        expect(Math.abs(p.wristR[1] - 16)).toBeLessThanOrEqual(0.5);
      }
    }

    // 6. Pike pushup locks both feet and hands to mat while head dives forward ahead of hands
    const pikeStart = sampleExercisePose('pike_pushup', 0);
    const pikePeak = sampleExercisePose('pike_pushup', 0.5);
    expect(dist(pikeStart.ankleL, pikePeak.ankleL)).toBeLessThanOrEqual(0.5);
    expect(dist(pikeStart.wristL, pikePeak.wristL)).toBeLessThanOrEqual(0.5);
    expect(pikePeak.head[0]).toBeGreaterThan(pikePeak.wristL[0]);

    // 7. Tricep dip locks hands to bench and heels to floor while elbows bend straight back
    const dipStart = sampleExercisePose('tricep_dip', 0);
    const dipPeak = sampleExercisePose('tricep_dip', 0.5);
    expect(dist(dipStart.wristL, dipPeak.wristL)).toBeLessThanOrEqual(0.5);
    expect(dist(dipStart.ankleL, dipPeak.ankleL)).toBeLessThanOrEqual(0.5);
    expect(dipPeak.elbowL[0]).toBeLessThan(dipPeak.shoulderL[0]);

    // 8. Sphinx pushup starts with forearms flat on mat and ends pressed up with locked hands
    const sphinxStart = sampleExercisePose('sphinx_pushup', 0);
    const sphinxPeak = sampleExercisePose('sphinx_pushup', 0.44);
    expect(sphinxStart.elbowL[1]).toBeGreaterThanOrEqual(95);
    expect(sphinxPeak.elbowL[1]).toBeLessThan(88);
    expect(dist(sphinxStart.wristL, sphinxPeak.wristL)).toBeLessThanOrEqual(0.5);

    // 9. Incline pushup reaches full top lockout (>=145°) and healthy bottom elbow flexion (>=55°, zero hairpin collapse)
    const inclineTop = sampleExercisePose('incline_pushup', 0);
    const inclineBottom = sampleExercisePose('incline_pushup', 0.5);
    expect(jointAngleDeg(inclineTop.shoulderL, inclineTop.elbowL, inclineTop.wristL)).toBeGreaterThanOrEqual(145);
    expect(jointAngleDeg(inclineBottom.shoulderL, inclineBottom.elbowL, inclineBottom.wristL)).toBeGreaterThanOrEqual(55);

    // 10. Side plank attaches floor-supporting forearm to bottom shoulderR and top arm to upper shoulderL with aligned guide
    const sideSpec = getExerciseAnimation('side_plank');
    const sidePose = sampleExercisePose('side_plank', 0.5);
    expect(sidePose.shoulderL[1]).toBeLessThan(sidePose.shoulderR[1]); // L is upper edge, R is floor-facing lower edge
    expect(sidePose.elbowR[1]).toBeGreaterThan(sidePose.shoulderR[1]); // floor-supporting elbow directly below bottom shoulder
    expect(sidePose.elbowL[1]).toBeLessThan(sidePose.shoulderL[1]); // top hip-resting elbow cleanly above upper shoulder
    const bodySlope = Math.atan2(sidePose.shoulderR[1] - sidePose.ankleR[1], sidePose.shoulderR[0] - sidePose.ankleR[0]) * (180 / Math.PI);
    const guide = sideSpec.scene.alignmentGuide!;
    const guideSlope = Math.atan2(guide.y2 - guide.y1, guide.x2 - guide.x1) * (180 / Math.PI);
    expect(Math.abs(bodySlope - guideSlope)).toBeLessThanOrEqual(2);

    // 11. Burpee hands plant cleanly on floor at squat (t=0.18 & t=0.58) with zero clamping drift
    const burpeeSquat1 = sampleExercisePose('burpee', 0.18);
    const burpeePlank = sampleExercisePose('burpee', 0.38);
    const burpeeSquat2 = sampleExercisePose('burpee', 0.58);
    expect(Math.abs(burpeeSquat1.wristL[1] - 101)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(burpeePlank.wristL[1] - 101)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(burpeeSquat2.wristL[1] - 101)).toBeLessThanOrEqual(0.5);

    // 12. Dumbbell floor press upper arm expands monotonically (no mid-rep collapse)
    const pressLengths = [0, 0.1, 0.2, 0.3, 0.42].map((t) => {
      const p = sampleExercisePose('dumbbell_press', t);
      return dist(p.shoulderL, p.elbowL);
    });
    expect(pressLengths[0]).toBeGreaterThanOrEqual(10);
    for (let i = 1; i < pressLengths.length; i++) {
      expect(pressLengths[i]).toBeGreaterThanOrEqual(pressLengths[i - 1] - 0.05);
    }

    // 13. Zero hairpin elbow collapse (<35°) across all 41 exercises
    const elbowViolations: string[] = [];
    for (const ex of EXERCISES) {
      for (const p of sampleSeries(ex.illustrationKey, 50)) {
        const angL = jointAngleDeg(p.shoulderL, p.elbowL, p.wristL);
        if (angL < 35) {
          elbowViolations.push(`${ex.illustrationKey}: elbowL=${angL.toFixed(1)}°`);
        }
      }
    }
    expect(elbowViolations).toEqual([]);
  });

  it('handles out-of-range t values, unknown keys, and Object.prototype keys gracefully without throwing', () => {
    const badTs = [-1, -0.001, 1.5, 99, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];
    const badKeys = ['nonexistent_key', 'toString', 'constructor', 'valueOf', '__proto__'];
    for (const badT of badTs) {
      const p1 = sampleExercisePose('pushup', badT);
      for (const badKey of badKeys) {
        const p2 = sampleExercisePose(badKey, badT);
        for (const joint of JOINT_KEYS) {
          expect(Number.isFinite(p1[joint][0])).toBe(true);
          expect(Number.isFinite(p1[joint][1])).toBe(true);
          expect(Number.isFinite(p2[joint][0])).toBe(true);
          expect(Number.isFinite(p2[joint][1])).toBe(true);
        }
      }
    }
  });
});
