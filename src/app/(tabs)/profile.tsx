import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useApp } from '../../context/AppContext';
import { radii, spacing, typography } from '../../theme/tokens';

const REST_PRESETS = [30, 45, 60, 90, 120];

const GOAL_LABELS: Record<string, string> = {
  ganhar_massa: 'Ganhar massa muscular',
  emagrecer: 'Emagrecer',
  condicionamento: 'Melhorar condicionamento',
  manter_forma: 'Manter a forma',
};

const LEVEL_LABELS: Record<string, string> = {
  iniciante: 'Iniciante',
  intermediario: 'Intermediário',
  avancado: 'Avançado',
};

export default function ProfileScreen() {
  const {
    themeColors,
    profile,
    settings,
    activeSession,
    notificationGranted,
    currentAppVersion,
    availableUpdate,
    isCheckingUpdate,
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
    if (activeSession) {
      Alert.alert(
        'Treino em andamento',
        'Conclua ou descarte o treino pausado de hoje antes de regenerar toda a semana.'
      );
      return;
    }
    Alert.alert(
      'Gerar nova semana de treinos?',
      'Os treinos futuros desta semana serão substituídos. Seu histórico de treinos concluídos será preservado.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Regenerar semana',
          onPress: () => regenerateWeek(),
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
          Perfil e Configurações
        </Text>

        {/* User Profile Summary */}
        {profile && (
          <View style={[styles.card, { backgroundColor: themeColors.surface }]}>
            <Text style={[typography.titleMd, { color: themeColors.textPrimary }]}>
              Seu Plano Atual
            </Text>
            <Text style={[typography.bodyMd, { color: themeColors.textSecondary }]}>
              Objetivo: {GOAL_LABELS[profile.goal] ?? profile.goal}
            </Text>
            <Text style={[typography.bodyMd, { color: themeColors.textSecondary }]}>
              Nível: {LEVEL_LABELS[profile.level] ?? profile.level} • {profile.timePerWorkoutMin} min/treino
            </Text>
            <Text style={[typography.bodyMd, { color: themeColors.textSecondary }]}>
              {profile.age} anos • {profile.weightKg} kg • {profile.heightCm} cm
            </Text>
            <Text style={[typography.bodyMd, { color: themeColors.textSecondary }]}>
              Equipamentos: {profile.equipments.join(', ')}
            </Text>

            <View style={styles.btnStack}>
              <Pressable
                onPress={() => router.push('/edit-profile')}
                style={[styles.primaryBtn, { backgroundColor: themeColors.primary }]}
                accessibilityRole="button"
              >
                <Text style={[typography.labelLg, { color: themeColors.primaryContrast }]}>
                  EDITAR PERFIL E PREFERÊNCIAS
                </Text>
              </Pressable>

              <Pressable
                onPress={handleRegenerateWeek}
                style={[
                  styles.secondaryBtn,
                  {
                    backgroundColor: themeColors.surfaceElevated,
                    borderColor: themeColors.border,
                  },
                ]}
                accessibilityRole="button"
              >
                <Ionicons name="refresh" size={18} color={themeColors.textPrimary} />
                <Text style={[typography.labelLg, { color: themeColors.textPrimary }]}>
                  REGENERAR SEMANA
                </Text>
              </Pressable>
            </View>
          </View>
        )}

        {/* Default Rest Duration */}
        <View style={[styles.card, { backgroundColor: themeColors.surface }]}>
          <Text style={[typography.titleMd, { color: themeColors.textPrimary }]}>
            Tempo padrão de descanso
          </Text>
          <View style={styles.presetRow}>
            {REST_PRESETS.map((sec) => {
              const active = settings.defaultRestSec === sec;
              return (
                <Pressable
                  key={sec}
                  onPress={() => updateSettings({ defaultRestSec: sec })}
                  style={[
                    styles.presetChip,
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
                    {sec}s
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Preferences Toggles */}
        <View style={[styles.card, { backgroundColor: themeColors.surface }]}>
          <Text style={[typography.titleMd, { color: themeColors.textPrimary }]}>
            Preferências do App
          </Text>

          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={[typography.bodyLg, { color: themeColors.textPrimary }]}>
                Tema escuro
              </Text>
              <Text style={[typography.caption, { color: themeColors.textSecondary }]}>
                Alternar entre tema escuro e claro
              </Text>
            </View>
            <Switch
              value={settings.theme === 'dark'}
              onValueChange={(val) => updateSettings({ theme: val ? 'dark' : 'light' })}
              trackColor={{ false: themeColors.border, true: themeColors.primary }}
              accessibilityLabel="Ativar tema escuro"
            />
          </View>

          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={[typography.bodyLg, { color: themeColors.textPrimary }]}>
                Som de alerta no descanso
              </Text>
            </View>
            <Switch
              value={settings.soundEnabled}
              onValueChange={(val) => updateSettings({ soundEnabled: val })}
              trackColor={{ false: themeColors.border, true: themeColors.primary }}
              accessibilityLabel="Ativar som de alerta ao finalizar descanso"
            />
          </View>

          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={[typography.bodyLg, { color: themeColors.textPrimary }]}>
                Vibração tátil
              </Text>
            </View>
            <Switch
              value={settings.hapticsEnabled}
              onValueChange={(val) => updateSettings({ hapticsEnabled: val })}
              trackColor={{ false: themeColors.border, true: themeColors.primary }}
              accessibilityLabel="Ativar vibração tátil"
            />
          </View>

          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={[typography.bodyLg, { color: themeColors.textPrimary }]}>
                Notificações em 2º plano
              </Text>
              <Text style={[typography.caption, { color: themeColors.textSecondary }]}>
                Aviso quando o descanso terminar com a tela bloqueada
              </Text>
            </View>
            <Switch
              value={settings.notificationsEnabled && notificationGranted}
              onValueChange={handleToggleNotifications}
              trackColor={{ false: themeColors.border, true: themeColors.primary }}
              accessibilityLabel="Ativar notificações em segundo plano"
            />
          </View>
        </View>

        {/* App Updates Card */}
        <View style={[styles.card, { backgroundColor: themeColors.surface }]}>
          <View style={styles.updateHeaderRow}>
            <View style={{ flex: 1 }}>
              <Text style={[typography.titleMd, { color: themeColors.textPrimary }]}>
                Atualizações do App
              </Text>
              <Text style={[typography.caption, { color: themeColors.textSecondary }]}>
                Versão instalada: v{currentAppVersion}
              </Text>
            </View>
            {availableUpdate && (
              <View
                style={[
                  styles.updateBadge,
                  { backgroundColor: themeColors.primary + '24' },
                ]}
              >
                <Text style={[typography.caption, { color: themeColors.primary }]}>
                  v{availableUpdate.latestVersion} disponível
                </Text>
              </View>
            )}
          </View>

          {availableUpdate ? (
            <Pressable
              onPress={openUpdateModal}
              style={[styles.primaryBtn, { backgroundColor: themeColors.primary }]}
              accessibilityRole="button"
              accessibilityLabel={`Ver e baixar atualização versão ${availableUpdate.latestVersion}`}
            >
              <Text style={[typography.labelLg, { color: themeColors.primaryContrast }]}>
                BAIXAR NOVA VERSÃO (v{availableUpdate.latestVersion})
              </Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={handleManualUpdateCheck}
              disabled={isCheckingUpdate}
              style={[
                styles.secondaryBtn,
                {
                  backgroundColor: themeColors.surfaceElevated,
                  borderColor: themeColors.border,
                  opacity: isCheckingUpdate ? 0.65 : 1,
                },
              ]}
              accessibilityRole="button"
              accessibilityState={{ disabled: isCheckingUpdate }}
            >
              {isCheckingUpdate ? (
                <ActivityIndicator size="small" color={themeColors.primary} />
              ) : (
                <Ionicons name="cloud-download-outline" size={18} color={themeColors.primary} />
              )}
              <Text style={[typography.labelLg, { color: themeColors.textPrimary }]}>
                {isCheckingUpdate ? 'VERIFICANDO...' : 'VERIFICAR ATUALIZAÇÕES'}
              </Text>
            </Pressable>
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

        {/* Library & Reset */}
        <Pressable
          onPress={() => router.push('/library')}
          style={[styles.rowBtn, { backgroundColor: themeColors.surface }]}
          accessibilityRole="button"
        >
          <Ionicons name="book-outline" size={20} color={themeColors.primary} />
          <Text style={[typography.bodyLg, { color: themeColors.textPrimary, flex: 1 }]}>
            Biblioteca de Exercícios
          </Text>
          <Ionicons name="chevron-forward" size={20} color={themeColors.textSecondary} />
        </Pressable>

        <Pressable
          onPress={handleResetAll}
          style={[
            styles.rowBtn,
            {
              backgroundColor: themeColors.surface,
              borderColor: themeColors.danger + '40',
              borderWidth: 1,
            },
          ]}
          accessibilityRole="button"
        >
          <Ionicons name="trash-outline" size={20} color={themeColors.danger} />
          <Text style={[typography.bodyLg, { color: themeColors.danger, flex: 1 }]}>
            Resetar dados locais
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
  card: {
    borderRadius: radii.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  btnStack: {
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  primaryBtn: {
    minHeight: 50,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  secondaryBtn: {
    minHeight: 48,
    borderRadius: radii.md,
    borderWidth: 1,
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
    minHeight: 48,
    borderRadius: radii.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
    gap: spacing.sm,
  },
  rowBtn: {
    minHeight: 54,
    borderRadius: radii.lg,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  updateHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  updateBadge: {
    paddingHorizontal: spacing.xs,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
});
