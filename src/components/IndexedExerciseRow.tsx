import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useUiFeedback } from '../context/AppContext';
import { borders, radii, spacing, typography } from '../theme/tokens';

export interface ExerciseLedgerItem {
  key: string;
  name: string;
  prescription: string;
  completed?: boolean;
}

interface Props {
  items: ExerciseLedgerItem[];
}

export const IndexedExerciseList: React.FC<Props> = React.memo(function IndexedExerciseList({
  items,
}) {
  const { themeColors } = useUiFeedback();

  if (items.length === 0) return null;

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
      {items.map((item, idx) => {
        const indexLabel = String(idx + 1).padStart(2, '0');
        const isLast = idx === items.length - 1;

        return (
          <View
            key={item.key}
            style={[
              styles.row,
              !isLast && {
                borderBottomWidth: borders.hairline,
                borderBottomColor: themeColors.borderSubtle,
              },
            ]}
          >
            <Text
              style={[
                typography.metricSm,
                styles.indexText,
                {
                  color: item.completed
                    ? themeColors.success
                    : themeColors.primary,
                },
              ]}
            >
              {indexLabel}
            </Text>

            <Text
              style={[
                typography.bodyMd,
                styles.nameText,
                { color: themeColors.textPrimary },
              ]}
              numberOfLines={1}
            >
              {item.name}
            </Text>

            <View
              style={[
                styles.badge,
                {
                  backgroundColor: item.completed
                    ? themeColors.successSoft
                    : themeColors.surface,
                  borderColor: item.completed
                    ? themeColors.success
                    : themeColors.borderSubtle,
                },
              ]}
            >
              <Text
                style={[
                  typography.metricSm,
                  {
                    color: item.completed
                      ? themeColors.success
                      : themeColors.textSecondary,
                  },
                ]}
              >
                {item.prescription}
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    borderRadius: radii.md,
    borderWidth: borders.thin,
    overflow: 'hidden',
  },
  row: {
    minHeight: 44,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  indexText: {
    width: 24,
  },
  nameText: {
    flex: 1,
    fontWeight: '600',
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.xs,
    borderWidth: borders.thin,
  },
});
