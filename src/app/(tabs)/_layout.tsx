import React, { useCallback, useMemo } from 'react';
import { Easing, View } from 'react-native';
import { Redirect, Tabs } from 'expo-router';
import { AnimatedTabBar, AnimatedTabBarProps } from '../../components/AnimatedTabBar';
import { UpdateAvailableModal } from '../../components/UpdateAvailableModal';
import { useApp, useUiFeedback } from '../../context/AppContext';
import { motion } from '../../theme/tokens';

const TAB_TRANSITION_EASING = Easing.bezier(...motion.tabTransition.easingBezier);

const TAB_TRANSITION_SPEC = {
  animation: 'timing' as const,
  config: {
    duration: motion.tabTransition.duration,
    easing: TAB_TRANSITION_EASING,
  },
};

const tabSceneStyleInterpolator = ({
  current,
}: {
  current: { progress: { interpolate: (config: { inputRange: number[]; outputRange: number[]; extrapolate?: 'clamp' }) => unknown } };
}) => ({
  sceneStyle: {
    opacity: current.progress.interpolate({
      inputRange: [...motion.tabTransition.opacityInputRange],
      outputRange: [...motion.tabTransition.opacityOutputRange],
      extrapolate: 'clamp',
    }),
    transform: [
      {
        translateX: current.progress.interpolate({
          inputRange: [-1, 0, 1],
          outputRange: [
            -motion.tabTransition.shiftDistance,
            0,
            motion.tabTransition.shiftDistance,
          ],
          extrapolate: 'clamp',
        }),
      },
    ],
  },
});

const INDEX_OPTIONS = { title: 'Início' };
const CALENDAR_OPTIONS = { title: 'Calendário' };
const PROGRESS_OPTIONS = { title: 'Evolução' };
const PROFILE_OPTIONS = { title: 'Perfil' };

const UpdateModalHost = React.memo(function UpdateModalHost() {
  const { availableUpdate, updateModalVisible, dismissUpdateModal } = useApp();
  return (
    <UpdateAvailableModal
      visible={updateModalVisible}
      update={availableUpdate}
      onDismiss={dismissUpdateModal}
    />
  );
});

const TabsNavigator = React.memo(function TabsNavigator() {
  const { themeColors, reduceMotionEnabled } = useUiFeedback();

  const renderTabBar = useCallback(
    (props: AnimatedTabBarProps) => <AnimatedTabBar {...props} />,
    []
  );

  const screenOptions = useMemo(() => {
    const base = {
      headerShown: false,
      lazy: false,
      sceneStyle: { backgroundColor: themeColors.background },
    };

    if (reduceMotionEnabled) {
      return {
        ...base,
        animation: 'none' as const,
        transitionSpec: undefined,
        sceneStyleInterpolator: undefined,
      };
    }

    return {
      ...base,
      transitionSpec: TAB_TRANSITION_SPEC,
      sceneStyleInterpolator: tabSceneStyleInterpolator,
    };
  }, [themeColors.background, reduceMotionEnabled]);

  return (
    <View style={{ flex: 1, backgroundColor: themeColors.background }}>
      <Tabs
        detachInactiveScreens={false}
        tabBar={renderTabBar as never}
        screenOptions={screenOptions as never}
      >
        <Tabs.Screen name="index" options={INDEX_OPTIONS} />
        <Tabs.Screen name="calendar" options={CALENDAR_OPTIONS} />
        <Tabs.Screen name="progress" options={PROGRESS_OPTIONS} />
        <Tabs.Screen name="profile" options={PROFILE_OPTIONS} />
      </Tabs>
    </View>
  );
});

export default function TabsLayout() {
  const { isHydrated, profile } = useApp();
  const { themeColors } = useUiFeedback();

  if (!isHydrated) {
    return <View style={{ flex: 1, backgroundColor: themeColors.background }} />;
  }

  if (!profile?.onboardingCompleted) {
    return <Redirect href="/onboarding" />;
  }

  return (
    <>
      <TabsNavigator />
      <UpdateModalHost />
    </>
  );
}
