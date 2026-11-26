import { useEffect, useMemo, useState } from 'react';
import { Linking, Pressable, ScrollView, Text, View } from 'react-native';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Chip } from '@/components/Chip';
import { FavoriteButton } from '@/components/FavoriteButton';
import { Icon } from '@/components/Icon';
import { InviteModal } from '@/components/InviteModal';
import { Screen } from '@/components/Screen';
import { TabHeader } from '@/components/TabHeader';
import { TomTomMap, type MapMarker } from '@/components/TomTomMap';
import { ZonePicker } from '@/components/ZonePicker';
import { PersonCard } from '@/components/cards/PersonCard';
import { CROWD_LABEL } from '@/components/cards/SpotCard';
import { useDiscover } from '@/features/discover/useDiscover';
import { useNearbySpots, useSpotFlags } from '@/features/spots/useSpots';
import { mapsUrl } from '@/lib/location';
import { useZoneStore } from '@/store/zoneStore';
import { useTheme } from '@/theme/useTheme';
import type { DiscoverPerson, Spot } from '@/lib/database.types';

const PARIS = { latitude: 48.8566, longitude: 2.3522 };
const RADII = [5, 15, 30, 50];

type Selection = { kind: 'person'; id: string } | { kind: 'spot'; id: string } | null;

export default function MapScreen() {
  const { colors, spacing, radius, typography } = useTheme();
  const router = useRouter();
  const { zone, init, status } = useZoneStore();
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [layers, setLayers] = useState({ collab: true, pro: false, spots: true });
  const [radiusKm, setRadiusKm] = useState(15);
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
  const base = { lat, lng, radiusKm, onlyAvailable, limit: 80 };
  const creators = useDiscover({ ...base, kind: 'collab' }, layers.collab && status !== 'loading', 30_000);
  const pros = useDiscover({ ...base, kind: 'pro' }, layers.pro && status !== 'loading', 30_000);
  const spots = useNearbySpots(lat, lng, radiusKm);

  const people = useMemo(() => [...(layers.collab ? creators.data ?? [] : []), ...(layers.pro ? pros.data ?? [] : [])], [creators.data, pros.data, layers.collab, layers.pro]);
  const spotList = layers.spots ? spots.data ?? [] : [];
  const availableCount = people.filter((p) => p.is_available).length;

  const markers: MapMarker[] = useMemo(() => {
    const personMarkers = people
      .filter((p) => p.latitude != null && p.longitude != null)
      .map<MapMarker>((p) => ({
        id: p.profile_id,
        kind: 'person',
        latitude: p.latitude as number,
        longitude: p.longitude as number,
        color: p.is_available ? colors.available : colors.unavailable,
        ringColor: p.has_upcoming_booking ? colors.ring : undefined,
        label: p.full_name,
        imageUrl: p.avatar_url,
        selected: selection?.kind === 'person' && selection.id === p.profile_id,
      }));
    const spotMarkers = spotList.map<MapMarker>((s) => ({
      id: s.id,
      kind: 'spot',
      latitude: s.latitude,
      longitude: s.longitude,
      color: colors.secondary,
      label: s.name,
      selected: selection?.kind === 'spot' && selection.id === s.id,
    }));
    return [...spotMarkers, ...personMarkers];
  }, [people, spotList, selection, colors]);

  const selectedPerson: DiscoverPerson | undefined = selection?.kind === 'person' ? people.find((p) => p.profile_id === selection.id) : undefined;
  const selectedSpot: Spot | undefined = selection?.kind === 'spot' ? spotList.find((s) => s.id === selection.id) : undefined;

  return (
    <Screen scroll noTopInset>
      <TabHeader title="Carte" overline="CREW" />

      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md }}>
        <Icon name="location" size={22} color={colors.primary} />
        <View style={{ flex: 1 }}>
          <Text style={[typography.micro, { color: colors.textMuted }]}>ZONE ACTIVE</Text>
          <Text style={[typography.subtitle, { color: colors.text }]} numberOfLines={1}>
            {zone?.label ?? 'Choisis une zone'}
          </Text>
        </View>
        <Button label="Changer" size="sm" variant="secondary" icon="options-outline" onPress={() => setZoneOpen(true)} />
      </Card>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
        <Chip label="Dispo maintenant" icon="flash" tone="primary" selected={onlyAvailable} count={availableCount} onPress={() => setOnlyAvailable((v) => !v)} />
        <Chip label="Créateurs" icon="people-outline" selected={layers.collab} onPress={() => setLayers((l) => ({ ...l, collab: !l.collab }))} />
        <Chip label="Pros" icon="briefcase-outline" selected={layers.pro} onPress={() => setLayers((l) => ({ ...l, pro: !l.pro }))} />
        <Chip label="Spots" icon="camera-outline" selected={layers.spots} onPress={() => setLayers((l) => ({ ...l, spots: !l.spots }))} />
        <Chip label={`Rayon ${radiusKm} km`} icon="radio-outline" onPress={() => setRadiusKm(RADII[(RADII.indexOf(radiusKm) + 1) % RADII.length])} />
      </ScrollView>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
        <Icon name="shield-checkmark-outline" size={14} color={colors.tertiary} />
        <Text style={[typography.caption, { color: colors.textMuted, flex: 1 }]}>
          Les positions des membres sont floutées : jamais d'adresse personnelle sur la carte.
        </Text>
      </View>

      <TomTomMap
        latitude={center.latitude}
        longitude={center.longitude}
        me={me}
        markers={markers}
        height={340}
        onMarkerPress={(m) => setSelection({ kind: m.kind, id: m.id })}
      />

      <View style={{ flexDirection: 'row', gap: spacing.md, flexWrap: 'wrap' }}>
        {[
          { color: colors.available, label: 'Disponible' },
          { color: colors.unavailable, label: 'Indisponible' },
          { color: colors.ring, label: 'Rdv à venir (anneau)' },
        ].map((item) => (
          <View key={item.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: item.color }} />
            <Text style={[typography.caption, { color: colors.textMuted }]}>{item.label}</Text>
          </View>
        ))}
      </View>

      {selectedSpot ? (
        <SpotSummary
          spot={selectedSpot}
          onOpen={() => router.push(`/spot/${selectedSpot.id}`)}
          onPublish={() => router.push({ pathname: '/project/new', params: { spotId: selectedSpot.id } })}
        />
      ) : null}

      {selectedPerson ? (
        <PersonCard
          person={selectedPerson}
          onOpen={() => router.push(selectedPerson.kind === 'pro' ? `/pro/${selectedPerson.profile_id}` : `/collab/${selectedPerson.profile_id}`)}
          onAction={() =>
            selectedPerson.kind === 'pro'
              ? router.push(`/pro/${selectedPerson.profile_id}`)
              : setInvite({ id: selectedPerson.profile_id, name: selectedPerson.full_name })
          }
        />
      ) : null}

      {!selection ? (
        <Text style={[typography.body, { color: colors.textMuted, textAlign: 'center' }]}>
          {markers.length === 0 ? 'Personne dans cette zone pour le moment. Élargis le rayon ou publie un besoin.' : 'Touche un repère pour voir le détail.'}
        </Text>
      ) : null}

      <ZonePicker visible={zoneOpen} onClose={() => setZoneOpen(false)} />
      <InviteModal visible={!!invite} target={invite} onClose={() => setInvite(null)} />
    </Screen>
  );
}

