import { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Image, ImageBackground, KeyboardAvoidingView, Linking, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { MIcon } from '@/components/MIcon';
import { StHeader } from '@/components/st/StHeader';
import { useMessages } from '@/features/messaging/useMessages';
import { useSendMessage } from '@/features/messaging/useSendMessage';
import { formatSlot } from '@/lib/format';
import { mapsUrl } from '@/lib/location';
import { pickAndUploadPortfolioMedia } from '@/lib/storage';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import { useTheme } from '@/theme/useTheme';
import type { Message, Profile } from '@/lib/database.types';

type Member = { profile_id: string; last_read_at: string; profiles: Profile };
type ProjectInfo = {
  title: string;
  status: string;
  scheduled_date: string | null;
  scheduled_time: string | null;
  location: string | null;
  team_size: number;
  accepted_count: number;
  creator_id: string;
  applications: { applicant_id: string; role: string | null; status: string }[];
};

function useConversationInfo(conversationId?: string) {
  return useQuery({
    queryKey: ['conversation-info', conversationId],
    enabled: !!conversationId,
    queryFn: async () => {
      const [conv, members] = await Promise.all([
        supabase.from('conversations').select('id, title, collaboration_id').eq('id', conversationId as string).maybeSingle(),
        supabase.from('conversation_members').select('profile_id, last_read_at, profiles(*)').eq('conversation_id', conversationId as string),
      ]);
      const conversation = conv.data as { id: string; title: string | null; collaboration_id: string | null } | null;
      let project: ProjectInfo | null = null;
      if (conversation?.collaboration_id) {
        const { data } = await supabase
          .from('collaborations')
          .select('title, status, scheduled_date, scheduled_time, location, team_size, accepted_count, creator_id, applications(applicant_id, role, status)')
          .eq('id', conversation.collaboration_id)
          .maybeSingle();
        project = data as unknown as ProjectInfo | null;
      }
      return { conversation, members: (members.data ?? []) as unknown as Member[], project };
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

// One OpenStreetMap tile centred near the meeting point, used as the little map snapshot of the card.
function tileUrl(lat: number, lng: number, z = 16) {
  const n = 2 ** z;
  const x = Math.floor(((lng + 180) / 360) * n);
  const y = Math.floor(((1 - Math.log(Math.tan((lat * Math.PI) / 180) + 1 / Math.cos((lat * Math.PI) / 180)) / Math.PI) / 2) * n);
  return `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
}

type Row = { type: 'day'; key: string; label: string } | { type: 'msg'; key: string; m: Message };

const dayLabel = (iso: string) => {
  const d = new Date(iso);
  const t = new Date();
  const diff = Math.round((new Date(t.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 86400000);
  if (diff === 0) return "Aujourd'hui";
  if (diff === 1) return 'Hier';
  return d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
};
const hhmm = (iso: string) => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

export default function Chat() {
  const { colors, st, shadows } = useTheme();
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
  const [bannerOpen, setBannerOpen] = useState(true);
  const listRef = useRef<FlatList<Row>>(null);

  const isGroup = !!info?.conversation?.collaboration_id;
  const project = info?.project;
  const others = (info?.members ?? []).filter((m) => m.profile_id !== myId);
  const other = !isGroup ? others[0] : undefined;
  const memberOf = (profileId: string) => info?.members.find((m) => m.profile_id === profileId)?.profiles;
  const roleOf = (profileId: string): string | null => {
    if (!project) return null;
    if (profileId === project.creator_id) return 'Organisateur';
    return project.applications.find((a) => a.applicant_id === profileId && a.status === 'accepted')?.role ?? null;
  };
  const collabId = info?.conversation?.collaboration_id;
  const lastCount = messages?.length ?? 0;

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
      setError((e as { message?: string }).message ?? 'Message non envoyé.');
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
      setError(e instanceof Error ? e.message : 'Envoi impossible.');
    } finally {
      setUploading(false);
    }
  };

  const lastMine = [...(messages ?? [])].reverse().find((m) => m.sender_id === myId && m.kind === 'text');
  const seen = other && lastMine ? new Date(other.last_read_at).getTime() >= new Date(lastMine.created_at).getTime() : false;

  // Insert a day separator before the first message of each day.
  const rows = useMemo(() => {
    const out: Row[] = [];
    let last = '';
    for (const m of messages ?? []) {
      const d = new Date(m.created_at).toDateString();
      if (d !== last) {
        out.push({ type: 'day', key: `d-${d}`, label: dayLabel(m.created_at) });
        last = d;
      }
      out.push({ type: 'msg', key: m.id, m });
    }
    return out;
  }, [messages]);

  const confirmedTeam = project ? `${project.accepted_count + 1}/${project.team_size + 1}` : null;
  const teamMembers = (info?.members ?? []).slice(0, 3);
  const headerTitle = isGroup ? 'Discussion Projet' : other?.profiles.full_name ?? '…';

  const Avatar36 = ({ p }: { p?: Profile }) => (
    <View style={{ width: 36, height: 36, borderRadius: 18, overflow: 'hidden', backgroundColor: colors.primaryFixed, alignItems: 'center', justifyContent: 'center' }}>
      {p?.avatar_url ? <Image source={{ uri: p.avatar_url }} style={{ width: 36, height: 36 }} /> : <Text style={[st.type.labelMd, { color: colors.onPrimaryFixed }]}>{p?.full_name?.charAt(0)}</Text>}
    </View>
  );
  const RolePill = ({ label, tone }: { label: string; tone: 'primary' | 'secondary' }) => (
    <View style={{ backgroundColor: tone === 'primary' ? colors.primaryFixed : colors.secondaryFixed, borderRadius: st.radius.full, paddingHorizontal: 8, paddingVertical: 2 }}>
      <Text style={[st.type.labelSm, { color: tone === 'primary' ? colors.onPrimaryFixed : colors.onSecondaryFixed }]}>{label}</Text>
    </View>
  );

  const header = (
    <View>
      <StHeader
        title={headerTitle}
        back
        actions={[
          {
            icon: 'more_vert',
            onPress: () => (isGroup && collabId ? router.push(`/project/${collabId}`) : other ? router.push(`/report/${other.profile_id}`) : undefined),
          },
        ]}
      />
      {isGroup && project ? (
        <View style={[{ paddingHorizontal: st.gutter, paddingTop: st.space.xs, paddingBottom: st.space.sm, backgroundColor: colors.surfaceLowest, gap: st.space.xs }, shadows.card]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: st.space.xs, flex: 1 }}>
              <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: colors.primaryContainer, alignItems: 'center', justifyContent: 'center' }}>
                <MIcon name="movie" size={16} color="#FFFBFF" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[st.type.labelSm, { color: colors.onSurfaceVariant, textTransform: 'uppercase', letterSpacing: 1 }]}>{project.status === 'completed' ? 'Projet terminé' : 'Projet en cours'}</Text>
                <Text style={[st.type.headlineSm, { color: colors.onSurface }]} numberOfLines={1}>
                  {project.title}
                </Text>
              </View>
            </View>
            <Pressable onPress={() => setBannerOpen((v) => !v)} style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: colors.surfaceContainer, alignItems: 'center', justifyContent: 'center' }}>
              <MIcon name={bannerOpen ? 'expand_less' : 'expand_more'} size={18} color={colors.onSurface} />
            </Pressable>
          </View>
          {bannerOpen ? (
            <View style={{ gap: st.space.xs }}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: st.space.xs, paddingTop: st.space['2xs'] }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.secondaryFixed, borderRadius: st.radius.full, paddingHorizontal: 10, paddingVertical: 4 }}>
                  <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.secondary }} />
                  <Text style={[st.type.labelMd, { color: colors.onSecondaryFixed }]}>Équipe confirmée ({confirmedTeam})</Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.surfaceContainer, borderRadius: st.radius.full, paddingHorizontal: 10, paddingVertical: 4 }}>
                  <MIcon name="schedule" size={14} color={colors.onSurfaceVariant} />
                  <Text style={[st.type.labelMd, { color: colors.onSurfaceVariant }]} numberOfLines={1}>
                    {formatSlot(project.scheduled_date, project.scheduled_time)}
                    {project.location ? ` • ${project.location}` : ''}
                  </Text>
                </View>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: st.space['2xs'] }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: st.space.xs, flex: 1 }}>
                  <View style={{ flexDirection: 'row' }}>
                    {teamMembers.map((m, i) => (
                      <View key={m.profile_id} style={{ width: 28, height: 28, borderRadius: 14, marginLeft: i === 0 ? 0 : -8, borderWidth: 2, borderColor: '#FFFFFF', overflow: 'hidden', backgroundColor: colors.primaryFixed, alignItems: 'center', justifyContent: 'center' }}>
                        {m.profiles.avatar_url ? <Image source={{ uri: m.profiles.avatar_url }} style={{ width: 28, height: 28 }} /> : <Text style={[st.type.labelSm, { color: colors.onPrimaryFixed }]}>{m.profiles.full_name.charAt(0)}</Text>}
                      </View>
                    ))}
                  </View>
                  <Text style={[st.type.bodySm, { color: colors.onSurfaceVariant, flex: 1 }]} numberOfLines={1}>
                    {(info?.members ?? []).map((m) => `${m.profiles.full_name.split(' ')[0]}`).slice(0, 3).join(' & ')}
                  </Text>
                </View>
                <Pressable onPress={() => collabId && router.push(`/project/${collabId}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.surfaceHigh, borderRadius: st.radius.full, paddingHorizontal: 12, paddingVertical: 6 }}>
                  <Text style={[st.type.labelMd, { color: colors.onSurface }]}>Détails du projet</Text>
                  <MIcon name="arrow_forward" size={14} color={colors.onSurface} />
                </Pressable>
              </View>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.background }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {header}
      <FlatList
        ref={listRef}
        style={{ flex: 1 }}
        data={rows}
        keyExtractor={(r) => r.key}
        contentContainerStyle={{ paddingHorizontal: st.gutter, paddingVertical: st.space.md, gap: st.space.md }}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
        renderItem={({ item: row }) => {
          if (row.type === 'day') {
            return (
              <View style={{ alignItems: 'center' }}>
                <View style={{ backgroundColor: colors.surfaceHigh, borderRadius: st.radius.full, paddingHorizontal: 12, paddingVertical: 4 }}>
                  <Text style={[st.type.labelSm, { color: colors.onSurfaceVariant, fontFamily: 'PlusJakartaSans_500Medium' }]}>{row.label}</Text>
                </View>
              </View>
            );
          }
          const item = row.m;
          const mine = item.sender_id === myId;

          if (item.kind === 'system') {
            return (
              <View style={[{ flexDirection: 'row', alignItems: 'flex-start', gap: st.space.xs, backgroundColor: colors.surfaceLow, borderRadius: st.radius.xl, padding: st.space.sm }, shadows.card]}>
                <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: colors.secondaryFixed, alignItems: 'center', justifyContent: 'center' }}>
                  <MIcon name="verified_user" size={18} color={colors.secondary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[st.type.labelSm, { color: colors.secondary }]}>SYSTÈME CREW</Text>
                  <Text style={[st.type.bodySm, { color: colors.onSurface }]}>{item.content} 🎉</Text>
                </View>
              </View>
            );
          }

          if (item.kind === 'meeting') {
            const meta = item.meta as { meeting_at?: string; address?: string; name?: string; latitude?: number; longitude?: number } | null;
            const cal = calendarUrl(project?.title ?? 'Tournage CREW', meta?.meeting_at, meta?.address);
            const hasGeo = meta?.latitude != null && meta?.longitude != null;
            const when = meta?.meeting_at
              ? new Date(meta.meeting_at).toLocaleString('fr-FR', { weekday: 'long', hour: '2-digit', minute: '2-digit' }).replace(',', ' •').replace(/(\d{2}):(\d{2})/, '$1h$2').replace(/(\d{2}):(\d{2})/, '$1h$2')
              : null;
            return (
              <View style={[{ backgroundColor: colors.surfaceLowest, borderRadius: st.radius.xl, padding: 16, gap: st.space.sm }, shadows.floating]}>
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: st.space.xs, flex: 1 }}>
                    <View style={{ width: 40, height: 40, borderRadius: st.radius.xl, backgroundColor: colors.primaryFixed, alignItems: 'center', justifyContent: 'center' }}>
                      <MIcon name="event" size={24} color={colors.primary} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[st.type.labelSm, { color: colors.primary, textTransform: 'uppercase', letterSpacing: 0.6 }]}>Point de rassemblement</Text>
                      <Text style={[st.type.headlineSm, { color: colors.onSurface }]}>Rendez-vous fixé</Text>
                    </View>
                  </View>
                  <View style={{ backgroundColor: colors.surfaceContainer, borderRadius: st.radius.full, paddingHorizontal: 8, paddingVertical: 4 }}>
                    <Text style={[st.type.labelSm, { color: colors.onSurface, fontFamily: 'PlusJakartaSans_500Medium' }]}>Confirmé</Text>
                  </View>
                </View>
                <View style={{ backgroundColor: colors.surfaceLow, borderRadius: st.radius.lg, padding: 12, gap: 6 }}>
                  {when ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <MIcon name="schedule" size={18} color={colors.primary} />
                      <Text style={[st.type.labelLg, { color: colors.onSurface, textTransform: 'capitalize' }]}>{when}</Text>
                    </View>
                  ) : null}
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <MIcon name="location_on" size={18} color={colors.secondary} />
                    <Text style={[st.type.bodyMd, { color: colors.onSurfaceVariant, flex: 1 }]}>{meta?.name ? `${meta.name} · ` : ''}{meta?.address}</Text>
                  </View>
                </View>
                {hasGeo ? (
                  <Pressable onPress={() => Linking.openURL(mapsUrl(meta!.latitude as number, meta!.longitude as number, meta!.name ?? meta!.address))} style={{ height: 96, borderRadius: st.radius.lg, overflow: 'hidden', backgroundColor: colors.surfaceContainer, justifyContent: 'flex-end' }}>
                    <ImageBackground source={{ uri: tileUrl(meta!.latitude as number, meta!.longitude as number) }} style={{ position: 'absolute', width: '100%', height: '100%' }} resizeMode="cover" />
                    <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 48, backgroundColor: 'rgba(0,0,0,0.5)' }} />
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, padding: 8 }}>
                      <MIcon name="map" size={14} color="#FFFFFF" />
                      <Text style={[st.type.labelSm, { color: '#FFFFFF' }]}>Ouvrir l'itinéraire GPS</Text>
                    </View>
                  </Pressable>
                ) : null}
                {cal ? (
                  <Pressable onPress={() => Linking.openURL(cal)} style={[{ height: 48, borderRadius: st.radius.xl, backgroundColor: colors.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }, shadows.card]}>
                    <MIcon name="event" size={18} color={colors.primaryText} />
                    <Text style={[st.type.labelLg, { color: colors.primaryText }]}>Ajouter à mon agenda 📅</Text>
                  </Pressable>
                ) : null}
              </View>
            );
          }

          const sender = memberOf(item.sender_id);
          const role = roleOf(item.sender_id);
          const bubbleText = mine ? '#FFFFFF' : colors.onSurface;
          const content = (
            <View
              style={[
                {
                  backgroundColor: mine ? colors.secondary : colors.surfaceLowest,
                  borderRadius: 16,
                  borderTopLeftRadius: mine ? 16 : 4,
                  borderTopRightRadius: mine ? 4 : 16,
                  padding: 14,
                  gap: st.space.xs,
                },
                shadows.card,
              ]}
            >
              {item.attachment_url && item.attachment_type === 'image' ? <Image source={{ uri: item.attachment_url }} style={{ width: 220, height: 220, borderRadius: st.radius.xl }} /> : null}
              {item.attachment_url && item.attachment_type === 'video' ? (
                <Pressable onPress={() => Linking.openURL(item.attachment_url as string)} style={{ flexDirection: 'row', alignItems: 'center', gap: st.space.xs }}>
                  <MIcon name="play_circle" size={28} color={mine ? '#FFF' : colors.secondary} />
                  <Text style={[st.type.labelLg, { color: bubbleText }]}>Voir la vidéo</Text>
                </Pressable>
              ) : null}
              {item.kind === 'invite' ? (
                <View style={{ gap: 2 }}>
                  <Text style={[st.type.labelSm, { color: mine ? 'rgba(255,255,255,0.8)' : colors.primary }]}>INVITATION À CRÉER</Text>
                  <Pressable onPress={() => router.push(`/project/${(item.meta as { collaboration_id?: string } | null)?.collaboration_id}`)}>
                    <Text style={[st.type.labelLg, { color: mine ? '#FFF' : colors.secondary, textDecorationLine: 'underline' }]}>{(item.meta as { title?: string } | null)?.title ?? 'Voir le besoin'}</Text>
                  </Pressable>
                </View>
              ) : null}
              {item.content ? <Text style={[st.type.bodyMd, { color: bubbleText, lineHeight: 22 }]}>{item.content}</Text> : null}
            </View>
          );

          if (mine) {
            return (
              <View style={{ alignSelf: 'flex-end', alignItems: 'flex-end', maxWidth: '88%', gap: 4 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginRight: 4 }}>
                  <Text style={[st.type.labelSm, { color: colors.onSurfaceVariant, fontFamily: 'PlusJakartaSans_400Regular' }]}>{hhmm(item.created_at)}</Text>
                  {role ? <RolePill label={role} tone="secondary" /> : null}
                  <Text style={[st.type.labelMd, { color: colors.onSurface, fontFamily: 'PlusJakartaSans_700Bold' }]}>Moi</Text>
                </View>
                {content}
                {item.id === lastMine?.id ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginRight: 4 }}>
                    <Text style={[st.type.labelSm, { color: colors.onSurfaceVariant, fontFamily: 'PlusJakartaSans_400Regular' }]}>{!isGroup && seen ? 'Lu' : 'Délivré'}</Text>
                    <MIcon name="done_all" size={14} color={!isGroup && seen ? colors.secondary : colors.outline} />
                  </View>
                ) : null}
              </View>
            );
          }
          return (
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: st.space.xs, maxWidth: '88%' }}>
              <Avatar36 p={sender} />
              <View style={{ gap: 4, flexShrink: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginLeft: 4 }}>
                  <Text style={[st.type.labelMd, { color: colors.onSurface, fontFamily: 'PlusJakartaSans_700Bold' }]}>{sender?.full_name?.split(' ').map((w, i) => (i === 0 ? w : `${w.charAt(0)}.`)).join(' ')}</Text>
                  {role ? <RolePill label={role} tone={role === 'Organisateur' ? 'primary' : 'secondary'} /> : null}
                  <Text style={[st.type.labelSm, { color: colors.onSurfaceVariant, fontFamily: 'PlusJakartaSans_400Regular' }]}>{hhmm(item.created_at)}</Text>
                </View>
                {content}
              </View>
            </View>
          );
        }}
        ListEmptyComponent={!isLoading ? <Text style={[st.type.bodyMd, { color: colors.onSurfaceVariant, textAlign: 'center', marginTop: st.space.xl }]}>Dis bonjour 👋</Text> : null}
      />

      {isGroup ? (
        <View style={{ flexDirection: 'row', gap: st.space.xs, paddingHorizontal: st.gutter, paddingVertical: st.space.xs }}>
          <Pressable onPress={() => setDraft("Je propose d'ajuster l'horaire à ")} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.secondaryFixed, borderRadius: st.radius.full, paddingHorizontal: 14, paddingVertical: 8 }}>
            <MIcon name="schedule_send" size={16} color={colors.primary} />
            <Text style={[st.type.labelMd, { color: colors.onSecondaryFixed }]}>Proposer un ajustement d'horaire</Text>
          </Pressable>
          <Pressable onPress={() => collabId && router.push(`/project/${collabId}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.secondaryFixed, borderRadius: st.radius.full, paddingHorizontal: 14, paddingVertical: 8 }}>
            <MIcon name="checklist" size={16} color={colors.secondary} />
            <Text style={[st.type.labelMd, { color: colors.onSecondaryFixed }]}>Checklist matos</Text>
          </Pressable>
        </View>
      ) : null}
      {error ? <Text style={[st.type.bodySm, { color: colors.danger, paddingHorizontal: st.gutter }]}>{error}</Text> : null}

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: st.space.xs, paddingHorizontal: st.gutter, paddingTop: st.space.xs, paddingBottom: st.space.md, backgroundColor: colors.background }}>
        <Pressable onPress={onAttach} disabled={uploading} style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: colors.secondaryFixed, alignItems: 'center', justifyContent: 'center' }}>
          <MIcon name={uploading ? 'hourglass_empty' : 'attach_file'} size={22} color={colors.secondary} />
        </Pressable>
        <View style={[{ flex: 1, flexDirection: 'row', alignItems: 'center', height: 48, borderRadius: st.radius.full, backgroundColor: colors.surfaceLowest, paddingHorizontal: 16 }, shadows.card]}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={onSend}
            returnKeyType="send"
            placeholder={isGroup ? 'Message à la CREW…' : 'Écrire un message…'}
            placeholderTextColor={colors.outline}
            style={[st.type.bodyMd, { flex: 1, color: colors.onSurface, height: 48, outlineWidth: 0 } as object]}
          />
          <MIcon name="tag_faces" size={22} color={colors.outline} />
        </View>
        <Pressable onPress={onSend} style={[{ width: 48, height: 48, borderRadius: 24, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }, shadows.floating]}>
          <MIcon name="send" size={20} color={colors.primaryText} />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}
