import { Linking, Pressable, Text, View } from 'react-native';
import { Avatar } from '@/components/Avatar';
import { AvailabilityDot } from '@/components/AvailabilityDot';
import { Badge } from '@/components/Badge';
import { Card } from '@/components/Card';
import { Icon, IconName } from '@/components/Icon';
import { ProgressBar } from '@/components/ProgressBar';
import { levelFor } from '@/lib/levels';
import { useTheme } from '@/theme/useTheme';
import type { Badge as BadgeRow, Profile, SocialAccount } from '@/lib/database.types';

export function ProfileHeader({
  profile,
  available,
  tagline,
  chips,
}: {
  profile: Profile;
  available: boolean;
  tagline?: string | null;
  chips?: { label: string; tone?: 'pro' | 'collab' | 'success' | 'neutral' | 'info' }[];
}) {
  const { colors, spacing, typography } = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: spacing.lg }}>
      <View>
        <Avatar name={profile.full_name} uri={profile.avatar_url} size={84} ringColor={available ? colors.available : undefined} />
        <View style={{ position: 'absolute', right: 0, bottom: 0 }}>
          <AvailabilityDot isAvailable={available} size={16} />
        </View>
      </View>
      <View style={{ flex: 1, gap: 4, justifyContent: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text style={[typography.title, { color: colors.text, flexShrink: 1 }]} numberOfLines={2}>{profile.full_name}</Text>
          {profile.verification_level !== 'none' ? <Icon name="checkmark-circle" size={20} color={colors.tertiary} /> : null}
        </View>
        <Text style={[typography.body, { color: colors.textMuted }]}>
          @{profile.username}
          {profile.city ? ` · ${profile.city}` : ''}
        </Text>
        {tagline ? <Text style={[typography.caption, { color: colors.success }]}>● {tagline}</Text> : null}
        {chips?.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: 2 }}>
            {chips.map((c) => <Badge key={c.label} label={c.label} tone={c.tone ?? 'neutral'} />)}
          </View>
        ) : null}
      </View>
    </View>
  );
}

export function LevelCard({ xp, badges }: { xp: number; badges?: BadgeRow[] }) {
  const { colors, spacing, typography } = useTheme();
  const level = levelFor(xp);
  return (
    <Card style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Icon name="flame" size={20} color={colors.primary} />
          <Text style={[typography.bodyStrong, { color: colors.text }]}>Niveau {level.level} — {level.name}</Text>
        </View>
        <Badge label="XP" tone="collab" />
      </View>
      <ProgressBar value={level.progress} />
      <Text style={[typography.caption, { color: colors.textMuted }]}>
        {xp} XP CREW{level.next ? ` · objectif ${level.next.name} : ${level.next.min} XP` : ''}
      </Text>
      {badges && badges.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
          {badges.map((b) => <Badge key={b.slug} label={`${b.icon} ${b.label}`} tone="neutral" />)}
        </View>
      ) : null}
    </Card>
  );
}

const PLATFORM: Record<SocialAccount['platform'], { label: string; icon: IconName }> = {
  instagram: { label: 'Instagram', icon: 'logo-instagram' },
  tiktok: { label: 'TikTok', icon: 'logo-tiktok' },
  youtube: { label: 'YouTube', icon: 'logo-youtube' },
  twitch: { label: 'Twitch', icon: 'logo-twitch' },
  portfolio: { label: 'Portfolio', icon: 'link' },
};
export { PLATFORM };

function compact(n: number) {
  return n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n);
}

export function SocialAccountsBlock({ accounts }: { accounts: SocialAccount[] }) {
  const { colors, spacing, radius, typography } = useTheme();
  if (accounts.length === 0) return null;
  return (
    <Card style={{ gap: spacing.sm }}>
      <Text style={[typography.subtitle, { color: colors.text }]}>Audience & réseaux</Text>
      {accounts.map((a) => (
        <Pressable
          key={a.id}
          onPress={() => a.url && Linking.openURL(a.url)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.surfaceAlt, borderRadius: radius.md, padding: spacing.md }}
        >
          <Icon name={PLATFORM[a.platform].icon} size={24} color={colors.text} />
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={[typography.bodyStrong, { color: colors.text }]}>{PLATFORM[a.platform].label}</Text>
              {a.verified ? <Badge label="Certifié" tone="success" icon="shield-checkmark" /> : <Badge label="Lien manuel" tone="neutral" />}
            </View>
            <Text style={[typography.caption, { color: colors.textMuted }]}>{a.platform === 'portfolio' ? a.handle : `@${a.handle}`}</Text>
          </View>
          {a.followers != null ? (
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={[typography.subtitle, { color: colors.text }]}>{compact(a.followers)}</Text>
              <Text style={[typography.micro, { color: colors.textMuted }]}>{a.verified ? 'ABONNÉS' : 'DÉCLARÉS'}</Text>
            </View>
          ) : null}
          <Icon name="open-outline" size={16} color={colors.textMuted} />
        </Pressable>
      ))}
      <Text style={[typography.caption, { color: colors.textMuted }]}>
        « Certifié » = audience contrôlée par l'équipe CREW. Les liens ajoutés manuellement restent consultables, sans garantie d'audience.
      </Text>
    </Card>
  );
}

export function StatsRow({ items }: { items: { value: string; label: string }[] }) {
  const { colors, spacing, radius, typography } = useTheme();
  return (
    <View style={{ flexDirection: 'row', backgroundColor: colors.surfaceAlt, borderRadius: radius.lg, padding: spacing.md }}>
      {items.map((it) => (
        <View key={it.label} style={{ flex: 1, alignItems: 'center', gap: 2 }}>
          <Text style={[typography.title, { color: colors.text }]}>{it.value}</Text>
          <Text style={[typography.caption, { color: colors.textMuted, textAlign: 'center' }]}>{it.label}</Text>
        </View>
      ))}
    </View>
  );
}

export function TagGroup({ title, tags, tone = 'collab' }: { title: string; tags: string[]; tone?: 'collab' | 'pro' | 'neutral' }) {
  const { colors, spacing, typography } = useTheme();
  if (tags.length === 0) return null;
  return (
    <View style={{ gap: spacing.xs }}>
      <Text style={[typography.micro, { color: colors.textMuted }]}>{title}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
        {tags.map((t) => <Badge key={t} label={t} tone={tone} />)}
      </View>
    </View>
  );
}