function SpotSummary({ spot, onOpen, onPublish }: { spot: Spot; onOpen: () => void; onPublish: () => void }) {
  const { colors, spacing, radius, typography } = useTheme();
  const { flags, toggleSaved } = useSpotFlags(spot.id);
  const tiles = [
    { icon: 'sunny-outline' as const, label: 'LUMIÈRE', value: spot.best_light ?? '—' },
    { icon: 'people-outline' as const, label: 'AFFLUENCE', value: spot.crowd ? CROWD_LABEL[spot.crowd] : '—' },
    { icon: 'train-outline' as const, label: 'ACCÈS', value: spot.transit ?? '—' },
  ];

  return (
    <Card style={{ gap: spacing.md }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={[typography.micro, { color: colors.primary }]}>{spot.is_official ? 'SPOT RECOMMANDÉ CREW' : 'SPOT PARTAGÉ PAR UN MEMBRE'}</Text>
        {spot.avg_rating ? (
          <Text style={[typography.labelLg, { color: colors.text }]}>
            ★ {Number(spot.avg_rating).toFixed(1)} ({spot.review_count} avis)
          </Text>
        ) : (
          <Badge label="Pas encore noté" tone="neutral" />
        )}
      </View>
      <Pressable onPress={onOpen}>
        <Text style={[typography.title, { color: colors.text }]}>{spot.name}</Text>
        {spot.ambiance ? <Text style={[typography.body, { color: colors.textMuted }]}>{spot.ambiance}</Text> : null}
      </Pressable>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        {tiles.map((t) => (
          <View key={t.label} style={{ flex: 1, backgroundColor: colors.surfaceAlt, borderRadius: radius.md, padding: spacing.sm, gap: 2 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Icon name={t.icon} size={13} color={colors.secondary} />
              <Text style={[typography.micro, { color: colors.secondary }]}>{t.label}</Text>
            </View>
            <Text style={[typography.caption, { color: colors.text }]} numberOfLines={3}>
              {t.value}
            </Text>
          </View>
        ))}
      </View>
      {spot.active_projects ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: colors.secondarySoft, borderRadius: radius.md, padding: spacing.md }}>
          <Icon name="people" size={18} color={colors.secondary} />
          <Text style={[typography.body, { color: colors.text, flex: 1 }]}>
            {spot.active_projects} projet{spot.active_projects > 1 ? 's' : ''} en cours ici
          </Text>
        </View>
      ) : null}
      <Button label="Publier un besoin sur ce spot" icon="megaphone" onPress={onPublish} />
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <View style={{ flex: 1 }}>
          <Button label="Itinéraire" icon="navigate" variant="secondary" onPress={() => Linking.openURL(mapsUrl(spot.latitude, spot.longitude, spot.name))} />
        </View>
        <View style={{ flex: 1 }}>
          <Button
            label={flags?.saved ? 'Enregistré' : 'Enregistrer'}
            icon={flags?.saved ? 'bookmark' : 'bookmark-outline'}
            variant="secondary"
            onPress={() => toggleSaved.mutate()}
          />
        </View>
      </View>
      <Button label="Voir le spot en détail" variant="ghost" onPress={onOpen} />
    </Card>
  );
}
