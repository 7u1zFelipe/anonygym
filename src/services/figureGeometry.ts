import type { ExerciseAnimationSpec, JointPose, MuscleHighlight, Point } from './exerciseAnimations';

/**
 * Turns a joint pose into the drawn athlete: a list of plain SVG paths, back to front.
 * Pure geometry with no React import, so it can be tested and previewed outside the app.
 *
 * Every body part lives in a local frame whose "front" is (down.y, -down.x). In side view the
 * athlete always faces right when standing, so the same rule finds the chest, the kneecap and the
 * toes in any rotation (standing, prone or supine).
 */
export interface FigureShape {
  id: string;
  d: string;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  opacity?: number;
}

export interface FigurePalette {
  body: string;
  bodyShade: string;
  bodyFar: string;
  hair: string;
  shorts: string;
  shortsFar: string;
  shoe: string;
  shoeFar: string;
  muscle: string;
  iron: string;
  ironLight: string;
  band: string;
  bag: string;
  bagLight: string;
}

type Local = (u: number, v: number) => Point;

const POINTED_FEET: Record<string, 'L' | 'R' | 'both'> = {
  superman: 'both',
  decline_pushup: 'both',
  donkey_kick: 'R',
  bulgarian_squat: 'R',
};

/** How far the spine rounds, in px at its middle. */
const SPINE_ROUNDING: Record<string, number> = { crunch: 3.4, bicycle_crunch: 3, superman: -2.4 };

/** Exercises where the dumbbell handle runs across the screen instead of toward the viewer. */
const DUMBBELL_ACROSS = new Set(['shoulder_press', 'dumbbell_row']);

const n = (v: number): string => (Math.abs(v) < 0.005 ? '0' : v.toFixed(2));
const pt = (p: Point): string => `${n(p[0])} ${n(p[1])}`;
const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const mix = (a: Point, b: Point, u: number): Point => [
  a[0] + (b[0] - a[0]) * u,
  a[1] + (b[1] - a[1]) * u,
];
const smooth = (edge0: number, edge1: number, v: number): number => {
  const x = clamp01((v - edge0) / (edge1 - edge0));
  return x * x * (3 - 2 * x);
};

function direction(a: Point, b: Point): Point {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  return len < 1e-4 ? [0, 1] : [dx / len, dy / len];
}

function frontOf(down: Point): Point {
  return [down[1], -down[0]];
}

/** 0 = straight joint, 1 = fully folded. */
function flexion(a: Point, joint: Point, b: Point): number {
  const u = direction(joint, a);
  const v = direction(joint, b);
  return clamp01((1 + u[0] * v[0] + u[1] * v[1]) / 2);
}

function frame(origin: Point, down: Point, scaleU = 1, scaleV = 1): Local {
  const front = frontOf(down);
  return (u, v) => [
    origin[0] + front[0] * u * scaleU + down[0] * v * scaleV,
    origin[1] + front[1] * u * scaleU + down[1] * v * scaleV,
  ];
}

