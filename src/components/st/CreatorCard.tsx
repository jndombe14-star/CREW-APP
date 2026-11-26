import { Image, Pressable, Text, View } from 'react-native';
import { MIcon } from '@/components/MIcon';
import { FavoriteButton } from '@/components/FavoriteButton';
import { Tag } from '@/components/st/Pill';
import { useCategoryMap } from '@/features/onboarding/useCategories';
import { formatDistance, timeAgo } from '@/lib/format';
import { useTheme } from '@/theme/useTheme';
import type { DiscoverPerson } from '@/lib/database.types';

const LEVEL = { beginner: 'Débutant bienvenu', intermediate: 'Niveau 2 Pro', pro: 'Expérimenté' } as const;

// "Creator Card" of the Discover screen: 48px photo + availability dot, name + verified, handle • role,
// distance pill, tinted message box, tags, primary "Inviter à créer" + bookmark.
export function CreatorCard({ person, onOpen, onAction }: { person: DiscoverPerson; onOpen: () => void; onAction: () => void }) {
  const { colors, st, shadows } = useTheme();
  const categories = useCategoryMap();
  const distance = formatDistance(person.distance_km);
  const isPro = person.kind === 'pro';
  const role = person.tags[0] ? categories.get(person.tags[0])?.label ?? person.tags[0] : isPro ? 'PRO' : null;
  const tags: { label: string; tone: 'neutral' | 'secondary' }[] = [];
  if (person.experience_level && !isPro) tags.push({ label: LEVEL[person.experience_level] ?? 'Débutant bienvenu', tone: 'neutral' });
  if (person.accepts?.includes('exchange')) tags.push({ label: 'Échange de rushs', tone: 'secondary' });
  if (isPro && person.price_from != null) tags.push({ label: `Dès ${Math.round(person.price_from)} €`, tone: 'neutral' });
  for (const e of person.equipment.slice(0, 2)) tags.push({ label: e, tone: 'neutral' });

  return (
    <Pressable onPress={onOpen} style={[{ backgroundColor: colors.surfaceLowest, borderRadius: st.radius.xl, padding: st.space.md, gap: st.space.sm, overflow: 'hidden' }, shadows.card]}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: st.space.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: st.space.sm, flex: 1 }}>
          <View style={{ width: 48, height: 48 }}>
            <View style={{ width: 48, height: 48, borderRadius: 24, overflow: 'hidden', backgroundColor: colors.primaryFixed, alignItems: 'center', justifyContent: 'center' }}>
              {person.avatar_url ? (
                <Image source={{ uri: person.avatar_url }} style={{ width: 48, height: 48 }} />
              ) : (
                <Text style={[st.type.headlineSm, { color: colors.onPrimaryFixed }]}>{person.full_name.charAt(0).toUpperCase()}</Text>
              )}
            </View>
            <View
              style={{ position: 'absolute', right: 0, bottom: 0, width: 14, height: 14, borderRadius: 7, backgroundColor: person.is_available ? colors.primary : colors.outline, borderWidth: 2, borderColor: colors.surfaceLowest }}
            />
          </View>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: st.space['2xs'] }}>
              <Text style={[st.type.headlineSm, { color: colors.onSurface, flexShrink: 1 }]} numberOfLines={1}>
                {person.full_name}
              </Text>
              {person.verification_level !== 'none' ? <MIcon name="verified" size={16} color={colors.tertiary} /> : null}
            </View>
            <Text style={[st.type.labelSm, { color: colors.onSurfaceVariant, fontFamily: 'PlusJakartaSans_600SemiBold' }]} numberOfLines={1}>
              @{person.username}
              {role ? ` • ${role}` : ''}
            </Text>
          </View>
        </View>
        {distance ? (
          <View style={{ backgroundColor: colors.secondaryFixed, borderRadius: st.radius.full, paddingHorizontal: st.space.xs, paddingVertical: 4 }}>
            <Text style={[st.type.labelSm, { color: colors.onSecondaryFixed }]}>{distance}</Text>
          </View>
        ) : null}
      </View>

      {person.is_available && person.seen_at ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: st.space['2xs'] }}>
          <MIcon name="my_location" size={12} color={colors.outline} />
          <Text style={[st.type.labelSm, { color: colors.outline, fontFamily: 'PlusJakartaSans_400Regular' }]}>Position approximative · {timeAgo(person.seen_at)}</Text>
        </View>
      ) : null}

      {person.headline ? (
        <View style={{ backgroundColor: colors.surfaceLow, borderRadius: st.radius.lg, padding: st.space.sm, flexDirection: 'row', alignItems: 'flex-start', gap: st.space.xs }}>
          <MIcon name={person.is_available ? 'pin_drop' : 'movie_filter'} size={18} color={person.is_available ? colors.primary : colors.secondary} />
          <Text style={[st.type.bodyMd, { color: colors.onSurface, flex: 1 }]}>{person.headline}</Text>
        </View>
      ) : null}

      {tags.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: st.space['2xs'] }}>
          {tags.map((t) => (
            <Tag key={t.label} label={t.label} tone={t.tone} />
          ))}
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: st.space.sm, paddingTop: st.space.xs }}>
        <Pressable
          onPress={onAction}
          style={[{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: st.space['2xs'], backgroundColor: colors.primary, borderRadius: st.radius.xl, paddingVertical: st.space.xs + 2, paddingHorizontal: st.space.md }, shadows.floating]}
        >
          <Text style={[st.type.labelLg, { color: colors.primaryText, fontFamily: 'PlusJakartaSans_700Bold' }]}>{isPro ? 'Voir le profil' : 'Inviter à créer'}</Text>
          <MIcon name={isPro ? 'arrow_forward' : 'rocket_launch'} size={18} color={colors.primaryText} />
        </Pressable>
        <View style={{ width: 40, height: 40, borderRadius: st.radius.xl, backgroundColor: colors.surfaceLow, alignItems: 'center', justifyContent: 'center' }}>
          <FavoriteButton profileId={person.profile_id} />
        </View>
      </View>
    </Pressable>
  );
}
