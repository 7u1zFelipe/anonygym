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
import { DayAssignmentSelection, useApp } from '../context/AppContext';
import { getDayPlanSource } from '../services/customWorkouts';
import { getWeekdayNamePT } from '../services/dateUtils';
import { generateWeeklyPlan } from '../services/workoutGenerator';
import { borders, radii, spacing, typography } from '../theme/tokens';
import { DayPlan } from '../types';
import { MotionPressable } from './MotionPressable';

interface Props {
  visible: boolean;
  dayOfWeek: number | null;
  currentDayPlan: DayPlan | null;
  onClose: () => void;
  onSelect: (selection: DayAssignmentSelection, label: string) => void;
  onCreateNewForDay: (dayOfWeek: number) => void;
}

export const AssignDayWorkoutModal: React.FC<Props> = ({
  visible,
  dayOfWeek,
  currentDayPlan,
  onClose,
  onSelect,
  onCreateNewForDay,
}) => {
  const insets = useSafeAreaInsets();
  const {
    themeColors,
    reduceMotionEnabled,
    customWorkouts,
    presetWeeklyPlan,
    weeklyPlan,
    profile,
    settings,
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

  const appPresets = useMemo(() => {
    const base =
      presetWeeklyPlan ??
      (profile
        ? generateWeeklyPlan(
            profile,
            weeklyPlan?.weekNumber ?? 1,
            settings.defaultRestSec
          )
        : weeklyPlan);
    if (!base) return [];
    return base.days
      .filter((d) => !d.isRest && d.exercises.length > 0)
      .sort((a, b) => a.dayOfWeek - b.dayOfWeek);
  }, [presetWeeklyPlan, profile, weeklyPlan, settings.defaultRestSec]);

  if (!visible || dayOfWeek === null) return null;

  const weekdayName = getWeekdayNamePT(dayOfWeek);
  const currentSource = currentDayPlan ? getDayPlanSource(currentDayPlan) : 'rest';
  const currentCustomId = currentDayPlan?.customWorkoutId;
  const currentPresetDow =
    currentSource === 'app'
      ? currentDayPlan?.presetDayOfWeek ?? currentDayPlan?.dayOfWeek
      : undefined;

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
                Montagem da semana
              </Text>
              <Text
                ref={titleRef}
                style={[typography.titleLg, { color: themeColors.textPrimary }]}
                accessibilityRole="header"
              >
                Treino de {weekdayName}
              </Text>
              <Text style={[typography.bodyMd, { color: themeColors.textSecondary }]}>
                Atual: {currentDayPlan?.isRest ? 'Descanso e Recuperação' : currentDayPlan?.title}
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
              accessibilityLabel={`Fechar seleção de treino para ${weekdayName}`}
            >
              <Ionicons name="close" size={20} color={themeColors.textPrimary} />
            </MotionPressable>
          </View>

          <ScrollView contentContainerStyle={styles.scrollContent}>
            {/* Section 1: Custom Workouts */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={[typography.kicker, { color: themeColors.textMuted }]}>
                  Seus treinos personalizados
                </Text>
                <Text style={[typography.caption, { color: themeColors.textMuted }]}>
                  {customWorkouts.length}
                </Text>
              </View>

              {customWorkouts.map((cw) => {
                const isSelected =
                  currentSource === 'custom' && currentCustomId === cw.id;
                return (
                  <MotionPressable
                    key={cw.id}
                    preset="card"
                    sound="click"
                    borderRadius={radii.lg}
                    onPress={() =>
                      onSelect({ kind: 'custom', customWorkoutId: cw.id }, cw.name)
                    }
                    contentStyle={[
                      styles.optionCard,
                      {
                        backgroundColor: isSelected
                          ? themeColors.surfaceAccent
                          : themeColors.surfaceElevated,
                        borderColor: isSelected
                          ? themeColors.primary
                          : themeColors.borderSubtle,
                        borderWidth: isSelected ? borders.focus : borders.thin,
                      },
                    ]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    accessibilityLabel={`${cw.name}, treino personalizado, ${cw.exercises.length} exercícios, aproximadamente ${cw.estimatedMinutes} minutos${
                      isSelected ? ', selecionado atualmente' : ''
                    }`}
                  >
                    <View style={styles.cardBody}>
                      <View style={styles.badgeRow}>
                        <View
                          style={[
                            styles.badge,
                            { backgroundColor: themeColors.primarySoft },
                          ]}
                        >
                          <Ionicons
                            name="sparkles-outline"
                            size={12}
                            color={themeColors.primary}
                            importantForAccessibility="no"
                          />
                          <Text style={[typography.labelSm, { color: themeColors.primary }]}>
                            Personalizado
                          </Text>
                        </View>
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
                        styles.radioCircle,
                        {
                          backgroundColor: isSelected
                            ? themeColors.primary
                            : 'transparent',
                          borderColor: isSelected
                            ? themeColors.primary
                            : themeColors.border,
                        },
                      ]}
                      accessible={false}
                      importantForAccessibility="no-hide-descendants"
                    >
                      {isSelected && (
                        <Ionicons
                          name="checkmark"
                          size={15}
                          color={themeColors.primaryContrast}
                        />
                      )}
                    </View>
                  </MotionPressable>
                );
              })}

              <MotionPressable
                preset="primaryCta"
                sound="click"
                borderRadius={radii.lg}
                onPress={() => onCreateNewForDay(dayOfWeek)}
                contentStyle={[
                  styles.createInlineBtn,
                  {
                    backgroundColor: themeColors.surfaceAccent,
                    borderColor: themeColors.primary,
                  },
                ]}
                accessibilityRole="button"
                accessibilityLabel={`Criar novo treino personalizado para ${weekdayName}`}
              >
                <Ionicons
                  name="add-circle-outline"
                  size={20}
                  color={themeColors.primary}
                  importantForAccessibility="no"
                />
                <Text style={[typography.labelSm, { color: themeColors.primary }]}>
                  Criar novo treino para {weekdayName}
                </Text>
              </MotionPressable>
            </View>

            {/* Section 2: Pre-built App Workouts */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={[typography.kicker, { color: themeColors.textMuted }]}>
                  Treinos pré-prontos do app
                </Text>
                <Text style={[typography.caption, { color: themeColors.textMuted }]}>
                  {appPresets.length}
                </Text>
              </View>

              {appPresets.map((preset) => {
                const isSelected =
                  currentSource === 'app' && currentPresetDow === preset.dayOfWeek;
                const isOriginalForDay = preset.dayOfWeek === dayOfWeek;

                return (
                  <MotionPressable
                    key={preset.dayOfWeek}
                    preset="card"
                    sound="click"
                    borderRadius={radii.lg}
                    onPress={() =>
                      onSelect(
                        { kind: 'app', presetDayOfWeek: preset.dayOfWeek },
                        preset.title
                      )
                    }
                    contentStyle={[
                      styles.optionCard,
                      {
                        backgroundColor: isSelected
                          ? themeColors.surfaceAccent
                          : themeColors.surfaceElevated,
                        borderColor: isSelected
                          ? themeColors.primary
                          : themeColors.borderSubtle,
                        borderWidth: isSelected ? borders.focus : borders.thin,
                      },
                    ]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    accessibilityLabel={`${preset.title}, treino do app${
                      isOriginalForDay ? ', padrão deste dia' : ''
                    }, ${preset.exercises.length} exercícios, aproximadamente ${
                      preset.estimatedMinutes
                    } minutos${isSelected ? ', selecionado atualmente' : ''}`}
                  >
                    <View style={styles.cardBody}>
                      <View style={styles.badgeRow}>
                        <View
                          style={[
                            styles.badge,
                            {
                              backgroundColor: themeColors.surface,
                              borderColor: themeColors.border,
                              borderWidth: borders.thin,
                            },
                          ]}
                        >
                          <Ionicons
                            name="layers-outline"
                            size={12}
                            color={themeColors.textPrimary}
                            importantForAccessibility="no"
                          />
                          <Text
                            style={[typography.labelSm, { color: themeColors.textPrimary }]}
                          >
                            Do app
                          </Text>
                        </View>

                        {isOriginalForDay && (
                          <View
                            style={[
                              styles.badge,
                              { backgroundColor: themeColors.primarySoft },
                            ]}
                          >
                            <Text style={[typography.labelSm, { color: themeColors.primary }]}>
                              Padrão deste dia
                            </Text>
                          </View>
                        )}
                      </View>

                      <Text
                        style={[typography.titleMd, { color: themeColors.textPrimary }]}
                        numberOfLines={2}
                      >
                        {preset.title}
                      </Text>
                      <Text
                        style={[typography.metricSm, { color: themeColors.textSecondary }]}
                        numberOfLines={1}
                      >
                        {preset.muscleGroups.join(' · ')} — {preset.exercises.length} ex · ~
                        {preset.estimatedMinutes} min
                      </Text>
                    </View>

                    <View
                      style={[
                        styles.radioCircle,
                        {
                          backgroundColor: isSelected
                            ? themeColors.primary
                            : 'transparent',
                          borderColor: isSelected
                            ? themeColors.primary
                            : themeColors.border,
                        },
                      ]}
                      accessible={false}
                      importantForAccessibility="no-hide-descendants"
                    >
                      {isSelected && (
                        <Ionicons
                          name="checkmark"
                          size={15}
                          color={themeColors.primaryContrast}
                        />
                      )}
                    </View>
                  </MotionPressable>
                );
              })}
            </View>

            {/* Section 3: Rest Day */}
            <View style={styles.section}>
              <Text style={[typography.kicker, { color: themeColors.textMuted }]}>
                Recuperação
              </Text>

              <MotionPressable
                preset="card"
                sound="click"
                borderRadius={radii.lg}
                onPress={() => onSelect({ kind: 'rest' }, 'Descanso e Recuperação')}
                contentStyle={[
                  styles.optionCard,
                  {
                    backgroundColor:
                      currentSource === 'rest'
                        ? themeColors.restDaySoft
                        : themeColors.surfaceElevated,
                    borderColor:
                      currentSource === 'rest'
                        ? themeColors.restDay
                        : themeColors.borderSubtle,
                    borderWidth:
                      currentSource === 'rest' ? borders.focus : borders.thin,
                  },
                ]}
                accessibilityRole="button"
                accessibilityState={{ selected: currentSource === 'rest' }}
                accessibilityLabel={`Definir ${weekdayName} como dia de descanso e recuperação${
                  currentSource === 'rest' ? ', selecionado atualmente' : ''
                }`}
              >
                <View
                  style={[
                    styles.restIconBox,
                    { backgroundColor: themeColors.restDaySoft },
                  ]}
                  accessible={false}
                  importantForAccessibility="no-hide-descendants"
                >
                  <Ionicons name="moon-outline" size={20} color={themeColors.restDay} />
                </View>

                <View style={styles.cardBody}>
                  <Text style={[typography.titleMd, { color: themeColors.textPrimary }]}>
                    Descanso e Recuperação
                  </Text>
                  <Text style={[typography.bodyMd, { color: themeColors.textSecondary }]}>
                    Não conta como treino perdido no calendário ou sequência.
                  </Text>
                </View>

                <View
                  style={[
                    styles.radioCircle,
                    {
                      backgroundColor:
                        currentSource === 'rest' ? themeColors.restDay : 'transparent',
                      borderColor:
                        currentSource === 'rest'
                          ? themeColors.restDay
                          : themeColors.border,
                    },
                  ]}
                  accessible={false}
                  importantForAccessibility="no-hide-descendants"
                >
                  {currentSource === 'rest' && (
                    <Ionicons
                      name="checkmark"
                      size={15}
                      color={themeColors.primaryContrast}
                    />
                  )}
                </View>
              </MotionPressable>
            </View>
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
  scrollContent: {
    gap: spacing.lg,
    paddingBottom: spacing.xl,
  },
  section: {
    gap: spacing.xs,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  optionCard: {
    minHeight: 74,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  cardBody: {
    flex: 1,
    gap: 4,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radii.pill,
  },
  radioCircle: {
    width: 26,
    height: 26,
    borderRadius: radii.pill,
    borderWidth: borders.focus,
    alignItems: 'center',
    justifyContent: 'center',
  },
  createInlineBtn: {
    minHeight: 52,
    borderWidth: borders.focus,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  restIconBox: {
    width: 40,
    height: 40,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
