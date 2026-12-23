import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useUiFeedback } from '../context/AppContext';
import { ChalkTally } from './Motion';
import { borders, fonts, spacing, typography } from '../theme/tokens';

export interface ExerciseLedgerItem {
  key: string;
  name: string;
  prescription: string;
  completed?: boolean;
  /** Sets done and planned; shown as a chalk tally once a session is running. */
  sets?: { done: number; total: number };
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
        { borderColor: themeColors.borderSubtle },
      ]}
    >
      {items.map((item, idx) => {
        const indexLabel = String(idx + 1);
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
                    : themeColors.textMuted,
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

            {item.sets && (
              <ChalkTally
                done={item.sets.done}
                total={item.sets.total}
                color={item.completed ? themeColors.success : themeColors.textPrimary}
                mutedColor={themeColors.border}
              />
            )}

            <Text
              style={[
                typography.metricSm,
                styles.prescription,
                { color: item.completed ? themeColors.success : themeColors.textSecondary },
              ]}
            >
              {item.prescription}
            </Text>
          </View>
        );
      })}
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    borderTopWidth: borders.hairline,
    borderBottomWidth: borders.hairline,
  },
  row: {
    minHeight: 44,
    paddingVertical: spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  indexText: {
    width: 16,
  },
  nameText: {
    flex: 1,
    fontFamily: fonts.medium,
  },
  prescription: {
    minWidth: 48,
    textAlign: 'right',
  },
});
