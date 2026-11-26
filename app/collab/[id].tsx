import { useState } from 'react';
import { ActivityIndicator, Image, Linking, Pressable, Share, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation } from '@tanstack/react-query';
import { InviteModal } from '@/components/InviteModal';
import { MIcon } from '@/components/MIcon';
import { PortfolioThumbnail } from '@/components/PortfolioThumbnail';
import { ProfileMenu } from '@/components/ProfileMenu';
import { StHeader } from '@/components/st/StHeader';
import { useCategoryMap } from '@/features/onboarding/useCategories';
import { useCollabProfileDetail } from '@/features/profile-detail/useCollabProfileDetail';
import { useLatestOpenNeed, useProfileBadges, useProfileStats, usePublicPortfolio, useSocialAccounts } from '@/features/profile-detail/useProfileExtras';
import { useProfileRating, useReviewsForProfile } from '@/features/reviews/useReviews';
import { formatWhen, isAvailableNow, timeAgo } from '@/lib/format';
import { levelFor } from '@/lib/levels';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import { useTheme } from '@/theme/useTheme';
import { ScrollView } from 'react-native';
import type { SocialPlatform } from '@/lib/database.types';

const PLATFORM: Record<string, { label: string; icon: string; bg: string }> = {
  instagram: { label: 'Instagram', icon: 'photo_camera', bg: '#B61B00' },
  tiktok: { label: 'TikTok', icon: 'music_note', bg: '#131B2E' },
  youtube: { label: 'YouTube', icon: 'smart_display', bg: '#BA1A1A' },
  twitch: { label: 'Twitch', icon: 'videocam', bg: '#4648D4' },
  portfolio: { label: 'Portfolio', icon: 'link', bg: '#00628D' },
};
const hashtag = (s: string) => '#' + s.replace(/[^\p{L}\p{N}]+(.)?/gu, (_m, c: string | undefined) => (c ? c.toUpperCase() : ''));

