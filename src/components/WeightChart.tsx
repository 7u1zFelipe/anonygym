import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  Line,
  LinearGradient,
  Path,
  Polyline,
  Stop,
  Text as SvgText,
} from 'react-native-svg';
import { useUiFeedback } from '../context/AppContext';
import { formatShortDatePT } from '../services/dateUtils';
import { prepareWeightChartData } from '../services/statsAndCalendar';
import { borders, radii, spacing, typography } from '../theme/tokens';
import { WeightEntry } from '../types';

interface Props {
  entries: WeightEntry[];
}

export const WeightChart: React.FC<Props> = React.memo(function WeightChart({ entries }) {
  const { themeColors } = useUiFeedback();
  const chart = useMemo(() => prepareWeightChartData(entries), [entries]);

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
            ? `Peso atual: ${entries[0].weightKg.toFixed(1)} kg`
            : 'Sem registros de peso ainda'}
        </Text>
        <Text
          style={[
            typography.bodyMd,
            { color: themeColors.textSecondary, textAlign: 'center', marginTop: spacing.xs },
          ]}
        >
          Adicione pelo menos 2 registros reais para acompanhar a curva de evolução do seu peso.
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

  const pointsAttr = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const first = coords[0];
  const last = coords[coords.length - 1];
  const areaPath = [
    `M ${first.x.toFixed(1)} ${baseY.toFixed(1)}`,
    ...coords.map((c) => `L ${c.x.toFixed(1)} ${c.y.toFixed(1)}`),
    `L ${last.x.toFixed(1)} ${baseY.toFixed(1)}`,
    'Z',
  ].join(' ');

  return (
    <View
      style={styles.chartWrap}
      accessible={true}
      accessibilityLabel={`Gráfico de evolução do peso corporal com ${sorted.length} registros. Último peso: ${last.item.weightKg} quilos.`}
    >
      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        <Defs>
          <LinearGradient id="weightAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={themeColors.primary} stopOpacity="0.24" />
            <Stop offset="1" stopColor={themeColors.primary} stopOpacity="0" />
          </LinearGradient>
        </Defs>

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
        <SvgText x={4} y={padTop + 4} fill={themeColors.textMuted} fontSize="10">
          {maxY.toFixed(1)}
        </SvgText>
        <SvgText x={4} y={baseY + 4} fill={themeColors.textMuted} fontSize="10">
          {minY.toFixed(1)}
        </SvgText>

        {/* Gradient area under line */}
        <Path d={areaPath} fill="url(#weightAreaGrad)" />

        {/* Curve line */}
        <Polyline
          fill="none"
          stroke={themeColors.primary}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={pointsAttr}
        />

        {/* Points + halo on latest entry */}
        {coords.map((c, idx) => {
          const isLatest = idx === coords.length - 1;
          return (
            <React.Fragment key={c.item.id}>
              {isLatest && (
                <Circle
                  cx={c.x}
                  cy={c.y}
                  r="8.5"
                  fill={themeColors.primary}
                  fillOpacity="0.22"
                />
              )}
              <Circle
                cx={c.x}
                cy={c.y}
                r={isLatest ? '4.8' : '3.8'}
                fill={themeColors.primary}
                stroke={themeColors.surface}
                strokeWidth="2"
              />
              {(idx === 0 || isLatest) && (
                <SvgText
                  x={c.x}
                  y={height - 6}
                  fill={themeColors.textMuted}
                  fontSize="10"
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
