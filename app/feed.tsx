import { ActivityIndicator, FlatList, Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Avatar } from '@/components/Avatar';
import { BackBar } from '@/components/BackBar';
import { EmptyState } from '@/components/EmptyState';
import { PortfolioThumbnail } from '@/components/PortfolioThumbnail';
import { Screen } from '@/components/Screen';
import { useFeed } from '@/features/feed/useFeed';
import { useTheme } from '@/theme/useTheme';

export default function Feed() {
  const { colors, spacing, typography } = useTheme();
  const router = useRouter();
  const { data, isLoading } = useFeed();

  return (
    <Screen>
      <BackBar title="Feed des réalisations" overline="Communauté" />
      {isLoading ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.xl }} />
      ) : (
        <FlatList
          style={{ marginTop: spacing.md }}
          data={data ?? []}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ gap: spacing.xl, paddingBottom: spacing.xl }}
          ListEmptyComponent={<EmptyState icon="🎬" title="Aucune réalisation pour l'instant" description="Les créations publiques ajoutées aux portfolios apparaîtront ici." />}
          renderItem={({ item }) => (
            <Pressable onPress={() => item.profiles && router.push(`/collab/${item.profiles.id}`)}>
              <View style={{ gap: spacing.sm }}>
                <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
                  <Avatar name={item.profiles?.full_name ?? '?'} uri={item.profiles?.avatar_url} size={32} />
                  <Text style={[typography.bodyStrong, { color: colors.text }]}>{item.profiles?.full_name}</Text>
                </View>
                <PortfolioThumbnail item={item} size={340} />
                {item.title ? <Text style={[typography.body, { color: colors.textMuted }]}>{item.title}</Text> : null}
              </View>
            </Pressable>
          )}
        />
      )}
    </Screen>
  );
}
