import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AdminCard, AdminShell, Pill, fmtDate } from '@/components/admin/AdminShell';
import { Avatar } from '@/components/Avatar';
import { Chip } from '@/components/Chip';
import { Input } from '@/components/Input';
import { useAdminUsers } from '@/features/admin/useAdminData';
import { useTheme } from '@/theme/useTheme';

const FILTERS = [
  { key: 'all', label: 'Tous' },
  { key: 'pro', label: 'PRO' },
  { key: 'verified', label: 'Vérifiés' },
  { key: 'reported', label: 'Signalés' },
  { key: 'suspended', label: 'Suspendus' },
  { key: 'admin', label: 'Admins' },
];

export default function AdminUsers() {
  const { colors, st } = useTheme();
  const router = useRouter();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all');
  const { data, isLoading, error } = useAdminUsers(q.trim(), filter);

  return (
    <AdminShell>
      <Input icon="search" placeholder="Nom, @pseudo, e-mail ou ville" value={q} onChangeText={setQ} autoCapitalize="none" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: st.space.xs }}>
        {FILTERS.map((f) => <Chip key={f.key} label={f.label} selected={filter === f.key} onPress={() => setFilter(f.key)} />)}
      </View>
      {isLoading ? <ActivityIndicator color={colors.primary} /> : null}
      {error ? <Text style={[st.type.bodyMd, { color: colors.danger }]}>{(error as Error).message}</Text> : null}
      <Text style={[st.type.labelMd, { color: colors.onSurfaceVariant }]}>{data?.length ?? 0} résultat{(data?.length ?? 0) > 1 ? 's' : ''}</Text>
      {data?.map((u) => (
        <Pressable key={u.id} onPress={() => router.push(`/admin/user/${u.id}` as never)}>
          <AdminCard tone={u.suspended_at ? 'danger' : undefined}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: st.space.sm }}>
              <Avatar name={u.full_name} uri={u.avatar_url} size={44} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[st.type.labelLg, { color: colors.onSurface, fontFamily: 'PlusJakartaSans_700Bold' }]} numberOfLines={1}>{u.full_name} <Text style={{ color: colors.onSurfaceVariant, fontFamily: 'PlusJakartaSans_500Medium' }}>@{u.username}</Text></Text>
                <Text style={[st.type.bodySm, { color: colors.onSurfaceVariant }]} numberOfLines={1}>{u.email ?? '—'}{u.city ? ` · ${u.city}` : ''}</Text>
                <Text style={[st.type.labelSm, { color: colors.onSurfaceVariant, fontFamily: 'PlusJakartaSans_400Regular' }]}>Inscrit {fmtDate(u.created_at)} · dernière connexion {fmtDate(u.last_sign_in_at)}</Text>
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
              {u.is_admin ? <Pill label="ADMIN" tone="bad" /> : null}
              {u.suspended_at ? <Pill label="SUSPENDU" tone="bad" /> : null}
              {u.is_pro ? <Pill label="PRO" tone="info" /> : null}
              {u.verification_level !== 'none' ? <Pill label={u.verification_level === 'pro' ? 'PRO vérifié' : 'Super Créateur'} tone="ok" /> : null}
              {u.reports_against > 0 ? <Pill label={`${u.reports_against} signalement${u.reports_against > 1 ? 's' : ''}`} tone="warn" /> : null}
              <Pill label={`${u.xp} XP`} />
            </View>
          </AdminCard>
        </Pressable>
      ))}
    </AdminShell>
  );
}
