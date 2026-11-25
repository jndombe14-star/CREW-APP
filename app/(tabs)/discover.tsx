import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Chip } from '@/components/Chip';
import { EmptyState } from '@/components/EmptyState';
import { Icon } from '@/components/Icon';
import { Input } from '@/components/Input';
import { InviteModal } from '@/components/InviteModal';
import { ProgressBar } from '@/components/ProgressBar';
import { Screen } from '@/components/Screen';
import { SectionHeader } from '@/components/SectionHeader';
import { SegmentedControl } from '@/components/SegmentedControl';
import { TabHeader } from '@/components/TabHeader';
import { ZonePicker } from '@/components/ZonePicker';
import { PersonCard } from '@/components/cards/PersonCard';
import { ProjectCard } from '@/components/cards/ProjectCard';
import { SpotCard } from '@/components/cards/SpotCard';
import { useDiscover } from '@/features/discover/useDiscover';
import { useOpenProjects } from '@/features/discover/useOpenProjects';
import { useNearbySpots } from '@/features/spots/useSpots';
import { levelFor } from '@/lib/levels';
import { useAuthStore } from '@/store/authStore';
import { useZoneStore } from '@/store/zoneStore';
import { useTheme } from '@/theme/useTheme';
import type { DiscoverPerson } from '@/lib/database.types';

type Mode = 'entraide' | 'visibilite' | 'pro';
const MODE_OPTIONS: { key: Mode; label: string }[] = [
  { key: 'entraide', label: 'Entraide' },
  { key: 'visibilite', label: 'Visibilité' },
  { key: 'pro', label: 'Presta PRO' },
];
const PROJECT_TYPES: Record<Mode, string[]> = {
  entraide: ['free', 'collaboration', 'group'],
  visibilite: ['exchange'],
  pro: ['paid'],
};

