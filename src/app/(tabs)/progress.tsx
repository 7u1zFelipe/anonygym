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
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { WeightChart } from '../../components/WeightChart';
import { useApp } from '../../context/AppContext';
import { formatShortDatePT } from '../../services/dateUtils';
import { calculateProgressStats } from '../../services/statsAndCalendar';
import { radii, spacing, typography } from '../../theme/tokens';

export default function ProgressScreen() {
  const { themeColors, history, weeklyPlan, weights, addWeightEntry, deleteWeightEntry } =
    useApp();

  const [modalVisible, setModalVisible] = useState(false);
  const [weightInput, setWeightInput] = useState('');
  const [weightError, setWeightError] = useState('');

  const stats = useMemo(
    () => calculateProgressStats(history, weeklyPlan, new Date()),
    [history, weeklyPlan]
  );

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

  const statCards = [
    {
      label: 'Total de treinos',
      value: String(stats.totalWorkouts),
      icon: 'checkmark-done-outline' as const,
      color: themeColors.success,
    },
    {
      label: 'Na semana',
      value: `${stats.workoutsThisWeek}/6`,
      icon: 'calendar-outline' as const,
      color: themeColors.primary,
    },
    {
      label: 'Sequência atual',
      value: `${stats.currentStreak} ${stats.currentStreak === 1 ? 'dia' : 'dias'}`,
      icon: 'flame-outline' as const,
      color: themeColors.warning,
    },
    {
      label: 'Tempo total',
      value: `${stats.totalMinutes} min`,
      icon: 'time-outline' as const,
      color: themeColors.primary,
    },
  ];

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
          Evolução e Estatísticas
        </Text>

        {/* Stats Grid */}
        <View style={styles.statsGrid}>
          {statCards.map((item) => (
            <View
              key={item.label}
              style={[styles.statCard, { backgroundColor: themeColors.surface }]}
              accessible={true}
              accessibilityLabel={`${item.label}: ${item.value}`}
            >
              <Ionicons name={item.icon} size={22} color={item.color} />
              <Text style={[typography.displaySm, { color: themeColors.textPrimary }]}>
                {item.value}
              </Text>
              <Text style={[typography.bodyMd, { color: themeColors.textSecondary }]}>
                {item.label}
              </Text>
            </View>
          ))}
        </View>

        {/* Weekly Frequency Card */}
        <View style={[styles.sectionCard, { backgroundColor: themeColors.surface }]}>
          <View style={styles.rowBetween}>
            <Text style={[typography.titleMd, { color: themeColors.textPrimary }]}>
              Frequência semanal média
            </Text>
            <Text style={[typography.titleMd, { color: themeColors.primary }]}>
              {stats.weeklyFrequency}x / sem
            </Text>
          </View>
          {history.length === 0 && (
            <Text style={[typography.bodyMd, { color: themeColors.textSecondary }]}>
              Conclua seu primeiro treino para acompanhar sua evolução semana a semana.
            </Text>
          )}
        </View>

        {/* Body Weight Evolution */}
        <View style={[styles.sectionCard, { backgroundColor: themeColors.surface }]}>
          <View style={styles.rowBetween}>
            <Text style={[typography.titleMd, { color: themeColors.textPrimary }]}>
              Peso Corporal (kg)
            </Text>
            <Pressable
              onPress={() => {
                setWeightError('');
                setModalVisible(true);
              }}
              style={[
                styles.addBtn,
                { backgroundColor: themeColors.primary },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Registrar novo peso corporal"
            >
              <Ionicons name="add" size={18} color={themeColors.primaryContrast} />
              <Text style={[typography.labelSm, { color: themeColors.primaryContrast }]}>
                Registrar peso
              </Text>
            </Pressable>
          </View>

          <WeightChart entries={weights} />

          {weights.length > 0 && (
            <View style={styles.weightList}>
              {[...weights].reverse().slice(0, 6).map((w) => (
                <View
                  key={w.id}
                  style={[
                    styles.weightRow,
                    { borderBottomColor: themeColors.border + '26' },
                  ]}
                >
                  <Text style={[typography.bodyMd, { color: themeColors.textSecondary }]}>
                    {formatShortDatePT(w.dateKey)}
                  </Text>
                  <Text style={[typography.bodyLg, { color: themeColors.textPrimary, fontWeight: '600' }]}>
                    {w.weightKg.toFixed(1)} kg
                  </Text>
                  <Pressable
                    onPress={() => deleteWeightEntry(w.id)}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    style={styles.deleteBtn}
                    accessibilityRole="button"
                    accessibilityLabel={`Excluir registro de ${w.weightKg.toFixed(1)} quilos`}
                  >
                    <Ionicons name="trash-outline" size={18} color={themeColors.danger} />
                  </Pressable>
                </View>
              ))}
            </View>
          )}
        </View>
      </ScrollView>

      {/* Register Weight Modal */}
      <Modal
        visible={modalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setModalVisible(false)}
        accessibilityViewIsModal={true}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: themeColors.surface }]}>
            <Text style={[typography.titleMd, { color: themeColors.textPrimary }]}>
              Registrar peso atual
            </Text>
            <TextInput
              value={weightInput}
              onChangeText={setWeightInput}
              keyboardType="decimal-pad"
              placeholder="Ex.: 74,5"
              placeholderTextColor={themeColors.textSecondary}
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
              <Text accessibilityRole="alert" style={[typography.bodyMd, { color: themeColors.danger }]}>
                {weightError}
              </Text>
            ) : null}

            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setModalVisible(false)}
                style={[
                  styles.modalBtn,
                  {
                    backgroundColor: themeColors.surfaceElevated,
                    borderColor: themeColors.border,
                    borderWidth: 1,
                  },
                ]}
                accessibilityRole="button"
              >
                <Text style={[typography.labelLg, { color: themeColors.textPrimary }]}>
                  Cancelar
                </Text>
              </Pressable>

              <Pressable
                onPress={handleAddWeight}
                style={[styles.modalBtn, { backgroundColor: themeColors.primary }]}
                accessibilityRole="button"
              >
                <Text style={[typography.labelLg, { color: themeColors.primaryContrast }]}>
                  Salvar
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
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
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  statCard: {
    width: '48%',
    flexGrow: 1,
    borderRadius: radii.lg,
    padding: spacing.md,
    gap: spacing.xxs,
  },
  sectionCard: {
    borderRadius: radii.lg,
    padding: spacing.md,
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
    borderRadius: radii.sm,
    paddingHorizontal: spacing.sm,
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
    borderBottomWidth: 1,
  },
  deleteBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  modalCard: {
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  input: {
    minHeight: 48,
    borderRadius: radii.sm,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
  },
  modalActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  modalBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
