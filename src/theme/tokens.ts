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
    background: '#090A0C',
    surface: '#111317',
    surfaceElevated: '#191C22',
    surfaceAccent: '#161E0D',

    primary: '#C8FF2E',
    primaryContrast: '#090A0C',
    primarySoft: 'rgba(200, 255, 46, 0.14)',

    textPrimary: '#F5F7F2',
    textSecondary: '#A1A8B3',
    textMuted: '#89919F',

    borderSubtle: '#232730',
    border: '#646D7D',

    success: '#2DD4BF',
    successContrast: '#041A18',
    successSoft: 'rgba(45, 212, 191, 0.15)',

    warning: '#FBBF24',
    warningSoft: 'rgba(251, 191, 36, 0.14)',

    danger: '#FB7185',
    dangerContrast: '#1C0509',
    dangerSoft: 'rgba(251, 113, 133, 0.14)',

    restDay: '#8D96A6',
    restDaySoft: 'rgba(141, 150, 166, 0.14)',

    switchThumbOff: '#F5F7F2',
    backdrop: 'rgba(4, 5, 7, 0.76)',
  },
  light: {
    background: '#F4F5F2',
    surface: '#FFFFFF',
    surfaceElevated: '#EAECE7',
    surfaceAccent: '#EBF5D1',

    primary: '#356800',
    primaryContrast: '#FFFFFF',
    primarySoft: 'rgba(53, 104, 0, 0.12)',

    textPrimary: '#101210',
    textSecondary: '#4B524A',
    textMuted: '#5D655B',

    borderSubtle: '#DCDFD7',
    border: '#687066',

    success: '#0B6E60',
    successContrast: '#FFFFFF',
    successSoft: 'rgba(11, 110, 96, 0.12)',

    warning: '#9E4D00',
    warningSoft: 'rgba(158, 77, 0, 0.12)',

    danger: '#C41D38',
    dangerContrast: '#FFFFFF',
    dangerSoft: 'rgba(196, 29, 56, 0.11)',

    restDay: '#5D655B',
    restDaySoft: 'rgba(93, 101, 91, 0.11)',

    switchThumbOff: '#FFFFFF',
    backdrop: 'rgba(16, 18, 16, 0.52)',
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
    shadowColor: '#090A0C',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
  },
  md: {
    elevation: 4,
    shadowColor: '#090A0C',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
  },
  lg: {
    elevation: 8,
    shadowColor: '#090A0C',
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
} as const;

export type MotionPreset = keyof typeof motion;
