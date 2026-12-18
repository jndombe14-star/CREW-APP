import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { uniqueTopic } from '@/lib/realtime';
import { useAuthStore } from '@/store/authStore';
import type { ConversationRow } from '@/lib/database.types';

export type ConversationPreview = ConversationRow;

export function useConversations() {
  const userId = useAuthStore((s) => s.session?.user.id);
  const qc = useQueryClient();

  const query = useQuery({
    queryKey: ['conversations', userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('list_conversations');
      if (error) throw error;
      return (data ?? []) as ConversationRow[];
    },
    refetchInterval: 20_000,
  });

  // New messages (RLS only lets us see our own conversations) refresh the list live.
  useEffect(() => {
    if (!userId) return;
    const channel = supabase
      .channel(uniqueTopic(`inbox:${userId}`))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, () => {
        qc.invalidateQueries({ queryKey: ['conversations', userId] });
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, qc]);

  return query;
}

export function useUnreadMessagesCount() {
  const { data } = useConversations();
  return (data ?? []).reduce((sum, c) => sum + (c.unread_count ?? 0), 0);
}
