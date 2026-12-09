import React, { useMemo } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import {
  addDaysToDateKey,
  getWeekdayNamePT,
  getWeekStartDateKey,
  toLocalDateKey,
} from '../services/dateUtils';
import { radii, spacing, typography } from '../theme/tokens';
import { DayPlan } from '../types';

interface Props {
  visible: boolean;
  onClose: () => void;
  onSelectDay: (dayPlan: DayPlan) => void;
}

export const ChooseWorkoutModal: React.FC<Props> = ({
  visible,
  onClose,
  onSelectDay,
}) => {
  const { themeColors, weeklyPlan, history, activeSession } = useApp();

  const now = useMemo(() => new Date(), []);
  const todayKey = toLocalDateKey(now);
  const todayDow = now.getDay();
  const weekStartKey = getWeekStartDateKey(now);

  const trainableDays = useMemo(() => {
    if (!weeklyPlan) return [];
    return weeklyPlan.days
      .filter((d) => !d.isRest && d.exercises.length > 0)
      .sort((a, b) => a.dayOfWeek - b.dayOfWeek);
  }, [weeklyPlan]);

  const weekStatusByDow = useMemo(() => {
    const map: Record<number, { completed: boolean; missed: boolean }> = {};
    for (let idx = 0; idx < 6; idx++) {
      const dow = idx + 1; // 1=Mon .. 6=Sat
      const dateKey = addDaysToDateKey(weekStartKey, idx);
      const doneInHistory = history.some(
        (h) => h.dateKey >= weekStartKey && h.dateKey <= todayKey && h.dayOfWeek === dow
      );
      map[dow] = {
        completed: doneInHistory,
        missed: !doneInHistory && dateKey < todayKey,
      };
    }
    return map;
  }, [weekStartKey, todayKey, history]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      accessibilityViewIsModal={true}
    >
      <View style={styles.backdrop}>
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: themeColors.surface,
              borderColor: themeColors.border + '40',
            },
          ]}
        >
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text
                style={[typography.titleMd, { color: themeColors.textPrimary }]}
                accessibilityRole="header"
              >
                Escolher outro treino
              </Text>
              <Text style={[typography.bodyMd, { color: themeColors.textSecondary }]}>
                Selecione qualquer treino da sua programação semanal para fazer hoje
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel="Fechar seleção de treino"
            >
              <Ionicons name="close" size={24} color={themeColors.textPrimary} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.list}>
            {trainableDays.length === 0 ? (
              <View style={styles.emptyBox}>
                <Text
                  style={[
                    typography.bodyMd,
                    { color: themeColors.textSecondary, textAlign: 'center' },
                  ]}
                >
                  Nenhum treino disponível no plano atual. Verifique suas preferências no Perfil.
                </Text>
              </View>
            ) : (
              trainableDays.map((day) => {
                const isActive =
                  activeSession?.dateKey === todayKey &&
                  activeSession.dayOfWeek === day.dayOfWeek;
                const isToday = day.dayOfWeek === todayDow;
                const weekState = weekStatusByDow[day.dayOfWeek];

                let badgeText: string | null = null;
                let badgeColor = themeColors.primary;
                if (isActive) {
                  badgeText = 'Em andamento';
                  badgeColor = themeColors.warning;
                } else if (isToday) {
                  badgeText = 'Hoje';
                  badgeColor = themeColors.primary;
                } else if (weekState?.completed) {
                  badgeText = 'Feito na semana';
                  badgeColor = themeColors.success;
                } else if (weekState?.missed) {
                  badgeText = 'Não realizado';
                  badgeColor = themeColors.danger;
                }

                return (
                  <Pressable
                    key={day.dayOfWeek}
                    onPress={() => onSelectDay(day)}
                    android_ripple={{ color: themeColors.primary + '22' }}
                    style={[
                      styles.dayCard,
                      {
                        backgroundColor: themeColors.surfaceElevated,
                        borderColor: isToday
                          ? themeColors.primary + '88'
                          : themeColors.border + '40',
                      },
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={`${getWeekdayNamePT(day.dayOfWeek)}, ${day.title}, ${
                      day.exercises.length
                    } exercícios, aproximadamente ${day.estimatedMinutes} minutos`}
                  >
                    <View style={styles.cardContent}>
                      <View style={styles.cardTopRow}>
                        <Text
                          style={[typography.labelSm, { color: themeColors.primary }]}
                          numberOfLines={1}
                        >
                          {getWeekdayNamePT(day.dayOfWeek).toUpperCase()}
                        </Text>
                        {badgeText && (
                          <View
                            style={[
                              styles.badge,
                              { backgroundColor: badgeColor + '24' },
                            ]}
                          >
                            <Text style={[typography.caption, { color: badgeColor }]}>
                              {badgeText}
                            </Text>
                          </View>
                        )}
                      </View>

                      <Text
                        style={[typography.titleMd, { color: themeColors.textPrimary }]}
                        numberOfLines={2}
                      >
                        {day.title}
                      </Text>

                      <Text
                        style={[typography.bodyMd, { color: themeColors.textSecondary }]}
                        numberOfLines={1}
                      >
                        {day.muscleGroups.join(' • ')} — {day.exercises.length} ex • ~
                        {day.estimatedMinutes} min
                      </Text>
                    </View>

                    <Ionicons
                      name="play-circle-outline"
                      size={24}
                      color={themeColors.primary}
                    />
                  </Pressable>
                );
              })
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '82%',
    borderTopLeftRadius: radii.lg,
    borderTopRightRadius: radii.lg,
    borderTopWidth: 1,
    padding: spacing.lg,
    gap: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  closeBtn: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    gap: spacing.sm,
    paddingBottom: spacing.xl,
  },
  dayCard: {
    minHeight: 76,
    borderRadius: radii.md,
    borderWidth: 1,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  cardContent: {
    flex: 1,
    gap: 4,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  badge: {
    paddingHorizontal: spacing.xs,
    paddingVertical: 2,
    borderRadius: radii.pill,
  },
  emptyBox: {
    padding: spacing.xl,
    alignItems: 'center',
  },
});
