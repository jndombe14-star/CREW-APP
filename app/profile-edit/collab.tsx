import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { Input } from '@/components/Input';
import { Screen } from '@/components/Screen';
import { TagInput } from '@/components/TagInput';
import { useOwnCreatorProfile } from '@/features/home/useOwnCreatorProfile';
import { useCategories } from '@/features/onboarding/useCategories';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import { useTheme } from '@/theme/useTheme';
import type { ExperienceLevel } from '@/lib/database.types';
import { safeBack } from '@/lib/nav';

const CONTENT_TYPES = ['Photo', 'Vidéo', 'TikTok', 'Reel', 'Podcast', 'Autre'];
const LEVELS: { key: ExperienceLevel; label: string }[] = [
  { key: 'beginner', label: 'Débutant' },
  { key: 'intermediate', label: 'Intermédiaire' },
  { key: 'pro', label: 'Expérimenté' },
];
const ACCEPTS = [
  { key: 'free', label: 'Entraide (gratuit)' },
  { key: 'exchange', label: 'Échange de visibilité' },
];

export default function EditCreatorProfile() {
  const { colors, spacing, typography } = useTheme();
  const router = useRouter();
  const { data: creator, refetch } = useOwnCreatorProfile();
  const { data: categories } = useCategories('collab-or-both');

  const [interests, setInterests] = useState<string[]>([]);
  const [contentTypes, setContentTypes] = useState<string[]>([]);
  const [status, setStatus] = useState('');
  const [level, setLevel] = useState<ExperienceLevel>('beginner');
  const [equipment, setEquipment] = useState<string[]>([]);
  const [skills, setSkills] = useState<string[]>([]);
  const [learning, setLearning] = useState<string[]>([]);
  const [accepts, setAccepts] = useState<string[]>(['free', 'exchange']);
  const [minFollowers, setMinFollowers] = useState('0');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!creator) return;
    setInterests(creator.interests);
    setContentTypes(creator.preferred_content_types);
    setStatus(creator.status_message ?? '');
    setLevel(creator.experience_level);
    setEquipment(creator.equipment);
    setSkills(creator.skills);
    setLearning(creator.learning);
    setAccepts(creator.accepts);
    setMinFollowers(String(creator.min_followers));
  }, [creator?.id]);

  const toggle = (list: string[], set: (v: string[]) => void, value: string) => set(list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);

  const onSave = async () => {
    const userId = useAuthStore.getState().session?.user.id;
    if (!userId) return;
    if (accepts.length === 0) return setError('Choisis au moins un type de collaboration accepté.');
    setSaving(true);
    setError(null);

    const { error: upsertError } = await supabase.from('creator_profiles').upsert(
      {
        profile_id: userId,
        interests,
        preferred_content_types: contentTypes,
        status_message: status.trim() || null,
        experience_level: level,
        equipment,
        skills,
        learning,
        accepts,
        min_followers: Number(minFollowers) || 0,
      },
      { onConflict: 'profile_id' }
    );
    if (!creator && !upsertError) await supabase.from('profiles').update({ is_collab_mode: true }).eq('id', userId);
    setSaving(false);
    if (upsertError) return setError(upsertError.message);
    await useAuthStore.getState().refreshProfile();
    await refetch();
    safeBack(router, '/profile');
  };

  return (
    <Screen scroll>
      <Input
        label="Message de disponibilité (visible sur ton profil)"
        placeholder="Ex : Dispo cet après-midi vers République, chaud pour du lookbook !"
        multiline
        value={status}
        onChangeText={(v) => setStatus(v.slice(0, 140))}
        hint={`${status.length}/140`}
      />

      <View style={{ gap: spacing.sm }}>
        <Text style={[typography.labelLg, { color: colors.text }]}>Ton niveau</Text>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          {LEVELS.map((l) => <Chip key={l.key} label={l.label} tone="primary" selected={level === l.key} onPress={() => setLevel(l.key)} />)}
        </View>
      </View>

      <View style={{ gap: spacing.sm }}>
        <Text style={[typography.labelLg, { color: colors.text }]}>Collaborations acceptées</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {ACCEPTS.map((a) => <Chip key={a.key} label={a.label} selected={accepts.includes(a.key)} onPress={() => toggle(accepts, setAccepts, a.key)} />)}
        </View>
      </View>

      <View style={{ gap: spacing.sm }}>
        <Text style={[typography.labelLg, { color: colors.text }]}>Ce qui t'intéresse</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {categories?.map((c) => <Chip key={c.id} label={`${c.icon} ${c.label}`} tone="primary" selected={interests.includes(c.slug)} onPress={() => toggle(interests, setInterests, c.slug)} />)}
        </View>
      </View>

      <View style={{ gap: spacing.sm }}>
        <Text style={[typography.labelLg, { color: colors.text }]}>Type de contenu préféré</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {CONTENT_TYPES.map((t) => <Chip key={t} label={t} selected={contentTypes.includes(t)} onPress={() => toggle(contentTypes, setContentTypes, t)} />)}
        </View>
      </View>

      <TagInput label="Kit de tournage" placeholder="Ex : iPhone 15 Pro, micro cravate" tags={equipment} onChange={setEquipment} />
      <TagInput label="Ce que j'adore expérimenter" placeholder="Ex : #StreetVideo" tags={skills} onChange={setSkills} />
      <TagInput label="Ce que je souhaite apprendre" placeholder="Ex : #LumièreNaturelle" tags={learning} onChange={setLearning} />
      <Input label="Abonnés minimum requis chez tes partenaires" keyboardType="numeric" value={minFollowers} onChangeText={setMinFollowers} hint="0 = personne n'est exclu : l'envie compte plus que les chiffres." />

      {error ? <Text style={[typography.body, { color: colors.danger }]}>{error}</Text> : null}
      <Button label="Enregistrer" onPress={onSave} loading={saving} />
    </Screen>
  );
}
