import { StyleSheet } from 'react-native';
import { ThemeMode } from '../types';

export interface ColorTokens {
  background: string;
  surface: string;
  surfaceElevated: string;
  surfaceAccent: string;

  primary: string;
  primaryContrast: string;
  primarySoft: string;

  textPrimary: string;
  textSecondary: string;
  textMuted: string;

  borderSubtle: string;
  border: string;

  success: string;
  successContrast: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerContrast: string;
  dangerSoft: string;
  restDay: string;
  restDaySoft: string;

  switchThumbOff: string;
  backdrop: string;
}

export const colors: Record<ThemeMode, ColorTokens> = {
  // Graphite and chalk. Blue comes from the AnonyGym mark and only marks action and effort.
  dark: {
    background: '#121213',
    surface: '#1A1A1C',
    surfaceElevated: '#242427',
    surfaceAccent: '#1F1F22',

    primary: '#5B9BFF',
    primaryContrast: '#0B1220',
    primarySoft: 'rgba(91, 155, 255, 0.14)',

    textPrimary: '#EFEDE8',
    textSecondary: '#ABA9A4',
    textMuted: '#93918C',

    borderSubtle: 'rgba(239, 237, 232, 0.09)',
    border: '#77757A',

    success: '#5BC492',
    successContrast: '#07170F',
    successSoft: 'rgba(91, 196, 146, 0.13)',

    warning: '#E3AE55',
    warningSoft: 'rgba(227, 174, 85, 0.13)',

    danger: '#F07F78',
    dangerContrast: '#1F0705',
    dangerSoft: 'rgba(240, 127, 120, 0.13)',

    restDay: '#93918C',
    restDaySoft: 'rgba(239, 237, 232, 0.07)',

    switchThumbOff: '#EFEDE8',
    backdrop: 'rgba(0, 0, 0, 0.66)',
  },
  light: {
    background: '#F5F4F1',
    surface: '#FFFFFF',
    surfaceElevated: '#EDECE8',
    surfaceAccent: '#F0EFEB',

    primary: '#1B5BCB',
    primaryContrast: '#FFFFFF',
    primarySoft: 'rgba(27, 91, 203, 0.10)',

    textPrimary: '#1A1A1B',
    textSecondary: '#54534F',
    textMuted: '#65635F',

    borderSubtle: 'rgba(26, 26, 27, 0.10)',
    border: '#7B7974',

    success: '#1B6B47',
    successContrast: '#FFFFFF',
    successSoft: 'rgba(27, 107, 71, 0.10)',

    warning: '#87500A',
    warningSoft: 'rgba(135, 80, 10, 0.10)',

    danger: '#B3322B',
    dangerContrast: '#FFFFFF',
    dangerSoft: 'rgba(179, 50, 43, 0.09)',

    restDay: '#65635F',
    restDaySoft: 'rgba(26, 26, 27, 0.06)',

    switchThumbOff: '#FFFFFF',
    backdrop: 'rgba(18, 18, 19, 0.5)',
  },
} as const;

/**
 * Each weight is its own font file, so set `fontFamily` and never `fontWeight`
 * (Android would fake the bold on top of the real one).
 */
export const fonts = {
  regular: 'Barlow-Regular',
  medium: 'Barlow-Medium',
  semibold: 'Barlow-SemiBold',
  figure: 'BarlowCondensed-Medium',
  display: 'BarlowCondensed-SemiBold',
} as const;

export const fontAssets = {
  [fonts.regular]: require('../../assets/fonts/Barlow_400Regular.ttf'),
  [fonts.medium]: require('../../assets/fonts/Barlow_500Medium.ttf'),
  [fonts.semibold]: require('../../assets/fonts/Barlow_600SemiBold.ttf'),
  [fonts.figure]: require('../../assets/fonts/BarlowCondensed_500Medium.ttf'),
  [fonts.display]: require('../../assets/fonts/BarlowCondensed_600SemiBold.ttf'),
};

