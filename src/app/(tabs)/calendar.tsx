import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../../context/AppContext';
import {
  formatDurationReadable,
  getMonthNamePT,
  getWeekdayNamePT,
  parseLocalDateKey,
  toLocalDateKey,
} from '../../services/dateUtils';
import { buildHistoryMap, getCalendarDayStatus } from '../../services/statsAndCalendar';
import { radii, spacing, typography } from '../../theme/tokens';

const WEEKDAY_HEADERS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

export default function CalendarScreen() {
  const { themeColors, history, weeklyPlan } = useApp();
  const today = new Date();
  const todayKey = toLocalDateKey(today);

  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth()); // 0..11
  const [selectedDateKey, setSelectedDateKey] = useState(todayKey);

  const historyMap = useMemo(() => buildHistoryMap(history), [history]);

  const monthCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1);
    const startOffset = firstDay.getDay(); // 0=Sun..6=Sat
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

    const cells: ({ day: number; dateKey: string } | null)[] = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push(null);
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const m = String(viewMonth + 1).padStart(2, '0');
      const d = String(day).padStart(2, '0');
      cells.push({ day, dateKey: `${viewYear}-${m}-${d}` });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const changeMonth = (delta: number) => {
    const d = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
  };

  const selectedEntry = historyMap[selectedDateKey];
  const selectedStatus = getCalendarDayStatus(
    selectedDateKey,
    todayKey,
    historyMap,
    weeklyPlan
  );
  const selectedDow = parseLocalDateKey(selectedDateKey).getDay();
  const selectedDayPlan = weeklyPlan?.days.find((d) => d.dayOfWeek === selectedDow);

  return (
    <SafeAreaView
      edges={['top']}
      style={[styles.safe, { backgroundColor: themeColors.background }]}
    >
      <ScrollView contentContainerStyle={styles.container}>
        <Text
          style={[typography.titleLg, { color: themeColors.textPrimary }]}
          accessibilityRole="header"
        >
          Calendário de Treinos
        </Text>

        {/* Month Selector */}
        <View style={[styles.calendarCard, { backgroundColor: themeColors.surface }]}>
          <View style={styles.monthHeader}>
            <Pressable
              onPress={() => changeMonth(-1)}
              style={styles.navBtn}
              accessibilityRole="button"
              accessibilityLabel="Mês anterior"
            >
              <Ionicons name="chevron-back" size={22} color={themeColors.textPrimary} />
            </Pressable>

            <Text style={[typography.titleMd, { color: themeColors.textPrimary }]}>
              {getMonthNamePT(viewMonth)} {viewYear}
            </Text>

            <Pressable
              onPress={() => changeMonth(1)}
              style={styles.navBtn}
              accessibilityRole="button"
              accessibilityLabel="Próximo mês"
            >
              <Ionicons name="chevron-forward" size={22} color={themeColors.textPrimary} />
            </Pressable>
          </View>

          {/* Weekday Headers */}
          <View style={styles.weekHeaderRow}>
            {WEEKDAY_HEADERS.map((label, idx) => (
              <View key={idx} style={styles.headerCell}>
                <Text style={[typography.labelSm, { color: themeColors.textSecondary }]}>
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

              const status = getCalendarDayStatus(
                cell.dateKey,
                todayKey,
                historyMap,
                weeklyPlan
              );
              const isSelected = cell.dateKey === selectedDateKey;
              const isToday = cell.dateKey === todayKey;

              let bgColor = 'transparent';
              let borderColor = 'transparent';
              let textColor = themeColors.textSecondary;

              if (status === 'completed') {
                bgColor = themeColors.success + '2E';
                borderColor = themeColors.success;
                textColor = themeColors.textPrimary;
              } else if (status === 'rest') {
                bgColor = themeColors.surfaceElevated;
                borderColor = themeColors.restDay + '66';
                textColor = themeColors.textSecondary;
              } else if (status === 'missed') {
                bgColor = themeColors.danger + '1A';
                borderColor = themeColors.danger + '80';
                textColor = themeColors.danger;
              }

              if (isSelected) {
                bgColor = themeColors.primary;
                borderColor = themeColors.primary;
                textColor = themeColors.primaryContrast;
              } else if (isToday) {
                borderColor = themeColors.primary;
                textColor = themeColors.textPrimary;
              }

              return (
                <View key={cell.dateKey} style={styles.dayCellSlot}>
                  <Pressable
                    onPress={() => setSelectedDateKey(cell.dateKey)}
                    style={[
                      styles.dayCell,
                      {
                        backgroundColor: bgColor,
                        borderColor,
                        borderWidth: isToday || status !== 'future' || isSelected ? 1.5 : 0,
                      },
                    ]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    accessibilityLabel={`Dia ${cell.day}, status: ${
                      status === 'completed'
                        ? 'treino concluído'
                        : status === 'rest'
                        ? 'descanso programado'
                        : status === 'missed'
                        ? 'treino não realizado'
                        : 'futuro'
                    }`}
                  >
                    <Text
                      style={[
                        typography.bodyMd,
                        {
                          color: textColor,
                          fontWeight: isToday || isSelected ? '700' : '600',
                        },
                      ]}
                    >
                      {cell.day}
                    </Text>
                  </Pressable>
                </View>
              );
            })}
          </View>

          {/* Legend */}
          <View style={styles.legendRow}>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: themeColors.success }]} />
              <Text style={[typography.caption, { color: themeColors.textSecondary }]}>
                Concluído
              </Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: themeColors.restDay }]} />
              <Text style={[typography.caption, { color: themeColors.textSecondary }]}>
                Descanso
              </Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: themeColors.danger }]} />
              <Text style={[typography.caption, { color: themeColors.textSecondary }]}>
                Não realizado
              </Text>
            </View>
          </View>
        </View>

        {/* Selected Date Details */}
        <View style={[styles.detailCard, { backgroundColor: themeColors.surface }]}>
          <View style={styles.detailHeader}>
            <Text style={[typography.titleMd, { color: themeColors.textPrimary }]}>
              {getWeekdayNamePT(selectedDow)} • {selectedDateKey.split('-').reverse().join('/')}
            </Text>
            <View
              style={[
                styles.statusBadge,
                {
                  backgroundColor:
                    selectedStatus === 'completed'
                      ? themeColors.success + '24'
                      : selectedStatus === 'rest'
                      ? themeColors.restDay + '24'
                      : selectedStatus === 'missed'
                      ? themeColors.danger + '24'
                      : themeColors.surfaceElevated,
                },
              ]}
            >
              <Text
                style={[
                  typography.labelSm,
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
                    ? 'PARCIAL'
                    : 'CONCLUÍDO'
                  : selectedStatus === 'rest'
                  ? 'DESCANSO'
                  : selectedStatus === 'missed'
                  ? 'NÃO REALIZADO'
                  : 'PROGRAMADO'}
              </Text>
            </View>
          </View>

          {selectedEntry ? (
            <View style={{ gap: spacing.xs }}>
              <Text style={[typography.bodyLg, { color: themeColors.textPrimary, fontWeight: '600' }]}>
                {selectedEntry.title}
              </Text>
              <Text style={[typography.bodyMd, { color: themeColors.textSecondary }]}>
                Grupos: {selectedEntry.muscleGroups.join(', ')} • Duração:{' '}
                {formatDurationReadable(selectedEntry.durationSec)}
              </Text>
              <View style={styles.exerciseList}>
                {selectedEntry.exercises.map((ex, idx) => (
                  <Text
                    key={`${ex.exerciseId}-${idx}`}
                    style={[typography.bodyMd, { color: themeColors.textPrimary }]}
                  >
                    • {ex.exerciseName}: {ex.setsCompleted}/{ex.setsTotal} séries
                  </Text>
                ))}
              </View>
            </View>
          ) : selectedStatus === 'rest' ? (
            <Text style={[typography.bodyMd, { color: themeColors.textSecondary }]}>
              Dia reservado para descanso e recuperação muscular.
            </Text>
          ) : selectedDayPlan && !selectedDayPlan.isRest ? (
            <View style={{ gap: 4 }}>
              <Text style={[typography.bodyLg, { color: themeColors.textPrimary, fontWeight: '600' }]}>
                {selectedDayPlan.title}
              </Text>
              <Text style={[typography.bodyMd, { color: themeColors.textSecondary }]}>
                Grupos: {selectedDayPlan.muscleGroups.join(', ')} •{' '}
                {selectedDayPlan.exercises.length} exercícios (~{selectedDayPlan.estimatedMinutes}{' '}
                min)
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
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: {
    padding: spacing.md,
    gap: spacing.md,
    paddingBottom: spacing.xxl,
  },
  calendarCard: {
    borderRadius: radii.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  monthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  navBtn: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekHeaderRow: {
    flexDirection: 'row',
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
    height: 42,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  legendRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: spacing.md,
    paddingTop: spacing.xs,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: radii.pill,
  },
  detailCard: {
    borderRadius: radii.lg,
    padding: spacing.md,
    gap: spacing.sm,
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
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  exerciseList: {
    gap: 4,
    marginTop: 4,
  },
});
