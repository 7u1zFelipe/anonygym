import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppState,
  AppStateStatus,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import Svg, { Circle, G, Line, Path, Polygon, Rect } from 'react-native-svg';
import { useUiFeedback } from '../context/AppContext';
import {
  DynamicEquipment,
  ExerciseAnimationSpec,
  getExerciseAnimation,
  JointPose,
  MuscleHighlight,
  Point,
  sampleExercisePose,
} from '../services/exerciseAnimations';
import { borders, radii, spacing, typography } from '../theme/tokens';
import { MotionPressable } from './MotionPressable';

interface Props {
  illustrationKey: string;
  exerciseName?: string;
  size?: number;
  paused?: boolean;
  accessibilityLabel?: string;
}

const FRAME_INTERVAL_MS = 13; // Locks 60Hz cleanly, caps 120Hz at 60fps, and avoids 144Hz (13.89ms) judder
const PAUSE_HIT_SLOP = { top: 8, bottom: 8, left: 8, right: 8 } as const;

const StaticMotionArrow: React.FC<{
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  curved?: string;
}> = ({ x1, y1, x2, y2, color, curved }) => {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const headLen = 6;
  const p1x = x2 - headLen * Math.cos(angle - Math.PI / 6);
  const p1y = y2 - headLen * Math.sin(angle - Math.PI / 6);
  const p2x = x2 - headLen * Math.cos(angle + Math.PI / 6);
  const p2y = y2 - headLen * Math.sin(angle + Math.PI / 6);

  return (
    <G opacity={0.9}>
      {curved ? (
        <Path
          d={curved}
          stroke={color}
          strokeWidth={2}
          strokeDasharray="3 2"
          fill="none"
          strokeLinecap="round"
        />
      ) : (
        <Line
          x1={x1}
          y1={y1}
          x2={x2}
          y2={y2}
          stroke={color}
          strokeWidth={2}
          strokeDasharray="3 2"
          strokeLinecap="round"
        />
      )}
      <Polygon points={`${x2},${y2} ${p1x},${p1y} ${p2x},${p2y}`} fill={color} />
    </G>
  );
};

function midPoint(a: Point, b: Point, weight = 0.5): Point {
  return [a[0] + (b[0] - a[0]) * weight, a[1] + (b[1] - a[1]) * weight];
}

interface FigureProps {
  spec: ExerciseAnimationSpec;
  pose: JointPose;
  bodyColor: string;
  targetColor: string;
  equipColor: string;
  isGhost?: boolean;
}