/** Smooth closed outline through the given points (Catmull-Rom as cubic Béziers). */
function outline(points: Point[]): string {
  const count = points.length;
  let d = `M ${pt(points[0])}`;
  for (let i = 0; i < count; i++) {
    const p0 = points[(i - 1 + count) % count];
    const p1 = points[i];
    const p2 = points[(i + 1) % count];
    const p3 = points[(i + 2) % count];
    const c1: Point = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: Point = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C ${pt(c1)} ${pt(c2)} ${pt(p2)}`;
  }
  return `${d} Z`;
}

function ellipse(c: Point, rx: number, ry: number): string {
  return `M ${n(c[0] - rx)} ${n(c[1])} A ${n(rx)} ${n(ry)} 0 1 1 ${n(c[0] + rx)} ${n(c[1])} A ${n(rx)} ${n(ry)} 0 1 1 ${n(c[0] - rx)} ${n(c[1])} Z`;
}

/** Tapered limb with rounded ends and a muscle belly on each side. */
function limb(
  a: Point,
  b: Point,
  ra: number,
  rb: number,
  bellyFront = 0,
  bellyBack = 0,
  bellyAt = 0.4
): string {
  const f = frontOf(direction(a, b));
  const at = (u: number, side: 1 | -1, belly: number): Point => {
    const c = mix(a, b, u);
    const r = ra + (rb - ra) * u + belly * 1.33;
    return [c[0] + f[0] * r * side, c[1] + f[1] * r * side];
  };
  const u1 = Math.max(0.1, bellyAt - 0.18);
  const u2 = Math.min(0.9, bellyAt + 0.26);
  return [
    `M ${pt(at(0, 1, 0))}`,
    `C ${pt(at(u1, 1, bellyFront))} ${pt(at(u2, 1, bellyFront))} ${pt(at(1, 1, 0))}`,
    `A ${n(rb)} ${n(rb)} 0 0 1 ${pt(at(1, -1, 0))}`,
    `C ${pt(at(u2, -1, bellyBack))} ${pt(at(u1, -1, bellyBack))} ${pt(at(0, -1, 0))}`,
    `A ${n(ra)} ${n(ra)} 0 0 1 ${pt(at(0, 1, 0))} Z`,
  ].join(' ');
}

/** A limb shifted toward its front (+) or back (-), used for muscles and shading. */
function strip(a: Point, b: Point, from: number, to: number, shift: number, ra: number, rb: number, belly = 0): string {
  const f = frontOf(direction(a, b));
  const move = (p: Point): Point => [p[0] + f[0] * shift, p[1] + f[1] * shift];
  return limb(move(mix(a, b, from)), move(mix(a, b, to)), ra, rb, belly, belly);
}

function surfaceBelow(spec: ExerciseAnimationSpec, p: Point): number | undefined {
  const { bench, floorY } = spec.scene;
  if (bench && p[0] >= bench.x - 4 && p[0] <= bench.x + bench.width + 4 && p[1] <= bench.y + 4) {
    return bench.y + 4;
  }
  return floorY;
}

/** Toe direction: square to the shin in the air, flat or on the toes when it meets the floor. */
function toeDirection(spec: ExerciseAnimationSpec, knee: Point, ankle: Point): Point {
  const front = frontOf(direction(knee, ankle));
  const surface = surfaceBelow(spec, ankle);
  let angle = Math.atan2(front[1], front[0]);
  if (surface === undefined) return front;

  if (angle < 0) {
    const near = 1 - smooth(5, 11, surface - ankle[1]);
    angle *= 1 - near * smooth(0.45, 0.8, front[0]);
  } else {
    const lowest = (a: number): number => ankle[1] + Math.sin(a) * 7.4 + Math.cos(a) * 2.6;
    if (lowest(angle) > surface) {
      let lo = 0;
      let hi = angle;
      for (let i = 0; i < 14; i++) {
        const mid = (lo + hi) / 2;
        if (lowest(mid) > surface) hi = mid;
        else lo = mid;
      }
      angle = lo;
    }
  }
  return [Math.cos(angle), Math.sin(angle)];
}

function sideShoe(ankle: Point, toe: Point): string {
  const sole: Point = [-toe[1], toe[0]];
  const at: Local = (u, v) => [
    ankle[0] + toe[0] * u + sole[0] * v,
    ankle[1] + toe[1] * u + sole[1] * v,
  ];
  return outline([
    at(-2.9, -2),
    at(1.9, -2.5),
    at(4.6, -0.5),
    at(7.5, 0.7),
    at(7.8, 2.4),
    at(2.4, 2.8),
    at(-2.8, 2.8),
    at(-3.6, 0.8),
  ]);
}

function frontShoe(knee: Point, ankle: Point, length: number): string {
  const at = frame(ankle, direction(knee, ankle));
  return outline([
    at(-2.5, -2.2),
    at(2.5, -2.2),
    at(3.5, length * 0.55),
    at(2.6, length),
    at(-2.6, length),
    at(-3.5, length * 0.55),
  ]);
}

function hand(spec: ExerciseAnimationSpec, elbow: Point, wrist: Point, side: boolean): string {
  let dir = direction(elbow, wrist);
  const surface = surfaceBelow(spec, wrist);
  if (side && surface !== undefined) {
    const planted = (1 - smooth(5, 9, surface - wrist[1])) * smooth(0.25, 0.7, dir[1]);
    const flat: Point = [dir[0] * (1 - planted) + planted, dir[1] * (1 - planted) + planted * 0.22];
    dir = direction([0, 0], flat);
  }
  return limb(wrist, [wrist[0] + dir[0] * 3.2, wrist[1] + dir[1] * 3.2], 2.2, 1.7);
}

function lit(spec: ExerciseAnimationSpec, ...parts: MuscleHighlight[]): boolean {
  return parts.includes(spec.highlight);
}

/** Bounding facts used by the ground shadow. */
export function groundShadow(pose: JointPose, floorY: number): { cx: number; rx: number; opacity: number } {
  const joints = [
    pose.head, pose.shoulderL, pose.hipL, pose.kneeL, pose.ankleL, pose.kneeR, pose.ankleR, pose.wristL, pose.wristR,
  ];
  let min = Infinity;
  let max = -Infinity;
  let lowest = -Infinity;
  for (const [x, y] of joints) {
    const weight = smooth(60, 12, floorY - y);
    if (weight > 0.02) {
      min = Math.min(min, pose.hipL[0] + (x - pose.hipL[0]) * weight);
      max = Math.max(max, pose.hipL[0] + (x - pose.hipL[0]) * weight);
    }
    lowest = Math.max(lowest, y);
  }
  if (!Number.isFinite(min)) return { cx: pose.hipL[0], rx: 12, opacity: 0 };
  const air = clamp01((floorY - lowest - 4) / 12);
  return { cx: (min + max) / 2, rx: ((max - min) / 2 + 9) * (1 - air * 0.3), opacity: 1 - air * 0.6 };
}

export function buildFigure(
  spec: ExerciseAnimationSpec,
  pose: JointPose,
  c: FigurePalette
): FigureShape[] {
  const shapes: FigureShape[] = [];
  const add = (id: string, d: string, fill: string, opacity?: number): void => {
    shapes.push({ id, d, fill, opacity });
  };
  const line = (id: string, d: string, stroke: string, strokeWidth: number, opacity?: number): void => {
    shapes.push({ id, d, stroke, strokeWidth, opacity });
  };

  const isFront = spec.view !== 'side';
  const seenFromBehind = isFront && spec.highlight === 'back';
  const glow = 0.3 + pose.musclePulse * 0.7;

  const top = mix(pose.shoulderL, pose.shoulderR, 0.5);
  const bottom = mix(pose.hipL, pose.hipR, 0.5);
  const S = isFront ? top : pose.shoulderL;
  const H = isFront ? bottom : pose.hipL;
  const down = direction(S, H);
  const torsoLen = Math.hypot(H[0] - S[0], H[1] - S[1]);
  // Compact figures (burpee, jumping jack) keep the same build at a smaller size.
  const k = Math.min(1, 0.45 + (0.55 * torsoLen) / 30);

  const drawLeg = (id: 'L' | 'R', far: boolean): void => {
    const hip = id === 'L' ? pose.hipL : pose.hipR;
    const knee = id === 'L' ? pose.kneeL : pose.kneeR;
    const ankle = id === 'L' ? pose.ankleL : pose.ankleR;
    const bend = flexion(hip, knee, ankle);
    const skin = far ? c.bodyFar : c.body;
    const calfFront = isFront ? 0.9 : 0.1;

    add(`shin${id}`, limb(knee, ankle, 3.7 * k, 2.3 * k, calfFront * k, 1.7 * k, 0.3), skin);
    if (!far) {
      if (lit(spec, 'cardio')) {
        add(`calf${id}`, strip(knee, ankle, 0.14, 0.56, isFront ? 0 : -1.5 * k, 2 * k, 1.2 * k), c.muscle, glow);
      } else if (!isFront) {
        add(`shinShade${id}`, strip(knee, ankle, 0.1, 0.85, -1.9 * k, 1.5 * k, 0.7 * k, 0.4), c.bodyShade, 0.55);
      }
    }
    add(`thigh${id}`, limb(hip, knee, 6 * k, 3.9 * k, (0.7 + bend * 0.7) * k, 0.7 * k, 0.45), skin);
    if (!far && lit(spec, 'quads', 'cardio')) {
      add(
        `quad${id}`,
        strip(hip, knee, 0.3, 0.86, isFront ? 0 : 1.7 * k, (2.7 + bend * 0.5) * k, 2 * k, 0.5 * k),
        c.muscle,
        glow
      );
    }

    // Shorts end above the quad so the working muscle stays visible.
    add(`shorts${id}`, limb(hip, mix(hip, knee, 0.36), 6.6 * k, 5.9 * k, 0.4, 0.4), far ? c.shortsFar : c.shorts);

    const shoe = far ? c.shoeFar : c.shoe;
    if (isFront) {
      add(`shoe${id}`, frontShoe(knee, ankle, spec.scene.floorY === undefined ? 5.6 : 3), shoe);
    } else {
      const pointed = POINTED_FEET[spec.key];
      const toe =
        pointed === 'both' || pointed === id ? direction(knee, ankle) : toeDirection(spec, knee, ankle);
      add(`shoe${id}`, sideShoe(ankle, toe), shoe);
    }
  };

  const drawArm = (id: 'L' | 'R', far: boolean): void => {
    const shoulder = id === 'L' ? pose.shoulderL : pose.shoulderR;
    const elbow = id === 'L' ? pose.elbowL : pose.elbowR;
    const wrist = id === 'L' ? pose.wristL : pose.wristR;
    const bend = flexion(shoulder, elbow, wrist);
    const skin = far ? c.bodyFar : c.body;

    add(
      `upperArm${id}`,
      limb(shoulder, elbow, 4.1 * k, 2.7 * k, (0.3 + bend * 1.2) * k, 0.7 * k, 0.5),
      skin
    );
    if (!far) {
      if (lit(spec, 'biceps')) {
        add(
          `biceps${id}`,
          strip(shoulder, elbow, 0.34, 0.82, isFront ? 0 : (1 + bend * 0.7) * k, (1.9 + bend * 0.6) * k, 1.5 * k, 0.3),
          c.muscle,
          glow
        );
      } else if (lit(spec, 'triceps')) {
        add(`triceps${id}`, strip(shoulder, elbow, 0.26, 0.84, -1.3 * k, 2.1 * k, 1.4 * k, 0.3), c.muscle, glow);
      } else if (!isFront) {
        add(`armShade${id}`, strip(shoulder, elbow, 0.2, 0.9, -1.9 * k, 1.4 * k, 0.8 * k), c.bodyShade, 0.55);
      }
      if (lit(spec, 'shoulders', 'cardio')) {
        add(`delt${id}`, limb(shoulder, mix(shoulder, elbow, 0.36), 3.7 * k, 2 * k, 0.4, 0.4), c.muscle, glow);
      }
    }
    add(`foreArm${id}`, limb(elbow, wrist, 2.8 * k, 1.8 * k, 0.5 * k, 0.6 * k, 0.3), skin);
    if (!far || isFront) drawHeld(id, wrist, elbow);
    add(`hand${id}`, hand(spec, elbow, wrist, !isFront), skin);
  };

  const drawHeld = (id: 'L' | 'R', wrist: Point, elbow: Point): void => {
    const [x, y] = wrist;
    if (spec.equipment === 'dumbbells') {
      if (DUMBBELL_ACROSS.has(spec.key)) {
        line(`handle${id}`, `M ${n(x - 6)} ${n(y)} L ${n(x + 6)} ${n(y)}`, c.ironLight, 2);
        line(`plates${id}`, `M ${n(x - 6.4)} ${n(y - 2.8)} V ${n(y + 2.8)} M ${n(x + 6.4)} ${n(y - 2.8)} V ${n(y + 2.8)}`, c.iron, 3.6);
        line(`caps${id}`, `M ${n(x - 9.2)} ${n(y - 1.4)} V ${n(y + 1.4)} M ${n(x + 9.2)} ${n(y - 1.4)} V ${n(y + 1.4)}`, c.ironLight, 1.6);
      } else {
        const grip = mix(wrist, elbow, -0.08);
        add(`plate${id}`, ellipse(grip, 5, 5), c.iron);
        line(`rim${id}`, ellipse(grip, 3.5, 3.5), c.ironLight, 0.8);
      }
    } else if (spec.equipment === 'dumbbell_single' && id === 'L') {
      line('handleL', `M ${n(x)} ${n(y - 5)} V ${n(y + 5)}`, c.ironLight, 2.2);
      line('platesL', `M ${n(x - 3.8)} ${n(y - 6)} H ${n(x + 3.8)} M ${n(x - 3.8)} ${n(y + 6)} H ${n(x + 3.8)}`, c.iron, 4);
    } else if (spec.equipment === 'backpack' && id === 'L') {
      const at: Local = (u, v) => [x + u, y + v];
      line('bagStrap', `M ${pt(at(-3, 5))} Q ${pt(at(0, -4))} ${pt(at(3, 5))}`, c.bagLight, 1.5);
      add('bag', outline([at(-6, 5), at(0, 3), at(6, 5), at(7, 12), at(5.6, 17), at(-5.6, 17), at(-7, 12)]), c.bag);
      line('bagPocket', `M ${pt(at(-4.4, 11))} H ${n(x + 4.4)}`, c.bagLight, 1.1);
    }
  };

  const drawBand = (id: string, from: Point, to: Point, rest: number): void => {
    const len = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const slack = clamp01(1 - len / rest) * 9;
    const m = mix(from, to, 0.5);
    line(id, `M ${pt(from)} Q ${n(m[0] + slack)} ${n(m[1] + slack * 0.6)} ${pt(to)}`, c.band, 2.9 - Math.min(1.1, len / 70));
  };

  // ---------------------------------------------------------------- torso
  const spine = SPINE_ROUNDING[spec.key] ?? 0;
  const bodyAxis = frame(S, down, k, torsoLen);
  const torso: Local = (u, v) => bodyAxis(u - spine * 4 * clamp01(v) * (1 - clamp01(v)), v);

  const drawSideTorso = (): void => {
    const breath = 0.25 * pose.musclePulse;
    add(
      'torso',
      outline([
        torso(2.4, -0.1),
        torso(5.9, 0.08),
        torso(7.1 + breath, 0.27),
        torso(5.7, 0.48),
        torso(4.7, 0.72),
        torso(5.3, 1.02),
        torso(-5.2, 1.06),
        torso(-3.7, 0.74),
        torso(-5.4, 0.42),
        torso(-6, 0.2),
        torso(-3.4, -0.08),
      ]),
      c.body
    );
    if (lit(spec, 'back')) {
      add(
        'back',
        outline([torso(-2.2, 0), torso(-0.4, 0.2), torso(-1.2, 0.5), torso(-2.4, 0.76), torso(-4.1, 0.7), torso(-5.4, 0.4), torso(-5.7, 0.16)]),
        c.muscle,
        glow
      );
    } else {
      add(
        'torsoShade',
        outline([torso(-3.2, 0.02), torso(-2.4, 0.4), torso(-1.6, 0.92), torso(-5, 0.98), torso(-3.8, 0.72), torso(-5.4, 0.42), torso(-5.9, 0.2)]),
        c.bodyShade,
        0.55
      );
    }
    if (lit(spec, 'chest')) {
      add('chest', outline([torso(2.4, 0.06), torso(5.6, 0.1), torso(6.8, 0.27), torso(5.5, 0.42), torso(2, 0.38), torso(0.8, 0.2)]), c.muscle, glow);
    }
    if (lit(spec, 'core')) {
      add(
        'abs',
        outline([torso(1.8, 0.46), torso(5.2, 0.48), torso(4.4, 0.72), torso(4.7, 0.92), torso(1.6, 0.92), torso(1.2, 0.7)]),
        c.muscle,
        glow
      );
      line('absLines', `M ${pt(torso(1.8, 0.6))} L ${pt(torso(4.7, 0.6))} M ${pt(torso(1.6, 0.75))} L ${pt(torso(4.3, 0.75))}`, c.body, 0.8, 0.7);
    }
  };

  const halfShoulder = Math.hypot(pose.shoulderR[0] - pose.shoulderL[0], pose.shoulderR[1] - pose.shoulderL[1]) / 2;
  const halfHip = Math.hypot(pose.hipR[0] - pose.hipL[0], pose.hipR[1] - pose.hipL[1]) / 2;
  const wide: Local = (u, v) => {
    const f = frontOf(down);
    return [S[0] + f[0] * u + down[0] * v * torsoLen, S[1] + f[1] * u + down[1] * v * torsoLen];
  };
  const mirrored = (half: [number, number][]): Point[] => [
    ...half.map(([u, v]) => wide(u, v)),
    ...[...half].reverse().map(([u, v]) => wide(-u, v)),
  ];

  const drawFrontTorso = (): void => {
    const chest = Math.max(halfShoulder - 0.6, 5.6);
    add(
      'torso',
      outline(
        mirrored([
          [2.4, -0.14],
          [halfShoulder * 0.62, -0.09],
          [halfShoulder + 0.6, 0.04],
          [chest, 0.26],
          [chest - 1.2, 0.46],
          [halfHip + 1, 0.74],
          [halfHip + 3, 1.02],
        ])
      ),
      c.body
    );
    if (spec.highlight === 'back') {
      for (const s of [1, -1]) {
        add(
          `lat${s}`,
          outline([wide(s * 1, 0.08), wide(s * halfShoulder * 0.72, 0.12), wide(s * (chest - 0.8), 0.3), wide(s * (chest - 2), 0.48), wide(s * 1, 0.72)]),
          c.muscle,
          glow
        );
      }
    } else if (spec.highlight === 'obliques') {
      add('obliques', outline([wide(1, 0.36), wide(chest - 0.8, 0.36), wide(halfHip + 0.8, 0.7), wide(halfHip + 1.4, 0.88), wide(1, 0.86)]), c.muscle, glow);
    } else {
      const pec = spec.highlight === 'chest';
      for (const s of [1, -1]) {
        add(
          `pec${s}`,
          outline([wide(s * 0.7, 0.1), wide(s * halfShoulder * 0.7, 0.09), wide(s * (chest - 1.4), 0.24), wide(s * halfShoulder * 0.55, 0.36), wide(s * 0.7, 0.33)]),
          pec ? c.muscle : c.bodyShade,
          pec ? glow : 0.42
        );
      }
      line('midline', `M ${pt(wide(0, 0.42))} L ${pt(wide(0, 0.84))}`, c.bodyShade, 0.9, 0.7);
    }
  };

  // ---------------------------------------------------------------- head
  const drawHead = (): void => {
    const headDown = direction(pose.head, S);
    const s = 0.9 * Math.max(0.88, k);
    const at = frame(pose.head, headDown, s, s);
    add('neck', limb(mix(pose.head, S, 0.25), mix(pose.head, S, 0.92), 2.5 * k, 3.3 * k), c.bodyShade);
    if (isFront) {
      add('head', outline([at(0, -7.4), at(4.6, -5.2), at(5.5, -0.6), at(4.3, 4.4), at(0, 7.3), at(-4.3, 4.4), at(-5.5, -0.6), at(-4.6, -5.2)]), c.body);
      add(
        'hair',
        seenFromBehind
          ? outline([at(0, -8), at(5, -5.8), at(5.8, -0.6), at(4, 4), at(0, 5), at(-4, 4), at(-5.8, -0.6), at(-5, -5.8)])
          : outline([at(0, -8.1), at(5, -5.8), at(5.8, -0.8), at(4.4, -3), at(0, -4), at(-4.4, -3), at(-5.8, -0.8), at(-5, -5.8)]),
        c.hair
      );
      return;
    }
    add(
      'head',
      outline([
        at(0, -7.4), at(4.4, -5.8), at(5.7, -1.6), at(7.1, 1.1), at(5.7, 2.4), at(5.3, 5), at(3, 6.7), at(-1, 5.4), at(-4.8, 3.4), at(-6.3, -1), at(-4.4, -5.8),
      ]),
      c.body
    );
    add('hair', outline([at(5.4, -4.4), at(3.6, -7.4), at(-0.8, -8.2), at(-5.2, -6.3), at(-7.1, -1.4), at(-5.6, 3), at(-3.2, 1.8), at(-2, -1.2), at(1.6, -3.4)]), c.hair);
    add('ear', ellipse(at(-0.9, 0.7), 1.2, 1.5), c.bodyShade);
  };

  const drawPelvis = (): void => {
    if (isFront) {
      add('pelvis', outline(mirrored([[halfHip + 2.1, 0.86], [halfHip + 3.4, 1.03], [halfHip * 0.7, 1.18]])), c.shorts);
      return;
    }
    add('pelvis', outline([torso(5, 0.86), torso(5.8, 1.04), torso(3.4, 1.2), torso(-4.6, 1.22), torso(-6.9, 1.06), torso(-4.8, 0.86)]), c.shorts);
    if (lit(spec, 'glutes')) {
      add('glutes', outline([torso(-1.4, 0.92), torso(-5, 0.94), torso(-6.7, 1.07), torso(-4.6, 1.2), torso(-0.8, 1.18), torso(0.2, 1.05)]), c.muscle, glow);
    }
  };

  // ---------------------------------------------------------------- paint order
  if (isFront) {
    drawLeg('R', false);
    drawLeg('L', false);
    if (spec.key === 'side_plank') drawArm('R', false);
    drawFrontTorso();
    drawPelvis();
    drawHead();
    if (spec.key !== 'side_plank') drawArm('R', false);
    drawArm('L', false);
  } else {
    drawArm('R', true);
    drawLeg('R', true);
    drawHead();
    drawSideTorso();
    drawLeg('L', false);
    drawPelvis();
    drawArm('L', false);
  }

  if (spec.equipment === 'band_feet') {
    const underFoot = (a: Point): Point => [a[0] + (isFront ? 0 : 2), a[1] + 2];
    drawBand('bandL', underFoot(pose.ankleL), pose.wristL, 44);
    if (isFront) drawBand('bandR', underFoot(pose.ankleR), pose.wristR, 44);
  } else if (spec.equipment === 'band_seated') {
    drawBand('bandL', [pose.ankleL[0] + 2.4, pose.ankleL[1] - 3], pose.wristL, 40);
  } else if (spec.equipment === 'band_chest') {
    line('bandL', `M ${pt(pose.wristL)} Q ${pt(mix(pose.elbowL, pose.shoulderL, 0.3))} ${pt(wide(-halfShoulder * 0.8, 0.2))}`, c.band, 2.2);
    line('bandR', `M ${pt(pose.wristR)} Q ${pt(mix(pose.elbowR, pose.shoulderR, 0.3))} ${pt(wide(halfShoulder * 0.8, 0.2))}`, c.band, 2.2);
  }

  return shapes;
}

export type TracedJoint = 'wristL' | 'ankleL' | 'kneeL' | 'hipL' | 'head';

/** The path the most active joint travels in one repetition, drawn as a faint guide. */
export function buildMotionTrace(
  spec: ExerciseAnimationSpec,
  sample: (t: number) => JointPose
): string | null {
  if (spec.isIsometric || spec.highlight === 'cardio') return null;
  const steps = 28;
  const poses = Array.from({ length: steps + 1 }, (_, i) => sample((spec.staticPeakT * i) / steps));
  const joints: TracedJoint[] = ['wristL', 'ankleL', 'hipL', 'head'];
  let best: TracedJoint = 'wristL';
  let bestLen = 0;
  for (const j of joints) {
    let len = 0;
    for (let i = 1; i <= steps; i++) {
      len += Math.hypot(poses[i][j][0] - poses[i - 1][j][0], poses[i][j][1] - poses[i - 1][j][1]);
    }
    if (len > bestLen * 1.05) {
      best = j;
      bestLen = len;
    }
  }
  if (bestLen < 10) return null;
  return poses.map((p, i) => `${i === 0 ? 'M' : 'L'} ${pt(p[best])}`).join(' ');
}

const FRAME_JOINTS = [
  'head',
  'shoulderL',
  'hipL',
  'elbowL',
  'wristL',
  'elbowR',
  'wristR',
  'kneeL',
  'ankleL',
  'kneeR',
  'ankleR',
] as const satisfies readonly (keyof JointPose)[];

/** Room left around the joints for the head, hands, shoes and held weights. */
const FRAME_PADDING = 13;
const FRAME_MIN = { width: 126, height: 88 };

/**
 * Fixed camera for one exercise: close on everything the athlete reaches during the loop, so a
 * crunch fills the frame as well as a jumping jack does. Returns an SVG viewBox.
 */
export function cameraFrame(spec: ExerciseAnimationSpec, sample: (t: number) => JointPose): string {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < 48; i++) {
    const pose = sample(i / 48);
    for (const joint of FRAME_JOINTS) {
      const [x, y] = pose[joint];
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
  }
  x0 -= FRAME_PADDING;
  x1 += FRAME_PADDING;
  y0 -= FRAME_PADDING;
  y1 = Math.max(y1 + FRAME_PADDING, (spec.scene.floorY ?? 0) + 14);
  if (spec.scene.bar) y0 = Math.min(y0, spec.scene.bar.y - 6);

  const width = Math.max(FRAME_MIN.width, x1 - x0);
  const height = Math.max(FRAME_MIN.height, y1 - y0);
  // Extra height goes above the athlete, so the floor stays near the bottom edge.
  return [(x0 + x1 - width) / 2, y1 - height, width, height].map((v) => v.toFixed(1)).join(' ');
}
