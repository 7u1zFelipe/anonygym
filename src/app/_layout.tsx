import React from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider, useApp } from '../context/AppContext';

const RootNavigator = () => {
  const { settings, themeColors } = useApp();

  return (
    <>
      <StatusBar style={settings.theme === 'dark' ? 'light' : 'dark'} />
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
          name="edit-profile"
          options={{
            title: 'Editar Perfil e Treino',
          }}
        />
      </Stack>
    </>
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
