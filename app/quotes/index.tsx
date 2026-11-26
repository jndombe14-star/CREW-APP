import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Avatar } from '@/components/Avatar';
import { BackBar } from '@/components/BackBar';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { DateField } from '@/components/DateField';
import { EmptyState } from '@/components/EmptyState';
import { Input } from '@/components/Input';
import { Screen } from '@/components/Screen';
import { SegmentedControl } from '@/components/SegmentedControl';
import { useQuoteActions, useQuotes, type QuoteRow } from '@/features/quotes/useQuotes';
import { useTheme } from '@/theme/useTheme';

const STATUS = {
  requested: { label: 'En attente', tone: 'warning' as const },
  quoted: { label: 'Devis envoyé', tone: 'info' as const },
  accepted: { label: 'Accepté ✓', tone: 'success' as const },
  declined: { label: 'Refusé', tone: 'danger' as const },
  cancelled: { label: 'Annulé', tone: 'neutral' as const },
};

export default function Quotes() {
  const { colors, spacing, typography } = useTheme();
  const router = useRouter();
  const { data, isLoading } = useQuotes();
  const actions = useQuoteActions();
  const [tab, setTab] = useState<'received' | 'sent'>('received');
  // A client (no received quotes) should land on what they sent, unless they picked a tab themselves.
  const picked = useRef(false);
  useEffect(() => {
    if (!picked.current && data && data.received.length === 0 && data.sent.length > 0) setTab('sent');
  }, [data]);
  const [editing, setEditing] = useState<string | null>(null);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [validUntil, setValidUntil] = useState<Date | null>(null);
  const [error, setError] = useState<string | null>(null);

  const list = (tab === 'received' ? data?.received : data?.sent) ?? [];

  const run = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError((e as { message?: string }).message ?? 'Action impossible.');
    }
  };

  const renderCard = (q: QuoteRow) => {
    const received = tab === 'received';
    const who = received ? q.client : q.professional_profiles?.profiles;
    const st = STATUS[q.status];
    return (
      <Card key={q.id} style={{ gap: spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <Avatar name={who?.full_name ?? '?'} uri={who?.avatar_url} size={40} />
          <View style={{ flex: 1 }}>
            <Text style={[typography.bodyStrong, { color: colors.text }]}>{q.title}</Text>
            <Text style={[typography.caption, { color: colors.textMuted }]}>{received ? 'De' : 'Pour'} {who?.full_name}</Text>
          </View>
          <Badge label={st.label} tone={st.tone} />
        </View>
        {q.description ? <Text style={[typography.body, { color: colors.textMuted }]}>{q.description}</Text> : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
          {q.period_start ? <Badge label={`${q.period_start}${q.period_end ? ` → ${q.period_end}` : ''}`} tone="neutral" icon="calendar-outline" /> : null}
          {q.delivery_format ? <Badge label={q.delivery_format} tone="pro" /> : null}
          {q.budget_amount ? <Badge label={`Budget ${q.budget_amount} €`} tone="neutral" /> : null}
        </View>
        {q.quoted_amount != null ? (
          <View style={{ backgroundColor: colors.successSoft, borderRadius: 12, padding: spacing.md, gap: 2 }}>
            <Text style={[typography.micro, { color: colors.success }]}>DEVIS</Text>
            <Text style={[typography.title, { color: colors.text }]}>{q.quoted_amount} €</Text>
            {q.quote_note ? <Text style={[typography.body, { color: colors.text }]}>{q.quote_note}</Text> : null}
            {q.valid_until ? <Text style={[typography.caption, { color: colors.textMuted }]}>Valable jusqu'au {q.valid_until}</Text> : null}
          </View>
        ) : null}

        {received && q.status === 'requested' ? (
          editing === q.id ? (
            <View style={{ gap: spacing.sm }}>
              <Input label="Montant du devis (€)" keyboardType="numeric" value={amount} onChangeText={setAmount} />
              <Input label="Détail / conditions" multiline value={note} onChangeText={setNote} />
              <DateField label="Valable jusqu'au" mode="date" value={validUntil} onChange={setValidUntil} minimumDate={new Date()} />
              <Button
                label="Envoyer le devis"
                icon="send"
                loading={actions.send.isPending}
                onPress={() =>
                  run(async () => {
                    if (!(Number(amount) > 0)) throw new Error('Indique un montant.');
                    await actions.send.mutateAsync({ id: q.id, amount: Number(amount), note, validUntil: validUntil ? validUntil.toISOString().slice(0, 10) : null });
                    setEditing(null);
                    setAmount('');
                    setNote('');
                  })
                }
              />
            </View>
          ) : (
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <View style={{ flex: 1 }}><Button label="Établir un devis" icon="document-text" onPress={() => setEditing(q.id)} /></View>
              <Button label="Refuser" variant="secondary" onPress={() => run(() => actions.respond.mutateAsync({ id: q.id, action: 'decline' }))} />
            </View>
          )
        ) : null}
        {!received && q.status === 'quoted' ? (
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <View style={{ flex: 1 }}><Button label="Accepter le devis" icon="checkmark" onPress={() => run(() => actions.respond.mutateAsync({ id: q.id, action: 'accept' }))} /></View>
            <Button label="Refuser" variant="secondary" onPress={() => run(() => actions.respond.mutateAsync({ id: q.id, action: 'refuse' }))} />
          </View>
        ) : null}
        {!received && q.status === 'requested' ? <Button label="Annuler ma demande" variant="ghost" onPress={() => run(() => actions.respond.mutateAsync({ id: q.id, action: 'cancel' }))} /> : null}
        {q.status === 'accepted' ? (
          <Button label="Discuter des détails" icon="chatbubble-outline" variant="secondary" onPress={() => router.push(`/${received ? 'collab' : 'pro'}/${received ? q.client_id : q.professional_profiles?.profile_id}` as never)} />
        ) : null}
      </Card>
    );
  };

  return (
    <Screen scroll>
      <BackBar title="Devis & prestations" overline="PRO" />
      <SegmentedControl
        options={[
          { key: 'received', label: `Reçus (${data?.received.length ?? 0})` },
          { key: 'sent', label: `Envoyés (${data?.sent.length ?? 0})` },
        ]}
        value={tab}
        onChange={(t) => { picked.current = true; setTab(t); }}
      />
      {isLoading ? <ActivityIndicator color={colors.primary} /> : null}
      {!isLoading && list.length === 0 ? (
        <EmptyState icon="🧾" title="Aucun devis" description={tab === 'received' ? "Les demandes de devis de tes clients apparaîtront ici." : 'Demande un devis depuis le profil d’un prestataire.'} />
      ) : null}
      {list.map(renderCard)}
      {error ? <Text style={[typography.body, { color: colors.danger }]}>{error}</Text> : null}
    </Screen>
  );
}
