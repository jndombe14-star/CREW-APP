import { ReactNode, useState } from 'react';
import { StyleSheet, Text, TextInput, TextInputProps, View } from 'react-native';
import { Icon, IconName } from '@/components/Icon';
import { useTheme } from '@/theme/useTheme';

type Props = TextInputProps & {
  label?: string;
  error?: string;
  hint?: string;
  icon?: IconName;
  right?: ReactNode;
};

export function Input({ label, error, hint, icon, right, style, onFocus, onBlur, multiline, ...props }: Props) {
  const { colors, spacing, radius, typography } = useTheme();
  const [focused, setFocused] = useState(false);

  const borderColor = error ? colors.danger : focused ? colors.primary : colors.borderStrong;

  return (
    <View style={{ gap: spacing.xs }}>
      {label ? <Text style={[typography.labelLg, { color: colors.text }]}>{label}</Text> : null}
      <View
        style={[
          styles.field,
          {
            borderColor,
            borderRadius: radius.md,
            backgroundColor: colors.surface,
            minHeight: multiline ? 110 : 48,
            paddingHorizontal: spacing.md,
            alignItems: multiline ? 'flex-start' : 'center',
            paddingVertical: multiline ? spacing.md : 0,
          },
          focused && !error ? { shadowColor: colors.primary, shadowOpacity: 0.18, shadowRadius: 4, shadowOffset: { width: 0, height: 0 } } : null,
        ]}
      >
        {icon ? (
          <View style={{ marginRight: spacing.sm, marginTop: multiline ? 2 : 0 }}>
            <Icon name={icon} size={20} color={colors.textMuted} />
          </View>
        ) : null}
        <TextInput
          placeholderTextColor={colors.textSubtle}
          multiline={multiline}
          textAlignVertical={multiline ? 'top' : 'center'}
          style={[typography.body, styles.input, { color: colors.text }, style]}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          {...props}
        />
        {right}
      </View>
      {error ? <Text style={[typography.caption, { color: colors.danger }]}>{error}</Text> : null}
      {!error && hint ? <Text style={[typography.caption, { color: colors.textMuted }]}>{hint}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { flexDirection: 'row', borderWidth: 1 },
  input: { flex: 1, paddingVertical: 10, outlineStyle: 'none' } as never,
});
