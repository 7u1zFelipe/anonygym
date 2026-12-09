import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';
import { useApp } from '../context/AppContext';
import { formatShortDatePT } from '../services/dateUtils';
import { prepareWeightChartData } from '../services/statsAndCalendar';
import { radii, spacing, typography } from '../theme/tokens';
import { WeightEntry } from '../types';

interface Props {
  entries: WeightEntry[];
}

export const WeightChart: React.FC<Props> = ({ entries }) => {
  const { themeColors } = useApp();
  const chart = prepareWeightChartData(entries);

  if (!chart.canRenderChart) {
    return (
      <View
        style={[
          styles.emptyCard,
          {
            backgroundColor: themeColors.surfaceElevated,
            borderColor: themeColors.border + '33',
          },
        ]}
      >
        <Text style={[typography.titleMd, { color: themeColors.textPrimary }]}>
          {entries.length === 1
            ? `Peso atual registrado: ${entries[0].weightKg.toFixed(1)} kg`
            : 'Sem registros de peso ainda'}
        </Text>
        <Text
          style={[
            typography.bodyMd,
            { color: themeColors.textSecondary, textAlign: 'center', marginTop: spacing.xs },
          ]}
        >
          Adicione pelo menos 2 registros reais de peso corporal para visualizar o gráfico da sua
          evolução.
        </Text>
      </View>
    );
  }

  const width = 300;
  const height = 160;
  const padLeft = 38;
  const padRight = 16;
  const padTop = 18;
  const padBottom = 28;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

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

  return (
    <View
      style={styles.chartWrap}
      accessible={true}
      accessibilityLabel={`Gráfico de evolução do peso corporal com ${sorted.length} registros. Último peso: ${
        sorted[sorted.length - 1].weightKg
      } quilos.`}
    >
      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        {/* Horizontal grid lines */}
        <Line
          x1={padLeft}
          y1={padTop}
          x2={width - padRight}
          y2={padTop}
          stroke={themeColors.border}
          strokeOpacity="0.3"
          strokeDasharray="3,3"
        />
        <Line
          x1={padLeft}
          y1={padTop + innerH / 2}
          x2={width - padRight}
          y2={padTop + innerH / 2}
          stroke={themeColors.border}
          strokeOpacity="0.3"
          strokeDasharray="3,3"
        />
        <Line
          x1={padLeft}
          y1={padTop + innerH}
          x2={width - padRight}
          y2={padTop + innerH}
          stroke={themeColors.border}
          strokeOpacity="0.4"
        />

        {/* Y axis labels */}
        <SvgText x={4} y={padTop + 4} fill={themeColors.textSecondary} fontSize="10">
          {maxY.toFixed(1)}
        </SvgText>
        <SvgText x={4} y={padTop + innerH + 4} fill={themeColors.textSecondary} fontSize="10">
          {minY.toFixed(1)}
        </SvgText>

        {/* Line */}
        <Polyline
          fill="none"
          stroke={themeColors.primary}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={pointsAttr}
        />

        {/* Points + X labels for first and last */}
        {coords.map((c, idx) => (
          <React.Fragment key={c.item.id}>
            <Circle
              cx={c.x}
              cy={c.y}
              r="4.5"
              fill={themeColors.primary}
              stroke={themeColors.surface}
              strokeWidth="2"
            />
            {(idx === 0 || idx === coords.length - 1) && (
              <SvgText
                x={c.x}
                y={height - 6}
                fill={themeColors.textSecondary}
                fontSize="10"
                textAnchor={idx === 0 ? 'start' : 'end'}
              >
                {formatShortDatePT(c.item.dateKey)}
              </SvgText>
            )}
          </React.Fragment>
        ))}
      </Svg>
    </View>
  );
};

const styles = StyleSheet.create({
  emptyCard: {
    borderRadius: radii.md,
    borderWidth: 1,
    padding: spacing.lg,
    alignItems: 'center',
  },
  chartWrap: {
    width: '100%',
    alignItems: 'center',
    paddingVertical: spacing.xs,
  },
});
