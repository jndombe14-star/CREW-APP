import { Image, Pressable, Share, Text, View } from 'react-native';
import { MIcon } from '@/components/MIcon';
import { CROWD_LABEL } from '@/components/cards/SpotCard';
import { useTheme } from '@/theme/useTheme';
import type { Spot } from '@/lib/database.types';

// Bottom-up black scrim (from-black/60 via-transparent) built from stacked strips: no native gradient dependency.
function Scrim() {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 112 }}>
      {[0.04, 0.08, 0.13, 0.19, 0.26, 0.34, 0.44, 0.55].map((o, i) => (
        <View key={i} style={{ flex: 1, backgroundColor: `rgba(0,0,0,${o})` }} />
      ))}
    </View>
  );
}

// "Spot de création populaire": 176px cover with gradient, ambiance tag, name, rating pill; below: best light,
// crowd, community line and share.
export function SpotFeatureCard({ spot, onOpen }: { spot: Spot; onOpen: () => void }) {
  const { colors, st, shadows } = useTheme();
  const share = async () => {
    try {
      await Share.share({ message: `${spot.name}${spot.zone ? ` — ${spot.zone}` : ''} · spot de création sur CREW` });
    } catch {
      // sharing cancelled / unsupported
    }
  };
  const reviews = spot.review_count ?? 0;

  return (
    <Pressable onPress={onOpen} style={[{ backgroundColor: colors.surfaceLowest, borderRadius: st.radius.xl, overflow: 'hidden' }, shadows.card]}>
      <View style={{ height: 176, backgroundColor: colors.surfaceContainer, justifyContent: 'flex-end' }}>
        {spot.cover_url ? (
          <Image source={{ uri: spot.cover_url }} style={{ position: 'absolute', width: '100%', height: '100%' }} resizeMode="cover" />
        ) : (
          <View style={{ position: 'absolute', width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' }}>
            <MIcon name="photo_camera" size={40} color={colors.outline} />
          </View>
        )}
        <Scrim />
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', paddingHorizontal: st.space.md, paddingBottom: st.space.sm, gap: st.space.xs }}>
          <View style={{ flex: 1 }}>
            {spot.ambiance ? (
              <View style={{ alignSelf: 'flex-start', backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 4, paddingHorizontal: st.space.xs, paddingVertical: 2 }}>
                <Text style={[st.type.labelSm, { color: '#FFFFFF', textTransform: 'uppercase', letterSpacing: 0.8 }]} numberOfLines={1}>
                  {spot.ambiance}
                </Text>
              </View>
            ) : null}
            <Text style={[st.type.headlineSm, { color: '#FFFFFF', marginTop: 2 }]} numberOfLines={2}>
              {spot.name}
            </Text>
          </View>
          {spot.avg_rating ? (
            <View style={{ backgroundColor: colors.primary, borderRadius: st.radius.full, paddingHorizontal: st.space.xs, paddingVertical: 4 }}>
              <Text style={[st.type.labelSm, { color: colors.primaryText }]}>{Number(spot.avg_rating).toFixed(1)} ★</Text>
            </View>
          ) : null}
        </View>
      </View>
      <View style={{ padding: st.space.md, gap: st.space.xs }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: st.space.xs }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: st.space['2xs'], flex: 1 }}>
            <MIcon name="wb_twilight" size={16} color={colors.primary} />
            <Text style={[st.type.bodySm, { color: colors.onSurface, fontFamily: 'PlusJakartaSans_600SemiBold', flexShrink: 1 }]} numberOfLines={2}>
              {spot.best_light ? `Lumière optimale : ${spot.best_light}` : 'Lumière à découvrir'}
            </Text>
          </View>
          {spot.crowd ? <Text style={[st.type.labelSm, { color: colors.secondary }]}>{CROWD_LABEL[spot.crowd] ?? spot.crowd}</Text> : null}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: st.space.xs, borderTopWidth: 1, borderTopColor: colors.surfaceLow }}>
          <Text style={[st.type.labelSm, { color: colors.outline, fontFamily: 'PlusJakartaSans_400Regular', flex: 1 }]}>
            {reviews > 0 ? `${reviews} avis de la communauté` : spot.zone ? `Spot à ${spot.zone}` : 'Sois le premier à y tourner'}
          </Text>
          <Pressable onPress={share} hitSlop={6} style={{ width: 32, height: 32, borderRadius: st.radius.lg, backgroundColor: colors.surfaceLow, alignItems: 'center', justifyContent: 'center' }}>
            <MIcon name="share" size={18} color={colors.onSurface} />
          </Pressable>
        </View>
      </View>
    </Pressable>
  );
}
