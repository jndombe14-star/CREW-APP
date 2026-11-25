import { View } from 'react-native';
import { Icon, IconName } from '@/components/Icon';
import { useTheme } from '@/theme/useTheme';

export function IconCircle({
  name,
  size = 40,
  tone = 'pro',
}: {
  name: IconName;
  size?: number;
  tone?: 'pro' | 'collab' | 'info' | 'success' | 'neutral';
}) {
  const { colors } = useTheme();
  const bg = { pro: colors.secondarySoft, collab: colors.primarySoft, info: colors.tertiarySoft, success: colors.successSoft, neutral: colors.surfaceStrong }[tone];
  const fg = { pro: colors.secondary, collab: colors.primary, info: colors.tertiary, success: colors.success, neutral: colors.textMuted }[tone];
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={name} size={size * 0.5} color={fg} />
    </View>
  );
}
