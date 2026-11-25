import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation } from '@tanstack/react-query';
import { BackBar } from '@/components/BackBar';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { FavoriteButton } from '@/components/FavoriteButton';
import { Icon } from '@/components/Icon';
import { InviteModal } from '@/components/InviteModal';
import { PortfolioThumbnail } from '@/components/PortfolioThumbnail';
import { ProfileMenu } from '@/components/ProfileMenu';
import { Screen } from '@/components/Screen';
import { SectionHeader } from '@/components/SectionHeader';
import { LevelCard, ProfileHeader, SocialAccountsBlock, StatsRow, TagGroup } from '@/components/profile/ProfileParts';
import { useCategoryMap } from '@/features/onboarding/useCategories';
import { useCollabProfileDetail } from '@/features/profile-detail/useCollabProfileDetail';
import { useLatestOpenNeed, useProfileBadges, useProfileStats, usePublicPortfolio, useSocialAccounts } from '@/features/profile-detail/useProfileExtras';
import { useProfileRating, useReviewsForProfile } from '@/features/reviews/useReviews';
import { isAvailableNow, formatWhen } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import { useTheme } from '@/theme/useTheme';

const LEVEL_LABEL = { beginner: 'Nouveau créateur', intermediate: 'Créateur confirmé', pro: 'Créateur expérimenté' } as const;

