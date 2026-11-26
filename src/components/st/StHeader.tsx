import { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MIcon } from '@/components/MIcon';
import { useUnreadNotificationCount } from '@/features/notifications/useNotifications';
import { safeBack } from '@/lib/nav';
import { useTheme } from '@/theme/useTheme';

type Props = {
  title: string;
  /** Tab screens: "C" logo on the left. Sub-screens: back arrow instead. */
  logo?: boolean;
  back?: boolean;
  /** Extra right-hand icons from the Stitch header (share, more_vert, help_outline…). */
  actions?: { icon: string; onPress?: () => void }[];
  /** Show bell + profile circle (tab screens). */
  tabs?: boolean;
  /** Custom element placed after the icons (e.g. a menu trigger). */
  extra?: ReactNode;
};

// Top app bar of the Stitch screens: h-16, surface/80, "C" logo + uppercase title, bell and a
// primary profile circle (person icon) on the right.
export function StHeader({ title, logo = false, back = false, actions = [], tabs = false, extra }: Props) {
  const { colors, st, shadows } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const unread = useUnreadNotificationCount();

  return (
    <View style={[{ backgroundColor: colors.background, paddingTop: insets.top }, shadows.card]}>
      <View style={{ height: 64, paddingHorizontal: st.gutter, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: st.space.xs, flex: 1 }}>
          {back ? (
            <Pressable onPress={() => safeBack(router)} hitSlop={8} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center', marginLeft: -8 }}>
              <MIcon name="arrow_back" size={22} color={colors.onSurface} />
            </Pressable>
          ) : null}
          {logo ? (
            <View style={{ width: 32, height: 32, borderRadius: st.radius.lg, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={[st.type.headlineSm, { color: colors.primaryText, fontFamily: 'PlusJakartaSans_800ExtraBold' }]}>C</Text>
            </View>
          ) : null}
          <Text style={[st.type.headlineSm, { color: colors.onSurface, textTransform: logo ? 'uppercase' : 'none', letterSpacing: -0.2 }]} numberOfLines={1}>
            {title}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: st.space.xs }}>
          {actions.map((a) => (
            <Pressable key={a.icon} onPress={a.onPress} hitSlop={6} style={{ width: 40, height: 44, alignItems: 'center', justifyContent: 'center' }}>
              <MIcon name={a.icon} size={22} color={colors.onSurfaceVariant} />
            </Pressable>
          ))}
          {extra}
          {tabs ? (
            <Pressable onPress={() => router.push('/notifications')} hitSlop={6} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
              <MIcon name="notifications" size={22} color={colors.onSurfaceVariant} />
              {unread > 0 ? (
                <View style={{ position: 'absolute', top: 9, right: 10, minWidth: 16, height: 16, borderRadius: 8, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 }}>
                  <Text style={{ color: '#FFF', fontSize: 9, fontFamily: 'PlusJakartaSans_700Bold' }}>{unread > 9 ? '9+' : unread}</Text>
                </View>
              ) : null}
            </Pressable>
          ) : null}
          <Pressable onPress={() => router.push('/profile')} hitSlop={6} style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}>
            <MIcon name="person" size={18} color={colors.primaryText} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}
