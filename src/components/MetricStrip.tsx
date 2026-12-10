import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useUiFeedback } from '../context/AppContext';
import { borders, radii, spacing, typography } from '../theme/tokens';

export interface MetricStripItem {
  label: string;
  value: string;
  accent?: boolean;
}

interface Props {
  items: MetricStripItem[];
}

export const MetricStrip: React.FC<Props> = React.memo(function MetricStrip({ items }) {
  const { themeColors } = useUiFeedback();

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: themeColors.surfaceElevated,
          borderColor: themeColors.borderSubtle,
        },
      ]}
    >
      {items.map((item, idx) => (
        <React.Fragment key={item.label}>
          {idx > 0 && (
            <View
              style={[
                styles.divider,
                { backgroundColor: themeColors.borderSubtle },
              ]}
            />
          )}
          <View
            style={styles.cell}
            accessible={true}
            accessibilityLabel={`${item.label}: ${item.value}`}
          >
            <Text
              style={[typography.kicker, { color: themeColors.textMuted }]}
              numberOfLines={1}
            >
              {item.label}
            </Text>
            <Text
              style={[
                typography.metricMd,
                {
                  color: item.accent
                    ? themeColors.primary
                    : themeColors.textPrimary,
                  marginTop: 2,
                },
              ]}
              numberOfLines={1}
            >
              {item.value}
            </Text>
          </View>
        </React.Fragment>
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    borderRadius: radii.md,
    borderWidth: borders.thin,
    alignItems: 'center',
  },
  divider: {
    width: borders.thin,
    alignSelf: 'stretch',
    marginVertical: spacing.xs,
  },
  cell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: spacing.xs,
  },
});
