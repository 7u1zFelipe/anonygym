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
import { borders, radii, spacing, typography } from '../theme/tokens';
import { DayPlan } from '../types';
import { MotionPressable } from './MotionPressable';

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
  const { themeColors, reduceMotionEnabled, weeklyPlan, history, activeSession } = useApp();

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
      const dow = idx + 1;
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

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduceMotionEnabled ? 'none' : 'slide'}
      onRequestClose={onClose}
      accessibilityViewIsModal={true}
    >
      <View style={[styles.backdrop, { backgroundColor: themeColors.backdrop }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

        <View
          style={[
            styles.sheet,
            {
              backgroundColor: themeColors.surface,
              borderColor: themeColors.borderSubtle,
            },
          ]}
        >
          <View style={[styles.dragHandle, { backgroundColor: themeColors.border }]} />

          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={[typography.kicker, { color: themeColors.primary }]}>
                Rotina semanal
              </Text>
              <Text
                style={[typography.titleLg, { color: themeColors.textPrimary }]}
                accessibilityRole="header"
              >
                Escolher outro treino
              </Text>
              <Text style={[typography.bodyMd, { color: themeColors.textSecondary }]}>
                Selecione qualquer treino da sua programação para fazer hoje.
              </Text>
            </View>
            <MotionPressable
              preset="iconAction"
              borderRadius={radii.md}
              onPress={onClose}
              contentStyle={[
                styles.closeBtn,
                {
                  backgroundColor: themeColors.surfaceElevated,
                  borderColor: themeColors.borderSubtle,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Fechar seleção de treino"
            >
              <Ionicons name="close" size={20} color={themeColors.textPrimary} />
            </MotionPressable>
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
                let badgeBg = themeColors.primarySoft;
                if (isActive) {
                  badgeText = 'Em andamento';
                  badgeColor = themeColors.warning;
                  badgeBg = themeColors.warningSoft;
                } else if (isToday) {
                  badgeText = 'Hoje';
                  badgeColor = themeColors.primary;
                  badgeBg = themeColors.primarySoft;
                } else if (weekState?.completed) {
                  badgeText = 'Concluído';
                  badgeColor = themeColors.success;
                  badgeBg = themeColors.successSoft;
                } else if (weekState?.missed) {
                  badgeText = 'Pendente';
                  badgeColor = themeColors.danger;
                  badgeBg = themeColors.dangerSoft;
                }

                return (
                  <MotionPressable
                    key={day.dayOfWeek}
                    preset="card"
                    sound="click"
                    borderRadius={radii.lg}
                    onPress={() => onSelectDay(day)}
                    contentStyle={[
                      styles.dayCard,
                      {
                        backgroundColor: isToday
                          ? themeColors.surfaceAccent
                          : themeColors.surfaceElevated,
                        borderColor: isToday
                          ? themeColors.primary
                          : themeColors.borderSubtle,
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
                          style={[typography.kicker, { color: themeColors.primary }]}
                          numberOfLines={1}
                        >
                          {getWeekdayNamePT(day.dayOfWeek)}
                        </Text>
                        {badgeText && (
                          <View style={[styles.badge, { backgroundColor: badgeBg }]}>
                            <Text
                              style={[
                                typography.caption,
                                { color: badgeColor, fontWeight: '700' },
                              ]}
                            >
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
                        style={[typography.metricSm, { color: themeColors.textSecondary }]}
                        numberOfLines={1}
                      >
                        {day.muscleGroups.join(' · ')} — {day.exercises.length} ex · ~
                        {day.estimatedMinutes} min
                      </Text>
                    </View>

                    <View
                      style={[
                        styles.playPill,
                        { backgroundColor: themeColors.primarySoft },
                      ]}
                    >
                      <Ionicons name="play" size={16} color={themeColors.primary} />
                    </View>
                  </MotionPressable>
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
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '84%',
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    borderTopWidth: borders.thin,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.lg,
    gap: spacing.md,
  },
  dragHandle: {
    width: 38,
    height: 4,
    borderRadius: radii.pill,
    alignSelf: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  closeBtn: {
    width: 44,
    height: 44,
    borderWidth: borders.thin,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    gap: spacing.sm,
    paddingBottom: spacing.xl,
  },
  dayCard: {
    minHeight: 78,
    borderWidth: borders.thin,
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
  playPill: {
    width: 36,
    height: 36,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBox: {
    padding: spacing.xl,
    alignItems: 'center',
  },
});
