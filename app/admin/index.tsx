import { useState } from 'react';
import { ActivityIndicator, Linking, Pressable, Text, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { Input } from '@/components/Input';
import { Screen } from '@/components/Screen';
import { SectionHeader } from '@/components/SectionHeader';
import { SegmentedControl } from '@/components/SegmentedControl';
import { useAllReports, usePendingVerifications, usePlatformStats, useSubmittedChallengeEntries } from '@/features/admin/useAdminData';
import { signedUrl } from '@/lib/storage';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import { useTheme } from '@/theme/useTheme';

function StatTile({ label, value }: { label: string; value: number }) {
  const { colors, spacing, radius, typography } = useTheme();
  return (
    <View style={{ flex: 1, minWidth: 100, backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: spacing.md, gap: 2 }}>
      <Text style={[typography.title, { color: colors.text }]}>{value}</Text>
      <Text style={[typography.caption, { color: colors.textMuted }]}>{label}</Text>
    </View>
  );
}

export default function AdminScreen() {
  const { colors, spacing, typography } = useTheme();
  const qc = useQueryClient();
  const profile = useAuthStore((s) => s.profile);
  const { data: stats, isLoading: statsLoading } = usePlatformStats();
  const { data: reports } = useAllReports();
  const { data: verifications } = usePendingVerifications();
  const { data: entries } = useSubmittedChallengeEntries();
  const [tab, setTab] = useState<'verifications' | 'reports' | 'challenges'>('verifications');
  const [note, setNote] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  if (!profile?.is_admin) {
    return (
      <Screen>
        <EmptyState icon="🔒" title="Accès refusé" description="Cette section est réservée aux administrateurs." />
      </Screen>
    );
  }

  const run = async (fn: () => PromiseLike<{ error: { message: string } | null }>, keys: string[]) => {
    setError(null);
    const { error: e } = await fn();
    if (e) return setError(e.message);
    keys.forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
  };

  return (
    <Screen scroll>
      {statsLoading ? (
        <ActivityIndicator color={colors.primary} />
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          <StatTile label="Utilisateurs" value={stats?.profiles ?? 0} />
          <StatTile label="Profils PRO" value={stats?.proProfiles ?? 0} />
          <StatTile label="Profils Créateur" value={stats?.creatorProfiles ?? 0} />
          <StatTile label="Réservations" value={stats?.bookings ?? 0} />
          <StatTile label="Projets" value={stats?.collaborations ?? 0} />
          <StatTile label="Signalements" value={stats?.reports ?? 0} />
        </View>
      )}

      <SegmentedControl
        options={[
          { key: 'verifications', label: `Vérifs (${verifications?.length ?? 0})` },
          { key: 'reports', label: `Signal. (${reports?.filter((r) => r.status === 'pending' || r.status === 'reviewing').length ?? 0})` },
          { key: 'challenges', label: `Défis (${entries?.length ?? 0})` },
        ]}
        value={tab}
        onChange={setTab}
      />
      {error ? <Text style={[typography.body, { color: colors.danger }]}>{error}</Text> : null}

      {tab === 'verifications' ? (
        <View style={{ gap: spacing.md }}>
          <SectionHeader title="Demandes de vérification" />
          {(verifications ?? []).length === 0 ? <Text style={[typography.body, { color: colors.textMuted }]}>Aucune demande en attente.</Text> : null}
          {verifications?.map((v) => (
            <Card key={v.id} style={{ gap: spacing.sm }}>
              <View style={{ flexDirection: 'row', gap: spacing.xs }}>
                <Badge label={v.kind === 'pro' ? 'PRO' : 'Super Créateur'} tone={v.kind === 'pro' ? 'info' : 'collab'} />
              </View>
              <Text style={[typography.bodyStrong, { color: colors.text }]}>{v.profiles?.full_name} · @{v.profiles?.username}</Text>
              {v.siret ? <Text style={[typography.body, { color: colors.textMuted }]}>SIRET {v.siret}{v.company_name ? ` · ${v.company_name}` : ''}</Text> : null}
              {v.notes ? <Text style={[typography.body, { color: colors.textMuted }]}>{v.notes}</Text> : null}
              {v.kind === 'super_creator' ? (
                v.accounts.length === 0 ? (
                  <Text style={[typography.caption, { color: colors.danger }]}>Aucun compte réseau lié.</Text>
                ) : (
                  <View style={{ gap: 4 }}>
                    <Text style={[typography.micro, { color: colors.textMuted }]}>COMPTES LIÉS (DÉCLARATIFS)</Text>
                    {v.accounts.map((a) => (
                      <Pressable key={a.id} disabled={!a.url} onPress={() => a.url && Linking.openURL(a.url)}>
                        <Text style={[typography.body, { color: colors.text }]}>
                          {a.platform} · {a.handle ?? a.url ?? '—'}{a.followers != null ? ` · ${a.followers.toLocaleString('fr-FR')} abonnés` : ''}{a.show_public ? '' : ' · masqué'}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                )
              ) : null}
              {v.document_path ? (
                <Button label="Voir le justificatif" size="sm" variant="secondary" icon="document-attach-outline" onPress={async () => { const u = await signedUrl(v.document_path as string); if (u) Linking.openURL(u); }} />
              ) : null}
              <Input placeholder="Note (visible par le demandeur)" value={note[v.id] ?? ''} onChangeText={(t) => setNote((n) => ({ ...n, [v.id]: t }))} />
              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                <View style={{ flex: 1 }}><Button label="Approuver" icon="checkmark" onPress={() => run(() => supabase.rpc('review_verification', { p_id: v.id, p_approve: true, p_note: note[v.id] || null }), ['admin-verifications'])} /></View>
                <View style={{ flex: 1 }}><Button label="Refuser" variant="danger" onPress={() => run(() => supabase.rpc('review_verification', { p_id: v.id, p_approve: false, p_note: note[v.id] || null }), ['admin-verifications'])} /></View>
              </View>
            </Card>
          ))}
        </View>
      ) : null}

      {tab === 'reports' ? (
        <View style={{ gap: spacing.md }}>
          <SectionHeader title="Signalements" />
          {(reports ?? []).length === 0 ? <Text style={[typography.body, { color: colors.textMuted }]}>Aucun signalement.</Text> : null}
          {reports?.map((r) => (
            <Card key={r.id} style={{ gap: spacing.xs }}>
              <View style={{ flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap' }}>
                <Badge label={r.ref_code ?? 'CRW'} tone="neutral" />
                <Badge label={r.status === 'pending' ? 'À traiter' : r.status === 'reviewing' ? 'En cours' : r.status === 'resolved' ? 'Résolu' : 'Classé'} tone={r.status === 'resolved' ? 'success' : r.status === 'dismissed' ? 'neutral' : 'warning'} />
              </View>
              <Text style={[typography.body, { color: colors.text }]}>{r.reporter?.full_name ?? '?'} a signalé {r.reported?.full_name ?? '?'}</Text>
              <Text style={[typography.labelLg, { color: colors.danger }]}>{r.reason}</Text>
              {r.details ? <Text style={[typography.caption, { color: colors.textMuted }]}>{r.details}</Text> : null}
              {(r.evidence_paths ?? []).map((path, i) => (
                <Button key={path} label={`Preuve ${i + 1}`} size="sm" variant="secondary" icon="image-outline" onPress={async () => { const u = await signedUrl(path); if (u) Linking.openURL(u); }} />
              ))}
              <Text style={[typography.caption, { color: colors.textSubtle }]}>{new Date(r.created_at).toLocaleString('fr-FR')}</Text>
              {r.status === 'pending' || r.status === 'reviewing' ? (
                <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                  <View style={{ flex: 1 }}><Button label="Résolu" size="sm" onPress={() => run(() => supabase.rpc('resolve_report', { p_id: r.id, p_status: 'resolved', p_note: null }), ['admin-reports'])} /></View>
                  <View style={{ flex: 1 }}><Button label="Classer" size="sm" variant="secondary" onPress={() => run(() => supabase.rpc('resolve_report', { p_id: r.id, p_status: 'dismissed', p_note: null }), ['admin-reports'])} /></View>
                </View>
              ) : null}
            </Card>
          ))}
        </View>
      ) : null}

      {tab === 'challenges' ? (
        <View style={{ gap: spacing.md }}>
          <SectionHeader title="Défis soumis" />
          {(entries ?? []).length === 0 ? <Text style={[typography.body, { color: colors.textMuted }]}>Aucune soumission à valider.</Text> : null}
          {entries?.map((e) => (
            <Card key={e.id} style={{ gap: spacing.sm }}>
              <Text style={[typography.bodyStrong, { color: colors.text }]}>{e.challenges?.title} · +{e.challenges?.reward_xp} XP</Text>
              <Text style={[typography.body, { color: colors.textMuted }]}>{e.profiles?.full_name} · @{e.profiles?.username}</Text>
              {e.video_url ? <Button label="Voir la vidéo" size="sm" variant="secondary" icon="play" onPress={() => Linking.openURL(e.video_url as string)} /> : null}
              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                <View style={{ flex: 1 }}><Button label="Valider" onPress={() => run(() => supabase.rpc('review_challenge_entry', { p_entry: e.id, p_approve: true }), ['admin-challenge-entries'])} /></View>
                <View style={{ flex: 1 }}><Button label="Refuser" variant="danger" onPress={() => run(() => supabase.rpc('review_challenge_entry', { p_entry: e.id, p_approve: false }), ['admin-challenge-entries'])} /></View>
              </View>
            </Card>
          ))}
        </View>
      ) : null}
    </Screen>
  );
}
