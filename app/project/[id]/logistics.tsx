import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { BackBar } from '@/components/BackBar';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Chip } from '@/components/Chip';
import { DateField } from '@/components/DateField';
import { Icon } from '@/components/Icon';
import { Input } from '@/components/Input';
import { LocationField, type LocationValue } from '@/components/LocationField';
import { Screen } from '@/components/Screen';
import { SectionHeader } from '@/components/SectionHeader';
import { useLogistics, useProject, useTasks, useTeam } from '@/features/projects/useProjects';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import { useTheme } from '@/theme/useTheme';
import { safeBack } from '@/lib/nav';

type Step = { time: string; title: string; note?: string; highlight?: boolean };

export default function Logistics() {
  const { colors, spacing, typography } = useTheme();
  const router = useRouter();
  const qc = useQueryClient();
  const { id } = useLocalSearchParams<{ id: string }>();
  const myId = useAuthStore((s) => s.session?.user.id);
  const { data: project } = useProject(id);
  const { data: existing } = useLogistics(id);
  const { data: tasks } = useTasks(id);
  const { data: team } = useTeam(id);

  const [name, setName] = useState('');
  const [place, setPlace] = useState<LocationValue>({ address: '', latitude: null, longitude: null });
  const [transit, setTransit] = useState('');
  const [date, setDate] = useState<Date | null>(null);
  const [time, setTime] = useState<Date | null>(null);
  const [steps, setSteps] = useState<Step[]>([]);
  const [taskText, setTaskText] = useState('');
  const [assignee, setAssignee] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (existing) {
      setName(existing.meeting_name ?? '');
      setPlace({ address: existing.address, latitude: existing.latitude, longitude: existing.longitude });
      setTransit(existing.transit_note ?? '');
      setSteps(existing.schedule ?? []);
      if (existing.meeting_at) {
        const d = new Date(existing.meeting_at);
        setDate(d);
        setTime(d);
      }
    } else if (project?.scheduled_date) {
      setDate(new Date(`${project.scheduled_date}T12:00:00`));
    }
  }, [existing?.collaboration_id, project?.scheduled_date]);

  if (!project) return <Screen><BackBar title="Logistique" /></Screen>;
  if (project.creator_id !== myId) return <Screen><BackBar title="Logistique" /><Text style={[typography.body, { color: colors.textMuted }]}>Réservé à l'organisateur.</Text></Screen>;

  const save = async () => {
    setError(null);
    if (!place.address.trim()) return setError('Indique le point de rendez-vous exact.');
    let meetingAt: string | null = null;
    if (date) {
      const d = new Date(date);
      if (time) d.setHours(time.getHours(), time.getMinutes(), 0, 0);
      meetingAt = d.toISOString();
    }
    setSaving(true);
    const { error: e } = await supabase.from('collaboration_logistics').upsert(
      {
        collaboration_id: project.id,
        meeting_name: name.trim() || null,
        address: place.address.trim(),
        latitude: place.latitude,
        longitude: place.longitude,
        transit_note: transit.trim() || null,
        meeting_at: meetingAt,
        schedule: steps.filter((s) => s.title.trim()),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'collaboration_id' }
    );
    setSaving(false);
    if (e) return setError(e.message);
    qc.invalidateQueries({ queryKey: ['project-logistics', id] });
    qc.invalidateQueries({ queryKey: ['messages'] });
    safeBack(router, `/project/${project.id}`);
  };

  const addTask = async () => {
    if (!taskText.trim()) return;
    await supabase.from('collaboration_tasks').insert({ collaboration_id: project.id, equipment: taskText.trim(), assignee_id: assignee });
    setTaskText('');
    qc.invalidateQueries({ queryKey: ['project-tasks', id] });
  };
  const removeTask = async (taskId: string) => {
    await supabase.from('collaboration_tasks').delete().eq('id', taskId);
    qc.invalidateQueries({ queryKey: ['project-tasks', id] });
  };

  const people = [{ id: project.creator_id, name: 'Moi (hôte)' }, ...(team ?? []).map((t) => ({ id: t.applicant_id, name: t.profiles?.full_name ?? '?' }))];

  return (
    <Screen scroll>
      <BackBar title="Logistique & rendez-vous" overline={project.title} />
      <Text style={[typography.body, { color: colors.textMuted }]}>
        L'adresse exacte n'est visible que par l'équipe confirmée. Enregistrer poste une carte « Rendez-vous fixé » dans la discussion du projet.
      </Text>

      <Input label="Nom du point de rendez-vous" placeholder="Ex : Devant le café de la Roquette" value={name} onChangeText={setName} />
      <LocationField value={place} onChange={setPlace} />
      <Input label="Accès / transports" placeholder="Ex : Métro Bastille (lignes 1, 5, 8)" value={transit} onChangeText={setTransit} />
      <DateField label="Date" mode="date" value={date} onChange={setDate} />
      <DateField label="Heure de rendez-vous" mode="time" value={time} onChange={setTime} />

      <View style={{ gap: spacing.sm }}>
        <SectionHeader title="Déroulé du tournage" actionLabel="+ Étape" onAction={() => setSteps((s) => [...s, { time: '', title: '' }])} />
        {steps.map((s, i) => (
          <Card key={i} style={{ gap: spacing.sm }}>
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <View style={{ width: 90 }}>
                <Input placeholder="17h45" value={s.time} onChangeText={(v) => setSteps((all) => all.map((x, j) => (j === i ? { ...x, time: v } : x)))} />
              </View>
              <View style={{ flex: 1 }}>
                <Input placeholder="Accueil & préparation" value={s.title} onChangeText={(v) => setSteps((all) => all.map((x, j) => (j === i ? { ...x, title: v } : x)))} />
              </View>
              <Pressable onPress={() => setSteps((all) => all.filter((_, j) => j !== i))} style={{ justifyContent: 'center' }}>
                <Icon name="trash-outline" size={20} color={colors.danger} />
              </Pressable>
            </View>
            <Input placeholder="Détail (optionnel)" value={s.note ?? ''} onChangeText={(v) => setSteps((all) => all.map((x, j) => (j === i ? { ...x, note: v } : x)))} />
            <Chip label="Moment clé (golden hour…)" selected={!!s.highlight} onPress={() => setSteps((all) => all.map((x, j) => (j === i ? { ...x, highlight: !x.highlight } : x)))} />
          </Card>
        ))}
      </View>

      <Button label="Enregistrer & prévenir l'équipe" icon="checkmark" onPress={save} loading={saving} />
      {error ? <Text style={[typography.body, { color: colors.danger }]}>{error}</Text> : null}

      <View style={{ gap: spacing.sm }}>
        <SectionHeader title="Matériel & tâches réparties" />
        {(tasks ?? []).map((t) => (
          <Card key={t.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md }}>
            <View style={{ flex: 1 }}>
              <Text style={[typography.bodyStrong, { color: colors.text }]}>{t.equipment}</Text>
              <Text style={[typography.caption, { color: colors.textMuted }]}>{people.find((p) => p.id === t.assignee_id)?.name ?? 'Non assigné'}</Text>
            </View>
            <Pressable onPress={() => removeTask(t.id)}><Icon name="close-circle-outline" size={22} color={colors.textMuted} /></Pressable>
          </Card>
        ))}
        <Input placeholder="Ex : Sony FX3 + Ronin, batteries chargées" value={taskText} onChangeText={setTaskText} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {people.map((p) => <Chip key={p.id} label={p.name} selected={assignee === p.id} onPress={() => setAssignee(assignee === p.id ? null : p.id)} />)}
        </View>
        <Button label="Ajouter la tâche" variant="secondary" icon="add" onPress={addTask} />
      </View>
    </Screen>
  );
}
