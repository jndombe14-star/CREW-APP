import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Avatar } from '@/components/Avatar';
import { EmptyState } from '@/components/EmptyState';
import { MIcon } from '@/components/MIcon';
import { StScreen } from '@/components/st/StScreen';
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

type Filter = 'all' | 'projects' | 'direct' | 'unread';
const FILTERS: { key: Filter; label: string; icon: string }[] = [
  { key: 'all', label: 'Tous', icon: 'forum' },
  { key: 'projects', label: 'Projets', icon: 'movie_filter' },
  { key: 'direct', label: 'Privés', icon: 'person' },
  { key: 'unread', label: 'Non lus', icon: 'mark_chat_unread' },
];

const nameOf = (c: ConversationRow) => (c.collaboration_id ? c.title ?? 'Projet' : c.other_full_name ?? 'Conversation');

export default function Messages() {
  const { colors, st, shadows } = useTheme();
  const router = useRouter();
  const { data: conversations, isLoading, isError, refetch } = useConversations();
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');

  const all = conversations ?? [];
  const unreadTotal = all.reduce((n, c) => n + (c.unread_count > 0 ? 1 : 0), 0);
  const counts: Record<Filter, number> = {
    all: all.length,
    projects: all.filter((c) => !!c.collaboration_id).length,
    direct: all.filter((c) => !c.collaboration_id).length,
    unread: unreadTotal,
  };

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return all.filter((c) => {
      if (filter === 'projects' && !c.collaboration_id) return false;
      if (filter === 'direct' && c.collaboration_id) return false;
      if (filter === 'unread' && c.unread_count === 0) return false;
      if (!q) return true;
      return `${nameOf(c)} ${c.other_username ?? ''} ${c.last_message ?? ''}`.toLowerCase().includes(q);
    });
  }, [all, filter, query]);

  const gutter = { paddingHorizontal: st.gutter } as const;

  return (
    <StScreen bottom={110}>
      <View style={[gutter, { gap: st.space.md, paddingTop: st.space.xs }]}>
        {/* search */}
        <View style={[{ flexDirection: 'row', alignItems: 'center', gap: st.space.xs, backgroundColor: colors.surfaceLowest, borderRadius: st.radius.full, paddingHorizontal: st.space.sm, height: 48 }, shadows.card]}>
          <MIcon name="search" size={20} color={colors.onSurfaceVariant} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Rechercher une conversation…"
            placeholderTextColor={colors.onSurfaceVariant}
            autoCorrect={false}
            style={[st.type.bodyMd, { flex: 1, color: colors.onSurface, height: 48, outlineStyle: 'none' } as never]}
          />
          {query ? (
            <Pressable onPress={() => setQuery('')} hitSlop={8}>
              <MIcon name="close" size={18} color={colors.onSurfaceVariant} />
            </Pressable>
          ) : null}
        </View>

        {/* filters */}
        <View style={{ flexDirection: 'row', gap: st.space.xs, flexWrap: 'wrap' }}>
          {FILTERS.map((f) => {
            const on = filter === f.key;
            return (
              <Pressable
                key={f.key}
                onPress={() => setFilter(f.key)}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 36, borderRadius: st.radius.full, backgroundColor: on ? colors.inverseSurface : colors.surfaceContainer }}
              >
                <MIcon name={f.icon} size={16} color={on ? colors.inverseOnSurface : colors.onSurfaceVariant} />
                <Text style={[st.type.labelMd, { color: on ? colors.inverseOnSurface : colors.onSurface, fontFamily: 'PlusJakartaSans_600SemiBold' }]}>
                  {f.label}
                  {counts[f.key] > 0 ? ` · ${counts[f.key]}` : ''}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {isLoading ? <ActivityIndicator color={colors.primary} style={{ marginTop: st.space.lg }} /> : null}

        {isError ? (
          <View style={[{ backgroundColor: colors.errorContainer, borderRadius: st.radius.xl, padding: st.space.sm, gap: st.space.xs }]}>
            <Text style={[st.type.bodyMd, { color: colors.danger }]}>Impossible de charger tes conversations.</Text>
            <Pressable onPress={() => refetch()} style={{ alignSelf: 'flex-start' }}>
              <Text style={[st.type.labelMd, { color: colors.danger, textDecorationLine: 'underline' }]}>Réessayer</Text>
            </Pressable>
          </View>
        ) : null}

        {/* conversations */}
        {!isLoading && !isError && visible.length === 0 ? (
          all.length === 0 ? (
            <EmptyState
              icon="💬"
              title="Aucune conversation"
              description="Invite un créateur depuis Découvrir ou rejoins un projet pour démarrer une discussion."
              actionLabel="Découvrir des créateurs"
              onAction={() => router.push('/discover')}
            />
          ) : (
            <EmptyState
              icon="🔎"
              title="Aucun résultat"
              description={query ? `Rien ne correspond à « ${query.trim()} ».` : filter === 'unread' ? 'Tu es à jour : aucun message non lu.' : 'Aucune conversation dans cette catégorie.'}
              actionLabel="Tout afficher"
              onAction={() => { setFilter('all'); setQuery(''); }}
            />
          )
        ) : null}

        <View style={{ gap: st.space.xs }}>
          {visible.map((item) => {
            const isGroup = !!item.collaboration_id;
            const name = nameOf(item);
            const unread = item.unread_count > 0;
            return (
              <Pressable
                key={item.conversation_id}
                onPress={() => router.push(`/chat/${item.conversation_id}`)}
                accessibilityRole="button"
                accessibilityLabel={`${name}${unread ? `, ${item.unread_count} message${item.unread_count > 1 ? 's' : ''} non lu${item.unread_count > 1 ? 's' : ''}` : ''}`}
                style={[{ flexDirection: 'row', alignItems: 'center', gap: st.space.sm, backgroundColor: unread ? colors.surfaceLowest : colors.surfaceLow, borderRadius: st.radius['2xl'], padding: st.space.sm }, unread ? shadows.card : null]}
              >
                {isGroup ? (
                  <View style={{ width: 52, height: 52, borderRadius: st.radius.xl, backgroundColor: colors.primaryFixed, alignItems: 'center', justifyContent: 'center' }}>
                    <MIcon name="movie_filter" size={26} color={colors.primary} />
                  </View>
                ) : (
                  <Avatar name={name} uri={item.other_avatar_url} size={52} />
                )}
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: st.space.xs }}>
                    <Text style={[st.type.labelLg, { color: colors.onSurface, flexShrink: 1, fontFamily: unread ? 'PlusJakartaSans_700Bold' : 'PlusJakartaSans_600SemiBold' }]} numberOfLines={1}>
                      {name}
                    </Text>
                    {isGroup ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: colors.secondaryFixed, borderRadius: st.radius.full, paddingHorizontal: 8, paddingVertical: 2 }}>
                        <MIcon name="groups" size={12} color={colors.onSecondaryFixed} />
                        <Text style={[st.type.labelSm, { color: colors.onSecondaryFixed }]}>{item.member_count}</Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={[st.type.bodyMd, { color: unread ? colors.onSurface : colors.onSurfaceVariant, fontFamily: unread ? 'PlusJakartaSans_600SemiBold' : undefined }]} numberOfLines={1}>
                    {previewText(item)}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 6, minWidth: 54 }}>
                  {item.last_message_at ? <Text style={[st.type.labelSm, { color: unread ? colors.primary : colors.onSurfaceVariant }]}>{timeAgo(item.last_message_at).replace('il y a ', '')}</Text> : null}
                  {unread ? (
                    <View style={{ minWidth: 22, height: 22, borderRadius: 11, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 }}>
                      <Text style={[st.type.labelSm, { color: colors.primaryText }]}>{item.unread_count > 99 ? '99+' : item.unread_count}</Text>
                    </View>
                  ) : (
                    <View style={{ height: 22 }} />
                  )}
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>
    </StScreen>
  );
}
