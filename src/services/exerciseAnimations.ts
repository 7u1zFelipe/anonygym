export type Point = readonly [number, number];

export type EasingKind = 'sine' | 'outCubic' | 'inQuad' | 'inOutCubic' | 'linear';

export type AnimationView = 'side' | 'front' | 'top';

export type MuscleHighlight =
  | 'chest'
  | 'shoulders'
  | 'triceps'
  | 'back'
  | 'biceps'
  | 'quads'
  | 'glutes'
  | 'core'
  | 'obliques'
  | 'cardio';

export type DynamicEquipment =
  | 'none'
  | 'dumbbells'
  | 'dumbbell_single'
  | 'backpack'
  | 'band_feet'
  | 'band_seated'
  | 'band_chest';

export interface SceneProps {
  floorY?: number;
  mat?: { x: number; y: number; width: number };
  bench?: { x: number; y: number; width: number; height: number };
  wall?: { x: number; y: number; width: number; height: number };
  bar?: { x: number; y: number; width: number };
  staticArrow?: {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    curved?: string;
  };
  alignmentGuide?: {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
  };
}

export interface JointPose {
  head: Point;
  shoulderL: Point;
  shoulderR: Point;
  hipL: Point;
  hipR: Point;
  elbowL: Point;
  wristL: Point;
  elbowR: Point;
  wristR: Point;
  kneeL: Point;
  ankleL: Point;
  kneeR: Point;
  ankleR: Point;
  musclePulse: number; // 0..1 intensity
}

export interface AnimationKeyframe {
  t: number; // strictly increasing from 0 to 1
  easing?: EasingKind; // easing applied entering this keyframe from previous
  pose: JointPose;
}

export interface ExerciseAnimationSpec {
  key: string;
  view: AnimationView;
  durationMs: number;
  isIsometric: boolean;
  highlight: MuscleHighlight;
  equipment: DynamicEquipment;
  caption: string;
  staticPeakT: number;
  scene: SceneProps;
  keyframes: AnimationKeyframe[];
}

function applyEasing(u: number, kind: EasingKind = 'sine'): number {
  const x = Math.max(0, Math.min(1, u));
  switch (kind) {
    case 'linear':
      return x;
    case 'outCubic':
      return 1 - Math.pow(1 - x, 3);
    case 'inQuad':
      return x * x;
    case 'inOutCubic':
      return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    case 'sine':
    default:
      return -(Math.cos(Math.PI * x) - 1) / 2;
  }
}

function lerp(a: number, b: number, u: number): number {
  return a + (b - a) * u;
}

function lerpPoint(a: Point, b: Point, u: number): Point {
  return [lerp(a[0], b[0], u), lerp(a[1], b[1], u)];
}

function interpolatePose(a: JointPose, b: JointPose, u: number): JointPose {
  return {
    head: lerpPoint(a.head, b.head, u),
    shoulderL: lerpPoint(a.shoulderL, b.shoulderL, u),
    shoulderR: lerpPoint(a.shoulderR, b.shoulderR, u),
    hipL: lerpPoint(a.hipL, b.hipL, u),
    hipR: lerpPoint(a.hipR, b.hipR, u),
    elbowL: lerpPoint(a.elbowL, b.elbowL, u),
    wristL: lerpPoint(a.wristL, b.wristL, u),
    elbowR: lerpPoint(a.elbowR, b.elbowR, u),
    wristR: lerpPoint(a.wristR, b.wristR, u),
    kneeL: lerpPoint(a.kneeL, b.kneeL, u),
    ankleL: lerpPoint(a.ankleL, b.ankleL, u),
    kneeR: lerpPoint(a.kneeR, b.kneeR, u),
    ankleR: lerpPoint(a.ankleR, b.ankleR, u),
    musclePulse: lerp(a.musclePulse, b.musclePulse, u),
  };
}

/**
 * Helper to create side-view symmetric poses with subtle depth offset on back limbs
 */
function sidePose(p: {
  head: Point;
  shoulder: Point;
  hip: Point;
  elbowL: Point;
  wristL: Point;
  elbowR?: Point;
  wristR?: Point;
  kneeL: Point;
  ankleL: Point;
  kneeR?: Point;
  ankleR?: Point;
  musclePulse?: number;
}): JointPose {
  return {
    head: p.head,
    shoulderL: p.shoulder,
    shoulderR: [p.shoulder[0] - 2, p.shoulder[1] + 1],
    hipL: p.hip,
    hipR: [p.hip[0] - 2, p.hip[1] + 1],
    elbowL: p.elbowL,
    wristL: p.wristL,
    elbowR: p.elbowR ?? [p.elbowL[0] - 3, p.elbowL[1] + 1],
    wristR: p.wristR ?? [p.wristL[0] - 3, p.wristL[1] + 1],
    kneeL: p.kneeL,
    ankleL: p.ankleL,
    kneeR: p.kneeR ?? [p.kneeL[0] - 3, p.kneeL[1] + 1],
    ankleR: p.ankleR ?? [p.ankleL[0] - 3, p.ankleL[1]],
    musclePulse: p.musclePulse ?? 0.3,
  };
}

/**
 * Helper to build a standard ping-pong strength cycle:
 * 0.00 (start) -> 0.42 (peak) -> 0.54 (brief hold) -> 0.90 (return) -> 1.00 (start)
 */
function strengthCycle(
  start: JointPose,
  peak: JointPose,
  mid?: JointPose
): AnimationKeyframe[] {
  if (mid) {
    return [
      { t: 0, pose: start },
      { t: 0.21, easing: 'sine', pose: mid },
      { t: 0.44, easing: 'sine', pose: peak },
      { t: 0.56, easing: 'linear', pose: peak },
      { t: 0.76, easing: 'outCubic', pose: mid },
      { t: 0.94, easing: 'outCubic', pose: start },
      { t: 1, easing: 'linear', pose: start },
    ];
  }
  return [
    { t: 0, pose: start },
    { t: 0.44, easing: 'sine', pose: peak },
    { t: 0.56, easing: 'linear', pose: peak },
    { t: 0.92, easing: 'outCubic', pose: start },
    { t: 1, easing: 'linear', pose: start },
  ];
}

// ============================================================================
// INDIVIDUAL BIOMECHANICAL ANIMATION DEFINITIONS (ALL 41 EXERCISES)
// ============================================================================

// --- PEITO ---
const pushupHigh = sidePose({
  head: [152, 46],
  shoulder: [138, 56],
  hip: [88, 72],
  elbowL: [139, 77],
  wristL: [140, 98],
  kneeL: [62, 85],
  ankleL: [36, 98],
  musclePulse: 0.2,
});
const pushupLow = sidePose({
  head: [154, 72],
  shoulder: [140, 80],
  hip: [88, 86],
  elbowL: [122, 86],
  wristL: [140, 98],
  kneeL: [62, 92],
  ankleL: [36, 98],
  musclePulse: 1.0,
});

const inclinePushupHigh = sidePose({
  head: [144, 30],
  shoulder: [132, 42],
  hip: [88, 66],
  elbowL: [138, 56],
  wristL: [144, 70],
  kneeL: [62, 82],
  ankleL: [36, 98],
  musclePulse: 0.2,
});
const inclinePushupLow = sidePose({
  head: [154, 48],
  shoulder: [142, 58],
  hip: [92, 76],
  elbowL: [124, 65],
  wristL: [144, 70],
  kneeL: [64, 87],
  ankleL: [36, 98],
  musclePulse: 1.0,
});

const declinePushupHigh = sidePose({
  head: [152, 58],
  shoulder: [138, 64],
  hip: [92, 62],
  elbowL: [140, 82],
  wristL: [142, 98],
  kneeL: [66, 65],
  ankleL: [44, 70],
  musclePulse: 0.2,
});
const declinePushupLow = sidePose({
  head: [154, 82],
  shoulder: [140, 86],
  hip: [92, 76],
  elbowL: [122, 88],
  wristL: [142, 98],
  kneeL: [66, 73],
  ankleL: [44, 70],
  musclePulse: 1.0,
});

