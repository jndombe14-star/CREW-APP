import { Pressable, Text, View } from 'react-native';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { formatDistance, formatWhen } from '@/lib/format';
import { useTheme } from '@/theme/useTheme';
import type { ProjectWithHost } from '@/features/discover/useOpenProjects';

export const TYPE_LABEL: Record<string, string> = {
  free: 'Entraide',
  collaboration: 'Entraide',
  group: 'Entraide',
  exchange: 'Échange de visibilité',
  paid: 'Rémunéré',
};

export function ProjectCard({ project, onOpen }: { project: ProjectWithHost; onOpen: () => void }) {
  const { colors, spacing, typography } = useTheme();
  const placesOpen = Math.max(0, project.team_size - project.accepted_count);
  const distance = formatDistance(project.distanceKm);

  return (
    <Pressable onPress={onOpen}>
      <Card style={{ gap: spacing.sm }}>
        <View style={{ flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap' }}>
          <Badge label={TYPE_LABEL[project.collaboration_type] ?? 'Projet'} tone={project.collaboration_type === 'paid' ? 'success' : 'collab'} />
          {project.content_format ? <Badge label={project.content_format} tone="pro" /> : null}
        </View>
        <Text style={[typography.subtitle, { color: colors.text }]}>{project.title}</Text>
        {project.description ? (
          <Text style={[typography.body, { color: colors.textMuted }]} numberOfLines={3}>
            {project.description}
          </Text>
        ) : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
          {project.location ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Icon name="location-outline" size={14} color={colors.primary} />
              <Text style={[typography.caption, { color: colors.textMuted }]}>
                {project.location}
                {distance ? ` · ${distance}` : ''}
              </Text>
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Icon name="people-outline" size={14} color={colors.secondary} />
            <Text style={[typography.caption, { color: colors.secondary }]}>
              {placesOpen} place{placesOpen > 1 ? 's' : ''} ouverte{placesOpen > 1 ? 's' : ''}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Icon name="calendar-outline" size={14} color={colors.textMuted} />
            <Text style={[typography.caption, { color: colors.textMuted }]}>{formatWhen(project.scheduled_date, project.scheduled_time)}</Text>
          </View>
        </View>
        <Button label="Voir le besoin & postuler" iconRight="arrow-forward" variant="secondary" onPress={onOpen} />
      </Card>
    </Pressable>
  );
}
