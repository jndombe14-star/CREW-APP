import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import type { Message } from '@/lib/database.types';

export type OutgoingMessage = {
  content: string;
  attachment?: { url: string; type: 'image' | 'video' | 'file' } | null;
};

export function useSendMessage(conversationId: string) {
  const queryClient = useQueryClient();
  const queryKey = ['messages', conversationId];

  return useMutation({
    mutationFn: async (input: string | OutgoingMessage) => {
      const senderId = useAuthStore.getState().session?.user.id;
      if (!senderId) throw new Error('Not authenticated');
      const msg: OutgoingMessage = typeof input === 'string' ? { content: input } : input;

      const { data, error } = await supabase
        .from('messages')
        .insert({
          conversation_id: conversationId,
          sender_id: senderId,
          content: msg.content,
          attachment_url: msg.attachment?.url ?? null,
          attachment_type: msg.attachment?.type ?? null,
        })
        .select()
        .single();
      if (error) throw error;
      return data as Message;
    },
    onSuccess: (message) => {
      queryClient.setQueryData<Message[]>(queryKey, (current) => {
        const next = current ?? [];
        if (next.some((m) => m.id === message.id)) return next;
        return [...next, message];
      });
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
    },
  });
}
