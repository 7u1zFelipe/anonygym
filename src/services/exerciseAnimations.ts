export type Point = readonly [number, number];

export type EasingKind =
  | 'sine'
  | 'inSine'
  | 'outSine'
  | 'outCubic'
  | 'inQuad'
  | 'outQuad'
  | 'inOutQuad'
  | 'inOutCubic'
  | 'smoother'
  | 'linear';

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
  easing?: EasingKind;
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
  /**
   * Continuous parametric FK/IK pose evaluator (0..1).
   * Eliminates chord shrinkage and mid-rep velocity stalls.
   */
  samplePose?: (t: number) => JointPose;
}

// ============================================================================
// BIOMECHANICAL KINEMATICS ENGINE (FK + ANALYTICAL 2-BONE IK + TEMPO CURVES)
// ============================================================================

const DEG = Math.PI / 180;

// Standardized anatomical proportions for 200x120 SVG canvas
const TORSO_LEN = 30;
const NECK_LEN = 13;
const UPPER_ARM = 19;
const FOREARM = 19;
const THIGH = 24;
const SHIN = 23;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, u: number): number {
  return a + (b - a) * u;
}

function lerpPoint(a: Point, b: Point, u: number): Point {
  return [lerp(a[0], b[0], u), lerp(a[1], b[1], u)];
}

function applyEasing(u: number, kind: EasingKind = 'sine'): number {
  const x = clamp(u, 0, 1);
  switch (kind) {
    case 'linear':
      return x;
    case 'inSine':
      return 1 - Math.cos((x * Math.PI) / 2);
    case 'outSine':
      return Math.sin((x * Math.PI) / 2);
    case 'outQuad':
      return 1 - (1 - x) * (1 - x);
    case 'inQuad':
      return x * x;
    case 'inOutQuad':
      return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
    case 'outCubic':
      return 1 - Math.pow(1 - x, 3);
    case 'smoother':
      // Quintic: speed and acceleration both start and end at zero, so no limb snaps into motion.
      return x * x * x * (x * (x * 6 - 15) + 10);
    case 'inOutCubic':
      return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    case 'sine':
    default:
      return -(Math.cos(Math.PI * x) - 1) / 2;
  }
}

/**
 * Computes a point displaced from `origin` by `length` at `angleDeg`
 * (0° = right +X, 90° = down +Y, -90° = up -Y, 180° = left -X).
 */
function offsetPoint(origin: Point, length: number, angleDeg: number): Point {
  const rad = angleDeg * DEG;
  return [origin[0] + Math.cos(rad) * length, origin[1] + Math.sin(rad) * length];
}

/**
 * Forward Kinematics for a 2-segment limb (rigid bone lengths guaranteed 1.00x).
 */
function fkLimb(
  origin: Point,
  len1: number,
  angle1Deg: number,
  len2: number,
  angle2Deg: number
): [Point, Point] {
  const mid = offsetPoint(origin, len1, angle1Deg);
  const end = offsetPoint(mid, len2, angle2Deg);
  return [mid, end];
}

/**
 * Analytical 2-Bone Inverse Kinematics solver.
 * Solves exact middle joint (elbow/knee) between `origin` and `target` while preserving
 * rigid anatomical lengths `len1` and `len2`.
 * `bendSign`: +1 or -1 selects the anatomical joint bend side relative to origin->target.
 */
function solve2BoneIK(
  origin: Point,
  target: Point,
  len1: number,
  len2: number,
  bendSign: 1 | -1
): { mid: Point; end: Point } {
  const dx = target[0] - origin[0];
  const dy = target[1] - origin[1];
  const rawDist = Math.hypot(dx, dy);
  const minDist = Math.abs(len1 - len2) + 0.5;
  const maxDist = len1 + len2 - 0.15;
  const d = clamp(rawDist, minDist, maxDist);

  const baseAngle = rawDist > 0.0001 ? Math.atan2(dy, dx) : 0;
  const cosAlpha = clamp((len1 * len1 + d * d - len2 * len2) / (2 * len1 * d), -1, 1);
  const alpha = Math.acos(cosAlpha);
  const jointAngle = baseAngle + bendSign * alpha;

  const mid: Point = [
    origin[0] + Math.cos(jointAngle) * len1,
    origin[1] + Math.sin(jointAngle) * len1,
  ];
  const end: Point =
    rawDist > maxDist || rawDist < minDist
      ? [origin[0] + Math.cos(baseAngle) * d, origin[1] + Math.sin(baseAngle) * d]
      : target;

  return { mid, end };
}

/**
 * Builds a side-view pose with consistent anatomical depth offset (-2, +1) on back limbs
 * so back-limb bone lengths remain 100% identical to front-limb bone lengths.
 */
const BACK_DX = -2;
const BACK_DY = 1;

function backOrigin(p: Point): Point {
  return [p[0] + BACK_DX, p[1] + BACK_DY];
}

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
    shoulderR: backOrigin(p.shoulder),
    hipL: p.hip,
    hipR: backOrigin(p.hip),
    elbowL: p.elbowL,
    wristL: p.wristL,
    elbowR: p.elbowR ?? backOrigin(p.elbowL),
    wristR: p.wristR ?? backOrigin(p.wristL),
    kneeL: p.kneeL,
    ankleL: p.ankleL,
    kneeR: p.kneeR ?? backOrigin(p.kneeL),
    ankleR: p.ankleR ?? backOrigin(p.ankleL),
    musclePulse: clamp(p.musclePulse ?? 0.3, 0, 1),
  };
}

/**
 * Smooth athletic repetition wave (0 -> 1 -> 0) with zero mid-phase stalls.
 * - `goEnd`: fraction spent moving 0 -> 1
 * - `holdEnd`: fraction ending brief peak contraction hold at 1
 * - `returnEnd`: fraction ending return 1 -> 0 (remaining is brief reset at 0)
 */
function repPhase(
  t: number,
  goEnd: number,
  holdEnd: number,
  returnEnd: number,
  goEase: EasingKind = 'sine',
  returnEase: EasingKind = 'sine'
): number {
  if (t <= 0) return 0;
  if (t < goEnd) {
    return applyEasing(t / goEnd, goEase);
  }
  if (t < holdEnd) {
    return 1;
  }
  if (t < returnEnd) {
    return 1 - applyEasing((t - holdEnd) / (returnEnd - holdEnd), returnEase);
  }
  return 0;
}

/**
 * Evaluates a piecewise scalar segment table without mid-segment stalls.
 */
function evalTrack(
  t: number,
  segs: readonly { t: number; v: number; ease?: EasingKind }[]
): number {
  if (t <= segs[0].t) return segs[0].v;
  const last = segs[segs.length - 1];
  if (t >= last.t) return last.v;
  for (let i = 0; i < segs.length - 1; i++) {
    const a = segs[i];
    const b = segs[i + 1];
    if (t >= a.t && t <= b.t) {
      const span = b.t - a.t;
      const u = span <= 0 ? 0 : (t - a.t) / span;
      return lerp(a.v, b.v, applyEasing(u, b.ease ?? 'linear'));
    }
  }
  return last.v;
}

function makeSpec(
  base: Omit<ExerciseAnimationSpec, 'keyframes'> & { samplePose: (t: number) => JointPose }
): ExerciseAnimationSpec {
  const p0 = base.samplePose(0);
  const pPeak = base.samplePose(base.staticPeakT);
  const p1 = base.samplePose(1);
  const peakT = clamp(base.staticPeakT, 0.05, 0.95);
  return {
    ...base,
    keyframes:
      base.staticPeakT <= 0.02 || base.staticPeakT >= 0.98
        ? [
            { t: 0, pose: p0 },
            { t: 0.5, pose: base.samplePose(0.5) },
            { t: 1, pose: p1 },
          ]
        : [
            { t: 0, pose: p0 },
            { t: peakT, pose: pPeak },
            { t: 1, pose: p1 },
          ],
  };
}

// ============================================================================
// SHARED RIGID PLANK LEVER BUILDER (PUSHUPS & SPHINX)
// ============================================================================

/**
 * Pivots a completely rigid straight body (toes -> knee -> hip -> shoulder -> head)
 * around anchored toes, solving the arms with exact 2-bone IK to anchored hands.
 */
function buildPlankPushupPose(params: {
  ankle: Point;
  wrist: Point;
  bodyAngleDeg: number; // angle from ankle toward shoulder (e.g. -22° = inclined up-right)
  pulse: number;
  armBendSign?: 1 | -1;
}): JointPose {
  const { ankle, wrist, bodyAngleDeg, pulse, armBendSign = -1 } = params;
  const knee = offsetPoint(ankle, SHIN, bodyAngleDeg);
  const hip = offsetPoint(knee, THIGH, bodyAngleDeg);
  const shoulder = offsetPoint(hip, TORSO_LEN, bodyAngleDeg);
  const head = offsetPoint(shoulder, NECK_LEN, bodyAngleDeg - 4);

  const arm = solve2BoneIK(shoulder, wrist, UPPER_ARM, FOREARM, armBendSign);

  return sidePose({
    head,
    shoulder,
    hip,
    elbowL: arm.mid,
    wristL: arm.end,
    kneeL: knee,
    ankleL: ankle,
    musclePulse: pulse,
  });
}

// ============================================================================
// INDIVIDUAL BIOMECHANICAL POSE SOLVERS (ALL 41 EXERCISES)
// ============================================================================

// --- 1. PUSHUP (Controlled eccentric down -> brief bottom -> crisp press up) ---
function samplePushup(t: number): JointPose {
  const p = repPhase(t, 0.48, 0.54, 0.90, 'sine', 'smoother');
  return buildPlankPushupPose({
    ankle: [44, 98],
    wrist: [115, 98], // stacked directly under shoulders at top, under chest at bottom
    bodyAngleDeg: lerp(-27, -8, p),
    pulse: lerp(0.2, 1.0, p),
    armBendSign: 1, // elbow bends cleanly backward above the mat
  });
}

// --- 2. INCLINE PUSHUP (Hands on elevated bench, full lockout >=150° & natural ~64° bottom bend) ---
function sampleInclinePushup(t: number): JointPose {
  const p = repPhase(t, 0.48, 0.54, 0.90, 'sine', 'smoother');
  return buildPlankPushupPose({
    ankle: [44, 98],
    wrist: [128, 72], // hands locked on bench top edge
    bodyAngleDeg: lerp(-42, -29, p), // top dist=37.0px (154° lockout), bottom dist=20.2px (64° flexion)
    pulse: lerp(0.2, 1.0, p),
    armBendSign: 1, // elbows track cleanly backward beside ribcage
  });
}

