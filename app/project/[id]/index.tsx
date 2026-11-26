import { useState } from 'react';
import { ActivityIndicator, Image, Linking, Pressable, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Avatar } from '@/components/Avatar';
import { BackBar } from '@/components/BackBar';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { FavoriteButton } from '@/components/FavoriteButton';
import { Icon } from '@/components/Icon';
import { Input } from '@/components/Input';
import { Screen } from '@/components/Screen';
import { SectionHeader } from '@/components/SectionHeader';
import { StarPicker } from '@/components/StarPicker';
import { TYPE_LABEL } from '@/components/cards/ProjectCard';
import { useAddPortfolioItem } from '@/features/portfolio/usePortfolio';
import {
  useCompletions,
  useLogistics,
  useMyApplication,
  useProject,
  useProjectConversation,
  useProjectMutations,
  useTasks,
  useTeam,
} from '@/features/projects/useProjects';
import { formatWhen } from '@/lib/format';
import { mapsUrl } from '@/lib/location';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import { useTheme } from '@/theme/useTheme';
import { safeBack } from '@/lib/nav';

const STATUS: Record<string, { label: string; tone: 'neutral' | 'info' | 'success' | 'collab' | 'danger' }> = {
  draft: { label: 'Brouillon', tone: 'neutral' },
  open: { label: 'Candidatures ouvertes', tone: 'collab' },
  matched: { label: 'Équipe confirmée', tone: 'info' },
  completed: { label: 'Tournage terminé', tone: 'success' },
  cancelled: { label: 'Annulé', tone: 'danger' },
};

function daysUntil(date?: string | null) {
  if (!date) return null;
  const d = Math.ceil((new Date(`${date}T00:00:00`).getTime() - Date.now()) / 86400000);
  return d;
}

