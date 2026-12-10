import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useUiFeedback } from '../context/AppContext';
import {
  ActiveApkDownload,
  ApkDownloadProgress,
  findCachedApk,
  launchAndroidApkInstaller,
  startApkDownload,
  supportsInAppApkInstall,
} from '../services/apkInstaller';
import {
  AppUpdateInfo,
  formatDownloadProgressText,
} from '../services/appUpdate';
import { borders, elevation, radii, spacing, typography } from '../theme/tokens';
import { MotionPressable } from './MotionPressable';

type ModalPhase = 'available' | 'downloading' | 'installing' | 'error';

interface Props {
  visible: boolean;
  update: AppUpdateInfo | null;
  onDismiss: () => void;
}

interface InnerProps {
  visible: boolean;
  update: AppUpdateInfo;
  onDismiss: () => void;
}

export const UpdateAvailableModal: React.FC<Props> = ({
  visible,
  update,
  onDismiss,
}) => {
  if (!update) return null;
  return (
    <UpdateAvailableModalInner
      key={update.latestVersion}
      visible={visible}
      update={update}
      onDismiss={onDismiss}
    />
  );
};

const UpdateAvailableModalInner: React.FC<InnerProps> = ({
  visible,
  update,
  onDismiss,
}) => {
  const { themeColors, reduceMotionEnabled } = useUiFeedback();
  const [phase, setPhase] = useState<ModalPhase>('available');
  const [progress, setProgress] = useState<ApkDownloadProgress>({
    written: 0,
    expected: 0,
    ratio: 0,
    percent: 0,
  });
  const [cachedApkUri, setCachedApkUri] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [launchingInstaller, setLaunchingInstaller] = useState(false);

  const activeDownloadRef = useRef<ActiveApkDownload | null>(null);
  const lastMilestoneRef = useRef<number>(0);
  const lastAnnounceTsRef = useRef<number>(0);

  const canDownloadInApp = Boolean(
    update.isDirectApk && supportsInAppApkInstall()
  );

  // Check if APK for this version is already cached when modal opens
  useEffect(() => {
    if (!visible) return;
    let active = true;

    if (canDownloadInApp && phase === 'available') {
      findCachedApk(update.latestVersion).then((uri) => {
        if (!active) return;
        if (uri) {
          setCachedApkUri(uri);
          setPhase('installing');
        }
      });
    }

    return () => {
      active = false;
    };
  }, [visible, update.latestVersion, canDownloadInApp, phase]);

  const openInBrowser = useCallback(async () => {
    if (!update) return;
    try {
      const canOpen = await Linking.canOpenURL(update.downloadUrl);
      await Linking.openURL(canOpen ? update.downloadUrl : update.releasePageUrl);
      onDismiss();
    } catch {
      setErrorMessage(
        'Não foi possível abrir o navegador. Verifique os aplicativos instalados e tente novamente.'
      );
      setPhase('error');
    }
  }, [update, onDismiss]);

  const triggerInstaller = useCallback(
    async (uri: string) => {
      if (launchingInstaller) return;
      setLaunchingInstaller(true);
      try {
        const result = await launchAndroidApkInstaller(uri);
        if (result === 'missing-file') {
          setCachedApkUri(null);
          setErrorMessage(
            'O arquivo baixado foi removido pelo sistema. Toque em tentar novamente para baixar outra vez.'
          );
          setPhase('error');
        } else if (result === 'error') {
          setErrorMessage(
            'Não foi possível abrir o instalador automaticamente. Ative "Permitir desta fonte" nas configurações do Android ou abra no navegador.'
          );
          setPhase('error');
        }
      } finally {
        setLaunchingInstaller(false);
      }
    },
    [launchingInstaller]
  );

  const handleStartDownload = useCallback(async () => {
    if (!update) return;
    if (!canDownloadInApp) {
      await openInBrowser();
      return;
    }
    if (activeDownloadRef.current) return;

    setErrorMessage('');
    setProgress({ written: 0, expected: 0, ratio: 0, percent: 0 });
    setPhase('downloading');
    lastMilestoneRef.current = 0;
    lastAnnounceTsRef.current = Date.now();
    AccessibilityInfo.announceForAccessibility(
      'Iniciando download da atualização.'
    );

    const task = startApkDownload(
      update.downloadUrl,
      update.latestVersion,
      (nextProgress) => {
        setProgress(nextProgress);

        // TalkBack milestone announcements only at 25%, 50%, 75% (never every 1%)
        if (nextProgress.percent !== null) {
          const milestone =
            nextProgress.percent >= 75
              ? 75
              : nextProgress.percent >= 50
              ? 50
              : nextProgress.percent >= 25
              ? 25
              : 0;
          const now = Date.now();
          if (
            milestone > lastMilestoneRef.current &&
            now - lastAnnounceTsRef.current >= 4000
          ) {
            lastMilestoneRef.current = milestone;
            lastAnnounceTsRef.current = now;
            AccessibilityInfo.announceForAccessibility(
              `Download em ${milestone} por cento.`
            );
          }
        }
      }
    );

    activeDownloadRef.current = task;

    try {
      const outcome = await task.promise;
      activeDownloadRef.current = null;

      if (outcome.status === 'cancelled') {
        setPhase('available');
        AccessibilityInfo.announceForAccessibility('Download cancelado.');
        return;
      }

      setCachedApkUri(outcome.uri);
      setPhase('installing');
      AccessibilityInfo.announceForAccessibility(
        'Download concluído. Abrindo o instalador.'
      );
      await triggerInstaller(outcome.uri);
    } catch (err) {
      activeDownloadRef.current = null;
      const rawMsg = err instanceof Error ? err.message : '';
      const lower = rawMsg.toLowerCase();
      if (lower.includes('space') || lower.includes('enospc') || lower.includes('storage')) {
        setErrorMessage(
          'Espaço insuficiente no aparelho. Libere espaço e tente novamente.'
        );
      } else if (
        lower.includes('network') ||
        lower.includes('timeout') ||
        lower.includes('connect')
      ) {
        setErrorMessage(
          'Sem conexão com a internet. Verifique sua rede e tente novamente.'
        );
      } else {
        setErrorMessage(
          rawMsg ||
            'Não foi possível concluir o download. Tente novamente ou abra no navegador.'
        );
      }
      setPhase('error');
    }
  }, [update, canDownloadInApp, openInBrowser, triggerInstaller]);

  const handleRequestCancelDownload = useCallback(() => {
    Alert.alert(
      'Cancelar download da atualização?',
      'O progresso atual será descartado e você poderá baixar novamente depois.',
      [
        { text: 'Continuar baixando', style: 'cancel' },
        {
          text: 'Cancelar download',
          style: 'destructive',
          onPress: async () => {
            await activeDownloadRef.current?.cancel();
            activeDownloadRef.current = null;
            setPhase('available');
          },
        },
      ]
    );
  }, []);

  const handleCloseAttempt = useCallback(() => {
    if (phase === 'downloading') {
      handleRequestCancelDownload();
      return;
    }
    onDismiss();
  }, [phase, handleRequestCancelDownload, onDismiss]);

  const isDownloading = phase === 'downloading';
  const isInstalling = phase === 'installing';
  const isError = phase === 'error';
  const isIndeterminate = isDownloading && progress.percent === null;
  const barWidthPct =
    progress.ratio !== null ? Math.round(progress.ratio * 100) : 35;

  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduceMotionEnabled ? 'none' : 'fade'}
      onRequestClose={handleCloseAttempt}
      accessibilityViewIsModal={true}
    >
      <View style={[styles.backdrop, { backgroundColor: themeColors.backdrop }]}>
        <Pressable
          style={StyleSheet.absoluteFill}
          disabled={isDownloading}
          onPress={isDownloading ? undefined : onDismiss}
          accessibilityLabel={
            isDownloading ? undefined : 'Fechar aviso de atualização'
          }
        />

        <View
          style={[
            styles.card,
            elevation.lg,
            {
              backgroundColor: themeColors.surface,
              borderColor: themeColors.borderSubtle,
            },
          ]}
        >
          {/* Top accent line */}
          <View
            style={[
              styles.accentTop,
              {
                backgroundColor: isError
                  ? themeColors.danger
                  : isInstalling
                  ? themeColors.success
                  : themeColors.primary,
              },
            ]}
          />

          <View style={styles.cardBody}>
            {/* Header */}
            <View style={styles.headerRow}>
              <View
                style={[
                  styles.iconBadge,
                  {
                    backgroundColor: isError
                      ? themeColors.dangerSoft
                      : isInstalling
                      ? themeColors.successSoft
                      : themeColors.primarySoft,
                  },
                ]}
              >
                <Ionicons
                  name={
                    isError
                      ? 'alert-circle-outline'
                      : isInstalling
                      ? 'checkmark-circle-outline'
                      : 'cloud-download-outline'
                  }
                  size={24}
                  color={
                    isError
                      ? themeColors.danger
                      : isInstalling
                      ? themeColors.success
                      : themeColors.primary
                  }
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text
                  style={[typography.kicker, { color: themeColors.primary }]}
                  accessibilityLabel={`Versão atual ${update.currentVersion} para nova versão ${update.latestVersion}`}
                >
                  v{update.currentVersion} → v{update.latestVersion}
                </Text>
                <Text
                  style={[typography.titleLg, { color: themeColors.textPrimary }]}
                  accessibilityRole="header"
                >
                  {isDownloading
                    ? 'Baixando atualização'
                    : isInstalling
                    ? 'Pronto para instalar'
                    : isError
                    ? 'Falha na atualização'
                    : 'Nova atualização'}
                </Text>
              </View>
            </View>

            {/* STATE: AVAILABLE */}
            {phase === 'available' && (
              <>
                <ScrollView
                  style={[
                    styles.notesBox,
                    {
                      backgroundColor: themeColors.surfaceElevated,
                      borderColor: themeColors.borderSubtle,
                    },
                  ]}
                  contentContainerStyle={styles.notesContent}
                >
                  <Text style={[typography.bodyMd, { color: themeColors.textPrimary }]}>
                    {update.releaseNotes ||
                      'Esta atualização traz melhorias de desempenho, novo visual e correções para o AnonyGym.'}
                  </Text>
                </ScrollView>

                <View style={styles.actions}>
                  <MotionPressable
                    preset="primaryCta"
                    sound="click"
                    onPress={handleStartDownload}
                    rippleColor={themeColors.primaryContrast + '2E'}
                    contentStyle={[
                      styles.primaryBtn,
                      { backgroundColor: themeColors.primary },
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={
                      canDownloadInApp
                        ? `Baixar atualização versão ${update.latestVersion} pelo aplicativo`
                        : `Abrir download da versão ${update.latestVersion} no navegador`
                    }
                  >
                    <Ionicons
                      name="download-outline"
                      size={20}
                      color={themeColors.primaryContrast}
                    />
                    <Text
                      style={[
                        typography.labelLg,
                        styles.uppercaseLabel,
                        { color: themeColors.primaryContrast },
                      ]}
                    >
                      {canDownloadInApp
                        ? 'Baixar atualização'
                        : 'Abrir no navegador'}
                    </Text>
                  </MotionPressable>

                  <MotionPressable
                    preset="chip"
                    onPress={onDismiss}
                    contentStyle={styles.dismissBtn}
                    accessibilityRole="button"
                    accessibilityLabel="Adiar atualização para depois"
                  >
                    <Text
                      style={[
                        typography.labelSm,
                        { color: themeColors.textSecondary },
                      ]}
                    >
                      Agora não
                    </Text>
                  </MotionPressable>
                </View>
              </>
            )}

            {/* STATE: DOWNLOADING */}
            {isDownloading && (
              <View style={styles.progressSection}>
                <View style={styles.progressHeader}>
                  <Text
                    style={[
                      typography.metricLg,
                      { color: themeColors.primary },
                    ]}
                  >
                    {progress.percent !== null ? `${progress.percent}%` : '...'}
                  </Text>
                  <Text
                    style={[
                      typography.metricSm,
                      { color: themeColors.textSecondary },
                    ]}
                  >
                    {formatDownloadProgressText(
                      progress.written,
                      progress.expected
                    )}
                  </Text>
                </View>

                {/* Accessible progressbar — no liveRegion to avoid TalkBack flood */}
                <View
                  style={[
                    styles.progressTrack,
                    {
                      backgroundColor: themeColors.surfaceElevated,
                      borderColor: themeColors.borderSubtle,
                    },
                  ]}
                  accessible={true}
                  accessibilityRole="progressbar"
                  accessibilityLabel={
                    isIndeterminate
                      ? 'Baixando atualização, progresso indisponível'
                      : 'Progresso do download da atualização'
                  }
                  accessibilityValue={
                    progress.percent !== null
                      ? { min: 0, max: 100, now: progress.percent }
                      : undefined
                  }
                >
                  <View
                    style={[
                      styles.progressFill,
                      {
                        width: `${barWidthPct}%`,
                        backgroundColor: themeColors.primary,
                      },
                    ]}
                  />
                </View>

                <Text
                  style={[
                    typography.caption,
                    { color: themeColors.textMuted, textAlign: 'center' },
                  ]}
                >
                  Mantenha o aplicativo aberto até concluir. O instalador abrirá
                  automaticamente.
                </Text>

                <MotionPressable
                  preset="chip"
                  onPress={handleRequestCancelDownload}
                  contentStyle={[
                    styles.secondaryBtn,
                    {
                      backgroundColor: themeColors.surfaceElevated,
                      borderColor: themeColors.border,
                    },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="Cancelar download da atualização"
                >
                  <Text
                    style={[
                      typography.labelSm,
                      { color: themeColors.textPrimary },
                    ]}
                  >
                    Cancelar download
                  </Text>
                </MotionPressable>
              </View>
            )}

            {/* STATE: INSTALLING */}
            {isInstalling && (
              <View style={styles.progressSection}>
                <View
                  style={[
                    styles.infoBanner,
                    {
                      backgroundColor: themeColors.surfaceElevated,
                      borderColor: themeColors.borderSubtle,
                    },
                  ]}
                >
                  <Text
                    style={[typography.bodyMd, { color: themeColors.textPrimary }]}
                  >
                    Download concluído! Se o Android pedir permissão, ative{' '}
                    <Text style={{ fontWeight: '700' }}>
                      &quot;Permitir desta fonte&quot;
                    </Text>{' '}
                    para o AnonyGym e volte para tocar no botão abaixo.
                  </Text>
                </View>

                <MotionPressable
                  preset="primaryCta"
                  sound="click"
                  disabled={launchingInstaller}
                  onPress={() => cachedApkUri && triggerInstaller(cachedApkUri)}
                  rippleColor={themeColors.successContrast + '2E'}
                  contentStyle={[
                    styles.primaryBtn,
                    { backgroundColor: themeColors.success },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="Abrir instalador da atualização"
                >
                  {launchingInstaller ? (
                    <ActivityIndicator
                      size="small"
                      color={themeColors.successContrast}
                    />
                  ) : (
                    <Ionicons
                      name="open-outline"
                      size={20}
                      color={themeColors.successContrast}
                    />
                  )}
                  <Text
                    style={[
                      typography.labelLg,
                      styles.uppercaseLabel,
                      { color: themeColors.successContrast },
                    ]}
                  >
                    Abrir instalador
                  </Text>
                </MotionPressable>

                <View style={styles.dualRow}>
                  <MotionPressable
                    preset="chip"
                    style={{ flex: 1 }}
                    onPress={onDismiss}
                    contentStyle={[
                      styles.secondaryBtn,
                      {
                        backgroundColor: themeColors.surfaceElevated,
                        borderColor: themeColors.borderSubtle,
                      },
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel="Fechar e instalar atualização depois"
                  >
                    <Text
                      style={[
                        typography.labelSm,
                        { color: themeColors.textSecondary },
                      ]}
                    >
                      Instalar depois
                    </Text>
                  </MotionPressable>

                  <MotionPressable
                    preset="chip"
                    style={{ flex: 1 }}
                    onPress={openInBrowser}
                    contentStyle={[
                      styles.secondaryBtn,
                      {
                        backgroundColor: themeColors.surfaceElevated,
                        borderColor: themeColors.borderSubtle,
                      },
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel="Abrir download da atualização no navegador"
                    accessibilityHint="Abre fora do aplicativo"
                  >
                    <Text
                      style={[
                        typography.labelSm,
                        { color: themeColors.primary },
                      ]}
                    >
                      Abrir no navegador
                    </Text>
                  </MotionPressable>
                </View>
              </View>
            )}

            {/* STATE: ERROR */}
            {isError && (
              <View style={styles.progressSection}>
                <View
                  style={[
                    styles.infoBanner,
                    {
                      backgroundColor: themeColors.dangerSoft,
                      borderColor: themeColors.danger,
                    },
                  ]}
                  accessibilityRole="alert"
                  accessibilityLiveRegion="assertive"
                >
                  <Text
                    style={[typography.bodyMd, { color: themeColors.textPrimary }]}
                  >
                    {errorMessage}
                  </Text>
                </View>

                <MotionPressable
                  preset="primaryCta"
                  sound="click"
                  onPress={handleStartDownload}
                  rippleColor={themeColors.primaryContrast + '2E'}
                  contentStyle={[
                    styles.primaryBtn,
                    { backgroundColor: themeColors.primary },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="Tentar baixar a atualização novamente"
                >
                  <Ionicons
                    name="refresh"
                    size={18}
                    color={themeColors.primaryContrast}
                  />
                  <Text
                    style={[
                      typography.labelLg,
                      styles.uppercaseLabel,
                      { color: themeColors.primaryContrast },
                    ]}
                  >
                    Tentar novamente
                  </Text>
                </MotionPressable>

                <View style={styles.dualRow}>
                  <MotionPressable
                    preset="chip"
                    style={{ flex: 1 }}
                    onPress={openInBrowser}
                    contentStyle={[
                      styles.secondaryBtn,
                      {
                        backgroundColor: themeColors.surfaceElevated,
                        borderColor: themeColors.border,
                      },
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel="Abrir download da atualização no navegador"
                    accessibilityHint="Abre fora do aplicativo"
                  >
                    <Text
                      style={[
                        typography.labelSm,
                        { color: themeColors.primary },
                      ]}
                    >
                      Abrir no navegador
                    </Text>
                  </MotionPressable>

                  <MotionPressable
                    preset="chip"
                    style={{ flex: 1 }}
                    onPress={onDismiss}
                    contentStyle={[
                      styles.secondaryBtn,
                      {
                        backgroundColor: themeColors.surfaceElevated,
                        borderColor: themeColors.borderSubtle,
                      },
                    ]}
                    accessibilityRole="button"
                  >
                    <Text
                      style={[
                        typography.labelSm,
                        { color: themeColors.textSecondary },
                      ]}
                    >
                      Fechar
                    </Text>
                  </MotionPressable>
                </View>
              </View>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.lg,
  },
  card: {
    borderRadius: radii.xl,
    borderWidth: borders.thin,
    overflow: 'hidden',
  },
  accentTop: {
    height: borders.accentBar,
    width: '100%',
  },
  cardBody: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  iconBadge: {
    width: 46,
    height: 46,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notesBox: {
    maxHeight: 200,
    borderRadius: radii.md,
    borderWidth: borders.thin,
  },
  notesContent: {
    padding: spacing.md,
  },
  actions: {
    gap: spacing.xs,
  },
  progressSection: {
    gap: spacing.md,
  },
  progressHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  progressTrack: {
    height: 10,
    borderRadius: radii.pill,
    borderWidth: borders.thin,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: radii.pill,
  },
  infoBanner: {
    borderRadius: radii.md,
    borderWidth: borders.thin,
    padding: spacing.md,
  },
  primaryBtn: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
  },
  secondaryBtn: {
    minHeight: 48,
    borderWidth: borders.thin,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
  dualRow: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  dismissBtn: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  uppercaseLabel: {
    textTransform: 'uppercase',
  },
});