export const typography = {
  timerDisplay: {
    fontFamily: fonts.figure,
    fontSize: 72,
    lineHeight: 76,
    letterSpacing: -1,
    fontVariant: ['tabular-nums'] as ('tabular-nums')[],
  },
  metricLg: {
    fontFamily: fonts.figure,
    fontSize: 40,
    lineHeight: 44,
    letterSpacing: 0,
    fontVariant: ['tabular-nums'] as ('tabular-nums')[],
  },
  metricMd: {
    fontFamily: fonts.medium,
    fontSize: 20,
    lineHeight: 24,
    letterSpacing: 0,
    fontVariant: ['tabular-nums'] as ('tabular-nums')[],
  },
  metricSm: {
    fontFamily: fonts.medium,
    fontSize: 14,
    lineHeight: 20,
    letterSpacing: 0,
    fontVariant: ['tabular-nums'] as ('tabular-nums')[],
  },
  displayLg: {
    fontFamily: fonts.display,
    fontSize: 36,
    lineHeight: 40,
    letterSpacing: 0,
  },
  displaySm: {
    fontFamily: fonts.display,
    fontSize: 32,
    lineHeight: 36,
    letterSpacing: 0,
  },
  titleLg: {
    fontFamily: fonts.display,
    fontSize: 24,
    lineHeight: 28,
    letterSpacing: 0,
  },
  titleMd: {
    fontFamily: fonts.medium,
    fontSize: 17,
    lineHeight: 24,
    letterSpacing: 0,
  },
  bodyLg: {
    fontFamily: fonts.regular,
    fontSize: 16,
    lineHeight: 24,
    letterSpacing: 0,
  },
  bodyMd: {
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 20,
    letterSpacing: 0,
  },
  labelLg: {
    fontFamily: fonts.semibold,
    fontSize: 16,
    lineHeight: 20,
    letterSpacing: 0,
  },
  labelSm: {
    fontFamily: fonts.medium,
    fontSize: 14,
    lineHeight: 20,
    letterSpacing: 0,
  },
  kicker: {
    fontFamily: fonts.medium,
    fontSize: 14,
    lineHeight: 20,
    letterSpacing: 0,
  },
  caption: {
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 16,
    letterSpacing: 0,
  },
} as const;

export const spacing = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
  xxxl: 40,
} as const;

export const radii = {
  xs: 6,
  sm: 8,
  md: 10,
  lg: 14,
  xl: 16,
  pill: 999,
} as const;

export const borders = {
  hairline: StyleSheet.hairlineWidth,
  thin: 1,
  focus: 1.5,
  accentBar: 3,
} as const;

export const elevation = {
  none: {
    elevation: 0,
    shadowColor: 'transparent',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0,
    shadowRadius: 0,
  },
  sm: {
    elevation: 1,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
  },
  md: {
    elevation: 4,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
  },
  lg: {
    elevation: 8,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.16,
    shadowRadius: 18,
  },
} as const;

/** One curve for everything that enters or changes; presses use springs that settle without overshoot. */
export const motion = {
  ease: [0.22, 1, 0.36, 1] as const,
  duration: { feedback: 160, change: 260, enter: 420, draw: 900 },
  stagger: 50,
  riseDistance: 10,
  primaryCta: {
    pressedScale: 0.975,
    pressedOpacity: 0.92,
    pressIn: { stiffness: 420, damping: 36, mass: 0.7 },
    pressOut: { stiffness: 300, damping: 32, mass: 0.8 },
  },
  iconAction: {
    pressedScale: 0.94,
    pressedOpacity: 0.88,
    pressIn: { stiffness: 480, damping: 36, mass: 0.6 },
    pressOut: { stiffness: 320, damping: 30, mass: 0.65 },
  },
  setRow: {
    pressedScale: 0.985,
    pressedOpacity: 0.94,
    pressIn: { stiffness: 440, damping: 36, mass: 0.7 },
    pressOut: { stiffness: 300, damping: 31, mass: 0.75 },
  },
  chip: {
    pressedScale: 0.965,
    pressedOpacity: 0.9,
    pressIn: { stiffness: 460, damping: 36, mass: 0.65 },
    pressOut: { stiffness: 310, damping: 30, mass: 0.7 },
  },
  card: {
    pressedScale: 0.988,
    pressedOpacity: 0.95,
    pressIn: { stiffness: 420, damping: 36, mass: 0.75 },
    pressOut: { stiffness: 290, damping: 32, mass: 0.8 },
  },
  tabTransition: {
    duration: 220,
    shiftDistance: 12,
    easingBezier: [0.22, 1, 0.36, 1] as const,
    opacityInputRange: [-1, -0.5, 0, 0.5, 1] as const,
    opacityOutputRange: [0, 0.65, 1, 0.65, 0] as const,
  },
  tabPill: {
    duration: 180,
    easingBezier: [0.22, 1, 0.36, 1] as const,
    initialScaleX: 0.62,
    initialIconScale: 0.88,
    iconSpring: { stiffness: 380, damping: 33, mass: 0.7 },
  },
} as const;

export type MotionPreset = 'primaryCta' | 'iconAction' | 'setRow' | 'chip' | 'card';
