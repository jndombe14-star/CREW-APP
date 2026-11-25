import { Text, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { Chip } from '@/components/Chip';
import { Toggle } from '@/components/Toggle';
import { Card } from '@/components/Card';
import { useOwnCreatorProfile } from '@/features/home/useOwnCreatorProfile';
import { useOwnProProfile } from '@/features/home/useOwnProProfile';
import { isAvailableNow } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import { useTheme } from '@/theme/useTheme';

const DURATIONS = [
  { label: '1 h', hours: 1 },
  { label: '3 h', hours: 3 },
  { label: "Jusqu'à ce soir", hours: -1 },
  { label: '24 h', hours: 24 },
];

function untilFor(hours: number): string {
  if (hours > 0) return new Date(Date.now() + hours * 3600_000).toISOString();
  const d = new Date();
  d.setHours(23, 0, 0, 0);
  if (d.getTime() < Date.now() + 3600_000) d.setTime(Date.now() + 3 * 3600_000);
  return d.toISOString();
}

function Row({ title, table, id, flag, until }: { title: string; table: 'creator_profiles' | 'professional_profiles'; id: string; flag: boolean; until: string | null }) {
  const { colors, spacing, typography } = useTheme();
  const qc = useQueryClient();
  const on = isAvailableNow(flag, until);

  const set = async (available: boolean, hours = 3) => {
    await supabase.from(table).update({ is_available: available, available_until: available ? untilFor(hours) : null }).eq('id', id);
    qc.invalidateQueries({ queryKey: [table === 'creator_profiles' ? 'own-creator-profile' : 'own-pro-profile'] });
    qc.invalidateQueries({ queryKey: ['discover'] });
  };

  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ flex: 1 }}>
          <Text style={[typography.bodyStrong, { color: colors.text }]}>{title}</Text>
          <Text style={[typography.caption, { color: on ? colors.success : colors.textMuted }]}>
            {on ? `Disponible${until ? ` jusqu'à ${new Date(until).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : ''}` : 'Indisponible'}
          </Text>
        </View>
        <Toggle value={on} onValueChange={(v) => set(v)} />
      </View>
      {on ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {DURATIONS.map((d) => (
            <Chip key={d.label} label={d.label} onPress={() => set(true, d.hours)} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

// "Disponible maintenant", per space, with an expiry so a forgotten toggle doesn't mislead people.
export function AvailabilityPanel() {
  const { colors, spacing, typography } = useTheme();
  const profile = useAuthStore((s) => s.profile);
  const { data: creator } = useOwnCreatorProfile();
  const { data: pro } = useOwnProProfile();

  const showCreator = profile?.is_collab_mode && creator;
  const showPro = profile?.is_pro_mode && pro;
  if (!showCreator && !showPro) return null;

  return (
    <Card style={{ gap: spacing.md }}>
      <Text style={[typography.subtitle, { color: colors.text }]}>Disponible maintenant</Text>
      <Text style={[typography.caption, { color: colors.textMuted }]}>Active-le pour apparaître en vert sur la carte et dans Découvrir. Il s'éteint tout seul à l'heure choisie.</Text>
      {showCreator ? <Row title="Collaborations" table="creator_profiles" id={creator.id} flag={creator.is_available} until={creator.available_until} /> : null}
      {showPro ? <Row title="Prestations PRO" table="professional_profiles" id={pro.id} flag={pro.is_available} until={pro.available_until} /> : null}
    </Card>
  );
}
