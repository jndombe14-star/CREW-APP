import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { Avatar } from '@/components/Avatar';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Chip } from '@/components/Chip';
import { EmptyState } from '@/components/EmptyState';
import { Icon } from '@/components/Icon';
import { PortfolioThumbnail } from '@/components/PortfolioThumbnail';
import { Screen } from '@/components/Screen';
import { SectionHeader } from '@/components/SectionHeader';
import { SegmentedControl } from '@/components/SegmentedControl';
import { TabHeader } from '@/components/TabHeader';
import { useAddPortfolioItem, usePortfolioOf, useUpdatePortfolioVisibility } from '@/features/portfolio/usePortfolio';
import { useMyProjects } from '@/features/projects/useProjects';
import { formatWhen } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import { useTheme } from '@/theme/useTheme';

type Tab = 'needs' | 'portfolio' | 'drafts';
type Filter = 'all' | 'active' | 'matched' | 'completed';

const STATUS_LABEL: Record<string, { label: string; tone: 'info' | 'collab' | 'success' | 'neutral' | 'danger' }> = {
  open: { label: 'En cours', tone: 'info' },
  matched: { label: 'Équipe au complet', tone: 'info' },
  completed: { label: 'Tournage terminé', tone: 'success' },
  cancelled: { label: 'Annulé', tone: 'danger' },
  draft: { label: 'Brouillon', tone: 'neutral' },
};
const VIS_LABEL = { public: 'Public', crew: 'CREW', private: 'Privé' } as const;
const VIS_NEXT = { public: 'crew', crew: 'private', private: 'public' } as const;

