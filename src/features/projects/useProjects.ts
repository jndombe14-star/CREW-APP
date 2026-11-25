import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import type {
  Application,
  Collaboration,
  CollaborationLogistics,
  CollaborationTask,
  PortfolioItem,
  Profile,
} from '@/lib/database.types';

export type ProjectFull = Collaboration & {
  profiles: Profile | null;
  spots: { id: string; name: string; zone: string | null } | null;
};

export type TeamMember = Application & { profiles: Profile | null };

export function useProject(id?: string) {
  return useQuery({
    queryKey: ['project', id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('collaborations')
        .select('*, profiles!collaborations_creator_id_fkey(*), spots(id, name, zone)')
        .eq('id', id as string)
        .maybeSingle();
      if (error) throw error;
      return data as unknown as ProjectFull | null;
    },
  });
}

// Accepted teammates (visible to the host, the team, and the applicant themselves).
export function useTeam(id?: string) {
  return useQuery({
    queryKey: ['project-team', id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('applications')
        .select('*, profiles(*)')
        .eq('collaboration_id', id as string)
        .eq('status', 'accepted')
        .order('created_at');
      if (error) throw error;
      return (data ?? []) as unknown as TeamMember[];
    },
  });
}

export function useMyApplication(id?: string) {
  const userId = useAuthStore((s) => s.session?.user.id);
  return useQuery({
    queryKey: ['my-application', id, userId],
    enabled: !!id && !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('applications')
        .select('*')
        .eq('collaboration_id', id as string)
        .eq('applicant_id', userId as string)
        .maybeSingle();
      if (error) throw error;
      return data as unknown as Application | null;
    },
  });
}

export type ApplicationWithShowcase = TeamMember & { showcase: PortfolioItem[] };

export function useProjectApplications(id?: string) {
  return useQuery({
    queryKey: ['project-applications', id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('applications')
        .select('*, profiles(*)')
        .eq('collaboration_id', id as string)
        .order('created_at', { ascending: false });
      if (error) throw error;
      const apps = (data ?? []) as unknown as TeamMember[];
      const ids = [...new Set(apps.flatMap((a) => a.showcase_item_ids ?? []))];
      let items: PortfolioItem[] = [];
      if (ids.length) {
        const res = await supabase.from('portfolio_items').select('*').in('id', ids);
        items = (res.data ?? []) as unknown as PortfolioItem[];
      }
      return apps.map((a) => ({ ...a, showcase: items.filter((i) => (a.showcase_item_ids ?? []).includes(i.id)) })) as ApplicationWithShowcase[];
    },
  });
}

export function useMyProjects() {
  const userId = useAuthStore((s) => s.session?.user.id);
  return useQuery({
    queryKey: ['my-projects', userId],
    enabled: !!userId,
    queryFn: async () => {
      const [hosted, joined] = await Promise.all([
        supabase
          .from('collaborations')
          .select('*, applications(id, status, applicant_id, profiles(id, full_name, avatar_url))')
          .eq('creator_id', userId as string)
          .order('created_at', { ascending: false }),
        supabase
          .from('applications')
          .select('*, collaborations(*, profiles!collaborations_creator_id_fkey(id, full_name, avatar_url))')
          .eq('applicant_id', userId as string)
          .order('created_at', { ascending: false }),
      ]);
      if (hosted.error) throw hosted.error;
      if (joined.error) throw joined.error;
      type Hosted = Collaboration & { applications: { id: string; status: string; applicant_id: string; profiles: { id: string; full_name: string; avatar_url: string | null } | null }[] };
      type Joined = Application & { collaborations: (Collaboration & { profiles: { id: string; full_name: string; avatar_url: string | null } | null }) | null };
      return { hosted: (hosted.data ?? []) as unknown as Hosted[], joined: (joined.data ?? []) as unknown as Joined[] };
    },
  });
}

