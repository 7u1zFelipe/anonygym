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
  dark: {
    background: '#090C11',
    surface: '#11161F',
    surfaceElevated: '#181F2B',
    surfaceAccent: '#0E192B',

    primary: '#5CA2FF',
    primaryContrast: '#070B12',
    primarySoft: 'rgba(92, 162, 255, 0.14)',

    textPrimary: '#F2F6FC',
    textSecondary: '#A4B0C2',
    textMuted: '#8B98AD',

    borderSubtle: '#222B3B',
    border: '#67748A',

    success: '#34D399',
    successContrast: '#041C13',
    successSoft: 'rgba(52, 211, 153, 0.15)',

    warning: '#FBBF24',
    warningSoft: 'rgba(251, 191, 36, 0.14)',

    danger: '#FB7185',
    dangerContrast: '#1F050A',
    dangerSoft: 'rgba(251, 113, 133, 0.14)',

    restDay: '#94A3B8',
    restDaySoft: 'rgba(148, 163, 184, 0.14)',

    switchThumbOff: '#F2F6FC',
    backdrop: 'rgba(4, 6, 10, 0.78)',
  },
  light: {
    background: '#F3F6FA',
    surface: '#FFFFFF',
    surfaceElevated: '#E7EDF5',
    surfaceAccent: '#E4EFFD',

    primary: '#1652B2',
    primaryContrast: '#FFFFFF',
    primarySoft: 'rgba(22, 82, 178, 0.11)',

    textPrimary: '#0E1420',
    textSecondary: '#475366',
    textMuted: '#596578',

    borderSubtle: '#D4DCE8',
    border: '#667387',

    success: '#0B6642',
    successContrast: '#FFFFFF',
    successSoft: 'rgba(11, 102, 66, 0.11)',

    warning: '#8F4300',
    warningSoft: 'rgba(143, 67, 0, 0.11)',

    danger: '#B81834',
    dangerContrast: '#FFFFFF',
    dangerSoft: 'rgba(184, 24, 52, 0.10)',

    restDay: '#536073',
    restDaySoft: 'rgba(83, 96, 115, 0.11)',

    switchThumbOff: '#FFFFFF',
    backdrop: 'rgba(9, 12, 17, 0.54)',
  },
} as const;

export const typography = {
  timerDisplay: {
    fontSize: 52,
    lineHeight: 58,
    fontWeight: '800' as const,
    letterSpacing: -1.8,
    fontVariant: ['tabular-nums'] as ('tabular-nums')[],
  },
  metricLg: {
    fontSize: 32,
    lineHeight: 36,
    fontWeight: '800' as const,
    letterSpacing: -1.0,
    fontVariant: ['tabular-nums'] as ('tabular-nums')[],
  },
  metricMd: {
    fontSize: 18,
    lineHeight: 22,
    fontWeight: '700' as const,
    letterSpacing: -0.3,
    fontVariant: ['tabular-nums'] as ('tabular-nums')[],
  },
  metricSm: {
    fontSize: 13,
    lineHeight: 17,
    fontWeight: '700' as const,
    letterSpacing: 0.2,
    fontVariant: ['tabular-nums'] as ('tabular-nums')[],
  },
  displayLg: {
    fontSize: 30,
    lineHeight: 35,
    fontWeight: '800' as const,
    letterSpacing: -0.9,
  },
  displaySm: {
    fontSize: 26,
    lineHeight: 31,
    fontWeight: '800' as const,
    letterSpacing: -0.7,
  },
  titleLg: {
    fontSize: 21,
    lineHeight: 26,
    fontWeight: '800' as const,
    letterSpacing: -0.45,
  },
  titleMd: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '700' as const,
    letterSpacing: -0.25,
  },
  bodyLg: {
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '400' as const,
    letterSpacing: 0,
  },
  bodyMd: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '400' as const,
    letterSpacing: 0.05,
  },
  labelLg: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '800' as const,
    letterSpacing: 0.8,
  },
  labelSm: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700' as const,
    letterSpacing: 0.4,
  },
  kicker: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700' as const,
    letterSpacing: 1.5,
    textTransform: 'uppercase' as const,
  },
  caption: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '500' as const,
    letterSpacing: 0.2,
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
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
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
    shadowColor: '#090C11',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
  },
  md: {
    elevation: 4,
    shadowColor: '#090C11',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
  },
  lg: {
    elevation: 8,
    shadowColor: '#090C11',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.16,
    shadowRadius: 18,
  },
} as const;

export const motion = {
  primaryCta: {
    pressedScale: 0.965,
    pressedOpacity: 0.92,
    pressIn: { stiffness: 420, damping: 28, mass: 0.7 },
    pressOut: { stiffness: 340, damping: 18, mass: 0.8 },
  },
  iconAction: {
    pressedScale: 0.91,
    pressedOpacity: 0.88,
    pressIn: { stiffness: 500, damping: 26, mass: 0.6 },
    pressOut: { stiffness: 380, damping: 16, mass: 0.65 },
  },
  setRow: {
    pressedScale: 0.98,
    pressedOpacity: 0.94,
    pressIn: { stiffness: 460, damping: 30, mass: 0.7 },
    pressOut: { stiffness: 360, damping: 20, mass: 0.75 },
  },
  chip: {
    pressedScale: 0.94,
    pressedOpacity: 0.9,
    pressIn: { stiffness: 480, damping: 28, mass: 0.65 },
    pressOut: { stiffness: 360, damping: 18, mass: 0.7 },
  },
  card: {
    pressedScale: 0.985,
    pressedOpacity: 0.95,
    pressIn: { stiffness: 420, damping: 30, mass: 0.75 },
    pressOut: { stiffness: 320, damping: 22, mass: 0.8 },
  },
  tabTransition: {
    duration: 185,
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
    iconSpring: { stiffness: 460, damping: 28, mass: 0.7 },
  },
} as const;

export type MotionPreset = 'primaryCta' | 'iconAction' | 'setRow' | 'chip' | 'card';
