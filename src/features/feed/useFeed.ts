import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import type { PortfolioItemWithJoins } from '@/lib/database.types';

// Public creations from every profile (creators and pros), newest first.
export function useFeed() {
  return useQuery({
    queryKey: ['feed'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('portfolio_items')
        .select('*, profiles!portfolio_items_profile_id_fkey(*)')
        .eq('visibility', 'public')
        .order('created_at', { ascending: false })
        .limit(60);
      if (error) throw error;
      return (data ?? []) as unknown as PortfolioItemWithJoins[];
    },
  });
}
