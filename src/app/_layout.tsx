import React from 'react';
import { View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider, useUiFeedback } from '../context/AppContext';

const RootNavigator = () => {
  const { theme, themeColors } = useUiFeedback();

  return (
    <View style={{ flex: 1, backgroundColor: themeColors.background }}>
      <StatusBar style={theme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: themeColors.background },
          headerTintColor: themeColors.textPrimary,
          headerTitleStyle: { fontWeight: '800' },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: themeColors.background },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen
          name="onboarding"
          options={{
            title: 'Configuração Inicial',
            headerShown: false,
            gestureEnabled: false,
          }}
        />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="workout"
          options={{
            title: 'Execução do Treino',
            headerShown: false,
            gestureEnabled: false,
          }}
        />
        <Stack.Screen
          name="summary"
          options={{
            title: 'Treino Concluído',
            headerShown: false,
            gestureEnabled: false,
          }}
        />
        <Stack.Screen
          name="library"
          options={{
            title: 'Biblioteca de Exercícios',
          }}
        />
        <Stack.Screen
          name="my-workouts"
          options={{
            title: 'Treinos e Semana',
          }}
        />
        <Stack.Screen
          name="workout-editor"
          options={{
            title: 'Criar Treino',
          }}
        />
        <Stack.Screen
          name="edit-profile"
          options={{
            title: 'Editar Perfil e Treino',
          }}
        />
      </Stack>
    </View>
  );
};

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <RootNavigator />
      </AppProvider>
    </SafeAreaProvider>
  );
}
