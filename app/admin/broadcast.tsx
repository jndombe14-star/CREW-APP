import { useState } from 'react';
import { Text, View } from 'react-native';
import { AdminCard, AdminShell, useAdminRun } from '@/components/admin/AdminShell';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { Input } from '@/components/Input';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/theme/useTheme';

export default function AdminBroadcast() {
  const { colors, st } = useTheme();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [audience, setAudience] = useState<'all' | 'pro' | 'creators'>('all');
  const [city, setCity] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [sent, setSent] = useState<number | null>(null);
  const { run, error, busy } = useAdminRun();

  const send = async () => {
    let n = 0;
    const ok = await run(async () => {
      const r = await supabase.rpc('admin_broadcast', { p_title: title.trim(), p_body: body.trim(), p_audience: audience, p_city: city.trim() || null });
      n = Number(r.data ?? 0);
      return r;
    }, ['admin-audit']);
    if (ok) { setSent(n); setTitle(''); setBody(''); setConfirm(false); }
  };

  return (
    <AdminShell>
      <AdminCard>
        <Text style={[st.type.headlineSm, { color: colors.onSurface }]}>Annonce aux membres</Text>
        <Text style={[st.type.bodyMd, { color: colors.onSurfaceVariant }]}>Apparaît dans les notifications (et en push si activé). Les comptes suspendus ne la reçoivent pas.</Text>
        <Input label="Titre" value={title} onChangeText={setTitle} maxLength={80} />
        <Input label="Message" value={body} onChangeText={setBody} multiline maxLength={400} />
        <Text style={[st.type.labelMd, { color: colors.onSurface }]}>Destinataires</Text>
        <View style={{ flexDirection: 'row', gap: st.space.xs, flexWrap: 'wrap' }}>
          <Chip label="Tous" selected={audience === 'all'} onPress={() => setAudience('all')} />
          <Chip label="PRO" selected={audience === 'pro'} onPress={() => setAudience('pro')} />
          <Chip label="Créateurs" selected={audience === 'creators'} onPress={() => setAudience('creators')} />
        </View>
        <Input label="Ville (optionnel)" placeholder="Toutes les villes" value={city} onChangeText={setCity} />
        {error ? <Text style={[st.type.bodyMd, { color: colors.danger }]}>{error}</Text> : null}
        {sent != null ? <Text style={[st.type.bodyMd, { color: colors.tertiary }]}>Annonce envoyée à {sent} membre{sent > 1 ? 's' : ''}.</Text> : null}
        {!confirm ? (
          <Button label="Prévisualiser l’envoi" disabled={title.trim().length < 3} onPress={() => { setSent(null); setConfirm(true); }} />
        ) : (
          <View style={{ gap: st.space.xs, backgroundColor: colors.surfaceLow, borderRadius: st.radius.xl, padding: st.space.sm }}>
            <Text style={[st.type.bodyMd, { color: colors.onSurface }]}>
              Envoyer « {title} » à {audience === 'all' ? 'tous les membres' : audience === 'pro' ? 'tous les PRO' : 'tous les créateurs'}{city.trim() ? ` de ${city.trim()}` : ''} ? Cette action est irréversible.
            </Text>
            <View style={{ flexDirection: 'row', gap: st.space.xs }}>
              <View style={{ flex: 1 }}><Button label="Envoyer maintenant" loading={busy} onPress={send} /></View>
              <Button label="Annuler" variant="ghost" onPress={() => setConfirm(false)} />
            </View>
          </View>
        )}
      </AdminCard>
    </AdminShell>
  );
}