const floorPressLow = sidePose({
  head: [44, 89],
  shoulder: [62, 91],
  hip: [108, 92],
  elbowL: [68, 94],
  wristL: [72, 74],
  kneeL: [132, 68],
  ankleL: [144, 98],
  musclePulse: 0.25,
});
const floorPressHigh = sidePose({
  head: [44, 89],
  shoulder: [62, 91],
  hip: [108, 92],
  elbowL: [68, 66],
  wristL: [72, 42],
  kneeL: [132, 68],
  ankleL: [144, 98],
  musclePulse: 1.0,
});

const flyOpen: JointPose = {
  head: [100, 22],
  shoulderL: [88, 36],
  shoulderR: [112, 36],
  hipL: [93, 66],
  hipR: [107, 66],
  elbowL: [66, 48],
  wristL: [46, 42],
  elbowR: [134, 48],
  wristR: [154, 42],
  kneeL: [92, 85],
  ankleL: [90, 104],
  kneeR: [108, 85],
  ankleR: [110, 104],
  musclePulse: 0.2,
};
const flyMid: JointPose = {
  ...flyOpen,
  elbowL: [70, 52],
  wristL: [68, 38],
  elbowR: [130, 52],
  wristR: [132, 38],
  musclePulse: 0.65,
};
const flyClosed: JointPose = {
  ...flyOpen,
  elbowL: [80, 52],
  wristL: [95, 42],
  elbowR: [120, 52],
  wristR: [105, 42],
  musclePulse: 1.0,
};

// --- OMBROS ---
const pikeHigh = sidePose({
  head: [134, 62],
  shoulder: [124, 66],
  hip: [92, 28],
  elbowL: [136, 82],
  wristL: [148, 98],
  kneeL: [72, 64],
  ankleL: [52, 98],
  musclePulse: 0.2,
});
const pikeLow = sidePose({
  head: [142, 86],
  shoulder: [130, 80],
  hip: [96, 36],
  elbowL: [118, 88],
  wristL: [148, 98],
  kneeL: [74, 68],
  ankleL: [52, 98],
  musclePulse: 1.0,
});

const shoulderPressLow: JointPose = {
  head: [100, 28],
  shoulderL: [88, 40],
  shoulderR: [112, 40],
  hipL: [93, 70],
  hipR: [107, 70],
  elbowL: [70, 52],
  wristL: [68, 34],
  elbowR: [130, 52],
  wristR: [132, 34],
  kneeL: [92, 88],
  ankleL: [90, 106],
  kneeR: [108, 88],
  ankleR: [110, 106],
  musclePulse: 0.25,
};
const shoulderPressHigh: JointPose = {
  ...shoulderPressLow,
  elbowL: [82, 26],
  wristL: [82, 12],
  elbowR: [118, 26],
  wristR: [118, 12],
  musclePulse: 1.0,
};

const latRaiseDown: JointPose = {
  head: [100, 22],
  shoulderL: [88, 36],
  shoulderR: [112, 36],
  hipL: [93, 66],
  hipR: [107, 66],
  elbowL: [82, 54],
  wristL: [80, 72],
  elbowR: [118, 54],
  wristR: [120, 72],
  kneeL: [92, 85],
  ankleL: [90, 104],
  kneeR: [108, 85],
  ankleR: [110, 104],
  musclePulse: 0.15,
};
const latRaiseMid: JointPose = {
  ...latRaiseDown,
  elbowL: [72, 48],
  wristL: [60, 58],
  elbowR: [128, 48],
  wristR: [140, 58],
  musclePulse: 0.6,
};
const latRaiseUp: JointPose = {
  ...latRaiseDown,
  elbowL: [66, 38],
  wristL: [48, 38],
  elbowR: [134, 38],
  wristR: [152, 38],
  musclePulse: 1.0,
};

// --- TRÍCEPS ---
const dipHigh = sidePose({
  head: [96, 26],
  shoulder: [92, 38],
  hip: [94, 68],
  elbowL: [80, 50],
  wristL: [72, 64],
  kneeL: [124, 84],
  ankleL: [156, 102],
  musclePulse: 0.2,
});
const dipLow = sidePose({
  head: [98, 46],
  shoulder: [94, 58],
  hip: [96, 86],
  elbowL: [66, 54],
  wristL: [72, 64],
  kneeL: [126, 90],
  ankleL: [156, 102],
  musclePulse: 1.0,
});

const sphinxLow = sidePose({
  head: [150, 66],
  shoulder: [136, 76],
  hip: [86, 82],
  elbowL: [132, 96],
  wristL: [150, 97],
  kneeL: [60, 90],
  ankleL: [36, 98],
  musclePulse: 0.25,
});
const sphinxHigh = sidePose({
  head: [152, 46],
  shoulder: [138, 56],
  hip: [88, 72],
  elbowL: [144, 77],
  wristL: [150, 97],
  kneeL: [62, 85],
  ankleL: [36, 98],
  musclePulse: 1.0,
});

const frenchLow = sidePose({
  head: [98, 28],
  shoulder: [96, 40],
  hip: [96, 70],
  elbowL: [100, 20],
  wristL: [82, 30],
  kneeL: [98, 88],
  ankleL: [96, 106],
  musclePulse: 0.25,
});
const frenchMid = sidePose({
  head: [98, 28],
  shoulder: [96, 40],
  hip: [96, 70],
  elbowL: [100, 20],
  wristL: [88, 12],
  kneeL: [98, 88],
  ankleL: [96, 106],
  musclePulse: 0.65,
});
const frenchHigh = sidePose({
  head: [98, 28],
  shoulder: [96, 40],
  hip: [96, 70],
  elbowL: [98, 24],
  wristL: [98, 10],
  kneeL: [98, 88],
  ankleL: [96, 106],
  musclePulse: 1.0,
});

// --- COSTAS ---
const supermanFlat = sidePose({
  head: [142, 90],
  shoulder: [128, 93],
  hip: [84, 94],
  elbowL: [148, 94],
  wristL: [168, 95],
  kneeL: [58, 95],
  ankleL: [32, 96],
  musclePulse: 0.15,
});
const supermanArched = sidePose({
  head: [146, 68],
  shoulder: [130, 80],
  hip: [86, 92],
  elbowL: [150, 70],
  wristL: [170, 58],
  kneeL: [58, 84],
  ankleL: [32, 72],
  musclePulse: 1.0,
});

// Reverse snow angel: top-down view (lying prone) sweeping arms in a wide arc!
const snowAngelUp: JointPose = {
  head: [100, 26],
  shoulderL: [88, 40],
  shoulderR: [112, 40],
  hipL: [92, 70],
  hipR: [108, 70],
  elbowL: [82, 24],
  wristL: [88, 12],
  elbowR: [118, 24],
  wristR: [112, 12],
  kneeL: [92, 88],
  ankleL: [92, 106],
  kneeR: [108, 88],
  ankleR: [108, 106],
  musclePulse: 0.25,
};
const snowAngelMid: JointPose = {
  ...snowAngelUp,
  elbowL: [68, 44],
  wristL: [50, 46],
  elbowR: [132, 44],
  wristR: [150, 46],
  musclePulse: 0.7,
};
const snowAngelDown: JointPose = {
  ...snowAngelUp,
  elbowL: [76, 62],
  wristL: [84, 76],
  elbowR: [124, 62],
  wristR: [116, 76],
  musclePulse: 1.0,
};

