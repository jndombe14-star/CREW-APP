import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import type { Spot, SpotPhoto, SpotReview } from '@/lib/database.types';

export function useNearbySpots(lat?: number | null, lng?: number | null, radiusKm = 15) {
  return useQuery({
    queryKey: ['nearby-spots', lat, lng, radiusKm],
    enabled: lat != null && lng != null,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('nearby_spots', { p_lat: lat, p_lng: lng, p_radius_km: radiusKm });
      if (error) throw error;
      return (data ?? []) as Spot[];
    },
  });
}

export function useSpot(id?: string) {
  return useQuery({
    queryKey: ['spot', id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase.from('spots').select('*').eq('id', id as string).maybeSingle();
      if (error) throw error;
      return data as unknown as Spot | null;
    },
  });
}

export function useSpotPhotos(id?: string) {
  return useQuery({
    queryKey: ['spot-photos', id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase.from('spot_photos').select('*').eq('spot_id', id as string).order('created_at');
      if (error) throw error;
      return (data ?? []) as SpotPhoto[];
    },
  });
}

export function useSpotReviews(id?: string) {
  return useQuery({
    queryKey: ['spot-reviews', id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('spot_reviews')
        .select('*, profiles(full_name, avatar_url)')
        .eq('spot_id', id as string)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as (SpotReview & { profiles: { full_name: string; avatar_url: string | null } | null })[];
    },
  });
}

export function useReviewSpot(spotId: string) {
  const qc = useQueryClient();
  const userId = useAuthStore((s) => s.session?.user.id);
  return useMutation({
    mutationFn: async ({ rating, comment }: { rating: number; comment?: string }) => {
      const { error } = await supabase
        .from('spot_reviews')
        .upsert({ spot_id: spotId, reviewer_id: userId, rating, comment: comment?.trim() || null }, { onConflict: 'spot_id,reviewer_id' });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['spot-reviews', spotId] });
      qc.invalidateQueries({ queryKey: ['spot', spotId] });
      qc.invalidateQueries({ queryKey: ['nearby-spots'] });
    },
  });
}

// Alert + save state for one spot.
export function useSpotFlags(spotId?: string) {
  const userId = useAuthStore((s) => s.session?.user.id);
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['spot-flags', spotId, userId],
    enabled: !!spotId && !!userId,
    queryFn: async () => {
      const [alert, fav] = await Promise.all([
        supabase.from('spot_alerts').select('spot_id').eq('spot_id', spotId as string).eq('profile_id', userId as string).maybeSingle(),
        supabase.from('favorites').select('id').eq('favorited_spot_id', spotId as string).eq('owner_id', userId as string).maybeSingle(),
      ]);
      return { alert: !!alert.data, saved: !!fav.data, favoriteId: (fav.data as { id: string } | null)?.id ?? null };
    },
  });

  const toggleAlert = useMutation({
    mutationFn: async () => {
      if (query.data?.alert) await supabase.from('spot_alerts').delete().eq('spot_id', spotId as string).eq('profile_id', userId as string);
      else await supabase.from('spot_alerts').insert({ spot_id: spotId, profile_id: userId });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['spot-flags', spotId] }),
  });

  const toggleSaved = useMutation({
    mutationFn: async () => {
      if (query.data?.favoriteId) await supabase.from('favorites').delete().eq('id', query.data.favoriteId);
      else await supabase.from('favorites').insert({ owner_id: userId, favorited_spot_id: spotId });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['spot-flags', spotId] }),
  });

  return { flags: query.data, toggleAlert, toggleSaved };
}
