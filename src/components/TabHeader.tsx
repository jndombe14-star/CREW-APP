import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Avatar } from '@/components/Avatar';
import { Icon } from '@/components/Icon';
import { useUnreadNotificationCount } from '@/features/notifications/useNotifications';
import { useAuthStore } from '@/store/authStore';
import { useTheme } from '@/theme/useTheme';

// Top bar shared by the five tab screens: title on the left, notifications + own profile
// shortcut on the right (as in the Stitch screens).
export function TabHeader({ title, overline }: { title: string; overline?: string }) {
  // The tab navigator now renders the Stitch header (see (tabs)/_layout.tsx); kept for old call sites.
  if (title) return null;
  const { colors, spacing, radius, typography } = useTheme();
  const router = useRouter();
  const profile = useAuthStore((s) => s.profile);
  const unread = useUnreadNotificationCount();

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <View style={{ gap: 2, flex: 1 }}>
        {overline ? <Text style={[typography.micro, { color: colors.primary, textTransform: 'uppercase' }]}>{overline}</Text> : null}
        <Text style={[typography.headline, { color: colors.text }]}>{title}</Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Pressable onPress={() => router.push('/notifications')} hitSlop={8}>
          <Icon name="notifications-outline" size={24} color={colors.text} />
          {unread > 0 ? (
            <View
              style={{
                position: 'absolute',
                top: -4,
                right: -6,
                minWidth: 16,
                height: 16,
                borderRadius: radius.full,
                backgroundColor: colors.primary,
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: 3,
              }}
            >
              <Text style={{ color: '#FFF', fontSize: 10, fontFamily: 'PlusJakartaSans_700Bold' }}>{unread}</Text>
            </View>
          ) : null}
        </Pressable>
        <Pressable onPress={() => router.push('/profile')} hitSlop={8}>
          <Avatar name={profile?.full_name ?? '?'} uri={profile?.avatar_url} size={34} />
        </Pressable>
      </View>
    </View>
  );
}
