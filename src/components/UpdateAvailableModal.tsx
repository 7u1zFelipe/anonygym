import React, { useState } from 'react';
import {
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
import { useApp } from '../context/AppContext';
import { AppUpdateInfo } from '../services/appUpdate';
import { elevation, radii, spacing, typography } from '../theme/tokens';

interface Props {
  visible: boolean;
  update: AppUpdateInfo | null;
  onDismiss: () => void;
}

export const UpdateAvailableModal: React.FC<Props> = ({
  visible,
  update,
  onDismiss,
}) => {
  const { themeColors } = useApp();
  const [opening, setOpening] = useState(false);

  if (!update) return null;

  const handleDownload = async () => {
    if (opening) return;
    setOpening(true);
    try {
      const canOpen = await Linking.canOpenURL(update.downloadUrl);
      if (canOpen) {
        await Linking.openURL(update.downloadUrl);
        onDismiss();
      } else {
        await Linking.openURL(update.releasePageUrl);
        onDismiss();
      }
    } catch {
      Alert.alert(
        'Não foi possível abrir o download',
        'Verifique se há um navegador instalado no aparelho e tente novamente.'
      );
    } finally {
      setOpening(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onDismiss}
      accessibilityViewIsModal={true}
    >
      <View style={styles.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onDismiss}
          accessibilityLabel="Fechar aviso de atualização"
        />

        <View
          style={[
            styles.card,
            elevation.lg,
            {
              backgroundColor: themeColors.surface,
              borderColor: themeColors.border + '40',
            },
          ]}
        >
          <View style={styles.headerRow}>
            <View
              style={[
                styles.iconBadge,
                { backgroundColor: themeColors.primary + '22' },
              ]}
            >
              <Ionicons
                name="cloud-download-outline"
                size={24}
                color={themeColors.primary}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text
                style={[typography.titleMd, { color: themeColors.textPrimary }]}
                accessibilityRole="header"
              >
                Nova atualização disponível
              </Text>
              <Text
                style={[typography.labelSm, { color: themeColors.primary }]}
                accessibilityLabel={`Versão atual ${update.currentVersion} para nova versão ${update.latestVersion}`}
              >
                v{update.currentVersion} → v{update.latestVersion}
              </Text>
            </View>
          </View>

          <ScrollView
            style={[
              styles.notesBox,
              {
                backgroundColor: themeColors.surfaceElevated,
                borderColor: themeColors.border + '33',
              },
            ]}
            contentContainerStyle={styles.notesContent}
          >
            <Text style={[typography.bodyMd, { color: themeColors.textPrimary }]}>
              {update.releaseNotes ||
                'Esta atualização traz melhorias de desempenho, estabilidade e novidades para o AnonyGym.'}
            </Text>
          </ScrollView>

          <View style={styles.actions}>
            <Pressable
              onPress={handleDownload}
              disabled={opening}
              android_ripple={{ color: themeColors.primaryContrast + '29' }}
              style={({ pressed }) => [
                styles.downloadBtn,
                {
                  backgroundColor: themeColors.primary,
                  opacity: opening ? 0.65 : pressed ? 0.9 : 1,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel={`Baixar atualização versão ${update.latestVersion}`}
              accessibilityState={{ disabled: opening }}
            >
              <Ionicons
                name="download-outline"
                size={20}
                color={themeColors.primaryContrast}
              />
              <Text
                style={[
                  typography.labelLg,
                  { color: themeColors.primaryContrast },
                ]}
              >
                {opening ? 'ABRINDO DOWNLOAD...' : 'BAIXAR ATUALIZAÇÃO'}
              </Text>
            </Pressable>

            <Pressable
              onPress={onDismiss}
              style={styles.dismissBtn}
              accessibilityRole="button"
              accessibilityLabel="Adiar atualização para depois"
            >
              <Text
                style={[typography.labelSm, { color: themeColors.textSecondary }]}
              >
                Agora não
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.68)',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  card: {
    borderRadius: radii.lg,
    borderWidth: 1,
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
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notesBox: {
    maxHeight: 220,
    borderRadius: radii.md,
    borderWidth: 1,
  },
  notesContent: {
    padding: spacing.md,
  },
  actions: {
    gap: spacing.xs,
  },
  downloadBtn: {
    minHeight: 52,
    borderRadius: radii.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
  },
  dismissBtn: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
