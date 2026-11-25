import { useEffect, useRef, useState } from 'react';
import { FlatList, Image, KeyboardAvoidingView, Linking, Platform, Pressable, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Avatar } from '@/components/Avatar';
import { BackBar } from '@/components/BackBar';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { Icon } from '@/components/Icon';
import { Input } from '@/components/Input';
import { Screen } from '@/components/Screen';
import { useMessages } from '@/features/messaging/useMessages';
import { useSendMessage } from '@/features/messaging/useSendMessage';
import { mapsUrl } from '@/lib/location';
import { pickAndUploadPortfolioMedia } from '@/lib/storage';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import { useTheme } from '@/theme/useTheme';
import type { Message, Profile } from '@/lib/database.types';

type Member = { profile_id: string; last_read_at: string; profiles: Profile };

function useConversationInfo(conversationId?: string) {
  return useQuery({
    queryKey: ['conversation-info', conversationId],
    enabled: !!conversationId,
    queryFn: async () => {
      const [conv, members] = await Promise.all([
        supabase.from('conversations').select('id, title, collaboration_id').eq('id', conversationId as string).maybeSingle(),
        supabase.from('conversation_members').select('profile_id, last_read_at, profiles(*)').eq('conversation_id', conversationId as string),
      ]);
      return {
        conversation: conv.data as { id: string; title: string | null; collaboration_id: string | null } | null,
        members: (members.data ?? []) as unknown as Member[],
      };
    },
    refetchInterval: 15_000,
  });
}

