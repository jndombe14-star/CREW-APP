import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';

/** Whether signup currently needs an invite code. Fails open to "no" so a network blip never hides signup. */
export function useBetaStatus() {
  return useQuery({
    queryKey: ['beta-status'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('beta_status');
      if (error) return { invite_required: false };
      return data as unknown as { invite_required: boolean };
    },
    staleTime: 60_000,
  });
}

export async function checkInviteCode(code: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('check_invite_code', { p_code: code });
  return !error && data === true;
}

export async function joinWaitlist(email: string, city: string, note: string): Promise<string | null> {
  const { error } = await supabase.rpc('join_waitlist', { p_email: email.trim(), p_city: city.trim() || null, p_note: note.trim() || null });
  if (!error) return null;
  return error.message.includes('invalid_email') ? 'Adresse e-mail invalide.' : 'Impossible de t’inscrire pour le moment. Réessaie plus tard.';
}

export type BetaCode = {
  id: string; code: string; note: string | null; max_uses: number; uses: number; expires_at: string | null; disabled: boolean; created_at: string;
  redeemed_by: { username: string; at: string }[];
};
export type WaitlistEntry = { id: string; email: string; city: string | null; note: string | null; invited_at: string | null; created_at: string };
export type BetaOverview = { invite_required: boolean; codes: BetaCode[]; waitlist: WaitlistEntry[] };

export function useBetaOverview() {
  return useQuery({
    queryKey: ['admin-beta'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('admin_beta_overview');
      if (error) throw error;
      return data as unknown as BetaOverview;
    },
  });
}
