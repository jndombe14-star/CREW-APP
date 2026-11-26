import { Pressable, Text, View } from 'react-native';
import { MIcon } from '@/components/MIcon';
import { formatDistance, formatWhen } from '@/lib/format';
import { useTheme } from '@/theme/useTheme';
import type { ProjectWithHost } from '@/features/discover/useOpenProjects';

const TYPE_TAG: Record<string, string> = { free: 'Entraide', collaboration: 'Entraide', group: 'Entraide', exchange: 'Échange de visibilité', paid: 'Rémunéré' };

// "Besoin ouvert" card: format pill + title + camera tile, description, place • open seats • when, secondary CTA.
export function NeedCard({ project, onOpen }: { project: ProjectWithHost; onOpen: () => void }) {
  const { colors, st, shadows } = useTheme();
  const places = Math.max(0, project.team_size - project.accepted_count);
  const distance = formatDistance(project.distanceKm);
  const tag = project.content_format ?? TYPE_TAG[project.collaboration_type] ?? 'Projet';
  const when = formatWhen(project.scheduled_date, project.scheduled_time);

  return (
    <Pressable onPress={onOpen} style={[{ backgroundColor: colors.surfaceLowest, borderRadius: st.radius.xl, padding: st.space.md, gap: st.space.sm }, shadows.card]}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: st.space.xs }}>
        <View style={{ flex: 1, gap: st.space['2xs'] }}>
          <View style={{ alignSelf: 'flex-start', backgroundColor: colors.primaryFixed, borderRadius: st.radius.full, paddingHorizontal: st.space.xs, paddingVertical: 2 }}>
            <Text style={[st.type.labelSm, { color: colors.onPrimaryFixed }]}>{tag}</Text>
          </View>
          <Text style={[st.type.headlineSm, { color: colors.onSurface }]}>{project.title}</Text>
        </View>
        <View style={{ width: 40, height: 40, borderRadius: st.radius.xl, backgroundColor: colors.secondaryFixed, alignItems: 'center', justifyContent: 'center' }}>
          <MIcon name="videocam" size={20} color={colors.onSecondaryFixed} />
        </View>
      </View>
      {project.description ? (
        <Text style={[st.type.bodyMd, { color: colors.onSurfaceVariant }]} numberOfLines={3}>
          {project.description}
        </Text>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: st.space['2xs'], gap: st.space.xs }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: st.space.xs, flexShrink: 1, flexWrap: 'wrap' }}>
          {project.location ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <MIcon name="location_on" size={16} color={colors.primary} />
              <Text style={[st.type.labelSm, { color: colors.onSurface, fontFamily: 'PlusJakartaSans_600SemiBold' }]}>
                {project.location}
                {distance ? ` · ${distance}` : ''}
              </Text>
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <MIcon name="group" size={16} color={colors.secondary} />
            <Text style={[st.type.labelSm, { color: colors.secondary, fontFamily: 'PlusJakartaSans_600SemiBold' }]}>
              {places} place{places > 1 ? 's' : ''} ouverte{places > 1 ? 's' : ''}
            </Text>
          </View>
        </View>
        <Text style={[st.type.labelSm, { color: colors.outline, fontFamily: 'PlusJakartaSans_400Regular' }]}>{when}</Text>
      </View>
      <View style={{ paddingTop: st.space.xs }}>
        <View style={[{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: st.space['2xs'], backgroundColor: colors.secondary, borderRadius: st.radius.xl, paddingVertical: st.space.xs + 2 }, shadows.card]}>
          <Text style={[st.type.labelLg, { color: '#FFFFFF', fontFamily: 'PlusJakartaSans_700Bold' }]}>Voir le besoin & postuler</Text>
          <MIcon name="arrow_forward" size={18} color="#FFFFFF" />
        </View>
      </View>
    </Pressable>
  );
}
