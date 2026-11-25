import { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { BackBar } from '@/components/BackBar';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Screen } from '@/components/Screen';
import { useCompleteGuide, useGuides } from '@/features/growth/useGrowth';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/theme/useTheme';
import type { AcademyGuide } from '@/lib/database.types';

export default function Guide() {
  const { colors, spacing, typography } = useTheme();
  const router = useRouter();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { data: list } = useGuides();
  const complete = useCompleteGuide();
  const [gained, setGained] = useState<number | null>(null);

  const { data: guide, isLoading } = useQuery({
    queryKey: ['guide', slug],
    enabled: !!slug,
    queryFn: async () => {
      const { data } = await supabase.from('academy_guides').select('*').eq('slug', slug as string).maybeSingle();
      return data as unknown as AcademyGuide | null;
    },
  });

  if (isLoading) return <Screen><ActivityIndicator color={colors.primary} /></Screen>;
  if (!guide) return <Screen><BackBar title="Guide" /><Text style={[typography.body, { color: colors.textMuted }]}>Guide introuvable.</Text></Screen>;
  const done = list?.done.has(guide.id);

  return (
    <Screen scroll>
      <BackBar title={guide.title} overline="CREW Academy" />
      <View style={{ flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap' }}>
        <Badge label={`${guide.duration_min} min de lecture`} tone="neutral" icon="time-outline" />
        <Badge label={`+${guide.reward_xp} XP`} tone="collab" />
      </View>
      <Text style={[typography.headline, { color: colors.text }]}>{guide.title}</Text>
      <Text style={[typography.caption, { color: colors.textMuted }]}>Par {guide.author_name}</Text>
      <Card>
        <Text style={[typography.bodyLg, { color: colors.text, lineHeight: 26 }]}>{guide.body}</Text>
      </Card>
      {gained ? <Text style={[typography.bodyStrong, { color: colors.success }]}>Bravo ! +{gained} XP gagnés 🎉</Text> : null}
      <Button
        label={done ? 'Guide terminé ✓' : "J'ai terminé ce guide"}
        icon="checkmark-done"
        disabled={done}
        loading={complete.isPending}
        onPress={async () => setGained(await complete.mutateAsync(guide.id))}
      />
      <Button label="Lancer un projet inspiré de ce guide" variant="secondary" icon="rocket" onPress={() => router.push('/project/new')} />
    </Screen>
  );
}
