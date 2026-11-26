import { ReactNode } from 'react';
import { ScrollView, View, ViewStyle } from 'react-native';
import { useTheme } from '@/theme/useTheme';

// Scrolling page of a Stitch screen: surface background, no inner safe-area (the StHeader owns it),
// children carry their own px-gutter like the HTML (`px-gutter`, `mt-space-xl`…).
export function StScreen({ children, stickyFirst = false, style, bottom = 32 }: { children: ReactNode; stickyFirst?: boolean; style?: ViewStyle; bottom?: number }) {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        stickyHeaderIndices={stickyFirst ? [0] : undefined}
        contentContainerStyle={[{ paddingBottom: bottom }, style]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {children}
      </ScrollView>
    </View>
  );
}