function calendarUrl(title: string, date?: string | null, time?: string | null, address?: string | null, minutes = 120) {
  if (!date) return null;
  const start = new Date(`${date}T${time ?? '10:00'}:00`);
  const end = new Date(start.getTime() + minutes * 60000);
  const f = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, '');
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(title)}&dates=${f(start)}/${f(end)}&location=${encodeURIComponent(address ?? '')}`;
}

export default function ProjectDetail() {
  const { colors, spacing, radius, typography } = useTheme();
  const router = useRouter();
  const qc = useQueryClient();
  const { id } = useLocalSearchParams<{ id: string }>();
  const myId = useAuthStore((s) => s.session?.user.id);
  const { data: project, isLoading } = useProject(id);
  const { data: team } = useTeam(id);
  const { data: myApp } = useMyApplication(id);
  const { data: convId } = useProjectConversation(id);
  const isHost = !!project && project.creator_id === myId;
  const isMember = isHost || myApp?.status === 'accepted';
  const { data: logistics } = useLogistics(id, isMember);
  const { data: tasks } = useTasks(id, isMember);
  const { data: completions } = useCompletions(id, isMember);
  const m = useProjectMutations(id);
  const addPortfolio = useAddPortfolioItem();
  const [error, setError] = useState<string | null>(null);

  const startChat = useMutation({
    mutationFn: async () => {
      const { data, error: e } = await supabase.rpc('start_conversation', { other_profile_id: project?.creator_id });
      if (e) throw e;
      return data as string;
    },
    onSuccess: (convId2) => router.push(`/chat/${convId2}`),
  });

  if (isLoading) return <Screen><ActivityIndicator color={colors.primary} /></Screen>;
  if (!project) return <Screen><BackBar title="Projet" /><Text style={[typography.body, { color: colors.textMuted }]}>Projet introuvable ou non visible.</Text></Screen>;

  const status = STATUS[project.status] ?? STATUS.open;
  const placesOpen = Math.max(0, project.team_size - project.accepted_count);
  const days = daysUntil(project.scheduled_date);
  const host = project.profiles;
  const meValidated = !!myId && (completions ?? []).includes(myId);
  const totalMembers = 1 + project.accepted_count;
  const calendar = calendarUrl(project.title, project.scheduled_date, logistics?.meeting_at ? new Date(logistics.meeting_at).toTimeString().slice(0, 5) : project.scheduled_time?.slice(0, 5), logistics?.address ?? project.location, project.duration_minutes ?? 120);

  const act = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
    } catch (e) {
      const msg = (e as { message?: string }).message ?? 'Action impossible.';
      setError(msg.includes('team_full') ? "L'équipe est déjà complète." : msg);
    }
  };

  return (
    <Screen scroll>
      <BackBar
        title={project.title}
        overline={`Projet · #CRW-${project.id.slice(0, 4).toUpperCase()}`}
        right={project.status === 'open' || project.status === 'matched' ? <FavoriteButton collaborationId={project.id} /> : undefined}
      />

      {project.cover_url ? <Image source={{ uri: project.cover_url }} style={{ width: '100%', height: 180, borderRadius: radius.lg }} /> : null}

      <View style={{ gap: spacing.sm }}>
        <View style={{ flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap' }}>
          <Badge label={status.label} tone={status.tone} />
          <Badge label={TYPE_LABEL[project.collaboration_type] ?? 'Projet'} tone={project.collaboration_type === 'paid' ? 'success' : 'collab'} />
          {project.content_format ? <Badge label={project.content_format} tone="pro" /> : null}
        </View>
        <Text style={[typography.headline, { color: colors.text }]}>{project.title}</Text>
        {host ? (
          <Pressable onPress={() => router.push(`/collab/${host.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Avatar name={host.full_name} uri={host.avatar_url} size={34} />
            <View>
              <Text style={[typography.bodyStrong, { color: colors.text }]}>{host.full_name}</Text>
              <Text style={[typography.caption, { color: colors.textMuted }]}>
                @{host.username}
                {host.verification_level === 'super_creator' ? ' · Super Créateur' : host.verification_level === 'pro' ? ' · PRO vérifié' : ''}
              </Text>
            </View>
          </Pressable>
        ) : null}
      </View>

      {isMember && project.status === 'matched' && days != null && days >= 0 ? (
        <Card style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center', backgroundColor: colors.secondarySoft, borderColor: colors.secondarySoft }}>
          <Icon name="timer-outline" size={26} color={colors.secondary} />
          <View>
            <Text style={[typography.micro, { color: colors.secondary }]}>PROCHAINE ÉTAPE</Text>
            <Text style={[typography.subtitle, { color: colors.text }]}>{days === 0 ? "Tournage aujourd'hui" : `Tournage dans ${days} jour${days > 1 ? 's' : ''}`}</Text>
          </View>
        </Card>
      ) : null}

      <View style={{ gap: spacing.sm }}>
        <Info icon="calendar-outline" text={`${formatWhen(project.scheduled_date, project.scheduled_time)}${project.duration_minutes ? ` · ${Math.floor(project.duration_minutes / 60)}h${String(project.duration_minutes % 60).padStart(2, '0')}` : ''}`} />
        {project.location ? <Info icon="location-outline" text={`${project.location}${project.spots ? ` · Spot : ${project.spots.name}` : ''}`} /> : null}
        <Info icon="people-outline" text={`${project.team_size} créateur${project.team_size > 1 ? 's' : ''} recherché${project.team_size > 1 ? 's' : ''} · ${placesOpen} place${placesOpen > 1 ? 's' : ''} ouverte${placesOpen > 1 ? 's' : ''}`} />
      </View>

      {project.description ? (
        <Card style={{ gap: spacing.xs }}>
          <Text style={[typography.micro, { color: colors.textMuted }]}>CONCEPT & PITCH</Text>
          <Text style={[typography.bodyLg, { color: colors.text }]}>{project.description}</Text>
        </Card>
      ) : null}

      {project.roles_needed.length > 0 ? (
        <View style={{ gap: spacing.sm }}>
          <SectionHeader title="Rôles recherchés" />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {project.roles_needed.map((r) => <Badge key={r} label={r} tone="pro" />)}
          </View>
        </View>
      ) : null}

      {project.equipment_notes || project.equipment_tags.length ? (
        <Card style={{ gap: spacing.sm }}>
          <Text style={[typography.micro, { color: colors.textMuted }]}>MATÉRIEL & CONDITIONS</Text>
          {project.equipment_notes ? <Text style={[typography.body, { color: colors.text }]}>{project.equipment_notes}</Text> : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
            {project.equipment_tags.map((t) => <Badge key={t} label={t} tone="neutral" />)}
          </View>
        </Card>
      ) : null}

      {/* ---------------- team ---------------- */}
      {(team?.length ?? 0) > 0 || isHost ? (
        <View style={{ gap: spacing.sm }}>
          <SectionHeader title="Équipe confirmée" subtitle={`${project.accepted_count}/${project.team_size} créateurs`} />
          <Card style={{ gap: spacing.md }}>
            {host ? <Member name={host.full_name} avatar={host.avatar_url} role="Hôte · organisateur" onPress={() => router.push(`/collab/${host.id}`)} /> : null}
            {(team ?? []).map((t) => (
              <Member key={t.id} name={t.profiles?.full_name ?? '?'} avatar={t.profiles?.avatar_url ?? null} role={t.role ?? 'Équipe'} onPress={() => t.profiles && router.push(`/collab/${t.profiles.id}`)} />
            ))}
            {(team?.length ?? 0) === 0 ? <Text style={[typography.body, { color: colors.textMuted }]}>Personne n'a encore rejoint le projet.</Text> : null}
          </Card>
        </View>
      ) : null}

      {/* ---------------- member / host actions ---------------- */}
      {isMember && convId ? <Button label="Ouvrir le groupe de discussion" icon="chatbubbles" onPress={() => router.push(`/chat/${convId}`)} /> : null}

      {isMember && (project.status === 'matched' || project.status === 'completed') ? (
        <View style={{ gap: spacing.sm }}>
          <SectionHeader title="Logistique & rendez-vous" actionLabel={isHost && project.status === 'matched' ? 'Modifier' : undefined} onAction={() => router.push(`/project/${project.id}/logistics`)} />
          {logistics ? (
            <Card style={{ gap: spacing.md }}>
              <Text style={[typography.micro, { color: colors.textMuted }]}>POINT DE RENDEZ-VOUS</Text>
              <Text style={[typography.subtitle, { color: colors.text }]}>{logistics.meeting_name ?? logistics.address}</Text>
              <Text style={[typography.body, { color: colors.textMuted }]}>{logistics.address}</Text>
              {logistics.transit_note ? <Text style={[typography.caption, { color: colors.textMuted }]}>{logistics.transit_note}</Text> : null}
              {logistics.meeting_at ? <Info icon="time-outline" text={new Date(logistics.meeting_at).toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })} /> : null}
              {logistics.latitude != null && logistics.longitude != null ? (
                <Button label="Ouvrir dans Plans / Google Maps" icon="navigate" variant="secondary" onPress={() => Linking.openURL(mapsUrl(logistics.latitude as number, logistics.longitude as number, logistics.meeting_name ?? logistics.address))} />
              ) : null}
              {calendar ? <Button label="Ajouter à mon agenda" icon="calendar" variant="secondary" onPress={() => Linking.openURL(calendar)} /> : null}
              {logistics.schedule.length > 0 ? (
                <View style={{ gap: spacing.sm }}>
                  <Text style={[typography.micro, { color: colors.textMuted }]}>DÉROULÉ DU TOURNAGE</Text>
                  {logistics.schedule.map((s, i) => (
                    <View key={i} style={{ flexDirection: 'row', gap: spacing.md }}>
                      <Text style={[typography.bodyStrong, { color: s.highlight ? colors.primary : colors.secondary, width: 52 }]}>{s.time}</Text>
                      <View style={{ flex: 1 }}>
                        <Text style={[typography.bodyStrong, { color: colors.text }]}>{s.title}</Text>
                        {s.note ? <Text style={[typography.caption, { color: colors.textMuted }]}>{s.note}</Text> : null}
                      </View>
                    </View>
                  ))}
                </View>
              ) : null}
            </Card>
          ) : (
            <Card>
              <Text style={[typography.body, { color: colors.textMuted }]}>
                {isHost ? "Fixe le point de rendez-vous : il sera partagé avec l'équipe dans la discussion." : "L'organisateur n'a pas encore partagé le point de rendez-vous."}
              </Text>
              {isHost ? <View style={{ marginTop: spacing.sm }}><Button label="Définir la logistique" icon="location" onPress={() => router.push(`/project/${project.id}/logistics`)} /></View> : null}
            </Card>
          )}

          {(tasks?.length ?? 0) > 0 ? (
            <Card style={{ gap: spacing.sm }}>
              <Text style={[typography.micro, { color: colors.textMuted }]}>MATÉRIEL & TÂCHES RÉPARTIES</Text>
              {tasks?.map((t) => {
                const who = t.assignee_id === project.creator_id ? host?.full_name : team?.find((x) => x.applicant_id === t.assignee_id)?.profiles?.full_name;
                const mine = t.assignee_id === myId;
                return (
                  <Pressable
                    key={t.id}
                    disabled={!mine}
                    onPress={async () => {
                      await supabase.from('collaboration_tasks').update({ done: !t.done }).eq('id', t.id);
                      qc.invalidateQueries({ queryKey: ['project-tasks', id] });
                    }}
                    style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}
                  >
                    <Icon name={t.done ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={t.done ? colors.success : colors.textSubtle} />
                    <View style={{ flex: 1 }}>
                      <Text style={[typography.bodyStrong, { color: colors.text, textDecorationLine: t.done ? 'line-through' : 'none' }]}>{t.equipment}</Text>
                      <Text style={[typography.caption, { color: colors.textMuted }]}>{who ?? 'Non assigné'}{t.note ? ` · ${t.note}` : ''}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </Card>
          ) : null}
        </View>
      ) : null}

      {isMember && project.status === 'matched' ? (
        <Card style={{ gap: spacing.sm, backgroundColor: colors.secondarySoft, borderColor: colors.secondarySoft }}>
          <Text style={[typography.bodyStrong, { color: colors.text }]}>Validation & portfolio · +50 XP</Text>
          <Text style={[typography.body, { color: colors.textMuted }]}>
            Une fois la session terminée, chaque membre valide la fin du tournage. Quand tout le monde a validé ({completions?.length ?? 0}/{totalMembers}), le projet est clôturé et chacun gagne 50 XP.
          </Text>
          <Button
            label={meValidated ? 'Tu as validé le tournage' : 'Marquer le tournage comme terminé'}
            icon="flag"
            disabled={meValidated}
            loading={m.validate.isPending}
            onPress={() => act(() => m.validate.mutateAsync())}
          />
        </Card>
      ) : null}

      {isMember && project.status === 'completed' ? (
        <CompletedBlock
          projectId={project.id}
          title={project.title}
          members={[
            ...(host && host.id !== myId ? [{ id: host.id, name: host.full_name }] : []),
            ...(team ?? []).filter((t) => t.applicant_id !== myId).map((t) => ({ id: t.applicant_id, name: t.profiles?.full_name ?? '?' })),
          ]}
          onAddPortfolio={() =>
            act(() =>
              addPortfolio.mutateAsync({
                title: project.title,
                collaborationId: project.id,
                credits: [...(host && host.id !== myId ? [{ profileId: host.id, role: 'Organisateur' }] : []), ...(team ?? []).filter((t) => t.applicant_id !== myId).map((t) => ({ profileId: t.applicant_id, role: t.role }))],
              })
            )
          }
        />
      ) : null}

      {isHost ? (
        <View style={{ gap: spacing.sm }}>
          {project.status === 'draft' ? <Button label="Continuer la rédaction" icon="create-outline" onPress={() => router.push({ pathname: '/project/new', params: { draftId: project.id } })} /> : null}
          {project.status === 'open' || project.status === 'matched' ? <Button label="Gérer les candidatures" icon="people" onPress={() => router.push(`/project/${project.id}/applicants`)} /> : null}
          {project.status === 'open' && project.accepted_count >= 1 ? (
            <Button label="Confirmer l'équipe maintenant" icon="checkmark-done" variant="secondary" loading={m.confirmTeam.isPending} onPress={() => act(() => m.confirmTeam.mutateAsync())} />
          ) : null}
          {project.status === 'open' || project.status === 'matched' || project.status === 'draft' ? (
            <Button label="Annuler le projet" variant="ghost" onPress={() => act(async () => { await m.cancel.mutateAsync(); safeBack(router); })} />
          ) : null}
        </View>
      ) : null}

      {/* ---------------- visitor actions ---------------- */}
      {!isHost && project.status === 'open' && !isMember ? (
        <View style={{ gap: spacing.sm }}>
          {myApp ? (
            <Card style={{ gap: spacing.sm }}>
              <Text style={[typography.bodyStrong, { color: colors.text }]}>
                {myApp.status === 'pending' ? 'Candidature envoyée — en attente de réponse' : 'Ta candidature n’a pas été retenue'}
              </Text>
              {myApp.status === 'pending' ? <Button label="Retirer ma candidature" variant="ghost" onPress={() => act(() => m.withdraw.mutateAsync(myApp.id))} /> : null}
            </Card>
          ) : (
            <Button label="Postuler à ce besoin" icon="rocket" onPress={() => router.push(`/project/${project.id}/apply`)} />
          )}
          <Button label="Poser une question à l'organisateur" icon="chatbubble-ellipses-outline" variant="secondary" loading={startChat.isPending} onPress={() => startChat.mutate()} />
        </View>
      ) : null}
      {!isHost && project.status !== 'open' && !isMember ? (
        <Text style={[typography.body, { color: colors.textMuted }]}>Ce projet n'accepte plus de candidatures.</Text>
      ) : null}

      {!isHost ? (
        <Pressable onPress={() => router.push({ pathname: '/report/[id]', params: { id: project.creator_id, projectId: project.id } })}>
          <Text style={[typography.caption, { color: colors.textMuted, textAlign: 'center' }]}>⚑ Signaler ce projet ou son organisateur</Text>
        </Pressable>
      ) : null}

      {error ? <Text style={[typography.body, { color: colors.danger }]}>{error}</Text> : null}
    </Screen>
  );
}

function Info({ icon, text }: { icon: React.ComponentProps<typeof Icon>['name']; text: string }) {
  const { colors, spacing, typography } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
      <Icon name={icon} size={18} color={colors.secondary} />
      <Text style={[typography.body, { color: colors.text, flex: 1 }]}>{text}</Text>
    </View>
  );
}

function Member({ name, avatar, role, onPress }: { name: string; avatar: string | null; role: string; onPress: () => void }) {
  const { colors, spacing, typography } = useTheme();
  return (
    <Pressable onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
      <Avatar name={name} uri={avatar} size={40} />
      <View style={{ flex: 1 }}>
        <Text style={[typography.bodyStrong, { color: colors.text }]}>{name}</Text>
        <Text style={[typography.caption, { color: colors.textMuted }]}>{role}</Text>
      </View>
    </Pressable>
  );
}

function CompletedBlock({ projectId, members, onAddPortfolio }: { projectId: string; title: string; members: { id: string; name: string }[]; onAddPortfolio: () => void }) {
  const { colors, spacing, typography } = useTheme();
  const myId = useAuthStore((s) => s.session?.user.id);
  const { data: given, refetch } = useQuery({
    queryKey: ['my-collab-reviews', projectId, myId],
    queryFn: async () => {
      const { data } = await supabase.from('reviews').select('reviewee_id').eq('collaboration_id', projectId).eq('reviewer_id', myId as string);
      return new Set((data ?? []).map((r) => (r as { reviewee_id: string }).reviewee_id));
    },
  });
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [comments, setComments] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string | null>(null);

  const submit = async (id: string) => {
    setErr(null);
    const { error } = await supabase.from('reviews').insert({ collaboration_id: projectId, reviewer_id: myId, reviewee_id: id, rating: ratings[id], comment: comments[id]?.trim() || null });
    if (error) return setErr(error.message);
    refetch();
  };

  return (
    <View style={{ gap: spacing.md }}>
      <Card style={{ gap: spacing.sm }}>
        <Text style={[typography.bodyStrong, { color: colors.text }]}>Projet terminé 🎉</Text>
        <Text style={[typography.body, { color: colors.textMuted }]}>Ajoute le résultat à ton portfolio : les membres de l'équipe sont co-crédités.</Text>
        <Button label="Ajouter au portfolio" icon="add-circle" onPress={onAddPortfolio} />
      </Card>
      {members.length > 0 ? <SectionHeader title="Laisser un avis" /> : null}
      {members.map((member) =>
        given?.has(member.id) ? (
          <Text key={member.id} style={[typography.body, { color: colors.success }]}>✓ Avis envoyé pour {member.name}</Text>
        ) : (
          <Card key={member.id} style={{ gap: spacing.sm }}>
            <Text style={[typography.bodyStrong, { color: colors.text }]}>{member.name}</Text>
            <StarPicker value={ratings[member.id] ?? 0} onChange={(v) => setRatings((r) => ({ ...r, [member.id]: v }))} />
            <Input placeholder="Un mot sur la collaboration (optionnel)" value={comments[member.id] ?? ''} onChangeText={(v) => setComments((c) => ({ ...c, [member.id]: v }))} />
            <Button label="Envoyer l'avis" size="sm" disabled={!ratings[member.id]} onPress={() => submit(member.id)} />
          </Card>
        )
      )}
      {err ? <Text style={[typography.body, { color: colors.danger }]}>{err}</Text> : null}
    </View>
  );
}
