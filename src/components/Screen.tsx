import { ReactNode } from 'react';
import { ScrollView, StyleSheet, View, ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/useTheme';

type Props = {
  children: ReactNode;
  scroll?: boolean;
  style?: ViewStyle;
  /** Pull the content flush against the edges (full-bleed headers, maps...). */
  flush?: boolean;
  /** Tab screens: the navigator header already owns the top safe-area inset. */
  noTopInset?: boolean;
};

export function Screen({ children, scroll = false, style, flush = false, noTopInset = false }: Props) {
  const { colors, spacing } = useTheme();
  const Container = scroll ? ScrollView : View;

  return (
    <SafeAreaView style={[styles.base, { backgroundColor: colors.background }]} edges={noTopInset ? [] : ['top']}>
      <Container
        style={scroll ? undefined : [styles.flex, flush ? null : { padding: spacing.lg }, style]}
        contentContainerStyle={
          scroll ? [flush ? null : { padding: spacing.lg }, { gap: spacing.lg, paddingBottom: spacing.xxl }, style] : undefined
        }
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </Container>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  base: { flex: 1 },
  flex: { flex: 1 },
});
