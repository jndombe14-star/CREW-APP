import { useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { MIcon } from '@/components/MIcon';
import { PortfolioThumbnail } from '@/components/PortfolioThumbnail';
import { StScreen } from '@/components/st/StScreen';
import { useAddPortfolioItem, usePortfolioOf, useUpdatePortfolioVisibility } from '@/features/portfolio/usePortfolio';
import { useMyProjects } from '@/features/projects/useProjects';
import { formatSlot, formatWhen, timeAgo } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import { useTheme } from '@/theme/useTheme';

type Tab = 'needs' | 'portfolio' | 'drafts';
type Filter = 'all' | 'active' | 'matched' | 'completed';

const VIS_LABEL = { public: 'Public', crew: 'CREW', private: 'Privé' } as const;
const VIS_ICON = { public: 'public', crew: 'groups', private: 'lock' } as const;
const VIS_NEXT = { public: 'crew', crew: 'private', private: 'public' } as const;

export default function Projects() {
  const { colors, st, shadows } = useTheme();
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
  const filtered = live.filter((p) => (filter === 'all' ? true : filter === 'active' ? p.status === 'open' : filter === 'matched' ? p.status === 'matched' : p.status === 'completed'));
  const joined = (data?.joined ?? []).filter((a) => a.collaborations && a.collaborations.status !== 'draft');
  const completed = live.filter((p) => p.status === 'completed');
  const counts = { all: live.length, active: live.filter((p) => p.status === 'open').length, matched: live.filter((p) => p.status === 'matched').length, completed: completed.length };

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

  const gutter = { paddingHorizontal: st.gutter } as const;
  const Pill = ({ children, bg, fg }: { children: React.ReactNode; bg: string; fg: string }) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: bg, borderRadius: st.radius.full, paddingHorizontal: 8, paddingVertical: 2 }}>{typeof children === 'string' ? <Text style={[st.type.labelSm, { color: fg }]}>{children}</Text> : children}</View>
  );
  const DetailBox = ({ left, right }: { left: [string, string, string]; right?: [string, string, string] | null }) => (
    <View style={{ flexDirection: 'row', gap: st.space.xs, backgroundColor: colors.surfaceLow, borderRadius: st.radius.lg, padding: st.space.xs, marginVertical: st.space.sm }}>
      {[left, right].map((it, i) =>
        it ? (
          <View key={i} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <MIcon name={it[0]} size={18} color={it[2]} />
            <Text style={[st.type.bodySm, { color: colors.onSurface, fontFamily: 'PlusJakartaSans_600SemiBold', flex: 1 }]} numberOfLines={1}>
              {it[1]}
            </Text>
          </View>
        ) : null
      )}
    </View>
  );
  const Tabs: { key: Tab; label: string; icon: string; badge?: number }[] = [
    { key: 'needs', label: 'Besoins & Annonces', icon: 'campaign' },
    { key: 'portfolio', label: 'Portfolio', icon: 'perm_media' },
    { key: 'drafts', label: 'Brouillons', icon: 'edit_note', badge: drafts.length },
  ];

  return (
    <StScreen bottom={110}>
      <View style={[gutter, { gap: st.space.lg, paddingTop: st.space.xs }]}>
        {verification === 'none' ? (
          <Pressable onPress={() => router.push('/settings/capabilities')} style={[{ flexDirection: 'row', alignItems: 'flex-start', gap: st.space.xs, backgroundColor: colors.surfaceLow, borderRadius: st.radius.xl, padding: st.space.sm }, shadows.card]}>
            <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: colors.primaryFixed, alignItems: 'center', justifyContent: 'center', marginTop: 2 }}>
              <MIcon name="verified_user" size={18} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: st.space['2xs'] }}>
                <Text style={[st.type.labelSm, { color: colors.onSurfaceVariant, textTransform: 'uppercase', letterSpacing: 1 }]}>Compte Créateur Standard</Text>
                <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.primary }} />
              </View>
              <Text style={[st.type.bodySm, { color: colors.onSurfaceVariant, marginTop: 2 }]}>
                Seules les collaborations d'entraide et d'échange de visibilité sont publiables sans pass <Text style={{ color: colors.primary, fontFamily: 'PlusJakartaSans_600SemiBold' }}>Super Créateur / PRO</Text>.
              </Text>
            </View>
            <MIcon name="info" size={18} color={colors.onSurfaceVariant} />
          </Pressable>
        ) : null}

        {/* tabs */}
        <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.surfaceContainer, borderRadius: st.radius.full, padding: 4 }, shadows.card]}>
          {Tabs.map((t) => {
            const on = tab === t.key;
            return (
              <Pressable key={t.key} onPress={() => setTab(t.key)} style={[{ flex: t.key === 'drafts' ? 0 : 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: 8, paddingHorizontal: t.key === 'drafts' ? st.space.sm : st.space.xs, borderRadius: st.radius.full, backgroundColor: on ? colors.surfaceLowest : 'transparent' }, on ? shadows.card : null]}>
                <MIcon name={t.icon} size={16} color={on && t.key === 'needs' ? colors.primary : on ? colors.primary : colors.onSurfaceVariant} />
                <Text style={[st.type.labelMd, { color: on ? colors.onSurface : colors.onSurfaceVariant, fontFamily: on ? 'PlusJakartaSans_700Bold' : 'PlusJakartaSans_600SemiBold', flexShrink: 1 }]} numberOfLines={t.key === 'needs' ? 2 : 1}>
                  {t.label}
                </Text>
                {t.badge ? (
                  <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: colors.surfaceHigh, alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ fontSize: 10, fontFamily: 'PlusJakartaSans_700Bold', color: colors.onSurface }}>{t.badge}</Text>
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>

        {isLoading ? <ActivityIndicator color={colors.primary} /> : null}
        {error ? <Text style={[st.type.bodyMd, { color: colors.danger }]}>{error}</Text> : null}

        {/* ---------------- needs ---------------- */}
        {tab === 'needs' ? (
          <View style={{ gap: st.space.md }}>
            <Pressable onPress={() => router.push('/project/new')} style={[{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: st.space.xs, height: 44, borderRadius: st.radius.xl, backgroundColor: colors.primary }, shadows.floating]}>
              <MIcon name="add" size={20} color={colors.primaryText} />
              <Text style={[st.type.labelLg, { color: colors.primaryText, fontFamily: 'PlusJakartaSans_700Bold' }]}>Publier un besoin</Text>
            </Pressable>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 2 }}>
              {([
                ['all', `Tous (${counts.all})`, null],
                ['active', `Actifs (${counts.active})`, colors.tertiaryContainer],
                ['matched', `Complets (${counts.matched})`, colors.secondary],
                ['completed', `Terminés (${counts.completed})`, null],
              ] as const).map(([k, label, dot]) => {
                const on = filter === k;
                return (
                  <Pressable key={k} onPress={() => setFilter(k)} style={[{ height: 32, paddingHorizontal: 14, borderRadius: st.radius.full, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: on ? colors.onSurface : colors.surfaceLowest }, shadows.card]}>
                    {dot ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dot }} /> : null}
                    <Text style={[st.type.labelSm, { color: on ? colors.background : colors.onSurfaceVariant, fontFamily: 'PlusJakartaSans_600SemiBold' }]}>{label}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {!isLoading && filtered.length === 0 ? (
              <View style={[{ backgroundColor: colors.surfaceLowest, borderRadius: st.radius.xl, padding: st.space.lg, alignItems: 'center', gap: st.space.xs }, shadows.card]}>
                <MIcon name="campaign" size={32} color={colors.outline} />
                <Text style={[st.type.headlineSm, { color: colors.onSurface }]}>Aucun besoin ici</Text>
                <Text style={[st.type.bodyMd, { color: colors.onSurfaceVariant, textAlign: 'center' }]}>Publie ton premier besoin pour trouver ton équipe de tournage.</Text>
              </View>
            ) : null}

            {filtered.map((p) => {
              const pending = p.applications.filter((a) => a.status === 'pending');
              const accepted = p.applications.filter((a) => a.status === 'accepted');
              const open = p.status === 'open';
              const matched = p.status === 'matched';
              const done = p.status === 'completed';
              const daysLeft = p.scheduled_date ? Math.ceil((new Date(`${p.scheduled_date}T00:00:00`).getTime() - Date.now()) / 86400000) : null;
              return (
                <Pressable key={p.id} onPress={() => router.push(`/project/${p.id}`)} style={[{ backgroundColor: colors.surfaceLowest, borderRadius: st.radius.xl, padding: st.space.md, overflow: 'hidden', opacity: done ? 0.95 : 1 }, shadows.card]}>
                  {open ? <View style={{ position: 'absolute', top: 0, left: 0, bottom: 0, width: 4, backgroundColor: colors.primary }} /> : null}
                  <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: st.space.xs, paddingLeft: open ? 4 : 0 }}>
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: st.space['2xs'], marginBottom: 4 }}>
                        {open ? (
                          <Pill bg={colors.surfaceHigh} fg={colors.tertiary}>
                            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.tertiary }} />
                            <Text style={[st.type.labelSm, { color: colors.tertiary }]}>En cours</Text>
                          </Pill>
                        ) : null}
                        {matched ? (
                          <Pill bg={colors.secondaryFixed} fg={colors.onSecondaryFixed}>
                            <MIcon name="check_circle" size={14} color={colors.onSecondaryFixed} />
                            <Text style={[st.type.labelSm, { color: colors.onSecondaryFixed }]}>Équipe au complet ({accepted.length + 1}/{p.team_size + 1})</Text>
                          </Pill>
                        ) : null}
                        {done ? (
                          <>
                            <Pill bg={colors.surfaceHigh} fg={colors.onSurfaceVariant}>
                              <MIcon name="task_alt" size={14} color={colors.onSurfaceVariant} />
                              <Text style={[st.type.labelSm, { color: colors.onSurfaceVariant }]}>Tournage terminé</Text>
                            </Pill>
                            <Pill bg={colors.tertiaryFixed} fg={colors.onTertiaryFixed}>
                              <MIcon name="stars" size={13} color={colors.tertiary} />
                              <Text style={[st.type.labelSm, { color: colors.onTertiaryFixed }]}>+50 XP validés</Text>
                            </Pill>
                          </>
                        ) : null}
                        {p.content_format ? <Pill bg={open ? colors.primaryFixed : colors.surfaceHigh} fg={open ? colors.onPrimaryFixed : colors.onSurfaceVariant}>{p.content_format}</Pill> : null}
                      </View>
                      <Text style={[st.type.headlineSm, { color: colors.onSurface }]} numberOfLines={2}>
                        {p.title}
                      </Text>
                    </View>
                    {done ? <MIcon name="lock_clock" size={20} color={colors.outline} /> : <MIcon name="more_vert" size={20} color={colors.onSurfaceVariant} />}
                  </View>

                  {!done ? (
                    <View style={{ paddingLeft: open ? 4 : 0 }}>
                      <DetailBox
                        left={[matched ? 'videocam' : 'calendar_today', formatSlot(p.scheduled_date, p.scheduled_time), matched ? colors.secondary : colors.primary]}
                        right={p.location ? [matched ? 'pin_drop' : 'location_on', p.location, matched ? colors.secondary : colors.tertiary] : null}
                      />
                    </View>
                  ) : (
                    <Text style={[st.type.bodySm, { color: colors.onSurfaceVariant, marginTop: 4 }]}>
                      Session du {p.scheduled_date ? new Date(`${p.scheduled_date}T00:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }) : '—'}
                      {accepted.length > 0 ? ' avec ' : ''}
                      {accepted.map((a, i) => (
                        <Text key={a.id} style={{ color: colors.onSurface, fontFamily: 'PlusJakartaSans_600SemiBold' }}>
                          {i > 0 ? (i === accepted.length - 1 ? ' et ' : ', ') : ''}@{a.profiles?.full_name?.split(' ')[0]?.toLowerCase()}
                        </Text>
                      ))}
                      .
                    </Text>
                  )}

                  {open ? (
                    <View style={{ paddingLeft: 4 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 4 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                          <View style={{ flexDirection: 'row' }}>
                            {pending.slice(0, 3).map((a, i) => (
                              <View key={a.id} style={{ width: 28, height: 28, borderRadius: 14, marginLeft: i === 0 ? 0 : -8, backgroundColor: colors.primaryFixed, borderWidth: 2, borderColor: colors.surfaceLowest, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
                                {a.profiles?.avatar_url ? <Image source={{ uri: a.profiles.avatar_url }} style={{ width: 28, height: 28 }} /> : <Text style={[st.type.labelSm, { color: colors.onPrimaryFixed }]}>{a.profiles?.full_name?.charAt(0)}</Text>}
                              </View>
                            ))}
                          </View>
                          <Text style={[st.type.labelSm, { color: colors.primary, fontFamily: 'PlusJakartaSans_700Bold' }]}>
                            {pending.length} candidature{pending.length > 1 ? 's' : ''} reçue{pending.length > 1 ? 's' : ''}
                          </Text>
                        </View>
                        <Text style={[st.type.labelSm, { color: colors.onSurfaceVariant, fontFamily: 'PlusJakartaSans_500Medium' }]}>Créé {timeAgo(p.created_at).replace('il y a', 'il y a')}</Text>
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: st.space.xs, marginTop: st.space.sm }}>
                        <Pressable onPress={() => router.push(`/project/${p.id}/applicants`)} style={[{ flex: 1, height: 40, borderRadius: st.radius.lg, backgroundColor: colors.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }, shadows.card]}>
                          <MIcon name="group" size={18} color={colors.primaryText} />
                          <Text style={[st.type.labelMd, { color: colors.primaryText, fontFamily: 'PlusJakartaSans_700Bold' }]}>Gérer les candidatures ({pending.length})</Text>
                        </Pressable>
                        <Pressable onPress={() => router.push({ pathname: '/project/new', params: { draftId: p.id } })} accessibilityLabel="Modifier l'annonce" style={{ height: 40, paddingHorizontal: 12, borderRadius: st.radius.lg, backgroundColor: colors.surfaceHigh, alignItems: 'center', justifyContent: 'center' }}>
                          <MIcon name="edit" size={18} color={colors.onSurface} />
                        </Pressable>
                        <Pressable onPress={() => duplicate(p)} accessibilityLabel="Dupliquer l'annonce" style={{ height: 40, paddingHorizontal: 12, borderRadius: st.radius.lg, backgroundColor: colors.surfaceHigh, alignItems: 'center', justifyContent: 'center' }}>
                          <MIcon name="content_copy" size={18} color={colors.onSurface} />
                        </Pressable>
                      </View>
                    </View>
                  ) : null}

                  {matched ? (
                    <>
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                          <View style={{ flexDirection: 'row' }}>
                            {accepted.slice(0, 3).map((a, i) => (
                              <View key={a.id} style={{ width: 24, height: 24, borderRadius: 12, marginLeft: i === 0 ? 0 : -6, backgroundColor: i % 2 ? colors.primaryContainer : colors.secondaryContainer, alignItems: 'center', justifyContent: 'center' }}>
                                <Text style={[st.type.labelSm, { color: '#FFFFFF' }]}>{a.profiles?.full_name?.charAt(0)}</Text>
                              </View>
                            ))}
                          </View>
                          <Text style={[st.type.bodySm, { color: colors.onSurfaceVariant, flex: 1 }]} numberOfLines={1}>
                            {accepted.length > 0 ? `${accepted.map((a) => a.profiles?.full_name?.split(' ')[0]).join(' & ')} validé${accepted.length > 1 ? 's' : ''}` : 'Équipe confirmée'}
                          </Text>
                        </View>
                        {daysLeft != null && daysLeft >= 0 ? <Text style={[st.type.labelSm, { color: colors.secondary, fontFamily: 'PlusJakartaSans_700Bold' }]}>{daysLeft === 0 ? "Aujourd'hui" : `J-${daysLeft}`}</Text> : null}
                      </View>
                      <Pressable onPress={() => router.push(`/project/${p.id}`)} style={[{ marginTop: st.space.sm, height: 40, borderRadius: st.radius.lg, backgroundColor: colors.secondary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }, shadows.card]}>
                        <MIcon name="forum" size={18} color="#FFFFFF" />
                        <Text style={[st.type.labelMd, { color: '#FFFFFF', fontFamily: 'PlusJakartaSans_700Bold' }]}>Voir le canal de session CREW</Text>
                      </Pressable>
                    </>
                  ) : null}

                  {done ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: st.space.xs, marginTop: st.space.sm }}>
                      <Pressable onPress={() => router.push(`/project/${p.id}`)} style={{ flex: 1, height: 40, borderRadius: st.radius.lg, backgroundColor: colors.surfaceHigh, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                        <MIcon name="add_to_photos" size={18} color={colors.primary} />
                        <Text style={[st.type.labelMd, { color: colors.onSurface, fontFamily: 'PlusJakartaSans_700Bold' }]}>Ajouter au portfolio</Text>
                      </Pressable>
                      <Pressable onPress={() => router.push(`/project/${p.id}`)} accessibilityLabel="Consulter l'historique" style={{ height: 40, paddingHorizontal: 12, borderRadius: st.radius.lg, backgroundColor: colors.surfaceLow, alignItems: 'center', justifyContent: 'center' }}>
                        <MIcon name="history" size={18} color={colors.onSurfaceVariant} />
                      </Pressable>
                    </View>
                  ) : null}
                </Pressable>
              );
            })}

            {joined.length > 0 ? (
              <View style={{ gap: st.space.sm, marginTop: st.space.xs }}>
                <Text style={[st.type.headlineSm, { color: colors.onSurface }]}>Mes candidatures & participations</Text>
                {joined.map((a) => {
                  const ok = a.status === 'accepted';
                  const wait = a.status === 'pending';
                  return (
                    <Pressable key={a.id} onPress={() => router.push(`/project/${a.collaboration_id}`)} style={[{ backgroundColor: colors.surfaceLowest, borderRadius: st.radius.xl, padding: st.space.md, gap: 4 }, shadows.card]}>
                      <View style={{ flexDirection: 'row', gap: 4 }}>
                        <Pill bg={ok ? colors.successSoft : wait ? colors.surfaceHigh : colors.errorContainer} fg={ok ? colors.success : wait ? colors.onSurfaceVariant : colors.onErrorContainer}>
                          {ok ? 'Accepté ✓' : wait ? 'En attente' : 'Non retenu'}
                        </Pill>
                      </View>
                      <Text style={[st.type.headlineSm, { color: colors.onSurface }]}>{a.collaborations?.title}</Text>
                      <Text style={[st.type.bodySm, { color: colors.onSurfaceVariant }]}>
                        Par {a.collaborations?.profiles?.full_name} · {formatWhen(a.collaborations?.scheduled_date, a.collaborations?.scheduled_time)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </View>
        ) : null}

        {/* ---------------- portfolio ---------------- */}
        {tab === 'portfolio' ? (
          <View style={{ gap: st.space.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: st.space.xs }}>
              <View style={{ flex: 1 }}>
                <Text style={[st.type.headlineSm, { color: colors.onSurface }]}>Portfolio & Collaborations</Text>
                <Text style={[st.type.bodySm, { color: colors.onSurfaceVariant }]}>Créations synchronisées & co-créditées</Text>
              </View>
              <Pressable
                onPress={() => addPortfolio.mutateAsync({ title: null }).catch((e) => setError(e instanceof Error ? e.message : 'Envoi impossible.'))}
                style={[{ height: 36, paddingHorizontal: 12, borderRadius: st.radius.full, backgroundColor: colors.primary, flexDirection: 'row', alignItems: 'center', gap: 4, opacity: addPortfolio.isPending ? 0.6 : 1 }, shadows.card]}
              >
                <MIcon name="add" size={16} color={colors.primaryText} />
                <Text style={[st.type.labelSm, { color: colors.primaryText, fontFamily: 'PlusJakartaSans_700Bold' }]}>Création</Text>
              </Pressable>
            </View>

            {(portfolio?.length ?? 0) === 0 ? (
              <View style={[{ backgroundColor: colors.surfaceLowest, borderRadius: st.radius.xl, padding: st.space.lg, alignItems: 'center', gap: st.space.xs }, shadows.card]}>
                <MIcon name="perm_media" size={32} color={colors.outline} />
                <Text style={[st.type.headlineSm, { color: colors.onSurface }]}>Ton portfolio est vide</Text>
                <Text style={[st.type.bodyMd, { color: colors.onSurfaceVariant, textAlign: 'center' }]}>Ajoute tes créations ou relie un projet terminé : il apparaîtra sur ton profil public.</Text>
              </View>
            ) : (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: st.space.xs }}>
                {portfolio?.map((item) => (
                  <View key={item.id} style={[{ width: '48.6%', backgroundColor: colors.surfaceLowest, borderRadius: st.radius.xl, overflow: 'hidden' }, shadows.card]}>
                    <View style={{ width: '100%', aspectRatio: 9 / 16, backgroundColor: colors.surfaceContainer, overflow: 'hidden' }}>
                      <PortfolioThumbnail item={item} size="fill" />
                      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 110 }}>
                        {[0.04, 0.1, 0.18, 0.28, 0.4, 0.55, 0.7].map((o, i) => (
                          <View key={i} style={{ flex: 1, backgroundColor: `rgba(19,27,46,${o})` }} />
                        ))}
                      </View>
                      {item.duration_seconds ? (
                        <View style={{ position: 'absolute', top: 8, left: 8, flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: 'rgba(19,27,46,0.6)', borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2 }}>
                          <MIcon name="play_arrow" size={12} color={colors.background} />
                          <Text style={[st.type.labelSm, { color: colors.background, fontFamily: 'PlusJakartaSans_600SemiBold' }]}>
                            {Math.floor(item.duration_seconds / 60)}:{String(item.duration_seconds % 60).padStart(2, '0')}
                          </Text>
                        </View>
                      ) : null}
                      <View style={{ position: 'absolute', top: 8, right: 8, flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: 'rgba(255,255,255,0.9)', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 }}>
                        <MIcon name={VIS_ICON[item.visibility]} size={11} color={colors.onSurface} />
                        <Text style={[st.type.labelSm, { color: colors.onSurface, fontFamily: 'PlusJakartaSans_700Bold' }]}>{VIS_LABEL[item.visibility]}</Text>
                      </View>
                      <View style={{ position: 'absolute', left: 8, right: 8, bottom: 8 }}>
                        <Text style={[st.type.labelMd, { color: '#FFFFFF', fontFamily: 'PlusJakartaSans_700Bold' }]} numberOfLines={1}>
                          {item.title ?? 'Sans titre'}
                        </Text>
                        {item.description ? <Text style={[st.type.labelSm, { color: 'rgba(255,255,255,0.85)', fontFamily: 'PlusJakartaSans_400Regular' }]} numberOfLines={1}>{item.description}</Text> : null}
                      </View>
                    </View>
                    <View style={{ padding: 8, gap: 4 }}>
                      {item.portfolio_credits.slice(0, 2).map((c, i) => (
                        <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                          <MIcon name="alternate_email" size={12} color={colors.primary} />
                          <Text style={[st.type.labelSm, { color: colors.onSurface, fontFamily: 'PlusJakartaSans_600SemiBold' }]} numberOfLines={1}>
                            {c.profiles?.username}
                            {c.role ? <Text style={{ color: colors.onSurfaceVariant, fontFamily: 'PlusJakartaSans_400Regular' }}> {c.role}</Text> : null}
                          </Text>
                        </View>
                      ))}
                      <Pressable onPress={() => setVisibility.mutate({ id: item.id, visibility: VIS_NEXT[item.visibility] })} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.surfaceLow, borderRadius: 4, paddingHorizontal: 6, paddingVertical: 4, marginTop: 2 }}>
                        <Text style={[st.type.labelSm, { color: colors.onSurfaceVariant, fontFamily: 'PlusJakartaSans_400Regular' }]}>Visibilité</Text>
                        <MIcon name="tune" size={14} color={colors.onSurfaceVariant} />
                      </Pressable>
                    </View>
                  </View>
                ))}
              </View>
            )}

            <View style={[{ flexDirection: 'row', alignItems: 'center', gap: st.space.sm, backgroundColor: colors.surfaceLowest, borderRadius: st.radius.xl, padding: st.space.md, marginTop: st.space.xs }, shadows.card]}>
              <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.secondaryFixed, alignItems: 'center', justifyContent: 'center' }}>
                <MIcon name="video_call" size={22} color={colors.secondary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[st.type.labelLg, { color: colors.onSurface }]}>Relier un projet terminé</Text>
                <Text style={[st.type.bodySm, { color: colors.onSurfaceVariant }]}>Importez vos rushs ou TikTok finaux</Text>
              </View>
              <Pressable disabled={completed.length === 0} onPress={() => router.push(`/project/${completed[0].id}`)} style={{ backgroundColor: colors.surfaceContainer, borderRadius: st.radius.lg, paddingHorizontal: 14, paddingVertical: 8, opacity: completed.length === 0 ? 0.5 : 1 }}>
                <Text style={[st.type.labelMd, { color: colors.onSurface }]}>Relier</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {/* ---------------- drafts ---------------- */}
        {tab === 'drafts' ? (
          <View style={{ gap: st.space.md }}>
            {drafts.length === 0 ? (
              <View style={[{ backgroundColor: colors.surfaceLowest, borderRadius: st.radius.xl, padding: st.space.lg, alignItems: 'center', gap: st.space.xs }, shadows.card]}>
                <MIcon name="edit_note" size={32} color={colors.outline} />
                <Text style={[st.type.headlineSm, { color: colors.onSurface }]}>Aucun brouillon</Text>
                <Text style={[st.type.bodyMd, { color: colors.onSurfaceVariant, textAlign: 'center' }]}>Tes besoins en cours de rédaction sont enregistrés ici automatiquement.</Text>
              </View>
            ) : null}
            {drafts.map((p) => (
              <View key={p.id} style={[{ backgroundColor: colors.surfaceLowest, borderRadius: st.radius.xl, padding: st.space.md, gap: st.space.sm }, shadows.card]}>
                <Pill bg={colors.surfaceHigh} fg={colors.onSurfaceVariant}>Brouillon</Pill>
                <Text style={[st.type.headlineSm, { color: colors.onSurface }]}>{p.title || 'Sans titre'}</Text>
                <View style={{ flexDirection: 'row', gap: st.space.xs }}>
                  <Pressable onPress={() => router.push({ pathname: '/project/new', params: { draftId: p.id } })} style={{ flex: 1, height: 40, borderRadius: st.radius.lg, backgroundColor: colors.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                    <MIcon name="edit" size={18} color={colors.primaryText} />
                    <Text style={[st.type.labelMd, { color: colors.primaryText, fontFamily: 'PlusJakartaSans_700Bold' }]}>Continuer</Text>
                  </Pressable>
                  <Pressable onPress={() => deleteDraft(p.id)} style={{ height: 40, paddingHorizontal: 14, borderRadius: st.radius.lg, backgroundColor: colors.surfaceHigh, alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={[st.type.labelMd, { color: colors.onSurface }]}>Supprimer</Text>
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </StScreen>
  );
}
