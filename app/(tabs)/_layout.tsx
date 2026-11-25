import { Tabs } from 'expo-router';
import { Icon, IconName } from '@/components/Icon';
import { useUnreadMessagesCount } from '@/features/messaging/useConversations';
import { useTheme } from '@/theme/useTheme';

function tabIcon(active: IconName, inactive: IconName) {
  return ({ focused, color }: { focused: boolean; color: unknown }) => <Icon name={focused ? active : inactive} size={24} color={color as string} />;
}

export default function TabsLayout() {
  const { colors, fonts } = useTheme();
  const unread = useUnreadMessagesCount();

  return (
    <Tabs
      initialRouteName="discover"
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border, height: 64, paddingTop: 6, paddingBottom: 8 },
        tabBarLabelStyle: { fontFamily: fonts.semibold, fontSize: 11 },
      }}
    >
      <Tabs.Screen name="discover" options={{ title: 'Découvrir', tabBarIcon: tabIcon('compass', 'compass-outline') }} />
      <Tabs.Screen name="map" options={{ title: 'Carte', tabBarIcon: tabIcon('map', 'map-outline') }} />
      <Tabs.Screen name="projects" options={{ title: 'Projets', tabBarIcon: tabIcon('albums', 'albums-outline') }} />
      <Tabs.Screen
        name="messages"
        options={{
          title: 'Messages',
          tabBarIcon: tabIcon('chatbubble', 'chatbubble-outline'),
          tabBarBadge: unread > 0 ? unread : undefined,
          tabBarBadgeStyle: { backgroundColor: colors.primary, color: '#FFF', fontFamily: fonts.bold },
        }}
      />
      <Tabs.Screen name="profile" options={{ title: 'Profil', tabBarIcon: tabIcon('person-circle', 'person-circle-outline') }} />
    </Tabs>
  );
}
