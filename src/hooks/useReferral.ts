import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface ReferralStats {
  referralCode: string;
  totalReferrals: number;
  referralEarnings: number;
  xp: number;
  level: number;
  isLoading: boolean;
}

export interface LevelTier {
  level: number;
  title: string;
  xpRequired: number;
  badge: string;
  color: string;
  benefits: string[];
  feeDiscount: number;
}

export const LEVEL_TIERS: LevelTier[] = [
  { 
    level: 1, 
    title: "Beginner", 
    xpRequired: 0, 
    badge: "🌱",
    color: "stone",
    benefits: ["Basic trading access", "Community chat"],
    feeDiscount: 0
  },
  { 
    level: 2, 
    title: "Novice", 
    xpRequired: 100, 
    badge: "🌿",
    color: "slate",
    benefits: ["Market insights", "5% bonus on first deposit"],
    feeDiscount: 0.02
  },
  { 
    level: 3, 
    title: "Trader", 
    xpRequired: 500, 
    badge: "📈",
    color: "blue",
    benefits: ["Priority withdrawal", "0.1% fee discount"],
    feeDiscount: 0.1
  },
  { 
    level: 4, 
    title: "Pro Trader", 
    xpRequired: 1000, 
    badge: "🎯",
    color: "violet",
    benefits: ["Advanced charts", "0.15% fee discount"],
    feeDiscount: 0.15
  },
  { 
    level: 5, 
    title: "Expert", 
    xpRequired: 2500, 
    badge: "⭐",
    color: "amber",
    benefits: ["Priority support", "0.2% fee discount"],
    feeDiscount: 0.2
  },
  { 
    level: 6, 
    title: "Master", 
    xpRequired: 5000, 
    badge: "🏆",
    color: "orange",
    benefits: ["Custom alerts", "0.25% fee discount"],
    feeDiscount: 0.25
  },
  { 
    level: 7, 
    title: "Elite", 
    xpRequired: 10000, 
    badge: "💎",
    color: "cyan",
    benefits: ["VIP badge", "0.3% fee discount", "Early access"],
    feeDiscount: 0.3
  },
  { 
    level: 8, 
    title: "Legend", 
    xpRequired: 25000, 
    badge: "👑",
    color: "purple",
    benefits: ["Exclusive events", "0.35% fee discount"],
    feeDiscount: 0.35
  },
  { 
    level: 9, 
    title: "Whale", 
    xpRequired: 50000, 
    badge: "🐋",
    color: "emerald",
    benefits: ["Personal manager", "0.4% fee discount"],
    feeDiscount: 0.4
  },
  { 
    level: 10, 
    title: "Nexus God", 
    xpRequired: 100000, 
    badge: "🌟",
    color: "gold",
    benefits: ["Ultimate rewards", "0.5% fee discount", "All perks unlocked"],
    feeDiscount: 0.5
  },
];

export const getLevelInfo = (xp: number) => {
  let currentTier = LEVEL_TIERS[0];
  let nextTier = LEVEL_TIERS[1];
  
  for (let i = LEVEL_TIERS.length - 1; i >= 0; i--) {
    if (xp >= LEVEL_TIERS[i].xpRequired) {
      currentTier = LEVEL_TIERS[i];
      nextTier = LEVEL_TIERS[i + 1] || LEVEL_TIERS[i];
      break;
    }
  }
  
  const xpInCurrentLevel = xp - currentTier.xpRequired;
  const xpForNextLevel = nextTier.xpRequired - currentTier.xpRequired;
  const progress = xpForNextLevel > 0 ? (xpInCurrentLevel / xpForNextLevel) * 100 : 100;
  
  return {
    level: currentTier.level,
    title: currentTier.title,
    badge: currentTier.badge,
    nextTitle: nextTier.title,
    nextLevel: nextTier.level,
    xp,
    xpForNext: nextTier.xpRequired,
    progress: Math.min(progress, 100),
  };
};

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
