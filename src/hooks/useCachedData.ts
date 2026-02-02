import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { HoldingsMap } from '@/types/trading';
import { useEffect } from 'react';

// Cache user profile and holdings - stale for 30 seconds
export const useCachedUserData = (userId: string | null) => {
  const queryClient = useQueryClient();

  // Subscribe to profile balance changes for real-time updates
  useEffect(() => {
    if (!userId) return;

    const channel = supabase
      .channel(`profile-balance-${userId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'profiles',
          filter: `id=eq.${userId}`
        },
        (payload) => {
          // Invalidate cached user data when profile is updated (e.g., balance changed)
          console.log('[Cache] Profile updated, invalidating cache:', payload.new);
          queryClient.invalidateQueries({ queryKey: ['user-data', userId] });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, queryClient]);

  return useQuery({
    queryKey: ['user-data', userId],
    queryFn: async () => {
      if (!userId) return { profile: null, holdings: {} as HoldingsMap, balance: 0 };
      
      const [profileResult, holdingsResult] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', userId).single(),
        supabase.from('holdings').select('*, tokens(*)').eq('user_id', userId)
      ]);
      
      const holdingsMap: HoldingsMap = {};
      if (holdingsResult.data) {
        holdingsResult.data.forEach((h) => {
          holdingsMap[h.token_id] = {
            amount: parseFloat(String(h.amount)),
            buy_price: parseFloat(String(h.buy_price || 0)),
            token: h.tokens
          };
        });
      }
      
      return { 
        profile: profileResult.data,
        balance: profileResult.data ? parseFloat(String(profileResult.data.balance)) : 0,
        holdings: holdingsMap 
      };
    },
    staleTime: 30000, // 30 seconds - don't refetch if fresh
    gcTime: 5 * 60 * 1000, // 5 minutes cache
    enabled: !!userId,
    refetchOnWindowFocus: false,
  });
};

// Cache tokens list
export const useCachedTokens = () => {
  return useQuery({
    queryKey: ['tokens-list'],
    queryFn: async () => {
      const { data } = await supabase
        .from('tokens')
        .select('*')
        .order('market_cap', { ascending: false });
      return data || [];
    },
    staleTime: 10000, // 10 seconds
    gcTime: 60000, // 1 minute
    refetchOnWindowFocus: false,
  });
};

// Cache orderbook data
export const useCachedOrderbook = (tokenId: string | null) => {
  return useQuery({
    queryKey: ['orderbook', tokenId],
    queryFn: async () => {
      if (!tokenId) return { buyOrders: [], sellOrders: [] };
      
      const [buyResult, sellResult] = await Promise.all([
        supabase
          .from('orders')
          .select('*')
          .eq('token_id', tokenId)
          .eq('side', 'buy')
          .eq('status', 'open')
          .order('price', { ascending: false })
          .limit(50),
        supabase
          .from('orders')
          .select('*')
          .eq('token_id', tokenId)
          .eq('side', 'sell')
          .eq('status', 'open')
          .order('price', { ascending: true })
          .limit(50)
      ]);
      
      return {
        buyOrders: buyResult.data || [],
        sellOrders: sellResult.data || []
      };
    },
    staleTime: 5000, // 5 seconds
    gcTime: 30000, // 30 seconds
    enabled: !!tokenId,
    refetchOnWindowFocus: false,
  });
};

// Invalidate user data (call after trades)
export const useInvalidateUserData = () => {
  const queryClient = useQueryClient();
  
  return (userId: string) => {
    queryClient.invalidateQueries({ queryKey: ['user-data', userId] });
  };
};
