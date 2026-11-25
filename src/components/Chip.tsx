import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon, IconName } from '@/components/Icon';
import { useTheme } from '@/theme/useTheme';

type Props = {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: IconName;
  count?: number;
  /** 'primary' paints the selected state coral (live / main filters), 'dark' slate. */
  tone?: 'dark' | 'primary';
};

export function Chip({ label, selected = false, onPress, icon, count, tone = 'dark' }: Props) {
  const { colors, radius, typography } = useTheme();
  const selectedBg = tone === 'primary' ? colors.primary : colors.text;
  const selectedText = tone === 'primary' ? colors.primaryText : colors.textInverse;
  const fg = selected ? selectedText : colors.text;

  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.base,
        {
          borderRadius: radius.full,
          backgroundColor: selected ? selectedBg : colors.surface,
          borderColor: selected ? selectedBg : colors.border,
        },
      ]}
    >
      {icon ? <Icon name={icon} size={14} color={fg} /> : null}
      <Text style={[typography.label, { color: fg }]}>{label}</Text>
      {count != null ? (
        <View style={[styles.count, { backgroundColor: selected ? 'rgba(255,255,255,0.22)' : colors.surfaceStrong }]}>
          <Text style={[typography.micro, { color: fg }]}>{count}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, paddingHorizontal: 12, borderWidth: 1 },
  count: { minWidth: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
});
