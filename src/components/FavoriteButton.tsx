import { Pressable } from 'react-native';
import { Icon } from '@/components/Icon';
import {
  useIsFavoriteCollaboration,
  useIsFavoriteProfile,
  useToggleFavoriteCollaboration,
  useToggleFavoriteProfile,
} from '@/features/favorites/useFavorites';
import { useTheme } from '@/theme/useTheme';

type Props = ({ profileId: string } | { collaborationId: string }) & { boxed?: boolean };

export function FavoriteButton(props: Props) {
  const { colors, radius } = useTheme();
  const isProfile = 'profileId' in props;

  const profileFavorite = useIsFavoriteProfile(isProfile ? props.profileId : undefined);
  const collabFavorite = useIsFavoriteCollaboration(!isProfile ? props.collaborationId : undefined);
  const toggleProfile = useToggleFavoriteProfile();
  const toggleCollab = useToggleFavoriteCollaboration();

  const favoriteId = isProfile ? profileFavorite.data : collabFavorite.data;
  const isPending = isProfile ? toggleProfile.isPending : toggleCollab.isPending;

  const onToggle = () => {
    if (isProfile) {
      toggleProfile.mutate({ profileId: props.profileId, favoriteId: favoriteId ?? null });
    } else {
      toggleCollab.mutate({ collaborationId: props.collaborationId, favoriteId: favoriteId ?? null });
    }
  };

  return (
    <Pressable
      onPress={onToggle}
      disabled={isPending}
      hitSlop={8}
      style={
        props.boxed
          ? { width: 48, height: 48, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceAlt }
          : undefined
      }
    >
      <Icon name={favoriteId ? 'bookmark' : 'bookmark-outline'} size={22} color={favoriteId ? colors.primary : colors.text} />
    </Pressable>
  );
}
