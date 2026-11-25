import { Pressable, Text, View } from 'react-native';
import { Avatar } from '@/components/Avatar';
import { AvailabilityDot } from '@/components/AvailabilityDot';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { FavoriteButton } from '@/components/FavoriteButton';
import { Icon } from '@/components/Icon';
import { useCategoryMap } from '@/features/onboarding/useCategories';
import { formatDistance } from '@/lib/format';
import { useTheme } from '@/theme/useTheme';
import type { DiscoverPerson } from '@/lib/database.types';

const LEVEL_LABEL = { beginner: 'Débutant bienvenu', intermediate: 'Intermédiaire', pro: 'Expérimenté' } as const;

type Props = {
  person: DiscoverPerson;
  onOpen: () => void;
  onAction: () => void;
};

export function PersonCard({ person, onOpen, onAction }: Props) {
  const { colors, spacing, radius, typography } = useTheme();
  const categories = useCategoryMap();
  const distance = formatDistance(person.distance_km);
  const firstTag = person.tags[0] ? categories.get(person.tags[0])?.label ?? person.tags[0] : null;
  const isPro = person.kind === 'pro';

  return (
    <Pressable onPress={onOpen}>
      <Card style={{ gap: spacing.md }}>
        <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
          <View>
            <Avatar name={person.full_name} uri={person.avatar_url} size={56} ringColor={person.is_available ? colors.available : undefined} />
            <View style={{ position: 'absolute', right: -2, bottom: -2 }}>
              <AvailabilityDot isAvailable={person.is_available} hasUpcomingBooking={person.has_upcoming_booking} size={12} />
            </View>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Text style={[typography.subtitle, { color: colors.text, flexShrink: 1 }]} numberOfLines={1}>
                {person.full_name}
              </Text>
              {person.verification_level !== 'none' ? <Icon name="checkmark-circle" size={16} color={colors.tertiary} /> : null}
            </View>
            <Text style={[typography.caption, { color: colors.textMuted }]} numberOfLines={1}>
              @{person.username}
              {firstTag ? ` • ${firstTag}` : ''}
            </Text>
          </View>
          {distance ? (
            <View style={{ backgroundColor: colors.secondarySoft, borderRadius: radius.full, paddingVertical: 3, paddingHorizontal: spacing.sm }}>
              <Text style={[typography.label, { color: colors.secondary }]}>{distance}</Text>
            </View>
          ) : null}
        </View>

        {person.headline ? (
          <View style={{ flexDirection: 'row', gap: spacing.sm, backgroundColor: colors.surfaceAlt, borderRadius: radius.md, padding: spacing.md }}>
            <Icon name={isPro ? 'briefcase-outline' : 'location-outline'} size={16} color={colors.primary} />
            <Text style={[typography.body, { color: colors.text, flex: 1 }]} numberOfLines={3}>
              {person.headline}
            </Text>
          </View>
        ) : null}

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
          {isPro ? (
            <>
              {person.price_from != null ? <Badge label={`Dès ${person.price_from} €`} tone="success" /> : null}
              {person.rating ? <Badge label={`★ ${Number(person.rating).toFixed(1)} (${person.review_count})`} tone="neutral" /> : null}
              {person.services_count > 0 ? <Badge label={`${person.services_count} service${person.services_count > 1 ? 's' : ''}`} tone="pro" /> : null}
            </>
          ) : (
            <>
              <Badge label={LEVEL_LABEL[person.experience_level]} tone="collab" />
              {person.equipment.slice(0, 2).map((item) => (
                <Badge key={item} label={item} tone="pro" />
              ))}
            </>
          )}
        </View>

        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <Button label={isPro ? 'Voir les services' : 'Inviter à créer'} icon={isPro ? 'briefcase' : 'rocket'} onPress={onAction} />
          </View>
          <FavoriteButton profileId={person.profile_id} boxed />
        </View>
      </Card>
    </Pressable>
  );
}
