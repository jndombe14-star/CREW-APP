import { View } from 'react-native';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MIcon } from '@/components/MIcon';
import { StHeader } from '@/components/st/StHeader';
import { useLivePosition } from '@/features/location/useLivePosition';
import { useUnreadMessagesCount } from '@/features/messaging/useConversations';
import { useTheme } from '@/theme/useTheme';

const icon = (name: string) => ({ color }: { color: unknown }) => <MIcon name={name} size={24} color={color as string} />;

// Bottom bar of the Stitch screens: h-16, surface background, 24px icon + 10px label,
// primary when active, on-surface-variant otherwise. The top bar is the "C" logo header.
export default function TabsLayout() {
  const { colors, fonts } = useTheme();
  const insets = useSafeAreaInsets();
  const unread = useUnreadMessagesCount();
  useLivePosition();

  return (
    <Tabs
      initialRouteName="map"
      screenOptions={{
        headerShown: true,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.onSurfaceVariant,
        tabBarStyle: {
          backgroundColor: colors.background,
          borderTopWidth: 0,
          height: 64 + insets.bottom,
          paddingTop: 4,
          paddingBottom: insets.bottom + 4,
          shadowColor: '#000',
          shadowOpacity: 0.04,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: -2 },
          elevation: 8,
        },
        tabBarLabelStyle: { fontFamily: fonts.bold, fontSize: 10, letterSpacing: 0.4 },
        tabBarItemStyle: { gap: 2 },
      }}
    >
      <Tabs.Screen name="discover" options={{ title: 'Découvrir', header: () => <StHeader title="Découvrir" logo tabs />, tabBarIcon: icon('explore') }} />
      <Tabs.Screen name="projects" options={{ title: 'Projets', header: () => <StHeader title="Projets" tabs />, tabBarIcon: icon('folder_special') }} />
      {/* Carte: the heart of CREW, in the middle of the bar and the landing screen after sign-in. */}
      <Tabs.Screen
        name="map"
        options={{
          title: 'Carte',
          header: () => <StHeader title="Carte" logo tabs />,
          tabBarIcon: ({ focused, color }) => (
            <View style={{ width: 52, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: focused ? colors.primary : colors.primaryFixed }}>
              <MIcon name="map" size={24} color={focused ? colors.primaryText : (color as string)} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="messages"
        options={{
          title: 'Messages',
          header: () => <StHeader title="Messages" tabs />,
          tabBarIcon: icon('chat_bubble'),
          tabBarBadge: unread > 0 ? unread : undefined,
          tabBarBadgeStyle: { backgroundColor: colors.primary, color: '#FFF', fontFamily: fonts.bold },
        }}
      />
      <Tabs.Screen name="profile" options={{ title: 'Profil', header: () => <StHeader title="Profil" tabs />, tabBarIcon: icon('account_circle') }} />
    </Tabs>
  );
}