// --- 3. DECLINE PUSHUP (Feet elevated on bench, rigid plank descending toward floor) ---
function sampleDeclinePushup(t: number): JointPose {
  const p = repPhase(t, 0.48, 0.54, 0.90, 'sine', 'smoother');
  return buildPlankPushupPose({
    ankle: [46, 70],
    wrist: [120, 98], // hands stacked vertically under shoulders
    bodyAngleDeg: lerp(-6, 10, p),
    pulse: lerp(0.2, 1.0, p),
    armBendSign: 1, // elbows bend cleanly backward above mat
  });
}

// --- 4. DIAMOND PUSHUP (Hands tight under sternum, elbows tucked tightly back) ---
function sampleDiamondPushup(t: number): JointPose {
  const p = repPhase(t, 0.48, 0.54, 0.90, 'sine', 'smoother');
  return buildPlankPushupPose({
    ankle: [44, 98],
    wrist: [108, 98], // noticeably closer under lower sternum than standard pushup
    bodyAngleDeg: lerp(-26, -9, p),
    pulse: lerp(0.2, 1.0, p),
    armBendSign: 1,
  });
}

// --- 5. DUMBBELL FLOOR PRESS (Supine, elbows gently touch mat, vertical press up) ---
function sampleDumbbellPress(t: number): JointPose {
  // Concentric push up (38%), brief lockout (10%), controlled eccentric lower (44%)
  const p = repPhase(t, 0.38, 0.48, 0.92, 'smoother', 'sine');
  const head: Point = [44, 89];
  const shoulder: Point = [60, 91];
  const hip: Point = [90, 92];
  const ankle: Point = [120, 98]; // knees comfortably bent (~90°) with heels flat on mat
  const leg = solve2BoneIK(hip, ankle, THIGH, SHIN, -1);

  // True monotonic 3D arc projection: upper arm starts flared ~55° out toward viewer resting on mat
  // (projected 10.9px) and rotates smoothly up to vertical 19.0px lockout with zero mid-rep shrinkage!
  const uArmProjLen = lerp(10.9, UPPER_ARM, p);
  const uArmAngle = lerp(22, -88, p);
  const elbow: Point = offsetPoint(shoulder, uArmProjLen, uArmAngle);
  const wrist: Point = offsetPoint(elbow, FOREARM, lerp(-90, -88, p));

  return sidePose({
    head,
    shoulder,
    hip,
    elbowL: elbow,
    wristL: wrist,
    kneeL: leg.mid,
    ankleL: leg.end,
    musclePulse: lerp(0.25, 1.0, p),
  });
}

// --- 6. ELASTIC CHEST FLY (Front view, true 3D cosine horizontal adduction arc) ---
function sampleElasticChestFly(t: number): JointPose {
  const p = repPhase(t, 0.38, 0.50, 0.92, 'smoother', 'sine');
  // Sweep horizontal adduction angle smoothly from 10° (open) to 82° (closed in front of chest)
  const theta = lerp(10, 82, p) * DEG;
  const projScale = 0.28 + 0.72 * Math.cos(theta); // true 3D foreshortening as arms come forward
  const elbowReach = 18 * projScale;
  const wristReach = 35 * projScale;
  const elbowDrop = lerp(5, 10, Math.sin(theta));
  const wristDrop = lerp(3, 8, Math.sin(theta));

  const shoulderL: Point = [88, 36];
  const shoulderR: Point = [112, 36];

  return {
    head: [100, 22],
    shoulderL,
    shoulderR,
    hipL: [93, 66],
    hipR: [107, 66],
    elbowL: [shoulderL[0] - elbowReach, shoulderL[1] + elbowDrop],
    wristL: [shoulderL[0] - wristReach, shoulderL[1] + wristDrop],
    elbowR: [shoulderR[0] + elbowReach, shoulderR[1] + elbowDrop],
    wristR: [shoulderR[0] + wristReach, shoulderR[1] + wristDrop],
    kneeL: [92, 86],
    ankleL: [90, 105],
    kneeR: [108, 86],
    ankleR: [110, 105],
    musclePulse: lerp(0.2, 1.0, p),
  };
}

// --- 7. PIKE PUSHUP (Inverted V, feet & hands locked on mat, head dives ahead of hands) ---
function samplePikePushup(t: number): JointPose {
  const p = repPhase(t, 0.48, 0.54, 0.90, 'sine', 'smoother');
  const ankle: Point = [62, 98];
  const wrist: Point = [118, 98];

  // Straight legs pivot cleanly around anchored feet [62, 98]
  const legAngle = lerp(-70, -50, p);
  const knee = offsetPoint(ankle, SHIN, legAngle);
  const hip = offsetPoint(knee, THIGH, legAngle);

  // Rigid 30px torso angles downward as head dives forward into tripod ahead of hands
  const torsoAngle = lerp(24, 38, p);
  const shoulder = offsetPoint(hip, TORSO_LEN, torsoAngle);
  const head = offsetPoint(shoulder, NECK_LEN, torsoAngle + 4);
  const arm = solve2BoneIK(shoulder, wrist, UPPER_ARM, FOREARM, 1);

  return sidePose({
    head,
    shoulder,
    hip,
    elbowL: arm.mid,
    wristL: arm.end,
    kneeL: knee,
    ankleL: ankle,
    musclePulse: lerp(0.2, 1.0, p),
  });
}

// --- 8. SHOULDER PRESS (Front view, dumbbells from ears pressed smoothly overhead) ---
function sampleShoulderPress(t: number): JointPose {
  const p = repPhase(t, 0.38, 0.48, 0.92, 'smoother', 'sine');
  const shoulderL: Point = [88, 42];
  const shoulderR: Point = [112, 42];

  // Wrist presses smoothly along slight inward overhead arc; 2-bone IK keeps rigid arms
  const wristLTarget: Point = [lerp(66, 82, p), lerp(36, 10, p)];
  const wristRTarget: Point = [lerp(134, 118, p), lerp(36, 10, p)];
  const armL = solve2BoneIK(shoulderL, wristLTarget, UPPER_ARM, FOREARM, -1);
  const armR = solve2BoneIK(shoulderR, wristRTarget, UPPER_ARM, FOREARM, 1);

  return {
    head: [100, 29],
    shoulderL,
    shoulderR,
    hipL: [93, 72],
    hipR: [107, 72],
    elbowL: armL.mid,
    wristL: armL.end,
    elbowR: armR.mid,
    wristR: armR.end,
    kneeL: [92, 91],
    ankleL: [90, 108],
    kneeR: [108, 91],
    ankleR: [110, 108],
    musclePulse: lerp(0.25, 1.0, p),
  };
}

// --- 9, 10, 11. LATERAL RAISES (Pure FK circular arc — zero mid-rep stall!) ---
function sampleLateralRaiseCore(p: number): JointPose {
  const shoulderL: Point = [88, 36];
  const shoulderR: Point = [112, 36];

  // Left arm sweeps from 102° (down beside hip) up to 178° (parallel to floor at shoulder level)
  // Soft 12° elbow bend maintained naturally throughout
  const uAngleL = lerp(102, 178, p);
  const fAngleL = uAngleL - 10;
  const [elbowL, wristL] = fkLimb(shoulderL, UPPER_ARM, uAngleL, FOREARM, fAngleL);

  const uAngleR = lerp(78, 2, p);
  const fAngleR = uAngleR + 10;
  const [elbowR, wristR] = fkLimb(shoulderR, UPPER_ARM, uAngleR, FOREARM, fAngleR);

  return {
    head: [100, 22],
    shoulderL,
    shoulderR,
    hipL: [93, 66],
    hipR: [107, 66],
    elbowL,
    wristL,
    elbowR,
    wristR,
    kneeL: [92, 86],
    ankleL: [90, 105],
    kneeR: [108, 86],
    ankleR: [110, 105],
    musclePulse: lerp(0.18, 1.0, p),
  };
}

function sampleLateralRaise(t: number): JointPose {
  // Smooth athletic raise (38%), brief top control (12%), controlled slower eccentric (46%)
  const p = repPhase(t, 0.38, 0.50, 0.96, 'smoother', 'sine');
  return sampleLateralRaiseCore(p);
}

function sampleLateralRaiseLight(t: number): JointPose {
  // Instructions: "Eleve até a altura dos ombros, segure 1 segundo no topo e desça devagar."
  const p = repPhase(t, 0.28, 0.60, 0.96, 'smoother', 'sine');
  return sampleLateralRaiseCore(p);
}

// --- 12. TRICEP DIP (Hands locked on bench edge, heels locked on floor, elbows bend straight back) ---
function sampleTricepDip(t: number): JointPose {
  const p = repPhase(t, 0.46, 0.54, 0.92, 'sine', 'smoother');
  const wrist: Point = [72, 68]; // anchored on bench edge
  const ankle: Point = [110, 102]; // heels locked on floor

  // Upright torso descends vertically close to bench edge
  const shoulder: Point = [lerp(82, 86, p), lerp(34, 54, p)];
  const hip: Point = [shoulder[0] + 2, shoulder[1] + TORSO_LEN];
  const head: Point = [shoulder[0] + 2, shoulder[1] - NECK_LEN];

  const arm = solve2BoneIK(shoulder, wrist, UPPER_ARM, FOREARM, 1); // elbow bends cleanly backward
  const leg = solve2BoneIK(hip, ankle, THIGH, SHIN, -1); // knees bend cleanly upward

  return sidePose({
    head,
    shoulder,
    hip,
    elbowL: arm.mid,
    wristL: arm.end,
    kneeL: leg.mid,
    ankleL: leg.end,
    musclePulse: lerp(0.2, 1.0, p),
  });
}

// --- 13. SPHINX PUSHUP (Forearms flat on mat -> press straight up to high plank, hands locked) ---
function sampleSphinxPushup(t: number): JointPose {
  // Concentric press up (38%), brief top plank (10%), controlled lower back to forearms (46%)
  const p = repPhase(t, 0.38, 0.48, 0.94, 'smoother', 'sine');
  const ankle: Point = [44, 98];
  const wrist: Point = [132, 97]; // hands anchored ahead on mat

  // Rigid straight plank pivots cleanly around toes as elbows lift from mat to straight arms
  const bodyAngle = lerp(-13, -25, p);
  const knee = offsetPoint(ankle, SHIN, bodyAngle);
  const hip = offsetPoint(knee, THIGH, bodyAngle);
  const shoulder = offsetPoint(hip, TORSO_LEN, bodyAngle);
  const head = offsetPoint(shoulder, NECK_LEN, bodyAngle - 3);

  const arm = solve2BoneIK(shoulder, wrist, UPPER_ARM, FOREARM, 1);

  return sidePose({
    head,
    shoulder,
    hip,
    elbowL: arm.mid,
    wristL: arm.end,
    kneeL: knee,
    ankleL: ankle,
    musclePulse: lerp(0.25, 1.0, p),
  });
}

