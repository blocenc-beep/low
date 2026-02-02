// Sustainable Staking Pool Mining System Types

export interface StakingInvestment {
  id: string;
  user_id: string;
  amount: number; // Staked amount (after platform fee)
  target_payout: number; // 0 for new model - earnings are variable
  hash_rate: number;
  queue_position: number | null;
  amount_paid: number; // Accumulated earnings
  status: 'pending' | 'partial' | 'completed';
  lock_until: string | null; // Lock period timestamp
  created_at: string;
  completed_at: string | null;
}

export interface InvestmentPool {
  id: string;
  total_invested: number;
  total_paid_out: number;
  pool_balance: number;
  active_queue_count: number;
  global_hash_rate: number;
  last_payout_at: string | null;
  updated_at: string;
  // New fields for sustainable model
  total_platform_revenue?: number;
  pending_distribution?: number;
  last_distribution_at?: string | null;
}

export interface InvestmentPayout {
  id: string;
  investment_id: string;
  recipient_id: string;
  amount: number;
  from_investment_id: string | null;
  created_at: string;
}

export interface PlatformRevenue {
  id: string;
  source: 'trading' | 'card_war' | 'coin_flip' | 'lottery' | 'spread' | 'staking_fee' | 'staking_commission';
  amount: number;
  mining_pool_allocation: number;
  created_at: string;
}

export interface MiningPoolConfig {
  id: string;
  platform_fee_percent: number; // 20%
  pool_allocation_percent: number; // 30%
  min_lock_hours: number; // 24
  max_daily_apy: number; // 2%
  min_daily_apy: number; // 0.5%
  updated_at: string;
}

// Staking result from stake_investment function
export interface StakeResult {
  success: boolean;
  error?: string;
  investment_id?: string;
  staked_amount?: number;
  platform_fee?: number;
  hash_rate?: number;
  lock_until?: string;
  queue_position?: number;
}

// Withdraw result from withdraw_stake function
export interface WithdrawResult {
  success: boolean;
  error?: string;
  principal?: number;
  earnings?: number;
  total_withdrawn?: number;
  lock_until?: string;
}

// Claim result from claim_staking_earnings function
export interface ClaimResult {
  success: boolean;
  error?: string;
  claimed?: number;
}

// Legacy Investment type alias for compatibility
export type Investment = StakingInvestment;

// Calculate hash rate based on amount (100 H/s per $1)
export const getHashRateForAmount = (amount: number): number => {
  return amount * 100;
};

// Format hash rate for display
export const formatHashRate = (hashRate: number): string => {
  if (hashRate >= 1000000) {
    return `${(hashRate / 1000000).toFixed(1)}M H/s`;
  }
  if (hashRate >= 1000) {
    return `${(hashRate / 1000).toFixed(1)}K H/s`;
  }
  return `${hashRate} H/s`;
};

// Calculate estimated daily earnings based on pool stats
export const calculateEstimatedDailyEarnings = (
  userHashRate: number,
  globalHashRate: number,
  pendingDistribution: number,
  platformCommission: number = 0.20
): number => {
  if (globalHashRate <= 0 || userHashRate <= 0) return 0;
  
  const userShare = userHashRate / globalHashRate;
  const distributable = pendingDistribution * (1 - platformCommission);
  
  return distributable * userShare;
};

// Calculate APY estimate based on current pool activity
export const calculateEstimatedAPY = (
  dailyEarnings: number,
  stakedAmount: number
): { min: number; max: number; current: number } => {
  if (stakedAmount <= 0) {
    return { min: 0.5, max: 2.0, current: 0 };
  }
  
  const dailyPercent = (dailyEarnings / stakedAmount) * 100;
  const annualPercent = dailyPercent * 365;
  
  return {
    min: 0.5, // Minimum daily APY
    max: 2.0, // Maximum daily APY
    current: Math.min(2.0, Math.max(0, dailyPercent)),
  };
};

// Format time remaining for lock period
export const formatLockTimeRemaining = (lockUntil: string | null): string => {
  if (!lockUntil) return 'Unlocked';
  
  const lockDate = new Date(lockUntil);
  const now = new Date();
  const diff = lockDate.getTime() - now.getTime();
  
  if (diff <= 0) return 'Unlocked';
  
  const hours = Math.floor(diff / (1000 * 60 * 60));
  const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  
  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }
  return `${minutes}m`;
};

// Check if investment is locked
export const isLocked = (lockUntil: string | null): boolean => {
  if (!lockUntil) return false;
  return new Date(lockUntil) > new Date();
};
