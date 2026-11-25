import { StyleSheet, Text, View } from 'react-native';
import { Icon, IconName } from '@/components/Icon';
import { useTheme } from '@/theme/useTheme';

type Tone = 'pro' | 'collab' | 'neutral' | 'success' | 'danger' | 'warning' | 'info';

export function Badge({ label, tone = 'neutral', icon }: { label: string; tone?: Tone; icon?: IconName }) {
  const { colors, spacing, radius, typography } = useTheme();

  const backgrounds: Record<Tone, string> = {
    pro: colors.secondarySoft,
    collab: colors.primarySoft,
    neutral: colors.surfaceStrong,
    success: colors.successSoft,
    danger: colors.dangerSoft,
    warning: colors.warningSoft,
    info: colors.tertiarySoft,
  };
  const textColors: Record<Tone, string> = {
    pro: colors.secondary,
    collab: colors.primary,
    neutral: colors.textMuted,
    success: colors.success,
    danger: colors.danger,
    warning: colors.warning,
    info: colors.tertiary,
  };

  return (
    <View
      style={[
        styles.base,
        {
          backgroundColor: backgrounds[tone],
          borderRadius: radius.full,
          paddingVertical: 4,
          paddingHorizontal: spacing.sm,
        },
      ]}
    >
      {icon ? <Icon name={icon} size={12} color={textColors[tone]} /> : null}
      <Text style={[typography.label, { color: textColors[tone] }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  base: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4 },
});
