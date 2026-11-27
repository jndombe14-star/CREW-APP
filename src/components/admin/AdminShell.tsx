import { ReactNode, useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/Button';
import { EmptyState } from '@/components/EmptyState';
import { Input } from '@/components/Input';
import { MIcon } from '@/components/MIcon';
import { StHeader } from '@/components/st/StHeader';
import { useAuthStore } from '@/store/authStore';
import { useTheme } from '@/theme/useTheme';

export const ADMIN_NAV = [
  { href: '/admin', label: 'Tableau de bord', icon: 'dashboard' },
  { href: '/admin/queue', label: 'À traiter', icon: 'fact_check' },
  { href: '/admin/users', label: 'Utilisateurs', icon: 'group' },
  { href: '/admin/content', label: 'Contenus', icon: 'inventory_2' },
  { href: '/admin/beta', label: 'Bêta & invitations', icon: 'vpn_key' },
  { href: '/admin/broadcast', label: 'Annonces', icon: 'campaign' },
  { href: '/admin/cms', label: 'Défis & Academy', icon: 'emoji_events' },
  { href: '/admin/audit', label: "Journal d'audit", icon: 'history' },
] as const;

/** Admin-only frame: access gate, header, section navigation, centred column on wide screens. */
export function AdminShell({ children, back = false, title = 'Administration' }: { children: ReactNode; back?: boolean; title?: string }) {
  const { colors, st } = useTheme();
  const router = useRouter();
  const path = usePathname();
  const profile = useAuthStore((s) => s.profile);

  if (!profile?.is_admin) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <StHeader title="Administration" back />
        <EmptyState icon="🔒" title="Accès refusé" description="Cette section est réservée aux administrateurs." />
      </View>
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <StHeader title={title} back />
      <View style={{ borderBottomWidth: 1, borderBottomColor: colors.outlineVariant }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: st.gutter, paddingVertical: st.space.xs, gap: st.space.xs }}>
          {ADMIN_NAV.map((n) => {
            const on = n.href === '/admin' ? path === '/admin' : path.startsWith(n.href) || (back && n.href === '/admin/users' && path.startsWith('/admin/user'));
            return (
              <Pressable key={n.href} onPress={() => router.replace(n.href as never)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 36, borderRadius: st.radius.full, backgroundColor: on ? colors.inverseSurface : colors.surfaceContainer }}>
                <MIcon name={n.icon} size={16} color={on ? colors.inverseOnSurface : colors.onSurfaceVariant} />
                <Text style={[st.type.labelMd, { color: on ? colors.inverseOnSurface : colors.onSurface, fontFamily: 'PlusJakartaSans_600SemiBold' }]}>{n.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
      <ScrollView contentContainerStyle={{ padding: st.gutter, paddingBottom: 80 }} keyboardShouldPersistTaps="handled">
        <View style={{ width: '100%', maxWidth: 980, alignSelf: 'center', gap: st.space.md }}>{children}</View>
      </ScrollView>
    </View>
  );
}

export function AdminCard({ children, tone }: { children: ReactNode; tone?: 'danger' }) {
  const { colors, st, shadows } = useTheme();
  return (
    <View style={[{ backgroundColor: colors.surfaceLowest, borderRadius: st.radius['2xl'], padding: st.space.md, gap: st.space.sm, borderWidth: tone ? 1 : 0, borderColor: tone ? colors.danger : 'transparent' }, shadows.card]}>{children}</View>
  );
}

export function Pill({ label, tone = 'neutral' }: { label: string; tone?: 'neutral' | 'ok' | 'warn' | 'bad' | 'info' }) {
  const { colors, st } = useTheme();
  const map = {
    neutral: [colors.surfaceHigh, colors.onSurfaceVariant],
    ok: [colors.tertiaryFixed, colors.onTertiaryFixed],
    warn: [colors.primaryFixed, colors.onPrimaryFixed],
    bad: [colors.errorContainer, colors.danger],
    info: [colors.secondaryFixed, colors.onSecondaryFixed],
  } as const;
  const [bg, fg] = map[tone];
  return (
    <View style={{ backgroundColor: bg, borderRadius: st.radius.full, paddingHorizontal: 10, paddingVertical: 3, alignSelf: "flex-start" }}>
      <Text style={[st.type.labelSm, { color: fg }]}>{label}</Text>
    </View>
  );
}

/** Runs an admin RPC, refreshes the given query keys, and exposes the error for display. */
export function useAdminRun() {
  const qc = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = useCallback(
    async (fn: () => PromiseLike<{ error: { message: string } | null }>, keys: string[] = []) => {
      setError(null);
      setBusy(true);
      try {
        const { error: e } = await fn();
        if (e) {
          setError(e.message);
          return false;
        }
        keys.forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
        return true;
      } finally {
        setBusy(false);
      }
    },
    [qc],
  );
  return { run, error, busy, clear: () => setError(null) };
}

/** Two-step destructive action: first press reveals a mandatory reason, second confirms (no native dialogs on web). */
export function ReasonAction({ label, confirmLabel, placeholder = 'Motif (obligatoire)', variant = 'danger', size = 'sm', onSubmit }: {
  label: string; confirmLabel?: string; placeholder?: string; variant?: 'danger' | 'secondary'; size?: 'sm' | 'md';
  onSubmit: (reason: string) => Promise<boolean | void>;
}) {
  const { st, colors } = useTheme();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  if (!open) return <Button label={label} size={size} variant={variant} onPress={() => setOpen(true)} />;
  return (
    <View style={{ gap: st.space.xs, backgroundColor: colors.surfaceLow, borderRadius: st.radius.xl, padding: st.space.sm }}>
      <Input placeholder={placeholder} value={reason} onChangeText={setReason} multiline />
      <View style={{ flexDirection: 'row', gap: st.space.xs }}>
        <View style={{ flex: 1 }}>
          <Button label={confirmLabel ?? `Confirmer : ${label.toLowerCase()}`} size="sm" variant={variant} loading={busy} disabled={reason.trim().length < 3}
            onPress={async () => { setBusy(true); const ok = await onSubmit(reason.trim()); setBusy(false); if (ok !== false) { setOpen(false); setReason(''); } }} />
        </View>
        <Button label="Annuler" size="sm" variant="ghost" onPress={() => { setOpen(false); setReason(''); }} />
      </View>
    </View>
  );
}

export const fmtDate = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');
