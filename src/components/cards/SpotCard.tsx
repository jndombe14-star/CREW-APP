import { Image, Pressable, Text, View } from 'react-native';
import { Badge } from '@/components/Badge';
import { Icon } from '@/components/Icon';
import { formatDistance } from '@/lib/format';
import { useTheme } from '@/theme/useTheme';
import type { Spot } from '@/lib/database.types';

export const CROWD_LABEL = { calm: 'Calme', moderate: 'Modérée', busy: 'Très fréquenté' } as const;

export function SpotCard({ spot, onOpen, width = 260 }: { spot: Spot; onOpen: () => void; width?: number }) {
  const { colors, spacing, radius, typography, shadows } = useTheme();
  const distance = formatDistance(spot.distance_km);

  return (
    <Pressable onPress={onOpen} style={[{ width, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' }, shadows.card]}>
      {spot.cover_url ? (
        <Image source={{ uri: spot.cover_url }} style={{ width: '100%', height: 120 }} />
      ) : (
        <View style={{ height: 96, backgroundColor: colors.secondarySoft, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="camera-outline" size={32} color={colors.secondary} />
        </View>
      )}
      <View style={{ padding: spacing.md, gap: spacing.xs }}>
        <Text style={[typography.bodyStrong, { color: colors.text }]} numberOfLines={2}>
          {spot.name}
        </Text>
        <Text style={[typography.caption, { color: colors.textMuted }]} numberOfLines={1}>
          {[spot.zone, distance].filter(Boolean).join(' · ')}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
          {spot.avg_rating ? <Badge label={`★ ${Number(spot.avg_rating).toFixed(1)} (${spot.review_count})`} tone="neutral" /> : <Badge label="Nouveau" tone="info" />}
          {spot.crowd ? <Badge label={CROWD_LABEL[spot.crowd]} tone="pro" /> : null}
          {spot.active_projects ? <Badge label={`${spot.active_projects} projet${spot.active_projects > 1 ? 's' : ''}`} tone="collab" /> : null}
        </View>
      </View>
    </Pressable>
  );
}
