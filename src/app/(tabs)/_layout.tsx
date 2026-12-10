import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { UpdateAvailableModal } from '../../components/UpdateAvailableModal';
import { useApp } from '../../context/AppContext';
import { borders, radii } from '../../theme/tokens';

const TabIconPill: React.FC<{
  focused: boolean;
  activeName: keyof typeof Ionicons.glyphMap;
  inactiveName: keyof typeof Ionicons.glyphMap;
  color: string;
  size: number;
  pillBg: string;
}> = ({ focused, activeName, inactiveName, color, size, pillBg }) => (
  <View
    style={[
      styles.pill,
      { backgroundColor: focused ? pillBg : 'transparent' },
    ]}
  >
    <Ionicons name={focused ? activeName : inactiveName} size={size} color={color} />
  </View>
);

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const { themeColors, availableUpdate, updateModalVisible, dismissUpdateModal } = useApp();

  const bottomPad = Math.max(8, insets.bottom);

  return (
    <>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: themeColors.primary,
          tabBarInactiveTintColor: themeColors.textMuted,
          tabBarStyle: {
            backgroundColor: themeColors.surface,
            borderTopWidth: borders.thin,
            borderTopColor: themeColors.borderSubtle,
            height: 60 + bottomPad,
            paddingTop: 6,
            paddingBottom: bottomPad,
          },
          tabBarLabelStyle: {
            fontSize: 11,
            fontWeight: '700',
            letterSpacing: 0.3,
            marginTop: 2,
          },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: 'Início',
            tabBarIcon: ({ focused, color, size }) => (
              <TabIconPill
                focused={focused}
                activeName="barbell"
                inactiveName="barbell-outline"
                color={color as string}
                size={size - 2}
                pillBg={themeColors.primarySoft}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="calendar"
          options={{
            title: 'Calendário',
            tabBarIcon: ({ focused, color, size }) => (
              <TabIconPill
                focused={focused}
                activeName="calendar"
                inactiveName="calendar-outline"
                color={color as string}
                size={size - 2}
                pillBg={themeColors.primarySoft}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="progress"
          options={{
            title: 'Evolução',
            tabBarIcon: ({ focused, color, size }) => (
              <TabIconPill
                focused={focused}
                activeName="stats-chart"
                inactiveName="stats-chart-outline"
                color={color as string}
                size={size - 2}
                pillBg={themeColors.primarySoft}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="profile"
          options={{
            title: 'Perfil',
            tabBarIcon: ({ focused, color, size }) => (
              <TabIconPill
                focused={focused}
                activeName="person"
                inactiveName="person-outline"
                color={color as string}
                size={size - 2}
                pillBg={themeColors.primarySoft}
              />
            ),
          }}
        />
      </Tabs>
      <UpdateAvailableModal
        visible={updateModalVisible}
        update={availableUpdate}
        onDismiss={dismissUpdateModal}
      />
    </>
  );
}

const styles = StyleSheet.create({
  pill: {
    width: 52,
    height: 30,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