export default function CollabProfileDetail() {
  const { colors, st, shadows } = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const myId = useAuthStore((s) => s.session?.user.id);
  const categories = useCategoryMap();
  const { data: creator, isLoading } = useCollabProfileDetail(id);
  const { data: accounts } = useSocialAccounts(id);
  const { data: badges } = useProfileBadges(id);
  const { data: stats } = useProfileStats(id);
  const { data: need } = useLatestOpenNeed(id);
  const { data: portfolio } = usePublicPortfolio(id);
  const { data: rating } = useProfileRating(id);
  const { data: reviews } = useReviewsForProfile(id);
  const [inviteOpen, setInviteOpen] = useState(false);

  const message = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc('start_conversation', { other_profile_id: id });
      if (error) throw error;
      return data as string;
    },
    onSuccess: (conv) => router.push(`/chat/${conv}`),
  });

  if (isLoading) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <StHeader title="Profil Créateur" back />
        <ActivityIndicator color={colors.primary} style={{ marginTop: st.space.xl }} />
      </View>
    );
  }
  if (!creator || !creator.profiles) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <StHeader title="Profil Créateur" back />
        <Text style={[st.type.bodyMd, { color: colors.onSurfaceVariant, padding: st.gutter }]}>Profil introuvable.</Text>
      </View>
    );
  }

  const profile = creator.profiles;
  const mine = myId === profile.id;
  const available = isAvailableNow(creator.is_available, creator.available_until);
  const weekend = !available && (profile.habitual_availability ?? []).includes('weekends');
  const lvl = levelFor(profile.xp ?? 0);
  const shared = (accounts ?? []).filter((a) => a.show_public || mine);
  const interests = [...creator.interests.map((s) => categories.get(s)?.label ?? s), ...creator.skills];
  const verified = profile.verification_level !== 'none';
  const levelChip = verified
    ? { icon: 'verified', label: profile.verification_level === 'pro' ? 'PRO vérifié' : 'Super Créateur', fg: colors.onSecondaryFixed, bg: colors.secondaryFixed }
    : creator.experience_level === 'beginner'
      ? { icon: 'eco', label: 'Nouveau Créateur', fg: colors.onPrimaryFixed, bg: colors.primaryFixed }
      : { icon: 'workspace_premium', label: creator.experience_level === 'pro' ? 'Créateur expérimenté' : 'Créateur confirmé', fg: colors.onPrimaryFixed, bg: colors.primaryFixed };
  const share = () => Share.share({ message: `Découvre ${profile.full_name} (@${profile.username}) sur CREW !` }).catch(() => undefined);

  const Card = ({ children, style }: { children: React.ReactNode; style?: object }) => (
    <View style={[{ backgroundColor: colors.surfaceLowest, borderRadius: st.radius['2xl'], padding: st.space.md, gap: st.space.sm }, shadows.card, style]}>{children}</View>
  );
  const Mini = ({ label }: { label: string }) => <Text style={[st.type.labelSm, { color: colors.onSurfaceVariant, textTransform: 'uppercase', letterSpacing: 0.6, fontFamily: 'PlusJakartaSans_700Bold' }]}>{label}</Text>;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <StHeader title="Profil Créateur" back actions={[{ icon: 'share', onPress: share }]} extra={!mine ? <ProfileMenu profileId={profile.id} name={profile.full_name} /> : undefined} />
      <ScrollView contentContainerStyle={{ padding: st.gutter, gap: st.space.md, paddingBottom: 170 }} showsVerticalScrollIndicator={false}>
        {/* hero */}
        <Card style={{ gap: st.space.sm }}>
          <View style={{ flexDirection: 'row', gap: st.space.md }}>
            <View style={{ width: 80, height: 80 }}>
              <View style={{ width: 80, height: 80, borderRadius: 40, overflow: 'hidden', backgroundColor: colors.primaryFixed, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.surfaceLowest }}>
                {profile.avatar_url ? <Image source={{ uri: profile.avatar_url }} style={{ width: 80, height: 80 }} /> : <Text style={[st.type.headlineMd, { color: colors.onPrimaryFixed }]}>{profile.full_name.charAt(0)}</Text>}
              </View>
              <View style={{ position: 'absolute', right: 0, bottom: 2, width: 16, height: 16, borderRadius: 8, borderWidth: 3, borderColor: colors.surfaceLowest, backgroundColor: available ? '#10B981' : colors.outline }} />
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                <Text style={[st.type.headlineMd, { color: colors.onSurface }]}>{profile.full_name}</Text>
                {available || weekend ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.successSoft, borderRadius: st.radius.full, paddingHorizontal: 8, paddingVertical: 2 }}>
                    <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: '#10B981' }} />
                    <Text style={[st.type.labelSm, { color: colors.success }]}>{available ? 'Dispo maintenant' : 'Dispo ce week-end'}</Text>
                  </View>
                ) : null}
              </View>
              <Text style={[st.type.labelMd, { color: colors.onSurfaceVariant, fontFamily: 'PlusJakartaSans_500Medium' }]}>@{profile.username}</Text>
              {profile.city ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <MIcon name="location_on" size={16} color={colors.primary} />
                  <Text style={[st.type.bodyMd, { color: colors.onSurface }]}>{profile.city}</Text>
                </View>
              ) : null}
              {shared.length > 0 ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 }}>
                  {shared.map((a) => {
                    const p = PLATFORM[a.platform] ?? PLATFORM.portfolio;
                    return (
                      <Pressable key={a.id} onPress={() => a.url && Linking.openURL(a.url)} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.surfaceLow, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4 }}>
                        <MIcon name={p.icon} size={13} color={colors.primary} />
                        <Text style={[st.type.labelSm, { color: colors.onSurface, fontFamily: 'PlusJakartaSans_600SemiBold' }]}>{p.label}</Text>
                        <MIcon name="north_east" size={12} color={colors.onSurfaceVariant} />
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}
            </View>
          </View>

          <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: levelChip.bg, borderRadius: st.radius.full, paddingHorizontal: 12, paddingVertical: 6 }}>
            <MIcon name={levelChip.icon} size={16} color={levelChip.fg} />
            <Text style={[st.type.labelMd, { color: levelChip.fg, fontFamily: 'PlusJakartaSans_700Bold' }]}>{levelChip.label}</Text>
          </View>
          <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.secondaryFixed, borderRadius: st.radius.full, paddingHorizontal: 12, paddingVertical: 6 }}>
            <MIcon name="bolt" size={16} color={colors.secondary} />
            <Text style={[st.type.labelMd, { color: colors.onSecondaryFixed }]}>Niveau {lvl.level} — {lvl.name} ({profile.xp ?? 0} XP)</Text>
          </View>
          <View style={{ gap: 6 }}>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.surfaceContainer, overflow: 'hidden' }}>
              <View style={{ width: `${Math.max(4, Math.round(lvl.progress * 100))}%`, height: 6, borderRadius: 3, backgroundColor: colors.primary }} />
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={[st.type.labelSm, { color: colors.onSurface, fontFamily: 'PlusJakartaSans_600SemiBold' }]}>{lvl.next ? `Objectif : atteindre « ${lvl.next.name} »` : 'Niveau maximum atteint'}</Text>
              {lvl.next ? <Text style={[st.type.labelSm, { color: colors.onSurface }]}>{profile.xp ?? 0} / {lvl.next.min} XP</Text> : null}
            </View>
          </View>
          {(badges?.length ?? 0) > 0 ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {badges?.map((b) => (
                <View key={b.slug} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.surfaceLow, borderRadius: st.radius.full, paddingHorizontal: 10, paddingVertical: 4 }}>
                  <Text style={{ fontSize: 12 }}>{b.icon}</Text>
                  <Text style={[st.type.labelSm, { color: colors.onSurface, fontFamily: 'PlusJakartaSans_600SemiBold' }]}>{b.label}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </Card>

        {/* bio */}
        {profile.bio ? (
          <View style={{ backgroundColor: colors.surfaceLow, borderRadius: st.radius['2xl'], padding: st.space.md }}>
            <Text style={[st.type.bodyLg, { color: colors.onSurface, lineHeight: 26 }]}>« {profile.bio} »</Text>
          </View>
        ) : null}

        {/* honest numbers */}
        <View style={{ flexDirection: 'row', gap: st.space.xs }}>
          {[
            [String(stats?.collabs_completed ?? 0), 'Collabs validées'],
            [rating ? `${Number(rating.avg_rating).toFixed(1)} ★` : '—', rating ? `${rating.review_count} avis vérifiés` : "Pas encore d'avis"],
            [creator.min_followers > 0 ? `${creator.min_followers}+` : '0', 'Abonnés requis'],
          ].map(([v, l]) => (
            <View key={l} style={[{ flex: 1, backgroundColor: colors.surfaceLowest, borderRadius: st.radius.xl, paddingVertical: st.space.sm, alignItems: 'center', gap: 2 }, shadows.card]}>
              <Text style={[st.type.headlineSm, { color: colors.onSurface }]}>{v}</Text>
              <Text style={[st.type.labelSm, { color: colors.onSurfaceVariant, fontFamily: 'PlusJakartaSans_500Medium', textAlign: 'center' }]}>{l}</Text>
            </View>
          ))}
        </View>

        {need ? (
          <Pressable onPress={() => router.push(`/project/${need.id}`)} style={[{ backgroundColor: colors.primary, borderRadius: st.radius['2xl'], padding: st.space.md, gap: 4 }, shadows.floating]}>
            <Text style={[st.type.labelSm, { color: 'rgba(255,255,255,0.8)', letterSpacing: 1 }]}>⚡ 1 BESOIN OUVERT</Text>
            <Text style={[st.type.headlineSm, { color: '#FFF' }]}>{need.title}</Text>
            <Text style={[st.type.bodySm, { color: 'rgba(255,255,255,0.9)' }]}>
              {formatWhen(need.scheduled_date, need.scheduled_time)}
              {need.location ? ` · ${need.location}` : ''}
            </Text>
            <View style={{ backgroundColor: '#FFF', borderRadius: st.radius.xl, paddingVertical: 10, alignItems: 'center', marginTop: 8 }}>
              <Text style={[st.type.labelLg, { color: colors.primary, fontFamily: 'PlusJakartaSans_700Bold' }]}>Voir l'annonce & postuler →</Text>
            </View>
          </Pressable>
        ) : null}

        {/* social accounts */}
        {shared.length > 0 ? (
          <Card>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                <MIcon name="share_reviews" size={22} color={colors.primary} />
                <Text style={[st.type.headlineSm, { color: colors.onSurface, flex: 1 }]}>Réseaux & Portfolios connectés</Text>
              </View>
              <View style={{ backgroundColor: colors.tertiaryFixed, borderRadius: st.radius.full, paddingHorizontal: 10, paddingVertical: 4 }}>
                <Text style={[st.type.labelSm, { color: colors.onTertiaryFixed }]}>{shared.length} compte{shared.length > 1 ? 's' : ''} lié{shared.length > 1 ? 's' : ''}</Text>
              </View>
            </View>
            {shared.map((a) => {
              const p = PLATFORM[a.platform as SocialPlatform] ?? PLATFORM.portfolio;
              return (
                <View key={a.id} style={{ flexDirection: 'row', alignItems: 'center', gap: st.space.sm, backgroundColor: colors.surfaceLow, borderRadius: st.radius.xl, padding: st.space.xs + 2 }}>
                  <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: p.bg, alignItems: 'center', justifyContent: 'center' }}>
                    <MIcon name={p.icon} size={22} color="#FFFFFF" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={[st.type.labelLg, { color: colors.onSurface, fontFamily: 'PlusJakartaSans_700Bold' }]}>{p.label}</Text>
                      {a.verified ? <MIcon name="verified" size={14} color={colors.tertiary} /> : <Text style={[st.type.labelSm, { color: colors.onSurfaceVariant, fontFamily: 'PlusJakartaSans_400Regular' }]}>Lien manuel</Text>}
                    </View>
                    <Text style={[st.type.bodySm, { color: colors.onSurfaceVariant }]} numberOfLines={1}>
                      {a.handle ?? a.url}
                      {a.followers != null ? ` · ${a.followers.toLocaleString('fr-FR')} abonnés (déclaré)` : ''}
                    </Text>
                  </View>
                  {a.url ? (
                    <Pressable onPress={() => Linking.openURL(a.url as string)} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.secondaryFixed, borderRadius: st.radius.lg, paddingHorizontal: 10, paddingVertical: 6 }}>
                      <Text style={[st.type.labelSm, { color: colors.secondary, fontFamily: 'PlusJakartaSans_700Bold' }]} numberOfLines={1}>Ouvrir</Text>
                      <MIcon name="open_in_new" size={13} color={colors.secondary} />
                    </Pressable>
                  ) : null}
                </View>
              );
            })}
            {creator.min_followers === 0 ? (
              <Text style={[st.type.bodySm, { color: colors.onSurfaceVariant, textAlign: 'center' }]}>
                <Text style={{ color: colors.tertiary, fontFamily: 'PlusJakartaSans_700Bold' }}>Ici, 0 abonné requis.</Text> Seule compte l'envie sincère de pratiquer et d'échanger.
              </Text>
            ) : null}
          </Card>
        ) : null}

        {/* appetences & skills */}
        {interests.length + creator.learning.length + creator.equipment.length > 0 ? (
          <Card style={{ gap: st.space.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary }} />
                <Text style={[st.type.headlineSm, { color: colors.onSurface }]}>Appétences & Compétences</Text>
              </View>
              <View style={{ backgroundColor: colors.surfaceHigh, borderRadius: st.radius.full, paddingHorizontal: 10, paddingVertical: 4 }}>
                <Text style={[st.type.labelSm, { color: colors.onSurfaceVariant }]}>En pratique</Text>
              </View>
            </View>
            {interests.length > 0 ? (
              <View style={{ gap: 8 }}>
                <Mini label="Ce que j'adore expérimenter :" />
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {interests.map((t) => (
                    <View key={t} style={{ backgroundColor: colors.primaryFixed, borderRadius: st.radius.full, paddingHorizontal: 12, paddingVertical: 6 }}>
                      <Text style={[st.type.labelMd, { color: colors.primary, fontFamily: 'PlusJakartaSans_700Bold' }]}>{hashtag(t)}</Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}
            {creator.learning.length > 0 ? (
              <View style={{ gap: 8 }}>
                <Mini label="Ce que je souhaite apprendre :" />
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {creator.learning.map((t) => (
                    <View key={t} style={{ backgroundColor: colors.secondaryFixed, borderRadius: st.radius.full, paddingHorizontal: 12, paddingVertical: 6 }}>
                      <Text style={[st.type.labelMd, { color: colors.secondary, fontFamily: 'PlusJakartaSans_700Bold' }]}>{hashtag(t)}</Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}
            {creator.equipment.length > 0 ? (
              <View style={{ backgroundColor: colors.surfaceLow, borderRadius: st.radius.xl, padding: st.space.sm, gap: 6 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <MIcon name="inventory_2" size={18} color={colors.tertiary} />
                  <Text style={[st.type.labelLg, { color: colors.onSurface, fontFamily: 'PlusJakartaSans_700Bold' }]}>Kit de tournage disponible</Text>
                </View>
                {creator.equipment.map((g) => (
                  <View key={g} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <MIcon name="check_circle" size={16} color={colors.success} />
                    <Text style={[st.type.bodyMd, { color: colors.onSurface, flex: 1 }]}>{g}</Text>
                  </View>
                ))}
              </View>
            ) : null}
          </Card>
        ) : null}

        {/* first experiments / portfolio */}
        {(portfolio?.length ?? 0) > 0 ? (
          <Card>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' }}>
              <View style={{ flex: 1 }}>
                <Text style={[st.type.headlineMd, { color: colors.onSurface }]}>{creator.experience_level === 'beginner' ? 'Premières expérimentations' : 'Créations & collaborations'}</Text>
                <Text style={[st.type.bodySm, { color: colors.onSurfaceVariant }]}>{creator.experience_level === 'beginner' ? 'Essais vidéo bruts sans filtres de perfection' : 'Co-crédits validés sur CREW'}</Text>
              </View>
              <View style={{ backgroundColor: colors.primaryFixed, borderRadius: st.radius.full, paddingHorizontal: 10, paddingVertical: 4 }}>
                <Text style={[st.type.labelSm, { color: colors.primary }]}>{portfolio?.length} clip{(portfolio?.length ?? 0) > 1 ? 's' : ''}</Text>
              </View>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: st.space.xs }}>
              {portfolio?.map((item) => (
                <View key={item.id} style={{ width: '48.5%', gap: 6 }}>
                  <View style={{ aspectRatio: 9 / 16, borderRadius: st.radius.xl, overflow: 'hidden', backgroundColor: colors.surfaceContainer }}>
                    <PortfolioThumbnail item={item} size="fill" />
                    <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 90 }}>
                      {[0.04, 0.1, 0.2, 0.32, 0.46, 0.62].map((o, i) => (
                        <View key={i} style={{ flex: 1, backgroundColor: `rgba(19,27,46,${o})` }} />
                      ))}
                    </View>
                    {item.duration_seconds ? (
                      <View style={{ position: 'absolute', top: 8, left: 8, backgroundColor: 'rgba(19,27,46,0.6)', borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2 }}>
                        <Text style={[st.type.labelSm, { color: '#FFF' }]}>
                          0:{String(item.duration_seconds).padStart(2, '0')}
                        </Text>
                      </View>
                    ) : null}
                    <View style={{ position: 'absolute', left: 8, right: 8, bottom: 8 }}>
                      <Text style={[st.type.labelMd, { color: '#FFF', fontFamily: 'PlusJakartaSans_700Bold' }]} numberOfLines={1}>{item.title ?? 'Création'}</Text>
                      {item.description ? <Text style={[st.type.labelSm, { color: 'rgba(255,255,255,0.85)', fontFamily: 'PlusJakartaSans_400Regular' }]} numberOfLines={1}>{item.description}</Text> : null}
                    </View>
                  </View>
                  <View style={{ alignItems: 'center', backgroundColor: item.collaboration_id ? colors.secondaryFixed : colors.primaryFixed, borderRadius: 4, paddingVertical: 4 }}>
                    <Text style={[st.type.labelSm, { color: item.collaboration_id ? colors.onSecondaryFixed : colors.onPrimaryFixed, fontFamily: 'PlusJakartaSans_500Medium' }]} numberOfLines={1}>
                      {item.portfolio_credits.length > 0 ? item.portfolio_credits.map((c) => `@${c.profiles?.username}`).join(' · ') : item.collaboration_id ? 'Collab validée' : 'Auto-production'}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          </Card>
        ) : null}

        {/* reviews */}
        {(reviews?.length ?? 0) > 0 ? (
          <Card>
            <Text style={[st.type.headlineMd, { color: colors.onSurface, textAlign: 'center' }]}>{creator.experience_level === 'beginner' ? 'Avis de première session' : 'Avis de créateurs'}</Text>
            {reviews?.map((r) => {
              const rv = r.profiles as unknown as { full_name: string; username?: string; avatar_url: string | null } | null;
              return (
                <View key={r.id} style={{ backgroundColor: colors.surfaceLow, borderRadius: st.radius.xl, padding: st.space.sm, gap: st.space.xs }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <View style={{ width: 40, height: 40, borderRadius: 20, overflow: 'hidden', backgroundColor: colors.primaryFixed, alignItems: 'center', justifyContent: 'center' }}>
                      {rv?.avatar_url ? <Image source={{ uri: rv.avatar_url }} style={{ width: 40, height: 40 }} /> : <Text style={[st.type.labelMd, { color: colors.onPrimaryFixed }]}>{rv?.full_name?.charAt(0)}</Text>}
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[st.type.labelLg, { color: colors.onSurface, fontFamily: 'PlusJakartaSans_700Bold' }]}>{rv?.full_name}</Text>
                      {rv?.username ? <Text style={[st.type.bodySm, { color: colors.onSurfaceVariant }]}>@{rv.username}</Text> : null}
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <MIcon name="star" size={14} color={colors.primary} />
                      <Text style={[st.type.labelSm, { color: colors.onSurface, fontFamily: 'PlusJakartaSans_700Bold' }]}>{r.rating}/5</Text>
                    </View>
                  </View>
                  {r.comment ? <Text style={[st.type.bodyMd, { color: colors.onSurface, fontStyle: 'italic', lineHeight: 22 }]}>« {r.comment} »</Text> : null}
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    {rv?.username ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.successSoft, borderRadius: st.radius.full, paddingHorizontal: 10, paddingVertical: 3 }}>
                        <MIcon name="check" size={13} color={colors.success} />
                        <Text style={[st.type.labelSm, { color: colors.success, fontFamily: 'PlusJakartaSans_600SemiBold' }]}>Collab vérifiée avec @{rv.username}</Text>
                      </View>
                    ) : <View />}
                    <Text style={[st.type.labelSm, { color: colors.onSurfaceVariant, fontFamily: 'PlusJakartaSans_400Regular' }]}>{timeAgo(r.created_at)}</Text>
                  </View>
                </View>
              );
            })}
          </Card>
        ) : null}

        {/* kindness pledge */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: st.space.sm, backgroundColor: colors.primaryFixed, borderRadius: st.radius['2xl'], padding: st.space.md }}>
          <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surfaceLowest, alignItems: 'center', justifyContent: 'center' }}>
            <MIcon name="verified_user" size={22} color={colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[st.type.labelLg, { color: colors.onSurface, fontFamily: 'PlusJakartaSans_700Bold' }]}>Engagement Bienveillance CREW</Text>
            <Text style={[st.type.bodySm, { color: colors.onSurfaceVariant }]}>Chaque créateur est respecté, quel que soit son niveau. Voir la Charte.</Text>
          </View>
        </View>
      </ScrollView>

      {/* fixed actions */}
      <View style={[{ position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: colors.background, paddingHorizontal: st.gutter, paddingTop: st.space.sm, paddingBottom: st.space.md, gap: st.space.xs }, shadows.floating]}>
        {mine ? (
          <Pressable onPress={() => router.push('/profile-edit/collab')} style={{ height: 52, borderRadius: st.radius['2xl'], backgroundColor: colors.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            <MIcon name="edit" size={20} color={colors.primaryText} />
            <Text style={[st.type.labelLg, { color: colors.primaryText, fontFamily: 'PlusJakartaSans_700Bold' }]}>Modifier mon profil</Text>
          </Pressable>
        ) : (
          <>
            <Pressable onPress={() => setInviteOpen(true)} style={[{ height: 52, borderRadius: st.radius['2xl'], backgroundColor: colors.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }, shadows.floating]}>
              <MIcon name="rocket_launch" size={20} color={colors.primaryText} />
              <Text style={[st.type.labelLg, { color: colors.primaryText, fontFamily: 'PlusJakartaSans_700Bold' }]}>Inviter à créer une collab 🚀</Text>
            </Pressable>
            <View style={{ flexDirection: 'row', gap: st.space.xs }}>
              <Pressable onPress={() => message.mutate()} style={{ flex: 1, height: 48, borderRadius: st.radius['2xl'], backgroundColor: colors.secondaryFixed, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: message.isPending ? 0.6 : 1 }}>
                <MIcon name="chat_bubble_outline" size={18} color={colors.secondary} />
                <Text style={[st.type.labelLg, { color: colors.onSecondaryFixed, fontFamily: 'PlusJakartaSans_700Bold' }]}>Envoyer un message 💬</Text>
              </Pressable>
              <Pressable onPress={share} style={{ width: 48, height: 48, borderRadius: st.radius['2xl'], backgroundColor: colors.secondaryFixed, alignItems: 'center', justifyContent: 'center' }}>
                <MIcon name="share" size={20} color={colors.secondary} />
              </Pressable>
              <Pressable onPress={() => router.push({ pathname: '/report/[id]', params: { id: profile.id } })} accessibilityLabel="Signaler" style={{ width: 48, height: 48, borderRadius: st.radius['2xl'], backgroundColor: colors.secondaryFixed, alignItems: 'center', justifyContent: 'center' }}>
                <MIcon name="flag" size={20} color={colors.secondary} />
              </Pressable>
            </View>
            <Text style={[st.type.labelSm, { color: colors.onSurfaceVariant, textAlign: 'center', fontFamily: 'PlusJakartaSans_500Medium' }]}>Tournage sans pression • Respect du rythme d'apprentissage</Text>
          </>
        )}
      </View>
      <InviteModal visible={inviteOpen} target={{ id: profile.id, name: profile.full_name }} onClose={() => setInviteOpen(false)} />
    </View>
  );
}
