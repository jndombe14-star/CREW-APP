import { useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AdminCard, AdminShell, Pill, ReasonAction, fmtDate, useAdminRun } from '@/components/admin/AdminShell';
import { Button } from '@/components/Button';
import { Input } from '@/components/Input';
import { SegmentedControl } from '@/components/SegmentedControl';
import { useAllReports, usePendingVerifications, useSubmittedChallengeEntries } from '@/features/admin/useAdminData';
import { signedUrl } from '@/lib/storage';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/theme/useTheme';

export default function AdminQueue() {
  const { colors, st } = useTheme();
  const router = useRouter();
  const { data: reports } = useAllReports();
  const { data: verifications } = usePendingVerifications();
  const { data: entries } = useSubmittedChallengeEntries();
  const [tab, setTab] = useState<'verifications' | 'reports' | 'challenges'>('reports');
  const [showClosed, setShowClosed] = useState(false);
  const [note, setNote] = useState<Record<string, string>>({});
  const { run, error } = useAdminRun();

  const open = reports?.filter((r) => r.status === 'pending' || r.status === 'reviewing') ?? [];
  const shown = showClosed ? reports ?? [] : open;
  const statusLabel = (s: string) => (s === 'pending' ? 'À traiter' : s === 'reviewing' ? 'En cours' : s === 'resolved' ? 'Résolu' : 'Classé');

  return (
    <AdminShell>
      <SegmentedControl
        options={[
          { key: 'reports', label: `Signal. (${open.length})` },
          { key: 'verifications', label: `Vérifs (${verifications?.length ?? 0})` },
          { key: 'challenges', label: `Défis (${entries?.length ?? 0})` },
        ]}
        value={tab}
        onChange={setTab}
      />
      {error ? <Text style={[st.type.bodyMd, { color: colors.danger }]}>{error}</Text> : null}

      {tab === 'verifications' ? (
        <View style={{ gap: st.space.md }}>
          {(verifications ?? []).length === 0 ? <Text style={[st.type.bodyMd, { color: colors.onSurfaceVariant }]}>Aucune demande en attente.</Text> : null}
          {verifications?.map((v) => (
            <AdminCard key={v.id}>
              <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                <Pill label={v.kind === 'pro' ? 'PRO' : 'Super Créateur'} tone={v.kind === 'pro' ? 'info' : 'ok'} />
                <Text style={[st.type.labelSm, { color: colors.onSurfaceVariant }]}>{fmtDate(v.created_at)}</Text>
              </View>
              <Pressable onPress={() => router.push(`/admin/user/${v.profile_id}` as never)}>
                <Text style={[st.type.headlineSm, { color: colors.onSurface }]}>{v.profiles?.full_name} · @{v.profiles?.username}</Text>
              </Pressable>
              {v.siret ? (
                <View style={{ gap: 4 }}>
                  <Text style={[st.type.bodyMd, { color: colors.onSurfaceVariant }]}>SIRET {v.siret}{v.company_name ? ` · ${v.company_name}` : ''}</Text>
                  <Button label="Vérifier sur l'annuaire officiel" size="sm" variant="secondary" icon="open-outline" onPress={() => Linking.openURL(`https://annuaire-entreprises.data.gouv.fr/rechercher?terme=${v.siret}`)} />
                </View>
              ) : null}
              {v.notes ? <Text style={[st.type.bodyMd, { color: colors.onSurfaceVariant }]}>{v.notes}</Text> : null}
              {v.kind === 'super_creator' ? (
                v.accounts.length === 0 ? (
                  <Text style={[st.type.bodySm, { color: colors.danger }]}>Aucun compte réseau lié.</Text>
                ) : (
                  <View style={{ gap: 4 }}>
                    <Text style={[st.type.labelSm, { color: colors.onSurfaceVariant }]}>COMPTES LIÉS (DÉCLARATIFS)</Text>
                    {v.accounts.map((a) => (
                      <Pressable key={a.id} disabled={!a.url} onPress={() => a.url && Linking.openURL(a.url)}>
                        <Text style={[st.type.bodyMd, { color: colors.onSurface }]}>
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
              <View style={{ flexDirection: 'row', gap: st.space.sm }}>
                <View style={{ flex: 1 }}><Button label="Approuver" icon="checkmark" onPress={() => run(() => supabase.rpc('review_verification', { p_id: v.id, p_approve: true, p_note: note[v.id] || null }), ['admin-verifications', 'admin-dashboard'])} /></View>
                <View style={{ flex: 1 }}><Button label="Refuser" variant="danger" onPress={() => run(() => supabase.rpc('review_verification', { p_id: v.id, p_approve: false, p_note: note[v.id] || null }), ['admin-verifications', 'admin-dashboard'])} /></View>
              </View>
            </AdminCard>
          ))}
        </View>
      ) : null}

      {tab === 'reports' ? (
        <View style={{ gap: st.space.md }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={[st.type.bodyMd, { color: colors.onSurfaceVariant }]}>{open.length} à traiter · {reports?.length ?? 0} au total</Text>
            <Button label={showClosed ? 'Masquer les clos' : 'Voir les clos'} size="sm" variant="ghost" onPress={() => setShowClosed((v) => !v)} />
          </View>
          {shown.length === 0 ? <Text style={[st.type.bodyMd, { color: colors.onSurfaceVariant }]}>Aucun signalement.</Text> : null}
          {shown.map((r) => (
            <AdminCard key={r.id}>
              <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                <Pill label={r.ref_code ?? 'CRW'} />
                <Pill label={statusLabel(r.status)} tone={r.status === 'resolved' ? 'ok' : r.status === 'dismissed' ? 'neutral' : 'warn'} />
                <Text style={[st.type.labelSm, { color: colors.onSurfaceVariant }]}>{fmtDate(r.created_at)}</Text>
              </View>
              <Text style={[st.type.bodyMd, { color: colors.onSurface }]}>
                {r.reporter?.full_name ?? '?'} a signalé{' '}
                <Text style={{ fontFamily: 'PlusJakartaSans_700Bold' }} onPress={() => router.push(`/admin/user/${r.reported_profile_id}` as never)}>{r.reported?.full_name ?? '?'}</Text>
              </Text>
              <Text style={[st.type.labelLg, { color: colors.danger }]}>{r.reason}</Text>
              {r.details ? <Text style={[st.type.bodyMd, { color: colors.onSurfaceVariant }]}>{r.details}</Text> : null}
              {r.resolution_note ? <Text style={[st.type.bodySm, { color: colors.tertiary }]}>Note : {r.resolution_note}</Text> : null}
              {(r.evidence_paths ?? []).map((path, i) => (
                <Button key={path} label={`Preuve ${i + 1}`} size="sm" variant="secondary" icon="image-outline" onPress={async () => { const u = await signedUrl(path); if (u) Linking.openURL(u); }} />
              ))}
              <View style={{ flexDirection: 'row', gap: st.space.xs, flexWrap: 'wrap' }}>
                <Button label="Voir le compte" size="sm" variant="ghost" icon="person-outline" onPress={() => router.push(`/admin/user/${r.reported_profile_id}` as never)} />
                {r.status === 'pending' ? <Button label="Prendre en charge" size="sm" variant="secondary" onPress={() => run(() => supabase.rpc('resolve_report', { p_id: r.id, p_status: 'reviewing', p_note: null }), ['admin-reports', 'admin-dashboard'])} /> : null}
              </View>
              {r.status === 'pending' || r.status === 'reviewing' ? (
                <View style={{ gap: st.space.xs }}>
                  <Input placeholder="Note de résolution (interne)" value={note[r.id] ?? ''} onChangeText={(t) => setNote((n) => ({ ...n, [r.id]: t }))} />
                  <View style={{ flexDirection: 'row', gap: st.space.sm }}>
                    <View style={{ flex: 1 }}><Button label="Résolu" size="sm" onPress={() => run(() => supabase.rpc('resolve_report', { p_id: r.id, p_status: 'resolved', p_note: note[r.id] || null }), ['admin-reports', 'admin-dashboard'])} /></View>
                    <View style={{ flex: 1 }}><Button label="Classer sans suite" size="sm" variant="secondary" onPress={() => run(() => supabase.rpc('resolve_report', { p_id: r.id, p_status: 'dismissed', p_note: note[r.id] || null }), ['admin-reports', 'admin-dashboard'])} /></View>
                  </View>
                  <ReasonAction label="Suspendre le compte signalé" confirmLabel="Suspendre et résoudre"
                    onSubmit={async (reason) => {
                      const ok = await run(() => supabase.rpc('admin_set_suspended', { p_profile: r.reported_profile_id, p_suspended: true, p_reason: reason }), ['admin-users', 'admin-dashboard']);
                      if (ok) await run(() => supabase.rpc('resolve_report', { p_id: r.id, p_status: 'resolved', p_note: `Compte suspendu : ${reason}` }), ['admin-reports']);
                      return ok;
                    }} />
                </View>
              ) : null}
            </AdminCard>
          ))}
        </View>
      ) : null}

      {tab === 'challenges' ? (
        <View style={{ gap: st.space.md }}>
          {(entries ?? []).length === 0 ? <Text style={[st.type.bodyMd, { color: colors.onSurfaceVariant }]}>Aucune soumission à valider.</Text> : null}
          {entries?.map((e) => (
            <AdminCard key={e.id}>
              <Text style={[st.type.headlineSm, { color: colors.onSurface }]}>{e.challenges?.title} · +{e.challenges?.reward_xp} XP</Text>
              <Text style={[st.type.bodyMd, { color: colors.onSurfaceVariant }]}>{e.profiles?.full_name} · @{e.profiles?.username}</Text>
              {e.video_url ? <Button label="Voir la vidéo" size="sm" variant="secondary" icon="play" onPress={() => Linking.openURL(e.video_url as string)} /> : null}
              <View style={{ flexDirection: 'row', gap: st.space.sm }}>
                <View style={{ flex: 1 }}><Button label="Valider" onPress={() => run(() => supabase.rpc('review_challenge_entry', { p_entry: e.id, p_approve: true }), ['admin-challenge-entries', 'admin-dashboard'])} /></View>
                <View style={{ flex: 1 }}><Button label="Refuser" variant="danger" onPress={() => run(() => supabase.rpc('review_challenge_entry', { p_entry: e.id, p_approve: false }), ['admin-challenge-entries', 'admin-dashboard'])} /></View>
              </View>
            </AdminCard>
          ))}
        </View>
      ) : null}
    </AdminShell>
  );
}
