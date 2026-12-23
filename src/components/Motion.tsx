import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleProp, Text, TextProps, View, ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useUiFeedback } from '../context/AppContext';
import { motion, radii } from '../theme/tokens';

const EASE = Easing.bezier(...motion.ease);
const AnimatedPath = Animated.createAnimatedComponent(Path);

interface RevealProps {
  /** Position in the entrance order; later items start a little later. */
  order?: number;
  /** Horizontal travel instead of the default rise, e.g. when moving to the next exercise. */
  fromX?: number;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

/** One short fade and rise when content first appears. Give it a `key` to replay on change. */
export const Reveal: React.FC<RevealProps> = ({ order = 0, fromX, style, children }) => {
  const { reduceMotionEnabled } = useUiFeedback();
  const [progress] = useState(() => new Animated.Value(reduceMotionEnabled ? 1 : 0));

  useEffect(() => {
    if (reduceMotionEnabled) {
      progress.setValue(1);
      return;
    }
    const anim = Animated.timing(progress, {
      toValue: 1,
      duration: motion.duration.enter,
      delay: Math.min(order, 5) * motion.stagger,
      easing: EASE,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [order, progress, reduceMotionEnabled]);

  const travel = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [fromX ?? motion.riseDistance, 0],
  });

  return (
    <Animated.View
      style={[
        style,
        {
          opacity: progress,
          transform: [fromX === undefined ? { translateY: travel } : { translateX: travel }],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
};

interface ProgressFillProps {
  /** 0..1 */
  ratio: number;
  color: string;
  trackColor: string;
  height?: number;
  /** Use 1000 with `linear` for a countdown that glides between seconds. */
  durationMs?: number;
  linear?: boolean;
}

export const ProgressFill: React.FC<ProgressFillProps> = ({
  ratio,
  color,
  trackColor,
  height = 4,
  durationMs = motion.duration.enter,
  linear = false,
}) => {
  const { reduceMotionEnabled } = useUiFeedback();
  const [scale] = useState(() => new Animated.Value(ratio));

  useEffect(() => {
    if (reduceMotionEnabled) {
      scale.setValue(ratio);
      return;
    }
    const anim = Animated.timing(scale, {
      toValue: ratio,
      duration: durationMs,
      easing: linear ? Easing.linear : EASE,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [ratio, durationMs, linear, reduceMotionEnabled, scale]);

  return (
    <View style={{ height, borderRadius: radii.pill, backgroundColor: trackColor, overflow: 'hidden' }}>
      <Animated.View
        style={{
          height,
          width: '100%',
          backgroundColor: color,
          transformOrigin: '0% 50%',
          transform: [{ scaleX: scale }],
        }}
      />
    </View>
  );
};

interface AnimatedNumberProps extends TextProps {
  value: number;
}

/** Counts from the previous value to the new one. */
export const AnimatedNumber: React.FC<AnimatedNumberProps> = ({ value, ...rest }) => {
  const { reduceMotionEnabled } = useUiFeedback();
  const [shown, setShown] = useState(reduceMotionEnabled ? value : 0);
  const shownRef = useRef(shown);

  useEffect(() => {
    const from = shownRef.current;
    const duration = reduceMotionEnabled || from === value ? 0 : 600;
    let frame = 0;
    let start: number | null = null;
    const tick = (now: number) => {
      start ??= now;
      const u = duration === 0 ? 1 : Math.min(1, (now - start) / duration);
      const next = Math.round(from + (value - from) * (1 - Math.pow(1 - u, 3)));
      shownRef.current = next;
      setShown(next);
      if (u < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, reduceMotionEnabled]);

  return <Text {...rest}>{shown}</Text>;
};

interface DrawnStrokeProps {
  d: string;
  length: number;
  color: string;
  width: number;
  drawn: boolean;
}

/** A stroke that draws itself when `drawn` turns true. */
const DrawnStroke: React.FC<DrawnStrokeProps> = ({ d, length, color, width, drawn }) => {
  const { reduceMotionEnabled } = useUiFeedback();
  const [offset] = useState(() => new Animated.Value(drawn ? 0 : length));
  const [visible, setVisible] = useState(drawn);
  if (drawn && !visible) setVisible(true);

  useEffect(() => {
    const target = drawn ? 0 : length;
    if (reduceMotionEnabled) {
      offset.setValue(target);
      return;
    }
    const anim = Animated.timing(offset, {
      toValue: target,
      duration: motion.duration.change,
      easing: EASE,
      useNativeDriver: false,
    });
    anim.start(({ finished }) => {
      if (finished && !drawn) setVisible(false);
    });
    return () => anim.stop();
  }, [drawn, length, offset, reduceMotionEnabled]);

  if (!visible || (reduceMotionEnabled && !drawn)) return null;
  return (
    <AnimatedPath
      d={d}
      stroke={color}
      strokeWidth={width}
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
      strokeDasharray={[length, length]}
      strokeDashoffset={offset}
    />
  );
};

/** Checkmark drawn by hand when a set is done. */
export const DrawnCheck: React.FC<{ checked: boolean; color: string; size?: number }> = ({
  checked,
  color,
  size = 16,
}) => (
  <Svg width={size} height={size} viewBox="0 0 16 16">
    <DrawnStroke d="M 3 8.6 L 6.6 12 L 13 4.4" length={16} color={color} width={2} drawn={checked} />
  </Svg>
);

interface TallyProps {
  done: number;
  total: number;
  color: string;
  mutedColor: string;
  height?: number;
}

// Small fixed irregularities so the strokes look chalked by hand, not typeset.
const TILT = [0.7, -0.4, 0.3, -0.8];
const TALLY_STEP = 5;
const TALLY_GROUP = 4 * TALLY_STEP + 8;

/**
 * Chalk tally, the way sets are counted on a gym wall: four strokes and a slash.
 * This is the app's signature detail and always counts sets or workouts, nothing else.
 */
export const ChalkTally: React.FC<TallyProps> = React.memo(function ChalkTally({
  done,
  total,
  color,
  mutedColor,
  height = 16,
}) {
  if (total <= 0) return null;
  const strokes = Array.from({ length: total }, (_, i) => {
    const group = Math.floor(i / 5) * TALLY_GROUP;
    const pos = i % 5;
    if (pos === 4) return `M ${group + 0.5} 12.6 L ${group + 3 * TALLY_STEP + 5} 3.6`;
    const x = group + 3 + pos * TALLY_STEP;
    return `M ${x + TILT[pos]} 2 L ${x - TILT[pos]} 14`;
  });
  const lastPos = (total - 1) % 5;
  const width =
    Math.floor((total - 1) / 5) * TALLY_GROUP + (lastPos === 4 ? 21 : 6 + lastPos * TALLY_STEP);

  return (
    <Svg width={(width * height) / 16} height={height} viewBox={`0 0 ${width} 16`}>
      {strokes.map((d, i) => (
        <React.Fragment key={i}>
          <Path d={d} stroke={mutedColor} strokeWidth={1.8} strokeLinecap="round" />
          <DrawnStroke d={d} length={20} color={color} width={2} drawn={i < done} />
        </React.Fragment>
      ))}
    </Svg>
  );
});