export default function CollabProfileDetail() {
  const { colors, spacing, radius, typography } = useTheme();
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

  if (isLoading) return <Screen><ActivityIndicator color={colors.primary} /></Screen>;
  if (!creator || !creator.profiles) {
    return <Screen><BackBar title="Profil créateur" /><Text style={[typography.body, { color: colors.textMuted }]}>Profil introuvable.</Text></Screen>;
  }

  const profile = creator.profiles;
  const mine = myId === profile.id;
  const available = isAvailableNow(creator.is_available, creator.available_until);
  const chips: { label: string; tone?: 'pro' | 'collab' | 'success' | 'neutral' | 'info' }[] = [
    { label: profile.verification_level === 'pro' ? 'PRO vérifié' : profile.verification_level === 'super_creator' ? 'Super Créateur' : LEVEL_LABEL[creator.experience_level], tone: profile.verification_level === 'none' ? 'collab' : 'info' },
  ];
  if ((stats?.hosted_completed ?? 0) > 0) chips.push({ label: 'Organisateur de tournages', tone: 'pro' });
  if (profile.verification_level !== 'none') chips.push({ label: 'Drops rémunérés activés', tone: 'success' });

  return (
    <Screen scroll>
      <BackBar title="Profil créateur" overline="CREW" right={!mine ? <ProfileMenu profileId={profile.id} name={profile.full_name} /> : undefined} />

      <ProfileHeader profile={profile} available={available} tagline={creator.status_message ?? (available ? 'Dispo maintenant' : null)} chips={chips} />

      {profile.bio ? (
        <Card>
          <Text style={[typography.bodyLg, { color: colors.text }]}>{profile.bio}</Text>
        </Card>
      ) : null}

      <LevelCard xp={profile.xp} badges={badges} />

      <StatsRow
        items={[
          { value: String(stats?.collabs_completed ?? 0), label: 'Collabs validées' },
          { value: rating ? `${Number(rating.avg_rating).toFixed(1)} ★` : '—', label: rating ? `${rating.review_count} avis` : "Pas encore d'avis" },
          { value: creator.min_followers > 0 ? `${creator.min_followers}+` : '0', label: 'Abonnés requis' },
        ]}
      />

      {need ? (
        <Pressable onPress={() => router.push(`/project/${need.id}`)}>
          <View style={{ backgroundColor: colors.primary, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.xs }}>
            <Text style={[typography.micro, { color: '#FFFFFFCC' }]}>⚡ 1 BESOIN OUVERT</Text>
            <Text style={[typography.subtitle, { color: '#FFF' }]}>{need.title}</Text>
            <Text style={[typography.caption, { color: '#FFFFFFD9' }]}>
              {formatWhen(need.scheduled_date, need.scheduled_time)}
              {need.location ? ` · ${need.location}` : ''}
            </Text>
            <View style={{ backgroundColor: '#FFF', borderRadius: radius.md, paddingVertical: spacing.sm, alignItems: 'center', marginTop: spacing.sm }}>
              <Text style={[typography.labelLg, { color: colors.primary }]}>Voir l'annonce & postuler →</Text>
            </View>
          </View>
        </Pressable>
      ) : null}

      <SocialAccountsBlock accounts={accounts ?? []} />

      <Card style={{ gap: spacing.md }}>
        <Text style={[typography.subtitle, { color: colors.text }]}>Appétences & compétences</Text>
        <TagGroup title="CE QUE J'ADORE EXPÉRIMENTER" tags={[...creator.interests.map((s) => categories.get(s)?.label ?? s), ...creator.skills]} tone="collab" />
        <TagGroup title="CE QUE JE SOUHAITE APPRENDRE" tags={creator.learning} tone="pro" />
        {creator.interests.length + creator.skills.length + creator.learning.length === 0 ? (
          <Text style={[typography.body, { color: colors.textMuted }]}>Ce créateur n'a pas encore renseigné ses centres d'intérêt.</Text>
        ) : null}
      </Card>

      {creator.equipment.length > 0 ? (
        <Card style={{ gap: spacing.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Icon name="videocam-outline" size={18} color={colors.secondary} />
            <Text style={[typography.bodyStrong, { color: colors.text }]}>Kit de tournage disponible</Text>
          </View>
          {creator.equipment.map((g) => (
            <View key={g} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <Icon name="checkmark-circle" size={16} color={colors.success} />
              <Text style={[typography.body, { color: colors.text }]}>{g}</Text>
            </View>
          ))}
        </Card>
      ) : null}

      {(portfolio?.length ?? 0) > 0 ? (
        <View style={{ gap: spacing.sm }}>
          <SectionHeader title="Créations & collaborations" subtitle="Co-crédits validés sur CREW" />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
            {portfolio?.map((item) => (
              <View key={item.id} style={{ width: '47%', gap: 4 }}>
                <PortfolioThumbnail item={item} size={150} />
                <Text style={[typography.caption, { color: colors.text }]} numberOfLines={1}>{item.title ?? 'Création'}</Text>
                {item.portfolio_credits.length > 0 ? (
                  <Text style={[typography.micro, { color: colors.secondary }]} numberOfLines={1}>
                    {item.portfolio_credits.map((c) => `@${c.profiles?.username}`).join(' · ')}
                  </Text>
                ) : null}
              </View>
            ))}
          </View>
        </View>
      ) : null}

      {(reviews?.length ?? 0) > 0 ? (
        <View style={{ gap: spacing.sm }}>
          <SectionHeader title="Avis de créateurs" subtitle={`${reviews?.length} retour${(reviews?.length ?? 0) > 1 ? 's' : ''} vérifié${(reviews?.length ?? 0) > 1 ? 's' : ''}`} />
          {reviews?.map((r) => (
            <Card key={r.id} style={{ gap: spacing.xs }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={[typography.bodyStrong, { color: colors.text }]}>{r.profiles?.full_name}</Text>
                <Text style={{ color: '#F5A623' }}>{'★'.repeat(r.rating)}</Text>
              </View>
              {r.comment ? <Text style={[typography.body, { color: colors.textMuted }]}>“{r.comment}”</Text> : null}
            </Card>
          ))}
        </View>
      ) : null}

      <Card style={{ flexDirection: 'row', gap: spacing.md, backgroundColor: colors.secondarySoft, borderColor: colors.secondarySoft }}>
        <Icon name="heart" size={20} color={colors.secondary} />
        <Text style={[typography.body, { color: colors.text, flex: 1 }]}>Engagement bienveillance CREW : chaque créateur est respecté, quel que soit son niveau. Voir la Charte.</Text>
      </Card>

      {mine ? (
        <Button label="Modifier mon profil" icon="create-outline" onPress={() => router.push('/profile-edit/collab')} />
      ) : (
        <View style={{ gap: spacing.sm }}>
          <Button label="Inviter à créer une collab" icon="rocket" onPress={() => setInviteOpen(true)} />
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <View style={{ flex: 1 }}>
              <Button label="Envoyer un message" icon="chatbubble-outline" variant="secondary" onPress={() => message.mutate()} loading={message.isPending} />
            </View>
            <FavoriteButton profileId={profile.id} boxed />
          </View>
        </View>
      )}
      <InviteModal visible={inviteOpen} target={{ id: profile.id, name: profile.full_name }} onClose={() => setInviteOpen(false)} />
    </Screen>
  );
}
