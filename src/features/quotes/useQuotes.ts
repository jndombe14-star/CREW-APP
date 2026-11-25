import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import type { Quote } from '@/lib/database.types';

export type QuoteRow = Quote & {
  professional_profiles: { id: string; profile_id: string; headline: string; profiles: { full_name: string; avatar_url: string | null } | null } | null;
  client: { id: string; full_name: string; avatar_url: string | null } | null;
};

export function useMyProProfileId() {
  const userId = useAuthStore((s) => s.session?.user.id);
  return useQuery({
    queryKey: ['my-pro-id', userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data } = await supabase.from('professional_profiles').select('id').eq('profile_id', userId as string).maybeSingle();
      return (data as { id: string } | null)?.id ?? null;
    },
  });
}

export function useQuotes() {
  const userId = useAuthStore((s) => s.session?.user.id);
  return useQuery({
    queryKey: ['quotes', userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('quotes')
        .select('*, professional_profiles(id, profile_id, headline, profiles(full_name, avatar_url)), client:profiles!quotes_client_id_fkey(id, full_name, avatar_url)')
        .order('created_at', { ascending: false });
      if (error) throw error;
      const rows = (data ?? []) as unknown as QuoteRow[];
      return {
        sent: rows.filter((q) => q.client_id === userId),
        received: rows.filter((q) => q.professional_profiles?.profile_id === userId),
      };
    },
  });
}

export function usePendingQuotesCount() {
  const { data } = useQuotes();
  return (data?.received ?? []).filter((q) => q.status === 'requested').length;
}

export function useQuoteActions() {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: ['quotes'] });
  return {
    send: useMutation({
      mutationFn: async (i: { id: string; amount: number; note: string; validUntil: string | null }) => {
        const { error } = await supabase.rpc('send_quote', { p_quote: i.id, p_amount: i.amount, p_note: i.note || null, p_valid_until: i.validUntil });
        if (error) throw error;
      },
      onSuccess: refresh,
    }),
    respond: useMutation({
      mutationFn: async (i: { id: string; action: 'decline' | 'accept' | 'refuse' | 'cancel' }) => {
        const { error } = await supabase.rpc('respond_quote', { p_quote: i.id, p_action: i.action });
        if (error) throw error;
      },
      onSuccess: refresh,
    }),
  };
}