// --- 14. OVERHEAD TRICEP EXTENSION (Fixed vertical upper arm, forearm sweeps BEHIND head!) ---
function sampleOverheadTricepExt(t: number): JointPose {
  const p = repPhase(t, 0.38, 0.48, 0.94, 'smoother', 'sine');
  const hip: Point = [96, 73];
  const shoulder: Point = [98, 46];
  const head: Point = [100, 34];
  const leg = solve2BoneIK(hip, [98, 106], 18, 17, -1); // standing grounded on floorY=108

  // Upper arm stays locked vertical pointing up (-86°);
  // forearm rotates BEHIND the head from 142° -> 207° (back-up behind head!) -> 272° (-88° straight overhead!)
  // Top wrist lands at y=14 so even the vertical dumbbell top cap (y-9=5) stays cleanly inside viewBox!
  const forearmAngle = lerp(142, 272, p);
  const [elbow, wrist] = fkLimb(shoulder, 16, -86, 16, forearmAngle);

  return sidePose({
    head,
    shoulder,
    hip,
    elbowL: elbow,
    wristL: wrist,
    kneeL: leg.mid,
    ankleL: leg.end,
    musclePulse: lerp(0.2, 1.0, p),
  });
}

// --- 15. SUPERMAN (Prone simultaneous chest/arms + legs lift, authentic 2.0s isometric hold) ---
function sampleSuperman(t: number): JointPose {
  // Instructions: "Segure por 2 segundos contraindo lombar e glúteos, depois desça devagar."
  // durationMs = 4400 -> hold span (0.66 - 0.20) = 0.46 * 4.4s = 2.02s!
  const p = repPhase(t, 0.2, 0.66, 0.94, 'sine', 'sine');
  const hip: Point = [96, 94]; // pelvis anchored on mat

  const torsoAngle = lerp(-4, -28, p);
  const shoulder = offsetPoint(hip, TORSO_LEN, torsoAngle);
  const head = offsetPoint(shoulder, NECK_LEN, torsoAngle - 6);
  const [elbow, wrist] = fkLimb(shoulder, UPPER_ARM, torsoAngle - 6, FOREARM, torsoAngle - 10);

  const legAngle = lerp(183, 206, p);
  const [knee, ankle] = fkLimb(hip, THIGH, legAngle, SHIN, legAngle + 4);

  return sidePose({
    head,
    shoulder,
    hip,
    elbowL: elbow,
    wristL: wrist,
    kneeL: knee,
    ankleL: ankle,
    musclePulse: lerp(0.15, 1.0, p),
  });
}

// --- 16. REVERSE SNOW ANGEL (Top-down view, pure FK wide semicircle — zero stall!) ---
function sampleReverseSnowAngel(t: number): JointPose {
  const p = repPhase(t, 0.42, 0.54, 0.94, 'sine', 'sine');
  const shoulderL: Point = [88, 45];
  const shoulderR: Point = [112, 45];

  // Sweeps continuously from overhead (-102° / -78°) through wide T-pose (180° / 0°) down to hips (108° / 72°)
  const uAngleL = lerp(-102, -252, p); // counter-clockwise around left side: -102 -> -180 -> -252 (= +108°)
  const [elbowL, wristL] = fkLimb(shoulderL, 18, uAngleL, 18, uAngleL + 8);

  const uAngleR = lerp(-78, 72, p); // clockwise around right side: -78 -> 0 -> +72°
  const [elbowR, wristR] = fkLimb(shoulderR, 18, uAngleR, 18, uAngleR - 8);

  return {
    head: [100, 31],
    shoulderL,
    shoulderR,
    hipL: [92, 74],
    hipR: [108, 74],
    elbowL,
    wristL,
    elbowR,
    wristR,
    kneeL: [92, 94],
    ankleL: [92, 111],
    kneeR: [108, 94],
    ankleR: [108, 111],
    musclePulse: lerp(0.2, 1.0, p),
  };
}

// --- 17 & 18. BENT-OVER ROWS (Hinged flat spine, pull cleanly toward hip line) ---
function sampleBentRowCore(p: number): JointPose {
  const hip: Point = [84, 65];
  const ankle: Point = [90, 105];
  const leg = solve2BoneIK(hip, ankle, THIGH, SHIN, -1); // soft athletic knee bend

  const torsoAngle = -34; // hinged ~34° above horizontal
  const shoulder = offsetPoint(hip, TORSO_LEN, torsoAngle);
  const head = offsetPoint(shoulder, NECK_LEN, torsoAngle + 4);

  // Pulls weight slightly backward toward hip line while elbow drives high behind back
  const wristTarget: Point = [lerp(111, 94, p), lerp(85, 67, p)];
  const arm = solve2BoneIK(shoulder, wristTarget, UPPER_ARM, FOREARM, 1);

  return sidePose({
    head,
    shoulder,
    hip,
    elbowL: arm.mid,
    wristL: arm.end,
    kneeL: leg.mid,
    ankleL: leg.end,
    musclePulse: lerp(0.2, 1.0, p),
  });
}

function sampleBackpackRow(t: number): JointPose {
  // Instructions: "Segure 1 segundo no pico de contração e estenda devagar." (durationMs=3000 -> ~0.96s hold)
  const p = repPhase(t, 0.28, 0.60, 0.94, 'smoother', 'sine');
  return sampleBentRowCore(p);
}

function sampleDumbbellRow(t: number): JointPose {
  const p = repPhase(t, 0.38, 0.48, 0.94, 'smoother', 'sine');
  return sampleBentRowCore(p);
}

// --- 19. SEATED BAND ROW (Seated upright, pull elbows straight back, rigid arms) ---
function sampleSeatedBandRow(t: number): JointPose {
  const p = repPhase(t, 0.38, 0.50, 0.94, 'smoother', 'sine');
  const hip: Point = [66, 94];
  const knee: Point = [94, 93];
  const ankle: Point = [132, 95];

  // Subtle natural trunk upright bracing (-82° slightly leaning -> -94° chest proud on pull)
  const torsoAngle = lerp(-82, -94, p);
  const shoulder = offsetPoint(hip, TORSO_LEN, torsoAngle);
  const head = offsetPoint(shoulder, NECK_LEN, torsoAngle);

  // Hands pull horizontally from extended toward feet back to lower ribs
  const wristTarget: Point = [lerp(106, 72, p), lerp(72, 77, p)];
  const arm = solve2BoneIK(shoulder, wristTarget, UPPER_ARM, FOREARM, 1);

  return sidePose({
    head,
    shoulder,
    hip,
    elbowL: arm.mid,
    wristL: arm.end,
    kneeL: knee,
    ankleL: ankle,
    musclePulse: lerp(0.2, 1.0, p),
  });
}

// --- 20. PULLUP (Front view, hands welded to bar, chin clears bar, rigid IK arms) ---
function samplePullup(t: number): JointPose {
  const p = repPhase(t, 0.36, 0.48, 0.94, 'smoother', 'sine');
  const wristL: Point = [70, 16];
  const wristR: Point = [130, 16];

  const shoulderY = lerp(49, 26, p); // dist(88,49 -> 70,16) = 37.6px <= 37.85px -> hands welded to bar!
  const shoulderL: Point = [88, shoulderY];
  const shoulderR: Point = [112, shoulderY];
  const armL = solve2BoneIK(shoulderL, wristL, UPPER_ARM, FOREARM, -1);
  const armR = solve2BoneIK(shoulderR, wristR, UPPER_ARM, FOREARM, 1);

  const hipY = shoulderY + TORSO_LEN;
  const kneeY = hipY + 18;
  const ankleY = kneeY + 16;

  return {
    head: [100, shoulderY - 12],
    shoulderL,
    shoulderR,
    hipL: [93, hipY],
    hipR: [107, hipY],
    elbowL: armL.mid,
    wristL: armL.end,
    elbowR: armR.mid,
    wristR: armR.end,
    kneeL: [93, kneeY],
    ankleL: [92, ankleY],
    kneeR: [107, kneeY],
    ankleR: [108, ankleY],
    musclePulse: lerp(0.2, 1.0, p),
  };
}

// --- 21, 22, 23. BICEPS CURLS (Locked upper arm, pure FK circular forearm arc!) ---
function sampleCurlCore(p: number): JointPose {
  const shoulder: Point = [96, 36];
  const hip: Point = [96, 36 + TORSO_LEN];
  const head: Point = [97, 23];
  const knee: Point = [97, hip[1] + 21];
  const ankle: Point = [96, knee[1] + 19];

  // Upper arm stays fixed vertically beside torso (86°); forearm arcs 138° smoothly
  const forearmAngle = lerp(84, -52, p);
  const [elbow, wrist] = fkLimb(shoulder, UPPER_ARM, 86, FOREARM, forearmAngle);

  return sidePose({
    head,
    shoulder,
    hip,
    elbowL: elbow,
    wristL: wrist,
    kneeL: knee,
    ankleL: ankle,
    musclePulse: lerp(0.15, 1.0, p),
  });
}

function sampleResistanceCurl(t: number): JointPose {
  // Instructions: "contraindo o bíceps no topo por 1 segundo e desça devagar." (durationMs=3000 -> ~0.96s hold)
  const p = repPhase(t, 0.28, 0.60, 0.96, 'smoother', 'sine');
  return sampleCurlCore(p);
}

function sampleDumbbellOrBandCurl(t: number): JointPose {
  const p = repPhase(t, 0.38, 0.48, 0.94, 'smoother', 'sine');
  return sampleCurlCore(p);
}

// --- 24. CHIN-UP (Supinated narrower grip, authentic 3.0s slow controlled eccentric!) ---
function sampleChinup(t: number): JointPose {
  // Instructions: "Puxe o corpo para cima... Desça controladamente em 3 segundos."
  // durationMs = 4600 -> return span (0.96 - 0.30) = 0.66 * 4.6s = 3.04s!
  const p = repPhase(t, 0.22, 0.30, 0.96, 'smoother', 'sine');
  const wristL: Point = [80, 16];
  const wristR: Point = [120, 16];

  const shoulderY = lerp(49, 26, p);
  const shoulderL: Point = [88, shoulderY];
  const shoulderR: Point = [112, shoulderY];
  const armL = solve2BoneIK(shoulderL, wristL, UPPER_ARM, FOREARM, -1);
  const armR = solve2BoneIK(shoulderR, wristR, UPPER_ARM, FOREARM, 1);

  const hipY = shoulderY + TORSO_LEN;
  const kneeY = hipY + 18;
  const ankleY = kneeY + 16;

  return {
    head: [100, shoulderY - 12],
    shoulderL,
    shoulderR,
    hipL: [93, hipY],
    hipR: [107, hipY],
    elbowL: armL.mid,
    wristL: armL.end,
    elbowR: armR.mid,
    wristR: armR.end,
    kneeL: [93, kneeY],
    ankleL: [92, ankleY],
    kneeR: [107, kneeY],
    ankleR: [108, ankleY],
    musclePulse: lerp(0.2, 1.0, p),
  };
}

