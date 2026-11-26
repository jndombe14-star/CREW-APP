import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Chip } from '@/components/Chip';
import { Icon, IconName } from '@/components/Icon';
import { Input } from '@/components/Input';
import { Screen } from '@/components/Screen';
import { StepProgress } from '@/components/StepProgress';
import { useCategories } from '@/features/onboarding/useCategories';
import { geocodeAddress, getCurrentDeviceLocation, ipLocation, toGeographyPoint } from '@/lib/location';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import { useTheme } from '@/theme/useTheme';

type Intent = 'create' | 'grow' | 'services';

const INTENTS: { key: Intent; title: string; tag: string; tone: 'collab' | 'pro' | 'info'; icon: IconName; description: string }[] = [
  { key: 'create', title: "Créer avec d'autres", tag: 'Créateur', tone: 'collab', icon: 'film-outline', description: 'Idéal pour débuter : TikTok, shootings spontanés, tests vidéo et collabs chill sans prise de tête.' },
  { key: 'grow', title: 'Développer mon activité', tag: 'Super Créateur', tone: 'pro', icon: 'rocket-outline', description: "Constituer ton équipe de tournage récurrente, formats longs, podcasts et projets ambitieux." },
  { key: 'services', title: 'Proposer mes services', tag: 'PRO & Expert', tone: 'info', icon: 'camera-outline', description: 'Photographe, cadreur, monteur freelance, modèle photo, styliste, créateur UGC rémunéré…' },
];
const SLOTS = [
  { key: 'weekends', label: 'Week-ends', icon: 'calendar-outline' as IconName },
  { key: 'weekdays', label: 'En semaine', icon: 'briefcase-outline' as IconName },
  { key: 'evenings', label: 'Soirs', icon: 'moon-outline' as IconName },
];

