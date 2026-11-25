import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/useTheme';

type Option<T extends string> = { key: T; label: string };

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: {
  options: Option<T>[];
  value: T;
  onChange: (key: T) => void;
}) {
  const { colors, radius, typography, shadows } = useTheme();
  return (
    <View style={[styles.wrap, { backgroundColor: colors.surfaceStrong, borderRadius: radius.full }]}>
      {options.map((option) => {
        const selected = option.key === value;
        return (
          <Pressable
            key={option.key}
            onPress={() => onChange(option.key)}
            style={[
              styles.item,
              { borderRadius: radius.full },
              selected ? [{ backgroundColor: colors.surface }, shadows.card] : null,
            ]}
          >
            <Text style={[typography.labelLg, { color: selected ? colors.text : colors.textMuted, fontSize: 13 }]}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', padding: 4, gap: 2 },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 9 },
});
