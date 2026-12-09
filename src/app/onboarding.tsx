import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { ProfileForm, ProfileFormData } from '../components/ProfileForm';
import { useApp } from '../context/AppContext';
import { spacing, typography } from '../theme/tokens';

export default function OnboardingScreen() {
  const { themeColors, completeOnboarding, requestNotifications } = useApp();
  const [submitting, setSubmitting] = useState(false);

  const handleComplete = async (data: ProfileFormData) => {
    setSubmitting(true);
    try {
      await completeOnboarding(data);
      // Ask notification permission non-blockingly for background rest timer alerts
      await requestNotifications();
      router.replace('/(tabs)');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: themeColors.background }]}>
      <View style={styles.header}>
        <Text style={[typography.labelSm, { color: themeColors.primary }]}>ANONYGYM</Text>
        <Text
          style={[typography.displaySm, { color: themeColors.textPrimary }]}
          accessibilityRole="header"
        >
          Monte seu plano semanal
        </Text>
        <Text style={[typography.bodyMd, { color: themeColors.textSecondary }]}>
          Seus dados ficam salvos apenas no seu aparelho para gerar treinos sob medida de segunda a
          sábado.
        </Text>
      </View>

      <ProfileForm
        submitLabel="GERAR MINHA SEMANA DE TREINOS"
        onSubmit={handleComplete}
        isSubmitting={submitting}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  header: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: spacing.xs,
    gap: spacing.xxs,
  },
});
