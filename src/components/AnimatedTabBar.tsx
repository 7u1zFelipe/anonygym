import React, { useEffect, useState } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { useUiFeedback } from '../context/AppContext';
import { borders, fonts, motion, radii } from '../theme/tokens';

interface TabRouteMeta {
  title: string;
  activeIcon: keyof typeof Ionicons.glyphMap;
  inactiveIcon: keyof typeof Ionicons.glyphMap;
}

const TAB_META: Record<string, TabRouteMeta> = {
  index: {
    title: 'Início',
    activeIcon: 'barbell',
    inactiveIcon: 'barbell-outline',
  },
  calendar: {
    title: 'Calendário',
    activeIcon: 'calendar',
    inactiveIcon: 'calendar-outline',
  },
  progress: {
    title: 'Evolução',
    activeIcon: 'stats-chart',
    inactiveIcon: 'stats-chart-outline',
  },
  profile: {
    title: 'Perfil',
    activeIcon: 'person',
    inactiveIcon: 'person-outline',
  },
};

const PILL_EASING = Easing.bezier(...motion.tabPill.easingBezier);

interface TabItemProps {
  routeName: string;
  title: string;
  activeIcon: keyof typeof Ionicons.glyphMap;
  inactiveIcon: keyof typeof Ionicons.glyphMap;
  isFocused: boolean;
  index: number;
  total: number;
  activeTint: string;
  inactiveTint: string;
  pillBg: string;
  rippleColor: string;
  reduceMotionEnabled: boolean;
  onPress: () => void;
  onLongPress: () => void;
}

const AnimatedTabItem = React.memo<TabItemProps>(function AnimatedTabItem({
  title,
  activeIcon,
  inactiveIcon,
  isFocused,
  index,
  total,
  activeTint,
  inactiveTint,
  pillBg,
  rippleColor,
  reduceMotionEnabled,
  onPress,
  onLongPress,
}) {
  const [pillProgress] = useState(() => new Animated.Value(isFocused ? 1 : 0));
  const [iconScale] = useState(
    () => new Animated.Value(isFocused ? 1 : motion.tabPill.initialIconScale)
  );

  useEffect(() => {
    pillProgress.stopAnimation();
    iconScale.stopAnimation();

    if (reduceMotionEnabled) {
      pillProgress.setValue(isFocused ? 1 : 0);
      iconScale.setValue(1);
      return;
    }

    if (isFocused) {
      pillProgress.setValue(0);
      iconScale.setValue(motion.tabPill.initialIconScale);
      Animated.parallel([
        Animated.timing(pillProgress, {
          toValue: 1,
          duration: motion.tabPill.duration,
          easing: PILL_EASING,
          useNativeDriver: true,
        }),
        Animated.spring(iconScale, {
          toValue: 1,
          stiffness: motion.tabPill.iconSpring.stiffness,
          damping: motion.tabPill.iconSpring.damping,
          mass: motion.tabPill.iconSpring.mass,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(pillProgress, {
          toValue: 0,
          duration: 120,
          easing: PILL_EASING,
          useNativeDriver: true,
        }),
        Animated.timing(iconScale, {
          toValue: 1,
          duration: 120,
          easing: PILL_EASING,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [isFocused, reduceMotionEnabled, pillProgress, iconScale]);

  const pillScaleX = pillProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [motion.tabPill.initialScaleX, 1],
  });

  const tintColor = isFocused ? activeTint : inactiveTint;

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      android_ripple={{ color: rippleColor, borderless: true, radius: 36 }}
      style={({ pressed }) => [styles.tabButton, pressed && styles.tabPressed]}
      accessibilityRole="tab"
      accessibilityState={{ selected: isFocused }}
      accessibilityLabel={`${title}, aba ${index + 1} de ${total}`}
    >
      <View style={styles.pillSlot}>
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            styles.pillBg,
            {
              backgroundColor: pillBg,
              opacity: pillProgress,
              transform: [{ scaleX: pillScaleX }],
            },
          ]}
        />
        <Animated.View style={{ transform: [{ scale: iconScale }] }}>
          <Ionicons
            name={isFocused ? activeIcon : inactiveIcon}
            size={22}
            color={tintColor}
          />
        </Animated.View>
      </View>

      <Text
        style={[
          styles.label,
          { color: tintColor, fontFamily: isFocused ? fonts.semibold : fonts.medium },
        ]}
        numberOfLines={1}
      >
        {title}
      </Text>
    </Pressable>
  );
});

export interface AnimatedTabBarProps {
  state: {
    index: number;
    routes: { key: string; name: string; params?: object }[];
  };
  descriptors: Record<string, { options: { title?: string } }>;
  navigation?: {
    emit: (event: { type: 'tabPress'; target: string; canPreventDefault: true } | { type: 'tabLongPress'; target: string }) => { defaultPrevented?: boolean };
    navigate: (name: string, params?: object) => void;
  };
  emitter?: {
    emit: (event: { type: 'tabPress'; target: string; canPreventDefault: true } | { type: 'tabLongPress'; target: string }) => { defaultPrevented?: boolean };
  };
  navigateToTab?: (routeKey: string) => void;
}

export const AnimatedTabBar: React.FC<AnimatedTabBarProps> = ({
  state,
  descriptors,
  navigation,
  emitter,
  navigateToTab,
}) => {
  const insets = useSafeAreaInsets();
  const { themeColors, hapticsEnabled, reduceMotionEnabled } = useUiFeedback();

  const bottomPad = Math.max(8, insets.bottom);

  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.bar,
        {
          backgroundColor: themeColors.background,
          borderTopColor: themeColors.borderSubtle,
          paddingBottom: bottomPad,
          height: 60 + bottomPad,
        },
      ]}
    >
      {state.routes.map((route, index) => {
        const isFocused = state.index === index;
        const meta = TAB_META[route.name] ?? {
          title: descriptors[route.key]?.options.title ?? route.name,
          activeIcon: 'ellipse' as const,
          inactiveIcon: 'ellipse-outline' as const,
        };
        const title = descriptors[route.key]?.options.title ?? meta.title;

        const handlePress = () => {
          const event = emitter
            ? emitter.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              })
            : navigation?.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });

          if (!isFocused && !event?.defaultPrevented) {
            if (hapticsEnabled) {
              Haptics.selectionAsync().catch(() => {});
            }
            if (navigateToTab) {
              navigateToTab(route.key);
            } else {
              navigation?.navigate(route.name, route.params);
            }
          }
        };

        const handleLongPress = () => {
          if (emitter) {
            emitter.emit({ type: 'tabLongPress', target: route.key });
          } else {
            navigation?.emit({ type: 'tabLongPress', target: route.key });
          }
        };

        return (
          <AnimatedTabItem
            key={route.key}
            routeName={route.name}
            title={title}
            activeIcon={meta.activeIcon}
            inactiveIcon={meta.inactiveIcon}
            isFocused={isFocused}
            index={index}
            total={state.routes.length}
            activeTint={themeColors.textPrimary}
            inactiveTint={themeColors.textMuted}
            pillBg={themeColors.surfaceElevated}
            rippleColor={themeColors.primarySoft}
            reduceMotionEnabled={reduceMotionEnabled}
            onPress={handlePress}
            onLongPress={handleLongPress}
          />
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    borderTopWidth: borders.thin,
    paddingTop: 8,
  },
  tabButton: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  tabPressed: {
    opacity: 0.84,
  },
  pillSlot: {
    width: 52,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillBg: {
    borderRadius: radii.md,
  },
  label: {
    fontSize: 12,
    lineHeight: 16,
  },
});
