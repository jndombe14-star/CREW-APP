import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Avatar } from '@/components/Avatar';
import { AvailabilityPanel } from '@/components/AvailabilityPanel';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Icon, IconName } from '@/components/Icon';
import { ProgressBar } from '@/components/ProgressBar';
import { Screen } from '@/components/Screen';
import { TabHeader } from '@/components/TabHeader';
import { LevelCard } from '@/components/profile/ProfileParts';
import { useOwnCreatorProfile } from '@/features/home/useOwnCreatorProfile';
import { useOwnProProfile } from '@/features/home/useOwnProProfile';
import { useProfileBadges, useSocialAccounts } from '@/features/profile-detail/useProfileExtras';
import { usePendingQuotesCount } from '@/features/quotes/useQuotes';
import { useAuthStore } from '@/store/authStore';
import { useTheme } from '@/theme/useTheme';

function MenuRow({ icon, label, hint, onPress, danger }: { icon: IconName; label: string; hint?: string; onPress: () => void; danger?: boolean }) {
  const { colors, spacing, typography } = useTheme();
  return (
    <Pressable onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md }}>
      <Icon name={icon} size={22} color={danger ? colors.danger : colors.secondary} />
      <View style={{ flex: 1 }}>
        <Text style={[typography.bodyStrong, { color: danger ? colors.danger : colors.text }]}>{label}</Text>
        {hint ? <Text style={[typography.caption, { color: colors.textMuted }]}>{hint}</Text> : null}
      </View>
      <Icon name="chevron-forward" size={18} color={colors.textSubtle} />
    </Pressable>
  );
}

