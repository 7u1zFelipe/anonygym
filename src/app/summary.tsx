import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useApp } from '../context/AppContext';
import { getExerciseById } from '../data/exercises';
import { formatDurationReadable } from '../services/dateUtils';
import { radii, spacing, typography } from '../theme/tokens';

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

  const exerciseSummary = useMemo(() => {
    if (!activeSession) return [];
    return activeSession.exercises.map((planned, idx) => {
      const ex = getExerciseById(planned.exerciseId);
      const done = activeSession.completedSetsByExercise[idx]?.length ?? 0;
      return {
        name: ex?.name ?? planned.exerciseId,
        done,
        total: planned.sets,
      };
    });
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
          <View style={[styles.badgeCircle, { backgroundColor: themeColors.success + '22' }]}>
            <Ionicons name="trophy" size={44} color={themeColors.success} />
          </View>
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

        {/* Duration Card */}
        <View style={[styles.card, { backgroundColor: themeColors.surface }]}>
          <View style={styles.statRow}>
            <Ionicons name="time-outline" size={22} color={themeColors.primary} />
            <Text style={[typography.titleMd, { color: themeColors.textPrimary }]}>
              Duração total: {formatDurationReadable(durationSec)}
            </Text>
          </View>
        </View>

        {/* Exercises List */}
        <View style={[styles.card, { backgroundColor: themeColors.surface }]}>
          <Text style={[typography.titleMd, { color: themeColors.textPrimary }]}>
            Exercícios realizados
          </Text>
          {exerciseSummary.map((item, idx) => (
            <View key={idx} style={styles.exRow}>
              <Ionicons
                name={item.done > 0 ? 'checkmark-circle' : 'ellipse-outline'}
                size={18}
                color={item.done > 0 ? themeColors.success : themeColors.textSecondary}
              />
              <Text style={[typography.bodyMd, { color: themeColors.textPrimary, flex: 1 }]}>
                {item.name}
              </Text>
              <Text style={[typography.labelSm, { color: themeColors.textSecondary }]}>
                {item.done}/{item.total} séries
              </Text>
            </View>
          ))}
        </View>

        {/* Effort Rating */}
        <View style={[styles.card, { backgroundColor: themeColors.surface }]}>
          <Text style={[typography.titleMd, { color: themeColors.textPrimary }]}>
            Como foi o esforço hoje?
          </Text>
          <View style={styles.effortRow}>
            {EFFORT_OPTIONS.map((opt) => {
              const active = effort === opt.value;
              return (
                <Pressable
                  key={opt.value}
                  onPress={() => setEffort(opt.value)}
                  style={[
                    styles.effortChip,
                    {
                      backgroundColor: active
                        ? themeColors.primary
                        : themeColors.surfaceElevated,
                      borderColor: active ? themeColors.primary : themeColors.border,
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
                </Pressable>
              );
            })}
          </View>
        </View>

        <Pressable
          onPress={handleConfirm}
          disabled={saving}
          style={[
            styles.confirmBtn,
            {
              backgroundColor: themeColors.primary,
              opacity: saving ? 0.6 : 1,
            },
          ]}
          accessibilityRole="button"
          accessibilityState={{ disabled: saving }}
        >
          <Text style={[typography.labelLg, { color: themeColors.primaryContrast }]}>
            {saving ? 'SALVANDO...' : 'SALVAR E CONCLUIR'}
          </Text>
        </Pressable>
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
    paddingVertical: spacing.lg,
    gap: spacing.xs,
  },
  badgeCircle: {
    width: 84,
    height: 84,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  card: {
    borderRadius: radii.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  statRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  exRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: 4,
  },
  effortRow: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  effortChip: {
    flex: 1,
    minHeight: 48,
    borderRadius: radii.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmBtn: {
    minHeight: 54,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.xs,
  },
});
