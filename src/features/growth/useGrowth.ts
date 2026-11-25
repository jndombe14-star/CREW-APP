import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import type { AcademyGuide, Challenge, ChallengeEntry, FeaturedFormat } from '@/lib/database.types';

export function useChallenges() {
  const userId = useAuthStore((s) => s.session?.user.id);
  return useQuery({
    queryKey: ['challenges', userId],
    enabled: !!userId,
    queryFn: async () => {
      const [challenges, entries] = await Promise.all([
        supabase.from('challenges').select('*').eq('active', true).order('kind').order('created_at'),
        supabase.from('challenge_entries').select('*').or(`profile_id.eq.${userId},partner_id.eq.${userId}`),
      ]);
      if (challenges.error) throw challenges.error;
      return {
        challenges: (challenges.data ?? []) as unknown as Challenge[],
        entries: (entries.data ?? []) as unknown as ChallengeEntry[],
      };
    },
  });
}

export function useChallengeActions() {
  const qc = useQueryClient();
  const userId = useAuthStore((s) => s.session?.user.id);
  const refresh = () => qc.invalidateQueries({ queryKey: ['challenges'] });
  return {
    join: useMutation({
      mutationFn: async (challengeId: string) => {
        const { error } = await supabase.from('challenge_entries').insert({ challenge_id: challengeId, profile_id: userId, status: 'joined' });
        if (error) throw error;
      },
      onSuccess: refresh,
    }),
    submit: useMutation({
      mutationFn: async ({ entryId, url, partnerUsername }: { entryId: string; url: string; partnerUsername?: string }) => {
        let partnerId: string | null = null;
        if (partnerUsername?.trim()) {
          const { data } = await supabase.from('profiles').select('id').eq('username', partnerUsername.trim().replace(/^@/, '').toLowerCase()).maybeSingle();
          partnerId = (data as { id: string } | null)?.id ?? null;
        }
        const { error } = await supabase.from('challenge_entries').update({ video_url: url.trim(), status: 'submitted', partner_id: partnerId, updated_at: new Date().toISOString() }).eq('id', entryId);
        if (error) throw error;
      },
      onSuccess: refresh,
    }),
  };
}

export function useGuides() {
  const userId = useAuthStore((s) => s.session?.user.id);
  return useQuery({
    queryKey: ['guides', userId],
    enabled: !!userId,
    queryFn: async () => {
      const [guides, done] = await Promise.all([
        supabase.from('academy_guides').select('*').order('created_at'),
        supabase.from('guide_completions').select('guide_id').eq('profile_id', userId as string),
      ]);
      if (guides.error) throw guides.error;
      return {
        guides: (guides.data ?? []) as unknown as AcademyGuide[],
        done: new Set((done.data ?? []).map((d) => (d as { guide_id: string }).guide_id)),
      };
    },
  });
}

export function useFormats() {
  return useQuery({
    queryKey: ['formats'],
    queryFn: async () => {
      const { data, error } = await supabase.from('featured_formats').select('*').order('sort');
      if (error) throw error;
      return (data ?? []) as unknown as FeaturedFormat[];
    },
  });
}

export function useCompleteGuide() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (guideId: string) => {
      const { data, error } = await supabase.rpc('complete_guide', { p_guide: guideId });
      if (error) throw error;
      return data as number;
    },
    onSuccess: async () => {
      qc.invalidateQueries({ queryKey: ['guides'] });
      qc.invalidateQueries({ queryKey: ['profile-badges'] });
      await useAuthStore.getState().refreshProfile();
    },
  });
}
