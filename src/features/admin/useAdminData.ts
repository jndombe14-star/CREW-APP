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

// ---------------------------------------------------------------- admin console (migration 0035)
export type Dashboard = {
  users: number; new_7d: number; new_30d: number; pros: number; creators: number; verified_pros: number; suspended: number;
  bookings: number; bookings_7d: number; quotes: number; projects: number; projects_open: number; spots: number;
  messages_7d: number; live_positions: number;
  todo: { verifications: number; reports: number; challenges: number };
  signups: { day: string; n: number }[];
  cities: { city: string; n: number }[];
};

export function useAdminDashboard() {
  return useQuery({
    queryKey: ['admin-dashboard'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('admin_dashboard');
      if (error) throw error;
      return data as unknown as Dashboard;
    },
    refetchInterval: 60_000,
  });
}

export type AdminUser = {
  id: string; full_name: string; username: string; avatar_url: string | null; city: string | null; email: string | null;
  verification_level: 'none' | 'super_creator' | 'pro'; xp: number; is_admin: boolean; suspended_at: string | null;
  suspended_reason: string | null; created_at: string; last_sign_in_at: string | null; is_pro: boolean; reports_against: number;
};

export function useAdminUsers(q: string, filter: string) {
  return useQuery({
    queryKey: ['admin-users', q, filter],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('admin_list_users', { p_q: q || null, p_filter: filter, p_limit: 60, p_offset: 0 });
      if (error) throw error;
      return (data ?? []) as AdminUser[];
    },
  });
}

export type AdminUserDetail = {
  profile: AdminUser & { bio: string | null; xp: number; city: string | null; created_at: string };
  email: string | null;
  last_sign_in_at: string | null;
  is_pro: boolean;
  counts: { bookings: number; projects: number; applications: number; messages: number; spots: number; reports_against: number; reports_filed: number };
  reports: { id: string; ref: string; reason: string; status: string; created_at: string }[];
  history: { action: string; details: Record<string, unknown>; created_at: string; admin: string | null }[];
};

export function useAdminUserDetail(id: string | undefined) {
  return useQuery({
    queryKey: ['admin-user', id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('admin_user_detail', { p_id: id });
      if (error) throw error;
      return data as unknown as AdminUserDetail;
    },
  });
}

export type ContentKind = 'spot' | 'portfolio' | 'project' | 'review' | 'spot_review' | 'booking' | 'quote';
export type ContentRow = { id: string; title: string; subtitle: string | null; owner_id: string | null; owner: string | null; created_at: string; image?: string | null; meta?: string | null };

export function useAdminContent(kind: ContentKind, q: string) {
  return useQuery({
    queryKey: ['admin-content', kind, q],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('admin_list_content', { p_kind: kind, p_q: q || null, p_limit: 60 });
      if (error) throw error;
      return (data ?? []) as unknown as ContentRow[];
    },
  });
}

export type AuditRow = {
  id: string; action: string; target_type: string | null; target_id: string | null; details: Record<string, unknown>; created_at: string;
  profiles: { username: string } | null;
};

export function useAuditLog() {
  return useQuery({
    queryKey: ['admin-audit'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('admin_audit_log')
        .select('*, profiles!admin_audit_log_admin_id_fkey(username)')
        .order('created_at', { ascending: false })
        .limit(100);
      if (error) throw error;
      return (data ?? []) as unknown as AuditRow[];
    },
  });
}

export function useAdminChallenges() {
  return useQuery({
    queryKey: ['admin-challenges'],
    queryFn: async () => {
      const { data, error } = await supabase.from('challenges').select('*').order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as (import('@/lib/database.types').Challenge & { active: boolean })[];
    },
  });
}

export function useAdminGuides() {
  return useQuery({
    queryKey: ['admin-guides'],
    queryFn: async () => {
      const { data, error } = await supabase.from('academy_guides').select('*').order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as import('@/lib/database.types').AcademyGuide[];
    },
  });
}
