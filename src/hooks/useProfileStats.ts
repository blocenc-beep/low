import { useState, useEffect, useCallback, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { extractDominantColor } from "@/lib/imageCompression";
import { getLevelInfo } from "@/lib/levelSystem";
import { awardDailyLoginXP } from "@/hooks/useXPSystem";

interface ProfileStats {
  userName: string;
  username: string;
  bio: string;
  avatarUrl: string | null;
  avatarBgColor: string | null;
  email: string;
  xp: number;
  level: number;
  balance: number;
  holdingsCount: number;
  tradesCount: number;
  followersCount: number;
  followingCount: number;
  isLoading: boolean;
}

const AVATAR_COLOR_CACHE_KEY = "avatar_color_";
const PROFILE_CACHE_KEY = "profile_stats_";
const CACHE_DURATION = 5 * 60 * 1000; // 5 minutes

export const useProfileStats = (userId: string | null, enabled: boolean) => {
  const [stats, setStats] = useState<ProfileStats>({
    userName: "User",
    username: "",
    bio: "",
    avatarUrl: null,
    avatarBgColor: null,
    email: "",
    xp: 0,
    level: 1,
    balance: 0,
    holdingsCount: 0,
    tradesCount: 0,
    followersCount: 0,
    followingCount: 0,
    isLoading: true,
  });

  const hasLoadedRef = useRef(false);
  const subscriptionRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  // Load cached avatar color immediately
  useEffect(() => {
    if (userId) {
      const cachedColor = localStorage.getItem(`${AVATAR_COLOR_CACHE_KEY}${userId}`);
      if (cachedColor) {
        setStats(prev => ({ ...prev, avatarBgColor: cachedColor }));
      }
    }
  }, [userId]);

  const loadStats = useCallback(async () => {
    if (!userId || !enabled) return;
    
    // Prevent duplicate loads
    if (hasLoadedRef.current) return;
    hasLoadedRef.current = true;

    try {
      // Check cache first
      const cachedData = sessionStorage.getItem(`${PROFILE_CACHE_KEY}${userId}`);
      if (cachedData) {
        const { data, timestamp } = JSON.parse(cachedData);
        if (Date.now() - timestamp < CACHE_DURATION) {
          setStats(prev => ({
            ...prev,
            ...data,
            isLoading: false,
          }));
          return;
        }
      }

      // Award daily login XP (only once per session)
      const dailyXPKey = `daily_xp_${userId}_${new Date().toDateString()}`;
      if (!sessionStorage.getItem(dailyXPKey)) {
        awardDailyLoginXP(userId);
        sessionStorage.setItem(dailyXPKey, "true");
      }

      // Single RPC call for all stats - using raw query since RPC types may not be generated yet
      const { data: profileData, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single();

      if (error) throw error;

      // Get counts separately (faster than RPC for now)
      const [holdingsResult, tradesResult, followersResult, followingResult] = await Promise.all([
        supabase.from('holdings').select('id', { count: 'exact', head: true }).eq('user_id', userId),
        supabase.from('trades').select('id', { count: 'exact', head: true }).or(`buyer_id.eq.${userId},seller_id.eq.${userId}`),
        supabase.from('friendships').select('id', { count: 'exact', head: true }).eq('addressee_id', userId).eq('status', 'accepted'),
        supabase.from('friendships').select('id', { count: 'exact', head: true }).eq('requester_id', userId).eq('status', 'accepted'),
      ]);

      const displayName = profileData?.full_name || profileData?.email?.split('@')[0] || 'User';
      
      const newStats = {
        userName: displayName,
        username: profileData?.username || '',
        bio: profileData?.bio || '',
        avatarUrl: profileData?.avatar_url || null,
        email: profileData?.email || '',
        xp: profileData?.xp || 0,
        level: profileData?.level || 1,
        balance: profileData?.balance || 0,
        holdingsCount: holdingsResult.count || 0,
        tradesCount: tradesResult.count || 0,
        followersCount: followersResult.count || 0,
        followingCount: followingResult.count || 0,
      };

      // Extract avatar color (cached)
      let avatarBgColor = stats.avatarBgColor;
      if (profileData?.avatar_url) {
        const cachedColor = localStorage.getItem(`${AVATAR_COLOR_CACHE_KEY}${userId}`);
        if (cachedColor) {
          avatarBgColor = cachedColor;
        } else {
          const color = await extractDominantColor(profileData.avatar_url);
          if (color) {
            avatarBgColor = `rgb(${color.r}, ${color.g}, ${color.b})`;
            localStorage.setItem(`${AVATAR_COLOR_CACHE_KEY}${userId}`, avatarBgColor);
          }
        }
      }

      setStats(prev => ({
        ...prev,
        ...newStats,
        avatarBgColor,
        isLoading: false,
      }));

      // Cache the result
      sessionStorage.setItem(`${PROFILE_CACHE_KEY}${userId}`, JSON.stringify({
        data: newStats,
        timestamp: Date.now(),
      }));

    } catch (error) {
      console.error("Failed to load profile stats:", error);
      setStats(prev => ({ ...prev, isLoading: false }));
    }
  }, [userId, enabled]);

  // Load stats when enabled
  useEffect(() => {
    if (enabled && userId) {
      loadStats();
    }
  }, [enabled, userId, loadStats]);

  // Lazy realtime subscription - only subscribe when sheet is open
  useEffect(() => {
    if (!enabled || !userId) {
      // Cleanup when disabled
      if (subscriptionRef.current) {
        supabase.removeChannel(subscriptionRef.current);
        subscriptionRef.current = null;
      }
      return;
    }

    // Only create subscription if not already exists
    if (!subscriptionRef.current) {
      subscriptionRef.current = supabase
        .channel(`profile-stats-${userId}`)
        .on('postgres_changes', {
          event: 'UPDATE',
          schema: 'public',
          table: 'profiles',
          filter: `id=eq.${userId}`
        }, (payload) => {
          if (payload.new) {
            const newData = payload.new as Record<string, unknown>;
            setStats(prev => ({
              ...prev,
              xp: (newData.xp as number) || prev.xp,
              level: (newData.level as number) || prev.level,
              balance: (newData.balance as number) || prev.balance,
              userName: (newData.full_name as string) || prev.userName,
              bio: (newData.bio as string) || prev.bio,
              avatarUrl: (newData.avatar_url as string) || prev.avatarUrl,
            }));
          }
        })
        .subscribe();
    }

    return () => {
      if (subscriptionRef.current) {
        supabase.removeChannel(subscriptionRef.current);
        subscriptionRef.current = null;
      }
    };
  }, [enabled, userId]);

  // Reset load flag when disabled
  useEffect(() => {
    if (!enabled) {
      hasLoadedRef.current = false;
    }
  }, [enabled]);

  const refreshStats = useCallback(() => {
    hasLoadedRef.current = false;
    sessionStorage.removeItem(`${PROFILE_CACHE_KEY}${userId}`);
    loadStats();
  }, [userId, loadStats]);

  const updateAvatarColor = useCallback((color: string) => {
    if (userId) {
      localStorage.setItem(`${AVATAR_COLOR_CACHE_KEY}${userId}`, color);
      setStats(prev => ({ ...prev, avatarBgColor: color }));
    }
  }, [userId]);

  const levelInfo = getLevelInfo(stats.xp);

  return {
    ...stats,
    levelInfo,
    refreshStats,
    updateAvatarColor,
  };
};
