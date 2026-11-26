import { useState } from 'react';
import { Image, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { BackBar } from '@/components/BackBar';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { Input } from '@/components/Input';
import { LocationField, type LocationValue } from '@/components/LocationField';
import { Screen } from '@/components/Screen';
import { reverseCity } from '@/lib/location';
import { pickAndUploadImage } from '@/lib/storage';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import { useTheme } from '@/theme/useTheme';

const LIGHTS = ['Matin', 'Golden hour', 'Après-midi', 'Soirée', 'Nuit'];
const CROWDS = [
  { key: 'calm', label: 'Calme' },
  { key: 'moderate', label: 'Modérée' },
  { key: 'busy', label: 'Très fréquenté' },
] as const;

export default function NewSpot() {
  const { colors, spacing, typography } = useTheme();
  const router = useRouter();
  const qc = useQueryClient();
  const myId = useAuthStore((s) => s.session?.user.id);
  const [name, setName] = useState('');
  const [ambiance, setAmbiance] = useState('');
  const [description, setDescription] = useState('');
  const [place, setPlace] = useState<LocationValue>({ address: '', latitude: null, longitude: null });
  const [light, setLight] = useState<string | null>(null);
  const [crowd, setCrowd] = useState<'calm' | 'moderate' | 'busy' | null>(null);
  const [transit, setTransit] = useState('');
  const [cover, setCover] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pickCover = async () => {
    if (!myId) return;
    try {
      const url = await pickAndUploadImage('portfolio', myId);
      if (url) setCover(url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Impossible d'envoyer la photo.");
    }
  };

  const save = async () => {
    setError(null);
    if (!name.trim()) return setError('Donne un nom au spot.');
    if (place.latitude == null || place.longitude == null) return setError("Valide l'adresse du spot pour le placer sur la carte.");
    setSaving(true);
    // Human-readable area (neighbourhood/city), never a bare postcode.
    const zone =
      (await reverseCity(place.latitude, place.longitude)) ??
      place.address.split(',').map((x) => x.trim()).reverse().find((x) => x && !/^\d{4,5}$/.test(x)) ??
      null;
    const { data, error: insertError } = await supabase
      .from('spots')
      .insert({
        name: name.trim(),
        ambiance: ambiance.trim() || null,
        description: description.trim() || null,
        address: place.address,
        zone,
        latitude: place.latitude,
        longitude: place.longitude,
        best_light: light,
        crowd,
        transit: transit.trim() || null,
        cover_url: cover,
        created_by: myId,
      })
      .select('id')
      .single();
    setSaving(false);
    if (insertError || !data) return setError(insertError?.message ?? "Impossible d'enregistrer le spot.");
    qc.invalidateQueries({ queryKey: ['nearby-spots'] });
    router.replace(`/spot/${data.id}`);
  };

  return (
    <Screen scroll>
      <BackBar title="Partager un spot" overline="Spots de création" />
      <Text style={[typography.body, { color: colors.textMuted }]}>
        Un lieu public où l'on tourne bien ? Partage-le avec la communauté (+30 XP). N'indique jamais une adresse privée.
      </Text>

      <Input label="Nom du spot" placeholder="Ex : Passerelle du canal" value={name} onChangeText={setName} />
      <Input label="Ambiance" placeholder="Ex : urbain, reflets d'eau" value={ambiance} onChangeText={setAmbiance} />
      <Input label="Description" multiline value={description} onChangeText={setDescription} />
      <LocationField value={place} onChange={setPlace} />

      <View style={{ gap: spacing.sm }}>
        <Text style={[typography.labelLg, { color: colors.text }]}>Meilleure lumière</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {LIGHTS.map((l) => (
            <Chip key={l} label={l} selected={light === l} onPress={() => setLight(light === l ? null : l)} />
          ))}
        </View>
      </View>
      <View style={{ gap: spacing.sm }}>
        <Text style={[typography.labelLg, { color: colors.text }]}>Affluence</Text>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          {CROWDS.map((c) => (
            <Chip key={c.key} label={c.label} selected={crowd === c.key} onPress={() => setCrowd(crowd === c.key ? null : c.key)} />
          ))}
        </View>
      </View>
      <Input label="Accès transports" placeholder="Ex : Métro Bastille (ligne 1)" value={transit} onChangeText={setTransit} />

      {cover ? <Image source={{ uri: cover }} style={{ width: '100%', height: 160, borderRadius: 16 }} /> : null}
      <Button label={cover ? 'Changer la photo' : 'Ajouter une photo de couverture'} icon="image-outline" variant="secondary" onPress={pickCover} />

      {error ? <Text style={[typography.body, { color: colors.danger }]}>{error}</Text> : null}
      <Button label="Publier le spot" icon="checkmark" onPress={save} loading={saving} />
    </Screen>
  );
}
