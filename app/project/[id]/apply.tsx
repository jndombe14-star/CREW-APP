import { useState } from 'react';
import { Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Pressable } from 'react-native';
import { BackBar } from '@/components/BackBar';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Checkbox } from '@/components/Checkbox';
import { Chip } from '@/components/Chip';
import { Icon } from '@/components/Icon';
import { Input } from '@/components/Input';
import { PortfolioThumbnail } from '@/components/PortfolioThumbnail';
import { Screen } from '@/components/Screen';
import { usePortfolioOf } from '@/features/portfolio/usePortfolio';
import { useProject, useProjectMutations } from '@/features/projects/useProjects';
import { formatWhen } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import { useTheme } from '@/theme/useTheme';

export default function ApplyToProject() {
  const { colors, spacing, radius, typography } = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const myId = useAuthStore((s) => s.session?.user.id);
  const { data: project } = useProject(id);
  const { data: portfolio } = usePortfolioOf(myId);
  const m = useProjectMutations(id);

  const { data: myGear } = useQuery({
    queryKey: ['my-gear', myId],
    enabled: !!myId,
    queryFn: async () => {
      const { data } = await supabase.from('creator_profiles').select('equipment').eq('profile_id', myId as string).maybeSingle();
      return ((data as { equipment: string[] } | null)?.equipment ?? []) as string[];
    },
  });

  const [role, setRole] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [gear, setGear] = useState<string[]>([]);
  const [customGear, setCustomGear] = useState('');
  const [showcase, setShowcase] = useState<string[]>([]);
  const [certified, setCertified] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ask = useMutation({
    mutationFn: async () => {
      const { data, error: e } = await supabase.rpc('start_conversation', { other_profile_id: project?.creator_id });
      if (e) throw e;
      return data as string;
    },
    onSuccess: (conv) => router.push(`/chat/${conv}`),
  });

  if (!project) return <Screen><BackBar title="Postuler" /></Screen>;

  const gearOptions = [...new Set([...(myGear ?? []), ...project.equipment_tags, ...gear])];
  const toggleGear = (g: string) => setGear((prev) => (prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g]));
  const toggleShowcase = (itemId: string) =>
    setShowcase((prev) => (prev.includes(itemId) ? prev.filter((x) => x !== itemId) : prev.length >= 3 ? prev : [...prev, itemId]));

  const submit = async () => {
    setError(null);
    if (project.roles_needed.length > 0 && !role) return setError('Choisis le rôle pour lequel tu postules.');
    if (!certified) return setError('Certifie ta disponibilité pour envoyer ta candidature.');
    try {
      await m.apply.mutateAsync({ message, role, equipment: gear, showcase, certified });
      router.replace(`/project/${project.id}`);
    } catch (e) {
      const msg = (e as { message?: string }).message ?? '';
      setError(msg.includes('duplicate') ? 'Tu as déjà postulé à ce besoin.' : msg || "Impossible d'envoyer la candidature.");
    }
  };

  const section = (n: number, title: string, aside?: string) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
      <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={[typography.micro, { color: colors.primary }]}>{n}</Text>
      </View>
      <Text style={[typography.subtitle, { color: colors.text, flex: 1 }]}>{title}</Text>
      {aside ? <Text style={[typography.caption, { color: colors.textMuted }]}>{aside}</Text> : null}
    </View>
  );

  return (
    <Screen scroll>
      <BackBar title="Postuler" overline="Candidature" />

      <Card style={{ gap: spacing.xs }}>
        <Text style={[typography.bodyStrong, { color: colors.text }]}>{project.title}</Text>
        <Text style={[typography.caption, { color: colors.textMuted }]}>
          {formatWhen(project.scheduled_date, project.scheduled_time)}
          {project.location ? ` · ${project.location}` : ''}
        </Text>
      </Card>

      {project.roles_needed.length > 0 ? (
        <View style={{ gap: spacing.sm }}>
          {section(1, 'Rôle pour lequel tu postules', 'Obligatoire')}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {project.roles_needed.map((r) => (
              <Chip key={r} label={r} tone="primary" selected={role === r} onPress={() => setRole(r)} />
            ))}
          </View>
        </View>
      ) : null}

      <View style={{ gap: spacing.sm }}>
        {section(2, 'Ton mot de motivation', `${message.length}/300`)}
        <Input multiline placeholder="Pourquoi toi ? Ton style, ton matériel, ton énergie…" value={message} onChangeText={(v) => setMessage(v.slice(0, 300))} />
        <Text style={[typography.caption, { color: colors.primary }]}>Impact maximal en 2–3 phrases.</Text>
      </View>

      <View style={{ gap: spacing.sm }}>
        {section(3, 'Matériel ou compétences apportées', gear.length ? `${gear.length} sélectionné(s)` : undefined)}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {gearOptions.map((g) => (
            <Chip key={g} label={g} selected={gear.includes(g)} onPress={() => toggleGear(g)} />
          ))}
        </View>
        <Input
          placeholder="Ajouter un autre matériel…"
          value={customGear}
          onChangeText={setCustomGear}
          onSubmitEditing={() => {
            if (customGear.trim()) {
              setGear((prev) => [...prev, customGear.trim()]);
              setCustomGear('');
            }
          }}
          right={
            <Pressable
              onPress={() => {
                if (customGear.trim()) {
                  setGear((prev) => [...prev, customGear.trim()]);
                  setCustomGear('');
                }
              }}
            >
              <Icon name="add-circle" size={24} color={colors.primary} />
            </Pressable>
          }
        />
      </View>

      <View style={{ gap: spacing.sm }}>
        {section(4, 'Tes réalisations à mettre en avant', `${showcase.length} sur 3`)}
        {(portfolio?.length ?? 0) === 0 ? (
          <Text style={[typography.body, { color: colors.textMuted }]}>
            Ton portfolio est vide pour l'instant. Ajoute des créations depuis l'onglet Projets pour mieux convaincre.
          </Text>
        ) : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {portfolio?.map((item) => {
              const picked = showcase.includes(item.id);
              return (
                <Pressable key={item.id} onPress={() => toggleShowcase(item.id)} style={{ borderRadius: radius.md, borderWidth: 2, borderColor: picked ? colors.primary : 'transparent' }}>
                  <PortfolioThumbnail item={item} size={100} />
                  {picked ? (
                    <View style={{ position: 'absolute', top: 4, right: 4, backgroundColor: colors.primary, borderRadius: 10, padding: 2 }}>
                      <Icon name="checkmark" size={14} color="#FFF" />
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        )}
      </View>

      <Card>
        <Checkbox checked={certified} onChange={setCertified}>
          <Text style={[typography.body, { color: colors.text }]}>
            Je certifie être disponible {project.scheduled_date ? formatWhen(project.scheduled_date, project.scheduled_time) : 'à la date prévue'}.
          </Text>
        </Checkbox>
      </Card>

      <Card style={{ flexDirection: 'row', gap: spacing.md, backgroundColor: colors.tertiarySoft, borderColor: colors.tertiarySoft }}>
        <Icon name="heart" size={20} color={colors.tertiary} />
        <Text style={[typography.body, { color: colors.text, flex: 1 }]}>Esprit CREW : la sélection est basée sur l'envie et la complémentarité créative, pas sur un CV.</Text>
      </Card>

      {error ? <Text style={[typography.body, { color: colors.danger }]}>{error}</Text> : null}
      <Button label="Envoyer ma candidature" icon="rocket" onPress={submit} loading={m.apply.isPending} />
      <Button label="Poser une question en amont" variant="secondary" icon="chatbubble-outline" onPress={() => ask.mutate()} loading={ask.isPending} />
      <Badge label="Tu peux retirer ta candidature à tout moment tant qu'elle est en attente." tone="neutral" />
    </Screen>
  );
}
