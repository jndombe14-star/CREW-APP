import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Image, Pressable, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BackBar } from '@/components/BackBar';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Chip } from '@/components/Chip';
import { DateField } from '@/components/DateField';
import { Icon } from '@/components/Icon';
import { Input } from '@/components/Input';
import { LocationField, type LocationValue } from '@/components/LocationField';
import { OptionCard } from '@/components/OptionCard';
import { Screen } from '@/components/Screen';
import { StepProgress } from '@/components/StepProgress';
import { formatWhen } from '@/lib/format';
import { pickAndUploadImage } from '@/lib/storage';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import { useTheme } from '@/theme/useTheme';
import type { Collaboration, ExperienceLevel } from '@/lib/database.types';
import { safeBack } from '@/lib/nav';

const STEPS = ['Concept', 'Équipe', 'Lieu', 'Droits', 'Récap'];
const FORMATS = ['TikTok / Reels', 'Clip musical', 'Shooting photo', 'Podcast studio', 'Court-métrage'];
const ROLES = ['Cadreur(se)', 'Modèle débutant bienvenu', 'Preneur de son', 'Styliste / MUA', 'Monteur rythmé', 'Réalisateur(trice)', 'Photographe', 'Pilote de drone'];
const GEAR = ['Lumières dispo', 'Micro cravate', 'Véhicule sur place', 'Stabilisateur', 'Trépied', 'Tenues fournies'];
const LEVELS: { key: ExperienceLevel; title: string; description: string }[] = [
  { key: 'beginner', title: 'Débutant bienvenu & entraide', description: 'Priorité au partage, au portfolio et à l’apprentissage.' },
  { key: 'intermediate', title: 'Intermédiaire autonome', description: 'A déjà plusieurs projets réalisés à son actif.' },
  { key: 'pro', title: 'Expérimenté / Pro', description: 'Exigences techniques ou délais serrés.' },
];
const LIGHT = [
  { key: 'morning', label: 'Matin (9h–12h)' },
  { key: 'afternoon', label: 'Après-midi' },
  { key: 'golden_hour', label: 'Golden hour ✨' },
] as const;
const SESSION = [
  { key: 'onsite', title: 'Présentiel / lieu local', description: 'Rencontre physique sur le lieu de tournage ou en atelier.' },
  { key: 'travel', title: 'Voyage / autre ville', description: 'Déplacement prévu, avec défraiement ou road trip créateur.' },
  { key: 'remote', title: '100 % à distance', description: 'Envoi d’assets, dérushage, montage ou VFX sans contrainte de lieu.' },
] as const;

type Draft = {
  title: string;
  description: string;
  format: string | null;
  cover: string | null;
  teamSize: number;
  roles: string[];
  level: ExperienceLevel;
  gearNotes: string;
  gearTags: string[];
  dateOption: 'tomorrow' | 'weekend' | 'custom';
  date: Date;
  time: Date | null;
  light: 'morning' | 'afternoon' | 'golden_hour' | null;
  duration: number;
  session: 'onsite' | 'travel' | 'remote';
  place: LocationValue;
  spotId: string | null;
  type: 'free' | 'exchange' | 'paid';
  budget: string;
};

function nextWeekend(): Date {
  const d = new Date();
  d.setDate(d.getDate() + ((6 - d.getDay() + 7) % 7 || 7));
  return d;
}
function tomorrow(): Date {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d;
}
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const hm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

// The public project card only carries a neighbourhood-level place: city label + coordinates rounded to
// ~1 km. The exact meeting point is set later in "Logistique" and shown to the confirmed team only.
function publicPlaceLabel(address: string): string {
  const parts = address.split(',').map((x) => x.trim()).filter(Boolean);
  if (parts.length < 2) return address.trim();
  // From the end: skip country-ish and bare-postcode segments, keep the first real place name.
  const skip = /^(france( métropolitaine)?|\d{4,5})$/i;
  const city = [...parts].reverse().find((p) => !skip.test(p));
  return (city ?? parts[0]).replace(/^\d{4,5}\s+/, '');
}
const coarse = (n: number | null) => (n == null ? null : Math.round(n * 100) / 100);

