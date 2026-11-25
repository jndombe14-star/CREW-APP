import { useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { BackBar } from '@/components/BackBar';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Chip } from '@/components/Chip';
import { Icon } from '@/components/Icon';
import { Input } from '@/components/Input';
import { Screen } from '@/components/Screen';
import { Toggle } from '@/components/Toggle';
import { PLATFORM } from '@/components/profile/ProfileParts';
import { useRemoveSocialAccount, useSaveSocialAccount, useSocialAccounts } from '@/features/profile-detail/useProfileExtras';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import { useTheme } from '@/theme/useTheme';
import { useQueryClient } from '@tanstack/react-query';
import type { SocialPlatform } from '@/lib/database.types';

const PLATFORMS: SocialPlatform[] = ['instagram', 'tiktok', 'youtube', 'twitch', 'portfolio'];

export default function SocialSettings() {
  const { colors, spacing, typography } = useTheme();
  const qc = useQueryClient();
  const myId = useAuthStore((s) => s.session?.user.id);
  const { data: accounts } = useSocialAccounts(myId);
  const save = useSaveSocialAccount();
  const remove = useRemoveSocialAccount();
  const [platform, setPlatform] = useState<SocialPlatform>('instagram');
  const [handle, setHandle] = useState('');
  const [followers, setFollowers] = useState('');
  const [error, setError] = useState<string | null>(null);

  const add = async () => {
    setError(null);
    if (!handle.trim()) return setError(platform === 'portfolio' ? "Colle l'adresse de ton portfolio." : 'Renseigne ton pseudo.');
    try {
      await save.mutateAsync({ platform, handle, followers: followers ? Number(followers) : null });
      setHandle('');
      setFollowers('');
    } catch (e) {
      setError((e as { message?: string }).message ?? 'Enregistrement impossible.');
    }
  };

  const togglePublic = async (id: string, value: boolean) => {
    await supabase.from('social_accounts').update({ show_public: value }).eq('id', id);
    qc.invalidateQueries({ queryKey: ['social-accounts'] });
  };

  return (
    <Screen scroll>
      <BackBar title="Réseaux & visibilité" overline="Comptes associés" />

      <Card style={{ gap: spacing.xs, backgroundColor: colors.secondarySoft, borderColor: colors.secondarySoft }}>
        <Text style={[typography.bodyStrong, { color: colors.text }]}>Distinction des statuts</Text>
        <Text style={[typography.body, { color: colors.textMuted }]}>
          Un compte « Certifié » a été contrôlé par l'équipe CREW lors d'une vérification Super Créateur. Les liens ajoutés ici restent consultables sans garantie d'audience. La connexion officielle (OAuth) aux plateformes n'est pas encore disponible.
        </Text>
      </Card>

      <Text style={[typography.micro, { color: colors.textMuted }]}>COMPTES ASSOCIÉS · {accounts?.length ?? 0}</Text>
      {(accounts ?? []).map((a) => (
        <Card key={a.id} style={{ gap: spacing.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <Icon name={PLATFORM[a.platform].icon} size={26} color={colors.text} />
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text style={[typography.bodyStrong, { color: colors.text }]}>{PLATFORM[a.platform].label}</Text>
                {a.verified ? <Badge label="Certifié" tone="success" icon="shield-checkmark" /> : <Badge label="Lien manuel" tone="neutral" />}
              </View>
              <Text style={[typography.caption, { color: colors.textMuted }]}>{a.platform === 'portfolio' ? a.handle : `@${a.handle}`}{a.followers != null ? ` · ${a.followers} abonnés (déclaré)` : ''}</Text>
            </View>
            <Icon name="open-outline" size={18} color={colors.textMuted} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={[typography.body, { color: colors.text }]}>Afficher sur mon profil public</Text>
            <Toggle value={a.show_public} onValueChange={(v) => togglePublic(a.id, v)} />
          </View>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            {a.url ? <Button label="Voir" size="sm" variant="secondary" icon="open-outline" onPress={() => Linking.openURL(a.url as string)} /> : null}
            <Button label="Retirer" size="sm" variant="ghost" icon="trash-outline" onPress={() => remove.mutate(a.id)} />
          </View>
        </Card>
      ))}

      <Card style={{ gap: spacing.md }}>
        <Text style={[typography.subtitle, { color: colors.text }]}>Ajouter un compte</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {PLATFORMS.map((p) => <Chip key={p} label={PLATFORM[p].label} icon={PLATFORM[p].icon} selected={platform === p} onPress={() => setPlatform(p)} />)}
        </View>
        <Input
          label={platform === 'portfolio' ? 'Adresse du portfolio' : 'Pseudo ou lien du profil'}
          placeholder={platform === 'portfolio' ? 'monsite.com' : '@tonpseudo'}
          autoCapitalize="none"
          value={handle}
          onChangeText={setHandle}
        />
        {platform !== 'portfolio' ? <Input label="Abonnés (optionnel, déclaratif)" keyboardType="numeric" value={followers} onChangeText={setFollowers} /> : null}
        {error ? <Text style={[typography.body, { color: colors.danger }]}>{error}</Text> : null}
        <Button label="Ajouter" icon="add" onPress={add} loading={save.isPending} />
        <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
          <Badge label="Connexion officielle Instagram · bientôt" tone="neutral" />
          <Badge label="Connexion officielle TikTok · bientôt" tone="neutral" />
        </View>
      </Card>

      <Card style={{ flexDirection: 'row', gap: spacing.md }}>
        <Icon name="lock-closed-outline" size={20} color={colors.secondary} />
        <Text style={[typography.body, { color: colors.textMuted, flex: 1 }]}>Engagement CREW : nous ne publions jamais sur tes réseaux sans ton accord explicite.</Text>
      </Card>
    </Screen>
  );
}