const bentRowLow = sidePose({
  head: [134, 38],
  shoulder: [120, 48],
  hip: [84, 66],
  elbowL: [120, 68],
  wristL: [120, 88],
  kneeL: [94, 86],
  ankleL: [86, 105],
  musclePulse: 0.2,
});
const bentRowHigh = sidePose({
  head: [134, 38],
  shoulder: [120, 48],
  hip: [84, 66],
  elbowL: [96, 50],
  wristL: [100, 68],
  kneeL: [94, 86],
  ankleL: [86, 105],
  musclePulse: 1.0,
});

const seatedRowForward = sidePose({
  head: [78, 44],
  shoulder: [72, 58],
  hip: [64, 92],
  elbowL: [96, 66],
  wristL: [120, 74],
  kneeL: [106, 94],
  ankleL: [148, 95],
  musclePulse: 0.2,
});
const seatedRowPull = sidePose({
  head: [66, 40],
  shoulder: [62, 56],
  hip: [64, 92],
  elbowL: [46, 72],
  wristL: [68, 76],
  kneeL: [106, 94],
  ankleL: [148, 95],
  musclePulse: 1.0,
});

const pullupHang: JointPose = {
  head: [100, 46],
  shoulderL: [88, 56],
  shoulderR: [112, 56],
  hipL: [93, 82],
  hipR: [107, 82],
  elbowL: [80, 36],
  wristL: [72, 16],
  elbowR: [120, 36],
  wristR: [128, 16],
  kneeL: [93, 96],
  ankleL: [92, 110],
  kneeR: [107, 96],
  ankleR: [108, 110],
  musclePulse: 0.2,
};
const pullupTop: JointPose = {
  head: [100, 22],
  shoulderL: [88, 34],
  shoulderR: [112, 34],
  hipL: [93, 62],
  hipR: [107, 62],
  elbowL: [70, 44],
  wristL: [72, 16],
  elbowR: [130, 44],
  wristR: [128, 16],
  kneeL: [93, 80],
  ankleL: [92, 96],
  kneeR: [107, 80],
  ankleR: [108, 96],
  musclePulse: 1.0,
};

const chinupHang: JointPose = {
  ...pullupHang,
  elbowL: [86, 36],
  wristL: [84, 16],
  elbowR: [114, 36],
  wristR: [116, 16],
};
const chinupTop: JointPose = {
  ...pullupTop,
  elbowL: [80, 46],
  wristL: [84, 16],
  elbowR: [120, 46],
  wristR: [116, 16],
};

// --- BÍCEPS ---
const curlDown = sidePose({
  head: [96, 22],
  shoulder: [96, 36],
  hip: [96, 68],
  elbowL: [98, 56],
  wristL: [100, 76],
  kneeL: [98, 88],
  ankleL: [96, 106],
  musclePulse: 0.15,
});
const curlMid = sidePose({
  head: [96, 22],
  shoulder: [96, 36],
  hip: [96, 68],
  elbowL: [98, 56],
  wristL: [118, 58],
  kneeL: [98, 88],
  ankleL: [96, 106],
  musclePulse: 0.6,
});
const curlTop = sidePose({
  head: [96, 22],
  shoulder: [96, 36],
  hip: [96, 68],
  elbowL: [100, 56],
  wristL: [114, 38],
  kneeL: [98, 88],
  ankleL: [96, 106],
  musclePulse: 1.0,
});

// --- PERNAS ---
const squatStand = sidePose({
  head: [100, 20],
  shoulder: [100, 34],
  hip: [98, 64],
  elbowL: [102, 50],
  wristL: [106, 66],
  kneeL: [102, 85],
  ankleL: [102, 105],
  musclePulse: 0.15,
});
const squatBottom = sidePose({
  head: [112, 38],
  shoulder: [104, 50],
  hip: [82, 76],
  elbowL: [124, 54],
  wristL: [144, 54],
  kneeL: [116, 78],
  ankleL: [104, 105],
  musclePulse: 1.0,
});

const gobletStand = sidePose({
  head: [100, 20],
  shoulder: [100, 34],
  hip: [98, 64],
  elbowL: [104, 50],
  wristL: [114, 42],
  kneeL: [102, 85],
  ankleL: [102, 105],
  musclePulse: 0.2,
});
const gobletBottom = sidePose({
  head: [112, 38],
  shoulder: [104, 50],
  hip: [82, 76],
  elbowL: [110, 66],
  wristL: [118, 56],
  kneeL: [116, 78],
  ankleL: [104, 105],
  musclePulse: 1.0,
});

// Alternating Lunge (Right leg forward -> Stand -> Left leg forward -> Stand)
const lungeStand = sidePose({
  head: [100, 20],
  shoulder: [100, 34],
  hip: [100, 64],
  elbowL: [94, 48],
  wristL: [102, 62],
  elbowR: [104, 48],
  wristR: [98, 62],
  kneeL: [102, 85],
  ankleL: [102, 105],
  kneeR: [98, 85],
  ankleR: [98, 105],
  musclePulse: 0.15,
});
const lungeRight = sidePose({
  head: [102, 32],
  shoulder: [102, 46],
  hip: [100, 74],
  elbowL: [94, 58],
  wristL: [104, 70],
  elbowR: [106, 58],
  wristR: [98, 70],
  kneeL: [134, 76],
  ankleL: [134, 105],
  kneeR: [76, 94],
  ankleR: [56, 103],
  musclePulse: 1.0,
});
const lungeLeft = sidePose({
  head: [102, 32],
  shoulder: [102, 46],
  hip: [100, 74],
  elbowL: [94, 58],
  wristL: [104, 70],
  elbowR: [106, 58],
  wristR: [98, 70],
  kneeL: [76, 94],
  ankleL: [56, 103],
  kneeR: [134, 76],
  ankleR: [134, 105],
  musclePulse: 1.0,
});

const bulgarianTop = sidePose({
  head: [110, 22],
  shoulder: [110, 36],
  hip: [108, 64],
  elbowL: [104, 50],
  wristL: [112, 62],
  kneeL: [118, 84],
  ankleL: [118, 105],
  kneeR: [84, 80],
  ankleR: [60, 72],
  musclePulse: 0.2,
});
const bulgarianBottom = sidePose({
  head: [114, 38],
  shoulder: [112, 52],
  hip: [106, 78],
  elbowL: [106, 64],
  wristL: [114, 74],
  kneeL: [134, 80],
  ankleL: [122, 105],
  kneeR: [84, 94],
  ankleR: [60, 72],
  musclePulse: 1.0,
});

// Isometric Wall Sit (0 structural joint drift, micro-breathing only)
const wallSitBase = sidePose({
  head: [78, 34],
  shoulder: [74, 46],
  hip: [74, 76],
  elbowL: [86, 58],
  wristL: [102, 68],
  kneeL: [112, 76],
  ankleL: [112, 104],
  musclePulse: 0.72,
});
const wallSitBreath = sidePose({
  head: [78, 34],
  shoulder: [74.5, 45.5],
  hip: [74, 76],
  elbowL: [86.5, 58],
  wristL: [102, 68],
  kneeL: [112, 76],
  ankleL: [112, 104],
  musclePulse: 1.0,
});

// --- GLÚTEOS ---
const bridgeLow = sidePose({
  head: [44, 89],
  shoulder: [62, 92],
  hip: [106, 94],
  elbowL: [82, 95],
  wristL: [102, 96],
  kneeL: [134, 70],
  ankleL: [146, 98],
  musclePulse: 0.15,
});
const bridgeHigh = sidePose({
  head: [44, 89],
  shoulder: [62, 91],
  hip: [104, 68],
  elbowL: [82, 95],
  wristL: [102, 96],
  kneeL: [138, 66],
  ankleL: [146, 98],
  musclePulse: 1.0,
});

