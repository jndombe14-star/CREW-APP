import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { haversineKm } from '@/lib/format';
import type { Collaboration, Profile } from '@/lib/database.types';

export type ProjectWithHost = Collaboration & {
  profiles: Pick<Profile, 'id' | 'full_name' | 'username' | 'avatar_url' | 'verification_level'> | null;
  distanceKm: number | null;
};

// Open projects, optionally sorted by distance from the active zone and filtered by money mode.
export function useOpenProjects(opts: { lat?: number | null; lng?: number | null; radiusKm?: number; types?: string[]; query?: string }) {
  return useQuery({
    queryKey: ['open-projects', opts],
    queryFn: async () => {
      let q = supabase
        .from('collaborations')
        .select('*, profiles!collaborations_creator_id_fkey(id, full_name, username, avatar_url, verification_level)')
        .eq('status', 'open')
        .order('published_at', { ascending: false })
        .limit(60);
      if (opts.types?.length) q = q.in('collaboration_type', opts.types);
      const { data, error } = await q;
      if (error) throw error;
      let rows = ((data ?? []) as unknown as ProjectWithHost[]).map((p) => ({
        ...p,
        distanceKm:
          opts.lat != null && opts.lng != null && p.latitude != null && p.longitude != null
            ? haversineKm({ latitude: opts.lat, longitude: opts.lng }, { latitude: p.latitude, longitude: p.longitude })
            : null,
      }));
      if (opts.radiusKm != null && opts.lat != null) {
        rows = rows.filter((p) => p.distanceKm == null || p.distanceKm <= (opts.radiusKm as number));
      }
      if (opts.query?.trim()) {
        const needle = opts.query.trim().toLowerCase();
        rows = rows.filter((p) => `${p.title} ${p.description ?? ''} ${p.location ?? ''} ${p.equipment_tags.join(' ')}`.toLowerCase().includes(needle));
      }
      rows.sort((a, b) => (a.distanceKm ?? 1e9) - (b.distanceKm ?? 1e9));
      return rows;
    },
    staleTime: 15_000,
  });
}
