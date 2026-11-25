import { useState } from 'react';
import { Platform, Share, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { BackBar } from '@/components/BackBar';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Chip } from '@/components/Chip';
import { Icon, IconName } from '@/components/Icon';
import { Input } from '@/components/Input';
import { OptionCard } from '@/components/OptionCard';
import { Screen } from '@/components/Screen';
import { Toggle } from '@/components/Toggle';
import { PASSWORD_RULES, passwordScore } from '@/lib/authErrors';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import { useTheme } from '@/theme/useTheme';

function SectionTitle({ icon, title, tag }: { icon: IconName; title: string; tag?: string }) {
  const { colors, spacing, typography } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
      <Icon name={icon} size={20} color={colors.primary} />
      <Text style={[typography.subtitle, { color: colors.text, flex: 1 }]}>{title}</Text>
      {tag ? <Badge label={tag} tone="success" /> : null}
    </View>
  );
}

function Row({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  const { colors, spacing, typography } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[typography.bodyStrong, { color: colors.text }]}>{title}</Text>
        {description ? <Text style={[typography.caption, { color: colors.textMuted }]}>{description}</Text> : null}
      </View>
      {children}
    </View>
  );
}

export default function SecuritySettings() {
  const { colors, spacing, typography } = useTheme();
  const router = useRouter();
  const profile = useAuthStore((s) => s.profile);
  const [showPwd, setShowPwd] = useState(false);
  const [pwd, setPwd] = useState('');
  const [info, setInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [showTelemetry, setShowTelemetry] = useState(false);

  if (!profile) return <Screen><BackBar title="Sécurité" /></Screen>;

  const ghostActive = !!profile.ghost_until && new Date(profile.ghost_until) > new Date();

  const update = async (patch: Record<string, unknown>) => {
    setError(null);
    const { error: e } = await supabase.from('profiles').update(patch).eq('id', profile.id);
    if (e) return setError(e.message);
    await useAuthStore.getState().refreshProfile();
  };

  const setGhost = (hours: number | null) => update({ ghost_until: hours ? new Date(Date.now() + hours * 3600_000).toISOString() : null });

  const changePassword = async () => {
    setError(null);
    setInfo(null);
    if (passwordScore(pwd) < PASSWORD_RULES.length) return setError('8 caractères minimum, avec 1 chiffre et 1 symbole.');
    setBusy(true);
    const { error: e } = await supabase.auth.updateUser({ password: pwd });
    setBusy(false);
    if (e) return setError(e.message);
    setPwd('');
    setShowPwd(false);
    setInfo('Mot de passe modifié.');
  };

  const exportData = async () => {
    setBusy(true);
    setError(null);
    const { data, error: e } = await supabase.rpc('export_my_data');
    setBusy(false);
    if (e) return setError(e.message);
    const json = JSON.stringify(data, null, 2);
    if (Platform.OS === 'web') {
      const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'crew-mes-donnees.json';
      a.click();
      URL.revokeObjectURL(url);
    } else {
      await Share.share({ message: json, title: 'Mes données CREW' });
    }
    setInfo('Archive générée (format JSON).');
  };

  const deleteAccount = async () => {
    setBusy(true);
    const { error: e } = await supabase.rpc('delete_my_account');
    if (e) {
      setBusy(false);
      return setError(e.message);
    }
    await useAuthStore.getState().signOut();
    router.replace('/');
  };

  return (
    <Screen scroll>
      <BackBar title="Sécurité & confidentialité" overline="Paramètres" />

      <Card style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center', backgroundColor: colors.secondarySoft, borderColor: colors.secondarySoft }}>
        <Icon name="shield-checkmark" size={28} color={colors.secondary} />
        <View style={{ flex: 1 }}>
          <Text style={[typography.bodyStrong, { color: colors.text }]}>Tes coordonnées sont protégées</Text>
          <Text style={[typography.caption, { color: colors.textMuted }]}>Ta position n'apparaît jamais exactement sur la carte.</Text>
        </View>
      </Card>

      <Card style={{ gap: spacing.md }}>
        <SectionTitle icon="lock-closed-outline" title="Authentification & accès" />
        <Row title="Mot de passe CREW" description="Choisis-en un long et unique.">
          <Button label={showPwd ? 'Annuler' : 'Modifier'} size="sm" variant="secondary" onPress={() => setShowPwd((v) => !v)} />
        </Row>
        {showPwd ? (
          <View style={{ gap: spacing.sm }}>
            <Input label="Nouveau mot de passe" secureTextEntry value={pwd} onChangeText={setPwd} hint="8 caractères, 1 chiffre, 1 symbole." />
            <Button label="Enregistrer" onPress={changePassword} loading={busy} />
          </View>
        ) : null}
        <Row title="Sessions actives" description="Déconnecte tous les appareils, y compris celui-ci.">
          <Button
            label="Tout déconnecter"
            size="sm"
            variant="secondary"
            onPress={async () => {
              await supabase.auth.signOut({ scope: 'global' });
              router.replace('/');
            }}
          />
        </Row>
      </Card>

      <Card style={{ gap: spacing.md }}>
        <SectionTitle icon="eye-off-outline" title="Confidentialité & anti-doxing" tag="Protégé" />
        <Text style={[typography.body, { color: colors.textMuted }]}>
          Ton adresse n'est jamais publiée : seule une zone floue autour de toi s'affiche sur la carte et dans les distances.
        </Text>
        <View style={{ gap: spacing.xs }}>
          <Text style={[typography.bodyStrong, { color: colors.text }]}>Rayon de discrétion cartographique</Text>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            {([300, 500, 1000] as const).map((m) => (
              <Chip key={m} label={m >= 1000 ? '1 km' : `${m} m`} tone="primary" selected={profile.privacy_blur_m === m} onPress={() => update({ privacy_blur_m: m })} />
            ))}
          </View>
        </View>
        <Row
          title="Mode fantôme temporaire"
          description={
            ghostActive
              ? `Invisible jusqu'à ${new Date(profile.ghost_until as string).toLocaleString('fr-FR', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' })}`
              : 'Invisible sur la carte et dans les recherches.'
          }
        >
          <Toggle value={ghostActive} onValueChange={(v) => setGhost(v ? 4 : null)} />
        </Row>
        {ghostActive ? (
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            {[1, 4, 24].map((h) => (
              <Chip key={h} label={`${h} h`} onPress={() => setGhost(h)} />
            ))}
          </View>
        ) : null}
      </Card>

      <Card style={{ gap: spacing.md }}>
        <SectionTitle icon="people-outline" title="Visibilité & échanges" />
        <Text style={[typography.bodyStrong, { color: colors.text }]}>Qui peut consulter mon profil ?</Text>
        <OptionCard title="Tous les créateurs CREW" description="Recommandé pour maximiser les collabs." selected={profile.profile_visibility === 'all'} onPress={() => update({ profile_visibility: 'all' })} />
        <OptionCard title="Membres vérifiés uniquement" description="Filtrage strict par badge de vérification." selected={profile.profile_visibility === 'verified'} onPress={() => update({ profile_visibility: 'verified' })} />
        <Text style={[typography.caption, { color: colors.textMuted }]}>Ton e-mail et ton téléphone ne sont jamais affichés : les échanges passent par la messagerie CREW.</Text>
      </Card>

      <Card style={{ gap: spacing.md }}>
        <SectionTitle icon="folder-open-outline" title="Données & conformité RGPD" />
        <Row title="Télécharger mon archive complète" description="Profil, projets, messages envoyés, avis… (JSON)">
          <Button label="Exporter" size="sm" icon="download-outline" onPress={exportData} loading={busy} />
        </Row>
        <Row title="Télémétrie & cookies" description="Ce que CREW enregistre sur ton appareil.">
          <Button label={showTelemetry ? 'Masquer' : 'Voir'} size="sm" variant="secondary" onPress={() => setShowTelemetry((v) => !v)} />
        </Row>
        {showTelemetry ? (
          <Text style={[typography.body, { color: colors.textMuted }]}>
            CREW n'utilise aucun traceur publicitaire ni outil d'analyse tiers. Seuls ta session de connexion et ta dernière zone choisie sont conservées sur l'appareil, pour que l'application fonctionne.
          </Text>
        ) : null}
      </Card>

      <Card style={{ gap: spacing.md, backgroundColor: colors.dangerSoft, borderColor: colors.dangerSoft }}>
        <SectionTitle icon="warning-outline" title="Zone sensible" />
        <Row title="Mise en pause du profil" description="Te retire de la carte et des recherches, sans rien supprimer.">
          <Toggle value={profile.is_paused} onValueChange={(v) => update({ is_paused: v })} />
        </Row>
        {confirmDelete ? (
          <View style={{ gap: spacing.sm }}>
            <Text style={[typography.body, { color: colors.danger }]}>
              Cette action efface définitivement ton compte, tes projets, messages et crédits. Tape SUPPRIMER pour confirmer.
            </Text>
            <Input value={confirmText} onChangeText={setConfirmText} autoCapitalize="characters" />
            <Button label="Supprimer définitivement mon compte" variant="danger" disabled={confirmText !== 'SUPPRIMER'} loading={busy} onPress={deleteAccount} />
            <Button
              label="Annuler"
              variant="ghost"
              onPress={() => {
                setConfirmDelete(false);
                setConfirmText('');
              }}
            />
          </View>
        ) : (
          <Row title="Suppression définitive" description="Irréversible.">
            <Button label="Supprimer" size="sm" variant="danger" onPress={() => setConfirmDelete(true)} />
          </Row>
        )}
      </Card>

      {info ? <Text style={[typography.body, { color: colors.success }]}>{info}</Text> : null}
      {error ? <Text style={[typography.body, { color: colors.danger }]}>{error}</Text> : null}
    </Screen>
  );
}
