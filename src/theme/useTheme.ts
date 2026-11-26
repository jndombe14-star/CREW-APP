import { useColorScheme } from 'react-native';
import { colors, fonts, radius, shadows, spacing, st, typography } from '@/theme/tokens';

export function useTheme() {
  const scheme = useColorScheme();
  const palette = scheme === 'dark' ? colors.dark : colors.light;
  return { colors: palette, spacing, radius, typography, fonts, shadows, st, scheme: scheme ?? 'light' };
}
