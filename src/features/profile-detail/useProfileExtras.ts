import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import type { Badge, Collaboration, PortfolioItem, SocialAccount } from '@/lib/database.types';

export function useSocialAccounts(profileId?: string) {
  return useQuery({
    queryKey: ['social-accounts', profileId],
    enabled: !!profileId,
    queryFn: async () => {
      const { data, error } = await supabase.from('social_accounts').select('*').eq('profile_id', profileId as string).order('created_at');
      if (error) throw error;
      return (data ?? []) as unknown as SocialAccount[];
    },
  });
}

export function useProfileBadges(profileId?: string) {
  return useQuery({
    queryKey: ['profile-badges', profileId],
    enabled: !!profileId,
    queryFn: async () => {
      const { data, error } = await supabase.from('profile_badges').select('badges(*)').eq('profile_id', profileId as string);
      if (error) throw error;
      return ((data ?? []) as unknown as { badges: Badge | null }[]).map((r) => r.badges).filter(Boolean) as Badge[];
    },
  });
}

export function useProfileStats(profileId?: string) {
  return useQuery({
    queryKey: ['profile-stats', profileId],
    enabled: !!profileId,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('profile_stats', { p_profile: profileId });
      if (error) throw error;
      const row = (data as { collabs_completed: number; hosted_completed: number }[] | null)?.[0];
      return row ?? { collabs_completed: 0, hosted_completed: 0 };
    },
  });
}

export function useLatestOpenNeed(profileId?: string) {
  return useQuery({
    queryKey: ['latest-open-need', profileId],
    enabled: !!profileId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('collaborations')
        .select('*')
        .eq('creator_id', profileId as string)
        .eq('status', 'open')
        .order('published_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data as unknown as Collaboration | null;
    },
  });
}

export type PortfolioWithCredits = PortfolioItem & { portfolio_credits: { role: string | null; profiles: { username: string } | null }[] };

export function usePublicPortfolio(profileId?: string) {
  return useQuery({
    queryKey: ['public-portfolio', profileId],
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

export function useSaveSocialAccount() {
  const qc = useQueryClient();
  const myId = useAuthStore((s) => s.session?.user.id);
  return useMutation({
    mutationFn: async (input: { platform: SocialAccount['platform']; handle: string; followers?: number | null; show_public?: boolean }) => {
      const handle = input.handle.trim().replace(/^@/, '').split('/').filter(Boolean).pop() ?? '';
      const urls: Record<string, string> = {
        instagram: `https://instagram.com/${handle}`,
        tiktok: `https://tiktok.com/@${handle}`,
        youtube: `https://youtube.com/@${handle}`,
        twitch: `https://twitch.tv/${handle}`,
        portfolio: input.handle.trim().startsWith('http') ? input.handle.trim() : `https://${input.handle.trim()}`,
      };
      const { error } = await supabase.from('social_accounts').upsert(
        {
          profile_id: myId,
          platform: input.platform,
          handle: input.platform === 'portfolio' ? input.handle.trim() : handle,
          url: urls[input.platform],
          followers: input.followers ?? null,
          show_public: input.show_public ?? true,
        },
        { onConflict: 'profile_id,platform' }
      );
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['social-accounts'] }),
  });
}

export function useRemoveSocialAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('social_accounts').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['social-accounts'] }),
  });
}
