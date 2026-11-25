import { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Badge } from '@/components/Badge';
import { Icon } from '@/components/Icon';
import { useTheme } from '@/theme/useTheme';

type Props = {
  title: string;
  description?: string;
  selected: boolean;
  onPress: () => void;
  tag?: string;
  locked?: boolean;
  /** 'radio' (single) or 'check' (multi) indicator. */
  variant?: 'radio' | 'check';
  children?: ReactNode;
};

export function OptionCard({ title, description, selected, onPress, tag, locked, variant = 'radio', children }: Props) {
  const { colors, spacing, radius, typography } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={{
        backgroundColor: selected ? colors.primarySoft : colors.surface,
        borderColor: selected ? colors.primary : colors.border,
        borderWidth: selected ? 1.5 : 1,
        borderRadius: radius.lg,
        padding: spacing.md,
        gap: spacing.xs,
        opacity: locked ? 0.75 : 1,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <View
          style={{
            width: 22,
            height: 22,
            borderRadius: variant === 'radio' ? 11 : 6,
            borderWidth: 1.5,
            borderColor: selected ? colors.primary : colors.borderStrong,
            backgroundColor: selected && variant === 'check' ? colors.primary : 'transparent',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {selected ? variant === 'check' ? <Icon name="checkmark" size={14} color="#FFF" /> : <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary }} /> : null}
        </View>
        <Text style={[typography.bodyStrong, { color: colors.text, flex: 1 }]}>{title}</Text>
        {locked ? <Icon name="lock-closed" size={16} color={colors.danger} /> : null}
        {tag ? <Badge label={tag} tone={locked ? 'danger' : 'pro'} /> : null}
      </View>
      {description ? <Text style={[typography.body, { color: colors.textMuted, marginLeft: 30 }]}>{description}</Text> : null}
      {children ? <View style={{ marginLeft: 30 }}>{children}</View> : null}
    </Pressable>
  );
}
