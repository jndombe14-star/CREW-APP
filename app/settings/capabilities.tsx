import { useState } from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BackBar } from '@/components/BackBar';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Checkbox } from '@/components/Checkbox';
import { Icon } from '@/components/Icon';
import { Input } from '@/components/Input';
import { Screen } from '@/components/Screen';
import { usePendingQuotesCount } from '@/features/quotes/useQuotes';
import { useSocialAccounts } from '@/features/profile-detail/useProfileExtras';
import { pickAndUploadPrivateImage } from '@/lib/storage';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import { useTheme } from '@/theme/useTheme';
import type { VerificationRequest } from '@/lib/database.types';

function luhn(siret: string) {
  if (!/^\d{14}$/.test(siret)) return false;
  let total = 0;
  for (let i = 0; i < 14; i++) {
    let d = Number(siret[i]);
    if (i % 2 === 0) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    total += d;
  }
  return total % 10 === 0;
}

async function lookupCompany(siret: string): Promise<string | null> {
  try {
    const res = await fetch(`https://recherche-entreprises.api.gouv.fr/search?q=${siret}&per_page=1`);
    const json = await res.json();
    return json?.results?.[0]?.nom_complet ?? null;
  } catch {
    return null;
  }
}

function Bullets({ items }: { items: string[] }) {
  const { colors, spacing, typography } = useTheme();
  return (
    <View style={{ gap: spacing.xs }}>
      {items.map((i) => (
        <View key={i} style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' }}>
          <Icon name="checkmark-circle" size={16} color={colors.success} />
          <Text style={[typography.body, { color: colors.text, flex: 1 }]}>{i}</Text>
        </View>
      ))}
    </View>
  );
}

