import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { AdminCard, AdminShell, Pill, useAdminRun } from '@/components/admin/AdminShell';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { EmptyState } from '@/components/EmptyState';
import { Input } from '@/components/Input';
import { BetaCode, WaitlistEntry, useBetaOverview } from '@/features/beta/useBeta';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/theme/useTheme';

const fmt = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });

function codeState(c: BetaCode): { label: string; tone: 'ok' | 'warn' | 'bad' | 'neutral' } {
  if (c.disabled) return { label: 'Désactivé', tone: 'bad' };
  if (c.expires_at && new Date(c.expires_at) < new Date()) return { label: 'Expiré', tone: 'bad' };
  if (c.uses >= c.max_uses) return { label: 'Épuisé', tone: 'neutral' };
  return { label: 'Actif', tone: 'ok' };
}

export default function AdminBeta() {
  const { colors, st } = useTheme();
  const q = useBetaOverview();
  const { run, error, busy } = useAdminRun();
  const [note, setNote] = useState('');
  const [maxUses, setMaxUses] = useState(1);
  const [days, setDays] = useState<number | null>(14);
  const [fresh, setFresh] = useState<{ code: string; for?: string } | null>(null);
  const [confirmGate, setConfirmGate] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const data = q.data;

  const copy = async (text: string) => {
    try {
      await (globalThis as { navigator?: { clipboard?: { writeText(t: string): Promise<void> } } }).navigator?.clipboard?.writeText(text);
      setCopied(text);
    } catch { setCopied(null); }
  };

  const create = async () => {
    let code = '';
    const ok = await run(async () => { const r = await supabase.rpc('admin_create_invite', { p_note: note.trim() || null, p_max_uses: maxUses, p_expires_days: days }); code = String(r.data ?? ''); return r; }, ['admin-beta', 'admin-audit']);
    if (ok) { setFresh({ code }); setNote(''); }
  };
  const setGate = async (v: boolean) => { if (await run(() => supabase.rpc('admin_set_invite_required', { p_value: v }), ['admin-beta', 'beta-status', 'admin-audit'])) setConfirmGate(false); };
  const toggle = (c: BetaCode) => run(() => supabase.rpc('admin_set_invite_disabled', { p_id: c.id, p_disabled: !c.disabled }), ['admin-beta', 'admin-audit']);
  const invite = async (w: WaitlistEntry) => {
    let code = '';
    const ok = await run(async () => { const r = await supabase.rpc('admin_invite_waitlist', { p_id: w.id }); code = String(r.data ?? ''); return r; }, ['admin-beta', 'admin-audit']);
    if (ok) setFresh({ code, for: w.email });
  };
  const remove = (w: WaitlistEntry) => run(() => supabase.rpc('admin_delete_waitlist', { p_id: w.id }), ['admin-beta', 'admin-audit']);

  return (
    <AdminShell>
      <AdminCard>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: st.space.sm }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[st.type.headlineSm, { color: colors.onSurface }]}>Bêta privée</Text>
            <Text style={[st.type.bodyMd, { color: colors.onSurfaceVariant }]}>
              {data?.invite_required ? 'Fermée : un code valide est exigé à l’inscription (vérifié côté serveur).' : 'Ouverte : tout le monde peut créer un compte.'}
            </Text>
          </View>
          <Pill label={data?.invite_required ? 'Sur invitation' : 'Ouverte'} tone={data?.invite_required ? 'ok' : 'warn'} />
        </View>
        {!confirmGate ? (
          <Button label={data?.invite_required ? 'Rouvrir les inscriptions' : 'Fermer sur invitation'} variant={data?.invite_required ? 'secondary' : 'primary'} onPress={() => setConfirmGate(true)} disabled={!data} />
        ) : (
          <View style={{ gap: st.space.xs, backgroundColor: colors.surfaceLow, borderRadius: st.radius.xl, padding: st.space.sm }}>
            <Text style={[st.type.bodyMd, { color: colors.onSurface }]}>
              {data?.invite_required ? 'Les inscriptions redeviennent libres pour tout le monde. Confirmer ?' : 'Plus aucun compte ne pourra être créé sans code d’invitation. Les membres existants ne sont pas affectés. Confirmer ?'}
            </Text>
            <View style={{ flexDirection: 'row', gap: st.space.xs }}>
              <View style={{ flex: 1 }}><Button label="Confirmer" loading={busy} onPress={() => setGate(!data?.invite_required)} /></View>
              <Button label="Annuler" variant="ghost" onPress={() => setConfirmGate(false)} />
            </View>
          </View>
        )}
        {error ? <Text style={[st.type.bodyMd, { color: colors.danger }]}>{error}</Text> : null}
      </AdminCard>

      {fresh ? (
        <AdminCard>
          <Text style={[st.type.labelMd, { color: colors.onSurfaceVariant }]}>Nouveau code{fresh.for ? ` pour ${fresh.for}` : ''}</Text>
          <Text selectable style={[st.type.headlineSm, { color: colors.primary, letterSpacing: 2 }]}>{fresh.code}</Text>
          <Text style={[st.type.bodyMd, { color: colors.onSurfaceVariant }]}>Envoie-le toi-même à la personne (message, e-mail).</Text>
          <Button label={copied === fresh.code ? 'Copié ✓' : 'Copier le code'} variant="secondary" size="sm" onPress={() => copy(fresh.code)} />
        </AdminCard>
      ) : null}

      <AdminCard>
        <Text style={[st.type.labelLg, { color: colors.onSurface }]}>Créer un code</Text>
        <Input label="Pour qui ? (note interne)" placeholder="Ex. Léa, vidéaste Marseille" value={note} onChangeText={setNote} maxLength={120} />
        <Text style={[st.type.labelMd, { color: colors.onSurface }]}>Nombre d’utilisations</Text>
        <View style={{ flexDirection: 'row', gap: st.space.xs, flexWrap: 'wrap' }}>
          {[1, 5, 20, 100].map((n) => <Chip key={n} label={n === 1 ? '1 (personnel)' : `${n}`} selected={maxUses === n} onPress={() => setMaxUses(n)} />)}
        </View>
        <Text style={[st.type.labelMd, { color: colors.onSurface }]}>Validité</Text>
        <View style={{ flexDirection: 'row', gap: st.space.xs, flexWrap: 'wrap' }}>
          {[7, 14, 30, null].map((d) => <Chip key={String(d)} label={d == null ? 'Illimitée' : `${d} jours`} selected={days === d} onPress={() => setDays(d)} />)}
        </View>
        <Button label="Générer le code" loading={busy} onPress={create} />
      </AdminCard>

      <AdminCard>
        <Text style={[st.type.labelLg, { color: colors.onSurface }]}>Codes ({data?.codes.length ?? 0})</Text>
        {!data?.codes.length ? <EmptyState icon="🔑" title="Aucun code" description="Génère un premier code pour inviter un testeur." /> : null}
        {data?.codes.map((c) => {
          const s = codeState(c);
          return (
            <View key={c.id} style={{ gap: 4, paddingVertical: st.space.xs, borderTopWidth: 1, borderTopColor: colors.outlineVariant }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: st.space.xs, flexWrap: 'wrap' }}>
                <Pressable onPress={() => copy(c.code)}><Text selectable style={[st.type.labelLg, { color: colors.onSurface, letterSpacing: 1 }]}>{c.code}</Text></Pressable>
                <Pill label={s.label} tone={s.tone} />
                <Text style={[st.type.labelSm, { color: colors.onSurfaceVariant }]}>{c.uses}/{c.max_uses} utilisé{c.uses > 1 ? 's' : ''}</Text>
              </View>
              <Text style={[st.type.bodySm, { color: colors.onSurfaceVariant }]}>
                {c.note ?? 'Sans note'} · créé le {fmt(c.created_at)}{c.expires_at ? ` · expire le ${fmt(c.expires_at)}` : ''}
                {c.redeemed_by.length ? ` · utilisé par ${c.redeemed_by.map((r) => '@' + r.username).join(', ')}` : ''}
              </Text>
              <View style={{ flexDirection: 'row', gap: st.space.xs }}>
                <Button label={copied === c.code ? 'Copié ✓' : 'Copier'} size="sm" variant="secondary" onPress={() => copy(c.code)} />
                <Button label={c.disabled ? 'Réactiver' : 'Désactiver'} size="sm" variant={c.disabled ? 'secondary' : 'danger'} onPress={() => toggle(c)} />
              </View>
            </View>
          );
        })}
      </AdminCard>

      <AdminCard>
        <Text style={[st.type.labelLg, { color: colors.onSurface }]}>Liste d’attente ({data?.waitlist.length ?? 0})</Text>
        {!data?.waitlist.length ? <EmptyState icon="📬" title="Personne en attente" description="Les inscrits à la liste d’attente apparaîtront ici." /> : null}
        {data?.waitlist.map((w) => (
          <View key={w.id} style={{ gap: 4, paddingVertical: st.space.xs, borderTopWidth: 1, borderTopColor: colors.outlineVariant }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: st.space.xs, flexWrap: 'wrap' }}>
              <Text selectable style={[st.type.labelLg, { color: colors.onSurface }]}>{w.email}</Text>
              {w.invited_at ? <Pill label={`Invité le ${fmt(w.invited_at)}`} tone="ok" /> : null}
            </View>
            <Text style={[st.type.bodySm, { color: colors.onSurfaceVariant }]}>{[w.city, w.note, `inscrit le ${fmt(w.created_at)}`].filter(Boolean).join(' · ')}</Text>
            <View style={{ flexDirection: 'row', gap: st.space.xs }}>
              <Button label={w.invited_at ? 'Nouveau code' : 'Inviter'} size="sm" onPress={() => invite(w)} />
              <Button label="Retirer" size="sm" variant="ghost" onPress={() => remove(w)} />
            </View>
          </View>
        ))}
      </AdminCard>
    </AdminShell>
  );
}
