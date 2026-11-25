// Design tokens taken from the Stitch export (DESIGN.md + Tailwind config): coral/red
// primary, indigo secondary, sky tertiary, Plus Jakarta Sans. Existing semantic names
// (pro, collab, surfaceAlt...) are kept so older screens keep working:
//   pro    -> indigo (crew roles / tags)      collab -> coral (active collaboration)
export const colors = {
  light: {
    background: '#FAF8FF',
    surface: '#FFFFFF',
    surfaceAlt: '#F2F3FF',
    surfaceStrong: '#EAEDFF',
    border: '#E2E7FF',
    borderStrong: '#CBD5E1',
    text: '#131B2E',
    textMuted: '#5C403A',
    textSubtle: '#94A3B8',
    textInverse: '#FFFFFF',
    primary: '#B61B00',
    primaryText: '#FFFFFF',
    primaryContainer: '#DB3417',
    primarySoft: '#FFDAD3',
    pro: '#4648D4',
    proSoft: '#E1E0FF',
    collab: '#B61B00',
    collabSoft: '#FFDAD3',
    secondary: '#4648D4',
    secondarySoft: '#E1E0FF',
    tertiary: '#00628D',
    tertiarySoft: '#C9E6FF',
    success: '#059669',
    successSoft: '#D1FAE5',
    danger: '#BA1A1A',
    dangerSoft: '#FFDAD6',
    warning: '#B45309',
    warningSoft: '#FEF3C7',
    available: '#10B981',
    unavailable: '#E8963B',
    ring: '#FFC629',
    overlay: 'rgba(15, 23, 42, 0.28)',
  },
  dark: {
    background: '#0F1424',
    surface: '#171D33',
    surfaceAlt: '#1E2540',
    surfaceStrong: '#262E4D',
    border: '#2C3454',
    borderStrong: '#3D4670',
    text: '#EEF0FF',
    textMuted: '#B8ADA9',
    textSubtle: '#7F89A8',
    textInverse: '#0F1424',
    primary: '#FF5A3D',
    primaryText: '#FFFFFF',
    primaryContainer: '#DB3417',
    primarySoft: '#4A1A12',
    pro: '#C0C1FF',
    proSoft: '#2A2C5C',
    collab: '#FFB4A5',
    collabSoft: '#4A1A12',
    secondary: '#C0C1FF',
    secondarySoft: '#2A2C5C',
    tertiary: '#89CEFF',
    tertiarySoft: '#0B3B52',
    success: '#34D399',
    successSoft: '#0B3B2E',
    danger: '#FF8A80',
    dangerSoft: '#4A1B1B',
    warning: '#F5B454',
    warningSoft: '#4A3510',
    available: '#34D399',
    unavailable: '#F0A85C',
    ring: '#FFC629',
    overlay: 'rgba(0, 0, 0, 0.5)',
  },
} as const;

export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  huge: 48,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  full: 999,
} as const;

// Plus Jakarta Sans needs one font family per weight in React Native.
export const fonts = {
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  extrabold: 'PlusJakartaSans_800ExtraBold',
} as const;

export const typography = {
  display: { fontFamily: fonts.extrabold, fontSize: 32, lineHeight: 40, letterSpacing: -0.8 },
  headline: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 36, letterSpacing: -0.56 },
  title: { fontFamily: fonts.bold, fontSize: 22, lineHeight: 28, letterSpacing: -0.33 },
  subtitle: { fontFamily: fonts.semibold, fontSize: 18, lineHeight: 24, letterSpacing: -0.18 },
  bodyLg: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 24 },
  body: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  bodyStrong: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20 },
  caption: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16 },
  label: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 16, letterSpacing: 0.24 },
  labelLg: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 18, letterSpacing: 0.14 },
  micro: { fontFamily: fonts.bold, fontSize: 10, lineHeight: 12, letterSpacing: 0.4 },
};

// Warm slate shadows from the design system (levels 1 and 2).
export const shadows = {
  card: {
    shadowColor: '#0F172A',
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  floating: {
    shadowColor: '#0F172A',
    shadowOpacity: 0.1,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
} as const;

export type ThemeColors = { [K in keyof (typeof colors)['light']]: string };
