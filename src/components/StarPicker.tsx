import { Pressable, View } from 'react-native';
import { Icon } from '@/components/Icon';
import { useTheme } from '@/theme/useTheme';

export function StarPicker({ value, onChange, size = 28 }: { value: number; onChange: (v: number) => void; size?: number }) {
  const { colors, spacing } = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: spacing.xs }}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Pressable key={n} onPress={() => onChange(n)} hitSlop={4}>
          <Icon name={n <= value ? 'star' : 'star-outline'} size={size} color={n <= value ? '#F5A623' : colors.textSubtle} />
        </Pressable>
      ))}
    </View>
  );
}
