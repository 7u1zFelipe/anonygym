import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import {
  ExerciseLedgerItem,
  IndexedExerciseList,
} from '../../components/IndexedExerciseRow';
import { MotionPressable } from '../../components/MotionPressable';
import { useApp } from '../../context/AppContext';
import {
  formatDurationReadable,
  getMonthNamePT,
  getWeekdayNamePT,
  parseLocalDateKey,
  toLocalDateKey,
} from '../../services/dateUtils';
import {
  buildHistoryMap,
  getCalendarDayStatus,
} from '../../services/statsAndCalendar';
import { borders, elevation, radii, spacing, typography } from '../../theme/tokens';

type CalendarDayStatus = ReturnType<typeof getCalendarDayStatus>;

const WEEKDAY_HEADERS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

interface CalendarDayCellProps {
  dateKey: string;
  day: number;
  status: CalendarDayStatus;
  isSelected: boolean;
  isToday: boolean;
  bgColor: string;
  borderColor: string;
  textColor: string;
  dotColor: string | null;
  rippleColor: string;
  onSelect: (dateKey: string) => void;
}

const CalendarDayCell = React.memo<CalendarDayCellProps>(function CalendarDayCell({
  dateKey,
  day,
  status,
  isSelected,
  isToday,
  bgColor,
  borderColor,
  textColor,
  dotColor,
  rippleColor,
  onSelect,
}) {
  const statusText =
    status === 'completed'
      ? 'treino concluído'
      : status === 'rest'
      ? 'descanso programado'
      : status === 'missed'
      ? 'treino não realizado'
      : 'futuro';

  const a11yLabel = isToday
    ? `Dia ${day}, hoje, status: ${statusText}`
    : `Dia ${day}, status: ${statusText}`;

  return (
    <View style={styles.dayCellSlot}>
      <Pressable
        onPress={() => onSelect(dateKey)}
        android_ripple={{ color: rippleColor, borderless: false }}
        style={({ pressed }) => [
          styles.dayCell,
          {
            backgroundColor: bgColor,
            borderColor,
            borderWidth: isSelected ? 2 : isToday ? borders.thin : 0,
            opacity: pressed ? 0.78 : 1,
          },
        ]}
        accessibilityRole="button"
        accessibilityState={{ selected: isSelected }}
        accessibilityLabel={a11yLabel}
      >
        <Text
          style={[
            typography.metricSm,
            {
              color: textColor,
              fontWeight: isToday || isSelected ? '800' : '600',
            },
          ]}
        >
          {day}
        </Text>

        {/* Micro status dot/dash — always preserves real semantic status color */}
        <View style={styles.indicatorSlot}>
          {dotColor && status === 'rest' ? (
            <View style={[styles.cellDash, { backgroundColor: dotColor }]} />
          ) : dotColor ? (
            <View style={[styles.cellDot, { backgroundColor: dotColor }]} />
          ) : null}
        </View>
      </Pressable>
    </View>
  );
});