const singleBridgeLow = sidePose({
  head: [44, 89],
  shoulder: [62, 92],
  hip: [106, 94],
  elbowL: [82, 95],
  wristL: [102, 96],
  kneeL: [134, 70],
  ankleL: [146, 98],
  kneeR: [136, 76],
  ankleR: [164, 60],
  musclePulse: 0.2,
});
const singleBridgeHigh = sidePose({
  head: [44, 89],
  shoulder: [62, 91],
  hip: [104, 68],
  elbowL: [82, 95],
  wristL: [102, 96],
  kneeL: [138, 66],
  ankleL: [146, 98],
  kneeR: [136, 50],
  ankleR: [164, 34],
  musclePulse: 1.0,
});

const donkeyStart = sidePose({
  head: [144, 52],
  shoulder: [130, 62],
  hip: [82, 64],
  elbowL: [130, 80],
  wristL: [130, 98],
  kneeL: [82, 95],
  ankleL: [62, 97],
  kneeR: [79, 95],
  ankleR: [59, 97],
  musclePulse: 0.2,
});
const donkeyMid = sidePose({
  head: [144, 52],
  shoulder: [130, 62],
  hip: [82, 64],
  elbowL: [130, 80],
  wristL: [130, 98],
  kneeL: [60, 74],
  ankleL: [46, 62],
  kneeR: [80, 95],
  ankleR: [60, 97],
  musclePulse: 0.65,
});
const donkeyPeak = sidePose({
  head: [144, 52],
  shoulder: [130, 62],
  hip: [82, 64],
  elbowL: [130, 80],
  wristL: [130, 98],
  kneeL: [54, 52],
  ankleL: [48, 30],
  kneeR: [80, 95],
  ankleR: [60, 97],
  musclePulse: 1.0,
});

// --- ABDÔMEN ---
const plankBase = sidePose({
  head: [152, 64],
  shoulder: [138, 74],
  hip: [86, 80],
  elbowL: [134, 96],
  wristL: [154, 97],
  kneeL: [60, 88],
  ankleL: [36, 98],
  musclePulse: 0.72,
});
const plankBreath = sidePose({
  head: [152, 63.6],
  shoulder: [138, 73.4],
  hip: [86, 80],
  elbowL: [134, 96],
  wristL: [154, 97],
  kneeL: [60, 88],
  ankleL: [36, 98],
  musclePulse: 1.0,
});

const sidePlankBase: JointPose = {
  head: [150, 48],
  shoulderL: [136, 58],
  shoulderR: [134, 68],
  hipL: [90, 72],
  hipR: [88, 80],
  elbowL: [132, 95],
  wristL: [150, 96],
  elbowR: [116, 48],
  wristR: [96, 64],
  kneeL: [64, 84],
  ankleL: [40, 96],
  kneeR: [64, 88],
  ankleR: [40, 98],
  musclePulse: 0.72,
};
const sidePlankBreath: JointPose = {
  ...sidePlankBase,
  head: [150, 47.5],
  shoulderL: [136, 57.5],
  musclePulse: 1.0,
};

const crunchFlat = sidePose({
  head: [44, 88],
  shoulder: [62, 91],
  hip: [104, 93],
  elbowL: [54, 82],
  wristL: [46, 86],
  kneeL: [132, 68],
  ankleL: [148, 98],
  musclePulse: 0.15,
});
const crunchUp = sidePose({
  head: [66, 58],
  shoulder: [74, 70],
  hip: [104, 93],
  elbowL: [80, 62],
  wristL: [68, 56],
  kneeL: [132, 68],
  ankleL: [148, 98],
  musclePulse: 1.0,
});

const bicycleA = sidePose({
  head: [64, 62],
  shoulder: [72, 74],
  hip: [102, 92],
  elbowL: [84, 66],
  wristL: [66, 60],
  elbowR: [62, 72],
  wristR: [60, 62],
  kneeL: [98, 66],
  ankleL: [118, 74],
  kneeR: [136, 84],
  ankleR: [168, 78],
  musclePulse: 1.0,
});
const bicycleMid = sidePose({
  head: [58, 68],
  shoulder: [68, 78],
  hip: [102, 92],
  elbowL: [72, 70],
  wristL: [60, 66],
  elbowR: [68, 72],
  wristR: [58, 66],
  kneeL: [118, 74],
  ankleL: [144, 76],
  kneeR: [118, 76],
  ankleR: [144, 78],
  musclePulse: 0.45,
});
const bicycleB = sidePose({
  head: [64, 62],
  shoulder: [72, 74],
  hip: [102, 92],
  elbowL: [62, 72],
  wristL: [60, 62],
  elbowR: [84, 66],
  wristR: [66, 60],
  kneeL: [136, 84],
  ankleL: [168, 78],
  kneeR: [98, 66],
  ankleR: [118, 74],
  musclePulse: 1.0,
});

const legRaiseLow = sidePose({
  head: [44, 89],
  shoulder: [62, 92],
  hip: [104, 93],
  elbowL: [80, 95],
  wristL: [100, 96],
  kneeL: [136, 90],
  ankleL: [166, 88],
  musclePulse: 0.25,
});
const legRaiseMid = sidePose({
  head: [44, 89],
  shoulder: [62, 92],
  hip: [104, 93],
  elbowL: [80, 95],
  wristL: [100, 96],
  kneeL: [128, 72],
  ankleL: [148, 52],
  musclePulse: 0.65,
});
const legRaiseHigh = sidePose({
  head: [44, 89],
  shoulder: [62, 92],
  hip: [104, 93],
  elbowL: [80, 95],
  wristL: [100, 96],
  kneeL: [104, 62],
  ankleL: [104, 32],
  musclePulse: 1.0,
});

// --- CONDICIONAMENTO ---
const jackClosed: JointPose = {
  head: [100, 24],
  shoulderL: [88, 36],
  shoulderR: [112, 36],
  hipL: [94, 66],
  hipR: [106, 66],
  elbowL: [84, 52],
  wristL: [84, 68],
  elbowR: [116, 52],
  wristR: [116, 68],
  kneeL: [95, 86],
  ankleL: [95, 105],
  kneeR: [105, 86],
  ankleR: [105, 105],
  musclePulse: 0.2,
};
const jackMid: JointPose = {
  head: [100, 20],
  shoulderL: [88, 32],
  shoulderR: [112, 32],
  hipL: [94, 62],
  hipR: [106, 62],
  elbowL: [68, 34],
  wristL: [54, 32],
  elbowR: [132, 34],
  wristR: [146, 32],
  kneeL: [86, 82],
  ankleL: [82, 100],
  kneeR: [114, 82],
  ankleR: [118, 100],
  musclePulse: 0.65,
};
const jackOpen: JointPose = {
  head: [100, 22],
  shoulderL: [88, 34],
  shoulderR: [112, 34],
  hipL: [94, 64],
  hipR: [106, 64],
  elbowL: [72, 22],
  wristL: [82, 10],
  elbowR: [128, 22],
  wristR: [118, 10],
  kneeL: [82, 84],
  ankleL: [72, 105],
  kneeR: [118, 84],
  ankleR: [128, 105],
  musclePulse: 1.0,
};

const highKneeA = sidePose({
  head: [102, 20],
  shoulder: [100, 34],
  hip: [98, 64],
  elbowL: [84, 48],
  wristL: [88, 60],
  elbowR: [112, 46],
  wristR: [124, 38],
  kneeL: [128, 62],
  ankleL: [122, 84],
  kneeR: [98, 86],
  ankleR: [96, 105],
  musclePulse: 1.0,
});
const highKneeMid = sidePose({
  head: [102, 22],
  shoulder: [100, 36],
  hip: [98, 66],
  elbowL: [98, 50],
  wristL: [106, 52],
  elbowR: [98, 50],
  wristR: [106, 52],
  kneeL: [104, 84],
  ankleL: [102, 103],
  kneeR: [96, 84],
  ankleR: [94, 103],
  musclePulse: 0.4,
});
const highKneeB = sidePose({
  head: [102, 20],
  shoulder: [100, 34],
  hip: [98, 64],
  elbowL: [112, 46],
  wristL: [124, 38],
  elbowR: [84, 48],
  wristR: [88, 60],
  kneeL: [98, 86],
  ankleL: [96, 105],
  kneeR: [128, 62],
  ankleR: [122, 84],
  musclePulse: 1.0,
});

