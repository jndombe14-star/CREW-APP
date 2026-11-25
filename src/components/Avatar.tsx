import { Image, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/useTheme';

type Props = {
  uri?: string | null;
  name: string;
  size?: number;
  /** Colored ring around the avatar (e.g. live / available). */
  ringColor?: string;
};

export function Avatar({ uri, name, size = 48, ringColor }: Props) {
  const { colors, typography } = useTheme();
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

  const inner = uri ? (
    <Image source={{ uri }} style={[styles.base, { width: size, height: size, borderRadius: size / 2 }]} />
  ) : (
    <View
      style={[
        styles.base,
        styles.placeholder,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: colors.secondarySoft },
      ]}
    >
      <Text style={[typography.subtitle, { color: colors.secondary, fontSize: size * 0.38 }]}>{initials || '?'}</Text>
    </View>
  );

  if (!ringColor) return inner;

  return (
    <View
      style={{
        padding: 2,
        borderRadius: (size + 8) / 2,
        borderWidth: 2,
        borderColor: ringColor,
      }}
    >
      {inner}
    </View>
  );
}

const styles = StyleSheet.create({
  base: { overflow: 'hidden' },
  placeholder: { alignItems: 'center', justifyContent: 'center' },
});
