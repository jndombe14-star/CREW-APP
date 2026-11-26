import { useState } from 'react';
import { ActivityIndicator, Image, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AdminCard, AdminShell, Pill, ReasonAction, fmtDate, useAdminRun } from '@/components/admin/AdminShell';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { Input } from '@/components/Input';
import { type ContentKind, useAdminContent } from '@/features/admin/useAdminData';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/theme/useTheme';

const KINDS: { key: ContentKind; label: string; removable: boolean; route?: (id: string) => string }[] = [
  { key: 'spot', label: 'Spots', removable: true, route: (id) => `/spot/${id}` },
  { key: 'portfolio', label: 'Portfolio', removable: true },
  { key: 'project', label: 'Projets', removable: true, route: (id) => `/project/${id}` },
  { key: 'review', label: 'Avis', removable: true },
  { key: 'spot_review', label: 'Avis de spots', removable: true },
  { key: 'booking', label: 'Réservations', removable: false },
  { key: 'quote', label: 'Devis', removable: false },
];

export default function AdminContent() {
  const { colors, st } = useTheme();
  const router = useRouter();
  const [kind, setKind] = useState<ContentKind>('spot');
  const [q, setQ] = useState('');
  const { data, isLoading, error } = useAdminContent(kind, q.trim());
  const { run, error: actionError } = useAdminRun();
  const def = KINDS.find((k) => k.key === kind)!;

  return (
    <AdminShell>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: st.space.xs }}>
        {KINDS.map((k) => <Chip key={k.key} label={k.label} selected={kind === k.key} onPress={() => setKind(k.key)} />)}
      </View>
      {def.removable ? <Input icon="search" placeholder="Rechercher dans le contenu" value={q} onChangeText={setQ} autoCapitalize="none" /> : (
        <Text style={[st.type.bodySm, { color: colors.onSurfaceVariant }]}>Lecture seule : les échanges privés entre membres ne sont jamais modifiés par l’administration.</Text>
      )}
      {isLoading ? <ActivityIndicator color={colors.primary} /> : null}
      {error ? <Text style={[st.type.bodyMd, { color: colors.danger }]}>{(error as Error).message}</Text> : null}
      {actionError ? <Text style={[st.type.bodyMd, { color: colors.danger }]}>{actionError}</Text> : null}
      {data && data.length === 0 ? <Text style={[st.type.bodyMd, { color: colors.onSurfaceVariant }]}>Rien à afficher.</Text> : null}
      {data?.map((c) => (
        <AdminCard key={c.id}>
          <View style={{ flexDirection: 'row', gap: st.space.sm }}>
            {c.image ? <Image source={{ uri: c.image }} style={{ width: 64, height: 64, borderRadius: st.radius.lg, backgroundColor: colors.surfaceContainer }} /> : null}
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[st.type.labelLg, { color: colors.onSurface, fontFamily: 'PlusJakartaSans_700Bold' }]} numberOfLines={3}>{c.title}</Text>
              {c.subtitle ? <Text style={[st.type.bodySm, { color: colors.onSurfaceVariant }]} numberOfLines={2}>{c.subtitle}</Text> : null}
              <Text style={[st.type.labelSm, { color: colors.onSurfaceVariant, fontFamily: 'PlusJakartaSans_400Regular' }]}>
                par @{c.owner ?? '?'} · {fmtDate(c.created_at)}
              </Text>
            </View>
            {c.meta ? <Pill label={c.meta} /> : null}
          </View>
          <View style={{ flexDirection: 'row', gap: st.space.xs, flexWrap: 'wrap' }}>
            {c.owner_id ? <Button label="Auteur" size="sm" variant="ghost" icon="person-outline" onPress={() => router.push(`/admin/user/${c.owner_id}` as never)} /> : null}
            {def.route ? <Button label="Ouvrir" size="sm" variant="secondary" onPress={() => router.push(def.route!(c.id) as never)} /> : null}
          </View>
          {def.removable ? (
            <ReasonAction label={kind === 'project' ? 'Annuler le projet' : 'Retirer'} confirmLabel="Retirer et notifier l’auteur" placeholder="Motif (envoyé à l’auteur)"
              onSubmit={(reason) => run(() => supabase.rpc('admin_remove_content', { p_kind: kind, p_id: c.id, p_reason: reason }), ['admin-content', 'admin-audit'])} />
          ) : null}
        </AdminCard>
      ))}
    </AdminShell>
  );
}
