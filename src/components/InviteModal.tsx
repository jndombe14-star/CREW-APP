import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { Input } from '@/components/Input';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import { useTheme } from '@/theme/useTheme';

type Props = { visible: boolean; onClose: () => void; target: { id: string; name: string } | null };

// "Inviter à créer": a first message to someone, optionally attached to one of my open projects.
export function InviteModal({ visible, onClose, target }: Props) {
  const { colors, spacing, radius, typography } = useTheme();
  const router = useRouter();
  const myId = useAuthStore((s) => s.session?.user.id);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { data: myProjects } = useQuery({
    queryKey: ['my-open-projects', myId],
    enabled: visible && !!myId,
    queryFn: async () => {
      const { data, error: qError } = await supabase
        .from('collaborations')
        .select('id, title')
        .eq('creator_id', myId as string)
        .eq('status', 'open')
        .order('created_at', { ascending: false });
      if (qError) throw qError;
      return (data ?? []) as { id: string; title: string }[];
    },
  });

  useEffect(() => {
    if (visible) {
      setProjectId(null);
      setError(null);
      setMessage(`Salut ${target?.name.split(' ')[0] ?? ''} ! Tu serais dispo pour créer quelque chose ensemble ?`);
    }
  }, [visible, target?.id]);

  const send = async () => {
    if (!target) return;
    setSending(true);
    setError(null);
    const { data: convId, error: convError } = await supabase.rpc('start_conversation', { other_profile_id: target.id });
    if (convError || !convId) {
      setSending(false);
      setError(convError?.message.includes('blocked') ? 'Impossible de contacter ce profil.' : "Impossible de démarrer la conversation.");
      return;
    }
    const project = myProjects?.find((p) => p.id === projectId);
    const { error: msgError } = await supabase.from('messages').insert({
      conversation_id: convId,
      sender_id: myId,
      content: message.trim() || 'Invitation à créer',
      kind: project ? 'invite' : 'text',
      meta: project ? { collaboration_id: project.id, title: project.title } : null,
    });
    setSending(false);
    if (msgError) {
      setError(msgError.message);
      return;
    }
    onClose();
    router.push(`/chat/${convId as string}`);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' }} onPress={onClose}>
        <Pressable
          onPress={() => undefined}
          style={{ backgroundColor: colors.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: spacing.lg, gap: spacing.md, maxHeight: '85%' }}
        >
          <Text style={[typography.title, { color: colors.text }]}>Inviter {target?.name}</Text>
          <Input multiline value={message} onChangeText={setMessage} />
          {myProjects && myProjects.length > 0 ? (
            <View style={{ gap: spacing.xs }}>
              <Text style={[typography.label, { color: colors.textMuted }]}>Joindre un de mes besoins (optionnel)</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                  {myProjects.map((p) => (
                    <Chip key={p.id} label={p.title} selected={projectId === p.id} onPress={() => setProjectId(projectId === p.id ? null : p.id)} />
                  ))}
                </View>
              </ScrollView>
            </View>
          ) : null}
          {error ? <Text style={[typography.body, { color: colors.danger }]}>{error}</Text> : null}
          <Button label="Envoyer l'invitation" icon="send" onPress={send} loading={sending} />
        </Pressable>
      </Pressable>
    </Modal>
  );
}
