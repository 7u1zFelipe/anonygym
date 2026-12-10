import React, { useEffect, useMemo, useRef } from 'react';
import {
  AccessibilityInfo,
  findNodeHandle,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import {
  buildDayPlanFromCustomWorkout,
  getDayPlanSource,
  WEEKDAY_ORDER,
} from '../services/customWorkouts';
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
  onSelectDay: (dayPlan: DayPlan, isAdHocCustom?: boolean) => void;
  onOpenMyWorkouts?: () => void;
}

export const ChooseWorkoutModal: React.FC<Props> = ({
  visible,
  onClose,
  onSelectDay,
  onOpenMyWorkouts,
}) => {
  const insets = useSafeAreaInsets();
  const {
    themeColors,
    reduceMotionEnabled,
    weeklyPlan,
    customWorkouts,
    history,
    activeSession,
  } = useApp();

  const titleRef = useRef<React.ComponentRef<typeof Text>>(null);

  useEffect(() => {
    if (!visible) return;
    const timer = setTimeout(() => {
      const tag = findNodeHandle(titleRef.current);
      if (tag) AccessibilityInfo.setAccessibilityFocus(tag);
    }, 150);
    return () => clearTimeout(timer);
  }, [visible]);

  const now = useMemo(() => new Date(), []);
  const todayKey = toLocalDateKey(now);
  const todayDow = now.getDay();
  const weekStartKey = getWeekStartDateKey(now);

  const trainableDays = useMemo(() => {
    if (!weeklyPlan) return [];
    return WEEKDAY_ORDER.map((dow) =>
      weeklyPlan.days.find((d) => d.dayOfWeek === dow)
    ).filter((d): d is DayPlan => Boolean(d && !d.isRest && d.exercises.length > 0));
  }, [weeklyPlan]);

  // Custom workouts not already scheduled in any day of the current week (avoid duplicates)
  const unassignedCustomWorkouts = useMemo(() => {
    const assignedIds = new Set(
      trainableDays
        .filter((d) => getDayPlanSource(d) === 'custom' && d.customWorkoutId)
        .map((d) => d.customWorkoutId!)
    );
    return customWorkouts.filter((cw) => !assignedIds.has(cw.id));
  }, [trainableDays, customWorkouts]);

  const weekStatusByDow = useMemo(() => {
    const map: Record<number, { completed: boolean; missed: boolean }> = {};
    for (let idx = 0; idx < 7; idx++) {
      const dow = WEEKDAY_ORDER[idx];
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

  const hasAnyOptions =
    trainableDays.length > 0 || unassignedCustomWorkouts.length > 0;

  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduceMotionEnabled ? 'none' : 'slide'}
      onRequestClose={onClose}
      accessibilityViewIsModal={true}
    >
      <View style={[styles.backdrop, { backgroundColor: themeColors.backdrop }]}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessible={false}
          importantForAccessibility="no"
        />

        <View
          style={[
            styles.sheet,
            {
              backgroundColor: themeColors.surface,
              borderColor: themeColors.borderSubtle,
              paddingBottom: Math.max(spacing.lg, insets.bottom),
            },
          ]}
        >
          <View
            style={[styles.dragHandle, { backgroundColor: themeColors.border }]}
            accessible={false}
            importantForAccessibility="no"
          />

          <View style={styles.header}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[typography.kicker, { color: themeColors.primary }]}>
                Rotina e personalizados
              </Text>
              <Text
                ref={titleRef}
                style={[typography.titleLg, { color: themeColors.textPrimary }]}
                accessibilityRole="header"
              >
                Escolher outro treino
              </Text>
              <Text style={[typography.bodyMd, { color: themeColors.textSecondary }]}>
                Escolha um treino da semana ou um dos seus treinos personalizados para fazer hoje.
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
                  borderColor: themeColors.border,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Fechar seleção de treino"
            >
              <Ionicons name="close" size={20} color={themeColors.textPrimary} />
            </MotionPressable>
          </View>

          <ScrollView contentContainerStyle={styles.list}>
            {!hasAnyOptions ? (
              <View style={styles.emptyBox}>
                <Text style={[typography.titleMd, { color: themeColors.textPrimary }]}>
                  Nenhum treino disponível
                </Text>
                <Text
                  style={[
                    typography.bodyMd,
                    { color: themeColors.textSecondary, textAlign: 'center' },
                  ]}
                >
                  Todos os dias estão como descanso e você ainda não criou treinos personalizados.
                </Text>
              </View>
            ) : (
              <>
                {trainableDays.length > 0 && (
                  <View style={styles.section}>
                    <Text style={[typography.kicker, { color: themeColors.textMuted }]}>
                      Da sua semana
                    </Text>

                    {trainableDays.map((day) => {
                      const isActive =
                        activeSession?.dateKey === todayKey &&
                        !activeSession.isAdHocCustom &&
                        activeSession.dayOfWeek === day.dayOfWeek;
                      const isToday = day.dayOfWeek === todayDow;
                      const weekState = weekStatusByDow[day.dayOfWeek];
                      const isCustom = getDayPlanSource(day) === 'custom';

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
                          onPress={() => onSelectDay(day, false)}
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
                          accessibilityLabel={`${getWeekdayNamePT(day.dayOfWeek)}${
                            badgeText ? `, ${badgeText}` : ''
                          }, ${day.title}, treino ${
                            isCustom ? 'personalizado' : 'do app'
                          }, ${day.exercises.length} exercícios, aproximadamente ${
                            day.estimatedMinutes
                          } minutos`}
                        >
                          <View style={styles.cardContent}>
                            <View style={styles.cardTopRow}>
                              <Text
                                style={[typography.kicker, { color: themeColors.primary }]}
                                numberOfLines={1}
                              >
                                {getWeekdayNamePT(day.dayOfWeek)}
                              </Text>
                              <View style={styles.badgesGroup}>
                                {isCustom && (
                                  <View
                                    style={[
                                      styles.badge,
                                      { backgroundColor: themeColors.primarySoft },
                                    ]}
                                  >
                                    <Ionicons
                                      name="sparkles-outline"
                                      size={11}
                                      color={themeColors.primary}
                                      importantForAccessibility="no"
                                    />
                                    <Text
                                      style={[
                                        typography.caption,
                                        { color: themeColors.primary, fontWeight: '700' },
                                      ]}
                                    >
                                      Personalizado
                                    </Text>
                                  </View>
                                )}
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
                            accessible={false}
                            importantForAccessibility="no-hide-descendants"
                          >
                            <Ionicons name="play" size={16} color={themeColors.primary} />
                          </View>
                        </MotionPressable>
                      );
                    })}
                  </View>
                )}

                {unassignedCustomWorkouts.length > 0 && (
                  <View style={styles.section}>
                    <Text style={[typography.kicker, { color: themeColors.textMuted }]}>
                      Meus treinos
                    </Text>

                    {unassignedCustomWorkouts.map((cw) => {
                      const isActive =
                        activeSession?.dateKey === todayKey &&
                        Boolean(activeSession.isAdHocCustom) &&
                        activeSession.sourceCustomWorkoutId === cw.id;

                      return (
                        <MotionPressable
                          key={cw.id}
                          preset="card"
                          sound="click"
                          borderRadius={radii.lg}
                          onPress={() =>
                            onSelectDay(buildDayPlanFromCustomWorkout(-1, cw), true)
                          }
                          contentStyle={[
                            styles.dayCard,
                            {
                              backgroundColor: isActive
                                ? themeColors.surfaceAccent
                                : themeColors.surfaceElevated,
                              borderColor: isActive
                                ? themeColors.primary
                                : themeColors.borderSubtle,
                            },
                          ]}
                          accessibilityRole="button"
                          accessibilityLabel={`${cw.name}, treino personalizado${
                            isActive ? ', em andamento' : ''
                          }, ${cw.exercises.length} exercícios, aproximadamente ${
                            cw.estimatedMinutes
                          } minutos`}
                        >
                          <View style={styles.cardContent}>
                            <View style={styles.cardTopRow}>
                              <View
                                style={[
                                  styles.badge,
                                  { backgroundColor: themeColors.primarySoft },
                                ]}
                              >
                                <Ionicons
                                  name="sparkles-outline"
                                  size={11}
                                  color={themeColors.primary}
                                  importantForAccessibility="no"
                                />
                                <Text
                                  style={[
                                    typography.caption,
                                    { color: themeColors.primary, fontWeight: '700' },
                                  ]}
                                >
                                  Personalizado
                                </Text>
                              </View>
                              {isActive && (
                                <View
                                  style={[
                                    styles.badge,
                                    { backgroundColor: themeColors.warningSoft },
                                  ]}
                                >
                                  <Text
                                    style={[
                                      typography.caption,
                                      { color: themeColors.warning, fontWeight: '700' },
                                    ]}
                                  >
                                    Em andamento
                                  </Text>
                                </View>
                              )}
                            </View>

                            <Text
                              style={[typography.titleMd, { color: themeColors.textPrimary }]}
                              numberOfLines={2}
                            >
                              {cw.name}
                            </Text>

                            <Text
                              style={[typography.metricSm, { color: themeColors.textSecondary }]}
                              numberOfLines={1}
                            >
                              {cw.muscleGroups.join(' · ')} — {cw.exercises.length} ex · ~
                              {cw.estimatedMinutes} min
                            </Text>
                          </View>

                          <View
                            style={[
                              styles.playPill,
                              { backgroundColor: themeColors.primarySoft },
                            ]}
                            accessible={false}
                            importantForAccessibility="no-hide-descendants"
                          >
                            <Ionicons name="play" size={16} color={themeColors.primary} />
                          </View>
                        </MotionPressable>
                      );
                    })}
                  </View>
                )}
              </>
            )}

            {onOpenMyWorkouts && (
              <MotionPressable
                preset="primaryCta"
                sound="click"
                borderRadius={radii.lg}
                onPress={onOpenMyWorkouts}
                contentStyle={[
                  styles.manageBtn,
                  {
                    backgroundColor: themeColors.surfaceAccent,
                    borderColor: themeColors.primary,
                  },
                ]}
                accessibilityRole="button"
                accessibilityLabel="Criar treino personalizado ou montar semana"
              >
                <Ionicons
                  name="create-outline"
                  size={18}
                  color={themeColors.primary}
                  importantForAccessibility="no"
                />
                <Text style={[typography.labelSm, { color: themeColors.primary }]}>
                  Criar treino ou montar semana
                </Text>
              </MotionPressable>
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
    maxHeight: '86%',
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    borderTopWidth: borders.thin,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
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
    width: 48,
    height: 48,
    borderWidth: borders.thin,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    gap: spacing.md,
    paddingBottom: spacing.xl,
  },
  section: {
    gap: spacing.xs,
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
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  badgesGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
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
    gap: spacing.xs,
  },
  manageBtn: {
    minHeight: 50,
    borderWidth: borders.focus,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
  },
});
