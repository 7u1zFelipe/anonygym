import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  AppStateStatus,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import Svg, { Ellipse, G, Line, Path, Polygon, Rect } from 'react-native-svg';
import { useUiFeedback } from '../context/AppContext';
import { getExerciseAnimation, sampleExercisePose } from '../services/exerciseAnimations';
import {
  buildFigure,
  buildMotionTrace,
  cameraFrame,
  FigurePalette,
  FigureShape,
  groundShadow,
} from '../services/figureGeometry';
import { borders, radii, spacing, typography } from '../theme/tokens';
import { ThemeMode } from '../types';
import { MotionPressable } from './MotionPressable';

interface Props {
  illustrationKey: string;
  exerciseName?: string;
  size?: number;
  paused?: boolean;
  accessibilityLabel?: string;
  /** Hides the written cue when the screen already explains the exercise. */
  showCaption?: boolean;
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

const FIGURE_PALETTES: Record<ThemeMode, Omit<FigurePalette, 'muscle'>> = {
  dark: {
    body: '#E2E0DA',
    bodyShade: '#B4B2AC',
    bodyFar: '#85837F',
    hair: '#6B6660',
    shorts: '#4C5059',
    shortsFar: '#383B42',
    shoe: '#8E939D',
    shoeFar: '#5C6068',
    iron: '#5D616A',
    ironLight: '#A9ADB6',
    band: '#E0893E',
    bag: '#7A6248',
    bagLight: '#B99A74',
  },
  light: {
    body: '#6C6F76',
    bodyShade: '#53565C',
    bodyFar: '#A3A5AA',
    hair: '#2B2A29',
    shorts: '#2C2F35',
    shortsFar: '#7C7F86',
    shoe: '#1F2125',
    shoeFar: '#888B91',
    iron: '#34373D',
    ironLight: '#8C9098',
    band: '#C9641A',
    bag: '#7A6248',
    bagLight: '#C9AE8C',
  },
};

const FigureShapes: React.FC<{ shapes: FigureShape[]; opacity?: number }> = ({ shapes, opacity = 1 }) => (
  <G opacity={opacity}>
    {shapes.map((shape) => (
      <Path
        key={shape.id}
        d={shape.d}
        fill={shape.fill ?? 'none'}
        stroke={shape.stroke}
        strokeWidth={shape.strokeWidth}
        opacity={shape.opacity}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    ))}
  </G>
);

export const ExerciseIllustration: React.FC<Props> = React.memo(function ExerciseIllustration({
  illustrationKey,
  exerciseName,
  size = 260,
  paused = false,
  accessibilityLabel,
  showCaption = true,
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

  const palette = useMemo<FigurePalette>(
    () => ({ ...FIGURE_PALETTES[theme], muscle: themeColors.primary }),
    [theme, themeColors.primary]
  );
  const trace = useMemo(
    () => buildMotionTrace(spec, (t) => sampleExercisePose(illustrationKey, t)),
    [spec, illustrationKey]
  );

  const viewBox = useMemo(
    () => cameraFrame(spec, (t) => sampleExercisePose(illustrationKey, t)),
    [spec, illustrationKey]
  );

  const showLabel = size >= 120 && showCaption;
  const computedA11yLabel =
    accessibilityLabel ??
    (exerciseName
      ? `Ilustração de ${exerciseName}: ${spec.caption}`
      : `Ilustração do exercício: ${spec.caption}`);

  const { scene } = spec;
  const shadow = scene.floorY !== undefined ? groundShadow(activePose, scene.floorY) : null;
  const guideOpacity = spec.isIsometric
    ? 0.25 + activePose.musclePulse * 0.3
    : 0.4;

  return (
    <View
      style={[
        styles.container,
        {
          minHeight: size,
          backgroundColor: themeColors.surfaceElevated,
        },
      ]}
    >
      {/* Pause / Play control (WCAG 2.2.2) — sibling to accessible image wrapper */}
      {!reduceMotion && size >= 120 && (
        <View style={styles.pauseWrap}>
          <MotionPressable
            preset="iconAction"
            haptic="selection"
            borderRadius={radii.sm}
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
          height={showLabel ? size - 44 : size}
          viewBox={viewBox}
          importantForAccessibility="no-hide-descendants"
        >
          {/* The room: wall above, rubber floor below, both running past the frame */}
          <Rect
            x={-300}
            y={-100}
            width={800}
            height={100 + (scene.floorY ?? 240)}
            fill={themeColors.surfaceAccent}
          />
          {shadow && (
            <Ellipse
              cx={shadow.cx}
              cy={(scene.floorY ?? 0) + 2.4}
              rx={shadow.rx}
              ry={2.4}
              fill="#000000"
              fillOpacity={shadow.opacity * (theme === 'dark' ? 0.42 : 0.16)}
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

          {/* The path the hands, feet or hips travel in one repetition */}
          {trace && !isCompactStatic && (
            <Path
              d={trace}
              stroke={themeColors.primary}
              strokeOpacity={0.5}
              strokeWidth={1.1}
              strokeDasharray="0.1 3"
              strokeLinecap="round"
              fill="none"
            />
          )}

          {/* Start position, shown only when the figure is still */}
          {ghostPose && (
            <FigureShapes shapes={buildFigure(spec, ghostPose, palette)} opacity={0.2} />
          )}

          <FigureShapes shapes={buildFigure(spec, activePose, palette)} />

          {/* Static Directional Arrow ONLY when static (ReduceMotion or Paused) */}
          {showStaticMode && scene.staticArrow && (
            <StaticMotionArrow
              x1={scene.staticArrow.x1}
              y1={scene.staticArrow.y1}
              x2={scene.staticArrow.x2}
              y2={scene.staticArrow.y2}
              curved={scene.staticArrow.curved}
              color={themeColors.textSecondary}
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
    alignItems: 'center',
    justifyContent: 'flex-start',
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
    minHeight: 44,
    paddingVertical: spacing.xxs,
    textAlign: 'center',
    textAlignVertical: 'center',
    paddingHorizontal: spacing.md,
  },
});
