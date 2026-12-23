import React from 'react';
import { View } from 'react-native';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider, useUiFeedback } from '../context/AppContext';
import { fontAssets, fonts } from '../theme/tokens';

const RootNavigator = () => {
  const { theme, themeColors } = useUiFeedback();

  return (
    <View style={{ flex: 1, backgroundColor: themeColors.background }}>
      <StatusBar style={theme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: themeColors.background },
          headerTintColor: themeColors.textPrimary,
          headerTitleStyle: { fontFamily: fonts.semibold, fontSize: 18 },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: themeColors.background },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen
          name="onboarding"
          options={{
            title: 'Configuração inicial',
            headerShown: false,
            gestureEnabled: false,
          }}
        />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="workout"
          options={{
            title: 'Execução do treino',
            headerShown: false,
            gestureEnabled: false,
          }}
        />
        <Stack.Screen
          name="summary"
          options={{
            title: 'Treino concluído',
            headerShown: false,
            gestureEnabled: false,
          }}
        />
        <Stack.Screen
          name="library"
          options={{
            title: 'Biblioteca de exercícios',
          }}
        />
        <Stack.Screen
          name="my-workouts"
          options={{
            title: 'Treinos e semana',
          }}
        />
        <Stack.Screen
          name="workout-editor"
          options={{
            title: 'Criar treino',
          }}
        />
        <Stack.Screen
          name="edit-profile"
          options={{
            title: 'Editar perfil',
          }}
        />
      </Stack>
    </View>
  );
};

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(fontAssets);
  // If a font fails to load the app still opens, with the system typeface.
  if (!fontsLoaded && !fontError) return null;

  return (
    <SafeAreaProvider>
      <AppProvider>
        <RootNavigator />
      </AppProvider>
    </SafeAreaProvider>
  );
}
