import { ActivityIndicator, Text, View } from 'react-native';
import { AdminCard, AdminShell, Pill, fmtDate } from '@/components/admin/AdminShell';
import { useAuditLog } from '@/features/admin/useAdminData';
import { useTheme } from '@/theme/useTheme';

const LABEL: Record<string, string> = {
  'user.suspend': 'Suspension', 'user.reinstate': 'Rétablissement', 'user.verification': 'Vérification', 'user.make_admin': 'Admin +', 'user.remove_admin': 'Admin −',
  'content.remove': 'Retrait de contenu', broadcast: 'Annonce', 'reports.update': 'Signalement', 'verification_requests.update': 'Demande de vérification',
  'challenge_entries.update': 'Défi (validation)', 'challenges.insert': 'Défi créé', 'challenges.update': 'Défi modifié', 'challenges.delete': 'Défi supprimé',
  'academy_guides.insert': 'Guide créé', 'academy_guides.update': 'Guide modifié', 'academy_guides.delete': 'Guide supprimé',
  'featured_formats.insert': 'Format créé', 'featured_formats.update': 'Format modifié', 'featured_formats.delete': 'Format supprimé',
};

export default function AdminAudit() {
  const { colors, st } = useTheme();
  const { data, isLoading, error } = useAuditLog();
  return (
    <AdminShell>
      <Text style={[st.type.bodyMd, { color: colors.onSurfaceVariant }]}>Chaque action d’administration est enregistrée de façon permanente (qui, quoi, quand). 100 dernières entrées.</Text>
      {isLoading ? <ActivityIndicator color={colors.primary} /> : null}
      {error ? <Text style={[st.type.bodyMd, { color: colors.danger }]}>{(error as Error).message}</Text> : null}
      {data?.length === 0 ? <Text style={[st.type.bodyMd, { color: colors.onSurfaceVariant }]}>Aucune action enregistrée.</Text> : null}
      <AdminCard>
        {data?.map((r, i) => {
          const d = r.details ?? {};
          const extra = [d.reason, d.status, d.label, d.title, d.level, d.recipients != null ? `${d.recipients} destinataires` : null].filter(Boolean).join(' · ');
          return (
            <View key={r.id} style={{ gap: 3, paddingVertical: st.space.xs, borderTopWidth: i ? 1 : 0, borderTopColor: colors.outlineVariant }}>
              <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                <Pill label={LABEL[r.action] ?? r.action} tone={r.action.startsWith('user.suspend') || r.action === 'content.remove' ? 'bad' : 'info'} />
                <Text style={[st.type.labelSm, { color: colors.onSurfaceVariant, fontFamily: 'PlusJakartaSans_400Regular' }]}>{fmtDate(r.created_at)} · @{r.profiles?.username ?? 'système'}</Text>
              </View>
              {extra ? <Text style={[st.type.bodyMd, { color: colors.onSurface }]} numberOfLines={3}>{String(extra)}</Text> : null}
            </View>
          );
        })}
      </AdminCard>
    </AdminShell>
  );
}
