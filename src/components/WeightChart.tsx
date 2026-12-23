import React, { useEffect, useMemo, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import Svg, {
  Circle,
  Line,
  Path,
  Text as SvgText,
} from 'react-native-svg';
import { useUiFeedback } from '../context/AppContext';
import { formatShortDatePT } from '../services/dateUtils';
import { prepareWeightChartData } from '../services/statsAndCalendar';
import { borders, fonts, motion, radii, spacing, typography } from '../theme/tokens';
import { WeightEntry } from '../types';

const AnimatedPath = Animated.createAnimatedComponent(Path);

interface Props {
  entries: WeightEntry[];
}

export const WeightChart: React.FC<Props> = React.memo(function WeightChart({ entries }) {
  const { themeColors, reduceMotionEnabled } = useUiFeedback();
  const chart = useMemo(() => prepareWeightChartData(entries), [entries]);
  const [draw] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (reduceMotionEnabled) {
      draw.setValue(1);
      return;
    }
    draw.setValue(0);
    const anim = Animated.timing(draw, {
      toValue: 1,
      duration: motion.duration.draw,
      easing: Easing.bezier(...motion.ease),
      useNativeDriver: false,
    });
    anim.start();
    return () => anim.stop();
  }, [entries, draw, reduceMotionEnabled]);

  if (!chart.canRenderChart) {
    return (
      <View
        style={[
          styles.emptyCard,
          {
            backgroundColor: themeColors.surfaceElevated,
            borderColor: themeColors.borderSubtle,
          },
        ]}
      >
        <Text style={[typography.titleMd, { color: themeColors.textPrimary }]}>
          {entries.length === 1
            ? `Peso atual: ${entries[0].weightKg.toFixed(1).replace('.', ',')} kg`
            : 'Sem registros de peso ainda'}
        </Text>
        <Text
          style={[
            typography.bodyMd,
            { color: themeColors.textSecondary, textAlign: 'center', marginTop: spacing.xs },
          ]}
        >
          A curva aparece a partir do segundo registro
        </Text>
      </View>
    );
  }

  const width = 300;
  const height = 166;
  const padLeft = 38;
  const padRight = 16;
  const padTop = 18;
  const padBottom = 28;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;
  const baseY = padTop + innerH;

  const { minY, maxY, entries: sorted } = chart;
  const rangeY = Math.max(0.1, maxY - minY);

  const coords = sorted.map((item, idx) => {
    const x =
      sorted.length === 1
        ? padLeft + innerW / 2
        : padLeft + (idx / (sorted.length - 1)) * innerW;
    const y = padTop + ((maxY - item.weightKg) / rangeY) * innerH;
    return { x, y, item };
  });

  const last = coords[coords.length - 1];
  const linePath = coords
    .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ');
  const lineLength =
    1 +
    coords.reduce(
      (sum, c, i) => (i === 0 ? 0 : sum + Math.hypot(c.x - coords[i - 1].x, c.y - coords[i - 1].y)),
      0
    );

  return (
    <View
      style={styles.chartWrap}
      accessible={true}
      accessibilityLabel={`Gráfico de evolução do peso corporal com ${sorted.length} registros. Último peso: ${last.item.weightKg} quilos.`}
    >
      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        {/* Subtle horizontal gridlines */}
        <Line
          x1={padLeft}
          y1={padTop}
          x2={width - padRight}
          y2={padTop}
          stroke={themeColors.borderSubtle}
          strokeDasharray="3,4"
        />
        <Line
          x1={padLeft}
          y1={padTop + innerH / 2}
          x2={width - padRight}
          y2={padTop + innerH / 2}
          stroke={themeColors.borderSubtle}
          strokeDasharray="3,4"
        />
        <Line
          x1={padLeft}
          y1={baseY}
          x2={width - padRight}
          y2={baseY}
          stroke={themeColors.borderSubtle}
        />

        {/* Y axis labels */}
        <SvgText x={4} y={padTop + 4} fill={themeColors.textMuted} fontSize="11" fontFamily={fonts.regular}>
          {maxY.toFixed(1).replace('.', ',')}
        </SvgText>
        <SvgText x={4} y={baseY + 4} fill={themeColors.textMuted} fontSize="11" fontFamily={fonts.regular}>
          {minY.toFixed(1).replace('.', ',')}
        </SvgText>

        {/* Curve line */}
        <AnimatedPath
          d={linePath}
          fill="none"
          stroke={themeColors.primary}
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={[lineLength, lineLength]}
          strokeDashoffset={draw.interpolate({ inputRange: [0, 1], outputRange: [lineLength, 0] })}
        />

        {/* Points + halo on latest entry */}
        {coords.map((c, idx) => {
          const isLatest = idx === coords.length - 1;
          return (
            <React.Fragment key={c.item.id}>
              <Circle
                cx={c.x}
                cy={c.y}
                r={isLatest ? '4.8' : '3.8'}
                fill={isLatest ? themeColors.primary : themeColors.textMuted}
                stroke={themeColors.surface}
                strokeWidth="2"
              />
              {(idx === 0 || isLatest) && (
                <SvgText
                  x={c.x}
                  y={height - 6}
                  fill={themeColors.textMuted}
                  fontSize="11" fontFamily={fonts.regular}
                  textAnchor={idx === 0 ? 'start' : 'end'}
                >
                  {formatShortDatePT(c.item.dateKey)}
                </SvgText>
              )}
            </React.Fragment>
          );
        })}
      </Svg>
    </View>
  );
});

const styles = StyleSheet.create({
  emptyCard: {
    borderRadius: radii.md,
    borderWidth: borders.thin,
    padding: spacing.lg,
    alignItems: 'center',
  },
  chartWrap: {
    width: '100%',
    alignItems: 'center',
    paddingVertical: spacing.xs,
  },
});
