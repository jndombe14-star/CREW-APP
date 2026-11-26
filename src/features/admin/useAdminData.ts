import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import type { Report } from '@/lib/database.types';

export function useAllReports() {
  return useQuery({
    queryKey: ['admin-reports'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('reports')
        .select('*, reporter:profiles!reports_reporter_id_fkey(full_name, username), reported:profiles!reports_reported_profile_id_fkey(full_name, username)')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data as unknown as (Report & {
        reporter: { full_name: string; username: string } | null;
        reported: { full_name: string; username: string } | null;
      })[];
    },
  });
}

export function usePlatformStats() {
  return useQuery({
    queryKey: ['admin-stats'],
    queryFn: async () => {
      const [profiles, proProfiles, creatorProfiles, bookings, collaborations, reports] = await Promise.all([
        supabase.from('profiles').select('id', { count: 'exact', head: true }),
        supabase.from('professional_profiles').select('id', { count: 'exact', head: true }),
        supabase.from('creator_profiles').select('id', { count: 'exact', head: true }),
        supabase.from('bookings').select('id', { count: 'exact', head: true }),
        supabase.from('collaborations').select('id', { count: 'exact', head: true }),
        supabase.from('reports').select('id', { count: 'exact', head: true }),
      ]);
      return {
        profiles: profiles.count ?? 0,
        proProfiles: proProfiles.count ?? 0,
        creatorProfiles: creatorProfiles.count ?? 0,
        bookings: bookings.count ?? 0,
        collaborations: collaborations.count ?? 0,
        reports: reports.count ?? 0,
      };
    },
  });
}

export type PendingVerification = import('@/lib/database.types').VerificationRequest & {
  profiles: { full_name: string; username: string } | null;
  accounts: { id: string; platform: string; handle: string | null; url: string | null; followers: number | null; show_public: boolean }[];
};

export function usePendingVerifications() {
  return useQuery({
    queryKey: ['admin-verifications'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('verification_requests')
        .select('*, profiles(full_name, username)')
        .eq('status', 'pending')
        .order('created_at');
      if (error) throw error;
      const rows = (data ?? []) as unknown as Omit<PendingVerification, 'accounts'>[];
      // Reviewers compare the declared audience with the accounts the applicant linked.
      const ids = [...new Set(rows.map((r) => r.profile_id))];
      const { data: accs } = ids.length
        ? await supabase.from('social_accounts').select('id, profile_id, platform, handle, url, followers, show_public').in('profile_id', ids)
        : { data: [] };
      const byProfile = new Map<string, PendingVerification['accounts']>();
      for (const a of (accs ?? []) as unknown as (PendingVerification['accounts'][number] & { profile_id: string })[]) {
        byProfile.set(a.profile_id, [...(byProfile.get(a.profile_id) ?? []), a]);
      }
      return rows.map((r) => ({ ...r, accounts: byProfile.get(r.profile_id) ?? [] })) as PendingVerification[];
    },
  });
}

export function useSubmittedChallengeEntries() {
  return useQuery({
    queryKey: ['admin-challenge-entries'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('challenge_entries')
        .select('*, challenges(title, reward_xp), profiles!challenge_entries_profile_id_fkey(full_name, username)')
        .eq('status', 'submitted')
        .order('updated_at');
      if (error) throw error;
      return (data ?? []) as unknown as (import('@/lib/database.types').ChallengeEntry & {
        challenges: { title: string; reward_xp: number } | null;
        profiles: { full_name: string; username: string } | null;
      })[];
    },
  });
}
