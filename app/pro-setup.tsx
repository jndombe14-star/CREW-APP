import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { Input } from '@/components/Input';
import { Screen } from '@/components/Screen';
import { StepProgress } from '@/components/StepProgress';
import { useCategories } from '@/features/onboarding/useCategories';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import { useTheme } from '@/theme/useTheme';
import type { PriceUnit } from '@/lib/database.types';

const PRICE_UNITS: { value: PriceUnit; label: string }[] = [
  { value: 'hour', label: '/ heure' },
  { value: 'day', label: '/ jour' },
  { value: 'project', label: '/ projet' },
  { value: 'photo', label: '/ photo' },
  { value: 'video', label: '/ vidéo' },
  { value: 'from', label: 'à partir de' },
  { value: 'negotiable', label: 'à négocier' },
];

// Step 2/2 for people who offer services.
export default function ProProfileOnboarding() {
  const { colors, spacing, typography } = useTheme();
  const router = useRouter();
  const profile = useAuthStore((s) => s.profile);
  const { data: categories } = useCategories('pro-or-both');

  const [headline, setHeadline] = useState('');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [serviceArea, setServiceArea] = useState(profile?.city ?? '');
  const [serviceTitle, setServiceTitle] = useState('');
  const [price, setPrice] = useState('');
  const [priceUnit, setPriceUnit] = useState<PriceUnit>('hour');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const goNext = () => router.replace('/discover');

  const onSave = async () => {
    const userId = useAuthStore.getState().session?.user.id;
    if (!userId) return;
    if (!headline.trim()) return setError('Ajoute un titre pour ton profil pro.');

    setSaving(true);
    setError(null);

    const { data: proProfile, error: proError } = await supabase
      .from('professional_profiles')
      .upsert({ profile_id: userId, headline: headline.trim(), primary_category_id: categoryId, service_area: serviceArea.trim() || null }, { onConflict: 'profile_id' })
      .select()
      .single();

    if (proError || !proProfile) {
      setSaving(false);
      return setError(proError?.message ?? 'Impossible de créer le profil.');
    }

    if (serviceTitle.trim()) {
      const { error: serviceError } = await supabase.from('services').insert({
        professional_profile_id: proProfile.id,
        title: serviceTitle.trim(),
        price_amount: price ? Number(price) : null,
        price_unit: priceUnit,
      });
      if (serviceError) {
        setSaving(false);
        return setError(serviceError.message);
      }
    }
    setSaving(false);
    goNext();
  };

  return (
    <Screen scroll>
      <StepProgress steps={['Ton profil', 'Ton activité']} current={1} label="PARCOURS PRO" />
      <View style={{ gap: spacing.xs }}>
        <Text style={[typography.headline, { color: colors.text }]}>Ton profil professionnel</Text>
        <Text style={[typography.body, { color: colors.textMuted }]}>Quelques infos pour te rendre visible. Tu pourras tout compléter plus tard.</Text>
      </View>

      <Input label="Titre (ex : Vidéaste à Marseille)" value={headline} onChangeText={setHeadline} />
      <Input label="Zone d'intervention" icon="location-outline" value={serviceArea} onChangeText={setServiceArea} />

      <View style={{ gap: spacing.sm }}>
        <Text style={[typography.labelLg, { color: colors.text }]}>Catégorie principale</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {categories?.map((c) => (
            <Chip key={c.id} label={`${c.icon} ${c.label}`} selected={categoryId === c.id} onPress={() => setCategoryId(c.id)} />
          ))}
        </View>
      </View>

      <View style={{ gap: spacing.sm }}>
        <Text style={[typography.subtitle, { color: colors.text }]}>Ajoute un premier service (optionnel)</Text>
        <Input label="Titre du service" placeholder="Ex : Shooting photo portrait" value={serviceTitle} onChangeText={setServiceTitle} />
        <Input label="Tarif indicatif (€)" keyboardType="numeric" value={price} onChangeText={setPrice} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            {PRICE_UNITS.map((u) => (
              <Chip key={u.value} label={u.label} selected={priceUnit === u.value} onPress={() => setPriceUnit(u.value)} />
            ))}
          </View>
        </ScrollView>
      </View>

      {error ? <Text style={[typography.body, { color: colors.danger }]}>{error}</Text> : null}
      <Button label="Terminer" iconRight="arrow-forward" onPress={onSave} loading={saving} />
      <Button label="Compléter plus tard" variant="ghost" onPress={goNext} />
    </Screen>
  );
}
