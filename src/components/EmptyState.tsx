import { StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/Button';
import { useTheme } from '@/theme/useTheme';

type Props = {
  icon?: string;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
};

export function EmptyState({ icon = '✨', title, description, actionLabel, onAction }: Props) {
  const { colors, spacing, typography } = useTheme();

  return (
    <View style={[styles.base, { padding: spacing.xl, gap: spacing.sm }]}>
      <View style={[styles.iconWrap, { backgroundColor: colors.secondarySoft }]}>
        <Text style={styles.icon}>{icon}</Text>
      </View>
      <Text style={[typography.subtitle, { color: colors.text, textAlign: 'center' }]}>{title}</Text>
      {description ? (
        <Text style={[typography.body, { color: colors.textMuted, textAlign: 'center' }]}>{description}</Text>
      ) : null}
      {actionLabel && onAction ? (
        <View style={{ marginTop: spacing.sm, alignSelf: 'stretch' }}>
          <Button label={actionLabel} onPress={onAction} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center' },
  iconWrap: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center' },
  icon: { fontSize: 32 },
});