// --- 25. SQUAT (Feet locked, hips back & down, exact 2-bone IK legs, arms counterbalance) ---
function sampleSquat(t: number): JointPose {
  const p = repPhase(t, 0.48, 0.54, 0.90, 'sine', 'smoother');
  const ankle: Point = [102, 105];

  // Hips sit back AND down cleanly; knees track naturally forward via 2-bone IK (bendSign = -1 = forward +X)
  const hip: Point = [lerp(98, 76, p), lerp(59, 80, p)];
  const leg = solve2BoneIK(hip, ankle, THIGH, SHIN, -1);

  // Neutral spine hinges forward ~32° during descent
  const torsoAngle = lerp(-92, -62, p);
  const shoulder = offsetPoint(hip, TORSO_LEN, torsoAngle);
  const head = offsetPoint(shoulder, NECK_LEN, torsoAngle - 6);

  // Arms swing forward smoothly as counterbalance
  const uArmAngle = lerp(84, 6, p);
  const [elbow, wrist] = fkLimb(shoulder, UPPER_ARM, uArmAngle, FOREARM, uArmAngle - 6);

  return sidePose({
    head,
    shoulder,
    hip,
    elbowL: elbow,
    wristL: wrist,
    kneeL: leg.mid,
    ankleL: leg.end,
    musclePulse: lerp(0.15, 1.0, p),
  });
}

// --- 26. GOBLET SQUAT (Same exact IK squat with vertical dumbbell held at chest) ---
function sampleGobletSquat(t: number): JointPose {
  const p = repPhase(t, 0.48, 0.54, 0.90, 'sine', 'smoother');
  const ankle: Point = [102, 105];
  const hip: Point = [lerp(98, 76, p), lerp(59, 80, p)];
  const leg = solve2BoneIK(hip, ankle, THIGH, SHIN, -1);

  // Slightly more upright torso for goblet squat
  const torsoAngle = lerp(-92, -68, p);
  const shoulder = offsetPoint(hip, TORSO_LEN, torsoAngle);
  const head = offsetPoint(shoulder, NECK_LEN, torsoAngle - 6);

  // Elbows tucked down-forward holding dumbbell right at sternum
  const wristTarget: Point = [shoulder[0] + 15, shoulder[1] + 9];
  const arm = solve2BoneIK(shoulder, wristTarget, UPPER_ARM, FOREARM, 1);

  return sidePose({
    head,
    shoulder,
    hip,
    elbowL: arm.mid,
    wristL: arm.end,
    kneeL: leg.mid,
    ankleL: leg.end,
    musclePulse: lerp(0.2, 1.0, p),
  });
}

// --- 27. ALTERNATING LUNGE (Right step & 90° drop -> stand -> Left step & 90° drop, ZERO swap seam) ---
function sampleLunge(t: number): JointPose {
  // Two symmetric halves: [0..0.5] front leg = L, [0.5..1.0] front leg = R.
  // Both halves start and end in the IDENTICAL standing pose (stepPhase=0, dropPhase=0) -> 0.0px seam!
  const isSecondHalf = t >= 0.5 && t < 1.0;
  const localT = t >= 0.5 ? (t - 0.5) * 2 : t * 2;

  const stepPhase = repPhase(localT, 0.34, 0.62, 0.92, 'smoother', 'smoother');
  const dropPhase = repPhase(localT, 0.44, 0.54, 0.88, 'sine', 'smoother');

  const hip: Point = [100, lerp(59, 78, dropPhase)];
  const hipR = backOrigin(hip);
  const torsoAngle = lerp(-90, -84, dropPhase);
  const shoulder = offsetPoint(hip, TORSO_LEN, torsoAngle);
  const shoulderR = backOrigin(shoulder);
  const head = offsetPoint(shoulder, NECK_LEN, torsoAngle);

  const frontAnkleX = lerp(100, 126, stepPhase);
  const rearAnkleX = lerp(100, 72, stepPhase);
  const rearAnkleY = lerp(105, 102, dropPhase);

  const ankleLTarget: Point = isSecondHalf ? [rearAnkleX, rearAnkleY] : [frontAnkleX, 105];
  const ankleRTarget: Point = isSecondHalf
    ? backOrigin([frontAnkleX, 105])
    : backOrigin([rearAnkleX, rearAnkleY]);

  const legL = solve2BoneIK(hip, ankleLTarget, THIGH, SHIN, -1);
  const legR = solve2BoneIK(hipR, ankleRTarget, THIGH, SHIN, -1);

  // Symmetric arms at standing (u=90°, f=82°), swinging gently opposite to legs during lunge
  const armLSwing = isSecondHalf ? -1 : 1;
  const [elbowL, wristL] = fkLimb(
    shoulder,
    UPPER_ARM,
    90 + armLSwing * 14 * dropPhase,
    FOREARM,
    82 - (32 + armLSwing * 6) * dropPhase
  );
  const [elbowR, wristR] = fkLimb(
    shoulderR,
    UPPER_ARM,
    90 - armLSwing * 14 * dropPhase,
    FOREARM,
    82 - (32 - armLSwing * 6) * dropPhase
  );

  return sidePose({
    head,
    shoulder,
    hip,
    elbowL,
    wristL,
    elbowR,
    wristR,
    kneeL: legL.mid,
    ankleL: legL.end,
    kneeR: legR.mid,
    ankleR: legR.end,
    musclePulse: lerp(0.15, 1.0, dropPhase),
  });
}

// --- 28. WALL SIT (Strict 90° isometric hold, zero joint drift) ---
function sampleWallSit(t: number): JointPose {
  const breath = 0.5 - 0.5 * Math.cos(2 * Math.PI * t);
  const hip: Point = [74, 80];
  const shoulder: Point = [74 + breath * 0.4, 80 - TORSO_LEN - breath * 0.3];
  const head: Point = [76, shoulder[1] - NECK_LEN];
  const knee: Point = [74 + THIGH, 80]; // strictly horizontal thigh
  const ankle: Point = [knee[0], 80 + SHIN]; // strictly vertical shin (90° knee)
  const [elbow, wrist] = fkLimb(shoulder, UPPER_ARM, 62, FOREARM, 20);

  return sidePose({
    head,
    shoulder,
    hip,
    elbowL: elbow,
    wristL: wrist,
    kneeL: knee,
    ankleL: ankle,
    musclePulse: lerp(0.72, 1.0, breath),
  });
}

// --- 29. BULGARIAN SPLIT SQUAT (Rear foot welded on bench, front foot welded on floor) ---
function sampleBulgarianSquat(t: number): JointPose {
  const p = repPhase(t, 0.48, 0.54, 0.90, 'sine', 'smoother');
  const frontAnkle: Point = [120, 105];
  const rearAnkle: Point = [58, 72]; // anchored solidly on bench

  const hip: Point = [lerp(101, 96, p), lerp(64, 80, p)];
  const hipR = backOrigin(hip);
  const torsoAngle = lerp(-86, -74, p);
  const shoulder = offsetPoint(hip, TORSO_LEN, torsoAngle);
  const head = offsetPoint(shoulder, NECK_LEN, torsoAngle - 4);

  const frontLeg = solve2BoneIK(hip, frontAnkle, THIGH, SHIN, -1);
  const rearLeg = solve2BoneIK(hipR, rearAnkle, THIGH, SHIN, -1);

  const [elbow, wrist] = fkLimb(shoulder, UPPER_ARM, lerp(86, 78, p), FOREARM, lerp(72, 48, p));

  return sidePose({
    head,
    shoulder,
    hip,
    elbowL: elbow,
    wristL: wrist,
    kneeL: frontLeg.mid,
    ankleL: frontLeg.end,
    kneeR: rearLeg.mid,
    ankleR: rearLeg.end,
    musclePulse: lerp(0.2, 1.0, p),
  });
}

// --- 30. GLUTE BRIDGE (Supine hip thrust to straight shoulder-hip-knee line + 1s squeeze) ---
function sampleGluteBridge(t: number): JointPose {
  // Instructions: "Contraia fortemente os glúteos no topo por 1 segundo e desça devagar." (durationMs=3000 -> ~0.96s hold)
  const p = repPhase(t, 0.28, 0.60, 0.94, 'smoother', 'sine');
  const head: Point = [46, 90];
  const shoulder: Point = [62, 92];
  const ankle: Point = [114, 98]; // heels tucked close to glutes so shins stay vertical at top!

  // Rigid 30px torso pivots smoothly around anchored shoulder [62, 92] -> straight line to knee!
  const torsoAngle = lerp(3, -22, p);
  const hip = offsetPoint(shoulder, TORSO_LEN, torsoAngle);
  const leg = solve2BoneIK(hip, ankle, THIGH, SHIN, -1);

  return sidePose({
    head,
    shoulder,
    hip,
    elbowL: [80, 96],
    wristL: [99, 96],
    kneeL: leg.mid,
    ankleL: leg.end,
    musclePulse: lerp(0.15, 1.0, p),
  });
}

// --- 31. SINGLE LEG GLUTE BRIDGE (One leg extended strictly straight in line with torso) ---
function sampleSingleLegBridge(t: number): JointPose {
  const p = repPhase(t, 0.34, 0.54, 0.94, 'smoother', 'sine');
  const head: Point = [46, 90];
  const shoulder: Point = [62, 92];
  const ankleL: Point = [114, 98];

  const torsoAngle = lerp(3, -22, p);
  const hip = offsetPoint(shoulder, TORSO_LEN, torsoAngle);
  const hipR = backOrigin(hip);
  const plantedLeg = solve2BoneIK(hip, ankleL, THIGH, SHIN, -1);

  // Extended leg stays strictly aligned along the raised shoulder->hip->knee line
  const extAngle = lerp(-24, -22, p);
  const [kneeR, ankleR] = fkLimb(hipR, THIGH, extAngle, SHIN, extAngle);

  return sidePose({
    head,
    shoulder,
    hip,
    elbowL: [80, 96],
    wristL: [99, 96],
    kneeL: plantedLeg.mid,
    ankleL: plantedLeg.end,
    kneeR,
    ankleR,
    musclePulse: lerp(0.2, 1.0, p),
  });
}

// --- 32. DONKEY KICK (4-point stance, locked 90° knee bend, smooth FK hip extension!) ---
function sampleDonkeyKick(t: number): JointPose {
  const p = repPhase(t, 0.38, 0.50, 0.94, 'smoother', 'sine');
  const hip: Point = [86, 73];
  const hipR = backOrigin(hip);
  const shoulder = offsetPoint(hip, TORSO_LEN, -15); // [115, 65.2] natural 4-point alignment
  const head = offsetPoint(shoulder, NECK_LEN, -24);

  // Supporting arms nearly straight down to mat; supporting leg kneeling with exact THIGH/SHIN lengths
  const arm = solve2BoneIK(shoulder, [119, 98], UPPER_ARM, FOREARM, 1);
  const supportKnee: Point = [hipR[0], hipR[1] + THIGH]; // kneeling right on mat (y=98)
  const supportAnkle: Point = [supportKnee[0] - SHIN, supportKnee[1]];

  // Working leg maintains strict 90° knee bend while hip extends cleanly back and upward!
  const thighAngle = lerp(90, 196, p); // 90° (vertical down) -> 196° (extended slightly above horizontal)
  const shinAngle = thighAngle + 90; // strict 90° knee bend -> heel drives straight toward ceiling!
  const [kneeL, ankleL] = fkLimb(hip, THIGH, thighAngle, SHIN, shinAngle);

  return sidePose({
    head,
    shoulder,
    hip,
    elbowL: arm.mid,
    wristL: arm.end,
    kneeL,
    ankleL,
    kneeR: supportKnee,
    ankleR: supportAnkle,
    musclePulse: lerp(0.2, 1.0, p),
  });
}