export default function Projects() {
  const { colors, spacing, radius, typography } = useTheme();
  const router = useRouter();
  const qc = useQueryClient();
  const myId = useAuthStore((s) => s.session?.user.id);
  const verification = useAuthStore((s) => s.profile?.verification_level ?? 'none');
  const { data, isLoading } = useMyProjects();
  const { data: portfolio } = usePortfolioOf(myId);
  const addPortfolio = useAddPortfolioItem();
  const setVisibility = useUpdatePortfolioVisibility();
  const [tab, setTab] = useState<Tab>('needs');
  const [filter, setFilter] = useState<Filter>('all');
  const [error, setError] = useState<string | null>(null);

  const hosted = data?.hosted ?? [];
  const drafts = hosted.filter((p) => p.status === 'draft');
  const live = hosted.filter((p) => p.status !== 'draft');
  const filtered = live.filter((p) =>
    filter === 'all' ? true : filter === 'active' ? p.status === 'open' : filter === 'matched' ? p.status === 'matched' : p.status === 'completed'
  );
  const joined = (data?.joined ?? []).filter((a) => a.collaborations && a.collaborations.status !== 'draft');
  const completed = live.filter((p) => p.status === 'completed');

  const duplicate = async (p: (typeof hosted)[number]) => {
    const { id: _id, created_at: _c, updated_at: _u, published_at: _p, accepted_count: _a, applications: _apps, status: _s, ...rest } = p;
    const { data: row, error: e } = await supabase.from('collaborations').insert({ ...rest, title: `${p.title} (copie)`, status: 'draft' }).select('id').single();
    if (e) return setError(e.message);
    qc.invalidateQueries({ queryKey: ['my-projects'] });
    router.push({ pathname: '/project/new', params: { draftId: row.id } });
  };

  const deleteDraft = async (id: string) => {
    await supabase.from('collaborations').delete().eq('id', id);
    qc.invalidateQueries({ queryKey: ['my-projects'] });
  };

  return (
    <Screen scroll noTopInset>
      <TabHeader title="Projets" overline="CREW" />

      {verification === 'none' ? (
        <Pressable onPress={() => router.push('/settings/capabilities')}>
          <Card style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center', backgroundColor: colors.secondarySoft, borderColor: colors.secondarySoft, padding: spacing.md }}>
            <Icon name="shield-outline" size={22} color={colors.secondary} />
            <Text style={[typography.caption, { color: colors.text, flex: 1 }]}>
              <Text style={{ fontFamily: 'PlusJakartaSans_700Bold' }}>Compte créateur standard · </Text>
              seules les collaborations d'entraide et d'échange de visibilité sont publiables sans pass Super Créateur / PRO.
            </Text>
            <Icon name="chevron-forward" size={18} color={colors.textMuted} />
          </Card>
        </Pressable>
      ) : null}

      <SegmentedControl
        options={[
          { key: 'needs', label: 'Besoins & Annonces' },
          { key: 'portfolio', label: 'Portfolio' },
          { key: 'drafts', label: `Brouillons${drafts.length ? ` (${drafts.length})` : ''}` },
        ]}
        value={tab}
        onChange={setTab}
      />

      {isLoading ? <ActivityIndicator color={colors.primary} /> : null}
      {error ? <Text style={[typography.body, { color: colors.danger }]}>{error}</Text> : null}

      {tab === 'needs' ? (
        <>
          <Button label="Publier un besoin" icon="add" onPress={() => router.push('/project/new')} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
            <Chip label={`Tous (${live.length})`} selected={filter === 'all'} onPress={() => setFilter('all')} />
            <Chip label={`Actifs (${live.filter((p) => p.status === 'open').length})`} selected={filter === 'active'} onPress={() => setFilter('active')} />
            <Chip label={`Complets (${live.filter((p) => p.status === 'matched').length})`} selected={filter === 'matched'} onPress={() => setFilter('matched')} />
            <Chip label={`Terminés (${completed.length})`} selected={filter === 'completed'} onPress={() => setFilter('completed')} />
          </ScrollView>

          {!isLoading && filtered.length === 0 ? (
            <EmptyState icon="📣" title="Aucun besoin ici" description="Publie ton premier besoin pour trouver ton équipe de tournage." actionLabel="Publier un besoin" onAction={() => router.push('/project/new')} />
          ) : null}

          {filtered.map((p) => {
            const st = STATUS_LABEL[p.status] ?? STATUS_LABEL.open;
            const pending = p.applications.filter((a) => a.status === 'pending');
            const acceptedApps = p.applications.filter((a) => a.status === 'accepted');
            return (
              <Card key={p.id} style={{ gap: spacing.md, borderLeftWidth: p.status === 'open' ? 4 : 1, borderLeftColor: p.status === 'open' ? colors.primary : colors.border }}>
                <View style={{ flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap' }}>
                  <Badge label={st.label} tone={st.tone} />
                  {p.content_format ? <Badge label={p.content_format} tone="collab" /> : null}
                </View>
                <Pressable onPress={() => router.push(`/project/${p.id}`)}>
                  <Text style={[typography.subtitle, { color: colors.text }]}>{p.title}</Text>
                </Pressable>
                <View style={{ flexDirection: 'row', gap: spacing.md, flexWrap: 'wrap', backgroundColor: colors.surfaceAlt, borderRadius: radius.md, padding: spacing.sm }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <Icon name="calendar-outline" size={14} color={colors.primary} />
                    <Text style={[typography.caption, { color: colors.text }]}>{formatWhen(p.scheduled_date, p.scheduled_time)}</Text>
                  </View>
                  {p.location ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <Icon name="location-outline" size={14} color={colors.primary} />
                      <Text style={[typography.caption, { color: colors.text }]}>{p.location}</Text>
                    </View>
                  ) : null}
                </View>

                {p.status === 'open' ? (
                  <>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                      <View style={{ flexDirection: 'row' }}>
                        {pending.slice(0, 3).map((a, i) => (
                          <View key={a.id} style={{ marginLeft: i === 0 ? 0 : -10 }}>
                            <Avatar name={a.profiles?.full_name ?? '?'} uri={a.profiles?.avatar_url} size={28} />
                          </View>
                        ))}
                      </View>
                      <Text style={[typography.caption, { color: colors.primary }]}>
                        {pending.length} candidature{pending.length > 1 ? 's' : ''} reçue{pending.length > 1 ? 's' : ''}
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                      <View style={{ flex: 1 }}>
                        <Button label={`Gérer les candidatures (${pending.length})`} icon="people" onPress={() => router.push(`/project/${p.id}/applicants`)} />
                      </View>
                      <Pressable onPress={() => duplicate(p)} style={{ width: 48, height: 48, borderRadius: radius.md, backgroundColor: colors.secondarySoft, alignItems: 'center', justifyContent: 'center' }}>
                        <Icon name="copy-outline" size={20} color={colors.secondary} />
                      </Pressable>
                    </View>
                  </>
                ) : null}
                {p.status === 'matched' ? (
                  <>
                    <Text style={[typography.caption, { color: colors.textMuted }]}>
                      {acceptedApps.map((a) => a.profiles?.full_name?.split(' ')[0]).filter(Boolean).join(', ')} confirmé{acceptedApps.length > 1 ? 's' : ''}
                    </Text>
                    <Button label="Ouvrir le projet & la logistique" icon="chatbubbles" variant="secondary" onPress={() => router.push(`/project/${p.id}`)} />
                  </>
                ) : null}
                {p.status === 'completed' ? <Button label="Ajouter au portfolio" icon="add-circle" variant="secondary" onPress={() => router.push(`/project/${p.id}`)} /> : null}
              </Card>
            );
          })}

          {joined.length > 0 ? (
            <View style={{ gap: spacing.md }}>
              <SectionHeader title="Mes candidatures & participations" />
              {joined.map((a) => (
                <Pressable key={a.id} onPress={() => router.push(`/project/${a.collaboration_id}`)}>
                  <Card style={{ gap: spacing.xs }}>
                    <View style={{ flexDirection: 'row', gap: spacing.xs }}>
                      <Badge label={a.status === 'accepted' ? 'Accepté ✓' : a.status === 'pending' ? 'En attente' : 'Non retenu'} tone={a.status === 'accepted' ? 'success' : a.status === 'pending' ? 'neutral' : 'danger'} />
                      {a.collaborations ? <Badge label={STATUS_LABEL[a.collaborations.status]?.label ?? ''} tone={STATUS_LABEL[a.collaborations.status]?.tone ?? 'neutral'} /> : null}
                    </View>
                    <Text style={[typography.bodyStrong, { color: colors.text }]}>{a.collaborations?.title}</Text>
                    <Text style={[typography.caption, { color: colors.textMuted }]}>
                      Par {a.collaborations?.profiles?.full_name} · {formatWhen(a.collaborations?.scheduled_date, a.collaborations?.scheduled_time)}
                    </Text>
                  </Card>
                </Pressable>
              ))}
            </View>
          ) : null}
        </>
      ) : null}

      {tab === 'portfolio' ? (
        <>
          <SectionHeader title="Portfolio & collaborations" subtitle="Créations synchronisées & co-créditées" />
          <Button
            label="Ajouter une création"
            icon="add"
            loading={addPortfolio.isPending}
            onPress={() => addPortfolio.mutateAsync({ title: null }).catch((e) => setError(e instanceof Error ? e.message : 'Envoi impossible.'))}
          />
          {(portfolio?.length ?? 0) === 0 ? (
            <EmptyState icon="🎞️" title="Ton portfolio est vide" description="Ajoute tes créations ou relie un projet terminé : il apparaîtra sur ton profil public." />
          ) : (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
              {portfolio?.map((item) => (
                <View key={item.id} style={{ width: '47%', gap: spacing.xs }}>
                  <PortfolioThumbnail item={item} size={150} />
                  <Text style={[typography.caption, { color: colors.text }]} numberOfLines={1}>{item.title ?? 'Sans titre'}</Text>
                  <Pressable onPress={() => setVisibility.mutate({ id: item.id, visibility: VIS_NEXT[item.visibility] })}>
                    <Badge label={`Visibilité : ${VIS_LABEL[item.visibility]}`} tone="neutral" icon="eye-outline" />
                  </Pressable>
                </View>
              ))}
            </View>
          )}
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <View style={{ flex: 1 }}>
              <Text style={[typography.bodyStrong, { color: colors.text }]}>Relier un projet terminé</Text>
              <Text style={[typography.caption, { color: colors.textMuted }]}>Importe tes rushes ou ton rendu final avec co-crédits.</Text>
            </View>
            <Button label="Relier" size="sm" variant="secondary" disabled={completed.length === 0} onPress={() => router.push(`/project/${completed[0].id}`)} />
          </Card>
        </>
      ) : null}

      {tab === 'drafts' ? (
        <>
          {drafts.length === 0 ? <EmptyState icon="📝" title="Aucun brouillon" description="Tes besoins en cours de rédaction sont enregistrés ici automatiquement." /> : null}
          {drafts.map((p) => (
            <Card key={p.id} style={{ gap: spacing.sm }}>
              <Text style={[typography.subtitle, { color: colors.text }]}>{p.title || 'Sans titre'}</Text>
              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                <View style={{ flex: 1 }}>
                  <Button label="Continuer" icon="create-outline" onPress={() => router.push({ pathname: '/project/new', params: { draftId: p.id } })} />
                </View>
                <Button label="Supprimer" variant="secondary" onPress={() => deleteDraft(p.id)} />
              </View>
            </Card>
          ))}
        </>
      ) : null}
    </Screen>
  );
}
