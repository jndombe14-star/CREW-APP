import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { pickAndUploadPortfolioMedia } from '@/lib/storage';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import type { PortfolioItem } from '@/lib/database.types';

export type PortfolioWithCredits = PortfolioItem & { portfolio_credits: { role: string | null; profiles: { username: string } | null }[] };

export function usePortfolioOf(profileId?: string) {
  return useQuery({
    queryKey: ['portfolio', profileId],
    enabled: !!profileId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('portfolio_items')
        .select('*, portfolio_credits(role, profiles(username))')
        .eq('profile_id', profileId as string)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as PortfolioWithCredits[];
    },
  });
}

type AddInput = {
  title?: string | null;
  collaborationId?: string | null;
  credits?: { profileId: string; role?: string | null }[];
  visibility?: 'public' | 'crew' | 'private';
};

// Pick a photo/video, upload it, and create the portfolio row (+ co-credits for teammates).
export function useAddPortfolioItem() {
  const qc = useQueryClient();
  const myId = useAuthStore((s) => s.session?.user.id);
  const proProfileId = useAuthStore((s) => s.profile?.is_pro_mode);
  return useMutation({
    mutationFn: async (input: AddInput) => {
      if (!myId) throw new Error('Non connecté');
      const media = await pickAndUploadPortfolioMedia(myId);
      if (!media) return null;
      let professionalProfileId: string | null = null;
      if (proProfileId) {
        const { data } = await supabase.from('professional_profiles').select('id').eq('profile_id', myId).maybeSingle();
        professionalProfileId = (data as { id: string } | null)?.id ?? null;
      }
      const { data, error } = await supabase
        .from('portfolio_items')
        .insert({
          profile_id: myId,
          professional_profile_id: professionalProfileId,
          collaboration_id: input.collaborationId ?? null,
          media_url: media.url,
          media_type: media.mediaType,
          title: input.title ?? null,
          visibility: input.visibility ?? 'public',
        })
        .select('id')
        .single();
      if (error) throw error;
      if (input.credits?.length) {
        await supabase.from('portfolio_credits').insert(input.credits.map((c) => ({ item_id: data.id, profile_id: c.profileId, role: c.role ?? null })));
      }
      return data.id as string;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['portfolio'] });
      qc.invalidateQueries({ queryKey: ['feed'] });
    },
  });
}

export function useUpdatePortfolioVisibility() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, visibility }: { id: string; visibility: 'public' | 'crew' | 'private' }) => {
      const { error } = await supabase.from('portfolio_items').update({ visibility }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['portfolio'] }),
  });
}