// --- 33. PLANK (Strict straight isometric line, subtle breathing only) ---
function samplePlank(t: number): JointPose {
  const breath = 0.5 - 0.5 * Math.cos(2 * Math.PI * t);
  const ankle: Point = [44, 98];
  const bodyAngle = -14; // straight rigid line from toes to shoulders
  const knee = offsetPoint(ankle, SHIN, bodyAngle);
  const hip = offsetPoint(knee, THIGH, bodyAngle);
  const shoulderRaw = offsetPoint(hip, TORSO_LEN, bodyAngle);
  const shoulder: Point = [shoulderRaw[0], shoulderRaw[1] - breath * 0.45];
  const head = offsetPoint(shoulder, NECK_LEN, bodyAngle - 2);

  // Forearms flat on mat with elbows directly under shoulders
  const elbow: Point = [shoulder[0] - 2, 96];
  const wrist: Point = [elbow[0] + FOREARM, 96];

  return sidePose({
    head,
    shoulder,
    hip,
    elbowL: elbow,
    wristL: wrist,
    kneeL: knee,
    ankleL: ankle,
    musclePulse: lerp(0.72, 1.0, breath),
  });
}

// --- 34. SIDE PLANK (Strict diagonal isometric line; bottom shoulder supports floor, top arm rests on hip) ---
function sampleSidePlank(t: number): JointPose {
  const breath = 0.5 - 0.5 * Math.cos(2 * Math.PI * t);
  const angle = -16;

  // Bottom (floor-facing) side: ankleR -> kneeR -> hipR -> shoulderR, directly above supporting elbowR!
  const ankleR: Point = [44, 96];
  const kneeR = offsetPoint(ankleR, SHIN, angle);
  const hipR = offsetPoint(kneeR, THIGH, angle);
  const shoulderRBase = offsetPoint(hipR, TORSO_LEN, angle);
  const shoulderR: Point = [shoulderRBase[0], shoulderRBase[1] - breath * 0.45];

  // Supporting forearm extends straight DOWN from bottom shoulderR onto mat (ZERO torso crossing!)
  const elbowR: Point = [shoulderR[0] - 2, 95];
  const wristR: Point = [elbowR[0] + FOREARM, 96];

  // Top (ceiling-facing) side: offset cleanly upward-left by torso thickness
  const ankleL: Point = [ankleR[0], ankleR[1] - 3];
  const kneeL: Point = [kneeR[0], kneeR[1] - 4];
  const hipL: Point = [hipR[0] - 2, hipR[1] - 8];
  const shoulderL: Point = [shoulderR[0] - 3, shoulderR[1] - 9];
  const head = offsetPoint(shoulderL, NECK_LEN, angle + 8);

  // Top arm extends from top shoulderL onto top hipL with elbow pointing cleanly UPWARD (bendSign = +1)
  const topArm = solve2BoneIK(shoulderL, hipL, UPPER_ARM, FOREARM, 1);

  return {
    head,
    shoulderL,
    shoulderR,
    hipL,
    hipR,
    elbowL: topArm.mid,
    wristL: topArm.end,
    elbowR,
    wristR,
    kneeL,
    ankleL,
    kneeR,
    ankleR,
    musclePulse: lerp(0.72, 1.0, breath),
  };
}

// --- 35. CRUNCH (Controlled scapular curl off mat, hands light behind ears) ---
function sampleCrunch(t: number): JointPose {
  // Instructions: "Eleve as escápulas do chão... desça devagar sem relaxar totalmente."
  const p = repPhase(t, 0.36, 0.48, 0.96, 'smoother', 'sine');
  const hip: Point = [100, 93];
  const ankle: Point = [130, 98]; // knees properly bent ~90° with feet flat on mat
  const leg = solve2BoneIK(hip, ankle, THIGH, SHIN, -1);

  // Torso stays slightly engaged off mat at bottom (-172°) and curls smoothly to -136°
  const torsoAngle = lerp(-172, -136, p);
  const shoulder = offsetPoint(hip, TORSO_LEN, torsoAngle);
  const head = offsetPoint(shoulder, NECK_LEN, torsoAngle - 10);

  // Hands stay lightly positioned near temples (rigid elbow + wrist relative to shoulder/head)
  const arm = solve2BoneIK(shoulder, [head[0] + 2, head[1] - 2], 14, 13, 1);

  return sidePose({
    head,
    shoulder,
    hip,
    elbowL: arm.mid,
    wristL: arm.end,
    kneeL: leg.mid,
    ankleL: leg.end,
    musclePulse: lerp(0.2, 1.0, p),
  });
}

// --- 36. BICYCLE CRUNCH (Continuous rhythmic harmonic pedal — ZERO midpoint stalls, 100% rigid!) ---
function sampleBicycleCrunch(t: number): JointPose {
  const theta = 2 * Math.PI * t;
  const s = Math.sin(theta);
  const twist = Math.cos(theta); // +1 when kneeL is tucked, -1 when kneeR is tucked
  const hip: Point = [100, 92];
  const hipR = backOrigin(hip);

  // Shoulders continuously hovered off mat in active crunch hold
  const torsoAngle = -146 + 4 * Math.abs(s);
  const shoulder = offsetPoint(hip, TORSO_LEN, torsoAngle);
  const shoulderR = backOrigin(shoulder);
  const head = offsetPoint(shoulder, NECK_LEN, torsoAngle - 8);

  // Smooth opposite elliptical pedal paths for left and right feet, solved via exact 2-bone IK!
  const pedalFoot = (origin: Point, phaseOffset: number): Point => {
    const a = theta + phaseOffset;
    const cx = origin[0] + 31;
    const cy = origin[1] - 12;
    const rx = 14;
    const ry = 7;
    return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry];
  };

  const legL = solve2BoneIK(hip, pedalFoot(hip, Math.PI), THIGH, SHIN, -1);
  const legR = solve2BoneIK(hipR, pedalFoot(hipR, 0), THIGH, SHIN, -1);

  // Rigid FK rotating arms: opposite elbow reaches forward toward incoming knee while hand stays near head!
  const armLAngle = lerp(-120, -24, 0.5 - 0.5 * twist); // reaches forward when kneeR is tucked!
  const [elbowL, wristL] = fkLimb(shoulder, 14, armLAngle, 13, armLAngle - 135);

  const armRAngle = lerp(-120, -24, 0.5 + 0.5 * twist); // reaches forward when kneeL is tucked!
  const [elbowR, wristR] = fkLimb(shoulderR, 14, armRAngle, 13, armRAngle - 135);

  return sidePose({
    head,
    shoulder,
    hip,
    elbowL,
    wristL,
    elbowR,
    wristR,
    kneeL: legL.mid,
    ankleL: legL.end,
    kneeR: legR.mid,
    ankleR: legR.end,
    musclePulse: 0.45 + 0.55 * Math.abs(twist),
  });
}

// --- 37. LEG RAISE (Straight rigid FK legs sweeping smoothly 8° -> 88° — zero stall!) ---
function sampleLegRaise(t: number): JointPose {
  // Concentric lift (38%), brief top control (10%), slow controlled eccentric lowering without touching floor (48%)
  const p = repPhase(t, 0.38, 0.48, 0.96, 'smoother', 'sine');
  const head: Point = [44, 89];
  const shoulder: Point = [60, 92];
  const hip: Point = [90, 93];

  // Straight legs sweep in true circular arc from -7° (hovering above mat) to -88° (vertical 90°)
  const legAngle = lerp(-7, -88, p);
  const [knee, ankle] = fkLimb(hip, THIGH, legAngle, SHIN, legAngle);

  return sidePose({
    head,
    shoulder,
    hip,
    elbowL: [76, 96],
    wristL: [95, 96],
    kneeL: knee,
    ankleL: ankle,
    musclePulse: lerp(0.25, 1.0, p),
  });
}

// --- 38. JUMPING JACK (Pure continuous harmonic rhythm — ZERO mid-air stall, full headroom!) ---
function sampleJumpingJack(t: number): JointPose {
  const theta = 2 * Math.PI * t;
  // Continuous smooth 0 -> 1 -> 0 harmonic wave (velocity is MAXIMUM in mid-air!)
  const open = 0.5 - 0.5 * Math.cos(theta);
  // Natural airborne hop peaks cleanly twice per cycle (mid-open and mid-close)
  const hopY = 5.0 * Math.pow(Math.sin(theta), 2);

  // Clean front-view proportions so full overhead arm clap stays well inside [6, 108]
  const TORSO_JJ = 25;
  const NECK_JJ = 10;
  const UARM_JJ = 15;
  const FARM_JJ = 15;
  const THIGH_JJ = 20;
  const SHIN_JJ = 20;

  const hipY = 66 - hopY;
  const shoulderY = hipY - TORSO_JJ;
  const shoulderL: Point = [89, shoulderY];
  const shoulderR: Point = [111, shoulderY];

  // Arms trace exact wide FK semicircle from sides (98° / 82°) to overhead clap (254° / -74°)
  const uAngleL = lerp(98, 254, open);
  const [elbowL, wristL] = fkLimb(shoulderL, UARM_JJ, uAngleL, FARM_JJ, uAngleL + 8);

  const uAngleR = lerp(82, -74, open);
  const [elbowR, wristR] = fkLimb(shoulderR, UARM_JJ, uAngleR, FARM_JJ, uAngleR - 8);

  // Legs hop smoothly open and closed symmetrically with rigid FK bones
  const legAngleL = lerp(91, 114, open);
  const [kneeL, ankleL] = fkLimb([94, hipY], THIGH_JJ, legAngleL, SHIN_JJ, legAngleL - 3);

  const legAngleR = lerp(89, 66, open);
  const [kneeR, ankleR] = fkLimb([106, hipY], THIGH_JJ, legAngleR, SHIN_JJ, legAngleR + 3);

  return {
    head: [100, shoulderY - NECK_JJ],
    shoulderL,
    shoulderR,
    hipL: [94, hipY],
    hipR: [106, hipY],
    elbowL,
    wristL,
    elbowR,
    wristR,
    kneeL,
    ankleL,
    kneeR,
    ankleR,
    musclePulse: lerp(0.25, 1.0, open),
  };
}