const ArticulatedFigure: React.FC<FigureProps> = ({
  spec,
  pose,
  bodyColor,
  targetColor,
  equipColor,
  isGhost = false,
}) => {
  const isFront = spec.view === 'front' || spec.view === 'top';
  const pulseOpacity = isGhost ? 0.25 : 0.72 + pose.musclePulse * 0.28;
  const backLimbOpacity = isGhost ? 1 : isFront ? 1 : 0.52;

  const isHighlighted = (part: MuscleHighlight | MuscleHighlight[]): boolean => {
    if (isGhost) return false;
    return Array.isArray(part)
      ? part.includes(spec.highlight)
      : spec.highlight === part;
  };

  const upperArmColor = isHighlighted(['triceps', 'biceps', 'shoulders', 'cardio'])
    ? targetColor
    : bodyColor;
  const foreArmColor = isHighlighted(['triceps', 'biceps', 'cardio'])
    ? targetColor
    : bodyColor;
  const thighColor = isHighlighted(['quads', 'glutes', 'cardio'])
    ? targetColor
    : bodyColor;
  const shinColor = isHighlighted(['quads', 'cardio']) ? targetColor : bodyColor;

  const torsoShoulderCenter = midPoint(pose.shoulderL, pose.shoulderR);
  const torsoHipCenter = midPoint(pose.hipL, pose.hipR);
  const chestPoint = midPoint(torsoShoulderCenter, torsoHipCenter, 0.28);
  const corePoint = midPoint(torsoShoulderCenter, torsoHipCenter, 0.65);

  const renderDynamicEquipment = (equipment: DynamicEquipment) => {
    if (isGhost || equipment === 'none') return null;

    if (equipment === 'dumbbells') {
      const renderDumbbell = (p: Point) => (
        <G>
          <Rect
            x={p[0] - 8}
            y={p[1] - 3.5}
            width={16}
            height={7}
            rx={2.5}
            fill={equipColor}
          />
          <Rect
            x={p[0] - 9.5}
            y={p[1] - 5}
            width={4}
            height={10}
            rx={1.5}
            fill={equipColor}
          />
          <Rect
            x={p[0] + 5.5}
            y={p[1] - 5}
            width={4}
            height={10}
            rx={1.5}
            fill={equipColor}
          />
        </G>
      );
      return (
        <G>
          {renderDumbbell(pose.wristL)}
          {isFront && renderDumbbell(pose.wristR)}
        </G>
      );
    }

    if (equipment === 'dumbbell_single') {
      const p = pose.wristL;
      return (
        <G>
          <Rect
            x={p[0] - 5}
            y={p[1] - 8}
            width={10}
            height={16}
            rx={3}
            fill={equipColor}
          />
          <Rect
            x={p[0] - 7}
            y={p[1] - 9}
            width={14}
            height={4}
            rx={1.5}
            fill={equipColor}
          />
          <Rect
            x={p[0] - 7}
            y={p[1] + 5}
            width={14}
            height={4}
            rx={1.5}
            fill={equipColor}
          />
        </G>
      );
    }

    if (equipment === 'backpack') {
      const p = pose.wristL;
      return (
        <Rect
          x={p[0] - 7}
          y={p[1] - 2}
          width={14}
          height={15}
          rx={4}
          fill={equipColor}
          fillOpacity={0.85}
        />
      );
    }

    if (equipment === 'band_feet') {
      return (
        <G>
          <Line
            x1={pose.ankleL[0]}
            y1={pose.ankleL[1]}
            x2={pose.wristL[0]}
            y2={pose.wristL[1]}
            stroke={targetColor}
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeOpacity={0.85}
          />
          {isFront && (
            <Line
              x1={pose.ankleR[0]}
              y1={pose.ankleR[1]}
              x2={pose.wristR[0]}
              y2={pose.wristR[1]}
              stroke={targetColor}
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeOpacity={0.85}
            />
          )}
        </G>
      );
    }

    if (equipment === 'band_seated') {
      return (
        <Line
          x1={pose.ankleL[0]}
          y1={pose.ankleL[1] - 2}
          x2={pose.wristL[0]}
          y2={pose.wristL[1]}
          stroke={targetColor}
          strokeWidth={3}
          strokeLinecap="round"
          strokeOpacity={0.9}
        />
      );
    }

    if (equipment === 'band_chest') {
      return (
        <Path
          d={`M ${pose.wristL[0]} ${pose.wristL[1]} Q 100 28 ${pose.wristR[0]} ${pose.wristR[1]}`}
          stroke={targetColor}
          strokeWidth={3}
          fill="none"
          strokeLinecap="round"
          strokeOpacity={0.85}
        />
      );
    }

    return null;
  };

  return (
    <G opacity={isGhost ? 0.24 : 1}>
      {/* Back Arm & Back Leg (rendered first for anatomical depth in side view) */}
      <G opacity={backLimbOpacity}>
        <Line
          x1={pose.hipR[0]}
          y1={pose.hipR[1]}
          x2={pose.kneeR[0]}
          y2={pose.kneeR[1]}
          stroke={isFront ? thighColor : bodyColor}
          strokeWidth={8}
          strokeLinecap="round"
        />
        <Line
          x1={pose.kneeR[0]}
          y1={pose.kneeR[1]}
          x2={pose.ankleR[0]}
          y2={pose.ankleR[1]}
          stroke={isFront ? shinColor : bodyColor}
          strokeWidth={6.5}
          strokeLinecap="round"
        />
        <Line
          x1={pose.shoulderR[0]}
          y1={pose.shoulderR[1]}
          x2={pose.elbowR[0]}
          y2={pose.elbowR[1]}
          stroke={isFront ? upperArmColor : bodyColor}
          strokeWidth={6}
          strokeLinecap="round"
        />
        <Line
          x1={pose.elbowR[0]}
          y1={pose.elbowR[1]}
          x2={pose.wristR[0]}
          y2={pose.wristR[1]}
          stroke={isFront ? foreArmColor : bodyColor}
          strokeWidth={5.5}
          strokeLinecap="round"
        />
      </G>

      {/* Torso */}
      {isFront ? (
        <Path
          d={`M ${pose.shoulderL[0]} ${pose.shoulderL[1]} L ${pose.shoulderR[0]} ${pose.shoulderR[1]} L ${pose.hipR[0]} ${pose.hipR[1]} L ${pose.hipL[0]} ${pose.hipL[1]} Z`}
          fill={isHighlighted('back') ? targetColor : bodyColor}
          fillOpacity={isHighlighted('back') ? pulseOpacity : 1}
          stroke={isHighlighted('back') ? targetColor : bodyColor}
          strokeOpacity={isHighlighted('back') ? pulseOpacity : 1}
          strokeWidth={4}
          strokeLinejoin="round"
        />
      ) : (
        <Line
          x1={torsoShoulderCenter[0]}
          y1={torsoShoulderCenter[1]}
          x2={torsoHipCenter[0]}
          y2={torsoHipCenter[1]}
          stroke={bodyColor}
          strokeWidth={13}
          strokeLinecap="round"
        />
      )}

      {/* Targeted Muscle Overlay (tracks torso/joints smoothly) */}
      {!isGhost && spec.highlight === 'chest' && (
        <Circle
          cx={chestPoint[0]}
          cy={chestPoint[1]}
          r={isFront ? 8.5 : 6.5}
          fill={targetColor}
          fillOpacity={pulseOpacity}
        />
      )}
      {!isGhost && spec.highlight === 'core' && (
        <Line
          x1={chestPoint[0]}
          y1={chestPoint[1]}
          x2={corePoint[0]}
          y2={corePoint[1]}
          stroke={targetColor}
          strokeWidth={10}
          strokeLinecap="round"
          strokeOpacity={pulseOpacity}
        />
      )}
      {!isGhost && spec.highlight === 'obliques' && (
        <Line
          x1={pose.shoulderR[0]}
          y1={pose.shoulderR[1]}
          x2={pose.hipR[0]}
          y2={pose.hipR[1]}
          stroke={targetColor}
          strokeWidth={7.5}
          strokeLinecap="round"
          strokeOpacity={pulseOpacity}
        />
      )}
      {!isGhost && spec.highlight === 'back' && !isFront && (
        <Line
          x1={torsoShoulderCenter[0]}
          y1={torsoShoulderCenter[1]}
          x2={corePoint[0]}
          y2={corePoint[1]}
          stroke={targetColor}
          strokeWidth={9.5}
          strokeLinecap="round"
          strokeOpacity={pulseOpacity}
        />
      )}
      {!isGhost && spec.highlight === 'glutes' && (
        <Circle
          cx={pose.hipL[0]}
          cy={pose.hipL[1]}
          r={7.5}
          fill={targetColor}
          fillOpacity={pulseOpacity}
        />
      )}
      {!isGhost && spec.highlight === 'shoulders' && (
        <G fill={targetColor} fillOpacity={pulseOpacity}>
          <Circle cx={pose.shoulderL[0]} cy={pose.shoulderL[1]} r={5.5} />
          {isFront && <Circle cx={pose.shoulderR[0]} cy={pose.shoulderR[1]} r={5.5} />}
        </G>
      )}

      {/* Head */}
      <Circle cx={pose.head[0]} cy={pose.head[1]} r={7.5} fill={bodyColor} />

      {/* Front Leg */}
      <Line
        x1={pose.hipL[0]}
        y1={pose.hipL[1]}
        x2={pose.kneeL[0]}
        y2={pose.kneeL[1]}
        stroke={thighColor}
        strokeWidth={8.5}
        strokeLinecap="round"
        strokeOpacity={isHighlighted(['quads', 'glutes', 'cardio']) ? pulseOpacity : 1}
      />
      <Line
        x1={pose.kneeL[0]}
        y1={pose.kneeL[1]}
        x2={pose.ankleL[0]}
        y2={pose.ankleL[1]}
        stroke={shinColor}
        strokeWidth={6.5}
        strokeLinecap="round"
        strokeOpacity={isHighlighted(['quads', 'cardio']) ? pulseOpacity : 1}
      />

      {/* Front Arm */}
      <Line
        x1={pose.shoulderL[0]}
        y1={pose.shoulderL[1]}
        x2={pose.elbowL[0]}
        y2={pose.elbowL[1]}
        stroke={upperArmColor}
        strokeWidth={6.5}
        strokeLinecap="round"
        strokeOpacity={isHighlighted(['triceps', 'biceps', 'shoulders', 'cardio']) ? pulseOpacity : 1}
      />
      <Line
        x1={pose.elbowL[0]}
        y1={pose.elbowL[1]}
        x2={pose.wristL[0]}
        y2={pose.wristL[1]}
        stroke={foreArmColor}
        strokeWidth={5.5}
        strokeLinecap="round"
        strokeOpacity={isHighlighted(['triceps', 'biceps', 'cardio']) ? pulseOpacity : 1}
      />

      {/* Dynamic Equipment attached to hands/feet */}
      {renderDynamicEquipment(spec.equipment)}
    </G>
  );
};

