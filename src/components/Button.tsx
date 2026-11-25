import { ActivityIndicator, Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { Icon, IconName } from '@/components/Icon';
import { useTheme } from '@/theme/useTheme';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'dark';

type Props = {
  label: string;
  onPress: () => void;
  variant?: Variant;
  disabled?: boolean;
  loading?: boolean;
  icon?: IconName;
  iconRight?: IconName;
  pill?: boolean;
  size?: 'md' | 'sm';
  style?: StyleProp<ViewStyle>;
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled,
  loading,
  icon,
  iconRight,
  pill,
  size = 'md',
  style,
}: Props) {
  const { colors, spacing, radius, typography } = useTheme();

  const background: Record<Variant, string> = {
    primary: colors.primary,
    secondary: colors.secondarySoft,
    ghost: colors.surface,
    danger: colors.danger,
    dark: colors.text,
  };
  const textColor: Record<Variant, string> = {
    primary: colors.primaryText,
    secondary: colors.secondary,
    ghost: colors.text,
    danger: '#FFFFFF',
    dark: colors.textInverse,
  };

  const isDisabled = disabled || loading;
  const height = size === 'sm' ? 36 : 48;

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.base,
        {
          height,
          backgroundColor: background[variant],
          borderRadius: pill ? radius.full : radius.md,
          paddingHorizontal: size === 'sm' ? spacing.md : spacing.lg,
          borderWidth: variant === 'ghost' ? 1 : 0,
          borderColor: colors.borderStrong,
          opacity: isDisabled ? 0.5 : 1,
          transform: [{ scale: pressed ? 0.98 : 1 }],
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={textColor[variant]} />
      ) : (
        <View style={styles.row}>
          {icon ? <Icon name={icon} size={size === 'sm' ? 16 : 20} color={textColor[variant]} /> : null}
          <Text style={[size === 'sm' ? typography.label : typography.labelLg, { color: textColor[variant], fontSize: size === 'sm' ? 13 : 15 }]}>
            {label}
          </Text>
          {iconRight ? <Icon name={iconRight} size={size === 'sm' ? 16 : 20} color={textColor[variant]} /> : null}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
