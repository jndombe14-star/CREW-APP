import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BackBar } from '@/components/BackBar';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { DateField } from '@/components/DateField';
import { Input } from '@/components/Input';
import { Screen } from '@/components/Screen';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import { useTheme } from '@/theme/useTheme';

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export default function NewQuote() {
  const { colors, spacing, typography } = useTheme();
  const router = useRouter();
  const qc = useQueryClient();
  const { proId, serviceId } = useLocalSearchParams<{ proId: string; serviceId?: string }>();
  const myId = useAuthStore((s) => s.session?.user.id);

  const { data: pro } = useQuery({
    queryKey: ['quote-target', proId],
    enabled: !!proId,
    queryFn: async () => {
      const { data } = await supabase.from('professional_profiles').select('id, headline, profiles(full_name), services(id, title)').eq('id', proId as string).maybeSingle();
      return data as unknown as { id: string; headline: string; profiles: { full_name: string } | null; services: { id: string; title: string }[] } | null;
    },
  });

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [start, setStart] = useState<Date | null>(null);
  const [end, setEnd] = useState<Date | null>(null);
  const [format, setFormat] = useState('');
  const [budget, setBudget] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const service = pro?.services.find((s) => s.id === serviceId);
    if (service && !title) setTitle(service.title);
  }, [pro, serviceId]);

  const submit = async () => {
    setError(null);
    if (!title.trim()) return setError('Donne un titre à ta demande.');
    setSending(true);
    const { error: e } = await supabase.from('quotes').insert({
      professional_profile_id: proId,
      client_id: myId,
      service_id: serviceId ?? null,
      title: title.trim(),
      description: description.trim() || null,
      period_start: start ? ymd(start) : null,
      period_end: end ? ymd(end) : null,
      delivery_format: format.trim() || null,
      budget_amount: budget ? Number(budget) : null,
    });
    setSending(false);
    if (e) return setError(e.message);
    qc.invalidateQueries({ queryKey: ['quotes'] });
    router.replace('/quotes');
  };

  return (
    <Screen scroll>
      <BackBar title="Demande de devis" overline={pro?.profiles?.full_name ?? 'PRO'} />
      <Text style={[typography.body, { color: colors.textMuted }]}>
        Décris ton projet : {pro?.profiles?.full_name ?? 'le prestataire'} te répondra avec un devis chiffré. Le montant se négocie directement avec lui.
      </Text>
      <Input label="Titre du projet" placeholder="Ex : Tournage spot 30 s horlogerie" value={title} onChangeText={setTitle} />
      <Input label="Description" multiline placeholder="Contexte, lieux, nombre de livrables…" value={description} onChangeText={setDescription} />
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <View style={{ flex: 1 }}><DateField label="Du" mode="date" value={start} onChange={setStart} minimumDate={new Date()} /></View>
        <View style={{ flex: 1 }}><DateField label="Au" mode="date" value={end} onChange={setEnd} minimumDate={start ?? new Date()} /></View>
      </View>
      <Input label="Format de livraison" placeholder="Ex : 4K ProRes 9:16 + 16:9" value={format} onChangeText={setFormat} />
      <Input label="Budget indicatif (€, optionnel)" keyboardType="numeric" value={budget} onChangeText={setBudget} />
      <Card style={{ backgroundColor: colors.secondarySoft, borderColor: colors.secondarySoft }}>
        <Text style={[typography.caption, { color: colors.text }]}>CREW ne prélève aucune commission cachée sur les devis : le montant négocié avec le prestataire lui revient intégralement.</Text>
      </Card>
      {error ? <Text style={[typography.body, { color: colors.danger }]}>{error}</Text> : null}
      <Button label="Envoyer la demande de devis" icon="send" onPress={submit} loading={sending} />
    </Screen>
  );
}
