import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';

interface AdWatchProgress {
  adsWatched: number;
  cooldownUntil: number | null; // Timestamp in ms
  isLoading: boolean;
}

const AD_WATCH_REWARD = 8; // $8 for completing 10 ads
const CYCLE_COOLDOWN_MS = 15 * 60 * 1000; // 15 minutes

export const useAdWatchProgress = (userId: string | null) => {
  const [progress, setProgress] = useState<AdWatchProgress>({
    adsWatched: 0,
    cooldownUntil: null,
    isLoading: true,
  });

  // Load progress from database
  const loadProgress = useCallback(async () => {
    if (!userId) {
      setProgress({ adsWatched: 0, cooldownUntil: null, isLoading: false });
      return;
    }

    try {
      const { data, error } = await supabase
        .from('ad_watch_progress')
        .select('ads_watched, cycle_cooldown_until')
        .eq('user_id', userId)
        .maybeSingle();

      if (error) {
        console.error('Error loading ad progress:', error);
        setProgress({ adsWatched: 0, cooldownUntil: null, isLoading: false });
        return;
      }

      if (data) {
        const cooldownUntil = data.cycle_cooldown_until 
          ? new Date(data.cycle_cooldown_until).getTime() 
          : null;
        
        // Check if cooldown has expired
        const now = Date.now();
        const isInCooldown = cooldownUntil && cooldownUntil > now;
        
        setProgress({
          adsWatched: data.ads_watched,
          cooldownUntil: isInCooldown ? cooldownUntil : null,
          isLoading: false,
        });
      } else {
        // No record exists yet - create one
        await supabase.from('ad_watch_progress').insert({
          user_id: userId,
          ads_watched: 0,
        });
        setProgress({ adsWatched: 0, cooldownUntil: null, isLoading: false });
      }
    } catch (err) {
      console.error('Error loading ad progress:', err);
      setProgress({ adsWatched: 0, cooldownUntil: null, isLoading: false });
    }
  }, [userId]);

  // Increment ad watch count
  const incrementAdWatch = useCallback(async (): Promise<{ 
    success: boolean; 
    newCount: number; 
    reward?: number;
    cooldownUntil?: number;
  }> => {
    if (!userId) {
      return { success: false, newCount: 0 };
    }

    try {
      const newCount = progress.adsWatched + 1;
      const now = new Date().toISOString();

      if (newCount >= 10) {
        // Complete cycle - give reward and set cooldown
        const cooldownTime = new Date(Date.now() + CYCLE_COOLDOWN_MS).toISOString();
        
        // Update ad progress - reset to 0 with cooldown
        const { error: updateError } = await supabase
          .from('ad_watch_progress')
          .update({
            ads_watched: 0,
            last_watch_at: now,
            cycle_cooldown_until: cooldownTime,
          })
          .eq('user_id', userId);

        if (updateError) {
          console.error('Error updating ad progress:', updateError);
          return { success: false, newCount: progress.adsWatched };
        }

        // Add reward to balance
        const { data: profile } = await supabase
          .from('profiles')
          .select('balance')
          .eq('id', userId)
          .single();

        if (profile) {
          const newBalance = parseFloat(String(profile.balance || 0)) + AD_WATCH_REWARD;
          await supabase
            .from('profiles')
            .update({ balance: newBalance })
            .eq('id', userId);
        }

        const cooldownMs = Date.now() + CYCLE_COOLDOWN_MS;
        setProgress({
          adsWatched: 0,
          cooldownUntil: cooldownMs,
          isLoading: false,
        });

        return { 
          success: true, 
          newCount: 0, 
          reward: AD_WATCH_REWARD,
          cooldownUntil: cooldownMs 
        };
      } else {
        // Normal increment
        const { error: updateError } = await supabase
          .from('ad_watch_progress')
          .update({
            ads_watched: newCount,
            last_watch_at: now,
          })
          .eq('user_id', userId);

        if (updateError) {
          console.error('Error updating ad progress:', updateError);
          return { success: false, newCount: progress.adsWatched };
        }

        setProgress(prev => ({
          ...prev,
          adsWatched: newCount,
        }));

        return { success: true, newCount };
      }
    } catch (err) {
      console.error('Error incrementing ad watch:', err);
      return { success: false, newCount: progress.adsWatched };
    }
  }, [userId, progress.adsWatched]);

  // Clear cooldown when it expires
  const clearCooldown = useCallback(() => {
    setProgress(prev => ({
      ...prev,
      cooldownUntil: null,
    }));
  }, []);

  // Load on mount or userId change
  useEffect(() => {
    loadProgress();
  }, [loadProgress]);

  return {
    adsWatched: progress.adsWatched,
    cooldownUntil: progress.cooldownUntil,
    isLoading: progress.isLoading,
    incrementAdWatch,
    clearCooldown,
    refreshProgress: loadProgress,
  };
};
