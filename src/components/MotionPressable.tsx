import React, { useState } from 'react';
import {
  Animated,
  Pressable,
  PressableProps,
  StyleProp,
  StyleSheet,
  ViewStyle,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { UiSoundKind, useUiFeedback } from '../context/AppContext';
import { motion, MotionPreset, radii } from '../theme/tokens';

interface MotionPressableProps extends Omit<PressableProps, 'style'> {
  preset?: MotionPreset;
  sound?: UiSoundKind | 'none';
  haptic?: 'light' | 'selection' | 'none';
  rippleColor?: string;
  borderRadius?: number;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

export const MotionPressable: React.FC<MotionPressableProps> = ({
  preset = 'primaryCta',
  sound = 'none',
  haptic = 'light',
  rippleColor,
  borderRadius = radii.md,
  disabled,
  style,
  contentStyle,
  onPress,
  onPressIn,
  onPressOut,
  accessibilityState,
  children,
  ...rest
}) => {
  const { hapticsEnabled, themeColors, reduceMotionEnabled, playUiSound } = useUiFeedback();
  const [scaleAnim] = useState(() => new Animated.Value(1));
  const [pressed, setPressed] = useState(false);

  const cfg = motion[preset];
  const isDisabled = Boolean(disabled);

  const handlePressIn: PressableProps['onPressIn'] = (event) => {
    if (isDisabled) return;
    setPressed(true);

    if (!reduceMotionEnabled) {
      scaleAnim.stopAnimation();
      Animated.spring(scaleAnim, {
        toValue: cfg.pressedScale,
        stiffness: cfg.pressIn.stiffness,
        damping: cfg.pressIn.damping,
        mass: cfg.pressIn.mass,
        useNativeDriver: true,
      }).start();
    }

    if (haptic !== 'none' && hapticsEnabled) {
      if (haptic === 'selection') {
        Haptics.selectionAsync().catch(() => {});
      } else {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      }
    }

    onPressIn?.(event);
  };

  const handlePressOut: PressableProps['onPressOut'] = (event) => {
    setPressed(false);
    if (!reduceMotionEnabled) {
      scaleAnim.stopAnimation();
      Animated.spring(scaleAnim, {
        toValue: 1,
        stiffness: cfg.pressOut.stiffness,
        damping: cfg.pressOut.damping,
        mass: cfg.pressOut.mass,
        useNativeDriver: true,
      }).start();
    }
    onPressOut?.(event);
  };

  const handlePress: PressableProps['onPress'] = (event) => {
    if (isDisabled) return;
    if (sound !== 'none') {
      playUiSound(sound);
    }
    onPress?.(event);
  };

  const resolvedRipple = rippleColor ?? themeColors.primarySoft;

  return (
    <Animated.View
      style={[
        {
          transform: [{ scale: reduceMotionEnabled ? 1 : scaleAnim }],
          opacity: isDisabled ? 0.42 : pressed ? cfg.pressedOpacity : 1,
        },
        style,
      ]}
    >
      <Pressable
        {...rest}
        disabled={isDisabled}
        android_ripple={
          isDisabled ? undefined : { color: resolvedRipple, borderless: false }
        }
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        onPress={handlePress}
        accessibilityState={{
          ...accessibilityState,
          disabled: isDisabled || accessibilityState?.disabled,
        }}
        style={[
          styles.inner,
          { borderRadius, overflow: 'hidden' },
          contentStyle,
        ]}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  inner: {
    width: '100%',
  },
});