export function useProjectConversation(collaborationId?: string) {
  return useQuery({
    queryKey: ['project-conversation', collaborationId],
    enabled: !!collaborationId,
    queryFn: async () => {
      const { data, error } = await supabase.from('conversations').select('id').eq('collaboration_id', collaborationId as string).maybeSingle();
      if (error) throw error;
      return (data as { id: string } | null)?.id ?? null;
    },
  });
}

export function useLogistics(id?: string, enabled = true) {
  return useQuery({
    queryKey: ['project-logistics', id],
    enabled: !!id && enabled,
    queryFn: async () => {
      const { data, error } = await supabase.from('collaboration_logistics').select('*').eq('collaboration_id', id as string).maybeSingle();
      if (error) throw error;
      return data as unknown as CollaborationLogistics | null;
    },
  });
}

export function useTasks(id?: string, enabled = true) {
  return useQuery({
    queryKey: ['project-tasks', id],
    enabled: !!id && enabled,
    queryFn: async () => {
      const { data, error } = await supabase.from('collaboration_tasks').select('*').eq('collaboration_id', id as string).order('created_at');
      if (error) throw error;
      return (data ?? []) as unknown as CollaborationTask[];
    },
  });
}

export function useCompletions(id?: string, enabled = true) {
  return useQuery({
    queryKey: ['project-completions', id],
    enabled: !!id && enabled,
    queryFn: async () => {
      const { data, error } = await supabase.from('collaboration_completions').select('profile_id').eq('collaboration_id', id as string);
      if (error) throw error;
      return (data ?? []).map((r) => (r as { profile_id: string }).profile_id);
    },
  });
}

export function useProjectMutations(id?: string) {
  const qc = useQueryClient();
  const userId = useAuthStore((s) => s.session?.user.id);
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['project', id] });
    qc.invalidateQueries({ queryKey: ['project-team', id] });
    qc.invalidateQueries({ queryKey: ['project-applications', id] });
    qc.invalidateQueries({ queryKey: ['my-application', id] });
    qc.invalidateQueries({ queryKey: ['my-projects'] });
    qc.invalidateQueries({ queryKey: ['open-projects'] });
    qc.invalidateQueries({ queryKey: ['project-conversation', id] });
    qc.invalidateQueries({ queryKey: ['project-completions', id] });
    qc.invalidateQueries({ queryKey: ['conversations'] });
  };

  return {
    apply: useMutation({
      mutationFn: async (input: { message: string; role: string | null; equipment: string[]; showcase: string[]; certified: boolean }) => {
        const { error } = await supabase.from('applications').insert({
          collaboration_id: id,
          applicant_id: userId,
          message: input.message.trim() || null,
          role: input.role,
          equipment: input.equipment,
          showcase_item_ids: input.showcase,
          availability_certified: input.certified,
        });
        if (error) throw error;
      },
      onSuccess: refresh,
    }),
    withdraw: useMutation({
      mutationFn: async (applicationId: string) => {
        const { error } = await supabase.from('applications').delete().eq('id', applicationId);
        if (error) throw error;
      },
      onSuccess: refresh,
    }),
    review: useMutation({
      mutationFn: async ({ applicationId, status }: { applicationId: string; status: 'accepted' | 'declined' }) => {
        const { error } = await supabase.from('applications').update({ status }).eq('id', applicationId);
        if (error) throw error;
      },
      onSuccess: refresh,
    }),
    confirmTeam: useMutation({
      mutationFn: async () => {
        const { error } = await supabase.rpc('confirm_team', { p_collab: id });
        if (error) throw error;
      },
      onSuccess: refresh,
    }),
    validate: useMutation({
      mutationFn: async () => {
        const { data, error } = await supabase.rpc('validate_collaboration', { p_collab: id });
        if (error) throw error;
        return data as { validated: number; total: number; completed: boolean };
      },
      onSuccess: refresh,
    }),
    cancel: useMutation({
      mutationFn: async () => {
        const { error } = await supabase.from('collaborations').update({ status: 'cancelled' }).eq('id', id as string);
        if (error) throw error;
      },
      onSuccess: refresh,
    }),
  };
}