export default function CalendarScreen() {
  const insets = useSafeAreaInsets();
  const { themeColors, settings, history, weeklyPlan } = useApp();
  const today = useMemo(() => new Date(), []);
  const todayKey = toLocalDateKey(today);

  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedDateKey, setSelectedDateKey] = useState(todayKey);

  const hapticsRef = useRef(settings.hapticsEnabled);
  useEffect(() => {
    hapticsRef.current = settings.hapticsEnabled;
  }, [settings.hapticsEnabled]);

  const historyMap = useMemo(() => buildHistoryMap(history), [history]);

  const monthCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1);
    const startOffset = firstDay.getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

    const cells: ({ day: number; dateKey: string; status: CalendarDayStatus } | null)[] = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push(null);
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const m = String(viewMonth + 1).padStart(2, '0');
      const d = String(day).padStart(2, '0');
      const dateKey = `${viewYear}-${m}-${d}`;
      const status = getCalendarDayStatus(dateKey, todayKey, historyMap, weeklyPlan);
      cells.push({ day, dateKey, status });
    }
    return cells;
  }, [viewYear, viewMonth, todayKey, historyMap, weeklyPlan]);

  const changeMonth = useCallback(
    (delta: number) => {
      const d = new Date(viewYear, viewMonth + delta, 1);
      setViewYear(d.getFullYear());
      setViewMonth(d.getMonth());
    },
    [viewYear, viewMonth]
  );

  const handleSelectDate = useCallback((dateKey: string) => {
    if (hapticsRef.current) {
      Haptics.selectionAsync().catch(() => {});
    }
    setSelectedDateKey(dateKey);
  }, []);

  const selectedEntry = historyMap[selectedDateKey];
  const selectedStatus = getCalendarDayStatus(
    selectedDateKey,
    todayKey,
    historyMap,
    weeklyPlan
  );
  const selectedDow = parseLocalDateKey(selectedDateKey).getDay();
  const selectedDayPlan = weeklyPlan?.days.find((d) => d.dayOfWeek === selectedDow);

  const selectedLedgerItems: ExerciseLedgerItem[] = useMemo(() => {
    if (!selectedEntry) return [];
    return selectedEntry.exercises.map((ex, idx) => ({
      key: `${ex.exerciseId}-${idx}`,
      name: ex.exerciseName,
      prescription: `${ex.setsCompleted}/${ex.setsTotal}`,
      completed: ex.setsCompleted >= ex.setsTotal && ex.setsTotal > 0,
    }));
  }, [selectedEntry]);

  const cardElevation = settings.theme === 'light' ? elevation.sm : elevation.none;

  return (
    <View
      style={[
        styles.safe,
        { backgroundColor: themeColors.background, paddingTop: insets.top },
      ]}
    >
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.headerBlock}>
          <Text style={[typography.kicker, { color: themeColors.primary }]}>
            Consistência
          </Text>
          <Text
            style={[typography.displaySm, { color: themeColors.textPrimary }]}
            accessibilityRole="header"
          >
            Calendário
          </Text>
        </View>

        {/* Month Matrix Card */}
        <View
          style={[
            styles.calendarCard,
            cardElevation,
            {
              backgroundColor: themeColors.surface,
              borderColor: themeColors.borderSubtle,
            },
          ]}
        >
          <View style={styles.monthHeader}>
            <MotionPressable
              preset="iconAction"
              sound="click"
              haptic="selection"
              borderRadius={radii.md}
              onPress={() => changeMonth(-1)}
              contentStyle={[
                styles.navBtn,
                {
                  backgroundColor: themeColors.surfaceElevated,
                  borderColor: themeColors.borderSubtle,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Mês anterior"
            >
              <Ionicons name="chevron-back" size={20} color={themeColors.textPrimary} />
            </MotionPressable>

            <Text style={[typography.titleMd, { color: themeColors.textPrimary }]}>
              {getMonthNamePT(viewMonth)} {viewYear}
            </Text>

            <MotionPressable
              preset="iconAction"
              sound="click"
              haptic="selection"
              borderRadius={radii.md}
              onPress={() => changeMonth(1)}
              contentStyle={[
                styles.navBtn,
                {
                  backgroundColor: themeColors.surfaceElevated,
                  borderColor: themeColors.borderSubtle,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Próximo mês"
            >
              <Ionicons name="chevron-forward" size={20} color={themeColors.textPrimary} />
            </MotionPressable>
          </View>

          {/* Weekday Headers */}
          <View style={styles.weekHeaderRow}>
            {WEEKDAY_HEADERS.map((label, idx) => (
              <View key={idx} style={styles.headerCell}>
                <Text style={[typography.kicker, { color: themeColors.textMuted }]}>
                  {label}
                </Text>
              </View>
            ))}
          </View>

          {/* Grid */}
          <View style={styles.grid}>
            {monthCells.map((cell, idx) => {
              if (!cell) {
                return <View key={`empty-${idx}`} style={styles.dayCellSlot} />;
              }

              const { status } = cell;
              const isSelected = cell.dateKey === selectedDateKey;
              const isToday = cell.dateKey === todayKey;

              let bgColor = 'transparent';
              let borderColor = 'transparent';
              let textColor = themeColors.textMuted;

              if (status === 'completed') {
                bgColor = themeColors.successSoft;
                textColor = themeColors.textPrimary;
              } else if (status === 'rest') {
                bgColor = themeColors.surfaceElevated;
                textColor = themeColors.textMuted;
              } else if (status === 'missed') {
                textColor = themeColors.textSecondary;
              }

              if (isToday && !isSelected) {
                borderColor = themeColors.primary;
                textColor = themeColors.primary;
              }

              if (isSelected) {
                bgColor = themeColors.surfaceAccent;
                borderColor = themeColors.primary;
                textColor = themeColors.primary;
              }

              const dotColor =
                status === 'completed'
                  ? themeColors.success
                  : status === 'missed'
                  ? themeColors.danger
                  : status === 'rest'
                  ? themeColors.restDay
                  : null;

              return (
                <CalendarDayCell
                  key={cell.dateKey}
                  dateKey={cell.dateKey}
                  day={cell.day}
                  status={status}
                  isSelected={isSelected}
                  isToday={isToday}
                  bgColor={bgColor}
                  borderColor={borderColor}
                  textColor={textColor}
                  dotColor={dotColor}
                  rippleColor={themeColors.primarySoft}
                  onSelect={handleSelectDate}
                />
              );
            })}
          </View>

          {/* Hairline + Legend */}
          <View
            style={[
              styles.legendRow,
              { borderTopColor: themeColors.borderSubtle },
            ]}
          >
            <View style={styles.legendItem}>
              <View style={[styles.cellDot, { backgroundColor: themeColors.success }]} />
              <Text style={[typography.caption, { color: themeColors.textSecondary }]}>
                Concluído
              </Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.cellDash, { backgroundColor: themeColors.restDay }]} />
              <Text style={[typography.caption, { color: themeColors.textSecondary }]}>
                Descanso
              </Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.cellDot, { backgroundColor: themeColors.danger }]} />
              <Text style={[typography.caption, { color: themeColors.textSecondary }]}>
                Não realizado
              </Text>
            </View>
          </View>
        </View>

        {/* Selected Date Details */}
        <View
          style={[
            styles.detailCard,
            cardElevation,
            {
              backgroundColor: themeColors.surface,
              borderColor: themeColors.borderSubtle,
            },
          ]}
        >
          <View style={styles.detailHeader}>
            <View>
              <Text style={[typography.kicker, { color: themeColors.textMuted }]}>
                {getWeekdayNamePT(selectedDow)}
              </Text>
              <Text style={[typography.metricMd, { color: themeColors.textPrimary }]}>
                {selectedDateKey.split('-').reverse().join('/')}
              </Text>
            </View>

            <View
              style={[
                styles.statusBadge,
                {
                  backgroundColor:
                    selectedStatus === 'completed'
                      ? themeColors.successSoft
                      : selectedStatus === 'rest'
                      ? themeColors.restDaySoft
                      : selectedStatus === 'missed'
                      ? themeColors.dangerSoft
                      : themeColors.surfaceElevated,
                },
              ]}
            >
              <Text
                style={[
                  typography.kicker,
                  {
                    color:
                      selectedStatus === 'completed'
                        ? themeColors.success
                        : selectedStatus === 'rest'
                        ? themeColors.restDay
                        : selectedStatus === 'missed'
                        ? themeColors.danger
                        : themeColors.textSecondary,
                  },
                ]}
              >
                {selectedStatus === 'completed'
                  ? selectedEntry?.status === 'partial'
                    ? 'Parcial'
                    : 'Concluído'
                  : selectedStatus === 'rest'
                  ? 'Descanso'
                  : selectedStatus === 'missed'
                  ? 'Não realizado'
                  : 'Programado'}
              </Text>
            </View>
          </View>

          {selectedEntry ? (
            <View style={{ gap: spacing.sm }}>
              <View style={{ gap: 2 }}>
                <Text style={[typography.titleMd, { color: themeColors.textPrimary }]}>
                  {selectedEntry.title}
                </Text>
                <Text style={[typography.bodyMd, { color: themeColors.textSecondary }]}>
                  {selectedEntry.muscleGroups.join(' · ')} ·{' '}
                  {formatDurationReadable(selectedEntry.durationSec)}
                </Text>
              </View>
              <IndexedExerciseList items={selectedLedgerItems} />
            </View>
          ) : selectedStatus === 'rest' ? (
            <Text style={[typography.bodyMd, { color: themeColors.textSecondary }]}>
              Dia reservado para descanso e recuperação muscular.
            </Text>
          ) : selectedDayPlan && !selectedDayPlan.isRest ? (
            <View style={{ gap: 4 }}>
              <Text style={[typography.titleMd, { color: themeColors.textPrimary }]}>
                {selectedDayPlan.title}
              </Text>
              <Text style={[typography.bodyMd, { color: themeColors.textSecondary }]}>
                {selectedDayPlan.muscleGroups.join(' · ')} · {selectedDayPlan.exercises.length}{' '}
                exercícios (~{selectedDayPlan.estimatedMinutes} min)
              </Text>
              {selectedStatus === 'missed' && (
                <Text style={[typography.bodyMd, { color: themeColors.danger, marginTop: 4 }]}>
                  Este treino programado não foi registrado como concluído.
                </Text>
              )}
            </View>
          ) : (
            <Text style={[typography.bodyMd, { color: themeColors.textSecondary }]}>
              Nenhum treino registrado nesta data.
            </Text>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: {
    padding: spacing.md,
    gap: spacing.md,
    paddingBottom: spacing.xxl,
    maxWidth: 640,
    width: '100%',
    alignSelf: 'center',
  },
  headerBlock: {
    gap: 2,
  },
  calendarCard: {
    borderRadius: radii.xl,
    borderWidth: borders.thin,
    padding: spacing.md,
    gap: spacing.sm,
  },
  monthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  navBtn: {
    width: 44,
    height: 44,
    borderWidth: borders.thin,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekHeaderRow: {
    flexDirection: 'row',
    marginTop: spacing.xxs,
  },
  headerCell: {
    width: '14.285%',
    alignItems: 'center',
    paddingVertical: 4,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCellSlot: {
    width: '14.285%',
    padding: 2,
    alignItems: 'center',
  },
  dayCell: {
    width: 42,
    height: 44,
    borderRadius: radii.md,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  indicatorSlot: {
    height: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cellDot: {
    width: 6,
    height: 6,
    borderRadius: radii.pill,
  },
  cellDash: {
    width: 8,
    height: 2.5,
    borderRadius: radii.pill,
  },
  legendRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: borders.hairline,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  detailCard: {
    borderRadius: radii.xl,
    borderWidth: borders.thin,
    padding: spacing.lg,
    gap: spacing.md,
  },
  detailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  statusBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: radii.pill,
  },
});
