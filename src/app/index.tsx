import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Redirect } from 'expo-router';
import { useApp } from '../context/AppContext';
import { spacing, typography } from '../theme/tokens';

export default function IndexGate() {
  const { isHydrated, profile, themeColors } = useApp();

  if (!isHydrated) {
    return (
      <View style={[styles.container, { backgroundColor: themeColors.background }]}>
        <ActivityIndicator size="large" color={themeColors.textSecondary} />
        <Text style={[typography.bodyMd, { color: themeColors.textSecondary, marginTop: spacing.md }]}>
          Carregando AnonyGym...
        </Text>
      </View>
    );
  }

  if (!profile?.onboardingCompleted) {
    return <Redirect href="/onboarding" />;
  }

  return <Redirect href="/(tabs)" />;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