export const ExerciseIllustration: React.FC<Props> = React.memo(function ExerciseIllustration({
  illustrationKey,
  exerciseName,
  size = 190,
  paused = false,
  accessibilityLabel,
}) {
  const { themeColors, theme, reduceMotionEnabled: reduceMotion } = useUiFeedback();
  const spec = getExerciseAnimation(illustrationKey);

  const [userPaused, setUserPaused] = useState(false);
  const [screenFocused, setScreenFocused] = useState(true);
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');
  const [progressState, setProgressState] = useState<{ key: string; t: number }>({
    key: illustrationKey,
    t: 0,
  });

  const progressRef = useRef(0);
  const lastKeyRef = useRef(illustrationKey);
  const progress = progressState.key === illustrationKey ? progressState.t : 0;

  const handleTogglePause = useCallback(() => {
    setUserPaused((p) => !p);
  }, []);

  useFocusEffect(
    useCallback(() => {
      setScreenFocused(true);
      return () => setScreenFocused(false);
    }, [])
  );

  useEffect(() => {
    const sub = AppState.addEventListener('change', (next: AppStateStatus) => {
      setAppActive(next === 'active');
    });
    return () => sub.remove();
  }, []);

  // WCAG 2.2.2: compact thumbnails (<120px) have no pause button, so they render static peak + ghost
  const isCompactStatic = size < 120;
  const shouldAnimate =
    !reduceMotion && !userPaused && !paused && !isCompactStatic && screenFocused && appActive;

  useEffect(() => {
    if (lastKeyRef.current !== illustrationKey) {
      lastKeyRef.current = illustrationKey;
      progressRef.current = 0;
    }

    if (!shouldAnimate) {
      return;
    }

    let frameId: number | null = null;
    let lastTimestamp: number | null = null;
    let lastCommit = 0;

    const tick = (now: number) => {
      if (lastTimestamp === null) {
        lastTimestamp = now;
        lastCommit = now;
      }
      // Clamp dt to 100ms to prevent jumps after tab/background resume
      const dt = Math.min(100, Math.max(0, now - lastTimestamp));
      lastTimestamp = now;

      progressRef.current = (progressRef.current + dt / spec.durationMs) % 1;

      if (now - lastCommit >= FRAME_INTERVAL_MS) {
        lastCommit = now;
        setProgressState({ key: illustrationKey, t: progressRef.current });
      }

      frameId = requestAnimationFrame(tick);
    };

    frameId = requestAnimationFrame(tick);

    return () => {
      if (frameId !== null) {
        cancelAnimationFrame(frameId);
      }
    };
  }, [illustrationKey, spec.durationMs, shouldAnimate]);

  const showStaticMode = reduceMotion || userPaused || isCompactStatic;
  const activeT = showStaticMode ? spec.staticPeakT : progress;
  const activePose = sampleExercisePose(illustrationKey, activeT);
  const ghostPose = showStaticMode && !spec.isIsometric
    ? sampleExercisePose(illustrationKey, 0)
    : null;

  const showLabel = size >= 120;
  const computedA11yLabel =
    accessibilityLabel ??
    (exerciseName
      ? `Ilustração de ${exerciseName}: ${spec.caption}`
      : `Ilustração do exercício: ${spec.caption}`);

  const { scene } = spec;
  const guideOpacity = spec.isIsometric
    ? 0.25 + activePose.musclePulse * 0.3
    : 0.4;

  return (
    <View
      style={[
        styles.container,
        {
          minHeight: size,
          backgroundColor:
            theme === 'dark'
              ? themeColors.background
              : themeColors.surfaceElevated,
          borderColor: themeColors.borderSubtle,
        },
      ]}
    >
      {/* Pause / Play control (WCAG 2.2.2) — sibling to accessible image wrapper */}
      {!reduceMotion && size >= 120 && (
        <View style={styles.pauseWrap}>
          <MotionPressable
            preset="iconAction"
            haptic="selection"
            borderRadius={radii.pill}
            onPress={handleTogglePause}
            hitSlop={PAUSE_HIT_SLOP}
            contentStyle={[
              styles.pauseBtn,
              {
                backgroundColor: themeColors.surface,
                borderColor: themeColors.borderSubtle,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel={
              userPaused
                ? 'Reproduzir animação do exercício'
                : 'Pausar animação do exercício'
            }
          >
            <Ionicons
              name={userPaused ? 'play' : 'pause'}
              size={14}
              color={themeColors.textPrimary}
            />
          </MotionPressable>
        </View>
      )}

      {/* Isolated accessible image wrapper */}
      <View
        style={styles.svgWrapper}
        accessible={true}
        accessibilityRole="image"
        accessibilityLabel={computedA11yLabel}
      >
        <Svg
          width="100%"
          height={showLabel ? size - 44 : size - 16}
          viewBox="0 0 200 120"
          importantForAccessibility="no-hide-descendants"
        >
          {/* Scene Floor & Static Props */}
          {scene.floorY !== undefined && (
            <Line
              x1={14}
              y1={scene.floorY}
              x2={186}
              y2={scene.floorY}
              stroke={themeColors.border}
              strokeWidth={1.5}
              strokeOpacity={0.6}
            />
          )}

          {scene.mat && (
            <Rect
              x={scene.mat.x}
              y={scene.mat.y}
              width={scene.mat.width}
              height={spec.view === 'top' ? 104 : 3.5}
              rx={spec.view === 'top' ? 8 : 1.75}
              fill={themeColors.textSecondary}
              fillOpacity={spec.view === 'top' ? 0.16 : 0.35}
            />
          )}

          {scene.wall && (
            <Rect
              x={scene.wall.x}
              y={scene.wall.y}
              width={scene.wall.width}
              height={scene.wall.height}
              rx={2}
              fill={themeColors.textSecondary}
              fillOpacity={0.35}
            />
          )}

          {scene.bench && (
            <G>
              <Rect
                x={scene.bench.x}
                y={scene.bench.y}
                width={scene.bench.width}
                height={7}
                rx={2}
                fill={themeColors.textSecondary}
                fillOpacity={0.65}
              />
              <Rect
                x={scene.bench.x + 4}
                y={scene.bench.y + 7}
                width={5}
                height={Math.max(0, scene.bench.height - 7)}
                fill={themeColors.textSecondary}
                fillOpacity={0.45}
              />
              <Rect
                x={scene.bench.x + scene.bench.width - 9}
                y={scene.bench.y + 7}
                width={5}
                height={Math.max(0, scene.bench.height - 7)}
                fill={themeColors.textSecondary}
                fillOpacity={0.45}
              />
            </G>
          )}

          {scene.bar && (
            <Rect
              x={scene.bar.x}
              y={scene.bar.y}
              width={scene.bar.width}
              height={5}
              rx={2.5}
              fill={themeColors.textSecondary}
            />
          )}

          {/* Subtle Isometric Alignment Guide */}
          {scene.alignmentGuide && (
            <Line
              x1={scene.alignmentGuide.x1}
              y1={scene.alignmentGuide.y1}
              x2={scene.alignmentGuide.x2}
              y2={scene.alignmentGuide.y2}
              stroke={themeColors.primary}
              strokeWidth={1.5}
              strokeDasharray="3 3"
              strokeOpacity={guideOpacity}
              strokeLinecap="round"
            />
          )}

          {/* Ghost Start Pose ONLY when static (ReduceMotion or Paused) */}
          {ghostPose && (
            <ArticulatedFigure
              spec={spec}
              pose={ghostPose}
              bodyColor={themeColors.textSecondary}
              targetColor={themeColors.textSecondary}
              equipColor={themeColors.textSecondary}
              isGhost={true}
            />
          )}

          {/* Active Articulated Figure */}
          <ArticulatedFigure
            spec={spec}
            pose={activePose}
            bodyColor={themeColors.textPrimary}
            targetColor={themeColors.primary}
            equipColor={themeColors.textSecondary}
          />

          {/* Static Directional Arrow ONLY when static (ReduceMotion or Paused) */}
          {showStaticMode && scene.staticArrow && (
            <StaticMotionArrow
              x1={scene.staticArrow.x1}
              y1={scene.staticArrow.y1}
              x2={scene.staticArrow.x2}
              y2={scene.staticArrow.y2}
              curved={scene.staticArrow.curved}
              color={themeColors.primary}
            />
          )}
        </Svg>
      </View>

      {showLabel && (
        <Text
          style={[typography.caption, styles.phaseText, { color: themeColors.textSecondary }]}
          numberOfLines={2}
        >
          {spec.caption}
        </Text>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    width: '100%',
    borderRadius: radii.lg,
    borderWidth: borders.thin,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    overflow: 'hidden',
    position: 'relative',
  },
  svgWrapper: {
    width: '100%',
    alignItems: 'center',
  },
  pauseWrap: {
    position: 'absolute',
    top: spacing.xs,
    right: spacing.xs,
    zIndex: 10,
  },
  pauseBtn: {
    width: 32,
    height: 32,
    borderWidth: borders.thin,
    alignItems: 'center',
    justifyContent: 'center',
  },
  phaseText: {
    marginTop: spacing.xxs,
    textAlign: 'center',
    paddingHorizontal: spacing.xs,
  },
});