const climberA = sidePose({
  head: [150, 48],
  shoulder: [136, 58],
  hip: [86, 72],
  elbowL: [140, 78],
  wristL: [142, 98],
  kneeL: [114, 76],
  ankleL: [106, 95],
  kneeR: [62, 86],
  ankleR: [38, 98],
  musclePulse: 1.0,
});
const climberMid = sidePose({
  head: [150, 48],
  shoulder: [136, 58],
  hip: [86, 72],
  elbowL: [140, 78],
  wristL: [142, 98],
  kneeL: [86, 82],
  ankleL: [72, 96],
  kneeR: [84, 82],
  ankleR: [70, 96],
  musclePulse: 0.45,
});
const climberB = sidePose({
  head: [150, 48],
  shoulder: [136, 58],
  hip: [86, 72],
  elbowL: [140, 78],
  wristL: [142, 98],
  kneeL: [62, 86],
  ankleL: [38, 98],
  kneeR: [114, 76],
  ankleR: [106, 95],
  musclePulse: 1.0,
});

// Multi-phase Burpee
const burpeeStand = sidePose({
  head: [116, 22],
  shoulder: [116, 36],
  hip: [114, 66],
  elbowL: [116, 52],
  wristL: [116, 68],
  kneeL: [116, 86],
  ankleL: [116, 104],
  musclePulse: 0.2,
});
const burpeeSquatDown = sidePose({
  head: [130, 62],
  shoulder: [122, 72],
  hip: [96, 86],
  elbowL: [130, 86],
  wristL: [136, 102],
  kneeL: [122, 84],
  ankleL: [108, 104],
  musclePulse: 0.6,
});
const burpeePlank = sidePose({
  head: [150, 52],
  shoulder: [136, 62],
  hip: [88, 76],
  elbowL: [136, 82],
  wristL: [136, 102],
  kneeL: [64, 88],
  ankleL: [38, 102],
  musclePulse: 0.85,
});
const burpeeJump = sidePose({
  head: [116, 18],
  shoulder: [116, 32],
  hip: [114, 60],
  elbowL: [124, 20],
  wristL: [130, 8],
  kneeL: [116, 78],
  ankleL: [116, 92],
  musclePulse: 1.0,
});
const burpeeLand = sidePose({
  head: [116, 22],
  shoulder: [116, 36],
  hip: [114, 66],
  elbowL: [130, 42],
  wristL: [142, 48],
  kneeL: [118, 86],
  ankleL: [116, 104],
  musclePulse: 0.45,
});

