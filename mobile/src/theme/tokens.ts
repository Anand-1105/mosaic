import { Platform } from 'react-native';

export const Spacing = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
  xxxl: 64,
} as const;

export const Radii = {
  xs: 8,
  sm: 12,
  md: 16,
  lg: 24,
  xl: 32,
  pill: 999,
} as const;

export const Typography = {
  fontFamily: {
    display: Platform.select({
      ios: 'Georgia',
      android: 'serif',
      default: 'Georgia',
    }),
    sans: Platform.select({
      ios: 'System',
      android: 'sans-serif',
      default: 'System',
    }),
    sansMedium: Platform.select({
      ios: 'System',
      android: 'sans-serif-medium',
      default: 'System',
    }),
  },
  sizes: {
    hero: 38,
    h1: 30,
    h2: 24,
    h3: 20,
    title: 17,
    body: 15,
    caption: 13,
    micro: 11,
  },
  lineHeights: {
    hero: 44,
    h1: 36,
    h2: 30,
    h3: 26,
    title: 23,
    body: 22,
    caption: 18,
    micro: 15,
  },
} as const;

export const Shadows = {
  subtle: {
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  card: {
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 4,
  },
  floating: {
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.14,
    shadowRadius: 24,
    elevation: 8,
  },
} as const;

export const Motion = {
  springGentle: {
    damping: 18,
    stiffness: 150,
    mass: 1,
  },
  springSnappy: {
    damping: 20,
    stiffness: 260,
    mass: 0.9,
  },
  liquidTransitionMs: 1400,
  textRevealMs: 450,
  buttonPressScale: 0.97,
} as const;
