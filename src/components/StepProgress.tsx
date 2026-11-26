import { Text, View } from 'react-native';
import { useTheme } from '@/theme/useTheme';

export function StepProgress({ steps, current, label = 'PARCOURS CRÉATEUR' }: { steps: string[]; current: number; label?: string }) {
  const { colors, spacing, typography } = useTheme();
  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={[typography.micro, { color: colors.primary }]}>● {label}</Text>
        <Text style={[typography.micro, { color: colors.textMuted }]}>
          ÉTAPE {current + 1}/{steps.length}
        </Text>
      </View>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {steps.map((label, i) => (
          <View key={label} style={{ flex: 1, gap: 4 }}>
            <View style={{ height: 4, borderRadius: 2, backgroundColor: i <= current ? colors.primary : colors.border }} />
            <Text style={[typography.micro, { color: i === current ? colors.text : colors.textSubtle }]} numberOfLines={1}>
              {label}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}
