import { useState } from 'react';
import { Text, View } from 'react-native';
import { AdminCard, AdminShell, Pill, ReasonAction, useAdminRun } from '@/components/admin/AdminShell';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { Input } from '@/components/Input';
import { SegmentedControl } from '@/components/SegmentedControl';
import { Toggle } from '@/components/Toggle';
import { useAdminChallenges, useAdminGuides } from '@/features/admin/useAdminData';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/theme/useTheme';

const LEVELS = ['beginner', 'intermediate', 'pro'] as const;
const slugify = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

type ChallengeForm = { id?: string; title: string; description: string; kind: 'featured' | 'quick'; level: (typeof LEVELS)[number]; reward_xp: string; badge_slug: string; ends_at: string };
const emptyChallenge: ChallengeForm = { title: '', description: '', kind: 'quick', level: 'beginner', reward_xp: '50', badge_slug: '', ends_at: '' };
type GuideForm = { id?: string; title: string; summary: string; body: string; level: (typeof LEVELS)[number]; duration_min: string; category: string; reward_xp: string };
const emptyGuide: GuideForm = { title: '', summary: '', body: '', level: 'beginner', duration_min: '4', category: 'general', reward_xp: '25' };

export default function AdminCms() {
  const { colors, st } = useTheme();
  const [tab, setTab] = useState<'challenges' | 'guides'>('challenges');
  const { data: challenges } = useAdminChallenges();
  const { data: guides } = useAdminGuides();
  const [cf, setCf] = useState<ChallengeForm | null>(null);
  const [gf, setGf] = useState<GuideForm | null>(null);
  const { run, error } = useAdminRun();

  const saveChallenge = async () => {
    if (!cf) return;
    const row = {
      title: cf.title.trim(), description: cf.description.trim() || null, kind: cf.kind, level: cf.level,
      reward_xp: Math.max(0, parseInt(cf.reward_xp, 10) || 0), badge_slug: cf.badge_slug.trim() || null,
      ends_at: cf.ends_at.trim() ? new Date(cf.ends_at).toISOString() : null,
    };
    const ok = await run(() => (cf.id ? supabase.from('challenges').update(row).eq('id', cf.id) : supabase.from('challenges').insert({ ...row, slug: `${slugify(row.title)}-${Date.now().toString(36)}` })), ['admin-challenges', 'challenges']);
    if (ok) setCf(null);
  };
  const saveGuide = async () => {
    if (!gf) return;
    const row = {
      title: gf.title.trim(), summary: gf.summary.trim() || null, body: gf.body.trim(), level: gf.level,
      duration_min: Math.max(1, parseInt(gf.duration_min, 10) || 4), category: gf.category.trim() || 'general', reward_xp: Math.max(0, parseInt(gf.reward_xp, 10) || 0),
    };
    const ok = await run(() => (gf.id ? supabase.from('academy_guides').update(row).eq('id', gf.id) : supabase.from('academy_guides').insert({ ...row, slug: `${slugify(row.title)}-${Date.now().toString(36)}` })), ['admin-guides', 'academy-guides']);
    if (ok) setGf(null);
  };

  const levelRow = (value: string, onChange: (v: (typeof LEVELS)[number]) => void) => (
    <View style={{ flexDirection: 'row', gap: st.space.xs, flexWrap: 'wrap' }}>
      {LEVELS.map((l) => <Chip key={l} label={l === 'beginner' ? 'Débutant' : l === 'intermediate' ? 'Intermédiaire' : 'Pro'} selected={value === l} onPress={() => onChange(l)} />)}
    </View>
  );

  return (
    <AdminShell>
      <SegmentedControl options={[{ key: 'challenges', label: `Défis (${challenges?.length ?? 0})` }, { key: 'guides', label: `Guides Academy (${guides?.length ?? 0})` }]} value={tab} onChange={setTab} />
      {error ? <Text style={[st.type.bodyMd, { color: colors.danger }]}>{error}</Text> : null}

      {tab === 'challenges' ? (
        <>
          {cf ? (
            <AdminCard>
              <Text style={[st.type.headlineSm, { color: colors.onSurface }]}>{cf.id ? 'Modifier le défi' : 'Nouveau défi'}</Text>
              <Input label="Titre" value={cf.title} onChangeText={(t) => setCf({ ...cf, title: t })} />
              <Input label="Description" value={cf.description} onChangeText={(t) => setCf({ ...cf, description: t })} multiline />
              <View style={{ flexDirection: 'row', gap: st.space.xs }}>
                <Chip label="Défi rapide" selected={cf.kind === 'quick'} onPress={() => setCf({ ...cf, kind: 'quick' })} />
                <Chip label="À la une" selected={cf.kind === 'featured'} onPress={() => setCf({ ...cf, kind: 'featured' })} />
              </View>
              {levelRow(cf.level, (l) => setCf({ ...cf, level: l }))}
              <Input label="Récompense (XP)" value={cf.reward_xp} onChangeText={(t) => setCf({ ...cf, reward_xp: t.replace(/\D/g, '') })} keyboardType="number-pad" />
              <Input label="Badge (slug, optionnel)" value={cf.badge_slug} onChangeText={(t) => setCf({ ...cf, badge_slug: t })} autoCapitalize="none" />
              <Input label="Fin (AAAA-MM-JJ, optionnel)" value={cf.ends_at} onChangeText={(t) => setCf({ ...cf, ends_at: t })} />
              <View style={{ flexDirection: 'row', gap: st.space.xs }}>
                <View style={{ flex: 1 }}><Button label="Enregistrer" disabled={cf.title.trim().length < 3} onPress={saveChallenge} /></View>
                <Button label="Annuler" variant="ghost" onPress={() => setCf(null)} />
              </View>
            </AdminCard>
          ) : <Button label="Nouveau défi" icon="add" onPress={() => setCf(emptyChallenge)} />}
          {challenges?.map((c) => (
            <AdminCard key={c.id}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: st.space.sm }}>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={[st.type.labelLg, { color: colors.onSurface, fontFamily: 'PlusJakartaSans_700Bold' }]}>{c.title}</Text>
                  <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                    <Pill label={c.kind === 'featured' ? 'À la une' : 'Rapide'} tone="info" />
                    <Pill label={`+${c.reward_xp} XP`} tone="warn" />
                    <Pill label={`${c.participants_count} participant${c.participants_count > 1 ? 's' : ''}`} />
                    {!c.active ? <Pill label="Masqué" tone="bad" /> : null}
                  </View>
                </View>
                <Toggle value={c.active} onValueChange={(v) => run(() => supabase.from('challenges').update({ active: v }).eq('id', c.id), ['admin-challenges', 'challenges'])} />
              </View>
              <View style={{ flexDirection: 'row', gap: st.space.xs }}>
                <Button label="Modifier" size="sm" variant="secondary" onPress={() => setCf({ id: c.id, title: c.title, description: c.description ?? '', kind: c.kind, level: c.level as ChallengeForm['level'], reward_xp: String(c.reward_xp), badge_slug: c.badge_slug ?? '', ends_at: c.ends_at ? c.ends_at.slice(0, 10) : '' })} />
              </View>
              <ReasonAction label="Supprimer" confirmLabel="Supprimer définitivement" placeholder="Tape un motif pour confirmer"
                onSubmit={() => run(() => supabase.from('challenges').delete().eq('id', c.id), ['admin-challenges', 'challenges'])} />
            </AdminCard>
          ))}
        </>
      ) : (
        <>
          {gf ? (
            <AdminCard>
              <Text style={[st.type.headlineSm, { color: colors.onSurface }]}>{gf.id ? 'Modifier le guide' : 'Nouveau guide'}</Text>
              <Input label="Titre" value={gf.title} onChangeText={(t) => setGf({ ...gf, title: t })} />
              <Input label="Résumé" value={gf.summary} onChangeText={(t) => setGf({ ...gf, summary: t })} multiline />
              <Input label="Contenu" value={gf.body} onChangeText={(t) => setGf({ ...gf, body: t })} multiline />
              {levelRow(gf.level, (l) => setGf({ ...gf, level: l }))}
              <Input label="Catégorie" value={gf.category} onChangeText={(t) => setGf({ ...gf, category: t })} autoCapitalize="none" />
              <Input label="Durée (min)" value={gf.duration_min} onChangeText={(t) => setGf({ ...gf, duration_min: t.replace(/\D/g, '') })} keyboardType="number-pad" />
              <Input label="Récompense (XP)" value={gf.reward_xp} onChangeText={(t) => setGf({ ...gf, reward_xp: t.replace(/\D/g, '') })} keyboardType="number-pad" />
              <View style={{ flexDirection: 'row', gap: st.space.xs }}>
                <View style={{ flex: 1 }}><Button label="Enregistrer" disabled={gf.title.trim().length < 3 || gf.body.trim().length < 10} onPress={saveGuide} /></View>
                <Button label="Annuler" variant="ghost" onPress={() => setGf(null)} />
              </View>
            </AdminCard>
          ) : <Button label="Nouveau guide" icon="add" onPress={() => setGf(emptyGuide)} />}
          {guides?.map((g) => (
            <AdminCard key={g.id}>
              <Text style={[st.type.labelLg, { color: colors.onSurface, fontFamily: 'PlusJakartaSans_700Bold' }]}>{g.title}</Text>
              <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                <Pill label={g.category} tone="info" /><Pill label={`${g.duration_min} min`} /><Pill label={`+${g.reward_xp} XP`} tone="warn" />
              </View>
              <View style={{ flexDirection: 'row', gap: st.space.xs }}>
                <Button label="Modifier" size="sm" variant="secondary" onPress={() => setGf({ id: g.id, title: g.title, summary: g.summary ?? '', body: g.body, level: g.level as GuideForm['level'], duration_min: String(g.duration_min), category: g.category, reward_xp: String(g.reward_xp) })} />
              </View>
              <ReasonAction label="Supprimer" confirmLabel="Supprimer définitivement" placeholder="Tape un motif pour confirmer"
                onSubmit={() => run(() => supabase.from('academy_guides').delete().eq('id', g.id), ['admin-guides', 'academy-guides'])} />
            </AdminCard>
          ))}
        </>
      )}
    </AdminShell>
  );
}
