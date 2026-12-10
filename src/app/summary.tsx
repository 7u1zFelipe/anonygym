import React, { useMemo, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { IndexedExerciseList } from '../components/IndexedExerciseRow';
import { MetricStrip } from '../components/MetricStrip';
import { MotionPressable } from '../components/MotionPressable';
import { useApp } from '../context/AppContext';
import { getExerciseById } from '../data/exercises';
import { formatDurationReadable } from '../services/dateUtils';
import { borders, radii, spacing, typography } from '../theme/tokens';

const EFFORT_OPTIONS: { value: 'facil' | 'moderado' | 'intenso'; label: string }[] = [
  { value: 'facil', label: 'Fácil' },
  { value: 'moderado', label: 'Moderado' },
  { value: 'intenso', label: 'Intenso' },
];

export default function WorkoutSummaryScreen() {
  const { themeColors, activeSession, finishWorkout } = useApp();
  const [effort, setEffort] = useState<'facil' | 'moderado' | 'intenso'>('moderado');
  const [saving, setSaving] = useState(false);
  const [finishedAtMs] = useState(() => Date.now());

  const durationSec = useMemo(() => {
    if (!activeSession) return 0;
    return Math.max(1, Math.round((finishedAtMs - activeSession.startedAtMs) / 1000));
  }, [activeSession, finishedAtMs]);

  const { exerciseItems, completedSets, totalSets } = useMemo(() => {
    if (!activeSession) {
      return { exerciseItems: [], completedSets: 0, totalSets: 0 };
    }
    let doneCount = 0;
    let totalCount = 0;
    const items = activeSession.exercises.map((planned, idx) => {
      const ex = getExerciseById(planned.exerciseId);
      const done = activeSession.completedSetsByExercise[idx]?.length ?? 0;
      doneCount += done;
      totalCount += planned.sets;
      return {
        key: `${planned.exerciseId}-${idx}`,
        name: ex?.name ?? planned.exerciseId,
        prescription: `${done}/${planned.sets} séries`,
        completed: done > 0,
      };
    });
    return { exerciseItems: items, completedSets: doneCount, totalSets: totalCount };
  }, [activeSession]);

  const handleConfirm = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await finishWorkout(effort);
      router.replace('/(tabs)');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: themeColors.background }]}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.hero}>
          <View
            style={[
              styles.badgeCircle,
              {
                backgroundColor: themeColors.successSoft,
                borderColor: themeColors.success,
              },
            ]}
          >
            <Ionicons name="trophy" size={38} color={themeColors.success} />
          </View>
          <Text style={[typography.kicker, { color: themeColors.success }]}>
            SESSÃO FINALIZADA
          </Text>
          <Text
            style={[typography.displaySm, { color: themeColors.textPrimary, textAlign: 'center' }]}
            accessibilityRole="header"
          >
            Treino concluído!
          </Text>
          <Text style={[typography.bodyLg, { color: themeColors.textSecondary, textAlign: 'center' }]}>
            {activeSession?.title ?? 'Sessão finalizada'}
          </Text>
        </View>

        <MetricStrip
          items={[
            { label: 'DURAÇÃO', value: formatDurationReadable(durationSec), accent: true },
            { label: 'SÉRIES', value: `${completedSets}/${totalSets}` },
          ]}
        />

        {/* Exercises List */}
        <View
          style={[
            styles.card,
            {
              backgroundColor: themeColors.surface,
              borderColor: themeColors.borderSubtle,
            },
          ]}
        >
          <Text style={[typography.kicker, { color: themeColors.textMuted }]}>
            EXERCÍCIOS REALIZADOS
          </Text>
          <IndexedExerciseList items={exerciseItems} />
        </View>

        {/* Effort Rating */}
        <View
          style={[
            styles.card,
            {
              backgroundColor: themeColors.surface,
              borderColor: themeColors.borderSubtle,
            },
          ]}
        >
          <Text style={[typography.kicker, { color: themeColors.textMuted }]}>
            PERCEPÇÃO DE ESFORÇO
          </Text>
          <Text style={[typography.titleMd, { color: themeColors.textPrimary }]}>
            Como foi o esforço hoje?
          </Text>
          <View style={styles.effortRow}>
            {EFFORT_OPTIONS.map((opt) => {
              const active = effort === opt.value;
              return (
                <MotionPressable
                  key={opt.value}
                  preset="chip"
                  sound="click"
                  haptic="selection"
                  borderRadius={radii.sm}
                  onPress={() => setEffort(opt.value)}
                  style={{ flex: 1 }}
                  contentStyle={[
                    styles.effortChip,
                    {
                      backgroundColor: active
                        ? themeColors.primary
                        : themeColors.surfaceElevated,
                      borderColor: active
                        ? themeColors.primary
                        : themeColors.borderSubtle,
                    },
                  ]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                >
                  <Text
                    style={[
                      typography.labelSm,
                      {
                        color: active
                          ? themeColors.primaryContrast
                          : themeColors.textPrimary,
                      },
                    ]}
                  >
                    {opt.label}
                  </Text>
                </MotionPressable>
              );
            })}
          </View>
        </View>

        <MotionPressable
          preset="primaryCta"
          sound="check"
          haptic="light"
          borderRadius={radii.md}
          onPress={handleConfirm}
          disabled={saving}
          style={styles.confirmBtnWrap}
          contentStyle={[
            styles.confirmBtn,
            { backgroundColor: themeColors.primary },
          ]}
          accessibilityRole="button"
          accessibilityState={{ disabled: saving }}
        >
          <Ionicons
            name="checkmark-done"
            size={20}
            color={themeColors.primaryContrast}
          />
          <Text style={[typography.labelLg, { color: themeColors.primaryContrast }]}>
            {saving ? 'SALVANDO...' : 'SALVAR E CONCLUIR'}
          </Text>
        </MotionPressable>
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
  hero: {
    alignItems: 'center',
    paddingVertical: spacing.md,
    gap: spacing.xs,
  },
  badgeCircle: {
    width: 80,
    height: 80,
    borderRadius: radii.xl,
    borderWidth: borders.thin,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  card: {
    borderRadius: radii.lg,
    borderWidth: borders.thin,
    padding: spacing.md,
    gap: spacing.sm,
  },
  effortRow: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  effortChip: {
    minHeight: 48,
    borderRadius: radii.sm,
    borderWidth: borders.thin,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmBtnWrap: {
    marginTop: spacing.xs,
  },
  confirmBtn: {
    minHeight: 54,
    borderRadius: radii.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
});
