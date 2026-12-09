import React, { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { radii, spacing, typography } from '../theme/tokens';
import {
  EquipmentType,
  ExperienceLevel,
  FitnessGoal,
  SexOption,
  UserProfile,
} from '../types';

export type ProfileFormData = Omit<
  UserProfile,
  'onboardingCompleted' | 'createdAt' | 'updatedAt'
>;

interface Props {
  initialValues?: Partial<ProfileFormData>;
  submitLabel: string;
  onSubmit: (data: ProfileFormData) => Promise<void> | void;
  isSubmitting?: boolean;
}

const LEVELS: { value: ExperienceLevel; label: string; desc: string }[] = [
  { value: 'iniciante', label: 'Iniciante', desc: 'Pouca ou nenhuma prática recente' },
  { value: 'intermediario', label: 'Intermediário', desc: 'Treina regularmente há alguns meses' },
  { value: 'avancado', label: 'Avançado', desc: 'Experiência sólida e boa resistência' },
];

const GOALS: { value: FitnessGoal; label: string }[] = [
  { value: 'ganhar_massa', label: 'Ganhar massa muscular' },
  { value: 'emagrecer', label: 'Emagrecer' },
  { value: 'condicionamento', label: 'Melhorar condicionamento' },
  { value: 'manter_forma', label: 'Manter a forma' },
];

const DURATIONS = [20, 30, 45, 60];

const EQUIPMENTS: { value: EquipmentType; label: string }[] = [
  { value: 'nenhum', label: 'Nenhum (peso do corpo)' },
  { value: 'halteres', label: 'Halteres' },
  { value: 'elasticos', label: 'Elásticos' },
  { value: 'barra', label: 'Barra fixa' },
  { value: 'outros', label: 'Outros (cadeira, mochila)' },
];

const SEX_OPTIONS: { value: SexOption; label: string }[] = [
  { value: null, label: 'Prefiro não informar' },
  { value: 'masculino', label: 'Masculino' },
  { value: 'feminino', label: 'Feminino' },
  { value: 'outro', label: 'Outro' },
];

export const ProfileForm: React.FC<Props> = ({
  initialValues,
  submitLabel,
  onSubmit,
  isSubmitting = false,
}) => {
  const { themeColors } = useApp();

  const [ageText, setAgeText] = useState(
    initialValues?.age ? String(initialValues.age) : ''
  );
  const [weightText, setWeightText] = useState(
    initialValues?.weightKg ? String(initialValues.weightKg) : ''
  );
  const [heightText, setHeightText] = useState(
    initialValues?.heightCm ? String(initialValues.heightCm) : ''
  );
  const [sex, setSex] = useState<SexOption>(initialValues?.sex ?? null);
  const [level, setLevel] = useState<ExperienceLevel>(
    initialValues?.level ?? 'iniciante'
  );
  const [goal, setGoal] = useState<FitnessGoal>(
    initialValues?.goal ?? 'manter_forma'
  );
  const [timeMin, setTimeMin] = useState<number>(
    initialValues?.timePerWorkoutMin ?? 30
  );
  const [equipments, setEquipments] = useState<EquipmentType[]>(
    initialValues?.equipments?.length ? initialValues.equipments : ['nenhum']
  );
  const [errors, setErrors] = useState<Record<string, string>>({});

  const toggleEquipment = (item: EquipmentType) => {
    if (item === 'nenhum') {
      setEquipments(['nenhum']);
      return;
    }
    const withoutNone = equipments.filter((e) => e !== 'nenhum');
    if (withoutNone.includes(item)) {
      const next = withoutNone.filter((e) => e !== item);
      setEquipments(next.length > 0 ? next : ['nenhum']);
    } else {
      setEquipments([...withoutNone, item]);
    }
  };

  const validateAndSubmit = async () => {
    const nextErrors: Record<string, string> = {};
    const age = Number(ageText.replace(',', '.'));
    const weightKg = Number(weightText.replace(',', '.'));
    const heightCm = Number(heightText.replace(',', '.'));

    if (!Number.isFinite(age) || age < 13 || age > 100) {
      nextErrors.age = 'Informe uma idade entre 13 e 100 anos.';
    }
    if (!Number.isFinite(weightKg) || weightKg <= 0 || weightKg > 350) {
      nextErrors.weight = 'Informe um peso válido entre 1 e 350 kg.';
    }
    if (!Number.isFinite(heightCm) || heightCm < 100 || heightCm > 250) {
      nextErrors.height = 'Informe uma altura válida entre 100 e 250 cm.';
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    await onSubmit({
      age: Math.round(age),
      weightKg: Number(weightKg.toFixed(1)),
      heightCm: Math.round(heightCm),
      sex,
      level,
      goal,
      timePerWorkoutMin: timeMin,
      equipments,
    });
  };

  const inputStyle = (hasError: boolean) => [
    styles.input,
    typography.bodyLg,
    {
      backgroundColor: themeColors.surfaceElevated,
      borderColor: hasError ? themeColors.danger : themeColors.border,
      color: themeColors.textPrimary,
    },
  ];

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
    >
      {/* Dados corporais */}
      <View style={[styles.card, { backgroundColor: themeColors.surface }]}>
        <Text style={[typography.titleMd, { color: themeColors.textPrimary }]} accessibilityRole="header">
          Sobre você
        </Text>

        <View style={styles.rowInputs}>
          <View style={styles.inputCol}>
            <Text style={[typography.labelSm, { color: themeColors.textSecondary }]}>
              Idade (anos)
            </Text>
            <TextInput
              value={ageText}
              onChangeText={setAgeText}
              keyboardType="numeric"
              placeholder="Ex.: 28"
              placeholderTextColor={themeColors.textSecondary}
              style={inputStyle(!!errors.age)}
              accessibilityLabel="Idade em anos"
            />
          </View>

          <View style={styles.inputCol}>
            <Text style={[typography.labelSm, { color: themeColors.textSecondary }]}>
              Peso (kg)
            </Text>
            <TextInput
              value={weightText}
              onChangeText={setWeightText}
              keyboardType="decimal-pad"
              placeholder="Ex.: 74,5"
              placeholderTextColor={themeColors.textSecondary}
              style={inputStyle(!!errors.weight)}
              accessibilityLabel="Peso em quilogramas"
            />
          </View>

          <View style={styles.inputCol}>
            <Text style={[typography.labelSm, { color: themeColors.textSecondary }]}>
              Altura (cm)
            </Text>
            <TextInput
              value={heightText}
              onChangeText={setHeightText}
              keyboardType="numeric"
              placeholder="Ex.: 175"
              placeholderTextColor={themeColors.textSecondary}
              style={inputStyle(!!errors.height)}
              accessibilityLabel="Altura em centímetros"
            />
          </View>
        </View>

        {(errors.age || errors.weight || errors.height) && (
          <View accessibilityRole="alert" style={styles.errorBox}>
            {errors.age && (
              <Text style={[typography.bodyMd, { color: themeColors.danger }]}>{errors.age}</Text>
            )}
            {errors.weight && (
              <Text style={[typography.bodyMd, { color: themeColors.danger }]}>
                {errors.weight}
              </Text>
            )}
            {errors.height && (
              <Text style={[typography.bodyMd, { color: themeColors.danger }]}>
                {errors.height}
              </Text>
            )}
          </View>
        )}

        <Text style={[typography.labelSm, { color: themeColors.textSecondary, marginTop: spacing.xs }]}>
          Sexo (opcional)
        </Text>
        <View style={styles.chipWrap}>
          {SEX_OPTIONS.map((opt) => {
            const active = sex === opt.value;
            return (
              <Pressable
                key={String(opt.value)}
                onPress={() => setSex(opt.value)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? themeColors.primary : themeColors.surfaceElevated,
                    borderColor: active ? themeColors.primary : themeColors.border,
                  },
                ]}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <Text
                  style={[
                    typography.bodyMd,
                    { color: active ? themeColors.primaryContrast : themeColors.textPrimary },
                  ]}
                >
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Nível */}
      <View style={[styles.card, { backgroundColor: themeColors.surface }]}>
        <Text style={[typography.titleMd, { color: themeColors.textPrimary }]} accessibilityRole="header">
          Nível de experiência
        </Text>
        {LEVELS.map((item) => {
          const active = level === item.value;
          return (
            <Pressable
              key={item.value}
              onPress={() => setLevel(item.value)}
              style={[
                styles.optionRow,
                {
                  backgroundColor: active
                    ? themeColors.primary + '1F'
                    : themeColors.surfaceElevated,
                  borderColor: active ? themeColors.primary : themeColors.border + '66',
                },
              ]}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
            >
              <View style={{ flex: 1 }}>
                <Text style={[typography.titleMd, { color: themeColors.textPrimary }]}>
                  {item.label}
                </Text>
                <Text style={[typography.bodyMd, { color: themeColors.textSecondary }]}>
                  {item.desc}
                </Text>
              </View>
              {active && <Ionicons name="checkmark-circle" size={22} color={themeColors.primary} />}
            </Pressable>
          );
        })}
      </View>

      {/* Objetivo */}
      <View style={[styles.card, { backgroundColor: themeColors.surface }]}>
        <Text style={[typography.titleMd, { color: themeColors.textPrimary }]} accessibilityRole="header">
          Objetivo principal
        </Text>
        <View style={styles.chipWrap}>
          {GOALS.map((item) => {
            const active = goal === item.value;
            return (
              <Pressable
                key={item.value}
                onPress={() => setGoal(item.value)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? themeColors.primary : themeColors.surfaceElevated,
                    borderColor: active ? themeColors.primary : themeColors.border,
                  },
                ]}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <Text
                  style={[
                    typography.bodyMd,
                    { color: active ? themeColors.primaryContrast : themeColors.textPrimary },
                  ]}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Tempo disponível */}
      <View style={[styles.card, { backgroundColor: themeColors.surface }]}>
        <Text style={[typography.titleMd, { color: themeColors.textPrimary }]} accessibilityRole="header">
          Tempo disponível por treino
        </Text>
        <View style={styles.chipWrap}>
          {DURATIONS.map((min) => {
            const active = timeMin === min;
            return (
              <Pressable
                key={min}
                onPress={() => setTimeMin(min)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? themeColors.primary : themeColors.surfaceElevated,
                    borderColor: active ? themeColors.primary : themeColors.border,
                  },
                ]}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <Text
                  style={[
                    typography.labelLg,
                    { color: active ? themeColors.primaryContrast : themeColors.textPrimary },
                  ]}
                >
                  {min} min
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Equipamentos */}
      <View style={[styles.card, { backgroundColor: themeColors.surface }]}>
        <Text style={[typography.titleMd, { color: themeColors.textPrimary }]} accessibilityRole="header">
          Equipamentos em casa
        </Text>
        <View style={styles.chipWrap}>
          {EQUIPMENTS.map((eq) => {
            const active = equipments.includes(eq.value);
            return (
              <Pressable
                key={eq.value}
                onPress={() => toggleEquipment(eq.value)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? themeColors.primary : themeColors.surfaceElevated,
                    borderColor: active ? themeColors.primary : themeColors.border,
                  },
                ]}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: active }}
              >
                <Text
                  style={[
                    typography.bodyMd,
                    { color: active ? themeColors.primaryContrast : themeColors.textPrimary },
                  ]}
                >
                  {eq.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <Pressable
        onPress={validateAndSubmit}
        disabled={isSubmitting}
        android_ripple={{ color: themeColors.primaryContrast + '29' }}
        style={({ pressed }) => [
          styles.submitBtn,
          {
            backgroundColor: themeColors.primary,
            opacity: isSubmitting ? 0.6 : pressed ? 0.9 : 1,
          },
        ]}
        accessibilityRole="button"
        accessibilityState={{ disabled: isSubmitting }}
      >
        <Text style={[typography.labelLg, { color: themeColors.primaryContrast }]}>
          {isSubmitting ? 'GERANDO TREINO...' : submitLabel}
        </Text>
      </Pressable>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    padding: spacing.md,
    gap: spacing.md,
    paddingBottom: spacing.xxxl,
  },
  card: {
    borderRadius: radii.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  rowInputs: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  inputCol: {
    flex: 1,
    gap: 4,
  },
  input: {
    minHeight: 48,
    borderRadius: radii.sm,
    borderWidth: 1,
    paddingHorizontal: spacing.sm,
  },
  errorBox: {
    gap: 4,
    paddingTop: 4,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  chip: {
    minHeight: 48,
    borderRadius: radii.sm,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionRow: {
    minHeight: 56,
    borderRadius: radii.md,
    borderWidth: 1,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  submitBtn: {
    minHeight: 54,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.xs,
  },
});
