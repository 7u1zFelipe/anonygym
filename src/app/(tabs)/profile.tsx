import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Alert,
  findNodeHandle,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { MetricStrip } from '../../components/MetricStrip';
import { MotionPressable } from '../../components/MotionPressable';
import { useApp } from '../../context/AppContext';
import { countCustomWeekDays } from '../../services/customWorkouts';
import { toLocalDateKey } from '../../services/dateUtils';
import { borders, elevation, radii, spacing, typography } from '../../theme/tokens';

const REST_PRESETS = [30, 45, 60, 90, 120];

const GOAL_LABELS: Record<string, string> = {
  ganhar_massa: 'Ganhar massa muscular',
  emagrecer: 'Emagrecer',
  condicionamento: 'Condicionamento físico',
  manter_forma: 'Manter a forma',
};

const LEVEL_LABELS: Record<string, string> = {
  iniciante: 'Iniciante',
  intermediario: 'Intermediário',
  avancado: 'Avançado',
};

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const {
    themeColors,
    reduceMotionEnabled,
    profile,
    weeklyPlan,
    customWorkouts,
    settings,
    activeSession,
    notificationGranted,
    currentAppVersion,
    availableUpdate,
    isCheckingUpdate,
    playUiSound,
    updateSettings,
    regenerateWeek,
    requestNotifications,
    resetAllData,
    checkUpdates,
    openUpdateModal,
  } = useApp();

  const [updateFeedback, setUpdateFeedback] = useState<{
    type: 'info' | 'error';
    text: string;
  } | null>(null);
  const [regenSheetVisible, setRegenSheetVisible] = useState(false);
  const regenTitleRef = useRef<React.ComponentRef<typeof Text>>(null);

  useEffect(() => {
    if (!regenSheetVisible) return;
    const timer = setTimeout(() => {
      const tag = findNodeHandle(regenTitleRef.current);
      if (tag) AccessibilityInfo.setAccessibilityFocus(tag);
    }, 150);
    return () => clearTimeout(timer);
  }, [regenSheetVisible]);

  const customDaysCount = useMemo(
    () => countCustomWeekDays(weeklyPlan),
    [weeklyPlan]
  );

  const hasActiveToday = activeSession?.dateKey === toLocalDateKey();

  const handleManualUpdateCheck = async () => {
    if (isCheckingUpdate) return;
    setUpdateFeedback(null);
    const result = await checkUpdates(true);
    if (result.status === 'up-to-date') {
      setUpdateFeedback({
        type: 'info',
        text: `Você já está na versão mais recente (v${currentAppVersion}).`,
      });
    } else if (result.status === 'error') {
      setUpdateFeedback({
        type: 'error',
        text: result.message,
      });
    }
  };

  const handleRegenerateWeek = () => {
    if (hasActiveToday) {
      Alert.alert(
        'Treino em andamento',
        'Conclua ou descarte o treino pausado de hoje antes de regenerar toda a semana.'
      );
      return;
    }

    if (customDaysCount > 0) {
      setRegenSheetVisible(true);
      return;
    }

    Alert.alert(
      'Gerar nova semana de treinos?',
      'Os treinos futuros desta semana serão substituídos. Seu histórico de treinos concluídos será preservado.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Regenerar semana',
          onPress: () => regenerateWeek(false),
        },
      ]
    );
  };

  const handleToggleNotifications = async (value: boolean) => {
    if (value && !notificationGranted) {
      const granted = await requestNotifications();
      if (!granted) {
        Alert.alert(
          'Ative as notificações para avisos de descanso',
          'Sem essa permissão, você não receberá o alerta quando o cronômetro terminar em segundo plano.',
          [
            { text: 'Agora não', style: 'cancel' },
            { text: 'Abrir configurações', onPress: () => Linking.openSettings() },
          ]
        );
        return;
      }
    }
    await updateSettings({ notificationsEnabled: value });
  };

  const handleResetAll = () => {
    Alert.alert(
      'Apagar todos os dados?',
      'Isso removerá seu perfil, plano semanal, histórico e registros de peso deste aparelho.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Apagar tudo',
          style: 'destructive',
          onPress: async () => {
            await resetAllData();
            router.replace('/onboarding');
          },
        },
      ]
    );
  };

  const cardElevation = settings.theme === 'light' ? elevation.sm : elevation.none;
  const switchTrack = { false: themeColors.border, true: themeColors.primary };

  const profileMetricItems = useMemo(
    () =>
      profile
        ? [
            { label: 'Idade', value: `${profile.age}` },
            { label: 'Peso', value: `${profile.weightKg} kg`, accent: true },
            { label: 'Altura', value: `${profile.heightCm} cm` },
          ]
        : [],
    [profile]
  );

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
            Atleta & Ajustes
          </Text>
          <Text
            style={[typography.displaySm, { color: themeColors.textPrimary }]}
            accessibilityRole="header"
          >
            Perfil
          </Text>
        </View>

        {/* 1. Athlete Profile Card */}
        {profile && (
          <View
            style={[
              styles.card,
              cardElevation,
              {
                backgroundColor: themeColors.surface,
                borderColor: themeColors.borderSubtle,
              },
            ]}
          >
            <View style={styles.rowBetween}>
              <View
                style={[
                  styles.goalBadge,
                  { backgroundColor: themeColors.primarySoft },
                ]}
              >
                <Text style={[typography.labelSm, { color: themeColors.primary }]}>
                  {GOAL_LABELS[profile.goal] ?? profile.goal}
                </Text>
              </View>
              <Text style={[typography.metricSm, { color: themeColors.textSecondary }]}>
                {LEVEL_LABELS[profile.level] ?? profile.level} · {profile.timePerWorkoutMin}m
              </Text>
            </View>

            <MetricStrip items={profileMetricItems} />

            <View style={styles.chipWrap}>
              {profile.equipments.map((eq) => (
                <View
                  key={eq}
                  style={[
                    styles.equipChip,
                    {
                      backgroundColor: themeColors.surfaceElevated,
                      borderColor: themeColors.borderSubtle,
                    },
                  ]}
                >
                  <Text style={[typography.caption, { color: themeColors.textSecondary }]}>
                    {eq}
                  </Text>
                </View>
              ))}
            </View>

            <View style={styles.btnStack}>
              <MotionPressable
                preset="primaryCta"
                sound="click"
                onPress={() => router.push('/edit-profile')}
                rippleColor={themeColors.primaryContrast + '2E'}
                contentStyle={[
                  styles.primaryBtn,
                  { backgroundColor: themeColors.primary },
                ]}
                accessibilityRole="button"
              >
                <Text
                  style={[
                    typography.labelLg,
                    styles.uppercase,
                    { color: themeColors.primaryContrast },
                  ]}
                >
                  Editar perfil e preferências
                </Text>
              </MotionPressable>

              <MotionPressable
                preset="primaryCta"
                sound="click"
                onPress={handleRegenerateWeek}
                contentStyle={[
                  styles.secondaryBtn,
                  {
                    backgroundColor: themeColors.surfaceElevated,
                    borderColor: themeColors.borderSubtle,
                  },
                ]}
                accessibilityRole="button"
              >
                <Ionicons name="refresh" size={18} color={themeColors.textPrimary} />
                <Text
                  style={[
                    typography.labelLg,
                    styles.uppercase,
                    { color: themeColors.textPrimary },
                  ]}
                >
                  Regenerar semana
                </Text>
              </MotionPressable>
            </View>
          </View>
        )}

        {/* 2. TREINO Group */}
        <View style={styles.groupBlock}>
          <Text style={[typography.kicker, styles.sectionKicker, { color: themeColors.textMuted }]}>
            Treino
          </Text>
          <View
            style={[
              styles.card,
              cardElevation,
              {
                backgroundColor: themeColors.surface,
                borderColor: themeColors.borderSubtle,
              },
            ]}
          >
            <Text style={[typography.titleMd, { color: themeColors.textPrimary }]}>
              Tempo padrão de descanso
            </Text>
            <View style={styles.presetRow}>
              {REST_PRESETS.map((sec) => {
                const active = settings.defaultRestSec === sec;
                return (
                  <MotionPressable
                    key={sec}
                    preset="chip"
                    sound="click"
                    haptic="selection"
                    borderRadius={radii.sm}
                    onPress={() => updateSettings({ defaultRestSec: sec })}
                    contentStyle={[
                      styles.presetChip,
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
                        typography.metricSm,
                        {
                          color: active
                            ? themeColors.primaryContrast
                            : themeColors.textPrimary,
                        },
                      ]}
                    >
                      {sec}s
                    </Text>
                  </MotionPressable>
                );
              })}
            </View>

            <View
              style={[
                styles.hairlineDivider,
                { backgroundColor: themeColors.borderSubtle },
              ]}
            />

            <MotionPressable
              preset="card"
              sound="click"
              borderRadius={radii.md}
              onPress={() => router.push('/my-workouts')}
              contentStyle={styles.inlineLinkRow}
              accessibilityRole="button"
              accessibilityLabel={`Meus Treinos e Semana, ${customWorkouts.length} treinos personalizados criados`}
            >
              <View
                style={[
                  styles.settingIconBox,
                  { backgroundColor: themeColors.primarySoft },
                ]}
              >
                <Ionicons name="create-outline" size={18} color={themeColors.primary} />
              </View>
              <Text style={[typography.bodyLg, { color: themeColors.textPrimary, flex: 1, fontWeight: '600' }]}>
                Meus Treinos & Semana
              </Text>
              {customWorkouts.length > 0 && (
                <View
                  style={[
                    styles.countBadge,
                    { backgroundColor: themeColors.primarySoft },
                  ]}
                >
                  <Text style={[typography.labelSm, { color: themeColors.primary }]}>
                    {customWorkouts.length}{' '}
                    {customWorkouts.length === 1 ? 'criado' : 'criados'}
                  </Text>
                </View>
              )}
              <Ionicons name="chevron-forward" size={18} color={themeColors.textMuted} />
            </MotionPressable>

            <View
              style={[
                styles.hairlineDivider,
                { backgroundColor: themeColors.borderSubtle },
              ]}
            />

            <MotionPressable
              preset="card"
              sound="click"
              borderRadius={radii.md}
              onPress={() => router.push('/library')}
              contentStyle={styles.inlineLinkRow}
              accessibilityRole="button"
            >
              <View
                style={[
                  styles.settingIconBox,
                  { backgroundColor: themeColors.primarySoft },
                ]}
              >
                <Ionicons name="book-outline" size={18} color={themeColors.primary} />
              </View>
              <Text style={[typography.bodyLg, { color: themeColors.textPrimary, flex: 1, fontWeight: '600' }]}>
                Biblioteca de Exercícios
              </Text>
              <Ionicons name="chevron-forward" size={18} color={themeColors.textMuted} />
            </MotionPressable>
          </View>
        </View>

        {/* 3. PREFERÊNCIAS Group */}
        <View style={styles.groupBlock}>
          <Text style={[typography.kicker, styles.sectionKicker, { color: themeColors.textMuted }]}>
            Preferências
          </Text>
          <View
            style={[
              styles.settingsCard,
              cardElevation,
              {
                backgroundColor: themeColors.surface,
                borderColor: themeColors.borderSubtle,
              },
            ]}
          >
            {/* Dark Mode */}
            <View style={styles.settingRow}>
              <View style={[styles.settingIconBox, { backgroundColor: themeColors.surfaceElevated }]}>
                <Ionicons name="moon-outline" size={18} color={themeColors.textSecondary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[typography.bodyLg, { color: themeColors.textPrimary, fontWeight: '500' }]}>
                  Tema escuro
                </Text>
                <Text style={[typography.caption, { color: themeColors.textMuted }]}>
                  Alternar entre tema escuro e claro
                </Text>
              </View>
              <Switch
                value={settings.theme === 'dark'}
                onValueChange={(val) => updateSettings({ theme: val ? 'dark' : 'light' })}
                trackColor={switchTrack}
                thumbColor={
                  settings.theme === 'dark'
                    ? themeColors.primaryContrast
                    : themeColors.switchThumbOff
                }
                accessibilityLabel="Tema escuro"
              />
            </View>

            <View style={[styles.insetDivider, { backgroundColor: themeColors.borderSubtle }]} />

            {/* Rest Alert Sound */}
            <View style={styles.settingRow}>
              <View style={[styles.settingIconBox, { backgroundColor: themeColors.surfaceElevated }]}>
                <Ionicons name="volume-high-outline" size={18} color={themeColors.textSecondary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[typography.bodyLg, { color: themeColors.textPrimary, fontWeight: '500' }]}>
                  Som de alerta no descanso
                </Text>
                <Text style={[typography.caption, { color: themeColors.textMuted }]}>
                  Aviso sonoro ao finalizar o cronômetro
                </Text>
              </View>
              <Switch
                value={settings.soundEnabled}
                onValueChange={(val) => updateSettings({ soundEnabled: val })}
                trackColor={switchTrack}
                thumbColor={
                  settings.soundEnabled
                    ? themeColors.primaryContrast
                    : themeColors.switchThumbOff
                }
                accessibilityLabel="Som de alerta no descanso"
              />
            </View>

            <View style={[styles.insetDivider, { backgroundColor: themeColors.borderSubtle }]} />

            {/* NEW: UI Button Click Sound Effects */}
            <View style={styles.settingRow}>
              <View style={[styles.settingIconBox, { backgroundColor: themeColors.surfaceElevated }]}>
                <Ionicons name="musical-notes-outline" size={18} color={themeColors.textSecondary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[typography.bodyLg, { color: themeColors.textPrimary, fontWeight: '500' }]}>
                  Efeitos sonoros nos botões
                </Text>
                <Text style={[typography.caption, { color: themeColors.textMuted }]}>
                  Som sutil ao tocar nos botões principais
                </Text>
              </View>
              <Switch
                value={settings.uiSoundsEnabled}
                onValueChange={(val) => {
                  updateSettings({ uiSoundsEnabled: val });
                  if (val) {
                    playUiSound('click', true);
                  }
                }}
                trackColor={switchTrack}
                thumbColor={
                  settings.uiSoundsEnabled
                    ? themeColors.primaryContrast
                    : themeColors.switchThumbOff
                }
                accessibilityLabel="Efeitos sonoros nos botões"
                accessibilityHint="Reproduz um som sutil ao tocar nos botões principais"
              />
            </View>

            <View style={[styles.insetDivider, { backgroundColor: themeColors.borderSubtle }]} />

            {/* Haptics */}
            <View style={styles.settingRow}>
              <View style={[styles.settingIconBox, { backgroundColor: themeColors.surfaceElevated }]}>
                <Ionicons name="phone-portrait-outline" size={18} color={themeColors.textSecondary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[typography.bodyLg, { color: themeColors.textPrimary, fontWeight: '500' }]}>
                  Vibração tátil
                </Text>
              </View>
              <Switch
                value={settings.hapticsEnabled}
                onValueChange={(val) => updateSettings({ hapticsEnabled: val })}
                trackColor={switchTrack}
                thumbColor={
                  settings.hapticsEnabled
                    ? themeColors.primaryContrast
                    : themeColors.switchThumbOff
                }
                accessibilityLabel="Vibração tátil"
              />
            </View>

            <View style={[styles.insetDivider, { backgroundColor: themeColors.borderSubtle }]} />

            {/* Background Notifications */}
            <View style={styles.settingRow}>
              <View style={[styles.settingIconBox, { backgroundColor: themeColors.surfaceElevated }]}>
                <Ionicons name="notifications-outline" size={18} color={themeColors.textSecondary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[typography.bodyLg, { color: themeColors.textPrimary, fontWeight: '500' }]}>
                  Notificações em 2º plano
                </Text>
                <Text style={[typography.caption, { color: themeColors.textMuted }]}>
                  Aviso quando o descanso terminar com a tela bloqueada
                </Text>
              </View>
              <Switch
                value={settings.notificationsEnabled && notificationGranted}
                onValueChange={handleToggleNotifications}
                trackColor={switchTrack}
                thumbColor={
                  settings.notificationsEnabled && notificationGranted
                    ? themeColors.primaryContrast
                    : themeColors.switchThumbOff
                }
                accessibilityLabel="Notificações em segundo plano"
              />
            </View>
          </View>
        </View>

        {/* 4. SISTEMA Group (In-App Updates + Danger Zone) */}
        <View style={styles.groupBlock}>
          <Text style={[typography.kicker, styles.sectionKicker, { color: themeColors.textMuted }]}>
            Sistema
          </Text>

          <View
            style={[
              styles.card,
              cardElevation,
              {
                backgroundColor: themeColors.surface,
                borderColor: themeColors.borderSubtle,
              },
            ]}
          >
            <View style={styles.rowBetween}>
              <View style={{ flex: 1 }}>
                <Text style={[typography.titleMd, { color: themeColors.textPrimary }]}>
                  Atualizações do App
                </Text>
                <Text style={[typography.caption, { color: themeColors.textMuted }]}>
                  Download e instalação direta pelo aplicativo
                </Text>
              </View>
              <View
                style={[
                  styles.versionPill,
                  {
                    backgroundColor: availableUpdate
                      ? themeColors.primarySoft
                      : themeColors.surfaceElevated,
                  },
                ]}
              >
                <Text
                  style={[
                    typography.metricSm,
                    {
                      color: availableUpdate
                        ? themeColors.primary
                        : themeColors.textSecondary,
                    },
                  ]}
                >
                  {availableUpdate
                    ? `v${availableUpdate.latestVersion} nova`
                    : `v${currentAppVersion}`}
                </Text>
              </View>
            </View>

            {availableUpdate ? (
              <MotionPressable
                preset="primaryCta"
                sound="click"
                onPress={openUpdateModal}
                rippleColor={themeColors.primaryContrast + '2E'}
                contentStyle={[
                  styles.primaryBtn,
                  { backgroundColor: themeColors.primary },
                ]}
                accessibilityRole="button"
                accessibilityLabel={`Baixar atualização versão ${availableUpdate.latestVersion}`}
              >
                <Ionicons
                  name="download-outline"
                  size={18}
                  color={themeColors.primaryContrast}
                />
                <Text
                  style={[
                    typography.labelLg,
                    styles.uppercase,
                    { color: themeColors.primaryContrast },
                  ]}
                >
                  Baixar versão v{availableUpdate.latestVersion}
                </Text>
              </MotionPressable>
            ) : (
              <MotionPressable
                preset="primaryCta"
                sound="click"
                disabled={isCheckingUpdate}
                onPress={handleManualUpdateCheck}
                contentStyle={[
                  styles.secondaryBtn,
                  {
                    backgroundColor: themeColors.surfaceElevated,
                    borderColor: themeColors.borderSubtle,
                  },
                ]}
                accessibilityRole="button"
              >
                {isCheckingUpdate ? (
                  <ActivityIndicator size="small" color={themeColors.primary} />
                ) : (
                  <Ionicons
                    name="cloud-download-outline"
                    size={18}
                    color={themeColors.primary}
                  />
                )}
                <Text
                  style={[
                    typography.labelLg,
                    styles.uppercase,
                    { color: themeColors.textPrimary },
                  ]}
                >
                  {isCheckingUpdate ? 'Verificando...' : 'Buscar atualização'}
                </Text>
              </MotionPressable>
            )}

            {updateFeedback && (
              <Text
                accessibilityRole={updateFeedback.type === 'error' ? 'alert' : 'text'}
                style={[
                  typography.bodyMd,
                  {
                    color:
                      updateFeedback.type === 'error'
                        ? themeColors.danger
                        : themeColors.success,
                  },
                ]}
              >
                {updateFeedback.text}
              </Text>
            )}
          </View>

          <MotionPressable
            preset="card"
            sound="click"
            borderRadius={radii.lg}
            onPress={handleResetAll}
            rippleColor={themeColors.dangerSoft}
            contentStyle={[
              styles.dangerRow,
              {
                backgroundColor: themeColors.surface,
                borderColor: themeColors.borderSubtle,
              },
            ]}
            accessibilityRole="button"
          >
            <View
              style={[
                styles.settingIconBox,
                { backgroundColor: themeColors.dangerSoft },
              ]}
            >
              <Ionicons name="trash-outline" size={18} color={themeColors.danger} />
            </View>
            <Text style={[typography.bodyLg, { color: themeColors.danger, flex: 1, fontWeight: '600' }]}>
              Resetar dados locais
            </Text>
          </MotionPressable>
        </View>
      </ScrollView>

      {/* Accessible Regenerate Week Bottom Sheet when custom days exist */}
      <Modal
        visible={regenSheetVisible}
        transparent
        animationType={reduceMotionEnabled ? 'none' : 'slide'}
        onRequestClose={() => setRegenSheetVisible(false)}
        accessibilityViewIsModal={true}
      >
        <View style={[styles.sheetBackdrop, { backgroundColor: themeColors.backdrop }]}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setRegenSheetVisible(false)}
            accessible={false}
            importantForAccessibility="no"
          />
          <View
            style={[
              styles.regenSheet,
              {
                backgroundColor: themeColors.surface,
                borderColor: themeColors.borderSubtle,
                paddingBottom: Math.max(spacing.lg, insets.bottom),
              },
            ]}
          >
            <View
              style={[styles.sheetHandle, { backgroundColor: themeColors.border }]}
              accessible={false}
              importantForAccessibility="no"
            />
            <Text style={[typography.kicker, { color: themeColors.primary }]}>
              Regenerar semana
            </Text>
            <Text
              ref={regenTitleRef}
              style={[typography.titleLg, { color: themeColors.textPrimary }]}
              accessibilityRole="header"
            >
              Gerar nova semana de treinos?
            </Text>
            <Text style={[typography.bodyMd, { color: themeColors.textSecondary }]}>
              Você tem {customDaysCount}{' '}
              {customDaysCount === 1 ? 'dia personalizado' : 'dias personalizados'} na semana.
              Escolha se deseja mantê-los ou substituir toda a programação. Seus treinos salvos
              em Meus Treinos e seu histórico serão preservados.
            </Text>

            <View style={styles.sheetActions}>
              <MotionPressable
                preset="primaryCta"
                sound="click"
                borderRadius={radii.md}
                rippleColor={themeColors.primaryContrast + '2E'}
                onPress={async () => {
                  setRegenSheetVisible(false);
                  await regenerateWeek(true);
                }}
                contentStyle={[
                  styles.primaryBtn,
                  { backgroundColor: themeColors.primary },
                ]}
                accessibilityRole="button"
              >
                <Text style={[typography.labelLg, { color: themeColors.primaryContrast }]}>
                  MANTER MEUS DIAS PERSONALIZADOS
                </Text>
              </MotionPressable>

              <MotionPressable
                preset="primaryCta"
                sound="click"
                borderRadius={radii.md}
                onPress={async () => {
                  setRegenSheetVisible(false);
                  await regenerateWeek(false);
                }}
                contentStyle={[
                  styles.secondaryBtn,
                  {
                    backgroundColor: themeColors.dangerSoft,
                    borderColor: themeColors.danger,
                  },
                ]}
                accessibilityRole="button"
              >
                <Text style={[typography.labelLg, { color: themeColors.danger }]}>
                  SUBSTITUIR TODA A SEMANA
                </Text>
              </MotionPressable>

              <MotionPressable
                preset="chip"
                sound="click"
                borderRadius={radii.md}
                onPress={() => setRegenSheetVisible(false)}
                contentStyle={[
                  styles.secondaryBtn,
                  {
                    backgroundColor: themeColors.surfaceElevated,
                    borderColor: themeColors.borderSubtle,
                  },
                ]}
                accessibilityRole="button"
              >
                <Text style={[typography.labelSm, { color: themeColors.textPrimary }]}>
                  Cancelar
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
    gap: spacing.lg,
    paddingBottom: spacing.xxl,
    maxWidth: 640,
    width: '100%',
    alignSelf: 'center',
  },
  headerBlock: {
    gap: 2,
  },
  groupBlock: {
    gap: spacing.xs,
  },
  sectionKicker: {
    paddingHorizontal: spacing.xxs,
  },
  card: {
    borderRadius: radii.xl,
    borderWidth: borders.thin,
    padding: spacing.md,
    gap: spacing.sm,
  },
  settingsCard: {
    borderRadius: radii.xl,
    borderWidth: borders.thin,
    overflow: 'hidden',
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    minHeight: 58,
    gap: spacing.sm,
  },
  settingIconBox: {
    width: 34,
    height: 34,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  insetDivider: {
    height: borders.hairline,
    marginLeft: 62,
  },
  hairlineDivider: {
    height: borders.hairline,
    marginVertical: spacing.xxs,
  },
  inlineLinkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    gap: spacing.sm,
    paddingVertical: 4,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  goalBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: radii.pill,
  },
  versionPill: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  equipChip: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radii.xs,
    borderWidth: borders.thin,
  },
  btnStack: {
    gap: spacing.xs,
    marginTop: spacing.xxs,
  },
  primaryBtn: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
  },
  secondaryBtn: {
    minHeight: 48,
    borderWidth: borders.thin,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  presetChip: {
    minWidth: 56,
    minHeight: 46,
    borderWidth: borders.thin,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
  dangerRow: {
    minHeight: 56,
    borderWidth: borders.thin,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  uppercase: {
    textTransform: 'uppercase',
  },
  countBadge: {
    paddingHorizontal: spacing.xs,
    paddingVertical: 3,
    borderRadius: radii.pill,
  },
  sheetBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  regenSheet: {
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    borderTopWidth: borders.thin,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    gap: spacing.sm,
  },
  sheetHandle: {
    width: 38,
    height: 4,
    borderRadius: radii.pill,
    alignSelf: 'center',
    marginBottom: spacing.xxs,
  },
  sheetActions: {
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
});
