import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/plus-jakarta-sans';
import { AppErrorBoundary } from '@/components/AppErrorBoundary';
import { OfflineBanner } from '@/components/OfflineBanner';
import { SuspendedScreen } from '@/components/SuspendedScreen';
import { queryClient } from '@/lib/queryClient';
import { syncPushToken } from '@/lib/notifications';
import { initAuthListener, useAuthStore } from '@/store/authStore';
import { useTheme } from '@/theme/useTheme';

// Declarative route protection (Stack.Protected) instead of imperative <Redirect> calls
// in this gate: an earlier version returned <Redirect> from here based on the current
// pathname, which raced against app/index.tsx's own <Redirect> for the "/" route and
// produced an unrecoverable "Maximum update depth exceeded" crash on every screen. With
// guards, every screen is always declared and Expo Router itself decides what's reachable
// — session/profile changes just flip which branch is active, no redirect race possible.
function AppNavigator() {
  const { session, profile, isInitializing, profileReady } = useAuthStore();
  const { colors, fonts } = useTheme();
  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });

  useEffect(() => {
    initAuthListener();
  }, []);

  useEffect(() => {
    if (session?.user.id) {
      syncPushToken(session.user.id);
    }
  }, [session?.user.id]);

  // Wait for the profile too: deciding on a session whose profile hasn't arrived yet would bounce
  // every deep link / reload to onboarding or Découvrir.
  if (isInitializing || (session && !profileReady) || (!fontsLoaded && !fontError)) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (profile?.suspended_at) return <SuspendedScreen reason={profile.suspended_reason} />;

  const hasProfile = !!(profile?.is_pro_mode || profile?.is_collab_mode);

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.text,
        headerTitleStyle: { fontFamily: fonts.bold, fontSize: 17 },
        headerShadowVisible: false,
        headerBackButtonDisplayMode: 'minimal',
      }}
    >
      {/* "index" must be declared first: when a guard blocks the current route (session expired,
          account deleted…), Expo Router falls back to the first declared screen. It used to be
          "legal", which stranded signed-out users on the terms page. "/" re-routes by auth state. */}
      <Stack.Screen name="index" />
      <Stack.Screen name="legal" />

      <Stack.Protected guard={!session}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>

      <Stack.Protected guard={!!session && !hasProfile}>
        <Stack.Screen name="onboarding" />
      </Stack.Protected>

      <Stack.Protected guard={!!session && hasProfile}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="pro-setup" />
        <Stack.Screen name="pro/[id]" />
        <Stack.Screen name="collab/[id]" />
        <Stack.Screen name="chat/[id]" />
        <Stack.Screen name="feed" />
        <Stack.Screen name="challenges" />
        <Stack.Screen name="academy/[slug]" />
        <Stack.Screen name="spot/[id]" />
        <Stack.Screen name="spot/new" />
        <Stack.Screen name="project/new" />
        <Stack.Screen name="project/[id]/index" />
        <Stack.Screen name="project/[id]/apply" />
        <Stack.Screen name="project/[id]/applicants" />
        <Stack.Screen name="project/[id]/logistics" />
        <Stack.Screen name="quotes/index" />
        <Stack.Screen name="quotes/new" />
        <Stack.Screen name="report/[id]" />
        <Stack.Screen name="settings/capabilities" />
        <Stack.Screen name="settings/social" />
        <Stack.Screen name="settings/security" />
        <Stack.Screen name="bookings/index" options={{ headerShown: true, title: 'Mes réservations' }} />
        <Stack.Screen name="favorites/index" options={{ headerShown: true, title: 'Mes favoris' }} />
        <Stack.Screen name="notifications/index" options={{ headerShown: true, title: 'Notifications' }} />
        <Stack.Screen name="admin" />
        <Stack.Screen name="profile-edit/personal" options={{ headerShown: true, title: 'Infos personnelles' }} />
        <Stack.Screen name="profile-edit/pro" options={{ headerShown: true, title: 'Profil professionnel' }} />
        <Stack.Screen name="profile-edit/collab" options={{ headerShown: true, title: 'Profil créateur' }} />
        <Stack.Screen name="profile-edit/availability" options={{ headerShown: true, title: 'Disponibilités' }} />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <AppErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <SafeAreaProvider>
          <StatusBar style="auto" />
          <OfflineBanner />
          <AppNavigator />
        </SafeAreaProvider>
      </QueryClientProvider>
    </AppErrorBoundary>
  );
}
