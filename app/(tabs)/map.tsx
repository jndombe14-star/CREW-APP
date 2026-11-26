import { useEffect, useMemo, useState } from 'react';
import { Image, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import { InviteModal } from '@/components/InviteModal';
import { MIcon } from '@/components/MIcon';
import { TomTomMap, type MapMarker } from '@/components/TomTomMap';
import { ZonePicker } from '@/components/ZonePicker';
import { CROWD_LABEL } from '@/components/cards/SpotCard';
import { CreatorCard } from '@/components/st/CreatorCard';
import { FilterPill } from '@/components/st/Pill';
import { StScreen } from '@/components/st/StScreen';
import { useDiscover } from '@/features/discover/useDiscover';
import { useNearbySpots, useSpotFlags, useSpotPhotos } from '@/features/spots/useSpots';
import { haversineKm } from '@/lib/format';
import { mapsUrl } from '@/lib/location';
import { useAuthStore } from '@/store/authStore';
import { useZoneStore } from '@/store/zoneStore';
import { useTheme } from '@/theme/useTheme';
import type { DiscoverPerson, Spot } from '@/lib/database.types';

const PARIS = { latitude: 48.8566, longitude: 2.3522 };
const RADII = [5, 15, 30, 50];

type Selection = { kind: 'person'; id: string } | { kind: 'spot'; id: string } | null;

export default function MapScreen() {
  const { colors, st, shadows } = useTheme();
  const router = useRouter();
  const profile = useAuthStore((s) => s.profile);
  const { zone, init, status, useDevice } = useZoneStore();
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [weekendOnly, setWeekendOnly] = useState(false);
  const [layers, setLayers] = useState({ pro: true, spots: true });
  const [radiusKm, setRadiusKm] = useState(5);
  const [selection, setSelection] = useState<Selection>(null);
  const [zoneOpen, setZoneOpen] = useState(false);
  const [me, setMe] = useState<{ latitude: number; longitude: number } | null>(null);
  const [invite, setInvite] = useState<{ id: string; name: string } | null>(null);

  useEffect(() => {
    init();
  }, [init]);

  // Live "you are here" pin, only when the zone follows the device.
  useEffect(() => {
    if (zone?.source !== 'device') {
      setMe(null);
      return;
    }
    let sub: Location.LocationSubscription | undefined;
    Location.watchPositionAsync({ accuracy: Location.Accuracy.Balanced, timeInterval: 8000, distanceInterval: 25 }, (p) =>
      setMe({ latitude: p.coords.latitude, longitude: p.coords.longitude })
    )
      .then((s) => (sub = s))
      .catch(() => undefined);
    return () => sub?.remove();
  }, [zone?.source]);

  const center = zone ?? PARIS;
  const lat = zone?.latitude ?? null;
  const lng = zone?.longitude ?? null;
  const base = { lat, lng, radiusKm, limit: 80 };
  const creators = useDiscover({ ...base, kind: 'collab' }, status !== 'loading', 20_000);
  const pros = useDiscover({ ...base, kind: 'pro' }, status !== 'loading', 20_000);
  const spots = useNearbySpots(lat, lng, radiusKm);

  const allCreators = creators.data ?? [];
  const allPros = pros.data ?? [];
  const weekendCount = allCreators.filter((p) => (p.habitual ?? []).includes('weekends')).length;
  const availableCount = allCreators.filter((p) => p.is_available).length + allPros.filter((p) => p.is_available).length;

  const people = useMemo(() => {
    let list: DiscoverPerson[] = [...allCreators, ...(layers.pro ? allPros : [])];
    if (onlyAvailable) list = list.filter((p) => p.is_available);
    if (weekendOnly) list = list.filter((p) => (p.habitual ?? []).includes('weekends'));
    return list;
  }, [allCreators, allPros, layers.pro, onlyAvailable, weekendOnly]);
  const spotList = layers.spots ? spots.data ?? [] : [];

  // Like the design, a spot sheet is open by default (the nearest one).
  useEffect(() => {
    if (!selection && spotList.length > 0) setSelection({ kind: 'spot', id: spotList[0].id });
  }, [spotList.length, selection]);

  const markers: MapMarker[] = useMemo(() => {
    const personMarkers = people
      .filter((p) => p.latitude != null && p.longitude != null)
      .map<MapMarker>((p) => ({
        id: p.profile_id,
        kind: 'person',
        latitude: p.latitude as number,
        longitude: p.longitude as number,
        color: p.is_available ? '#10B981' : colors.outline,
        ringColor: p.has_upcoming_booking ? colors.ring : undefined,
        label: p.full_name,
        handle: p.username,
        pro: p.kind === 'pro',
        imageUrl: p.avatar_url,
        selected: selection?.kind === 'person' && selection.id === p.profile_id,
      }));
    const spotMarkers = spotList.map<MapMarker>((s) => ({
      id: s.id,
      kind: 'spot',
      latitude: s.latitude,
      longitude: s.longitude,
      color: colors.tertiary,
      label: s.name,
      hint: s.best_light ?? undefined,
      selected: selection?.kind === 'spot' && selection.id === s.id,
    }));
    return [...spotMarkers, ...personMarkers];
  }, [people, spotList, selection, colors]);

  const selectedPerson = selection?.kind === 'person' ? people.find((p) => p.profile_id === selection.id) : undefined;
  const selectedSpot = selection?.kind === 'spot' ? spotList.find((s) => s.id === selection.id) : undefined;
  const gutter = { paddingHorizontal: st.gutter } as const;

  return (
    <StScreen bottom={96}>
      {/* zone + quick filters */}
      <View style={[gutter, { paddingTop: st.space.xs, paddingBottom: st.space.sm, gap: st.space.xs, backgroundColor: colors.background, zIndex: 2 }, shadows.card]}>
        <View style={[{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: st.space.xs, backgroundColor: colors.surfaceLowest, padding: st.space.xs, borderRadius: st.radius.xl }, shadows.card]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: st.space.xs, flex: 1, paddingLeft: st.space['2xs'] }}>
            <MIcon name="location_on" size={20} color={colors.primary} />
            <View style={{ flex: 1 }}>
              <Text style={[st.type.labelSm, { color: colors.outline, textTransform: 'uppercase', letterSpacing: 1 }]}>Zone active</Text>
              <Text style={[st.type.headlineSm, { color: colors.onSurface }]} numberOfLines={1}>
                {zone?.label ?? 'Choisis une zone'}
              </Text>
            </View>
          </View>
          <Pressable onPress={() => setZoneOpen(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: st.space['2xs'], backgroundColor: colors.surfaceHigh, borderRadius: st.radius.lg, paddingHorizontal: st.space.sm, paddingVertical: st.space.xs }}>
            <MIcon name="tune" size={16} color={colors.onSurface} />
            <Text style={[st.type.labelMd, { color: colors.onSurface }]}>Changer</Text>
          </Pressable>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: st.space.xs, paddingBottom: st.space['2xs'] }}>
          <FilterPill label={`Dispo maintenant (${availableCount})`} icon="local_fire_department" selected={onlyAvailable} onPress={() => setOnlyAvailable((v) => !v)} />
          <FilterPill label={`Ce week-end (${weekendCount})`} icon="calendar_month" iconColor={colors.tertiary} selected={weekendOnly} onPress={() => setWeekendOnly((v) => !v)} />
          <FilterPill label={`Spots photo/vidéo (${spots.data?.length ?? 0})`} icon="photo_camera" iconColor={colors.primary} selected={layers.spots} onPress={() => setLayers((l) => ({ ...l, spots: !l.spots }))} />
          <FilterPill label={`PROs (${allPros.length})`} icon="verified" iconColor={colors.secondary} selected={layers.pro} onPress={() => setLayers((l) => ({ ...l, pro: !l.pro }))} />
        </ScrollView>

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: st.space.xs }}>
          <Pressable onPress={() => setRadiusKm(RADII[(RADII.indexOf(radiusKm) + 1) % RADII.length])} style={{ flexDirection: 'row', alignItems: 'center', gap: st.space['2xs'], backgroundColor: colors.surfaceLow, borderRadius: st.radius.full, paddingHorizontal: st.space.xs, paddingVertical: st.space['2xs'] }}>
            <MIcon name="radar" size={14} color={colors.primary} />
            <Text style={[st.type.labelSm, { color: colors.onSurface }]}>Rayon {radiusKm} km</Text>
          </Pressable>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: st.space['2xs'], flexShrink: 1, backgroundColor: colors.surfaceLow, borderRadius: st.radius.full, paddingHorizontal: st.space.xs, paddingVertical: st.space['2xs'] }}>
            <MIcon name="shield" size={13} color={colors.tertiary} />
            <Text style={[st.type.labelSm, { color: colors.onSurfaceVariant, fontFamily: 'PlusJakartaSans_400Regular' }]} numberOfLines={1}>
              Position approx. {profile?.privacy_blur_m ?? 500}m (zéro domicile)
            </Text>
          </View>
        </View>
      </View>

      {/* map */}
      <View style={{ height: 360, backgroundColor: colors.surfaceContainer, overflow: 'hidden' }}>
        <TomTomMap latitude={center.latitude} longitude={center.longitude} me={me} markers={markers} height={360} zoom={13} onMarkerPress={(m) => setSelection({ kind: m.kind, id: m.id })} />
        <View style={{ position: 'absolute', top: 12, right: 12, gap: st.space['2xs'] }}>
          <Pressable onPress={() => useDevice()} style={[{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surfaceLowest, alignItems: 'center', justifyContent: 'center' }, shadows.floating]}>
            <MIcon name="my_location" size={20} color={colors.onSurface} />
          </Pressable>
          <Pressable onPress={() => setLayers((l) => ({ ...l, spots: !l.spots }))} style={[{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surfaceLowest, alignItems: 'center', justifyContent: 'center' }, shadows.floating]}>
            <MIcon name="layers" size={20} color={layers.spots ? colors.primary : colors.onSurface} />
          </Pressable>
        </View>
      </View>

      {/* bottom sheet */}
      <View style={[{ backgroundColor: colors.surfaceLowest, borderTopLeftRadius: st.radius['2xl'], borderTopRightRadius: st.radius['2xl'], paddingHorizontal: st.gutter, paddingTop: st.space.xs, paddingBottom: st.space.lg, gap: st.space.md, marginTop: -16, zIndex: 3 }, shadows.floating]}>
        <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: colors.surfaceContainer, alignSelf: 'center' }} />
        {selectedSpot ? (
          <SpotSheet
            spot={selectedSpot}
            nearby={people.filter((p) => p.kind === 'collab' && p.latitude != null && haversineKm({ latitude: p.latitude as number, longitude: p.longitude as number }, selectedSpot) < 3)}
            onOpen={() => router.push(`/spot/${selectedSpot.id}`)}
            onPublish={() => router.push({ pathname: '/project/new', params: { spotId: selectedSpot.id } })}
            onJoin={(p) => router.push(`/collab/${p.profile_id}`)}
          />
        ) : null}
        {selectedPerson ? (
          <CreatorCard
            person={selectedPerson}
            onOpen={() => router.push(selectedPerson.kind === 'pro' ? `/pro/${selectedPerson.profile_id}` : `/collab/${selectedPerson.profile_id}`)}
            onAction={() => (selectedPerson.kind === 'pro' ? router.push(`/pro/${selectedPerson.profile_id}`) : setInvite({ id: selectedPerson.profile_id, name: selectedPerson.full_name }))}
          />
        ) : null}
        {!selection ? (
          <Text style={[st.type.bodyMd, { color: colors.onSurfaceVariant, textAlign: 'center', paddingVertical: st.space.md }]}>
            {markers.length === 0 ? 'Personne dans cette zone pour le moment. Élargis le rayon ou publie un besoin.' : 'Touche un repère pour voir le détail.'}
          </Text>
        ) : null}
      </View>

      <ZonePicker visible={zoneOpen} onClose={() => setZoneOpen(false)} />
      <InviteModal visible={!!invite} target={invite} onClose={() => setInvite(null)} />
    </StScreen>
  );
}