// Step 1/2 of the Stitch onboarding: how you want to use CREW + the basics that make you findable.
export default function Onboarding() {
  const { colors, spacing, radius, typography } = useTheme();
  const router = useRouter();
  const profile = useAuthStore((s) => s.profile);
  const myId = useAuthStore((s) => s.session?.user.id);
  const { data: allCategories } = useCategories('collab-or-both');
  const { data: stats } = useQuery({
    queryKey: ['community-stats'],
    queryFn: async () => {
      const { data } = await supabase.rpc('community_stats');
      return (data as { creators_total: number; available_now: number; completed_this_month: number }[] | null)?.[0] ?? null;
    },
  });

  const [intents, setIntents] = useState<Intent[]>(['create']);
  const [username, setUsername] = useState('');
  const [city, setCity] = useState('');
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [cats, setCats] = useState<string[]>([]);
  const [slots, setSlots] = useState<string[]>([]);
  const [instagram, setInstagram] = useState('');
  const [tiktok, setTiktok] = useState('');
  const [locating, setLocating] = useState(false);
  // Where the city came from: an IP estimate offered on arrival, the GPS, or typed by the user.
  const [cityFrom, setCityFrom] = useState<'ip' | 'gps' | null>(null);
  const [saving, setSaving] = useState<'now' | 'later' | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (profile?.username && !username) setUsername(profile.username);
  }, [profile?.username]);

  // Propose the city right away (IP estimate, no permission needed) unless the user already typed one.
  useEffect(() => {
    let cancelled = false;
    ipLocation().then((loc) => {
      if (cancelled || !loc?.city) return;
      setCity((cur) => {
        if (cur) return cur;
        setCoords({ latitude: loc.latitude, longitude: loc.longitude });
        setCityFrom('ip');
        return loc.city as string;
      });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const toggle = <T extends string>(list: T[], set: (v: T[]) => void, v: T) => set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const useMyLocation = async () => {
    setLocating(true);
    setError(null);
    try {
      const loc = await getCurrentDeviceLocation();
      setCoords({ latitude: loc.latitude, longitude: loc.longitude });
      if (loc.city) setCity(loc.city);
      setCityFrom('gps');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Position indisponible.');
    } finally {
      setLocating(false);
    }
  };

  const save = async (after: 'now' | 'later') => {
    if (!myId) return;
    setError(null);
    if (intents.length === 0) return setError('Choisis au moins une façon d’utiliser CREW.');
    if (!/^[a-z0-9._]{3,20}$/.test(username.trim().toLowerCase())) return setError('Pseudo invalide (3 à 20 caractères : lettres, chiffres, point, tiret bas).');
    if (!city.trim()) return setError('Indique ta ville ou ta zone de création.');
    setSaving(after);

    let point = coords;
    if (!point) {
      const g = await geocodeAddress(city.trim());
      if (g) point = { latitude: g.latitude, longitude: g.longitude };
    }

    const isCollab = intents.includes('create') || intents.includes('grow');
    const isPro = intents.includes('services');

    const { error: profileError } = await supabase
      .from('profiles')
      .update({
        username: username.trim().toLowerCase(),
        city: city.trim(),
        intents,
        habitual_availability: slots,
        is_collab_mode: isCollab,
        is_pro_mode: isPro,
        ...(point ? { location: toGeographyPoint(point.latitude, point.longitude) } : {}),
      })
      .eq('id', myId);
    if (profileError) {
      setSaving(null);
      return setError(profileError.message.includes('duplicate') ? 'Ce pseudo est déjà pris.' : profileError.message);
    }

    if (isCollab) {
      const { error: creatorError } = await supabase.from('creator_profiles').upsert({ profile_id: myId, interests: cats }, { onConflict: 'profile_id' });
      if (creatorError) {
        setSaving(null);
        return setError(creatorError.message);
      }
    }

    for (const [platform, handle] of [['instagram', instagram], ['tiktok', tiktok]] as const) {
      const clean = handle.trim().replace(/^@/, '').split('/').filter(Boolean).pop();
      if (clean) {
        await supabase.from('social_accounts').upsert(
          { profile_id: myId, platform, handle: clean, url: platform === 'instagram' ? `https://instagram.com/${clean}` : `https://tiktok.com/@${clean}` },
          { onConflict: 'profile_id,platform' }
        );
      }
    }

    await useAuthStore.getState().refreshProfile();
    setSaving(null);
    if (isPro) router.replace('/pro-setup');
    else router.replace(after === 'now' ? '/map' : '/project/new');
  };

  return (
    <Screen scroll>
      <StepProgress steps={['Ton profil', 'Ton activité']} current={0} />

      <Card style={{ gap: spacing.md, backgroundColor: colors.secondarySoft, borderColor: colors.secondarySoft }}>
        <Text style={[typography.headline, { color: colors.text }]}>
          Trouve ton coéquipier.{'\n'}
          <Text style={{ color: colors.primary }}>Crée ensemble.</Text>
        </Text>
        <Text style={[typography.body, { color: colors.textMuted }]}>
          Que tu sois smartphone en main pour tester un concept ou pro rodé aux studios, il y a toujours quelqu'un de prêt à tourner ici.
        </Text>
        {stats && stats.creators_total > 1 ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Icon name="people" size={16} color={colors.secondary} />
            <Text style={[typography.caption, { color: colors.text }]}>
              {stats.creators_total} créateurs inscrits{stats.available_now > 0 ? ` · ${stats.available_now} disponible${stats.available_now > 1 ? 's' : ''} maintenant` : ''}
            </Text>
          </View>
        ) : null}
      </Card>

      <View style={{ gap: spacing.sm }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={[typography.subtitle, { color: colors.text }]}>Comment veux-tu utiliser CREW ?</Text>
          <Badge label="Choix multiples" tone="pro" />
        </View>
        <Text style={[typography.body, { color: colors.textMuted }]}>Sélectionne un ou plusieurs profils pour personnaliser ton flux.</Text>
        {INTENTS.map((o) => {
          const on = intents.includes(o.key);
          return (
            <Pressable key={o.key} onPress={() => toggle(intents, setIntents, o.key)}>
              <Card style={{ gap: spacing.xs, borderColor: on ? colors.primary : colors.border, borderWidth: on ? 1.5 : 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                  <View style={{ width: 24, height: 24, borderRadius: 7, backgroundColor: on ? colors.primary : colors.surfaceStrong, alignItems: 'center', justifyContent: 'center' }}>
                    {on ? <Icon name="checkmark" size={16} color="#FFF" /> : null}
                  </View>
                  <Text style={[typography.bodyStrong, { color: colors.text, flex: 1 }]}>{o.title}</Text>
                  <Badge label={o.tag} tone={o.tone} />
                </View>
                <Text style={[typography.body, { color: colors.textMuted, marginLeft: 36 }]}>{o.description}</Text>
              </Card>
            </Pressable>
          );
        })}
        <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
          <Icon name="information-circle-outline" size={16} color={colors.primary} />
          <Text style={[typography.caption, { color: colors.textMuted, flex: 1 }]}>Tu pourras activer ou modifier ces modes à tout moment depuis ton profil.</Text>
        </View>
      </View>

      <Input label="Ton pseudo public" icon="at" autoCapitalize="none" value={username} onChangeText={setUsername} />
      <Input
        label="Ville ou zone de création"
        icon="location-outline"
        placeholder="Paris 11e"
        value={city}
        onChangeText={(v) => { setCity(v); setCoords(null); setCityFrom(null); }}
        right={
          <Pressable onPress={useMyLocation} hitSlop={8}>
            {locating ? <ActivityIndicator color={colors.primary} /> : <Icon name="locate" size={22} color={colors.primary} />}
          </Pressable>
        }
        hint={
          cityFrom === 'ip'
            ? "📍 Estimée d'après ton adresse IP : corrige-la si besoin, ou touche ⌖ pour utiliser ta position GPS. Elle n'est jamais affichée précisément."
            : cityFrom === 'gps'
              ? '📍 Position GPS utilisée. Elle n\'est jamais affichée précisément : elle est floutée sur la carte.'
              : "Ta position exacte n'est jamais affichée : elle est floutée sur la carte."
        }
      />

      <View style={{ gap: spacing.sm }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={[typography.labelLg, { color: colors.text }]}>Catégories favorites</Text>
          <Text style={[typography.caption, { color: colors.textMuted }]}>Touche pour sélectionner</Text>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {(allCategories ?? []).map((c) => (
            <Chip key={c.id} label={c.label} tone="primary" selected={cats.includes(c.slug)} onPress={() => toggle(cats, setCats, c.slug)} />
          ))}
        </View>
      </View>

      <View style={{ gap: spacing.sm }}>
        <Text style={[typography.labelLg, { color: colors.text }]}>Disponibilités habituelles</Text>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          {SLOTS.map((s) => {
            const on = slots.includes(s.key);
            return (
              <Pressable key={s.key} onPress={() => toggle(slots, setSlots, s.key)} style={{ flex: 1, alignItems: 'center', gap: 4, paddingVertical: spacing.md, borderRadius: radius.md, backgroundColor: on ? colors.primarySoft : colors.surface, borderWidth: 1, borderColor: on ? colors.primary : colors.border }}>
                <Icon name={s.icon} size={20} color={on ? colors.primary : colors.textMuted} />
                <Text style={[typography.label, { color: on ? colors.primary : colors.text }]}>{s.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <Card style={{ gap: spacing.sm }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={[typography.bodyStrong, { color: colors.text }]}>Réseaux sociaux</Text>
          <Badge label="Optionnel" tone="neutral" />
        </View>
        <Input icon="logo-instagram" placeholder="Instagram — @pseudo" autoCapitalize="none" value={instagram} onChangeText={setInstagram} />
        <Input icon="logo-tiktok" placeholder="TikTok — @pseudo" autoCapitalize="none" value={tiktok} onChangeText={setTiktok} />
        <Text style={[typography.caption, { color: colors.textMuted }]}>Tu pourras ajouter YouTube, Twitch ou ton portfolio plus tard, et faire certifier ton audience.</Text>
      </Card>

      {error ? <Text style={[typography.body, { color: colors.danger }]}>{error}</Text> : null}

      <Button label="Trouver quelqu'un maintenant" icon="flash" onPress={() => save('now')} loading={saving === 'now'} />
      <Button label="Organiser une création plus tard" variant="secondary" icon="calendar-outline" onPress={() => save('later')} loading={saving === 'later'} />
      <Pressable onPress={() => useAuthStore.getState().signOut()}>
        <Text style={[typography.caption, { color: colors.textMuted, textAlign: 'center' }]}>Ce n'est pas toi ? Se déconnecter</Text>
      </Pressable>
    </Screen>
  );
}
