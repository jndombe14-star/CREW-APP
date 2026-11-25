import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { BackBar } from '@/components/BackBar';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Chip } from '@/components/Chip';
import { Input } from '@/components/Input';
import { Screen } from '@/components/Screen';
import { SectionHeader } from '@/components/SectionHeader';
import { LevelCard } from '@/components/profile/ProfileParts';
import { useChallengeActions, useChallenges, useFormats, useGuides } from '@/features/growth/useGrowth';
import { useProfileBadges } from '@/features/profile-detail/useProfileExtras';
import { useAuthStore } from '@/store/authStore';
import { useTheme } from '@/theme/useTheme';
import type { Challenge, ChallengeEntry } from '@/lib/database.types';

const LEVEL = { beginner: 'Débutant bienvenu', intermediate: 'Intermédiaire', pro: 'Expérimenté' } as const;
const STATUS = { joined: 'Inscrit', submitted: 'Soumis — en attente de validation', validated: 'Validé ✓', rejected: 'Non validé' } as const;

export default function Challenges() {
  const { colors, spacing, radius, typography } = useTheme();
  const router = useRouter();
  const profile = useAuthStore((s) => s.profile);
  const { data: badges } = useProfileBadges(profile?.id);
  const { data, isLoading } = useChallenges();
  const { data: guides } = useGuides();
  const { data: formats } = useFormats();
  const actions = useChallengeActions();
  const [open, setOpen] = useState<string | null>(null);
  const [url, setUrl] = useState('');
  const [partner, setPartner] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const entryFor = (c: Challenge): ChallengeEntry | undefined => data?.entries.find((e) => e.challenge_id === c.id && (e.profile_id === profile?.id || e.partner_id === profile?.id));
  const featured = data?.challenges.filter((c) => c.kind === 'featured') ?? [];
  const quick = data?.challenges.filter((c) => c.kind === 'quick') ?? [];
  const categories = [...new Set((guides?.guides ?? []).map((g) => g.category))];
  const shownGuides = (guides?.guides ?? []).filter((g) => !category || g.category === category);

  const run = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError((e as { message?: string }).message ?? 'Action impossible.');
    }
  };

  const renderChallenge = (c: Challenge, big: boolean) => {
    const entry = entryFor(c);
    const days = c.ends_at ? Math.max(0, Math.ceil((new Date(c.ends_at).getTime() - Date.now()) / 86400000)) : null;
    return (
      <Card key={c.id} style={{ gap: spacing.sm }}>
        <View style={{ flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap' }}>
          <Badge label={`+${c.reward_xp} XP`} tone="collab" />
          <Badge label={LEVEL[c.level]} tone="info" />
          {c.badge_slug ? <Badge label="Badge à gagner" tone="success" icon="ribbon" /> : null}
          {days != null ? <Badge label={`${days} j restants`} tone="warning" icon="timer-outline" /> : null}
        </View>
        <Text style={[big ? typography.title : typography.subtitle, { color: colors.text }]}>{c.title}</Text>
        {c.description ? <Text style={[typography.body, { color: colors.textMuted }]}>{c.description}</Text> : null}
        <Text style={[typography.caption, { color: colors.textMuted }]}>{c.participants_count} créateur{c.participants_count > 1 ? 's' : ''} inscrit{c.participants_count > 1 ? 's' : ''}</Text>

        {!entry ? (
          <Button label="Participer" icon="people" onPress={() => run(() => actions.join.mutateAsync(c.id))} loading={actions.join.isPending} />
        ) : (
          <View style={{ gap: spacing.sm }}>
            <Badge label={STATUS[entry.status]} tone={entry.status === 'validated' ? 'success' : entry.status === 'rejected' ? 'danger' : 'neutral'} />
            {(entry.status === 'joined' || entry.status === 'rejected') && entry.profile_id === profile?.id ? (
              open === c.id ? (
                <View style={{ gap: spacing.sm }}>
                  <Input label="Lien de ta vidéo (TikTok, Instagram, Drive…)" autoCapitalize="none" value={url} onChangeText={setUrl} />
                  <Input label="Ton binôme (@pseudo, optionnel)" autoCapitalize="none" value={partner} onChangeText={setPartner} />
                  <Button
                    label="Soumettre pour validation"
                    icon="cloud-upload"
                    onPress={() =>
                      run(async () => {
                        if (!url.trim()) throw new Error('Colle le lien de ta vidéo.');
                        await actions.submit.mutateAsync({ entryId: entry.id, url, partnerUsername: partner });
                        setOpen(null);
                        setUrl('');
                      })
                    }
                    loading={actions.submit.isPending}
                  />
                </View>
              ) : (
                <Button label="Soumettre une vidéo tournée" variant="secondary" icon="cloud-upload-outline" onPress={() => setOpen(c.id)} />
              )
            ) : null}
          </View>
        )}
      </Card>
    );
  };

  return (
    <Screen scroll>
      <BackBar title="Défis & Academy" overline="Progression" />
      {profile ? <LevelCard xp={profile.xp} badges={badges} /> : null}
      {isLoading ? <ActivityIndicator color={colors.primary} /> : null}

      <SectionHeader title="Défis du moment" />
      {featured.map((c) => renderChallenge(c, true))}
      {quick.map((c) => renderChallenge(c, false))}
      {error ? <Text style={[typography.body, { color: colors.danger }]}>{error}</Text> : null}
      <Text style={[typography.caption, { color: colors.textMuted }]}>
        Les vidéos soumises sont relues par l'équipe CREW avant d'attribuer les XP et badges.
      </Text>

      <SectionHeader title="CREW Academy" subtitle={`${guides?.guides.length ?? 0} guides · gagne de l'XP en les terminant`} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
        <Chip label="Tous" selected={!category} onPress={() => setCategory(null)} />
        {categories.map((c) => <Chip key={c} label={c} selected={category === c} onPress={() => setCategory(c)} />)}
      </ScrollView>
      {shownGuides.map((g) => (
        <Pressable key={g.id} onPress={() => router.push(`/academy/${g.slug}`)}>
          <Card style={{ gap: spacing.xs }}>
            <View style={{ flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap' }}>
              <Badge label={LEVEL[g.level]} tone="pro" />
              <Badge label={`${g.duration_min} min`} tone="neutral" icon="time-outline" />
              <Badge label={guides?.done.has(g.id) ? 'Terminé ✓' : `+${g.reward_xp} XP`} tone={guides?.done.has(g.id) ? 'success' : 'collab'} />
            </View>
            <Text style={[typography.subtitle, { color: colors.text }]}>{g.title}</Text>
            {g.summary ? <Text style={[typography.body, { color: colors.textMuted }]}>{g.summary}</Text> : null}
            <Text style={[typography.caption, { color: colors.textSubtle }]}>Par {g.author_name}</Text>
          </Card>
        </Pressable>
      ))}

      <SectionHeader title="Formats validés" subtitle="Sélection éditoriale CREW" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.md }}>
        {(formats ?? []).map((f) => (
          <View key={f.id} style={{ width: 200, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.md, gap: spacing.xs }}>
            <View style={{ flexDirection: 'row', gap: spacing.xs }}>
              <Badge label={f.aspect} tone="info" />
              <Badge label={f.tag} tone="collab" />
            </View>
            <Text style={[typography.bodyStrong, { color: colors.text }]}>{f.title}</Text>
            {f.note ? <Text style={[typography.caption, { color: colors.textMuted }]}>{f.note}</Text> : null}
          </View>
        ))}
      </ScrollView>
    </Screen>
  );
}
