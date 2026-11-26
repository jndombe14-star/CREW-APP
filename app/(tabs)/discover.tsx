import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { InviteModal } from '@/components/InviteModal';
import { MIcon } from '@/components/MIcon';
import { ZonePicker } from '@/components/ZonePicker';
import { CreatorCard } from '@/components/st/CreatorCard';
import { NeedCard } from '@/components/st/NeedCard';
import { FilterPill, SectionTitle } from '@/components/st/Pill';
import { SpotFeatureCard } from '@/components/st/SpotFeatureCard';
import { StScreen } from '@/components/st/StScreen';
import { useDiscover } from '@/features/discover/useDiscover';
import { useOpenProjects } from '@/features/discover/useOpenProjects';
import { useNearbySpots } from '@/features/spots/useSpots';
import { useZoneStore } from '@/store/zoneStore';
import { useTheme } from '@/theme/useTheme';
import type { DiscoverPerson, ExperienceLevel } from '@/lib/database.types';

type Mode = 'entraide' | 'visibilite' | 'pro';
const MODES: { key: Mode; label: string; hint: string }[] = [
  { key: 'entraide', label: 'Entraide', hint: 'Esprit communautaire' },
  { key: 'visibilite', label: 'Visibilité', hint: 'Échange de visibilité' },
  { key: 'pro', label: 'Presta PRO', hint: 'Prestations rémunérées' },
];
const PROJECT_TYPES: Record<Mode, string[]> = { entraide: ['free', 'collaboration', 'group'], visibilite: ['exchange'], pro: ['paid'] };

// Créneau → habitual availability slots chosen at onboarding.
type Slot = 'today' | 'golden' | 'week';
const SLOTS: { key: Slot; label: string; match: string[] | null }[] = [
  { key: 'today', label: "Aujourd'hui", match: null },
  { key: 'golden', label: 'Golden Hour (Samedi)', match: ['weekends', 'evenings'] },
  { key: 'week', label: 'Semaine pro', match: ['weekdays'] },
];
const RADII = [5, 15, 30, 50];
const LEVELS: { key: ExperienceLevel | null; label: string }[] = [
  { key: null, label: 'Tous niveaux' },
  { key: 'beginner', label: 'Débutant bienvenu' },
  { key: 'intermediate', label: 'Intermédiaire' },
  { key: 'pro', label: 'Expérimenté' },
];

function PingDot() {
  const { colors } = useTheme();
  return (
    <View style={{ width: 10, height: 10, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ position: 'absolute', width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary, opacity: 0.35 }} />
      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary }} />
    </View>
  );
}

