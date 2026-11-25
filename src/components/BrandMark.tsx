import { Text, View } from 'react-native';
import { useTheme } from '@/theme/useTheme';

export function BrandMark({ size = 44 }: { size?: number }) {
  const { colors, fonts } = useTheme();
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.28,
        backgroundColor: colors.primary,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ color: '#FFF', fontFamily: fonts.extrabold, fontSize: size * 0.55 }}>C</Text>
    </View>
  );
}