export const EXERCISE_ANIMATIONS: Record<string, ExerciseAnimationSpec> = {
  // PEITO
  pushup: {
    key: 'pushup',
    view: 'side',
    durationMs: 2400,
    isIsometric: false,
    highlight: 'chest',
    equipment: 'none',
    caption: 'Desça o peito próximo ao chão mantendo o tronco firme.',
    staticPeakT: 0.48,
    scene: {
      floorY: 102,
      mat: { x: 24, y: 99, width: 152 },
      staticArrow: { x1: 164, y1: 48, x2: 164, y2: 74 },
    },
    keyframes: strengthCycle(pushupHigh, pushupLow),
  },
  incline_pushup: {
    key: 'incline_pushup',
    view: 'side',
    durationMs: 2400,
    isIsometric: false,
    highlight: 'chest',
    equipment: 'none',
    caption: 'Apoie as mãos no banco elevado e desça o peito com controle.',
    staticPeakT: 0.48,
    scene: {
      floorY: 102,
      bench: { x: 132, y: 70, width: 44, height: 32 },
      staticArrow: { x1: 160, y1: 30, x2: 160, y2: 54 },
    },
    keyframes: strengthCycle(inclinePushupHigh, inclinePushupLow),
  },
  decline_pushup: {
    key: 'decline_pushup',
    view: 'side',
    durationMs: 2400,
    isIsometric: false,
    highlight: 'chest',
    equipment: 'none',
    caption: 'Pés elevados no apoio; desça o peito em direção ao chão.',
    staticPeakT: 0.48,
    scene: {
      floorY: 102,
      bench: { x: 24, y: 70, width: 38, height: 32 },
      staticArrow: { x1: 166, y1: 58, x2: 166, y2: 84 },
    },
    keyframes: strengthCycle(declinePushupHigh, declinePushupLow),
  },
  dumbbell_press: {
    key: 'dumbbell_press',
    view: 'side',
    durationMs: 2400,
    isIsometric: false,
    highlight: 'chest',
    equipment: 'dumbbells',
    caption: 'Deitado, empurre os halteres para cima e desça controlado.',
    staticPeakT: 0.48,
    scene: {
      floorY: 102,
      mat: { x: 22, y: 99, width: 156 },
      staticArrow: { x1: 92, y1: 76, x2: 92, y2: 44 },
    },
    keyframes: strengthCycle(floorPressLow, floorPressHigh),
  },
  elastic_chest_fly: {
    key: 'elastic_chest_fly',
    view: 'front',
    durationMs: 2400,
    isIsometric: false,
    highlight: 'chest',
    equipment: 'band_chest',
    caption: 'Com o elástico nas costas, aproxime as mãos à frente do peito.',
    staticPeakT: 0.48,
    scene: {
      floorY: 108,
      staticArrow: { x1: 56, y1: 54, x2: 88, y2: 54 },
    },
    keyframes: strengthCycle(flyOpen, flyClosed, flyMid),
  },

  // OMBROS
  pike_pushup: {
    key: 'pike_pushup',
    view: 'side',
    durationMs: 2500,
    isIsometric: false,
    highlight: 'shoulders',
    equipment: 'none',
    caption: 'Com o quadril alto em V, desça a cabeça entre as mãos.',
    staticPeakT: 0.48,
    scene: {
      floorY: 102,
      mat: { x: 24, y: 99, width: 152 },
      staticArrow: { x1: 158, y1: 58, x2: 158, y2: 86 },
    },
    keyframes: strengthCycle(pikeHigh, pikeLow),
  },
  shoulder_press: {
    key: 'shoulder_press',
    view: 'front',
    durationMs: 2400,
    isIsometric: false,
    highlight: 'shoulders',
    equipment: 'dumbbells',
    caption: 'Dos ombros, empurre os halteres acima da cabeça.',
    staticPeakT: 0.48,
    scene: {
      floorY: 108,
      staticArrow: { x1: 56, y1: 42, x2: 56, y2: 14 },
    },
    keyframes: strengthCycle(shoulderPressLow, shoulderPressHigh),
  },
  lateral_raise: {
    key: 'lateral_raise',
    view: 'front',
    durationMs: 2400,
    isIsometric: false,
    highlight: 'shoulders',
    equipment: 'dumbbells',
    caption: 'Eleve os halteres pelas laterais até a altura dos ombros.',
    staticPeakT: 0.48,
    scene: {
      floorY: 108,
      staticArrow: { x1: 70, y1: 72, x2: 52, y2: 46, curved: 'M 72 72 Q 56 62 52 46' },
    },
    keyframes: strengthCycle(latRaiseDown, latRaiseUp, latRaiseMid),
  },
  lateral_raise_band: {
    key: 'lateral_raise_band',
    view: 'front',
    durationMs: 2400,
    isIsometric: false,
    highlight: 'shoulders',
    equipment: 'band_feet',
    caption: 'Pise no elástico e eleve os braços lateralmente até os ombros.',
    staticPeakT: 0.48,
    scene: {
      floorY: 108,
      staticArrow: { x1: 70, y1: 72, x2: 52, y2: 46, curved: 'M 72 72 Q 56 62 52 46' },
    },
    keyframes: strengthCycle(latRaiseDown, latRaiseUp, latRaiseMid),
  },
  lateral_raise_light: {
    key: 'lateral_raise_light',
    view: 'front',
    durationMs: 2600,
    isIsometric: false,
    highlight: 'shoulders',
    equipment: 'none',
    caption: 'Eleve os braços até os ombros, segure no topo e desça devagar.',
    staticPeakT: 0.48,
    scene: {
      floorY: 108,
      staticArrow: { x1: 70, y1: 72, x2: 52, y2: 46, curved: 'M 72 72 Q 56 62 52 46' },
    },
    keyframes: [
      { t: 0, pose: latRaiseDown },
      { t: 0.2, easing: 'sine', pose: latRaiseMid },
      { t: 0.4, easing: 'sine', pose: latRaiseUp },
      { t: 0.64, easing: 'linear', pose: latRaiseUp },
      { t: 0.82, easing: 'outCubic', pose: latRaiseMid },
      { t: 0.96, easing: 'outCubic', pose: latRaiseDown },
      { t: 1, easing: 'linear', pose: latRaiseDown },
    ],
  },

  // TRÍCEPS
  diamond_pushup: {
    key: 'diamond_pushup',
    view: 'side',
    durationMs: 2400,
    isIsometric: false,
    highlight: 'triceps',
    equipment: 'none',
    caption: 'Com as mãos juntas sob o peito, desça ativando os tríceps.',
    staticPeakT: 0.48,
    scene: {
      floorY: 102,
      mat: { x: 24, y: 99, width: 152 },
      staticArrow: { x1: 164, y1: 48, x2: 164, y2: 74 },
    },
    keyframes: strengthCycle(pushupHigh, pushupLow),
  },
  tricep_dip: {
    key: 'tricep_dip',
    view: 'side',
    durationMs: 2400,
    isIsometric: false,
    highlight: 'triceps',
    equipment: 'none',
    caption: 'Com as mãos no apoio atrás, flexione e estenda os cotovelos.',
    staticPeakT: 0.48,
    scene: {
      floorY: 104,
      bench: { x: 32, y: 64, width: 44, height: 40 },
      staticArrow: { x1: 118, y1: 40, x2: 118, y2: 68 },
    },
    keyframes: strengthCycle(dipHigh, dipLow),
  },
  sphinx_pushup: {
    key: 'sphinx_pushup',
    view: 'side',
    durationMs: 2400,
    isIsometric: false,
    highlight: 'triceps',
    equipment: 'none',
    caption: 'Dos antebraços, estenda os braços elevando o corpo até prancha alta.',
    staticPeakT: 0.48,
    scene: {
      floorY: 102,
      mat: { x: 24, y: 99, width: 152 },
      staticArrow: { x1: 164, y1: 72, x2: 164, y2: 46 },
    },
    keyframes: strengthCycle(sphinxLow, sphinxHigh),
  },
  overhead_tricep_ext: {
    key: 'overhead_tricep_ext',
    view: 'side',
    durationMs: 2400,
    isIsometric: false,
    highlight: 'triceps',
    equipment: 'dumbbell_single',
    caption: 'Cotovelos apontados para cima; estenda o haltere acima da cabeça.',
    staticPeakT: 0.48,
    scene: {
      floorY: 108,
      staticArrow: { x1: 74, y1: 30, x2: 88, y2: 10, curved: 'M 74 30 Q 76 14 88 10' },
    },
    keyframes: strengthCycle(frenchLow, frenchHigh, frenchMid),
  },

  // COSTAS
  superman: {
    key: 'superman',
    view: 'side',
    durationMs: 2500,
    isIsometric: false,
    highlight: 'back',
    equipment: 'none',
    caption: 'De bruços, eleve peito, braços e pernas ao mesmo tempo.',
    staticPeakT: 0.48,
    scene: {
      floorY: 102,
      mat: { x: 22, y: 99, width: 156 },
      staticArrow: { x1: 166, y1: 88, x2: 166, y2: 60 },
    },
    keyframes: strengthCycle(supermanFlat, supermanArched),
  },
  reverse_snow_angel: {
    key: 'reverse_snow_angel',
    view: 'top',
    durationMs: 2600,
    isIsometric: false,
    highlight: 'back',
    equipment: 'none',
    caption: 'De bruços, leve os braços em arco até o quadril contraindo as escápulas.',
    staticPeakT: 0.48,
    scene: {
      mat: { x: 42, y: 8, width: 116 },
      staticArrow: { x1: 68, y1: 24, x2: 64, y2: 66, curved: 'M 68 24 Q 42 46 64 66' },
    },
    keyframes: strengthCycle(snowAngelUp, snowAngelDown, snowAngelMid),
  },
  backpack_row: {
    key: 'backpack_row',
    view: 'side',
    durationMs: 2400,
    isIsometric: false,
    highlight: 'back',
    equipment: 'backpack',
    caption: 'Tronco inclinado; puxe a carga para trás aproximando as escápulas.',
    staticPeakT: 0.48,
    scene: {
      floorY: 108,
      staticArrow: { x1: 136, y1: 82, x2: 114, y2: 58 },
    },
    keyframes: strengthCycle(bentRowLow, bentRowHigh),
  },
  dumbbell_row: {
    key: 'dumbbell_row',
    view: 'side',
    durationMs: 2400,
    isIsometric: false,
    highlight: 'back',
    equipment: 'dumbbells',
    caption: 'Tronco inclinado; puxe os halteres em direção à linha do quadril.',
    staticPeakT: 0.48,
    scene: {
      floorY: 108,
      staticArrow: { x1: 136, y1: 82, x2: 114, y2: 58 },
    },
    keyframes: strengthCycle(bentRowLow, bentRowHigh),
  },
  seated_band_row: {
    key: 'seated_band_row',
    view: 'side',
    durationMs: 2400,
    isIsometric: false,
    highlight: 'back',
    equipment: 'band_seated',
    caption: 'Sentado com o elástico nos pés, puxe os cotovelos para trás.',
    staticPeakT: 0.48,
    scene: {
      floorY: 102,
      mat: { x: 24, y: 99, width: 152 },
      staticArrow: { x1: 108, y1: 62, x2: 76, y2: 62 },
    },
    keyframes: strengthCycle(seatedRowForward, seatedRowPull),
  },
  pullup: {
    key: 'pullup',
    view: 'front',
    durationMs: 2600,
    isIsometric: false,
    highlight: 'back',
    equipment: 'none',
    caption: 'Puxe o corpo na barra até o queixo passar da linha das mãos.',
    staticPeakT: 0.48,
    scene: {
      bar: { x: 44, y: 12, width: 112 },
      staticArrow: { x1: 148, y1: 68, x2: 148, y2: 34 },
    },
    keyframes: strengthCycle(pullupHang, pullupTop),
  },

  // BÍCEPS
  resistance_curl: {
    key: 'resistance_curl',
    view: 'side',
    durationMs: 2300,
    isIsometric: false,
    highlight: 'biceps',
    equipment: 'backpack',
    caption: 'Cotovelos fixos ao tronco; flexione o braço contraindo o bíceps.',
    staticPeakT: 0.48,
    scene: {
      floorY: 108,
      staticArrow: { x1: 120, y1: 72, x2: 126, y2: 42, curved: 'M 118 74 Q 134 58 126 42' },
    },
    keyframes: strengthCycle(curlDown, curlTop, curlMid),
  },
  dumbbell_curl: {
    key: 'dumbbell_curl',
    view: 'side',
    durationMs: 2300,
    isIsometric: false,
    highlight: 'biceps',
    equipment: 'dumbbells',
    caption: 'Cotovelos fixos; eleve os halteres até a linha dos ombros.',
    staticPeakT: 0.48,
    scene: {
      floorY: 108,
      staticArrow: { x1: 120, y1: 72, x2: 126, y2: 42, curved: 'M 118 74 Q 134 58 126 42' },
    },
    keyframes: strengthCycle(curlDown, curlTop, curlMid),
  },
  band_curl: {
    key: 'band_curl',
    view: 'side',
    durationMs: 2300,
    isIsometric: false,
    highlight: 'biceps',
    equipment: 'band_feet',
    caption: 'Pise no elástico e flexione os cotovelos contra a tensão.',
    staticPeakT: 0.48,
    scene: {
      floorY: 108,
      staticArrow: { x1: 120, y1: 72, x2: 126, y2: 42, curved: 'M 118 74 Q 134 58 126 42' },
    },
    keyframes: strengthCycle(curlDown, curlTop, curlMid),
  },
  chinup: {
    key: 'chinup',
    view: 'front',
    durationMs: 2800,
    isIsometric: false,
    highlight: 'biceps',
    equipment: 'none',
    caption: 'Pegada supinada; suba com os bíceps e controle bem a descida.',
    staticPeakT: 0.42,
    scene: {
      bar: { x: 44, y: 12, width: 112 },
      staticArrow: { x1: 148, y1: 68, x2: 148, y2: 34 },
    },
    keyframes: [
      { t: 0, pose: chinupHang },
      { t: 0.36, easing: 'outCubic', pose: chinupTop },
      { t: 0.48, easing: 'linear', pose: chinupTop },
      { t: 0.94, easing: 'sine', pose: chinupHang },
      { t: 1, easing: 'linear', pose: chinupHang },
    ],
  },

  // PERNAS
  squat: {
    key: 'squat',
    view: 'side',
    durationMs: 2500,
    isIsometric: false,
    highlight: 'quads',
    equipment: 'none',
    caption: 'Leve o quadril para trás, flexione os joelhos e suba firme.',
    staticPeakT: 0.48,
    scene: {
      floorY: 108,
      staticArrow: { x1: 76, y1: 36, x2: 76, y2: 68 },
    },
    keyframes: strengthCycle(squatStand, squatBottom),
  },
  lunge: {
    key: 'lunge',
    view: 'side',
    durationMs: 3200,
    isIsometric: false,
    highlight: 'quads',
    equipment: 'none',
    caption: 'Alterne as pernas à frente flexionando os dois joelhos a 90°.',
    staticPeakT: 0.24,
    scene: {
      floorY: 108,
      staticArrow: { x1: 150, y1: 42, x2: 150, y2: 72 },
    },
    keyframes: [
      { t: 0, pose: lungeStand },
      { t: 0.22, easing: 'sine', pose: lungeRight },
      { t: 0.28, easing: 'linear', pose: lungeRight },
      { t: 0.48, easing: 'outCubic', pose: lungeStand },
      { t: 0.52, easing: 'linear', pose: lungeStand },
      { t: 0.72, easing: 'sine', pose: lungeLeft },
      { t: 0.78, easing: 'linear', pose: lungeLeft },
      { t: 0.96, easing: 'outCubic', pose: lungeStand },
      { t: 1, easing: 'linear', pose: lungeStand },
    ],
  },
  wall_sit: {
    key: 'wall_sit',
    view: 'side',
    durationMs: 3400,
    isIsometric: true,
    highlight: 'quads',
    equipment: 'none',
    caption: 'Costas apoiadas na parede; sustente as coxas paralelas ao chão.',
    staticPeakT: 0.5,
    scene: {
      floorY: 108,
      wall: { x: 54, y: 12, width: 10, height: 96 },
      alignmentGuide: { x1: 74, y1: 76, x2: 112, y2: 76 },
    },
    keyframes: [
      { t: 0, pose: wallSitBase },
      { t: 0.5, easing: 'sine', pose: wallSitBreath },
      { t: 1, easing: 'sine', pose: wallSitBase },
    ],
  },
  bulgarian_squat: {
    key: 'bulgarian_squat',
    view: 'side',
    durationMs: 2500,
    isIsometric: false,
    highlight: 'quads',
    equipment: 'none',
    caption: 'Pé de trás apoiado no banco; desça o quadril e suba pelo calcanhar.',
    staticPeakT: 0.48,
    scene: {
      floorY: 108,
      bench: { x: 34, y: 72, width: 34, height: 36 },
      staticArrow: { x1: 146, y1: 44, x2: 146, y2: 74 },
    },
    keyframes: strengthCycle(bulgarianTop, bulgarianBottom),
  },
  goblet_squat: {
    key: 'goblet_squat',
    view: 'side',
    durationMs: 2500,
    isIsometric: false,
    highlight: 'quads',
    equipment: 'dumbbell_single',
    caption: 'Segure o haltere junto ao peito, agache fundo e volte em pé.',
    staticPeakT: 0.48,
    scene: {
      floorY: 108,
      staticArrow: { x1: 76, y1: 36, x2: 76, y2: 68 },
    },
    keyframes: strengthCycle(gobletStand, gobletBottom),
  },

  // GLÚTEOS
  glute_bridge: {
    key: 'glute_bridge',
    view: 'side',
    durationMs: 2400,
    isIsometric: false,
    highlight: 'glutes',
    equipment: 'none',
    caption: 'Empurre os calcanhares e eleve o quadril contraindo os glúteos.',
    staticPeakT: 0.48,
    scene: {
      floorY: 102,
      mat: { x: 22, y: 99, width: 156 },
      staticArrow: { x1: 104, y1: 88, x2: 104, y2: 52 },
    },
    keyframes: strengthCycle(bridgeLow, bridgeHigh),
  },
  single_leg_bridge: {
    key: 'single_leg_bridge',
    view: 'side',
    durationMs: 2400,
    isIsometric: false,
    highlight: 'glutes',
    equipment: 'none',
    caption: 'Uma perna estendida; eleve o quadril empurrando o pé apoiado.',
    staticPeakT: 0.48,
    scene: {
      floorY: 102,
      mat: { x: 22, y: 99, width: 156 },
      staticArrow: { x1: 104, y1: 88, x2: 104, y2: 52 },
    },
    keyframes: strengthCycle(singleBridgeLow, singleBridgeHigh),
  },
  donkey_kick: {
    key: 'donkey_kick',
    view: 'side',
    durationMs: 2200,
    isIsometric: false,
    highlight: 'glutes',
    equipment: 'none',
    caption: 'Em quatro apoios, empurre o calcanhar para cima sem arquear a lombar.',
    staticPeakT: 0.48,
    scene: {
      floorY: 102,
      mat: { x: 24, y: 99, width: 152 },
      staticArrow: { x1: 42, y1: 82, x2: 42, y2: 38, curved: 'M 46 84 Q 32 60 44 36' },
    },
    keyframes: strengthCycle(donkeyStart, donkeyPeak, donkeyMid),
  },

  // ABDÔMEN
  plank: {
    key: 'plank',
    view: 'side',
    durationMs: 3400,
    isIsometric: true,
    highlight: 'core',
    equipment: 'none',
    caption: 'Apoie os antebraços e sustente o corpo reto contraindo o abdômen.',
    staticPeakT: 0.5,
    scene: {
      floorY: 102,
      mat: { x: 24, y: 99, width: 152 },
      alignmentGuide: { x1: 40, y1: 88, x2: 142, y2: 66 },
    },
    keyframes: [
      { t: 0, pose: plankBase },
      { t: 0.5, easing: 'sine', pose: plankBreath },
      { t: 1, easing: 'sine', pose: plankBase },
    ],
  },
  side_plank: {
    key: 'side_plank',
    view: 'front',
    durationMs: 3400,
    isIsometric: true,
    highlight: 'obliques',
    equipment: 'none',
    caption: 'Apoiado de lado em um antebraço, sustente o quadril elevado.',
    staticPeakT: 0.5,
    scene: {
      floorY: 102,
      mat: { x: 24, y: 99, width: 152 },
      alignmentGuide: { x1: 44, y1: 88, x2: 140, y2: 52 },
    },
    keyframes: [
      { t: 0, pose: sidePlankBase },
      { t: 0.5, easing: 'sine', pose: sidePlankBreath },
      { t: 1, easing: 'sine', pose: sidePlankBase },
    ],
  },
  crunch: {
    key: 'crunch',
    view: 'side',
    durationMs: 2200,
    isIsometric: false,
    highlight: 'core',
    equipment: 'none',
    caption: 'Eleve os ombros do chão contraindo o abdômen e retorne devagar.',
    staticPeakT: 0.48,
    scene: {
      floorY: 102,
      mat: { x: 22, y: 99, width: 156 },
      staticArrow: { x1: 46, y1: 80, x2: 62, y2: 54, curved: 'M 46 80 Q 48 64 62 54' },
    },
    keyframes: strengthCycle(crunchFlat, crunchUp),
  },
  bicycle_crunch: {
    key: 'bicycle_crunch',
    view: 'side',
    durationMs: 2400,
    isIsometric: false,
    highlight: 'core',
    equipment: 'none',
    caption: 'Alterne cotovelo e joelho opostos em pedalada contínua.',
    staticPeakT: 0.25,
    scene: {
      floorY: 102,
      mat: { x: 22, y: 99, width: 156 },
      staticArrow: { x1: 118, y1: 58, x2: 150, y2: 68 },
    },
    keyframes: [
      { t: 0, pose: bicycleA },
      { t: 0.25, easing: 'sine', pose: bicycleMid },
      { t: 0.5, easing: 'sine', pose: bicycleB },
      { t: 0.75, easing: 'sine', pose: bicycleMid },
      { t: 1, easing: 'sine', pose: bicycleA },
    ],
  },
  leg_raise: {
    key: 'leg_raise',
    view: 'side',
    durationMs: 2500,
    isIsometric: false,
    highlight: 'core',
    equipment: 'none',
    caption: 'Eleve as pernas estendidas até 90° e desça sem tocar o chão.',
    staticPeakT: 0.48,
    scene: {
      floorY: 102,
      mat: { x: 22, y: 99, width: 156 },
      staticArrow: { x1: 162, y1: 78, x2: 120, y2: 34, curved: 'M 162 78 Q 154 46 120 34' },
    },
    keyframes: strengthCycle(legRaiseLow, legRaiseHigh, legRaiseMid),
  },

  // CONDICIONAMENTO
  jumping_jack: {
    key: 'jumping_jack',
    view: 'front',
    durationMs: 1150,
    isIsometric: false,
    highlight: 'cardio',
    equipment: 'none',
    caption: 'Salte abrindo braços e pernas ao mesmo tempo e feche no ritmo.',
    staticPeakT: 0.5,
    scene: {
      floorY: 108,
      staticArrow: { x1: 66, y1: 54, x2: 64, y2: 22, curved: 'M 68 56 Q 52 40 64 22' },
    },
    keyframes: [
      { t: 0, pose: jackClosed },
      { t: 0.24, easing: 'sine', pose: jackMid },
      { t: 0.48, easing: 'sine', pose: jackOpen },
      { t: 0.54, easing: 'linear', pose: jackOpen },
      { t: 0.76, easing: 'sine', pose: jackMid },
      { t: 1, easing: 'sine', pose: jackClosed },
    ],
  },
  high_knees: {
    key: 'high_knees',
    view: 'side',
    durationMs: 1050,
    isIsometric: false,
    highlight: 'cardio',
    equipment: 'none',
    caption: 'Corra no lugar elevando os joelhos alternados na altura do quadril.',
    staticPeakT: 0.0,
    scene: {
      floorY: 108,
      staticArrow: { x1: 140, y1: 84, x2: 140, y2: 56 },
    },
    keyframes: [
      { t: 0, pose: highKneeA },
      { t: 0.25, easing: 'sine', pose: highKneeMid },
      { t: 0.5, easing: 'sine', pose: highKneeB },
      { t: 0.75, easing: 'sine', pose: highKneeMid },
      { t: 1, easing: 'sine', pose: highKneeA },
    ],
  },
  mountain_climber: {
    key: 'mountain_climber',
    view: 'side',
    durationMs: 1100,
    isIsometric: false,
    highlight: 'cardio',
    equipment: 'none',
    caption: 'Em prancha alta, alterne os joelhos em direção ao peito.',
    staticPeakT: 0.0,
    scene: {
      floorY: 102,
      mat: { x: 24, y: 99, width: 152 },
      staticArrow: { x1: 82, y1: 90, x2: 116, y2: 90 },
    },
    keyframes: [
      { t: 0, pose: climberA },
      { t: 0.25, easing: 'sine', pose: climberMid },
      { t: 0.5, easing: 'sine', pose: climberB },
      { t: 0.75, easing: 'sine', pose: climberMid },
      { t: 1, easing: 'sine', pose: climberA },
    ],
  },
  burpee: {
    key: 'burpee',
    view: 'side',
    durationMs: 3100,
    isIsometric: false,
    highlight: 'cardio',
    equipment: 'none',
    caption: 'Agache, leve os pés à prancha, retorne e finalize com salto vertical.',
    staticPeakT: 0.8,
    scene: {
      floorY: 106,
      staticArrow: { x1: 148, y1: 82, x2: 148, y2: 26 },
    },
    keyframes: [
      { t: 0, pose: burpeeStand },
      { t: 0.18, easing: 'inOutCubic', pose: burpeeSquatDown },
      { t: 0.38, easing: 'inOutCubic', pose: burpeePlank },
      { t: 0.48, easing: 'linear', pose: burpeePlank },
      { t: 0.65, easing: 'inOutCubic', pose: burpeeSquatDown },
      { t: 0.8, easing: 'outCubic', pose: burpeeJump },
      { t: 0.9, easing: 'inQuad', pose: burpeeLand },
      { t: 0.97, easing: 'sine', pose: burpeeStand },
      { t: 1, easing: 'linear', pose: burpeeStand },
    ],
  },
};