export default function ProfileTab() {
  const { colors, spacing, radius, typography } = useTheme();
  const router = useRouter();
  const profile = useAuthStore((s) => s.profile);
  const signOut = useAuthStore((s) => s.signOut);
  const { data: pro } = useOwnProProfile();
  const { data: creator } = useOwnCreatorProfile();
  const { data: accounts } = useSocialAccounts(profile?.id);
  const { data: badges } = useProfileBadges(profile?.id);
  const pendingQuotes = usePendingQuotesCount();

  if (!profile) return null;

  const checks = [
    { label: 'Photo de profil', done: !!profile.avatar_url },
    { label: 'Bio', done: !!profile.bio },
    { label: 'Ville', done: !!profile.city },
    { label: 'Réseau social', done: (accounts?.length ?? 0) > 0 },
    { label: profile.is_collab_mode ? "Centres d'intérêt" : 'Titre pro', done: profile.is_collab_mode ? (creator?.interests.length ?? 0) > 0 : !!pro },
    { label: 'Disponibilités habituelles', done: profile.habitual_availability.length > 0 },
  ];
  const percent = Math.round((checks.filter((c) => c.done).length / checks.length) * 100);
  const missing = checks.filter((c) => !c.done);

  return (
    <Screen scroll noTopInset>
      <TabHeader title="Profil" overline="CREW" />

      <View style={{ flexDirection: 'row', gap: spacing.lg, alignItems: 'center' }}>
        <Pressable onPress={() => router.push('/profile-edit/personal')}>
          <Avatar name={profile.full_name} uri={profile.avatar_url} size={76} />
        </Pressable>
        <View style={{ flex: 1, gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={[typography.title, { color: colors.text, flexShrink: 1 }]}>{profile.full_name}</Text>
            {profile.verification_level !== 'none' ? <Icon name="checkmark-circle" size={20} color={colors.tertiary} /> : null}
          </View>
          <Text style={[typography.body, { color: colors.textMuted }]}>@{profile.username}{profile.city ? ` · ${profile.city}` : ''}</Text>
          <View style={{ flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap' }}>
            {profile.is_collab_mode ? <Badge label="Créateur" tone="collab" /> : null}
            {profile.is_pro_mode ? <Badge label="PRO" tone="pro" /> : null}
            {profile.verification_level === 'super_creator' ? <Badge label="Super Créateur" tone="info" /> : null}
            {profile.verification_level === 'pro' ? <Badge label="PRO vérifié" tone="success" /> : null}
            {profile.is_paused ? <Badge label="Profil en pause" tone="warning" /> : null}
          </View>
        </View>
      </View>
      {profile.bio ? <Text style={[typography.body, { color: colors.text }]}>{profile.bio}</Text> : null}

      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <View style={{ flex: 1 }}><Button label="Modifier mes infos" variant="secondary" icon="create-outline" onPress={() => router.push('/profile-edit/personal')} /></View>
        <View style={{ flex: 1 }}><Button label="Voir mon profil public" variant="ghost" icon="eye-outline" onPress={() => router.push(profile.is_collab_mode ? `/collab/${profile.id}` : `/pro/${profile.id}`)} /></View>
      </View>

      <AvailabilityPanel />

      <Pressable onPress={() => router.push('/challenges')}>
        <LevelCard xp={profile.xp} badges={badges} />
      </Pressable>

      <Card style={{ gap: spacing.sm }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={[typography.bodyStrong, { color: colors.text }]}>Profil complété à {percent} %</Text>
        </View>
        <ProgressBar value={percent / 100} color={percent === 100 ? colors.success : colors.primary} />
        {missing.length > 0 ? <Text style={[typography.caption, { color: colors.textMuted }]}>À compléter : {missing.map((m) => m.label).join(' · ')}</Text> : null}
      </Card>

      {profile.is_pro_mode ? (
        <Card style={{ gap: spacing.xs }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={[typography.subtitle, { color: colors.text }]}>Espace PRO</Text>
            <Pressable onPress={() => router.push('/profile-edit/pro')}><Text style={[typography.labelLg, { color: colors.primary }]}>Modifier</Text></Pressable>
          </View>
          {pro ? (
            <>
              <Text style={[typography.body, { color: colors.text }]}>{pro.headline}</Text>
              {pro.services.map((s) => (
                <Text key={s.id} style={[typography.caption, { color: colors.textMuted }]}>• {s.title}{s.price_amount ? ` — ${s.price_amount} €` : ''}</Text>
              ))}
            </>
          ) : (
            <Text style={[typography.caption, { color: colors.textMuted }]}>Profil pro non complété.</Text>
          )}
        </Card>
      ) : (
        <Button label="Activer l'espace PRO" variant="secondary" icon="briefcase-outline" onPress={() => router.push('/profile-edit/pro')} />
      )}

      {profile.is_collab_mode ? (
        <Card style={{ gap: spacing.xs }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={[typography.subtitle, { color: colors.text }]}>Espace Créateur</Text>
            <Pressable onPress={() => router.push('/profile-edit/collab')}><Text style={[typography.labelLg, { color: colors.primary }]}>Modifier</Text></Pressable>
          </View>
          {creator?.status_message ? <Text style={[typography.body, { color: colors.text }]}>{creator.status_message}</Text> : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
            {(creator?.interests ?? []).map((i) => <Badge key={i} label={i} tone="collab" />)}
          </View>
          {(creator?.interests.length ?? 0) === 0 && !creator?.status_message ? <Text style={[typography.caption, { color: colors.textMuted }]}>Aucun centre d'intérêt renseigné.</Text> : null}
        </Card>
      ) : (
        <Button label="Activer l'espace Créateur" variant="secondary" icon="people-outline" onPress={() => router.push('/profile-edit/collab')} />
      )}

      <Card style={{ paddingVertical: spacing.xs }}>
        <MenuRow icon="albums-outline" label="Mon portfolio & mes projets" onPress={() => router.push('/projects')} />
        <MenuRow icon="receipt-outline" label="Devis & prestations" hint={pendingQuotes ? `${pendingQuotes} en attente` : undefined} onPress={() => router.push('/quotes')} />
        <MenuRow icon="calendar-outline" label="Mes réservations" onPress={() => router.push('/bookings')} />
        <MenuRow icon="bookmark-outline" label="Mes favoris" onPress={() => router.push('/favorites')} />
        <MenuRow icon="film-outline" label="Feed des réalisations" onPress={() => router.push('/feed')} />
        <MenuRow icon="trophy-outline" label="Défis & Academy" onPress={() => router.push('/challenges')} />
      </Card>

      <Card style={{ paddingVertical: spacing.xs }}>
        <MenuRow icon="ribbon-outline" label="Capacités & statuts" hint="Super Créateur, PRO vérifié" onPress={() => router.push('/settings/capabilities')} />
        <MenuRow icon="share-social-outline" label="Réseaux & visibilité" onPress={() => router.push('/settings/social')} />
        <MenuRow icon="shield-checkmark-outline" label="Sécurité & confidentialité" onPress={() => router.push('/settings/security')} />
        <MenuRow icon="document-text-outline" label="Charte de bienveillance" onPress={() => router.push({ pathname: '/legal', params: { doc: 'charter' } })} />
        {profile.is_admin ? <MenuRow icon="construct-outline" label="Administration" onPress={() => router.push('/admin')} /> : null}
        <MenuRow
          icon="log-out-outline"
          label="Se déconnecter"
          danger
          onPress={async () => {
            await signOut();
            router.replace('/welcome');
          }}
        />
      </Card>
      <View style={{ height: radius.sm }} />
    </Screen>
  );
}
