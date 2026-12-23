import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AnimatedNumber, ChalkTally, Reveal } from '../../components/Motion';
import { MotionPressable } from '../../components/MotionPressable';
import { WeightChart } from '../../components/WeightChart';
import { useApp } from '../../context/AppContext';
import { formatShortDatePT } from '../../services/dateUtils';
import { calculateProgressStats } from '../../services/statsAndCalendar';
import { borders, elevation, radii, spacing, typography } from '../../theme/tokens';

export default function ProgressScreen() {
  const insets = useSafeAreaInsets();
  const {
    themeColors,
    settings,
    reduceMotionEnabled,
    history,
    weeklyPlan,
    weights,
    addWeightEntry,
    deleteWeightEntry,
  } = useApp();

  const [modalVisible, setModalVisible] = useState(false);
  const [weightInput, setWeightInput] = useState('');
  const [weightError, setWeightError] = useState('');

  const stats = useMemo(
    () => calculateProgressStats(history, weeklyPlan, new Date()),
    [history, weeklyPlan]
  );

  const scheduledTrainingDaysCount = useMemo(() => {
    if (!weeklyPlan) return 6;
    return weeklyPlan.days.filter((d) => !d.isRest).length;
  }, [weeklyPlan]);

  const handleAddWeight = async () => {
    const val = Number(weightInput.replace(',', '.'));
    if (!Number.isFinite(val) || val <= 0 || val > 350) {
      setWeightError('Informe um peso válido entre 1 e 350 kg.');
      return;
    }
    setWeightError('');
    await addWeightEntry(val);
    setWeightInput('');
    setModalVisible(false);
  };

  const cardElevation = settings.theme === 'light' ? elevation.sm : elevation.none;
  const latestWeight = weights.length > 0 ? weights[weights.length - 1].weightKg : null;

  return (
    <View
      style={[
        styles.safe,
        { backgroundColor: themeColors.background, paddingTop: insets.top },
      ]}
    >
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.headerBlock}>
          <Text
            style={[typography.displaySm, { color: themeColors.textPrimary }]}
            accessibilityRole="header"
          >
            Evolução
          </Text>
        </View>

        {/* Bento Hero Card: Streak + Weekly 6-block progress */}
        <Reveal
          order={1}
          style={[
            styles.heroCard,
            cardElevation,
            {
              backgroundColor: themeColors.surface,
              borderColor: themeColors.borderSubtle,
            },
          ]}
        >
          <View style={styles.heroRow}>
            <View
              style={styles.heroLeft}
              accessible={true}
              accessibilityLabel={`Sequência atual: ${stats.currentStreak} ${
                stats.currentStreak === 1 ? 'dia' : 'dias'
              }`}
            >
              <View style={styles.streakHeader}>
                <Text style={[typography.kicker, { color: themeColors.textSecondary }]}>
                  Sequência atual
                </Text>
              </View>
              <View style={styles.metricLine}>
                <AnimatedNumber
                value={stats.currentStreak}
                style={[typography.metricLg, { color: themeColors.textPrimary }]}
                maxFontSizeMultiplier={1.35}
              />
                <Text style={[typography.labelSm, { color: themeColors.textSecondary }]}>
                  {stats.currentStreak === 1 ? 'dia' : 'dias'}
                </Text>
              </View>
            </View>

            <View
              style={[
                styles.heroDivider,
                { backgroundColor: themeColors.borderSubtle },
              ]}
            />

            <View
              style={styles.heroRight}
              accessible={true}
              accessibilityLabel={`Treinos na semana: ${stats.workoutsThisWeek} de ${scheduledTrainingDaysCount}`}
            >
              <Text style={[typography.kicker, { color: themeColors.textSecondary }]}>
                Na semana
              </Text>
              <Text style={[typography.metricMd, { color: themeColors.textPrimary }]}>
                {stats.workoutsThisWeek} de {scheduledTrainingDaysCount}
              </Text>
              {scheduledTrainingDaysCount > 0 && (
                <ChalkTally
                  done={stats.workoutsThisWeek}
                  total={scheduledTrainingDaysCount}
                  color={themeColors.primary}
                  mutedColor={themeColors.border}
                  height={24}
                />
              )}
            </View>
          </View>
        </Reveal>

        {/* Secondary KPI Pair */}
        <Reveal order={2} style={styles.pairRow}>
          <View
            style={[
              styles.kpiCard,
              cardElevation,
              {
                backgroundColor: themeColors.surface,
                borderColor: themeColors.borderSubtle,
              },
            ]}
            accessible={true}
            accessibilityLabel={`Total de treinos: ${stats.totalWorkouts}`}
          >
            <Text style={[typography.kicker, { color: themeColors.textMuted }]}>
              Total de treinos
            </Text>
            <AnimatedNumber
                value={stats.totalWorkouts}
                style={[typography.metricLg, { color: themeColors.textPrimary }]}
                maxFontSizeMultiplier={1.35}
              />
          </View>

          <View
            style={[
              styles.kpiCard,
              cardElevation,
              {
                backgroundColor: themeColors.surface,
                borderColor: themeColors.borderSubtle,
              },
            ]}
            accessible={true}
            accessibilityLabel={`Tempo acumulado: ${stats.totalMinutes} minutos`}
          >
            <Text style={[typography.kicker, { color: themeColors.textMuted }]}>
              Tempo acumulado
            </Text>
            <View style={styles.metricLine}>
              <AnimatedNumber
                value={stats.totalMinutes}
                style={[typography.metricLg, { color: themeColors.textPrimary }]}
                maxFontSizeMultiplier={1.35}
              />
              <Text style={[typography.labelSm, { color: themeColors.textSecondary }]}>
                min
              </Text>
            </View>
          </View>
        </Reveal>

        {/* Weekly Frequency Strip */}
        <Reveal
          order={3}
          style={[
            styles.sectionCard,
            cardElevation,
            {
              backgroundColor: themeColors.surface,
              borderColor: themeColors.borderSubtle,
            },
          ]}
        >
          <View style={styles.rowBetween}>
            <Text style={[typography.kicker, { color: themeColors.textMuted }]}>
              Frequência média
            </Text>
            <Text style={[typography.metricMd, { color: themeColors.textPrimary }]}>
              {stats.weeklyFrequency}× por semana
            </Text>
          </View>
          {history.length === 0 && (
            <Text style={[typography.bodyMd, { color: themeColors.textSecondary }]}>
              Conclua seu primeiro treino para acompanhar sua evolução semana a semana.
            </Text>
          )}
        </Reveal>

        {/* Body Weight Card */}
        <Reveal
          order={4}
          style={[
            styles.sectionCard,
            cardElevation,
            {
              backgroundColor: themeColors.surface,
              borderColor: themeColors.borderSubtle,
            },
          ]}
        >
          <View style={styles.rowBetween}>
            <View>
              <Text style={[typography.kicker, { color: themeColors.textMuted }]}>
                Peso corporal
              </Text>
              <Text style={[typography.metricMd, { color: themeColors.textPrimary }]}>
                {latestWeight !== null ? `${latestWeight.toFixed(1).replace('.', ',')} kg` : '—'}
              </Text>
            </View>

            <MotionPressable
              preset="chip"
              sound="click"
              borderRadius={radii.md}
              onPress={() => {
                setWeightError('');
                setModalVisible(true);
              }}
              rippleColor={themeColors.primaryContrast + '2E'}
              contentStyle={[
                styles.addBtn,
                { backgroundColor: themeColors.primary },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Registrar novo peso corporal"
            >
              <Ionicons name="add" size={18} color={themeColors.primaryContrast} />
              <Text style={[typography.labelSm, { color: themeColors.primaryContrast }]}>
                Registrar
              </Text>
            </MotionPressable>
          </View>

          <WeightChart entries={weights} />

          {weights.length > 0 && (
            <View style={styles.weightList}>
              {[...weights]
                .reverse()
                .slice(0, 6)
                .map((w, idx, arr) => (
                  <View
                    key={w.id}
                    style={[
                      styles.weightRow,
                      idx < arr.length - 1 && {
                        borderBottomWidth: borders.hairline,
                        borderBottomColor: themeColors.borderSubtle,
                      },
                    ]}
                  >
                    <Text style={[typography.metricSm, { color: themeColors.textSecondary }]}>
                      {formatShortDatePT(w.dateKey)}
                    </Text>
                    <Text style={[typography.metricSm, { color: themeColors.textPrimary }]}>
                      {w.weightKg.toFixed(1).replace('.', ',')} kg
                    </Text>
                    <MotionPressable
                      preset="iconAction"
                      haptic="selection"
                      borderRadius={radii.sm}
                      onPress={() => deleteWeightEntry(w.id)}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      contentStyle={styles.deleteBtn}
                      accessibilityRole="button"
                      accessibilityLabel={`Excluir registro de ${w.weightKg.toFixed(1)} quilos`}
                    >
                      <Ionicons name="trash-outline" size={18} color={themeColors.textMuted} />
                    </MotionPressable>
                  </View>
                ))}
            </View>
          )}
        </Reveal>
      </ScrollView>

      {/* Register Weight Modal */}
      <Modal
        visible={modalVisible}
        transparent
        animationType={reduceMotionEnabled ? 'none' : 'fade'}
        onRequestClose={() => setModalVisible(false)}
        accessibilityViewIsModal={true}
      >
        <View style={[styles.modalBackdrop, { backgroundColor: themeColors.backdrop }]}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setModalVisible(false)}
          />
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: themeColors.surface,
                borderColor: themeColors.borderSubtle,
              },
            ]}
          >
            <Text style={[typography.titleLg, { color: themeColors.textPrimary }]}>
              Registrar peso atual
            </Text>
            <TextInput
              value={weightInput}
              onChangeText={setWeightInput}
              keyboardType="decimal-pad"
              placeholder="Ex.: 74,5"
              placeholderTextColor={themeColors.textMuted}
              autoFocus
              style={[
                styles.input,
                typography.bodyLg,
                {
                  backgroundColor: themeColors.surfaceElevated,
                  borderColor: weightError ? themeColors.danger : themeColors.border,
                  color: themeColors.textPrimary,
                },
              ]}
              accessibilityLabel="Peso em quilogramas"
            />
            {weightError ? (
              <Text
                accessibilityRole="alert"
                style={[typography.bodyMd, { color: themeColors.danger }]}
              >
                {weightError}
              </Text>
            ) : null}

            <View style={styles.modalActions}>
              <MotionPressable
                preset="chip"
                style={{ flex: 1 }}
                onPress={() => setModalVisible(false)}
                contentStyle={[
                  styles.modalBtn,
                  {
                    backgroundColor: themeColors.surfaceElevated,
                    borderColor: themeColors.borderSubtle,
                    borderWidth: borders.thin,
                  },
                ]}
                accessibilityRole="button"
              >
                <Text style={[typography.labelLg, { color: themeColors.textPrimary }]}>
                  Cancelar
                </Text>
              </MotionPressable>

              <MotionPressable
                preset="primaryCta"
                sound="check"
                style={{ flex: 1 }}
                onPress={handleAddWeight}
                rippleColor={themeColors.primaryContrast + '2E'}
                contentStyle={[
                  styles.modalBtn,
                  { backgroundColor: themeColors.primary },
                ]}
                accessibilityRole="button"
              >
                <Text style={[typography.labelLg, { color: themeColors.primaryContrast }]}>
                  Salvar
                </Text>
              </MotionPressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: {
    padding: spacing.md,
    gap: spacing.md,
    paddingTop: spacing.xl,
    paddingBottom: spacing.xxl,
    maxWidth: 640,
    width: '100%',
    alignSelf: 'center',
  },
  headerBlock: {
    gap: 4,
  },
  heroCard: {
    borderRadius: radii.xl,
    borderWidth: borders.thin,
    overflow: 'hidden',
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.lg,
    gap: spacing.md,
  },
  heroLeft: {
    flex: 1,
    gap: spacing.xs,
  },
  streakHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  metricLine: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  heroDivider: {
    width: borders.thin,
    alignSelf: 'stretch',
    marginVertical: 4,
  },
  heroRight: {
    flex: 1,
    gap: 8,
  },
  pairRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  kpiCard: {
    flex: 1,
    borderRadius: radii.lg,
    borderWidth: borders.thin,
    padding: spacing.md,
    gap: 8,
  },
  sectionCard: {
    borderRadius: radii.xl,
    borderWidth: borders.thin,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  addBtn: {
    minHeight: 40,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  weightList: {
    marginTop: spacing.xs,
  },
  weightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.xs,
  },
  deleteBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.lg,
  },
  modalCard: {
    borderRadius: radii.xl,
    borderWidth: borders.thin,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  input: {
    minHeight: 48,
    borderRadius: radii.md,
    borderWidth: borders.thin,
    paddingHorizontal: spacing.md,
    marginTop: spacing.xxs,
  },
  modalActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  modalBtn: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