function calendarUrl(title: string, iso?: string, address?: string) {
  if (!iso) return null;
  const start = new Date(iso);
  const end = new Date(start.getTime() + 2 * 3600000);
  const f = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, '');
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(title)}&dates=${f(start)}/${f(end)}&location=${encodeURIComponent(address ?? '')}`;
}

export default function Chat() {
  const { colors, spacing, radius, typography } = useTheme();
  const router = useRouter();
  const qc = useQueryClient();
  const { id } = useLocalSearchParams<{ id: string }>();
  const myId = useAuthStore((s) => s.session?.user.id);
  const { data: messages, isLoading } = useMessages(id);
  const { data: info } = useConversationInfo(id);
  const send = useSendMessage(id ?? '');
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const listRef = useRef<FlatList<Message>>(null);

  const isGroup = !!info?.conversation?.collaboration_id;
  const others = (info?.members ?? []).filter((m) => m.profile_id !== myId);
  const other = !isGroup ? others[0] : undefined;
  const title = isGroup ? info?.conversation?.title ?? 'Projet' : other?.profiles.full_name ?? '…';
  const nameOf = (profileId: string) => info?.members.find((m) => m.profile_id === profileId)?.profiles.full_name ?? '';
  const lastCount = messages?.length ?? 0;

  // Mark as read when opening and whenever new messages arrive.
  useEffect(() => {
    if (!id || !lastCount) return;
    supabase.rpc('mark_conversation_read', { p_conv: id }).then(() => qc.invalidateQueries({ queryKey: ['conversations'] }));
  }, [id, lastCount, qc]);

  const onSend = async () => {
    const content = draft.trim();
    if (!content) return;
    setDraft('');
    setError(null);
    try {
      await send.mutateAsync(content);
      listRef.current?.scrollToEnd({ animated: true });
    } catch (e) {
      setDraft(content);
      setError((e as { message?: string }).message ?? "Message non envoyé.");
    }
  };

  const onAttach = async () => {
    if (!myId) return;
    setUploading(true);
    setError(null);
    try {
      const media = await pickAndUploadPortfolioMedia(myId);
      if (media) await send.mutateAsync({ content: '', attachment: { url: media.url, type: media.mediaType === 'video' ? 'video' : 'image' } });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Envoi impossible.");
    } finally {
      setUploading(false);
    }
  };

  const lastMine = [...(messages ?? [])].reverse().find((m) => m.sender_id === myId && m.kind === 'text');
  const seen = other && lastMine ? new Date(other.last_read_at).getTime() >= new Date(lastMine.created_at).getTime() : false;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <Screen>
        <BackBar
          title={title}
          overline={isGroup ? 'Discussion projet' : 'Message'}
          right={
            isGroup ? (
              <Button label="Détails" size="sm" variant="secondary" iconRight="arrow-forward" onPress={() => router.push(`/project/${info?.conversation?.collaboration_id}`)} />
            ) : other ? (
              <Pressable onPress={() => router.push(`/collab/${other.profile_id}`)}>
                <Avatar name={other.profiles.full_name} uri={other.profiles.avatar_url} size={36} />
              </Pressable>
            ) : undefined
          }
        />

        <FlatList
          ref={listRef}
          style={{ flex: 1, marginTop: spacing.sm }}
          data={messages ?? []}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ gap: spacing.sm, paddingBottom: spacing.md }}
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
          renderItem={({ item }) => {
            const mine = item.sender_id === myId;

            if (item.kind === 'system') {
              return (
                <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center', backgroundColor: colors.secondarySoft, borderRadius: radius.md, padding: spacing.md }}>
                  <Icon name="shield-checkmark" size={18} color={colors.secondary} />
                  <Text style={[typography.caption, { color: colors.text, flex: 1 }]}>{item.content}</Text>
                </View>
              );
            }

            if (item.kind === 'meeting') {
              const meta = item.meta as { meeting_at?: string; address?: string; name?: string; latitude?: number; longitude?: number } | null;
              const cal = calendarUrl(title, meta?.meeting_at, meta?.address);
              return (
                <View style={{ backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.md, gap: spacing.sm }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                    <Icon name="calendar" size={20} color={colors.primary} />
                    <View style={{ flex: 1 }}>
                      <Text style={[typography.micro, { color: colors.primary }]}>POINT DE RASSEMBLEMENT</Text>
                      <Text style={[typography.subtitle, { color: colors.text }]}>Rendez-vous fixé</Text>
                    </View>
                  </View>
                  <View style={{ backgroundColor: colors.surfaceAlt, borderRadius: radius.md, padding: spacing.md, gap: 4 }}>
                    {meta?.meeting_at ? (
                      <Text style={[typography.bodyStrong, { color: colors.text }]}>
                        {new Date(meta.meeting_at).toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}
                      </Text>
                    ) : null}
                    <Text style={[typography.body, { color: colors.textMuted }]}>{meta?.name ? `${meta.name} · ` : ''}{meta?.address}</Text>
                  </View>
                  {meta?.latitude != null && meta?.longitude != null ? (
                    <Button label="Ouvrir l'itinéraire" icon="navigate" size="sm" variant="secondary" onPress={() => Linking.openURL(mapsUrl(meta.latitude as number, meta.longitude as number, meta.name ?? meta.address))} />
                  ) : null}
                  {cal ? <Button label="Ajouter à mon agenda" icon="calendar-outline" size="sm" onPress={() => Linking.openURL(cal)} /> : null}
                </View>
              );
            }

            return (
              <View style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '82%', gap: 2 }}>
                {isGroup && !mine ? <Text style={[typography.label, { color: colors.textMuted }]}>{nameOf(item.sender_id)}</Text> : null}
                <View
                  style={{
                    backgroundColor: mine ? colors.secondary : colors.surface,
                    borderWidth: mine ? 0 : 1,
                    borderColor: colors.border,
                    borderRadius: radius.lg,
                    borderBottomRightRadius: mine ? 4 : radius.lg,
                    borderBottomLeftRadius: mine ? radius.lg : 4,
                    padding: spacing.md,
                    gap: spacing.sm,
                  }}
                >
                  {item.attachment_url && item.attachment_type === 'image' ? (
                    <Image source={{ uri: item.attachment_url }} style={{ width: 220, height: 220, borderRadius: radius.md }} />
                  ) : null}
                  {item.attachment_url && item.attachment_type === 'video' ? (
                    <Pressable onPress={() => Linking.openURL(item.attachment_url as string)} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                      <Icon name="play-circle" size={28} color={mine ? '#FFF' : colors.secondary} />
                      <Text style={[typography.bodyStrong, { color: mine ? '#FFF' : colors.text }]}>Voir la vidéo</Text>
                    </Pressable>
                  ) : null}
                  {item.kind === 'invite' ? (
                    <View style={{ gap: spacing.xs }}>
                      <Text style={[typography.micro, { color: mine ? '#FFFFFFCC' : colors.primary }]}>INVITATION À CRÉER</Text>
                      <Pressable onPress={() => router.push(`/project/${(item.meta as { collaboration_id?: string } | null)?.collaboration_id}`)}>
                        <Text style={[typography.bodyStrong, { color: mine ? '#FFF' : colors.secondary, textDecorationLine: 'underline' }]}>
                          {(item.meta as { title?: string } | null)?.title ?? 'Voir le besoin'}
                        </Text>
                      </Pressable>
                    </View>
                  ) : null}
                  {item.content ? <Text style={[typography.body, { color: mine ? '#FFFFFF' : colors.text }]}>{item.content}</Text> : null}
                </View>
                <Text style={[typography.micro, { color: colors.textSubtle, alignSelf: mine ? 'flex-end' : 'flex-start' }]}>
                  {new Date(item.created_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                  {mine && item.id === lastMine?.id && !isGroup ? (seen ? ' · Lu' : ' · Envoyé') : ''}
                </Text>
              </View>
            );
          }}
          ListEmptyComponent={
            !isLoading ? <Text style={[typography.caption, { color: colors.textMuted, textAlign: 'center', marginTop: spacing.xl }]}>Dis bonjour 👋</Text> : null
          }
        />

        {isGroup ? (
          <View style={{ flexDirection: 'row', gap: spacing.sm, paddingVertical: spacing.xs }}>
            <Chip label="Proposer un ajustement d'horaire" icon="time-outline" onPress={() => setDraft("Je propose d'ajuster l'horaire à ")} />
            <Chip label="Checklist matos" icon="list-outline" onPress={() => router.push(`/project/${info?.conversation?.collaboration_id}`)} />
          </View>
        ) : null}
        {error ? <Text style={[typography.caption, { color: colors.danger }]}>{error}</Text> : null}

        <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center', paddingTop: spacing.sm }}>
          <Pressable onPress={onAttach} disabled={uploading} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.secondarySoft, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={uploading ? 'hourglass-outline' : 'attach'} size={22} color={colors.secondary} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Input placeholder="Écrire un message…" value={draft} onChangeText={setDraft} onSubmitEditing={onSend} returnKeyType="send" />
          </View>
          <Pressable onPress={onSend} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="send" size={20} color="#FFF" />
          </Pressable>
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}
