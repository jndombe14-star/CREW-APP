import { useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation } from '@tanstack/react-query';
import { Avatar } from '@/components/Avatar';
import { BackBar } from '@/components/BackBar';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Chip } from '@/components/Chip';
import { EmptyState } from '@/components/EmptyState';
import { Icon } from '@/components/Icon';
import { PortfolioThumbnail } from '@/components/PortfolioThumbnail';
import { Screen } from '@/components/Screen';
import { useProject, useProjectApplications, useProjectConversation, useProjectMutations } from '@/features/projects/useProjects';
import { formatWhen } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import { useTheme } from '@/theme/useTheme';

type Filter = 'all' | 'pending' | 'accepted';

export default function Applicants() {
  const { colors, spacing, radius, typography } = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const myId = useAuthStore((s) => s.session?.user.id);
  const { data: project } = useProject(id);
  const { data: apps, isLoading } = useProjectApplications(id);
  const { data: convId } = useProjectConversation(id);
  const m = useProjectMutations(id);
  const [filter, setFilter] = useState<Filter>('all');
  const [error, setError] = useState<string | null>(null);

  const dm = useMutation({
    mutationFn: async (profileId: string) => {
      const { data, error: e } = await supabase.rpc('start_conversation', { other_profile_id: profileId });
      if (e) throw e;
      return data as string;
    },
    onSuccess: (conv) => router.push(`/chat/${conv}`),
  });

  if (!project) return <Screen><ActivityIndicator color={colors.primary} /></Screen>;
  if (project.creator_id !== myId) return <Screen><BackBar title="Candidatures" /><Text style={[typography.body, { color: colors.textMuted }]}>Réservé à l'organisateur.</Text></Screen>;

  const all = apps ?? [];
  const list = all.filter((a) => (filter === 'all' ? true : a.status === filter));
  const pending = all.filter((a) => a.status === 'pending').length;
  const accepted = all.filter((a) => a.status === 'accepted').length;
  const full = project.accepted_count >= project.team_size;

  const decide = async (applicationId: string, status: 'accepted' | 'declined') => {
    setError(null);
    try {
      await m.review.mutateAsync({ applicationId, status });
    } catch (e) {
      const msg = (e as { message?: string }).message ?? '';
      setError(msg.includes('team_full') ? "L'équipe est déjà complète." : msg);
    }
  };

  return (
    <Screen scroll>
      <BackBar title="Candidatures" overline="Projet" />

      <Card style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
        {project.cover_url ? <Image source={{ uri: project.cover_url }} style={{ width: 64, height: 64, borderRadius: radius.md }} /> : null}
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[typography.bodyStrong, { color: colors.text }]} numberOfLines={2}>{project.title}</Text>
          <Text style={[typography.caption, { color: colors.textMuted }]}>{formatWhen(project.scheduled_date, project.scheduled_time)}</Text>
          <Text style={[typography.caption, { color: colors.secondary }]}>{accepted}/{project.team_size} confirmés · {all.length} reçue{all.length > 1 ? 's' : ''}</Text>
        </View>
      </Card>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
        <Chip label={`Toutes (${all.length})`} selected={filter === 'all'} onPress={() => setFilter('all')} />
        <Chip label={`En attente (${pending})`} selected={filter === 'pending'} onPress={() => setFilter('pending')} />
        <Chip label={`Acceptées (${accepted})`} selected={filter === 'accepted'} onPress={() => setFilter('accepted')} />
      </ScrollView>

      {isLoading ? <ActivityIndicator color={colors.primary} /> : null}
      {!isLoading && list.length === 0 ? (
        <EmptyState icon="📭" title="Aucune candidature ici" description="Les candidatures de créateurs apparaîtront dans cette liste. Partage ton besoin pour être plus visible." />
      ) : null}

      {list.map((a) => (
        <Card key={a.id} style={{ gap: spacing.md }}>
          <Pressable onPress={() => a.profiles && router.push(`/collab/${a.profiles.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <Avatar name={a.profiles?.full_name ?? '?'} uri={a.profiles?.avatar_url} size={48} />
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Text style={[typography.subtitle, { color: colors.text }]}>{a.profiles?.full_name}</Text>
                {a.profiles?.verification_level !== 'none' ? <Icon name="checkmark-circle" size={16} color={colors.tertiary} /> : null}
              </View>
              <Text style={[typography.caption, { color: colors.textMuted }]}>@{a.profiles?.username}</Text>
            </View>
            <Badge label={a.status === 'pending' ? 'En attente' : a.status === 'accepted' ? 'Accepté ✓' : 'Décliné'} tone={a.status === 'accepted' ? 'success' : a.status === 'declined' ? 'danger' : 'neutral'} />
          </Pressable>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
            {a.role ? <Badge label={a.role} tone="pro" /> : null}
            {a.availability_certified ? <Badge label="Dispo confirmée" tone="success" icon="flash" /> : null}
            {a.equipment.slice(0, 3).map((g) => <Badge key={g} label={g} tone="neutral" />)}
          </View>

          {a.message ? (
            <View style={{ backgroundColor: colors.surfaceAlt, borderRadius: radius.md, padding: spacing.md, gap: 4 }}>
              <Text style={[typography.micro, { color: colors.primary }]}>“ MOTIVATION</Text>
              <Text style={[typography.body, { color: colors.text }]}>{a.message}</Text>
            </View>
          ) : null}

          {a.showcase.length > 0 ? (
            <View style={{ gap: spacing.xs }}>
              <Text style={[typography.micro, { color: colors.textMuted }]}>PORTFOLIO RÉCENT ({a.showcase.length})</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
                {a.showcase.map((item) => <PortfolioThumbnail key={item.id} item={item} size={110} />)}
              </ScrollView>
            </View>
          ) : null}

          {a.status === 'pending' ? (
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <View style={{ flex: 1 }}>
                <Button label={full ? 'Équipe complète' : 'Accepter'} icon="checkmark" disabled={full} loading={m.review.isPending} onPress={() => decide(a.id, 'accepted')} />
              </View>
              <Button label="Décliner" variant="secondary" onPress={() => decide(a.id, 'declined')} />
              <Pressable onPress={() => dm.mutate(a.applicant_id)} style={{ width: 48, height: 48, borderRadius: radius.md, backgroundColor: colors.secondarySoft, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="chatbubble-outline" size={20} color={colors.secondary} />
              </Pressable>
            </View>
          ) : null}
          {a.status === 'accepted' ? (
            <Button label="Canal de session prêt — brief direct" icon="chatbubbles" variant="secondary" onPress={() => (convId ? router.push(`/chat/${convId}`) : dm.mutate(a.applicant_id))} />
          ) : null}
        </Card>
      ))}

      {accepted >= 1 && project.status === 'open' ? (
        <Button label="Confirmer l'équipe maintenant" icon="checkmark-done" variant="secondary" loading={m.confirmTeam.isPending} onPress={() => m.confirmTeam.mutate()} />
      ) : null}

      <Card style={{ gap: spacing.xs, backgroundColor: colors.secondarySoft, borderColor: colors.secondarySoft }}>
        <Text style={[typography.bodyStrong, { color: colors.text }]}>Sécurité & bienveillance CREW</Text>
        <Text style={[typography.body, { color: colors.textMuted }]}>
          Pas d'engagement financier dissimulé pour les sessions d'entraide. Tout défraiement ou partage de matériel doit être validé d'un commun accord dans le chat avant le tournage.
        </Text>
      </Card>
      {error ? <Text style={[typography.body, { color: colors.danger }]}>{error}</Text> : null}
    </Screen>
  );
}
