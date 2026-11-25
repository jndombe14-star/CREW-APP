import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import type { DiscoverPerson } from '@/lib/database.types';

export type DiscoverParams = {
  kind: 'collab' | 'pro';
  lat?: number | null;
  lng?: number | null;
  radiusKm?: number;
  query?: string;
  onlyAvailable?: boolean;
  accepts?: 'free' | 'exchange' | null;
  category?: string | null;
  limit?: number;
};

export function useDiscover(params: DiscoverParams, enabled = true, refetchMs?: number) {
  return useQuery({
    queryKey: ['discover', params],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('discover_people', {
        p_kind: params.kind,
        p_lat: params.lat ?? null,
        p_lng: params.lng ?? null,
        p_radius_km: params.radiusKm ?? 50,
        p_query: params.query?.trim() ? params.query.trim() : null,
        p_only_available: params.onlyAvailable ?? false,
        p_accepts: params.accepts ?? null,
        p_category: params.category ?? null,
        p_limit: params.limit ?? 60,
      });
      if (error) throw error;
      return (data ?? []) as DiscoverPerson[];
    },
    staleTime: 15_000,
    refetchInterval: refetchMs,
  });
}