function SpotSheet({ spot, nearby, onOpen, onPublish, onJoin }: { spot: Spot; nearby: DiscoverPerson[]; onOpen: () => void; onPublish: () => void; onJoin: (p: DiscoverPerson) => void }) {
  const { colors, st } = useTheme();
  const { flags, toggleSaved } = useSpotFlags(spot.id);
  const photos = useSpotPhotos(spot.id);
  const gallery = [
    ...(spot.cover_url ? [{ url: spot.cover_url, caption: 'Vue du spot' }] : []),
    ...(photos.data ?? []).map((p) => ({ url: p.url, caption: p.caption ?? 'Photo de la communauté' })),
  ];
  const tiles = [
    { icon: 'light_mode', color: colors.primary, label: 'Lumière', value: spot.best_light ?? '—', sub: null as string | null },
    { icon: 'groups', color: colors.tertiary, label: 'Affluence', value: spot.crowd ? CROWD_LABEL[spot.crowd] : '—', sub: null },
    { icon: 'directions_subway', color: colors.secondary, label: 'Accès', value: spot.transit ?? '—', sub: null },
  ];
  const first = nearby.slice(0, 2);

  return (
    <>
      <View style={{ gap: st.space['2xs'] }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: st.space.xs }}>
          <Text style={[st.type.labelSm, { color: colors.primary, textTransform: 'uppercase', letterSpacing: 1 }]}>{spot.is_official ? 'Spot recommandé CREW' : 'Spot partagé par un membre'}</Text>
          {spot.avg_rating ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: st.space['2xs'] }}>
              <MIcon name="star" size={16} color="#F59E0B" />
              <Text style={[st.type.labelMd, { color: colors.onSurface, fontFamily: 'PlusJakartaSans_700Bold' }]}>{Number(spot.avg_rating).toFixed(1)}</Text>
              <Text style={[st.type.bodySm, { color: colors.outline }]}>({spot.review_count} avis)</Text>
            </View>
          ) : (
            <Text style={[st.type.bodySm, { color: colors.outline }]}>Pas encore noté</Text>
          )}
        </View>
        <Pressable onPress={onOpen}>
          <Text style={[st.type.headlineMd, { color: colors.onSurface }]}>{spot.name}</Text>
        </Pressable>
        {spot.ambiance ? <Text style={[st.type.bodySm, { color: colors.onSurfaceVariant }]}>{spot.ambiance}</Text> : null}
      </View>

      <View style={{ flexDirection: 'row', gap: st.space.xs }}>
        {tiles.map((t) => (
          <View key={t.label} style={{ flex: 1, gap: st.space['2xs'], padding: st.space.xs, borderRadius: st.radius.xl, backgroundColor: colors.surfaceLow }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: st.space['2xs'] }}>
              <MIcon name={t.icon} size={18} color={t.color} />
              <Text style={[st.type.labelSm, { color: t.color, textTransform: 'uppercase' }]}>{t.label}</Text>
            </View>
            <Text style={[st.type.labelMd, { color: colors.onSurface }]} numberOfLines={3}>
              {t.value}
            </Text>
          </View>
        ))}
      </View>

      {gallery.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: st.space.xs }}>
          {gallery.map((g, i) => (
            <View key={`${g.url}-${i}`} style={{ width: 144, height: 96, borderRadius: st.radius.xl, overflow: 'hidden', backgroundColor: colors.surfaceContainer }}>
              <Image source={{ uri: g.url }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
              <View style={{ position: 'absolute', left: 4, bottom: 4, backgroundColor: 'rgba(40,48,68,0.8)', borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2 }}>
                <Text style={[st.type.labelSm, { color: colors.inverseOnSurface }]}>{g.caption}</Text>
              </View>
            </View>
          ))}
        </ScrollView>
      ) : null}

      {nearby.length > 0 || spot.active_projects ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: st.space.xs, backgroundColor: colors.surfaceLow, borderRadius: st.radius.xl, gap: st.space.xs }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: st.space.xs, flex: 1 }}>
            <View style={{ flexDirection: 'row' }}>
              {first.map((p, i) => (
                <View key={p.profile_id} style={{ width: 32, height: 32, borderRadius: 16, borderWidth: 2, borderColor: colors.surfaceLow, marginLeft: i === 0 ? 0 : -8, backgroundColor: colors.primaryFixed, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
                  {p.avatar_url ? <Image source={{ uri: p.avatar_url }} style={{ width: 32, height: 32 }} /> : <Text style={[st.type.labelSm, { color: colors.onPrimaryFixed }]}>{p.full_name.charAt(0)}</Text>}
                </View>
              ))}
              {nearby.length > first.length ? (
                <View style={{ width: 32, height: 32, borderRadius: 16, borderWidth: 2, borderColor: colors.surfaceLow, marginLeft: -8, backgroundColor: colors.primaryContainer, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={[st.type.labelSm, { color: '#FFFBFF' }]}>+{nearby.length - first.length}</Text>
                </View>
              ) : null}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[st.type.labelMd, { color: colors.onSurface }]}>
                {nearby.length > 0 ? `${nearby.length} créateur${nearby.length > 1 ? 's' : ''} actif${nearby.length > 1 ? 's' : ''}` : `${spot.active_projects} projet${(spot.active_projects ?? 0) > 1 ? 's' : ''} en cours ici`}
              </Text>
              {first.length > 0 ? (
                <Text style={[st.type.bodySm, { color: colors.onSurfaceVariant }]} numberOfLines={1}>
                  {first.map((p) => `@${p.username}`).join(' & ')} dans les environs
                </Text>
              ) : null}
            </View>
          </View>
          {first.length > 0 ? (
            <Pressable onPress={() => onJoin(first[0])} style={{ backgroundColor: colors.surfaceContainer, borderRadius: st.radius.lg, paddingHorizontal: st.space.xs, paddingVertical: st.space['2xs'] }}>
              <Text style={[st.type.labelMd, { color: colors.primary }]}>Rejoindre</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      <View style={{ gap: st.space.xs }}>
        <Pressable onPress={onPublish} style={{ height: 48, borderRadius: st.radius.xl, backgroundColor: colors.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: st.space.xs }}>
          <MIcon name="add_location_alt" size={20} color={colors.primaryText} />
          <Text style={[st.type.labelLg, { color: colors.primaryText }]}>Publier un besoin sur ce spot</Text>
        </Pressable>
        <View style={{ flexDirection: 'row', gap: st.space.xs }}>
          <Pressable onPress={() => Linking.openURL(mapsUrl(spot.latitude, spot.longitude, spot.name))} style={{ flex: 1, height: 44, borderRadius: st.radius.xl, backgroundColor: colors.surfaceHigh, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: st.space['2xs'] }}>
            <MIcon name="directions" size={18} color={colors.onSurface} />
            <Text style={[st.type.labelMd, { color: colors.onSurface }]}>Itinéraire Plans</Text>
          </Pressable>
          <Pressable onPress={() => toggleSaved.mutate()} style={{ flex: 1, height: 44, borderRadius: st.radius.xl, backgroundColor: colors.surfaceHigh, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: st.space['2xs'] }}>
            <MIcon name={flags?.saved ? 'bookmark' : 'bookmark_border'} size={18} color={flags?.saved ? colors.primary : colors.onSurface} />
            <Text style={[st.type.labelMd, { color: colors.onSurface }]}>{flags?.saved ? 'Enregistré' : 'Enregistrer'}</Text>
          </Pressable>
        </View>
      </View>
    </>
  );
}