export default function Capabilities() {
  const { colors, spacing, radius, typography } = useTheme();
  const router = useRouter();
  const qc = useQueryClient();
  const myId = useAuthStore((s) => s.session?.user.id);
  const level = useAuthStore((s) => s.profile?.verification_level ?? 'none');
  const pending = usePendingQuotesCount();
  const { data: accounts } = useSocialAccounts(myId);

  const { data: requests } = useQuery({
    queryKey: ['my-verifications', myId],
    enabled: !!myId,
    queryFn: async () => {
      const { data } = await supabase.from('verification_requests').select('*').eq('profile_id', myId as string).order('created_at', { ascending: false });
      return (data ?? []) as unknown as VerificationRequest[];
    },
  });
  const latest = (kind: 'pro' | 'super_creator') => requests?.find((r) => r.kind === kind);

  const [form, setForm] = useState<'super_creator' | 'pro' | null>(null);
  const [notes, setNotes] = useState('');
  const [siret, setSiret] = useState('');
  const [company, setCompany] = useState('');
  const [insurance, setInsurance] = useState(false);
  const [doc, setDoc] = useState<{ path: string; name: string } | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const checkSiret = async (v: string) => {
    setSiret(v.replace(/\D/g, '').slice(0, 14));
    if (v.replace(/\D/g, '').length === 14 && luhn(v.replace(/\D/g, ''))) {
      const name = await lookupCompany(v.replace(/\D/g, ''));
      if (name) setCompany(name);
    }
  };

  const submit = async () => {
    if (!myId || !form) return;
    setError(null);
    if (form === 'pro' && !luhn(siret)) return setError('Numéro SIRET invalide (14 chiffres).');
    if (form === 'super_creator' && (accounts?.length ?? 0) === 0) return setError('Ajoute d’abord au moins un compte réseau social.');
    setSending(true);
    const { error: e } = await supabase.from('verification_requests').insert({
      profile_id: myId,
      kind: form,
      siret: form === 'pro' ? siret : null,
      company_name: form === 'pro' ? company.trim() || null : null,
      document_path: doc?.path ?? null,
      notes: notes.trim() || null,
    });
    if (!e && form === 'pro' && insurance) await supabase.from('professional_profiles').update({ insurance_declared: true }).eq('profile_id', myId);
    setSending(false);
    if (e) return setError(e.message);
    setForm(null);
    setNotes('');
    qc.invalidateQueries({ queryKey: ['my-verifications'] });
  };

  const statusBadge = (kind: 'pro' | 'super_creator') => {
    const r = latest(kind);
    if (!r) return null;
    return <Badge label={r.status === 'pending' ? 'Demande en cours d’examen' : r.status === 'approved' ? 'Validée ✓' : 'Refusée'} tone={r.status === 'approved' ? 'success' : r.status === 'rejected' ? 'danger' : 'warning'} />;
  };

  return (
    <Screen scroll>
      <BackBar title="Capacités & statuts" overline="Écosystème CREW" />
      <Text style={[typography.body, { color: colors.textMuted }]}>
        Les statuts CREW sont des validations de profil, pas un abonnement : ils débloquent la publication de projets rémunérés et de services.
      </Text>

      <Card style={{ gap: spacing.md }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={[typography.title, { color: colors.text }]}>Créateur</Text>
          {level === 'none' ? <Badge label="Statut actuel" tone="collab" /> : <Badge label="Inclus" tone="neutral" />}
        </View>
        <Text style={[typography.caption, { color: colors.textMuted }]}>Gratuit à vie · sans engagement</Text>
        <Bullets items={['Collaborations 100 % entraide et échange de visibilité', 'Carte des spots et messagerie sécurisée', 'Progression XP, badges et avis']} />
        <Text style={[typography.caption, { color: colors.danger }]}>Règle d'usage : pas d'annonce avec budget rémunéré.</Text>
      </Card>

      <Card style={{ gap: spacing.md }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={[typography.title, { color: colors.text }]}>Super Créateur</Text>
          {level === 'super_creator' || level === 'pro' ? <Badge label="Actif" tone="success" /> : statusBadge('super_creator')}
        </View>
        <Text style={[typography.caption, { color: colors.textMuted }]}>Validation de ton audience par l'équipe CREW</Text>
        <Bullets items={['Tout le pack Créateur', 'Badge vérifié sur ton profil', 'Publication de projets rémunérés', 'Comptes réseaux marqués « Certifié »']} />
        {level === 'none' && latest('super_creator')?.status !== 'pending' ? (
          form === 'super_creator' ? (
            <View style={{ gap: spacing.sm }}>
              <Text style={[typography.body, { color: colors.textMuted }]}>
                Nous comparons tes comptes ajoutés ({accounts?.length ?? 0}) avec les audiences réelles. Aucun mot de passe n'est demandé.
              </Text>
              <Input label="Précisions (optionnel)" multiline placeholder="Ex : 35k abonnés TikTok, 12k Instagram, drops récents…" value={notes} onChangeText={setNotes} />
              {(accounts?.length ?? 0) === 0 ? <Button label="Ajouter mes réseaux" variant="secondary" icon="link" onPress={() => router.push('/settings/social')} /> : null}
              {error ? <Text style={[typography.body, { color: colors.danger }]}>{error}</Text> : null}
              <Button label="Envoyer ma demande" icon="send" onPress={submit} loading={sending} />
            </View>
          ) : (
            <Button label="Demander la vérification Super Créateur" icon="flash" onPress={() => { setForm('super_creator'); setError(null); }} />
          )
        ) : null}
        {latest('super_creator')?.status === 'rejected' && latest('super_creator')?.reviewer_note ? (
          <Text style={[typography.caption, { color: colors.danger }]}>Motif : {latest('super_creator')?.reviewer_note}</Text>
        ) : null}
      </Card>

      <Card style={{ gap: spacing.md, borderColor: colors.primary, borderWidth: 1.5 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={[typography.title, { color: colors.text }]}>PRO indépendant</Text>
          {level === 'pro' ? <Badge label="PRO vérifié ✓" tone="success" /> : statusBadge('pro')}
        </View>
        <Text style={[typography.caption, { color: colors.textMuted }]}>Pour vidéastes, monteurs, directeurs de la photographie et créateurs indépendants</Text>
        <Bullets items={['Catalogue public de prestations avec tarifs indicatifs', 'Demandes et gestion de devis intégrées', 'Badge public « PRO vérifié » (SIRET contrôlé)', 'Publication de projets rémunérés']} />
        {level !== 'pro' && latest('pro')?.status !== 'pending' ? (
          form === 'pro' ? (
            <View style={{ gap: spacing.sm }}>
              <Input label="Numéro SIRET (14 chiffres)" keyboardType="numeric" value={siret} onChangeText={checkSiret} error={siret.length === 14 && !luhn(siret) ? 'SIRET invalide' : undefined} />
              <Input label="Nom de l'entreprise" value={company} onChangeText={setCompany} hint="Pré-rempli depuis l'annuaire des entreprises quand le SIRET est reconnu." />
              <Button
                label={doc ? `Justificatif : ${doc.name}` : 'Joindre un justificatif (Kbis, avis de situation…)'}
                icon="attach"
                variant="secondary"
                onPress={async () => {
                  if (!myId) return;
                  try {
                    const f = await pickAndUploadPrivateImage(myId, 'verification');
                    if (f) setDoc(f);
                  } catch (e) {
                    setError(e instanceof Error ? e.message : 'Envoi impossible.');
                  }
                }}
              />
              <Checkbox checked={insurance} onChange={setInsurance}>
                <Text style={[typography.body, { color: colors.text }]}>Je déclare disposer d'une assurance responsabilité civile professionnelle.</Text>
              </Checkbox>
              {error ? <Text style={[typography.body, { color: colors.danger }]}>{error}</Text> : null}
              <Button label="Demander la vérification PRO" icon="shield-checkmark" onPress={submit} loading={sending} />
            </View>
          ) : (
            <Button label="Demander la vérification PRO" icon="shield-checkmark" onPress={() => { setForm('pro'); setError(null); }} />
          )
        ) : null}
        {latest('pro')?.status === 'rejected' && latest('pro')?.reviewer_note ? <Text style={[typography.caption, { color: colors.danger }]}>Motif : {latest('pro')?.reviewer_note}</Text> : null}
      </Card>
      {error && !form ? <Text style={[typography.body, { color: colors.danger }]}>{error}</Text> : null}

      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Icon name="receipt-outline" size={24} color={colors.secondary} />
        <View style={{ flex: 1 }}>
          <Text style={[typography.bodyStrong, { color: colors.text }]}>Gestion des devis & prestations</Text>
          <Text style={[typography.caption, { color: colors.textMuted }]}>{pending > 0 ? `${pending} demande${pending > 1 ? 's' : ''} en attente` : 'Aucune demande en attente'}</Text>
        </View>
        <Button label="Ouvrir" size="sm" variant="secondary" onPress={() => router.push('/quotes')} />
      </Card>
      <Text style={[typography.caption, { color: colors.textMuted, textAlign: 'center', borderRadius: radius.md }]}>
        Les vérifications sont examinées manuellement par l'équipe CREW. Le justificatif n'est visible que par toi et les modérateurs.
      </Text>
    </Screen>
  );
}
