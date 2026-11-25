import { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Icon } from '@/components/Icon';
import { useTheme } from '@/theme/useTheme';

// Custom top bar for screens that hide the native header (auth flow, wizards):
// back button, small CREW overline, screen title, optional right-hand slot.
export function BackBar({ title, overline = 'CREW', right, onBack }: { title: string; overline?: string; right?: ReactNode; onBack?: () => void }) {
  const { colors, spacing, typography } = useTheme();
  const router = useRouter();

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 48 }}>
      <Pressable
        hitSlop={8}
        onPress={() => (onBack ? onBack() : router.canGoBack() ? router.back() : router.replace('/'))}
        style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' }}
      >
        <Icon name="chevron-back" size={24} color={colors.text} />
      </Pressable>
      <View style={{ flex: 1 }}>
        <Text style={[typography.micro, { color: colors.primary, textTransform: 'uppercase' }]}>{overline}</Text>
        <Text style={[typography.subtitle, { color: colors.text }]} numberOfLines={1}>
          {title}
        </Text>
      </View>
      {right}
    </View>
  );
}