export default function Discover() {
  const { colors, st, shadows } = useTheme();
  const router = useRouter();
  const { zone, status, init } = useZoneStore();

  const [mode, setMode] = useState<Mode>('entraide');
  const [slot, setSlot] = useState<Slot>('today');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [onlyAvailable, setOnlyAvailable] = useState(true);
  const [equipFilter, setEquipFilter] = useState(false);
  const [modelFilter, setModelFilter] = useState(false);
  const [level, setLevel] = useState<ExperienceLevel | null>(null);
  const [radiusKm, setRadiusKm] = useState(15);
  const [showAll, setShowAll] = useState(false);
  const [zoneOpen, setZoneOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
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
  const people = useDiscover({ kind, lat, lng, radiusKm, query, accepts: mode === 'entraide' ? 'free' : mode === 'visibilite' ? 'exchange' : null }, status !== 'loading');
  const projects = useOpenProjects({ lat, lng, radiusKm: radiusKm * 2, types: PROJECT_TYPES[mode], query });
  const spots = useNearbySpots(lat, lng, Math.max(radiusKm, 10));

  const filtered = useMemo(() => {
    let list: DiscoverPerson[] = people.data ?? [];
    if (equipFilter) list = list.filter((p) => p.equipment.some((e) => /fx3|a7|sony/i.test(e)));
    if (modelFilter) list = list.filter((p) => /mod[eè]le|photo/i.test(`${p.headline ?? ''} ${p.bio ?? ''} ${p.tags.join(' ')}`));
    if (level) list = list.filter((p) => p.experience_level === level);
    return list;
  }, [people.data, equipFilter, modelFilter, level]);

  const slotMatch = SLOTS.find((s) => s.key === slot)?.match ?? null;
  const ready = filtered.filter((p) => (slotMatch ? (p.habitual ?? []).some((h) => slotMatch.includes(h)) : p.is_available));
  const readyIds = new Set(ready.map((p) => p.profile_id));
  const others = filtered.filter((p) => !readyIds.has(p.profile_id));
  const visibleReady = showAll ? ready : ready.slice(0, 5);
  const filtersActive = level !== null || radiusKm !== 15 || equipFilter || modelFilter;
  const modeHint = MODES.find((m) => m.key === mode)?.hint;

  const openPerson = (p: DiscoverPerson) => router.push(p.kind === 'pro' ? `/pro/${p.profile_id}` : `/collab/${p.profile_id}`);
  const actOnPerson = (p: DiscoverPerson) => (p.kind === 'pro' ? router.push(`/pro/${p.profile_id}`) : setInvite({ id: p.profile_id, name: p.full_name }));
  const resetAll = () => {
    setSearch('');
    setLevel(null);
    setRadiusKm(15);
    setEquipFilter(false);
    setModelFilter(false);
    setOnlyAvailable(true);
    setSlot('today');
  };

  const gutter = { paddingHorizontal: st.gutter } as const;

  return (
    <StScreen stickyFirst bottom={96}>
      {/* sticky: search + quick filters */}
      <View style={[{ backgroundColor: colors.background, paddingTop: st.space.xs, paddingBottom: st.space.sm }]}>
        <View style={[gutter, { flexDirection: 'row', alignItems: 'center', gap: st.space.xs }]}>
          <View style={[{ flex: 1, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surfaceLowest, borderRadius: st.radius.xl, paddingHorizontal: st.space.sm, height: 44 }, shadows.card]}>
            <MIcon name="search" size={20} color={colors.outline} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Créateur, spot, FX3, studio..."
              placeholderTextColor={colors.outline}
              returnKeyType="search"
              style={[st.type.bodyMd, { flex: 1, marginLeft: st.space.xs, color: colors.onSurface, height: 44, outlineWidth: 0 } as object]}
            />
            {search ? (
              <Pressable onPress={() => setSearch('')} hitSlop={8}>
                <MIcon name="close" size={16} color={colors.outline} />
              </Pressable>
            ) : null}
          </View>
          <Pressable onPress={() => setFiltersOpen(true)} style={[{ width: 44, height: 44, borderRadius: st.radius.xl, backgroundColor: colors.surfaceLowest, alignItems: 'center', justifyContent: 'center' }, shadows.card]}>
            <MIcon name="tune" size={22} color={colors.onSurface} />
            {filtersActive ? <View style={{ position: 'absolute', top: 8, right: 8, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary, borderWidth: 2, borderColor: colors.surfaceLowest }} /> : null}
          </Pressable>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[gutter, { gap: st.space.xs, paddingTop: st.space.sm, paddingBottom: st.space['2xs'] }]}>
          <FilterPill label="Dispos maintenant" icon="local_fire_department" selected={onlyAvailable && slot === 'today'} onPress={() => { setSlot('today'); setOnlyAvailable((v) => !v); }} />
          <FilterPill label={zone?.label ?? 'Choisir une zone'} icon="near_me" iconColor={colors.primary} onPress={() => setZoneOpen(true)} />
          <FilterPill label="Entraide 100% Gratuite" icon="volunteer_activism" iconColor={colors.secondary} selected={mode === 'entraide'} onPress={() => setMode('entraide')} />
          <FilterPill label="FX3 / A7" icon="videocam" iconColor={colors.tertiary} selected={equipFilter} onPress={() => setEquipFilter((v) => !v)} />
          <FilterPill label="Modèles photo" icon="photo_camera" iconColor={colors.outline} selected={modelFilter} onPress={() => setModelFilter((v) => !v)} />
          <FilterPill label="Prestations PRO" icon="bolt" iconColor={colors.primary} selected={mode === 'pro'} onPress={() => setMode(mode === 'pro' ? 'entraide' : 'pro')} />
        </ScrollView>
      </View>

      {/* interaction mode + slot */}
      <View style={[gutter, { paddingTop: st.space.xs, paddingBottom: st.space.sm }]}>
        <View style={[{ backgroundColor: colors.surfaceLowest, borderRadius: st.radius.xl, padding: st.space.sm, gap: st.space.sm }, shadows.card]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={[st.type.labelSm, { color: colors.outline, textTransform: 'uppercase', letterSpacing: 1 }]}>Mode d'interaction</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: st.space['2xs'] }}>
              <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.secondary }} />
              <Text style={[st.type.labelSm, { color: colors.secondary, fontFamily: 'PlusJakartaSans_600SemiBold' }]}>{modeHint}</Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: st.space['2xs'], backgroundColor: colors.surfaceLow, padding: st.space['2xs'], borderRadius: st.radius.lg }}>
            {MODES.map((m) => {
              const on = m.key === mode;
              return (
                <Pressable key={m.key} onPress={() => setMode(m.key)} style={[{ flex: 1, alignItems: 'center', paddingVertical: st.space['2xs'] + 2, paddingHorizontal: st.space.xs, borderRadius: 6, backgroundColor: on ? colors.surfaceLowest : 'transparent' }, on ? shadows.card : null]}>
                  <Text style={[st.type.labelMd, { color: on ? colors.onSurface : colors.onSurfaceVariant, fontFamily: on ? 'PlusJakartaSans_700Bold' : 'PlusJakartaSans_600SemiBold' }]}>{m.label}</Text>
                </Pressable>
              );
            })}
          </View>
          <View style={{ borderTopWidth: 1, borderTopColor: colors.surfaceHigh, paddingTop: st.space['2xs'] }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ alignItems: 'center', gap: st.space.xs, paddingVertical: st.space['2xs'] }}>
              <Text style={[st.type.labelSm, { color: colors.outline, fontFamily: 'PlusJakartaSans_600SemiBold' }]}>Créneau :</Text>
              {SLOTS.map((s) => {
                const on = s.key === slot;
                return (
                  <Pressable key={s.key} onPress={() => setSlot(s.key)} style={{ backgroundColor: on ? colors.primaryFixed : colors.surfaceContainer, borderRadius: 6, paddingHorizontal: st.space.xs, paddingVertical: 2 }}>
                    <Text style={[st.type.labelSm, { color: on ? colors.onPrimaryFixed : colors.onSurfaceVariant, fontFamily: on ? 'PlusJakartaSans_700Bold' : 'PlusJakartaSans_400Regular' }]}>{s.label}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </View>

      {/* ready to shoot */}
      <View style={[gutter, { marginTop: st.space.md }]}>
        <SectionTitle
          dot
          title={mode === 'pro' ? 'Pros disponibles' : slot === 'today' ? "Prêts à tourner aujourd'hui" : `Disponibles · ${SLOTS.find((s) => s.key === slot)?.label}`}
          link={ready.length > 5 ? (showAll ? 'Réduire' : `Voir tous (${ready.length})`) : undefined}
          onLink={() => setShowAll((v) => !v)}
        />
        {people.isLoading ? <ActivityIndicator color={colors.primary} style={{ marginVertical: st.space.lg }} /> : null}
        <View style={{ gap: st.space.md }}>
          {visibleReady.map((p) => (
            <CreatorCard key={`${p.kind}-${p.profile_id}`} person={p} onOpen={() => openPerson(p)} onAction={() => actOnPerson(p)} />
          ))}
        </View>
        {!people.isLoading && ready.length === 0 ? (
          <View style={[{ backgroundColor: colors.surfaceLowest, borderRadius: st.radius.xl, padding: st.space.md, gap: st.space.sm, alignItems: 'center' }, shadows.card]}>
            <MIcon name="filter_alt_off" size={28} color={colors.outline} />
            <Text style={[st.type.headlineSm, { color: colors.onSurface, textAlign: 'center' }]}>Personne ne correspond pour l'instant</Text>
            <Text style={[st.type.bodyMd, { color: colors.onSurfaceVariant, textAlign: 'center' }]}>
              Aucun {mode === 'pro' ? 'pro' : 'créateur'} autour de {zone?.label ?? 'toi'} avec ces critères{query ? ` pour « ${query} »` : ''}.
            </Text>
            <Pressable onPress={() => setRadiusKm(radiusKm >= 30 ? 100 : radiusKm >= 15 ? 50 : 15)} style={{ alignSelf: 'stretch', alignItems: 'center', backgroundColor: colors.primary, borderRadius: st.radius.xl, paddingVertical: st.space.xs + 2 }}>
              <Text style={[st.type.labelLg, { color: colors.primaryText, fontFamily: 'PlusJakartaSans_700Bold' }]}>Élargir le rayon à {radiusKm >= 30 ? 100 : radiusKm >= 15 ? 50 : 15} km</Text>
            </Pressable>
            <Pressable onPress={resetAll}>
              <Text style={[st.type.labelMd, { color: colors.primary, fontFamily: 'PlusJakartaSans_700Bold' }]}>Réinitialiser les filtres</Text>
            </Pressable>
          </View>
        ) : null}
      </View>

      {!people.isLoading && others.length > 0 && !onlyAvailable ? (
        <View style={[gutter, { marginTop: st.space.xl }]}>
          <SectionTitle icon="groups" iconColor={colors.secondary} title={mode === 'pro' ? 'Autres professionnels' : 'Autres créateurs près de toi'} />
          <View style={{ gap: st.space.md }}>
            {others.map((p) => (
              <CreatorCard key={`o-${p.kind}-${p.profile_id}`} person={p} onOpen={() => openPerson(p)} onAction={() => actOnPerson(p)} />
            ))}
          </View>
        </View>
      ) : null}

      {/* open needs */}
      <View style={[gutter, { marginTop: st.space.xl }]}>
        <SectionTitle icon="target" iconColor={colors.secondary} title="Besoins ouverts autour de toi" link="Explorer" onLink={() => router.push('/projects')} />
        {projects.isLoading ? <ActivityIndicator color={colors.primary} /> : null}
        <View style={{ gap: st.space.md }}>
          {(projects.data ?? []).slice(0, 5).map((p) => (
            <NeedCard key={p.id} project={p} onOpen={() => router.push(`/project/${p.id}`)} />
          ))}
        </View>
        {!projects.isLoading && (projects.data?.length ?? 0) === 0 ? (
          <Pressable onPress={() => router.push('/project/new')} style={[{ backgroundColor: colors.surfaceLowest, borderRadius: st.radius.xl, padding: st.space.md, gap: st.space['2xs'] }, shadows.card]}>
            <Text style={[st.type.bodyMd, { color: colors.onSurfaceVariant }]}>Aucun besoin ouvert dans cette zone pour ce mode.</Text>
            <Text style={[st.type.labelMd, { color: colors.primary, fontFamily: 'PlusJakartaSans_700Bold' }]}>Sois le premier à en publier un →</Text>
          </Pressable>
        ) : null}
      </View>

      {/* popular spots */}
      <View style={[gutter, { marginTop: st.space.xl }]}>
        <SectionTitle icon="explore_nearby" iconColor={colors.tertiary} title="Spots de création populaires" link="Carte des spots" onLink={() => router.push('/map')} />
        <View style={{ gap: st.space.md }}>
          {(spots.data ?? []).slice(0, 3).map((s) => (
            <SpotFeatureCard key={s.id} spot={s} onOpen={() => router.push(`/spot/${s.id}`)} />
          ))}
        </View>
        {!spots.isLoading && (spots.data?.length ?? 0) === 0 ? <Text style={[st.type.bodyMd, { color: colors.onSurfaceVariant }]}>Aucun spot référencé ici pour l'instant.</Text> : null}
      </View>

      {/* share a secret spot */}
      <View style={[gutter, { marginTop: st.space.lg }]}>
        <View style={{ backgroundColor: colors.primaryFixed, borderRadius: st.radius['2xl'], padding: st.space.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: st.space.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: st.space.sm, flex: 1 }}>
            <View style={[{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surfaceLowest, alignItems: 'center', justifyContent: 'center' }]}>
              <MIcon name="add_location_alt" size={22} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[st.type.headlineSm, { color: colors.onSurface }]}>Un spot secret à partager ?</Text>
              <Text style={[st.type.bodySm, { color: colors.onSurfaceVariant }]}>Gagne des badges de dénicheur de talents.</Text>
            </View>
          </View>
          <Pressable onPress={() => router.push('/spot/new')} style={[{ backgroundColor: colors.surfaceLowest, borderRadius: st.radius.xl, paddingHorizontal: st.space.sm, paddingVertical: st.space.xs }, shadows.card]}>
            <Text style={[st.type.labelMd, { color: colors.onSurface, fontFamily: 'PlusJakartaSans_700Bold' }]}>Ajouter</Text>
          </Pressable>
        </View>
      </View>

      {/* advanced filters */}
      <Modal visible={filtersOpen} transparent animationType="slide" onRequestClose={() => setFiltersOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' }} onPress={() => setFiltersOpen(false)}>
          <Pressable onPress={() => undefined} style={{ backgroundColor: colors.background, borderTopLeftRadius: st.radius['2xl'] + 8, borderTopRightRadius: st.radius['2xl'] + 8, padding: st.space.md, gap: st.space.md }}>
            <Text style={[st.type.headlineMd, { color: colors.onSurface }]}>Recherche avancée</Text>
            <View style={{ gap: st.space.xs }}>
              <Text style={[st.type.labelSm, { color: colors.outline, textTransform: 'uppercase', letterSpacing: 1 }]}>Rayon autour de {zone?.label ?? 'toi'}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: st.space.xs }}>
                {RADII.map((r) => (
                  <FilterPill key={r} label={`${r} km`} selected={radiusKm === r} onPress={() => setRadiusKm(r)} />
                ))}
              </View>
            </View>
            <View style={{ gap: st.space.xs }}>
              <Text style={[st.type.labelSm, { color: colors.outline, textTransform: 'uppercase', letterSpacing: 1 }]}>Niveau d'expérience</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: st.space.xs }}>
                {LEVELS.map((l) => (
                  <FilterPill key={l.label} label={l.label} selected={level === l.key} onPress={() => setLevel(l.key)} />
                ))}
              </View>
            </View>
            <View style={{ gap: st.space.xs }}>
              <Text style={[st.type.labelSm, { color: colors.outline, textTransform: 'uppercase', letterSpacing: 1 }]}>Afficher</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: st.space.xs }}>
                <FilterPill label="Seulement les dispos" icon="local_fire_department" selected={onlyAvailable} onPress={() => setOnlyAvailable((v) => !v)} />
                <FilterPill label="FX3 / A7" icon="videocam" selected={equipFilter} onPress={() => setEquipFilter((v) => !v)} />
                <FilterPill label="Modèles photo" icon="photo_camera" selected={modelFilter} onPress={() => setModelFilter((v) => !v)} />
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: st.space.sm }}>
              <Pressable onPress={resetAll} style={{ flex: 1, alignItems: 'center', paddingVertical: st.space.sm, borderRadius: st.radius.xl, backgroundColor: colors.surfaceLow }}>
                <Text style={[st.type.labelLg, { color: colors.onSurface }]}>Réinitialiser</Text>
              </Pressable>
              <Pressable onPress={() => setFiltersOpen(false)} style={{ flex: 1, alignItems: 'center', paddingVertical: st.space.sm, borderRadius: st.radius.xl, backgroundColor: colors.primary }}>
                <Text style={[st.type.labelLg, { color: colors.primaryText, fontFamily: 'PlusJakartaSans_700Bold' }]}>Voir {ready.length + others.length} résultat{ready.length + others.length > 1 ? 's' : ''}</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <ZonePicker visible={zoneOpen} onClose={() => setZoneOpen(false)} />
      <InviteModal visible={!!invite} target={invite} onClose={() => setInvite(null)} />
    </StScreen>
  );
}
