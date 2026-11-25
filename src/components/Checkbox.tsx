import { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { Icon } from '@/components/Icon';
import { useTheme } from '@/theme/useTheme';

export function Checkbox({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  const { colors, spacing } = useTheme();
  return (
    <Pressable onPress={() => onChange(!checked)} style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' }}>
      <View
        style={{
          width: 22,
          height: 22,
          borderRadius: 6,
          marginTop: 1,
          backgroundColor: checked ? colors.primary : colors.surface,
          borderWidth: 1.5,
          borderColor: checked ? colors.primary : colors.borderStrong,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {checked ? <Icon name="checkmark" size={15} color="#FFFFFF" /> : null}
      </View>
      <View style={{ flex: 1 }}>{children}</View>
    </Pressable>
  );
}
