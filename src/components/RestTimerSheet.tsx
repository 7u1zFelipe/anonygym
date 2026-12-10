import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp, useRestTimer } from '../context/AppContext';
import { formatMMSS } from '../services/restTimer';
import { borders, elevation, radii, spacing, typography } from '../theme/tokens';
import { MotionPressable } from './MotionPressable';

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
    settings,
    notificationGranted,
    requestNotifications,
  } = useApp();
  const {
    restTimer,
    restRemainingSec,
    startRest,
    pauseRest,
    resumeRest,
    adjustRest,
    resetRest,
    skipRest,
  } = useRestTimer();

  const isRunning = restTimer.status === 'running';
  const isPaused = restTimer.status === 'paused';
  const isFinished = restTimer.status === 'finished';
  const isIdle = restTimer.status === 'idle';

  const targetTotal = Math.max(1, restTimer.targetDurationSec || restTimer.defaultDurationSec);
  const progressRatio = isIdle
    ? 1
    : Math.max(0, Math.min(1, restRemainingSec / targetTotal));

  const accentColor = isFinished
    ? themeColors.success
    : restRemainingSec <= 5 && (isRunning || isPaused)
    ? themeColors.warning
    : themeColors.primary;

  const consoleBorderColor = isFinished
    ? themeColors.success
    : isRunning
    ? accentColor
    : themeColors.borderSubtle;

  return (
    <View
      style={[
        styles.container,
        settings.theme === 'light' ? elevation.md : elevation.none,
        {
          backgroundColor: themeColors.surface,
          borderColor: consoleBorderColor,
        },
      ]}
    >
      <View style={styles.headerRow}>
        <View style={styles.titleGroup}>
          <View
            style={[
              styles.statusDot,
              {
                backgroundColor: isRunning || isFinished ? accentColor : themeColors.border,
              },
            ]}
          />
          <Text
            style={[
              typography.kicker,
              { color: isFinished ? themeColors.success : themeColors.textMuted },
            ]}
          >
            {isFinished ? 'Descanso concluído' : 'Cronômetro de descanso'}
          </Text>
        </View>

        {!notificationGranted && (
          <MotionPressable
            preset="chip"
            haptic="selection"
            onPress={requestNotifications}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            contentStyle={[
              styles.notifBadge,
              { backgroundColor: themeColors.warningSoft },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Ativar notificações para alerta em segundo plano"
          >
            <Ionicons name="notifications-off-outline" size={13} color={themeColors.warning} />
            <Text style={[typography.caption, { color: themeColors.warning, fontWeight: '700' }]}>
              Alerta 2º plano
            </Text>
          </MotionPressable>
        )}
      </View>

      {/* Progress Bar */}
      <View
        style={[styles.progressTrack, { backgroundColor: themeColors.surfaceElevated }]}
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: targetTotal, now: restRemainingSec }}
      >
        <View
          style={[
            styles.progressFill,
            {
              width: `${Math.round(progressRatio * 100)}%`,
              backgroundColor: accentColor,
            },
          ]}
        />
      </View>

      {/* Countdown Display — accessibilityLiveRegion="none" to prevent TalkBack flood */}
      <View style={styles.displayRow}>
        <Text
          style={[
            typography.timerDisplay,
            { color: isFinished ? themeColors.success : themeColors.textPrimary },
          ]}
          maxFontSizeMultiplier={1.35}
          accessibilityLiveRegion="none"
          accessibilityLabel={`Tempo restante: ${formatMMSS(restRemainingSec)}`}
        >
          {formatMMSS(restRemainingSec)}
        </Text>
        {isFinished && (
          <Text
            style={[
              typography.bodyMd,
              { color: themeColors.success, fontWeight: '600', marginTop: 2 },
            ]}
          >
            Bora para a próxima série!
          </Text>
        )}
      </View>

      {/* Primary CTA when idle or finished */}
      {(isIdle || isFinished) && (
        <MotionPressable
          preset="primaryCta"
          sound="click"
          onPress={() => startRest(undefined, exerciseName)}
          rippleColor={themeColors.primaryContrast + '2E'}
          contentStyle={[
            styles.primaryBtn,
            { backgroundColor: themeColors.primary },
          ]}
          accessibilityRole="button"
          accessibilityLabel={`Iniciar cronômetro de descanso de ${formatMMSS(
            isFinished ? settings.defaultRestSec : restRemainingSec
          )}`}
        >
          <Ionicons name="play" size={18} color={themeColors.primaryContrast} />
          <Text
            style={[
              typography.labelLg,
              styles.uppercase,
              { color: themeColors.primaryContrast },
            ]}
          >
            Iniciar descanso
          </Text>
        </MotionPressable>
      )}

      {isIdle &&
        typeof recommendedRestSec === 'number' &&
        recommendedRestSec !== restRemainingSec && (
          <MotionPressable
            preset="chip"
            sound="click"
            haptic="selection"
            borderRadius={radii.pill}
            onPress={() => startRest(recommendedRestSec, exerciseName)}
            style={styles.suggestedWrap}
            contentStyle={[
              styles.suggestedChip,
              {
                backgroundColor: themeColors.surfaceElevated,
                borderColor: themeColors.borderSubtle,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel={`Usar descanso sugerido para este exercício: ${recommendedRestSec} segundos`}
          >
            <Ionicons name="sparkles-outline" size={13} color={themeColors.primary} />
            <Text style={[typography.caption, { color: themeColors.textSecondary, fontWeight: '600' }]}>
              Sugerido para este exercício: {formatMMSS(recommendedRestSec)}
            </Text>
          </MotionPressable>
        )}

      {/* Controls Row: -15s | Pausar/Retomar | +15s | Reiniciar | Pular */}
      <View style={styles.controlsRow}>
        <MotionPressable
          preset="iconAction"
          haptic="selection"
          disabled={isFinished}
          onPress={() => adjustRest(-15)}
          contentStyle={[
            styles.controlBtn,
            {
              backgroundColor: themeColors.surfaceElevated,
              borderColor: themeColors.borderSubtle,
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Remover 15 segundos do descanso"
        >
          <Text style={[typography.metricSm, { color: themeColors.textPrimary }]}>-15s</Text>
        </MotionPressable>

        {(isRunning || isPaused) && (
          <MotionPressable
            preset="primaryCta"
            sound="click"
            onPress={isRunning ? pauseRest : resumeRest}
            rippleColor={themeColors.primaryContrast + '2E'}
            contentStyle={[
              styles.controlBtnWide,
              { backgroundColor: themeColors.primary },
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
          </MotionPressable>
        )}

        <MotionPressable
          preset="iconAction"
          haptic="selection"
          onPress={() => adjustRest(15)}
          contentStyle={[
            styles.controlBtn,
            {
              backgroundColor: themeColors.surfaceElevated,
              borderColor: themeColors.borderSubtle,
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Adicionar 15 segundos ao descanso"
        >
          <Text style={[typography.metricSm, { color: themeColors.textPrimary }]}>+15s</Text>
        </MotionPressable>

        <MotionPressable
          preset="iconAction"
          haptic="selection"
          onPress={() => resetRest(false)}
          contentStyle={[
            styles.controlBtn,
            {
              backgroundColor: themeColors.surfaceElevated,
              borderColor: themeColors.borderSubtle,
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Reiniciar cronômetro para o tempo inicial"
        >
          <Ionicons name="refresh" size={18} color={themeColors.textPrimary} />
        </MotionPressable>

        {(isRunning || isPaused) && (
          <MotionPressable
            preset="iconAction"
            haptic="selection"
            onPress={skipRest}
            contentStyle={[
              styles.controlBtn,
              {
                backgroundColor: themeColors.surfaceElevated,
                borderColor: themeColors.borderSubtle,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Pular descanso"
          >
            <Text style={[typography.labelSm, { color: themeColors.textSecondary }]}>Pular</Text>
          </MotionPressable>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    borderRadius: radii.xl,
    borderWidth: borders.focus,
    padding: spacing.lg,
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
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: radii.pill,
  },
  notifBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.xs,
    paddingVertical: 4,
    borderRadius: radii.pill,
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
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
  },
  uppercase: {
    textTransform: 'uppercase',
  },
  suggestedWrap: {
    alignSelf: 'center',
  },
  suggestedChip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderWidth: borders.thin,
    minHeight: 34,
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  controlBtn: {
    minWidth: 54,
    minHeight: 48,
    borderWidth: borders.thin,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
  controlBtnWide: {
    minWidth: 108,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xxs,
    paddingHorizontal: spacing.md,
  },
});
