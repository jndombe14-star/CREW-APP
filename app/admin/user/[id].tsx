import { Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AdminCard, AdminShell, Pill, ReasonAction, fmtDate, useAdminRun } from '@/components/admin/AdminShell';
import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { useAdminUserDetail } from '@/features/admin/useAdminData';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import { useTheme } from '@/theme/useTheme';

const ACTION_LABEL: Record<string, string> = {
  'user.suspend': 'Compte suspendu', 'user.reinstate': 'Compte rétabli', 'user.verification': 'Niveau de vérification modifié',
  'user.make_admin': 'Droits admin accordés', 'user.remove_admin': 'Droits admin retirés', 'content.remove': 'Contenu retiré',
};

export default function AdminUserPage() {
  const { colors, st } = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useAuthStore((s) => s.profile?.id);
  const { data, isLoading, error } = useAdminUserDetail(id);
  const { run, error: actionError } = useAdminRun();
  const keys = ['admin-user', 'admin-users', 'admin-dashboard', 'admin-audit'];

  const p = data?.profile;
  const self = me === id;
  const set = (level: 'none' | 'super_creator' | 'pro') => run(() => supabase.rpc('admin_set_verification', { p_profile: id, p_level: level }), keys);

  return (
    <AdminShell back title="Utilisateur">
      {isLoading ? <Text style={[st.type.bodyMd, { color: colors.onSurfaceVariant }]}>Chargement…</Text> : null}
      {error ? <Text style={[st.type.bodyMd, { color: colors.danger }]}>{(error as Error).message}</Text> : null}
      {actionError ? <Text style={[st.type.bodyMd, { color: colors.danger }]}>{actionError}</Text> : null}
      {p && data ? (
        <>
          <AdminCard tone={p.suspended_at ? 'danger' : undefined}>
            <View style={{ flexDirection: 'row', gap: st.space.md, alignItems: 'center' }}>
              <Avatar name={p.full_name} uri={p.avatar_url} size={64} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[st.type.headlineMd, { color: colors.onSurface }]}>{p.full_name}</Text>
                <Text style={[st.type.bodyMd, { color: colors.onSurfaceVariant }]}>@{p.username}{p.city ? ` · ${p.city}` : ''}</Text>
                <Text style={[st.type.bodySm, { color: colors.onSurfaceVariant }]}>{data.email ?? 'e-mail inconnu'}</Text>
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
              {p.is_admin ? <Pill label="ADMIN" tone="bad" /> : null}
              {p.suspended_at ? <Pill label={`SUSPENDU · ${fmtDate(p.suspended_at)}`} tone="bad" /> : <Pill label="Actif" tone="ok" />}
              {data.is_pro ? <Pill label="Profil PRO" tone="info" /> : null}
              <Pill label={p.verification_level === 'none' ? 'Non vérifié' : p.verification_level === 'pro' ? 'PRO vérifié' : 'Super Créateur'} tone={p.verification_level === 'none' ? 'neutral' : 'ok'} />
              <Pill label={`${p.xp} XP`} />
            </View>
            {p.suspended_reason ? <Text style={[st.type.bodyMd, { color: colors.danger }]}>Motif : {p.suspended_reason}</Text> : null}
            {p.bio ? <Text style={[st.type.bodyMd, { color: colors.onSurfaceVariant }]}>{p.bio}</Text> : null}
            <Text style={[st.type.labelSm, { color: colors.onSurfaceVariant, fontFamily: 'PlusJakartaSans_400Regular' }]}>Inscrit {fmtDate(p.created_at)} · dernière connexion {fmtDate(data.last_sign_in_at)}</Text>
            <View style={{ flexDirection: 'row', gap: st.space.xs, flexWrap: 'wrap' }}>
              <Button label="Voir le profil public" size="sm" variant="secondary" icon="eye-outline" onPress={() => router.push(data.is_pro ? `/pro/${id}` as never : `/collab/${id}` as never)} />
            </View>
          </AdminCard>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: st.space.xs }}>
            {Object.entries({ Réservations: data.counts.bookings, Projets: data.counts.projects, Candidatures: data.counts.applications, Messages: data.counts.messages, Spots: data.counts.spots, 'Signalé': data.counts.reports_against, 'A signalé': data.counts.reports_filed }).map(([k, v]) => (
              <View key={k} style={{ flexGrow: 1, flexBasis: 90, backgroundColor: colors.surfaceLowest, borderRadius: st.radius.xl, padding: st.space.sm, alignItems: 'center' }}>
                <Text style={[st.type.headlineSm, { color: colors.onSurface }]}>{v}</Text>
                <Text style={[st.type.labelSm, { color: colors.onSurfaceVariant }]}>{k}</Text>
              </View>
            ))}
          </View>

          <AdminCard>
            <Text style={[st.type.headlineSm, { color: colors.onSurface }]}>Actions</Text>
            {self ? <Text style={[st.type.bodySm, { color: colors.onSurfaceVariant }]}>C’est ton propre compte : suspension et droits admin sont désactivés.</Text> : null}
            <Text style={[st.type.labelSm, { color: colors.onSurfaceVariant, textTransform: 'uppercase' }]}>Niveau de vérification</Text>
            <View style={{ flexDirection: 'row', gap: st.space.xs, flexWrap: 'wrap' }}>
              {(['none', 'super_creator', 'pro'] as const).map((l) => (
                <Button key={l} size="sm" variant={p.verification_level === l ? 'dark' : 'secondary'} label={l === 'none' ? 'Aucun' : l === 'pro' ? 'PRO vérifié' : 'Super Créateur'} onPress={() => set(l)} />
              ))}
            </View>
            {!self ? (
              p.suspended_at ? (
                <Button label="Rétablir le compte" icon="checkmark" onPress={() => run(() => supabase.rpc('admin_set_suspended', { p_profile: id, p_suspended: false, p_reason: null }), keys)} />
              ) : (
                <ReasonAction label="Suspendre le compte" confirmLabel="Suspendre" placeholder="Motif de suspension (envoyé à l’utilisateur)"
                  onSubmit={(reason) => run(() => supabase.rpc('admin_set_suspended', { p_profile: id, p_suspended: true, p_reason: reason }), keys)} />
              )
            ) : null}
            {!self ? (
              <Button label={p.is_admin ? 'Retirer les droits admin' : 'Nommer administrateur'} size="sm" variant="ghost"
                onPress={() => run(() => supabase.rpc('admin_set_admin', { p_profile: id, p_value: !p.is_admin }), keys)} />
            ) : null}
          </AdminCard>

          <AdminCard>
            <Text style={[st.type.headlineSm, { color: colors.onSurface }]}>Signalements reçus</Text>
            {data.reports.length === 0 ? <Text style={[st.type.bodyMd, { color: colors.onSurfaceVariant }]}>Aucun.</Text> : null}
            {data.reports.map((r) => (
              <View key={r.id} style={{ flexDirection: 'row', gap: st.space.xs, alignItems: 'center' }}>
                <Pill label={r.ref} />
                <Text style={[st.type.bodyMd, { color: colors.onSurface, flex: 1 }]} numberOfLines={1}>{r.reason}</Text>
                <Pill label={r.status} tone={r.status === 'resolved' ? 'ok' : r.status === 'dismissed' ? 'neutral' : 'warn'} />
              </View>
            ))}
          </AdminCard>

          <AdminCard>
            <Text style={[st.type.headlineSm, { color: colors.onSurface }]}>Historique de modération</Text>
            {data.history.length === 0 ? <Text style={[st.type.bodyMd, { color: colors.onSurfaceVariant }]}>Aucune action enregistrée.</Text> : null}
            {data.history.map((h, i) => (
              <View key={i} style={{ gap: 1 }}>
                <Text style={[st.type.bodyMd, { color: colors.onSurface }]}>{ACTION_LABEL[h.action] ?? h.action}{typeof h.details?.reason === 'string' ? ` — ${h.details.reason}` : ''}</Text>
                <Text style={[st.type.labelSm, { color: colors.onSurfaceVariant, fontFamily: 'PlusJakartaSans_400Regular' }]}>{fmtDate(h.created_at)} · par @{h.admin ?? '?'}</Text>
              </View>
            ))}
          </AdminCard>
        </>
      ) : null}
    </AdminShell>
  );
}