// --- 39. HIGH KNEES (Continuous harmonic running cadence — ZERO midpoint stall!) ---
function sampleHighKnees(t: number): JointPose {
  const theta = 2 * Math.PI * t;
  const phase = Math.cos(theta); // +1 = L knee high, -1 = R knee high; continuous velocity!
  const bounce = 4.5 * Math.abs(Math.sin(theta)); // natural running bounce at mid-stride

  const hip: Point = [98, 60 - bounce];
  const hipR = backOrigin(hip);
  const torsoAngle = -86; // slight athletic forward running lean
  const shoulder = offsetPoint(hip, TORSO_LEN, torsoAngle);
  const shoulderR = backOrigin(shoulder);
  const head = offsetPoint(shoulder, NECK_LEN, torsoAngle - 3);

  const buildRunLeg = (origin: Point, drive: number): [Point, Point] => {
    const thighDeg = lerp(96, -2, drive);
    const shinDeg = lerp(102, 92, drive);
    return fkLimb(origin, THIGH, thighDeg, SHIN, shinDeg);
  };

  const driveL = 0.5 + 0.5 * phase;
  const driveR = 0.5 - 0.5 * phase;
  const [kneeL, ankleL] = buildRunLeg(hip, driveL);
  const [kneeR, ankleR] = buildRunLeg(hipR, driveR);

  const buildRunArm = (origin: Point, swing: number): [Point, Point] => {
    const uDeg = lerp(130, 44, swing);
    const fDeg = uDeg - 82;
    return fkLimb(origin, UPPER_ARM, uDeg, FOREARM, fDeg);
  };
  const [elbowL, wristL] = buildRunArm(shoulder, driveR);
  const [elbowR, wristR] = buildRunArm(shoulderR, driveL);

  return sidePose({
    head,
    shoulder,
    hip,
    elbowL,
    wristL,
    elbowR,
    wristR,
    kneeL,
    ankleL,
    kneeR,
    ankleR,
    musclePulse: 0.45 + 0.55 * Math.abs(phase),
  });
}

// --- 40. MOUNTAIN CLIMBER (High athletic plank, toes planted on mat, knees clear floor cleanly!) ---
function sampleMountainClimber(t: number): JointPose {
  const theta = 2 * Math.PI * t;
  const driveL = 0.5 + 0.5 * Math.cos(theta);
  const driveR = 0.5 - 0.5 * Math.cos(theta);

  // Athletic mountain-climber plank: shoulders stacked over hands, hips held high enough (y=69)
  // so driving knees cleanly clear the mat (knee.y <= 93 < floorY=102) while back toes touch y=98!
  const shoulder: Point = [128, 60];
  const hip: Point = offsetPoint(shoulder, TORSO_LEN, 162); // [99.5, 69.3]
  const hipR = backOrigin(hip);
  const head = offsetPoint(shoulder, NECK_LEN, -18);
  const wrist: Point = [132, 97]; // dist=37.2px <= 37.85px -> zero IK clamping!
  const arm = solve2BoneIK(shoulder, wrist, UPPER_ARM, FOREARM, 1);

  // Pure FK leg drive: at drive=0 leg extends straight along 142° to plant toes on mat (y=98);
  // as drive->1 knee drives cleanly forward-up under chest while shin folds cleanly above the mat!
  const buildClimberLeg = (origin: Point, drive: number): [Point, Point] => {
    const thighDeg = lerp(142, 18, drive);
    // Tuck shin slightly higher mid-stride so foot skims cleanly above mat (y <= 98)
    const tuckLift = Math.sin(drive * Math.PI);
    const shinDeg = lerp(142, 152, drive) + 28 * tuckLift;
    return fkLimb(origin, THIGH, thighDeg, SHIN, shinDeg);
  };

  const [kneeL, ankleL] = buildClimberLeg(hip, driveL);
  const [kneeR, ankleR] = buildClimberLeg(hipR, driveR);

  return sidePose({
    head,
    shoulder,
    hip,
    elbowL: arm.mid,
    wristL: arm.end,
    kneeL,
    ankleL,
    kneeR,
    ankleR,
    musclePulse: 0.45 + 0.55 * Math.abs(Math.cos(theta)),
  });
}

// --- 41. BURPEE (5-phase fluid athletic sequence: unified continuous IK, ZERO seams, ZERO clipping!) ---
function sampleBurpee(t: number): JointPose {
  // Compact standing proportions so full explosive vertical jump + arms overhead stay cleanly inside [6, 106]!
  const TORSO_B = 25;
  const NECK_B = 11;
  const UARM_B = 14;
  const FARM_B = 14;
  const THIGH_B = 20;
  const SHIN_B = 20;

  // Phases:
  // 0.00-0.18: Drop to deep squat, hands reach smoothly to floor
  // 0.18-0.34: Kick feet back into straight high plank
  // 0.34-0.43: Crisp brief plank hold (clear posture)
  // 0.43-0.58: Hop feet back under hips into squat
  // 0.58-0.78: Explosive vertical jump with arms reaching overhead
  // 0.78-0.90: Soft landing absorbing knees
  // 0.90-1.00: Smooth return to standing
  const hipX = evalTrack(t, [
    { t: 0.0, v: 108 },
    { t: 0.18, v: 94, ease: 'smoother' },
    { t: 0.34, v: 93, ease: 'smoother' },
    { t: 0.43, v: 93, ease: 'linear' },
    { t: 0.58, v: 94, ease: 'smoother' },
    { t: 0.78, v: 108, ease: 'sine' },
    { t: 0.9, v: 106, ease: 'sine' },
    { t: 1.0, v: 108, ease: 'outSine' },
  ]);

  const hipY = evalTrack(t, [
    { t: 0.0, v: 66 },
    { t: 0.18, v: 86, ease: 'smoother' },
    { t: 0.34, v: 83, ease: 'smoother' },
    { t: 0.43, v: 83, ease: 'linear' },
    { t: 0.58, v: 86, ease: 'smoother' },
    { t: 0.78, v: 59, ease: 'sine' }, // clearly airborne jump!
    { t: 0.9, v: 70, ease: 'sine' }, // soft landing knee absorb
    { t: 1.0, v: 66, ease: 'outSine' },
  ]);

  const torsoAngle = evalTrack(t, [
    { t: 0.0, v: -90 },
    { t: 0.18, v: -28, ease: 'smoother' }, // deep squat hinge so hands plant cleanly on floor without clamping
    { t: 0.34, v: -19, ease: 'smoother' }, // straight high plank!
    { t: 0.43, v: -19, ease: 'linear' },
    { t: 0.58, v: -28, ease: 'smoother' },
    { t: 0.78, v: -90, ease: 'sine' },
    { t: 0.9, v: -82, ease: 'sine' },
    { t: 1.0, v: -90, ease: 'outSine' },
  ]);

  const hip: Point = [hipX, hipY];
  const shoulder = offsetPoint(hip, TORSO_B, torsoAngle);
  const head = offsetPoint(shoulder, NECK_B, torsoAngle - 3);

  // Foot target kept strictly within THIGH_B + SHIN_B = 40px -> ZERO floating or rubber legs!
  const footX = evalTrack(t, [
    { t: 0.0, v: 110 },
    { t: 0.18, v: 106, ease: 'smoother' },
    { t: 0.34, v: 58, ease: 'smoother' }, // dist(93,83 -> 58,98) = 38.1px <= 39.85px!
    { t: 0.43, v: 58, ease: 'linear' },
    { t: 0.58, v: 106, ease: 'smoother' },
    { t: 0.78, v: 110, ease: 'sine' },
    { t: 0.9, v: 110, ease: 'sine' },
    { t: 1.0, v: 110, ease: 'linear' },
  ]);
  const footY = evalTrack(t, [
    { t: 0.0, v: 105 },
    { t: 0.18, v: 105, ease: 'linear' },
    { t: 0.34, v: 98, ease: 'smoother' },
    { t: 0.43, v: 98, ease: 'linear' },
    { t: 0.58, v: 105, ease: 'smoother' },
    { t: 0.78, v: 97, ease: 'sine' }, // feet visibly airborne during vertical jump!
    { t: 0.9, v: 105, ease: 'sine' },
    { t: 1.0, v: 105, ease: 'linear' },
  ]);
  const leg = solve2BoneIK(hip, [footX, footY], THIGH_B, SHIN_B, -1);

  // Unified continuous 2-bone IK arm track strictly inside UARM_B+FARM_B=27.85px (ZERO clamping, ZERO whip!)
  const handX = evalTrack(t, [
    { t: 0.0, v: 112 },
    { t: 0.18, v: 120, ease: 'smoother' },
    { t: 0.34, v: 120, ease: 'linear' }, // hands stay welded flat on floor through squat & plank!
    { t: 0.43, v: 120, ease: 'linear' },
    { t: 0.58, v: 120, ease: 'linear' },
    { t: 0.68, v: 126, ease: 'sine' }, // smooth circular forward-up arc (~24px from shoulder)
    { t: 0.73, v: 124, ease: 'linear' },
    { t: 0.78, v: 114, ease: 'outSine' }, // reach overhead at jump apex
    { t: 0.85, v: 125, ease: 'sine' }, // smooth circular forward-down landing arc
    { t: 0.92, v: 122, ease: 'sine' },
    { t: 1.0, v: 112, ease: 'outSine' },
  ]);
  const handY = evalTrack(t, [
    { t: 0.0, v: 67 },
    { t: 0.18, v: 101, ease: 'smoother' }, // dist(116.1,74.3 -> 120,101) = 27.0px <= 27.85px!
    { t: 0.34, v: 101, ease: 'linear' },
    { t: 0.43, v: 101, ease: 'linear' },
    { t: 0.58, v: 101, ease: 'linear' },
    { t: 0.68, v: 60, ease: 'sine' },
    { t: 0.73, v: 32, ease: 'linear' },
    { t: 0.78, v: 11, ease: 'outSine' }, // overhead reach cleanly inside viewBox (>= 11)
    { t: 0.85, v: 38, ease: 'sine' },
    { t: 0.92, v: 58, ease: 'sine' },
    { t: 1.0, v: 67, ease: 'outSine' },
  ]);
  const arm = solve2BoneIK(shoulder, [handX, handY], UARM_B, FARM_B, 1);

  const pulse = evalTrack(t, [
    { t: 0.0, v: 0.2 },
    { t: 0.34, v: 0.85, ease: 'sine' },
    { t: 0.58, v: 0.75, ease: 'linear' },
    { t: 0.78, v: 1.0, ease: 'smoother' },
    { t: 1.0, v: 0.2, ease: 'sine' },
  ]);

  return sidePose({
    head,
    shoulder,
    hip,
    elbowL: arm.mid,
    wristL: arm.end,
    kneeL: leg.mid,
    ankleL: leg.end,
    musclePulse: pulse,
  });
}

