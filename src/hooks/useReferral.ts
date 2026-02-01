import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { getLevelInfo as getLevelInfoFromLib, LEVEL_TIERS as TIERS, LevelTier } from "@/lib/levelSystem";

interface ReferralStats {
  referralCode: string;
  totalReferrals: number;
  referralEarnings: number;
  xp: number;
  level: number;
  isLoading: boolean;
}

// Re-export from levelSystem for backwards compatibility
export type { LevelTier };
export const LEVEL_TIERS = TIERS;
export const getLevelInfo = getLevelInfoFromLib;

export const useReferral = (userId: string | null) => {
  const [stats, setStats] = useState<ReferralStats>({
    referralCode: "",
    totalReferrals: 0,
    referralEarnings: 0,
    xp: 0,
    level: 1,
    isLoading: true,
  });

  useEffect(() => {
    if (userId) {
      loadReferralStats();
      
      // Subscribe to profile changes for real-time XP updates
      const channel = supabase
        .channel(`profile-xp-${userId}`)
        .on('postgres_changes', {
          event: 'UPDATE',
          schema: 'public',
          table: 'profiles',
          filter: `id=eq.${userId}`
        }, (payload) => {
          if (payload.new) {
            const newData = payload.new as { xp?: number; level?: number };
            setStats(prev => ({
              ...prev,
              xp: newData.xp || prev.xp,
              level: newData.level || prev.level,
            }));
          }
        })
        .subscribe();
      
      return () => {
        supabase.removeChannel(channel);
      };
    }
  }, [userId]);

  const loadReferralStats = async () => {
    if (!userId) return;
    
    try {
      const { data: profile } = await supabase
        .from("profiles")
        .select("referral_code, total_referrals, referral_earnings, xp, level")
        .eq("id", userId)
        .single();
      
      if (profile) {
        setStats({
          referralCode: profile.referral_code || `NEXUS-${userId.substring(0, 6).toUpperCase()}`,
          totalReferrals: profile.total_referrals || 0,
          referralEarnings: profile.referral_earnings || 0,
          xp: profile.xp || 0,
          level: profile.level || 1,
          isLoading: false,
        });
      }
    } catch (error) {
      console.error("Failed to load referral stats:", error);
      setStats(prev => ({ ...prev, isLoading: false }));
    }
  };

  const copyReferralCode = async () => {
    try {
      await navigator.clipboard.writeText(stats.referralCode);
      toast.success("Referral code copied!");
    } catch {
      toast.error("Failed to copy code");
    }
  };

  const copyReferralLink = async () => {
    const baseUrl = window.location.origin;
    const referralLink = `${baseUrl}/auth?ref=${stats.referralCode}`;
    
    try {
      await navigator.clipboard.writeText(referralLink);
      toast.success("Referral link copied!");
    } catch {
      toast.error("Failed to copy link");
    }
  };

  const shareReferral = async () => {
    const baseUrl = window.location.origin;
    const referralLink = `${baseUrl}/auth?ref=${stats.referralCode}`;
    const shareText = `Join me on Nexus Exchange and get $10 bonus! Use my code: ${stats.referralCode}`;
    
    if (navigator.share) {
      try {
        await navigator.share({
          title: "Join Nexus Exchange",
          text: shareText,
          url: referralLink,
        });
      } catch (error) {
        // User cancelled or share failed, fallback to copy
        await copyReferralLink();
      }
    } else {
      // Fallback for browsers without Web Share API
      await copyReferralLink();
    }
  };

  return {
    ...stats,
    copyReferralCode,
    copyReferralLink,
    shareReferral,
    levelInfo: getLevelInfo(stats.xp),
  };
};
