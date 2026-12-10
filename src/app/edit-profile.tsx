import React, { useState } from 'react';
import { Alert, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { ProfileForm, ProfileFormData } from '../components/ProfileForm';
import { useApp } from '../context/AppContext';
import { hasCustomWeekAssignments } from '../services/customWorkouts';
import { toLocalDateKey } from '../services/dateUtils';

export default function EditProfileScreen() {
  const {
    themeColors,
    profile,
    weeklyPlan,
    activeSession,
    updateProfileAndRegenerate,
  } = useApp();
  const [submitting, setSubmitting] = useState(false);

  const runUpdate = async (
    data: ProfileFormData,
    discardInProgress: boolean,
    preserveCustomDays: boolean
  ) => {
    setSubmitting(true);
    try {
      await updateProfileAndRegenerate(data, discardInProgress, preserveCustomDays);
      router.back();
    } finally {
      setSubmitting(false);
    }
  };

  const handleSave = async (data: ProfileFormData) => {
    const hasCustomDays = hasCustomWeekAssignments(weeklyPlan);
    const hasActiveToday = activeSession?.dateKey === toLocalDateKey();

    if (hasActiveToday) {
      Alert.alert(
        'Treino em andamento',
        hasCustomDays
          ? 'Você tem um treino pausado hoje e dias personalizados na semana. Deseja manter o treino de hoje e seus dias personalizados, ou descartar tudo e gerar uma nova semana padrão?'
          : 'Você tem um treino pausado hoje. Deseja manter o treino em andamento e atualizar os próximos dias, ou descartá-lo e aplicar o novo plano hoje?',
        [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: 'Manter treino de hoje',
            onPress: () => runUpdate(data, false, hasCustomDays),
          },
          {
            text: 'Descartar e atualizar',
            style: 'destructive',
            onPress: () => runUpdate(data, true, false),
          },
        ]
      );
      return;
    }

    if (hasCustomDays) {
      Alert.alert(
        'Manter dias personalizados?',
        'Você personalizou dias na sua semana. Deseja manter seus dias personalizados e atualizar apenas os treinos do app, ou substituir toda a semana?',
        [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: 'Manter personalizados',
            onPress: () => runUpdate(data, false, true),
          },
          {
            text: 'Substituir semana',
            style: 'destructive',
            onPress: () => runUpdate(data, false, false),
          },
        ]
      );
      return;
    }

    await runUpdate(data, false, false);
  };

  return (
    <SafeAreaView
      edges={['bottom']}
      style={[styles.safe, { backgroundColor: themeColors.background }]}
    >
      <ProfileForm
        initialValues={profile ?? undefined}
        submitLabel="SALVAR E REGENERAR SEMANA"
        onSubmit={handleSave}
        isSubmitting={submitting}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
});
