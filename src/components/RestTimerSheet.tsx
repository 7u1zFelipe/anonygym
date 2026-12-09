import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { formatMMSS } from '../services/restTimer';
import { elevation, radii, spacing, typography } from '../theme/tokens';

interface RestTimerSheetProps {
  exerciseName?: string;
  recommendedRestSec?: number;
}

export const RestTimerSheet: React.FC<RestTimerSheetProps> = ({
  exerciseName,
  recommendedRestSec,
}) => {
  const {
    themeColors,
    restTimer,
    restRemainingSec,
    notificationGranted,
    startRest,
    pauseRest,
    resumeRest,
    adjustRest,
    resetRest,
    skipRest,
    requestNotifications,
  } = useApp();

  const isRunning = restTimer.status === 'running';
  const isPaused = restTimer.status === 'paused';
  const isFinished = restTimer.status === 'finished';
  const isIdle = restTimer.status === 'idle';

  const targetTotal = Math.max(1, restTimer.targetDurationSec || restTimer.defaultDurationSec);
  const progressRatio = isIdle
    ? 1
    : Math.max(0, Math.min(1, restRemainingSec / targetTotal));

  const barColor = isFinished
    ? themeColors.success
    : restRemainingSec <= 5 && (isRunning || isPaused)
    ? themeColors.warning
    : themeColors.primary;

  return (
    <View
      style={[
        styles.container,
        elevation.lg,
        {
          backgroundColor: themeColors.surfaceElevated,
          borderColor: themeColors.border + '4D',
        },
      ]}
    >
      <View style={styles.headerRow}>
        <View style={styles.titleGroup}>
          <Ionicons name="timer-outline" size={18} color={barColor} />
          <Text style={[typography.labelSm, { color: themeColors.textSecondary }]}>
            {isFinished ? 'DESCANSO CONCLUÍDO!' : 'CRONÔMETRO DE DESCANSO'}
          </Text>
        </View>

        {!notificationGranted && (
          <Pressable
            onPress={requestNotifications}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            style={styles.notifBadge}
            accessibilityRole="button"
            accessibilityLabel="Ativar notificações para alerta em segundo plano"
          >
            <Ionicons name="notifications-off-outline" size={14} color={themeColors.warning} />
            <Text style={[typography.caption, { color: themeColors.warning }]}>
              Ativar alerta 2º plano
            </Text>
          </Pressable>
        )}
      </View>

      {/* Progress Bar */}
      <View
        style={[styles.progressTrack, { backgroundColor: themeColors.surface }]}
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: targetTotal, now: restRemainingSec }}
      >
        <View
          style={[
            styles.progressFill,
            {
              width: `${Math.round(progressRatio * 100)}%`,
              backgroundColor: barColor,
            },
          ]}
        />
      </View>

      {/* Countdown Display — accessibilityLiveRegion="none" to prevent TalkBack flood */}
      <View style={styles.displayRow}>
        <Text
          style={[typography.timerDisplay, { color: isFinished ? themeColors.success : themeColors.textPrimary }]}
          maxFontSizeMultiplier={1.35}
          accessibilityLiveRegion="none"
          accessibilityLabel={`Tempo restante: ${formatMMSS(restRemainingSec)}`}
        >
          {formatMMSS(restRemainingSec)}
        </Text>
        {isFinished && (
          <Text style={[typography.bodyMd, { color: themeColors.success, marginTop: spacing.xxs }]}>
            Bora para a próxima série!
          </Text>
        )}
      </View>

      {/* Primary CTA when idle or finished */}
      {(isIdle || isFinished) && (
        <Pressable
          onPress={() => startRest(recommendedRestSec, exerciseName)}
          android_ripple={{ color: themeColors.primaryContrast + '29' }}
          style={({ pressed }) => [
            styles.primaryBtn,
            {
              backgroundColor: themeColors.primary,
              opacity: pressed ? 0.9 : 1,
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Iniciar cronômetro de descanso"
        >
          <Ionicons name="play" size={18} color={themeColors.primaryContrast} />
          <Text style={[typography.labelLg, { color: themeColors.primaryContrast }]}>
            INICIAR DESCANSO
          </Text>
        </Pressable>
      )}

      {/* Controls Row: -15s | Pausar/Retomar | +15s | Reiniciar */}
      <View style={styles.controlsRow}>
        <Pressable
          onPress={() => adjustRest(-15)}
          disabled={isFinished}
          android_ripple={{ color: themeColors.textPrimary + '1A' }}
          style={({ pressed }) => [
            styles.controlBtn,
            {
              backgroundColor: themeColors.surface,
              borderColor: themeColors.border,
              opacity: isFinished ? 0.4 : pressed ? 0.85 : 1,
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Remover 15 segundos do descanso"
          accessibilityState={{ disabled: isFinished }}
        >
          <Text style={[typography.labelSm, { color: themeColors.textPrimary }]}>-15s</Text>
        </Pressable>

        {(isRunning || isPaused) && (
          <Pressable
            onPress={isRunning ? pauseRest : resumeRest}
            android_ripple={{ color: themeColors.primaryContrast + '29' }}
            style={({ pressed }) => [
              styles.controlBtnWide,
              {
                backgroundColor: themeColors.primary,
                opacity: pressed ? 0.9 : 1,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel={isRunning ? 'Pausar descanso' : 'Retomar descanso'}
          >
            <Ionicons
              name={isRunning ? 'pause' : 'play'}
              size={18}
              color={themeColors.primaryContrast}
            />
            <Text style={[typography.labelSm, { color: themeColors.primaryContrast }]}>
              {isRunning ? 'Pausar' : 'Retomar'}
            </Text>
          </Pressable>
        )}

        <Pressable
          onPress={() => adjustRest(15)}
          android_ripple={{ color: themeColors.textPrimary + '1A' }}
          style={({ pressed }) => [
            styles.controlBtn,
            {
              backgroundColor: themeColors.surface,
              borderColor: themeColors.border,
              opacity: pressed ? 0.85 : 1,
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Adicionar 15 segundos ao descanso"
        >
          <Text style={[typography.labelSm, { color: themeColors.textPrimary }]}>+15s</Text>
        </Pressable>

        <Pressable
          onPress={() => resetRest(false)}
          android_ripple={{ color: themeColors.textPrimary + '1A' }}
          style={({ pressed }) => [
            styles.controlBtn,
            {
              backgroundColor: themeColors.surface,
              borderColor: themeColors.border,
              opacity: pressed ? 0.85 : 1,
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Reiniciar cronômetro para o tempo inicial"
        >
          <Ionicons name="refresh" size={18} color={themeColors.textPrimary} />
        </Pressable>

        {(isRunning || isPaused) && (
          <Pressable
            onPress={skipRest}
            android_ripple={{ color: themeColors.danger + '22' }}
            style={({ pressed }) => [
              styles.controlBtn,
              {
                backgroundColor: themeColors.surface,
                borderColor: themeColors.border,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Pular descanso"
          >
            <Text style={[typography.labelSm, { color: themeColors.textSecondary }]}>Pular</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.md,
    gap: spacing.sm,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  titleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  notifBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.xs,
    paddingVertical: 4,
  },
  progressTrack: {
    height: 6,
    borderRadius: radii.pill,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: radii.pill,
  },
  displayRow: {
    alignItems: 'center',
    paddingVertical: spacing.xxs,
  },
  primaryBtn: {
    minHeight: 50,
    borderRadius: radii.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  controlBtn: {
    minWidth: 52,
    minHeight: 48,
    borderRadius: radii.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
  controlBtnWide: {
    minWidth: 104,
    minHeight: 48,
    borderRadius: radii.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xxs,
    paddingHorizontal: spacing.sm,
  },
});