export const FALLBACK_ANIMATION_KEY = 'squat';

export function hasExerciseAnimation(key: string): boolean {
  return Object.prototype.hasOwnProperty.call(EXERCISE_ANIMATIONS, key);
}

export function getExerciseAnimation(key: string): ExerciseAnimationSpec {
  return EXERCISE_ANIMATIONS[key] ?? EXERCISE_ANIMATIONS[FALLBACK_ANIMATION_KEY];
}

export function sanitizeProgress(t: number): number {
  if (!Number.isFinite(t)) return 0;
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return t;
}

export function sampleExercisePose(key: string, rawT: number): JointPose {
  const spec = getExerciseAnimation(key);
  const t = sanitizeProgress(rawT);
  const frames = spec.keyframes;

  if (frames.length === 0) {
    return squatStand;
  }
  if (t <= frames[0].t) {
    return frames[0].pose;
  }
  const last = frames[frames.length - 1];
  if (t >= last.t) {
    return last.pose;
  }

  for (let i = 0; i < frames.length - 1; i++) {
    const a = frames[i];
    const b = frames[i + 1];
    if (t >= a.t && t <= b.t) {
      const span = b.t - a.t;
      const localU = span <= 0 ? 0 : (t - a.t) / span;
      const easedU = applyEasing(localU, b.easing ?? 'sine');
      return interpolatePose(a.pose, b.pose, easedU);
    }
  }

  return last.pose;
}