// ============================================================================
// REGISTRY OF ALL 41 EXERCISES
// ============================================================================

export const EXERCISE_ANIMATIONS: Record<string, ExerciseAnimationSpec> = {
  // PEITO
  pushup: makeSpec({
    key: 'pushup',
    view: 'side',
    durationMs: 3200,
    isIsometric: false,
    highlight: 'chest',
    equipment: 'none',
    caption: 'Desça o peito próximo ao chão mantendo o tronco firme.',
    staticPeakT: 0.5,
    scene: {
      floorY: 102,
      mat: { x: 24, y: 99, width: 152 },
      staticArrow: { x1: 164, y1: 48, x2: 164, y2: 74 },
    },
    samplePose: samplePushup,
  }),
  incline_pushup: makeSpec({
    key: 'incline_pushup',
    view: 'side',
    durationMs: 3200,
    isIsometric: false,
    highlight: 'chest',
    equipment: 'none',
    caption: 'Apoie as mãos no banco elevado e desça o peito com controle.',
    staticPeakT: 0.5,
    scene: {
      floorY: 102,
      bench: { x: 120, y: 72, width: 46, height: 30 },
      staticArrow: { x1: 168, y1: 30, x2: 168, y2: 54 },
    },
    samplePose: sampleInclinePushup,
  }),
  decline_pushup: makeSpec({
    key: 'decline_pushup',
    view: 'side',
    durationMs: 3200,
    isIsometric: false,
    highlight: 'chest',
    equipment: 'none',
    caption: 'Pés elevados no apoio; desça o peito em direção ao chão.',
    staticPeakT: 0.5,
    scene: {
      floorY: 102,
      bench: { x: 24, y: 70, width: 38, height: 32 },
      staticArrow: { x1: 166, y1: 58, x2: 166, y2: 84 },
    },
    samplePose: sampleDeclinePushup,
  }),
  dumbbell_press: makeSpec({
    key: 'dumbbell_press',
    view: 'side',
    durationMs: 3200,
    isIsometric: false,
    highlight: 'chest',
    equipment: 'dumbbells',
    caption: 'Deitado, empurre os halteres para cima e desça controlado.',
    staticPeakT: 0.44,
    scene: {
      floorY: 102,
      mat: { x: 22, y: 99, width: 156 },
      staticArrow: { x1: 86, y1: 76, x2: 86, y2: 46 },
    },
    samplePose: sampleDumbbellPress,
  }),
  elastic_chest_fly: makeSpec({
    key: 'elastic_chest_fly',
    view: 'front',
    durationMs: 3200,
    isIsometric: false,
    highlight: 'chest',
    equipment: 'band_chest',
    caption: 'Com o elástico nas costas, aproxime as mãos à frente do peito.',
    staticPeakT: 0.44,
    scene: {
      floorY: 108,
      staticArrow: { x1: 56, y1: 54, x2: 88, y2: 54 },
    },
    samplePose: sampleElasticChestFly,
  }),

  // OMBROS
  pike_pushup: makeSpec({
    key: 'pike_pushup',
    view: 'side',
    durationMs: 3400,
    isIsometric: false,
    highlight: 'shoulders',
    equipment: 'none',
    caption: 'Com o quadril alto em V, desça a cabeça à frente da linha das mãos.',
    staticPeakT: 0.5,
    scene: {
      floorY: 102,
      mat: { x: 24, y: 99, width: 152 },
      staticArrow: { x1: 158, y1: 58, x2: 158, y2: 86 },
    },
    samplePose: samplePikePushup,
  }),
  shoulder_press: makeSpec({
    key: 'shoulder_press',
    view: 'front',
    durationMs: 3200,
    isIsometric: false,
    highlight: 'shoulders',
    equipment: 'dumbbells',
    caption: 'Dos ombros, empurre os halteres acima da cabeça.',
    staticPeakT: 0.44,
    scene: {
      floorY: 108,
      staticArrow: { x1: 54, y1: 42, x2: 54, y2: 14 },
    },
    samplePose: sampleShoulderPress,
  }),
  lateral_raise: makeSpec({
    key: 'lateral_raise',
    view: 'front',
    durationMs: 3200,
    isIsometric: false,
    highlight: 'shoulders',
    equipment: 'dumbbells',
    caption: 'Eleve os halteres pelas laterais até a altura dos ombros.',
    staticPeakT: 0.44,
    scene: {
      floorY: 108,
      staticArrow: { x1: 70, y1: 72, x2: 52, y2: 46, curved: 'M 72 72 Q 56 62 52 46' },
    },
    samplePose: sampleLateralRaise,
  }),
  lateral_raise_band: makeSpec({
    key: 'lateral_raise_band',
    view: 'front',
    durationMs: 3200,
    isIsometric: false,
    highlight: 'shoulders',
    equipment: 'band_feet',
    caption: 'Pise no elástico e eleve os braços lateralmente até os ombros.',
    staticPeakT: 0.44,
    scene: {
      floorY: 108,
      staticArrow: { x1: 70, y1: 72, x2: 52, y2: 46, curved: 'M 72 72 Q 56 62 52 46' },
    },
    samplePose: sampleLateralRaise,
  }),
  lateral_raise_light: makeSpec({
    key: 'lateral_raise_light',
    view: 'front',
    durationMs: 2800,
    isIsometric: false,
    highlight: 'shoulders',
    equipment: 'none',
    caption: 'Eleve os braços até os ombros, segure no topo e desça devagar.',
    staticPeakT: 0.44,
    scene: {
      floorY: 108,
      staticArrow: { x1: 70, y1: 72, x2: 52, y2: 46, curved: 'M 72 72 Q 56 62 52 46' },
    },
    samplePose: sampleLateralRaiseLight,
  }),

  // TRÍCEPS
  diamond_pushup: makeSpec({
    key: 'diamond_pushup',
    view: 'side',
    durationMs: 3200,
    isIsometric: false,
    highlight: 'triceps',
    equipment: 'none',
    caption: 'Com as mãos juntas sob o peito, desça ativando os tríceps.',
    staticPeakT: 0.5,
    scene: {
      floorY: 102,
      mat: { x: 24, y: 99, width: 152 },
      staticArrow: { x1: 164, y1: 48, x2: 164, y2: 74 },
    },
    samplePose: sampleDiamondPushup,
  }),
  tricep_dip: makeSpec({
    key: 'tricep_dip',
    view: 'side',
    durationMs: 3200,
    isIsometric: false,
    highlight: 'triceps',
    equipment: 'none',
    caption: 'Com as mãos no apoio atrás, flexione e estenda os cotovelos.',
    staticPeakT: 0.5,
    scene: {
      floorY: 104,
      bench: { x: 32, y: 68, width: 44, height: 36 },
      staticArrow: { x1: 118, y1: 40, x2: 118, y2: 68 },
    },
    samplePose: sampleTricepDip,
  }),
  sphinx_pushup: makeSpec({
    key: 'sphinx_pushup',
    view: 'side',
    durationMs: 3200,
    isIsometric: false,
    highlight: 'triceps',
    equipment: 'none',
    caption: 'Dos antebraços, estenda os braços elevando o corpo até prancha alta.',
    staticPeakT: 0.44,
    scene: {
      floorY: 102,
      mat: { x: 24, y: 99, width: 152 },
      staticArrow: { x1: 164, y1: 72, x2: 164, y2: 46 },
    },
    samplePose: sampleSphinxPushup,
  }),
  overhead_tricep_ext: makeSpec({
    key: 'overhead_tricep_ext',
    view: 'side',
    durationMs: 3200,
    isIsometric: false,
    highlight: 'triceps',
    equipment: 'dumbbell_single',
    caption: 'Cotovelos apontados para cima; estenda o haltere acima da cabeça.',
    staticPeakT: 0.44,
    scene: {
      floorY: 108,
      staticArrow: { x1: 74, y1: 30, x2: 88, y2: 10, curved: 'M 74 30 Q 76 14 88 10' },
    },
    samplePose: sampleOverheadTricepExt,
  }),

  // COSTAS
  superman: makeSpec({
    key: 'superman',
    view: 'side',
    durationMs: 4400,
    isIsometric: false,
    highlight: 'back',
    equipment: 'none',
    caption: 'De bruços, eleve peito, braços e pernas e segure 2 segundos.',
    staticPeakT: 0.44,
    scene: {
      floorY: 102,
      mat: { x: 22, y: 99, width: 156 },
      staticArrow: { x1: 166, y1: 88, x2: 166, y2: 60 },
    },
    samplePose: sampleSuperman,
  }),
  reverse_snow_angel: makeSpec({
    key: 'reverse_snow_angel',
    view: 'top',
    durationMs: 3400,
    isIsometric: false,
    highlight: 'back',
    equipment: 'none',
    caption: 'De bruços, leve os braços em arco contínuo até o quadril contraindo as escápulas.',
    staticPeakT: 0.48,
    scene: {
      mat: { x: 42, y: 8, width: 116 },
      staticArrow: { x1: 68, y1: 24, x2: 64, y2: 66, curved: 'M 68 24 Q 42 46 64 66' },
    },
    samplePose: sampleReverseSnowAngel,
  }),
  backpack_row: makeSpec({
    key: 'backpack_row',
    view: 'side',
    durationMs: 3000,
    isIsometric: false,
    highlight: 'back',
    equipment: 'backpack',
    caption: 'Tronco inclinado; puxe a carga para trás segurando 1 segundo no topo.',
    staticPeakT: 0.45,
    scene: {
      floorY: 108,
      staticArrow: { x1: 136, y1: 82, x2: 114, y2: 58 },
    },
    samplePose: sampleBackpackRow,
  }),
  dumbbell_row: makeSpec({
    key: 'dumbbell_row',
    view: 'side',
    durationMs: 3200,
    isIsometric: false,
    highlight: 'back',
    equipment: 'dumbbells',
    caption: 'Tronco inclinado; puxe os halteres em direção à linha do quadril.',
    staticPeakT: 0.44,
    scene: {
      floorY: 108,
      staticArrow: { x1: 136, y1: 82, x2: 114, y2: 58 },
    },
    samplePose: sampleDumbbellRow,
  }),
  seated_band_row: makeSpec({
    key: 'seated_band_row',
    view: 'side',
    durationMs: 3200,
    isIsometric: false,
    highlight: 'back',
    equipment: 'band_seated',
    caption: 'Sentado com o elástico nos pés, puxe os cotovelos para trás.',
    staticPeakT: 0.44,
    scene: {
      floorY: 102,
      mat: { x: 24, y: 99, width: 152 },
      staticArrow: { x1: 108, y1: 62, x2: 76, y2: 62 },
    },
    samplePose: sampleSeatedBandRow,
  }),
  pullup: makeSpec({
    key: 'pullup',
    view: 'front',
    durationMs: 3400,
    isIsometric: false,
    highlight: 'back',
    equipment: 'none',
    caption: 'Puxe o corpo na barra até o queixo passar da linha das mãos.',
    staticPeakT: 0.42,
    scene: {
      bar: { x: 44, y: 12, width: 112 },
      staticArrow: { x1: 148, y1: 68, x2: 148, y2: 34 },
    },
    samplePose: samplePullup,
  }),

  // BÍCEPS
  resistance_curl: makeSpec({
    key: 'resistance_curl',
    view: 'side',
    durationMs: 3000,
    isIsometric: false,
    highlight: 'biceps',
    equipment: 'backpack',
    caption: 'Cotovelos fixos ao tronco; flexione o braço segurando 1 segundo no topo.',
    staticPeakT: 0.44,
    scene: {
      floorY: 108,
      staticArrow: { x1: 120, y1: 72, x2: 126, y2: 42, curved: 'M 118 74 Q 134 58 126 42' },
    },
    samplePose: sampleResistanceCurl,
  }),
  dumbbell_curl: makeSpec({
    key: 'dumbbell_curl',
    view: 'side',
    durationMs: 3000,
    isIsometric: false,
    highlight: 'biceps',
    equipment: 'dumbbells',
    caption: 'Cotovelos fixos; eleve os halteres até a linha dos ombros.',
    staticPeakT: 0.44,
    scene: {
      floorY: 108,
      staticArrow: { x1: 120, y1: 72, x2: 126, y2: 42, curved: 'M 118 74 Q 134 58 126 42' },
    },
    samplePose: sampleDumbbellOrBandCurl,
  }),
  band_curl: makeSpec({
    key: 'band_curl',
    view: 'side',
    durationMs: 3000,
    isIsometric: false,
    highlight: 'biceps',
    equipment: 'band_feet',
    caption: 'Pise no elástico e flexione os cotovelos contra a tensão.',
    staticPeakT: 0.44,
    scene: {
      floorY: 108,
      staticArrow: { x1: 120, y1: 72, x2: 126, y2: 42, curved: 'M 118 74 Q 134 58 126 42' },
    },
    samplePose: sampleDumbbellOrBandCurl,
  }),
  chinup: makeSpec({
    key: 'chinup',
    view: 'front',
    durationMs: 4600,
    isIsometric: false,
    highlight: 'biceps',
    equipment: 'none',
    caption: 'Pegada supinada; suba com os bíceps e desça controladamente em 3 segundos.',
    staticPeakT: 0.26,
    scene: {
      bar: { x: 44, y: 12, width: 112 },
      staticArrow: { x1: 148, y1: 68, x2: 148, y2: 34 },
    },
    samplePose: sampleChinup,
  }),

  // PERNAS
  squat: makeSpec({
    key: 'squat',
    view: 'side',
    durationMs: 3400,
    isIsometric: false,
    highlight: 'quads',
    equipment: 'none',
    caption: 'Leve o quadril para trás, flexione os joelhos e suba firme.',
    staticPeakT: 0.5,
    scene: {
      floorY: 108,
      staticArrow: { x1: 76, y1: 36, x2: 76, y2: 68 },
    },
    samplePose: sampleSquat,
  }),
  lunge: makeSpec({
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
    samplePose: sampleLunge,
  }),
  wall_sit: makeSpec({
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
      alignmentGuide: { x1: 74, y1: 80, x2: 98, y2: 80 },
    },
    samplePose: sampleWallSit,
  }),
  bulgarian_squat: makeSpec({
    key: 'bulgarian_squat',
    view: 'side',
    durationMs: 3400,
    isIsometric: false,
    highlight: 'quads',
    equipment: 'none',
    caption: 'Pé de trás apoiado no banco; desça o quadril e suba pelo calcanhar.',
    staticPeakT: 0.5,
    scene: {
      floorY: 108,
      bench: { x: 34, y: 72, width: 34, height: 36 },
      staticArrow: { x1: 146, y1: 44, x2: 146, y2: 74 },
    },
    samplePose: sampleBulgarianSquat,
  }),
  goblet_squat: makeSpec({
    key: 'goblet_squat',
    view: 'side',
    durationMs: 3400,
    isIsometric: false,
    highlight: 'quads',
    equipment: 'dumbbell_single',
    caption: 'Segure o haltere junto ao peito, agache fundo e volte em pé.',
    staticPeakT: 0.5,
    scene: {
      floorY: 108,
      staticArrow: { x1: 76, y1: 36, x2: 76, y2: 68 },
    },
    samplePose: sampleGobletSquat,
  }),

  // GLÚTEOS
  glute_bridge: makeSpec({
    key: 'glute_bridge',
    view: 'side',
    durationMs: 3000,
    isIsometric: false,
    highlight: 'glutes',
    equipment: 'none',
    caption: 'Empurre os calcanhares, segure 1 segundo no topo e desça devagar.',
    staticPeakT: 0.44,
    scene: {
      floorY: 102,
      mat: { x: 22, y: 99, width: 156 },
      staticArrow: { x1: 104, y1: 88, x2: 104, y2: 52 },
    },
    samplePose: sampleGluteBridge,
  }),
  single_leg_bridge: makeSpec({
    key: 'single_leg_bridge',
    view: 'side',
    durationMs: 3400,
    isIsometric: false,
    highlight: 'glutes',
    equipment: 'none',
    caption: 'Uma perna estendida; eleve o quadril empurrando o pé apoiado.',
    staticPeakT: 0.44,
    scene: {
      floorY: 102,
      mat: { x: 22, y: 99, width: 156 },
      staticArrow: { x1: 104, y1: 88, x2: 104, y2: 52 },
    },
    samplePose: sampleSingleLegBridge,
  }),
  donkey_kick: makeSpec({
    key: 'donkey_kick',
    view: 'side',
    durationMs: 2800,
    isIsometric: false,
    highlight: 'glutes',
    equipment: 'none',
    caption: 'Em quatro apoios, empurre o calcanhar para cima sem arquear a lombar.',
    staticPeakT: 0.44,
    scene: {
      floorY: 102,
      mat: { x: 24, y: 99, width: 152 },
      staticArrow: { x1: 42, y1: 82, x2: 42, y2: 38, curved: 'M 46 84 Q 32 60 44 36' },
    },
    samplePose: sampleDonkeyKick,
  }),

  // ABDÔMEN
  plank: makeSpec({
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
      alignmentGuide: { x1: 44, y1: 92, x2: 120, y2: 72 },
    },
    samplePose: samplePlank,
  }),
  side_plank: makeSpec({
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
      alignmentGuide: { x1: 44, y1: 98, x2: 118, y2: 77 },
    },
    samplePose: sampleSidePlank,
  }),
  crunch: makeSpec({
    key: 'crunch',
    view: 'side',
    durationMs: 3000,
    isIsometric: false,
    highlight: 'core',
    equipment: 'none',
    caption: 'Eleve os ombros do chão contraindo o abdômen e retorne devagar.',
    staticPeakT: 0.42,
    scene: {
      floorY: 102,
      mat: { x: 22, y: 99, width: 156 },
      staticArrow: { x1: 46, y1: 80, x2: 62, y2: 54, curved: 'M 46 80 Q 48 64 62 54' },
    },
    samplePose: sampleCrunch,
  }),
  bicycle_crunch: makeSpec({
    key: 'bicycle_crunch',
    view: 'side',
    durationMs: 2000,
    isIsometric: false,
    highlight: 'core',
    equipment: 'none',
    caption: 'Alterne cotovelo e joelho opostos em pedalada contínua.',
    staticPeakT: 0.5,
    scene: {
      floorY: 102,
      mat: { x: 22, y: 99, width: 156 },
      staticArrow: { x1: 118, y1: 58, x2: 150, y2: 68 },
    },
    samplePose: sampleBicycleCrunch,
  }),
  leg_raise: makeSpec({
    key: 'leg_raise',
    view: 'side',
    durationMs: 3400,
    isIsometric: false,
    highlight: 'core',
    equipment: 'none',
    caption: 'Eleve as pernas estendidas até 90° e desça sem tocar o chão.',
    staticPeakT: 0.44,
    scene: {
      floorY: 102,
      mat: { x: 22, y: 99, width: 156 },
      staticArrow: { x1: 154, y1: 78, x2: 112, y2: 34, curved: 'M 154 78 Q 146 46 112 34' },
    },
    samplePose: sampleLegRaise,
  }),

  // CONDICIONAMENTO
  jumping_jack: makeSpec({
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
    samplePose: sampleJumpingJack,
  }),
  high_knees: makeSpec({
    key: 'high_knees',
    view: 'side',
    durationMs: 1000,
    isIsometric: false,
    highlight: 'cardio',
    equipment: 'none',
    caption: 'Corra no lugar elevando os joelhos alternados na altura do quadril.',
    staticPeakT: 0.5,
    scene: {
      floorY: 108,
      staticArrow: { x1: 136, y1: 84, x2: 136, y2: 56 },
    },
    samplePose: sampleHighKnees,
  }),
  mountain_climber: makeSpec({
    key: 'mountain_climber',
    view: 'side',
    durationMs: 1100,
    isIsometric: false,
    highlight: 'cardio',
    equipment: 'none',
    caption: 'Em prancha alta, alterne os joelhos em direção ao peito.',
    staticPeakT: 0.5,
    scene: {
      floorY: 102,
      mat: { x: 24, y: 99, width: 152 },
      staticArrow: { x1: 82, y1: 90, x2: 116, y2: 90 },
    },
    samplePose: sampleMountainClimber,
  }),
  burpee: makeSpec({
    key: 'burpee',
    view: 'side',
    durationMs: 3100,
    isIsometric: false,
    highlight: 'cardio',
    equipment: 'none',
    caption: 'Agache, leve os pés à prancha, retorne e finalize com salto vertical.',
    staticPeakT: 0.78,
    scene: {
      floorY: 106,
      staticArrow: { x1: 148, y1: 82, x2: 148, y2: 26 },
    },
    samplePose: sampleBurpee,
  }),
};

export const FALLBACK_ANIMATION_KEY = 'squat';

export function hasExerciseAnimation(key: string): boolean {
  return Object.prototype.hasOwnProperty.call(EXERCISE_ANIMATIONS, key);
}

export function getExerciseAnimation(key: string): ExerciseAnimationSpec {
  return hasExerciseAnimation(key)
    ? EXERCISE_ANIMATIONS[key]
    : EXERCISE_ANIMATIONS[FALLBACK_ANIMATION_KEY];
}

export function sanitizeProgress(t: number): number {
  if (!Number.isFinite(t)) return 0;
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return t;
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

export function sampleExercisePose(key: string, rawT: number): JointPose {
  const spec = getExerciseAnimation(key);
  const t = sanitizeProgress(rawT);

  if (spec.samplePose) {
    return spec.samplePose(t);
  }

  const frames = spec.keyframes;
  if (frames.length === 0) {
    return sampleSquat(0);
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
