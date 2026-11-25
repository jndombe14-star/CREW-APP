import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { FlatList } from 'react-native';
import { Avatar } from '@/components/Avatar';
import { EmptyState } from '@/components/EmptyState';
import { Icon } from '@/components/Icon';
import { Screen } from '@/components/Screen';
import { TabHeader } from '@/components/TabHeader';
import { useConversations } from '@/features/messaging/useConversations';
import { timeAgo } from '@/lib/format';
import { useTheme } from '@/theme/useTheme';
import type { ConversationRow } from '@/lib/database.types';

export function previewText(c: Pick<ConversationRow, 'last_message' | 'last_message_kind'>) {
  if (!c.last_message) return 'Dis bonjour 👋';
  if (c.last_message_kind === 'meeting') return '📍 Rendez-vous fixé';
  if (c.last_message_kind === 'invite') return '🚀 Invitation à créer';
  return c.last_message || '📎 Pièce jointe';
}

export default function Messages() {
  const { colors, spacing, radius, typography } = useTheme();
  const router = useRouter();
  const { data: conversations, isLoading } = useConversations();

  return (
    <Screen>
      <View style={{ marginBottom: spacing.md }}>
        <TabHeader title="Messages" overline="CREW" />
      </View>

      {isLoading ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.xl }} />
      ) : (
        <FlatList
          data={conversations ?? []}
          keyExtractor={(item) => item.conversation_id}
          contentContainerStyle={{ gap: spacing.xs, paddingBottom: spacing.xl }}
          ListEmptyComponent={
            <EmptyState
              icon="💬"
              title="Aucune conversation"
              description="Invite un créateur depuis Découvrir ou rejoins un projet pour démarrer une discussion."
              actionLabel="Découvrir des créateurs"
              onAction={() => router.push('/discover')}
            />
          }
          renderItem={({ item }) => {
            const isGroup = !!item.collaboration_id;
            const name = isGroup ? item.title ?? 'Projet' : item.other_full_name ?? 'Conversation';
            return (
              <Pressable onPress={() => router.push(`/chat/${item.conversation_id}`)}>
                <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center', paddingVertical: spacing.md }}>
                  {isGroup ? (
                    <View style={{ width: 48, height: 48, borderRadius: radius.md, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
                      <Icon name="videocam" size={22} color={colors.primary} />
                    </View>
                  ) : (
                    <Avatar name={name} uri={item.other_avatar_url} size={48} />
                  )}
                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                      <Text style={[typography.bodyStrong, { color: colors.text, flexShrink: 1 }]} numberOfLines={1}>{name}</Text>
                      {isGroup ? <Text style={[typography.micro, { color: colors.secondary }]}>PROJET · {item.member_count}</Text> : null}
                    </View>
                    <Text style={[typography.body, { color: item.unread_count > 0 ? colors.text : colors.textMuted, fontFamily: item.unread_count > 0 ? 'PlusJakartaSans_600SemiBold' : undefined }]} numberOfLines={1}>
                      {previewText(item)}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 4 }}>
                    {item.last_message_at ? <Text style={[typography.caption, { color: colors.textSubtle }]}>{timeAgo(item.last_message_at)}</Text> : null}
                    {item.unread_count > 0 ? (
                      <View style={{ minWidth: 20, height: 20, borderRadius: 10, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 }}>
                        <Text style={[typography.micro, { color: '#FFF' }]}>{item.unread_count}</Text>
                      </View>
                    ) : null}
                  </View>
                </View>
              </Pressable>
            );
          }}
        />
      )}
    </Screen>
  );
}
