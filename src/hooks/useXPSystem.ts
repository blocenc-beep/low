import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

// XP values for different actions
export const XP_REWARDS = {
  TRADE_PER_10_VOLUME: 1,     // 1 XP per $10 traded
  DAILY_LOGIN: 5,              // 5 XP for daily login
  COMPLETE_PROFILE: 20,        // 20 XP for completing profile (avatar + name)
  FIRST_DEPOSIT: 30,           // 30 XP for first deposit
  INVITE_FRIEND: 50,           // 50 XP per successful referral
  WIN_LOTTERY: 100,            // 100 XP for winning lottery
  TRADE_STREAK_7_DAYS: 50,     // 50 XP for 7-day trade streak
  FIRST_TRADE: 10,             // 10 XP for first trade
  REACH_100_VOLUME: 25,        // 25 XP for reaching $100 volume
  REACH_1000_VOLUME: 100,      // 100 XP for reaching $1000 volume
  SEND_GIFT: 5,                // 5 XP per gift sent
  MINING_INVEST: 10,           // 10 XP per mining investment
};

// Add XP to user
export const addXP = async (userId: string, amount: number, reason?: string): Promise<boolean> => {
  if (!userId || amount <= 0) return false;
  
  try {
    // Get current XP
    const { data: profile, error: fetchError } = await supabase
      .from("profiles")
      .select("xp, level")
      .eq("id", userId)
      .single();
    
    if (fetchError) {
      console.error("Failed to fetch profile for XP:", fetchError);
      return false;
    }
    
    const currentXP = profile?.xp || 0;
    const newXP = currentXP + amount;
    
    // Calculate new level (simplified: level = floor(sqrt(xp/25)) + 1)
    const newLevel = Math.min(100, Math.floor(Math.pow(newXP / 25, 1/2.2)) + 1);
    
    // Update XP and level
    const { error: updateError } = await supabase
      .from("profiles")
      .update({ xp: newXP, level: newLevel })
      .eq("id", userId);
    
    if (updateError) {
      console.error("Failed to update XP:", updateError);
      return false;
    }
    
    // Show toast notification for significant XP gains
    if (amount >= 5) {
      toast.success(`+${amount} XP earned!`, {
        description: reason || "Keep going!",
        icon: "⚡",
      });
    }
    
    // Check for level up
    const oldLevel = profile?.level || 1;
    if (newLevel > oldLevel) {
      toast.success(`🎉 Level Up! You're now Level ${newLevel}`, {
        description: `Unlocked ${(newLevel * 0.5).toFixed(1)}% trading fee discount!`,
        duration: 5000,
      });
    }
    
    return true;
  } catch (error) {
    console.error("XP update error:", error);
    return false;
  }
};

// Award XP for trading volume
export const awardTradeXP = async (userId: string, volumeUSD: number): Promise<void> => {
  const xpEarned = Math.floor(volumeUSD / 10) * XP_REWARDS.TRADE_PER_10_VOLUME;
  if (xpEarned > 0) {
    await addXP(userId, xpEarned, "Trading activity");
  }
};

// Award XP for daily login
export const awardDailyLoginXP = async (userId: string): Promise<void> => {
  const today = new Date().toDateString();
  const lastLoginKey = `last_login_xp_${userId}`;
  const lastLogin = localStorage.getItem(lastLoginKey);
  
  if (lastLogin !== today) {
    localStorage.setItem(lastLoginKey, today);
    await addXP(userId, XP_REWARDS.DAILY_LOGIN, "Daily login bonus");
  }
};

// Award XP for completing profile (avatar + name)
export const awardProfileXP = async (userId: string): Promise<void> => {
  const profileXPKey = `profile_xp_awarded_${userId}`;
  if (!localStorage.getItem(profileXPKey)) {
    localStorage.setItem(profileXPKey, "true");
    await addXP(userId, XP_REWARDS.COMPLETE_PROFILE, "Profile completed");
  }
};

// Award XP for first deposit
export const awardFirstDepositXP = async (userId: string): Promise<void> => {
  const depositXPKey = `first_deposit_xp_${userId}`;
  if (!localStorage.getItem(depositXPKey)) {
    localStorage.setItem(depositXPKey, "true");
    await addXP(userId, XP_REWARDS.FIRST_DEPOSIT, "First deposit bonus");
  }
};

// Award XP for first trade
export const awardFirstTradeXP = async (userId: string): Promise<void> => {
  const tradeXPKey = `first_trade_xp_${userId}`;
  if (!localStorage.getItem(tradeXPKey)) {
    localStorage.setItem(tradeXPKey, "true");
    await addXP(userId, XP_REWARDS.FIRST_TRADE, "First trade completed");
  }
};

// Award XP for sending gift
export const awardGiftXP = async (userId: string): Promise<void> => {
  await addXP(userId, XP_REWARDS.SEND_GIFT, "Gift sent");
};

// Award XP for mining investment
export const awardMiningXP = async (userId: string): Promise<void> => {
  await addXP(userId, XP_REWARDS.MINING_INVEST, "Mining investment");
};
