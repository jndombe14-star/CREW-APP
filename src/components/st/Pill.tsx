import { Pressable, Text, View } from 'react-native';
import { MIcon } from '@/components/MIcon';
import { useTheme } from '@/theme/useTheme';

// Rounded-full filter chip of the Discover/Map screens (selected = primary fill).
export function FilterPill({ label, icon, iconColor, selected, onPress }: { label: string; icon?: string; iconColor?: string; selected?: boolean; onPress?: () => void }) {
  const { colors, st, shadows } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={[
        { flexDirection: 'row', alignItems: 'center', gap: st.space['2xs'], paddingHorizontal: st.space.sm, paddingVertical: st.space['2xs'] + 2, borderRadius: st.radius.full, backgroundColor: selected ? colors.primary : colors.surfaceLowest },
        shadows.card,
      ]}
    >
      {icon ? <MIcon name={icon} size={16} color={selected ? colors.primaryText : iconColor ?? colors.onSurface} /> : null}
      <Text style={[st.type.labelMd, { color: selected ? colors.primaryText : colors.onSurface }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

// Small rounded-md tag (surface-container-high by default).
export function Tag({ label, tone = 'neutral' }: { label: string; tone?: 'neutral' | 'primary' | 'secondary' | 'tertiary' }) {
  const { colors, st } = useTheme();
  const map = {
    neutral: [colors.surfaceHigh, colors.onSurfaceVariant],
    primary: [colors.primaryFixed, colors.onPrimaryFixed],
    secondary: [colors.secondaryFixed, colors.onSecondaryFixed],
    tertiary: [colors.tertiaryFixed, colors.onTertiaryFixed],
  } as const;
  const [bg, fg] = map[tone];
  return (
    <View style={{ backgroundColor: bg, borderRadius: 6, paddingHorizontal: st.space.xs, paddingVertical: 4 }}>
      <Text style={[st.type.labelSm, { color: fg, fontFamily: 'PlusJakartaSans_600SemiBold', letterSpacing: 0.3 }]}>{label}</Text>
    </View>
  );
}

// Section title row: [icon] Headline ........ Link
export function SectionTitle({ icon, iconColor, title, link, onLink, dot }: { icon?: string; iconColor?: string; title: string; link?: string; onLink?: () => void; dot?: boolean }) {
  const { colors, st } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: st.space.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: st.space.xs, flex: 1 }}>
        {dot ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary }} /> : null}
        {icon ? <MIcon name={icon} size={22} color={iconColor ?? colors.primary} /> : null}
        <Text style={[st.type.headlineSm, { color: colors.onSurface, flexShrink: 1 }]}>{title}</Text>
      </View>
      {link ? (
        <Pressable onPress={onLink} hitSlop={6}>
          <Text style={[st.type.labelMd, { color: colors.primary, fontFamily: 'PlusJakartaSans_700Bold' }]}>{link}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