export default function NewProject() {
  const { colors, spacing, radius, typography } = useTheme();
  const router = useRouter();
  const qc = useQueryClient();
  const { draftId: draftParam, spotId } = useLocalSearchParams<{ draftId?: string; spotId?: string }>();
  const myId = useAuthStore((s) => s.session?.user.id);
  const verification = useAuthStore((s) => s.profile?.verification_level ?? 'none');
  const canPaid = verification !== 'none';

  const [step, setStep] = useState(0);
  const [draftId, setDraftId] = useState<string | null>(draftParam ?? null);
  const [loadingDraft, setLoadingDraft] = useState(!!draftParam);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [d, setD] = useState<Draft>({
    title: '',
    description: '',
    format: null,
    cover: null,
    teamSize: 2,
    roles: [],
    level: 'beginner',
    gearNotes: '',
    gearTags: [],
    dateOption: 'weekend',
    date: nextWeekend(),
    time: null,
    light: null,
    duration: 120,
    session: 'onsite',
    place: { address: '', latitude: null, longitude: null },
    spotId: spotId ?? null,
    type: 'exchange',
    budget: '',
  });
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setD((prev) => ({ ...prev, [key]: value }));
  const toggle = (key: 'roles' | 'gearTags', value: string) => set(key, d[key].includes(value) ? d[key].filter((v) => v !== value) : [...d[key], value]);

  // Resume an existing draft.
  useEffect(() => {
    if (!draftParam) return;
    (async () => {
      const { data } = await supabase.from('collaborations').select('*').eq('id', draftParam).maybeSingle();
      const c = data as unknown as Collaboration | null;
      if (c) {
        setD((prev) => ({
          ...prev,
          title: c.title,
          description: c.description ?? '',
          format: c.content_format,
          cover: c.cover_url,
          teamSize: c.team_size,
          roles: c.roles_needed,
          level: c.experience_level ?? 'beginner',
          gearNotes: c.equipment_notes ?? '',
          gearTags: c.equipment_tags,
          dateOption: c.date_option ?? 'custom',
          date: c.scheduled_date ? new Date(`${c.scheduled_date}T12:00:00`) : prev.date,
          time: c.scheduled_time ? new Date(`2000-01-01T${c.scheduled_time}`) : null,
          light: c.light_slot,
          duration: c.duration_minutes ?? 120,
          session: c.session_format,
          place: { address: c.location ?? '', latitude: c.latitude, longitude: c.longitude },
          spotId: c.spot_id,
          type: c.collaboration_type === 'paid' ? 'paid' : c.collaboration_type === 'exchange' ? 'exchange' : 'free',
          budget: c.budget_amount ? String(c.budget_amount) : '',
        }));
      }
      setLoadingDraft(false);
    })();
  }, [draftParam]);

  const { data: spot } = useQuery({
    queryKey: ['spot-lite', d.spotId],
    enabled: !!d.spotId,
    queryFn: async () => {
      const { data } = await supabase.from('spots').select('id, name, zone, latitude, longitude').eq('id', d.spotId as string).maybeSingle();
      return data as { id: string; name: string; zone: string | null; latitude: number; longitude: number } | null;
    },
  });

  // A spot pre-fills the zone.
  useEffect(() => {
    if (spot && !d.place.address) set('place', { address: spot.zone ?? spot.name, latitude: spot.latitude, longitude: spot.longitude });
  }, [spot]);

  const payload = useMemo(
    () => ({
      creator_id: myId,
      title: d.title.trim(),
      description: d.description.trim() || null,
      content_format: d.format,
      cover_url: d.cover,
      team_size: d.teamSize,
      roles_needed: d.roles,
      experience_level: d.level,
      equipment_notes: d.gearNotes.trim() || null,
      equipment_tags: d.gearTags,
      date_option: d.dateOption,
      scheduled_date: ymd(d.date),
      scheduled_time: d.time ? hm(d.time) : null,
      light_slot: d.light,
      duration_minutes: d.duration,
      session_format: d.session,
      location: d.place.address ? publicPlaceLabel(d.place.address) : null,
      latitude: d.spotId ? d.place.latitude : coarse(d.place.latitude),
      longitude: d.spotId ? d.place.longitude : coarse(d.place.longitude),
      spot_id: d.spotId,
      collaboration_type: d.type,
      budget_amount: d.type === 'paid' && d.budget ? Number(d.budget) : null,
    }),
    [d, myId]
  );

  const validate = (s: number): string | null => {
    if (s >= 0 && !d.title.trim()) return 'Donne un titre accrocheur à ton besoin.';
    if (s >= 0 && !d.format) return 'Choisis un format de contenu.';
    if (s >= 1 && d.roles.length === 0) return 'Choisis au moins un rôle recherché.';
    if (s >= 2 && d.session !== 'remote' && !d.place.address.trim()) return 'Indique une ville ou un quartier.';
    if (s >= 3 && d.type === 'paid' && !(Number(d.budget) > 0)) return 'Indique le budget du projet rémunéré.';
    return null;
  };

  const saveDraft = async (): Promise<string | null> => {
    if (draftId) {
      const { error: e } = await supabase.from('collaborations').update({ ...payload, status: 'draft' }).eq('id', draftId);
      if (e) throw e;
      return draftId;
    }
    const { data, error: e } = await supabase.from('collaborations').insert({ ...payload, status: 'draft' }).select('id').single();
    if (e) throw e;
    setDraftId(data.id);
    return data.id;
  };

  const next = async () => {
    const problem = validate(step);
    if (problem) return setError(problem);
    setError(null);
    setSaving(true);
    try {
      await saveDraft();
      setStep((s) => Math.min(STEPS.length - 1, s + 1));
    } catch (e) {
      setError((e as { message?: string }).message ?? "Impossible d'enregistrer le brouillon.");
    } finally {
      setSaving(false);
    }
  };

  const publish = async () => {
    const problem = validate(3);
    if (problem) return setError(problem);
    setSaving(true);
    setError(null);
    try {
      const id = await saveDraft();
      const { error: e } = await supabase.from('collaborations').update({ status: 'open' }).eq('id', id as string);
      if (e) throw e;
      qc.invalidateQueries({ queryKey: ['my-projects'] });
      qc.invalidateQueries({ queryKey: ['open-projects'] });
      router.replace(`/project/${id}`);
    } catch (e) {
      const msg = (e as { message?: string }).message ?? '';
      setError(msg.includes('paid_requires_verification') ? 'Un compte vérifié (Super Créateur ou PRO) est requis pour un projet rémunéré.' : msg || 'Publication impossible.');
    } finally {
      setSaving(false);
    }
  };

  const pickCover = async () => {
    if (!myId) return;
    try {
      const url = await pickAndUploadImage('portfolio', myId);
      if (url) set('cover', url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Impossible d'envoyer l'image.");
    }
  };

  const chooseDateOption = (opt: Draft['dateOption']) => {
    set('dateOption', opt);
    if (opt === 'tomorrow') set('date', tomorrow());
    if (opt === 'weekend') set('date', nextWeekend());
  };

  if (loadingDraft) return <Screen><ActivityIndicator color={colors.primary} /></Screen>;

  const sectionTitle = (icon: React.ComponentProps<typeof Icon>['name'], overline: string, title: string) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={20} color={colors.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[typography.micro, { color: colors.secondary }]}>{overline}</Text>
        <Text style={[typography.title, { color: colors.text }]}>{title}</Text>
      </View>
    </View>
  );

  return (
    <Screen scroll>
      <BackBar title="Publier un besoin" overline="Nouveau projet" onBack={() => (step > 0 ? setStep(step - 1) : safeBack(router))} />
      <StepProgress steps={STEPS} current={step} />

      {step === 0 ? (
        <View style={{ gap: spacing.lg }}>
          {sectionTitle('sparkles-outline', 'SECTION 1', "Qu'est-ce que tu veux créer ?")}
          <Input label="Titre accrocheur du besoin" placeholder="Ex : Vidéo TikTok streetwear & lookbook" value={d.title} onChangeText={(v) => set('title', v.slice(0, 80))} />
          <Input
            label={`Description & mood (${d.description.length}/400)`}
            multiline
            placeholder="Raconte l'ambiance, tes inspirations (style 90s, grain 16mm…), ce qui te motive."
            value={d.description}
            onChangeText={(v) => set('description', v.slice(0, 400))}
          />
          <View style={{ gap: spacing.sm }}>
            <Text style={[typography.labelLg, { color: colors.text }]}>Format & type de contenu</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              {FORMATS.map((f) => (
                <Chip key={f} label={f} tone="primary" selected={d.format === f} onPress={() => set('format', f)} />
              ))}
            </View>
          </View>
          {d.cover ? <Image source={{ uri: d.cover }} style={{ width: '100%', height: 150, borderRadius: radius.lg }} /> : null}
          <Button label={d.cover ? "Changer l'image d'ambiance" : "Ajouter une image d'ambiance (optionnel)"} variant="secondary" icon="image-outline" onPress={pickCover} />
        </View>
      ) : null}

      {step === 1 ? (
        <View style={{ gap: spacing.lg }}>
          {sectionTitle('people-outline', 'SECTION 2', 'Avec qui collaborer ?')}
          <Card style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View>
              <Text style={[typography.bodyStrong, { color: colors.text }]}>Membres recherchés</Text>
              <Text style={[typography.caption, { color: colors.textMuted }]}>Hors toi</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
              <Pressable onPress={() => set('teamSize', Math.max(1, d.teamSize - 1))} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.secondarySoft, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="remove" size={20} color={colors.secondary} />
              </Pressable>
              <Text style={[typography.title, { color: colors.text, minWidth: 24, textAlign: 'center' }]}>{d.teamSize}</Text>
              <Pressable onPress={() => set('teamSize', Math.min(10, d.teamSize + 1))} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="add" size={20} color="#FFF" />
              </Pressable>
            </View>
          </Card>
          <View style={{ gap: spacing.sm }}>
            <Text style={[typography.labelLg, { color: colors.text }]}>Rôles & talents requis</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              {ROLES.map((r) => (
                <Chip key={r} label={r} selected={d.roles.includes(r)} onPress={() => toggle('roles', r)} />
              ))}
            </View>
          </View>
          <View style={{ gap: spacing.sm }}>
            <Text style={[typography.labelLg, { color: colors.text }]}>Niveau d'expérience attendu</Text>
            {LEVELS.map((l) => (
              <OptionCard key={l.key} title={l.title} description={l.description} selected={d.level === l.key} onPress={() => set('level', l.key)} />
            ))}
          </View>
          <View style={{ gap: spacing.sm }}>
            <Input label="Matériel & logistique (optionnel)" placeholder="Ex : J'amène un stabilisateur + 2 spots LED" value={d.gearNotes} onChangeText={(v) => set('gearNotes', v)} />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              {GEAR.map((g) => (
                <Chip key={g} label={g} selected={d.gearTags.includes(g)} onPress={() => toggle('gearTags', g)} />
              ))}
            </View>
          </View>
        </View>
      ) : null}

      {step === 2 ? (
        <View style={{ gap: spacing.lg }}>
          {sectionTitle('calendar-outline', 'ÉTAPE 3', 'Quand et où ?')}
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            {([
              { key: 'tomorrow', label: 'Demain' },
              { key: 'weekend', label: 'Ce week-end' },
              { key: 'custom', label: 'Précise' },
            ] as const).map((o) => (
              <Pressable
                key={o.key}
                onPress={() => chooseDateOption(o.key)}
                style={{ flex: 1, paddingVertical: spacing.md, borderRadius: radius.md, alignItems: 'center', backgroundColor: d.dateOption === o.key ? colors.primary : colors.surfaceAlt }}
              >
                <Text style={[typography.labelLg, { color: d.dateOption === o.key ? '#FFF' : colors.text }]}>{o.label}</Text>
              </Pressable>
            ))}
          </View>
          <DateField label="Date de tournage" mode="date" value={d.date} minimumDate={new Date()} onChange={(v) => { set('date', v); set('dateOption', 'custom'); }} />
          <DateField label="Heure de rendez-vous (optionnel)" mode="time" value={d.time} onChange={(v) => set('time', v)} />
          <View style={{ gap: spacing.sm }}>
            <Text style={[typography.labelLg, { color: colors.text }]}>Créneau & ambiance lumineuse</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              {LIGHT.map((l) => (
                <Chip key={l.key} label={l.label} selected={d.light === l.key} onPress={() => set('light', d.light === l.key ? null : l.key)} />
              ))}
            </View>
          </View>
          <Card style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={[typography.bodyStrong, { color: colors.text }]}>Durée planifiée</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
              <Pressable onPress={() => set('duration', Math.max(30, d.duration - 30))}><Icon name="remove-circle-outline" size={26} color={colors.secondary} /></Pressable>
              <Text style={[typography.subtitle, { color: colors.text }]}>{Math.floor(d.duration / 60)}h{String(d.duration % 60).padStart(2, '0')}</Text>
              <Pressable onPress={() => set('duration', Math.min(720, d.duration + 30))}><Icon name="add-circle" size={26} color={colors.primary} /></Pressable>
            </View>
          </Card>
          <View style={{ gap: spacing.sm }}>
            <Text style={[typography.labelLg, { color: colors.text }]}>Format de la session</Text>
            {SESSION.map((s) => (
              <OptionCard key={s.key} title={s.title} description={s.description} selected={d.session === s.key} onPress={() => set('session', s.key)} />
            ))}
          </View>
          {d.session !== 'remote' ? (
            <View style={{ gap: spacing.sm }}>
              <Text style={[typography.labelLg, { color: colors.text }]}>Ville ou quartier indicatif</Text>
              <LocationField value={d.place} onChange={(v) => set('place', v)} />
              {spot ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: colors.secondarySoft, borderRadius: radius.md, padding: spacing.md }}>
                  <Icon name="camera" size={18} color={colors.secondary} />
                  <Text style={[typography.body, { color: colors.text, flex: 1 }]}>Spot : {spot.name}</Text>
                  <Pressable onPress={() => set('spotId', null)}><Icon name="close" size={18} color={colors.textMuted} /></Pressable>
                </View>
              ) : null}
            </View>
          ) : null}
          <Card style={{ flexDirection: 'row', gap: spacing.md, backgroundColor: colors.secondarySoft, borderColor: colors.secondarySoft }}>
            <Icon name="shield-checkmark" size={22} color={colors.secondary} />
            <Text style={[typography.body, { color: colors.text, flex: 1 }]}>
              Sécurité d’adresse : l’adresse exacte et le point de rendez-vous ne sont partagés qu’avec l’équipe confirmée.
            </Text>
          </Card>
        </View>
      ) : null}

      {step === 3 ? (
        <View style={{ gap: spacing.lg }}>
          {sectionTitle('document-text-outline', 'ÉTAPE 4', 'Type de collaboration & droits')}
          <OptionCard
            title="Collaboration gratuite & entraide"
            tag="Portfolio"
            description="Zéro transaction financière : chacun expérimente, crée librement et enrichit son book."
            selected={d.type === 'free'}
            onPress={() => set('type', 'free')}
          />
          <OptionCard
            title="Échange de visibilité & rushes"
            tag="Populaire"
            description="Partage équitable des fichiers bruts et co-crédits obligatoires (@pseudo) sur les publications finales."
            selected={d.type === 'exchange'}
            onPress={() => set('type', 'exchange')}
          />
          <OptionCard
            title="Projet rémunéré / budget"
            tag={canPaid ? 'Vérifié' : 'Verrouillé'}
            locked={!canPaid}
            description="Rémunération convenue entre les parties, à contractualiser (devis écrit conseillé)."
            selected={d.type === 'paid'}
            onPress={() => (canPaid ? set('type', 'paid') : undefined)}
          >
            {!canPaid ? (
              <View style={{ gap: spacing.sm, marginTop: spacing.xs }}>
                <Text style={[typography.caption, { color: colors.danger }]}>
                  Réservé aux comptes certifiés : la publication d'offres rémunérées exige la vérification Super Créateur ou PRO.
                </Text>
                <Button label="Activer Super Créateur" size="sm" onPress={() => router.push('/settings/capabilities')} />
              </View>
            ) : null}
          </OptionCard>
          {d.type === 'paid' && canPaid ? <Input label="Budget (€)" keyboardType="numeric" value={d.budget} onChangeText={(v) => set('budget', v)} /> : null}
          <Text style={[typography.caption, { color: colors.textMuted }]}>
            Les co-crédits et le partage des rushes s'appliquent à tout projet d'entraide ou d'échange. Voir la Charte de bienveillance.
          </Text>
        </View>
      ) : null}

      {step === 4 ? (
        <View style={{ gap: spacing.lg }}>
          <View style={{ gap: spacing.xs }}>
            <Text style={[typography.headline, { color: colors.text }]}>Vérifie ton projet avant publication</Text>
            <Text style={[typography.body, { color: colors.textMuted }]}>Ton annonce sera visible dans Découvrir et sur la carte.</Text>
          </View>
          <Card style={{ gap: spacing.md }}>
            <View style={{ flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap' }}>
              <Badge label={d.type === 'free' ? 'Entraide' : d.type === 'exchange' ? 'Échange de visibilité' : `Rémunéré · ${d.budget} €`} tone={d.type === 'paid' ? 'success' : 'collab'} />
              {d.format ? <Badge label={d.format} tone="pro" /> : null}
            </View>
            <Text style={[typography.title, { color: colors.text }]}>{d.title}</Text>
            {d.cover ? <Image source={{ uri: d.cover }} style={{ width: '100%', height: 150, borderRadius: radius.md }} /> : null}
            {d.description ? <Text style={[typography.body, { color: colors.textMuted }]}>{d.description}</Text> : null}
            <Row icon="calendar-outline" label="DATE & LIEU" value={`${formatWhen(ymd(d.date), d.time ? hm(d.time) : null)}${d.place.address ? ` · ${publicPlaceLabel(d.place.address)}` : ''}`} />
            <Row icon="people-outline" label="ÉQUIPE CIBLÉE" value={`${d.teamSize} créateur${d.teamSize > 1 ? 's' : ''} : ${d.roles.join(', ')}`} />
            {d.gearNotes || d.gearTags.length ? <Row icon="videocam-outline" label="MATÉRIEL & CONDITIONS" value={[d.gearNotes, ...d.gearTags].filter(Boolean).join(' · ')} /> : null}
          </Card>
          <Card style={{ gap: spacing.xs, backgroundColor: colors.secondarySoft, borderColor: colors.secondarySoft }}>
            <Text style={[typography.bodyStrong, { color: colors.text }]}>Charte & sécurité CREW</Text>
            <Text style={[typography.body, { color: colors.textMuted }]}>Aucun frais caché ni engagement financier imposé pour une session d'entraide. Respect mutuel et ponctualité exigés.</Text>
          </Card>
        </View>
      ) : null}

      {error ? <Text style={[typography.body, { color: colors.danger }]}>{error}</Text> : null}

      {step < 4 ? (
        <Button label={step === 2 ? 'Continuer vers Droits' : 'Continuer'} iconRight="arrow-forward" onPress={next} loading={saving} />
      ) : (
        <>
          <Button label="Publier le besoin maintenant (+50 XP)" icon="rocket" onPress={publish} loading={saving} />
          <Button label="Modifier les informations" variant="secondary" icon="create-outline" onPress={() => setStep(0)} />
        </>
      )}
      {step > 0 && step < 4 ? <Text style={[typography.caption, { color: colors.textMuted, textAlign: 'center' }]}>Brouillon enregistré automatiquement à chaque étape.</Text> : null}
    </Screen>
  );
}

function Row({ icon, label, value }: { icon: React.ComponentProps<typeof Icon>['name']; label: string; value: string }) {
  const { colors, spacing, radius, typography } = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: spacing.md, backgroundColor: colors.surfaceAlt, borderRadius: radius.md, padding: spacing.md }}>
      <Icon name={icon} size={20} color={colors.secondary} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[typography.micro, { color: colors.textMuted }]}>{label}</Text>
        <Text style={[typography.bodyStrong, { color: colors.text }]}>{value}</Text>
      </View>
    </View>
  );
}
