import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { BackBar } from '@/components/BackBar';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Checkbox } from '@/components/Checkbox';
import { Icon } from '@/components/Icon';
import { Input } from '@/components/Input';
import { OptionCard } from '@/components/OptionCard';
import { Screen } from '@/components/Screen';
import { pickAndUploadPrivateImage } from '@/lib/storage';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import { useTheme } from '@/theme/useTheme';
import { safeBack } from '@/lib/nav';

const CATEGORIES = [
  { key: 'unpaid_work', title: "Non-respect de l'entraide / travail dissimulé", description: 'Demande de travail gratuit non consenti ou fausse promesse de rémunération.' },
  { key: 'harassment', title: 'Comportement déplacé ou harcèlement', description: 'Propos inappropriés en messagerie ou sur le lieu de tournage.' },
  { key: 'no_show', title: 'No-show / absence injustifiée', description: 'Désistement à la dernière minute sans prévenir le groupe.' },
  { key: 'impersonation', title: 'Usurpation d’identité ou faux portfolio', description: 'Vidéos volées d’autres créateurs ou crédits falsifiés.' },
  { key: 'illegal', title: 'Contenu inapproprié ou illégal', description: 'Violation des lois en vigueur ou de la charte de sécurité CREW.' },
] as const;

export default function ReportProfile() {
  const { colors, spacing, typography } = useTheme();
  const router = useRouter();
  const { id, projectId } = useLocalSearchParams<{ id: string; projectId?: string }>();
  const myId = useAuthStore((s) => s.session?.user.id);

  const { data: target } = useQuery({
    queryKey: ['report-target', id],
    enabled: !!id,
    queryFn: async () => {
      const { data } = await supabase.from('profiles').select('id, full_name, username').eq('id', id as string).maybeSingle();
      return data as { id: string; full_name: string; username: string } | null;
    },
  });
  const { data: project } = useQuery({
    queryKey: ['report-project', projectId],
    enabled: !!projectId,
    queryFn: async () => {
      const { data } = await supabase.from('collaborations').select('id, title').eq('id', projectId as string).maybeSingle();
      return data as { id: string; title: string } | null;
    },
  });

  const [category, setCategory] = useState<(typeof CATEGORIES)[number]['key'] | null>(null);
  const [details, setDetails] = useState('');
  const [evidence, setEvidence] = useState<{ path: string; name: string }[]>([]);
  const [block, setBlock] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const addEvidence = async () => {
    if (!myId || evidence.length >= 3) return;
    try {
      const file = await pickAndUploadPrivateImage(myId, 'reports');
      if (file) setEvidence((prev) => [...prev, file]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Impossible d'ajouter la preuve.");
    }
  };

  const submit = async () => {
    if (!category || !myId || !id) return setError('Choisis un motif.');
    setSending(true);
    setError(null);
    const label = CATEGORIES.find((c) => c.key === category)?.title ?? category;
    const { data, error: e } = await supabase
      .from('reports')
      .insert({
        reporter_id: myId,
        reported_profile_id: id,
        reason: label,
        category,
        details: details.trim() || null,
        collaboration_id: projectId ?? null,
        evidence_paths: evidence.map((x) => x.path),
      })
      .select('ref_code')
      .single();
    if (e) {
      setSending(false);
      return setError(e.message);
    }
    if (block) await supabase.from('user_blocks').insert({ blocker_id: myId, blocked_id: id });
    setSending(false);
    setDone((data as { ref_code: string }).ref_code);
  };

  if (done) {
    return (
      <Screen scroll>
        <BackBar title="Signalement" overline="Modération" />
        <View style={{ alignItems: 'center', gap: spacing.md, paddingTop: spacing.xl }}>
          <Icon name="shield-checkmark" size={56} color={colors.success} />
          <Text style={[typography.headline, { color: colors.text, textAlign: 'center' }]}>Signalement envoyé</Text>
          <Text style={[typography.body, { color: colors.textMuted, textAlign: 'center' }]}>
            Merci. Notre équipe de modération va examiner ta demande. Référence : {done}. La personne signalée n'est jamais informée de qui l'a faite.
          </Text>
          <Button label="Retour" onPress={() => safeBack(router)} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen scroll>
      <BackBar title="Signaler" overline="Modération" />

      <Card style={{ gap: spacing.xs }}>
        <Text style={[typography.micro, { color: colors.primary }]}>● SIGNALEMENT EN COURS</Text>
        <Text style={[typography.subtitle, { color: colors.text }]}>@{target?.username ?? '…'}</Text>
        {project ? <Text style={[typography.caption, { color: colors.textMuted }]}>Projet : {project.title}</Text> : null}
      </Card>

      <View style={{ gap: spacing.sm }}>
        <Text style={[typography.subtitle, { color: colors.text }]}>1. Motif principal</Text>
        {CATEGORIES.map((c) => (
          <OptionCard key={c.key} title={c.title} description={c.description} selected={category === c.key} onPress={() => setCategory(c.key)} />
        ))}
      </View>

      <View style={{ gap: spacing.sm }}>
        <Text style={[typography.subtitle, { color: colors.text }]}>2. Précisions & preuves</Text>
        <Input
          label={`Description chronologique (${details.length}/600)`}
          multiline
          placeholder="Décris ce qui s'est passé en quelques lignes. Sois le plus factuel possible."
          value={details}
          onChangeText={(v) => setDetails(v.slice(0, 600))}
        />
        {evidence.map((f) => (
          <Card key={f.path} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md }}>
            <Icon name="image-outline" size={20} color={colors.secondary} />
            <Text style={[typography.body, { color: colors.text, flex: 1 }]} numberOfLines={1}>{f.name}</Text>
            <Pressable onPress={() => setEvidence((prev) => prev.filter((x) => x.path !== f.path))} hitSlop={8}>
              <Icon name="close" size={18} color={colors.textMuted} />
            </Pressable>
          </Card>
        ))}
        <Button label={`Joindre des captures (${evidence.length}/3)`} icon="attach" variant="secondary" disabled={evidence.length >= 3} onPress={addEvidence} />
      </View>

      <View style={{ gap: spacing.sm }}>
        <Text style={[typography.subtitle, { color: colors.text }]}>3. Protection immédiate</Text>
        <Card>
          <Checkbox checked={block} onChange={setBlock}>
            <Text style={[typography.bodyStrong, { color: colors.text }]}>Bloquer immédiatement ce créateur</Text>
            <Text style={[typography.caption, { color: colors.textMuted }]}>
              Il ne pourra plus voir ton profil ni tes besoins et spots, ni t'envoyer de messages.
            </Text>
          </Checkbox>
        </Card>
      </View>

      <Card style={{ flexDirection: 'row', gap: spacing.md, backgroundColor: colors.secondarySoft, borderColor: colors.secondarySoft }}>
        <Icon name="lock-closed" size={20} color={colors.secondary} />
        <Text style={[typography.body, { color: colors.text, flex: 1 }]}>Procédure confidentielle : l'utilisateur signalé n'est jamais informé de l'auteur du signalement.</Text>
      </Card>

      {error ? <Text style={[typography.body, { color: colors.danger }]}>{error}</Text> : null}
      <Button label="Envoyer le signalement à l'équipe CREW" icon="shield-checkmark" onPress={submit} loading={sending} disabled={!category} />
      <Button label="Annuler" variant="secondary" onPress={() => safeBack(router)} />
    </Screen>
  );
}