export default function Discover() {
  const { colors, spacing, radius, typography } = useTheme();
  const router = useRouter();
  const profile = useAuthStore((s) => s.profile);
  const { zone, status, init } = useZoneStore();

  const [mode, setMode] = useState<Mode>('entraide');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [radius_, setRadius] = useState(15);
  const [zoneOpen, setZoneOpen] = useState(false);
  const [invite, setInvite] = useState<{ id: string; name: string } | null>(null);

  useEffect(() => {
    init();
  }, [init]);
  useEffect(() => {
    const t = setTimeout(() => setQuery(search), 350);
    return () => clearTimeout(t);
  }, [search]);

  const lat = zone?.latitude ?? null;
  const lng = zone?.longitude ?? null;
  const kind = mode === 'pro' ? 'pro' : 'collab';

  const people = useDiscover({
    kind,
    lat,
    lng,
    radiusKm: radius_,
    query,
    onlyAvailable,
    accepts: mode === 'entraide' ? 'free' : mode === 'visibilite' ? 'exchange' : null,
  }, status !== 'loading');
  const projects = useOpenProjects({ lat, lng, radiusKm: radius_ * 2, types: PROJECT_TYPES[mode], query });
  const spots = useNearbySpots(lat, lng, Math.max(radius_, 10));

  const { ready, others } = useMemo(() => {
    const list = people.data ?? [];
    return { ready: list.filter((p) => p.is_available), others: list.filter((p) => !p.is_available) };
  }, [people.data]);

  const level = levelFor(profile?.xp ?? 0);
  const openPerson = (p: DiscoverPerson) => router.push(p.kind === 'pro' ? `/pro/${p.profile_id}` : `/collab/${p.profile_id}`);
  const actOnPerson = (p: DiscoverPerson) => (p.kind === 'pro' ? router.push(`/pro/${p.profile_id}`) : setInvite({ id: p.profile_id, name: p.full_name }));

  const nothing = !people.isLoading && (people.data?.length ?? 0) === 0;

  return (
    <Screen scroll>
      <TabHeader title="Découvrir" overline="CREW" />

      <Pressable onPress={() => router.push('/challenges')}>
        <Card style={{ gap: spacing.sm, padding: spacing.md }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <Icon name="flame" size={18} color={colors.primary} />
              <Text style={[typography.bodyStrong, { color: colors.text }]}>
                Niveau {level.level} — {level.name}
              </Text>
            </View>
            <Text style={[typography.label, { color: colors.primary }]}>Défis & Academy</Text>
          </View>
          <ProgressBar value={level.progress} />
          <Text style={[typography.caption, { color: colors.textMuted }]}>
            {profile?.xp ?? 0} XP{level.next ? ` · encore ${level.toNext} XP pour « ${level.next.name} »` : ' · niveau max atteint'}
          </Text>
        </Card>
      </Pressable>

      <Input icon="search" placeholder="Créateur, spot, FX3, studio…" value={search} onChangeText={setSearch} returnKeyType="search" />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
        <Chip label="Dispos maintenant" icon="flash" tone="primary" selected={onlyAvailable} count={ready.length} onPress={() => setOnlyAvailable((v) => !v)} />
        <Chip label={zone?.label ?? 'Choisir une zone'} icon="location-outline" onPress={() => setZoneOpen(true)} />
        <Chip label={`Rayon ${radius_} km`} icon="radio-outline" onPress={() => setRadius(radius_ >= 50 ? 5 : radius_ === 5 ? 15 : radius_ === 15 ? 30 : 50)} />
      </ScrollView>

      <View style={{ gap: spacing.xs }}>
        <Text style={[typography.label, { color: colors.textMuted }]}>MODE D'INTERACTION</Text>
        <SegmentedControl options={MODE_OPTIONS} value={mode} onChange={setMode} />
      </View>

      {people.isLoading ? <ActivityIndicator color={colors.primary} style={{ marginVertical: spacing.xl }} /> : null}

      {!people.isLoading && ready.length > 0 ? (
        <View style={{ gap: spacing.md }}>
          <SectionHeader title={mode === 'pro' ? `Pros disponibles (${ready.length})` : `Prêts à tourner aujourd'hui (${ready.length})`} />
          {ready.map((p) => (
            <PersonCard key={`${p.kind}-${p.profile_id}`} person={p} onOpen={() => openPerson(p)} onAction={() => actOnPerson(p)} />
          ))}
        </View>
      ) : null}

      {nothing ? (
        <Card style={{ gap: spacing.md }}>
          <EmptyState
            icon="🧭"
            title={mode === 'pro' ? 'Aucun pro avec ces critères' : 'Aucun créateur disponible avec ces critères'}
            description={`Personne ne correspond autour de ${zone?.label ?? 'toi'}${query ? ` pour « ${query} »` : ''}. Élargis ta recherche ou lance le premier besoin.`}
          />
          <Button label={`Élargir le rayon à ${radius_ >= 30 ? 100 : radius_ >= 15 ? 50 : 15} km`} icon="compass" onPress={() => setRadius(radius_ >= 30 ? 100 : radius_ >= 15 ? 50 : 15)} />
          <Button
            label="Réinitialiser les filtres"
            variant="secondary"
            icon="refresh"
            onPress={() => {
              setSearch('');
              setOnlyAvailable(false);
              setRadius(15);
            }}
          />
          <Button label="Publier un besoin ici" variant="ghost" icon="megaphone-outline" onPress={() => router.push('/project/new')} />
        </Card>
      ) : null}

      {!people.isLoading && !onlyAvailable && others.length > 0 ? (
        <View style={{ gap: spacing.md }}>
          <SectionHeader title={mode === 'pro' ? 'Autres professionnels' : 'Autres créateurs près de toi'} subtitle="Pas dispos pour l'instant, mais ouverts aux invitations." />
          {others.map((p) => (
            <PersonCard key={`${p.kind}-${p.profile_id}`} person={p} onOpen={() => openPerson(p)} onAction={() => actOnPerson(p)} />
          ))}
        </View>
      ) : null}

      <View style={{ gap: spacing.md }}>
        <SectionHeader title="Besoins ouverts autour de toi" actionLabel="Publier" onAction={() => router.push('/project/new')} />
        {projects.isLoading ? <ActivityIndicator color={colors.primary} /> : null}
        {(projects.data ?? []).slice(0, 5).map((p) => (
          <ProjectCard key={p.id} project={p} onOpen={() => router.push(`/project/${p.id}`)} />
        ))}
        {!projects.isLoading && (projects.data?.length ?? 0) === 0 ? (
          <Text style={[typography.body, { color: colors.textMuted }]}>Aucun besoin ouvert dans cette zone pour ce mode. Sois le premier à en publier un !</Text>
        ) : null}
      </View>

      <View style={{ gap: spacing.md }}>
        <SectionHeader title="Spots de création populaires" actionLabel="Carte des spots" onAction={() => router.push('/map')} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.md }}>
          {(spots.data ?? []).slice(0, 8).map((s) => (
            <SpotCard key={s.id} spot={s} onOpen={() => router.push(`/spot/${s.id}`)} />
          ))}
        </ScrollView>
        {!spots.isLoading && (spots.data?.length ?? 0) === 0 ? (
          <Text style={[typography.body, { color: colors.textMuted }]}>Aucun spot référencé ici pour l'instant.</Text>
        ) : null}
      </View>

      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.primarySoft, borderColor: colors.primarySoft }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[typography.bodyStrong, { color: colors.text }]}>Un spot secret à partager ?</Text>
          <Text style={[typography.caption, { color: colors.textMuted }]}>Gagne 30 XP et le badge de dénicheur de talents.</Text>
        </View>
        <Button label="Ajouter" size="sm" onPress={() => router.push('/spot/new')} />
      </Card>

      <ZonePicker visible={zoneOpen} onClose={() => setZoneOpen(false)} />
      <InviteModal visible={!!invite} target={invite} onClose={() => setInvite(null)} />
    </Screen>
  );
}
