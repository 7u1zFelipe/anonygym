import React, { useState } from 'react';
import { Alert, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { ProfileForm, ProfileFormData } from '../components/ProfileForm';
import { useApp } from '../context/AppContext';

export default function EditProfileScreen() {
  const { themeColors, profile, activeSession, updateProfileAndRegenerate } = useApp();
  const [submitting, setSubmitting] = useState(false);

  const handleSave = async (data: ProfileFormData) => {
    if (activeSession) {
      Alert.alert(
        'Treino em andamento',
        'Você tem um treino pausado hoje. Deseja manter o treino em andamento e atualizar os próximos dias, ou descartá-lo e aplicar o novo plano hoje?',
        [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: 'Manter treino de hoje',
            onPress: async () => {
              setSubmitting(true);
              try {
                await updateProfileAndRegenerate(data, false);
                router.back();
              } finally {
                setSubmitting(false);
              }
            },
          },
          {
            text: 'Descartar e atualizar tudo',
            style: 'destructive',
            onPress: async () => {
              setSubmitting(true);
              try {
                await updateProfileAndRegenerate(data, true);
                router.back();
              } finally {
                setSubmitting(false);
              }
            },
          },
        ]
      );
      return;
    }

    setSubmitting(true);
    try {
      await updateProfileAndRegenerate(data, false);
      router.back();
    } finally {
      setSubmitting(false);
    }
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
