import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AdminCard, AdminShell } from '@/components/admin/AdminShell';
import { MIcon } from '@/components/MIcon';
import { useAdminDashboard } from '@/features/admin/useAdminData';
import { useTheme } from '@/theme/useTheme';

function Kpi({ label, value, hint, icon }: { label: string; value: number | string; hint?: string; icon: string }) {
  const { colors, st, shadows } = useTheme();
  return (
    <View style={[{ flexGrow: 1, flexBasis: 150, backgroundColor: colors.surfaceLowest, borderRadius: st.radius.xl, padding: st.space.sm, gap: 2 }, shadows.card]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <MIcon name={icon} size={16} color={colors.tertiary} />
        <Text style={[st.type.labelSm, { color: colors.onSurfaceVariant, textTransform: 'uppercase' }]}>{label}</Text>
      </View>
      <Text style={[st.type.headlineMd, { color: colors.onSurface }]}>{value}</Text>
      {hint ? <Text style={[st.type.bodySm, { color: colors.onSurfaceVariant }]}>{hint}</Text> : null}
    </View>
  );
}

export default function AdminDashboard() {
  const { colors, st } = useTheme();
  const router = useRouter();
  const { data: d, isLoading, error } = useAdminDashboard();
  const todoTotal = d ? d.todo.verifications + d.todo.reports + d.todo.challenges : 0;
  const max = Math.max(1, ...(d?.signups.map((s) => s.n) ?? [1]));

  return (
    <AdminShell>
      {isLoading ? <ActivityIndicator color={colors.primary} /> : null}
      {error ? <Text style={[st.type.bodyMd, { color: colors.danger }]}>Impossible de charger le tableau de bord : {(error as Error).message}. La migration 0035 est-elle appliquée ?</Text> : null}
      {d ? (
        <>
          <Pressable onPress={() => router.push('/admin/queue' as never)}>
            <AdminCard tone={todoTotal > 0 ? 'danger' : undefined}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: st.space.sm }}>
                <MIcon name={todoTotal > 0 ? 'priority_high' : 'check_circle'} size={26} color={todoTotal > 0 ? colors.danger : colors.tertiary} />
                <View style={{ flex: 1 }}>
                  <Text style={[st.type.headlineSm, { color: colors.onSurface }]}>{todoTotal > 0 ? `${todoTotal} élément${todoTotal > 1 ? 's' : ''} à traiter` : 'Tout est à jour'}</Text>
                  <Text style={[st.type.bodySm, { color: colors.onSurfaceVariant }]}>
                    {d.todo.verifications} vérification{d.todo.verifications > 1 ? 's' : ''} · {d.todo.reports} signalement{d.todo.reports > 1 ? 's' : ''} · {d.todo.challenges} défi{d.todo.challenges > 1 ? 's' : ''} soumis
                  </Text>
                </View>
                <MIcon name="chevron_right" size={22} color={colors.onSurfaceVariant} />
              </View>
            </AdminCard>
          </Pressable>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: st.space.sm }}>
            <Kpi icon="group" label="Utilisateurs" value={d.users} hint={`+${d.new_7d} cette semaine · +${d.new_30d} en 30 j`} />
            <Kpi icon="work" label="Profils PRO" value={d.pros} hint={`${d.verified_pros} vérifié${d.verified_pros > 1 ? 's' : ''}`} />
            <Kpi icon="videocam" label="Créateurs" value={d.creators} />
            <Kpi icon="sensors" label="En ligne (15 min)" value={d.live_positions} hint="positions partagées" />
            <Kpi icon="event" label="Réservations" value={d.bookings} hint={`${d.bookings_7d} cette semaine`} />
            <Kpi icon="request_quote" label="Devis" value={d.quotes} />
            <Kpi icon="movie_filter" label="Projets" value={d.projects} hint={`${d.projects_open} ouvert${d.projects_open > 1 ? 's' : ''}`} />
            <Kpi icon="place" label="Spots" value={d.spots} />
            <Kpi icon="chat" label="Messages (7 j)" value={d.messages_7d} />
            <Kpi icon="block" label="Suspendus" value={d.suspended} />
          </View>

          <AdminCard>
            <Text style={[st.type.headlineSm, { color: colors.onSurface }]}>Inscriptions · 14 derniers jours</Text>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4, height: 110 }}>
              {d.signups.map((s) => (
                <View key={s.day} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%', gap: 3 }}>
                  <Text style={[st.type.labelSm, { color: colors.onSurfaceVariant, fontSize: 9 }]}>{s.n || ''}</Text>
                  <View style={{ width: '100%', height: Math.max(3, (s.n / max) * 80), backgroundColor: s.n ? colors.primary : colors.surfaceHigh, borderRadius: 4 }} />
                </View>
              ))}
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={[st.type.labelSm, { color: colors.onSurfaceVariant }]}>{d.signups[0]?.day.slice(5)}</Text>
              <Text style={[st.type.labelSm, { color: colors.onSurfaceVariant }]}>{d.signups[d.signups.length - 1]?.day.slice(5)}</Text>
            </View>
          </AdminCard>

          {d.cities.length > 0 ? (
            <AdminCard>
              <Text style={[st.type.headlineSm, { color: colors.onSurface }]}>Villes les plus actives</Text>
              {d.cities.map((c) => (
                <View key={c.city} style={{ gap: 3 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={[st.type.bodyMd, { color: colors.onSurface }]}>{c.city}</Text>
                    <Text style={[st.type.labelMd, { color: colors.onSurfaceVariant }]}>{c.n}</Text>
                  </View>
                  <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.surfaceHigh }}>
                    <View style={{ height: 6, borderRadius: 3, width: `${(c.n / d.cities[0].n) * 100}%`, backgroundColor: colors.tertiary }} />
                  </View>
                </View>
              ))}
            </AdminCard>
          ) : null}
        </>
      ) : null}
    </AdminShell>
  );
}
