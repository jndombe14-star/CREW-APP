import { useState } from 'react';
import { ActivityIndicator, Image, Linking, ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Avatar } from '@/components/Avatar';
import { BackBar } from '@/components/BackBar';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { Input } from '@/components/Input';
import { Screen } from '@/components/Screen';
import { SectionHeader } from '@/components/SectionHeader';
import { StarPicker } from '@/components/StarPicker';
import { CROWD_LABEL } from '@/components/cards/SpotCard';
import { ProjectCard } from '@/components/cards/ProjectCard';
import type { ProjectWithHost } from '@/features/discover/useOpenProjects';
import { useReviewSpot, useSpot, useSpotFlags, useSpotPhotos, useSpotReviews } from '@/features/spots/useSpots';
import { mapsUrl } from '@/lib/location';
import { pickAndUploadImage } from '@/lib/storage';
import { supabase } from '@/lib/supabase';
import { timeAgo } from '@/lib/format';
import { useAuthStore } from '@/store/authStore';
import { useTheme } from '@/theme/useTheme';

export default function SpotDetail() {
  const { colors, spacing, radius, typography } = useTheme();
  const router = useRouter();
  const qc = useQueryClient();
  const { id } = useLocalSearchParams<{ id: string }>();
  const myId = useAuthStore((s) => s.session?.user.id);
  const { data: spot, isLoading } = useSpot(id);
  const { data: photos } = useSpotPhotos(id);
  const { data: reviews } = useSpotReviews(id);
  const { flags, toggleAlert, toggleSaved } = useSpotFlags(id);
  const review = useReviewSpot(id ?? '');
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string | null>(null);

  const { data: projects } = useQuery({
    queryKey: ['spot-projects', id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error: qError } = await supabase
        .from('collaborations')
        .select('*, profiles!collaborations_creator_id_fkey(id, full_name, username, avatar_url, verification_level)')
        .eq('spot_id', id as string)
        .eq('status', 'open')
        .order('published_at', { ascending: false });
      if (qError) throw qError;
      return (data ?? []).map((p) => ({ ...(p as object), distanceKm: null })) as unknown as ProjectWithHost[];
    },
  });

  if (isLoading) return <Screen><ActivityIndicator color={colors.primary} /></Screen>;
  if (!spot) return <Screen><BackBar title="Spot" /><Text style={[typography.body, { color: colors.textMuted }]}>Spot introuvable.</Text></Screen>;

  const addPhoto = async () => {
    if (!myId) return;
    try {
      const url = await pickAndUploadImage('portfolio', myId);
      if (!url) return;
      await supabase.from('spot_photos').insert({ spot_id: spot.id, url, created_by: myId });
      qc.invalidateQueries({ queryKey: ['spot-photos', id] });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Impossible d'envoyer la photo.");
    }
  };

  const submitReview = async () => {
    if (!rating) return setError('Choisis une note.');
    setError(null);
    try {
      await review.mutateAsync({ rating, comment });
      setComment('');
    } catch (e) {
      setError(e instanceof Error ? e.message : "Impossible d'enregistrer l'avis.");
    }
  };

  const tiles = [
    { icon: 'sunny-outline' as const, label: 'LUMIÈRE', value: spot.best_light ?? '—' },
    { icon: 'people-outline' as const, label: 'AFFLUENCE', value: spot.crowd ? CROWD_LABEL[spot.crowd] : '—' },
    { icon: 'train-outline' as const, label: 'ACCÈS', value: spot.transit ?? '—' },
  ];
  const gallery = [spot.cover_url, ...(photos ?? []).map((p) => p.url)].filter(Boolean) as string[];

  return (
    <Screen scroll>
      <BackBar title={spot.name} overline={spot.is_official ? 'Spot recommandé CREW' : 'Spot partagé'} />

      {gallery.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
          {gallery.map((url) => (
            <Image key={url} source={{ uri: url }} style={{ width: 240, height: 160, borderRadius: radius.lg }} />
          ))}
        </ScrollView>
      ) : null}

      <View style={{ gap: spacing.xs }}>
        <Text style={[typography.headline, { color: colors.text }]}>{spot.name}</Text>
        <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center', flexWrap: 'wrap' }}>
          {spot.avg_rating ? <Badge label={`★ ${Number(spot.avg_rating).toFixed(1)} (${spot.review_count} avis)`} tone="neutral" /> : <Badge label="Pas encore noté" tone="info" />}
          {spot.zone ? <Text style={[typography.caption, { color: colors.textMuted }]}>{spot.zone}</Text> : null}
        </View>
        {spot.ambiance ? <Text style={[typography.bodyLg, { color: colors.textMuted }]}>{spot.ambiance}</Text> : null}
      </View>

      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        {tiles.map((t) => (
          <View key={t.label} style={{ flex: 1, backgroundColor: colors.surfaceAlt, borderRadius: radius.md, padding: spacing.md, gap: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Icon name={t.icon} size={14} color={colors.secondary} />
              <Text style={[typography.micro, { color: colors.secondary }]}>{t.label}</Text>
            </View>
            <Text style={[typography.bodyStrong, { color: colors.text }]}>{t.value}</Text>
          </View>
        ))}
      </View>

      {spot.description ? <Text style={[typography.body, { color: colors.text }]}>{spot.description}</Text> : null}

      <Button label="Publier un besoin sur ce spot" icon="megaphone" onPress={() => router.push({ pathname: '/project/new', params: { spotId: spot.id } })} />
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <View style={{ flex: 1 }}>
          <Button label="Itinéraire" icon="navigate" variant="secondary" onPress={() => Linking.openURL(mapsUrl(spot.latitude, spot.longitude, spot.name))} />
        </View>
        <View style={{ flex: 1 }}>
          <Button label={flags?.saved ? 'Enregistré' : 'Enregistrer'} icon={flags?.saved ? 'bookmark' : 'bookmark-outline'} variant="secondary" onPress={() => toggleSaved.mutate()} />
        </View>
      </View>

      <Card style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
        <Icon name="notifications-outline" size={22} color={colors.primary} />
        <View style={{ flex: 1 }}>
          <Text style={[typography.bodyStrong, { color: colors.text }]}>Alerte de spot</Text>
          <Text style={[typography.caption, { color: colors.textMuted }]}>Sois prévenu dès qu'un besoin est publié ici.</Text>
        </View>
        <Button label={flags?.alert ? 'Activée' : 'Activer'} size="sm" variant={flags?.alert ? 'secondary' : 'primary'} onPress={() => toggleAlert.mutate()} />
      </Card>

      <View style={{ gap: spacing.md }}>
        <SectionHeader title="Besoins ouverts ici" />
        {(projects ?? []).map((p) => (
          <ProjectCard key={p.id} project={p} onOpen={() => router.push(`/project/${p.id}`)} />
        ))}
        {(projects?.length ?? 0) === 0 ? <Text style={[typography.body, { color: colors.textMuted }]}>Aucun besoin ouvert sur ce spot. Sois le premier !</Text> : null}
      </View>

      <View style={{ gap: spacing.md }}>
        <SectionHeader title="Avis" actionLabel="Ajouter une photo" onAction={addPhoto} />
        <Card style={{ gap: spacing.sm }}>
          <Text style={[typography.bodyStrong, { color: colors.text }]}>Ton avis</Text>
          <StarPicker value={rating} onChange={setRating} />
          <Input placeholder="Un conseil pour les prochains ? (optionnel)" value={comment} onChangeText={setComment} />
          {error ? <Text style={[typography.body, { color: colors.danger }]}>{error}</Text> : null}
          <Button label="Publier mon avis" size="sm" onPress={submitReview} loading={review.isPending} />
        </Card>
        {(reviews ?? []).map((r) => (
          <View key={r.id} style={{ flexDirection: 'row', gap: spacing.md }}>
            <Avatar name={r.profiles?.full_name ?? '?'} uri={r.profiles?.avatar_url} size={36} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[typography.bodyStrong, { color: colors.text }]}>
                {r.profiles?.full_name} <Text style={{ color: '#F5A623' }}>{'★'.repeat(r.rating)}</Text>
              </Text>
              {r.comment ? <Text style={[typography.body, { color: colors.textMuted }]}>{r.comment}</Text> : null}
              <Text style={[typography.caption, { color: colors.textSubtle }]}>{timeAgo(r.created_at)}</Text>
            </View>
          </View>
        ))}
      </View>
    </Screen>
  );
}
