import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import type { 
  StakingInvestment, 
  InvestmentPool, 
  InvestmentPayout,
  PlatformRevenue,
  StakeResult,
  WithdrawResult,
  ClaimResult 
} from '@/components/trading/mining/types';

const POOL_ID = '00000000-0000-0000-0000-000000000001';

export const useStakingPool = (userId: string | null) => {
  const [myStakes, setMyStakes] = useState<StakingInvestment[]>([]);
  const [poolStats, setPoolStats] = useState<InvestmentPool | null>(null);
  const [recentPayouts, setRecentPayouts] = useState<InvestmentPayout[]>([]);
  const [recentRevenue, setRecentRevenue] = useState<PlatformRevenue[]>([]);
  const [stakerCount, setStakerCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isStaking, setIsStaking] = useState(false);

  // Load user's stakes
  const loadMyStakes = useCallback(async () => {
    if (!userId) return;

    const { data, error } = await supabase
      .from('investment_queue')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (!error && data) {
      setMyStakes(data as StakingInvestment[]);
    }
  }, [userId]);

  // Load pool stats
  const loadPoolStats = useCallback(async () => {
    const { data, error } = await supabase
      .from('investment_pool')
      .select('*')
      .eq('id', POOL_ID)
      .single();

    if (!error && data) {
      setPoolStats(data as InvestmentPool);
    }
  }, []);

  // Load recent payouts
  const loadRecentPayouts = useCallback(async () => {
    const { data, error } = await supabase
      .from('investment_payouts')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(20);

    if (!error && data) {
      setRecentPayouts(data as InvestmentPayout[]);
    }
  }, []);

  // Load recent platform revenue (for transparency)
  const loadRecentRevenue = useCallback(async () => {
    const { data, error } = await supabase
      .from('platform_revenue')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50);

    if (!error && data) {
      setRecentRevenue(data as PlatformRevenue[]);
    }
  }, []);

  // Load staker count
  const loadStakerCount = useCallback(async () => {
    const { count, error } = await supabase
      .from('investment_queue')
      .select('*', { count: 'exact', head: true })
      .in('status', ['pending', 'partial']);

    if (!error && count !== null) {
      setStakerCount(count);
    }
  }, []);

  // Initial load
  useEffect(() => {
    const loadAll = async () => {
      setIsLoading(true);
      await Promise.all([
        loadMyStakes(),
        loadPoolStats(),
        loadRecentPayouts(),
        loadRecentRevenue(),
        loadStakerCount(),
      ]);
      setIsLoading(false);
    };

    loadAll();
  }, [loadMyStakes, loadPoolStats, loadRecentPayouts, loadRecentRevenue, loadStakerCount]);

  // Real-time subscriptions
  useEffect(() => {
    const poolChannel = supabase
      .channel('staking_pool_changes')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'investment_pool' },
        () => {
          loadPoolStats();
        }
      )
      .subscribe();

    const stakesChannel = supabase
      .channel('staking_queue_changes')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'investment_queue' },
        () => {
          loadMyStakes();
          loadStakerCount();
        }
      )
      .subscribe();

    const payoutsChannel = supabase
      .channel('staking_payouts_changes')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'investment_payouts' },
        () => {
          loadRecentPayouts();
          loadMyStakes(); // Refresh to show new earnings
        }
      )
      .subscribe();

    const revenueChannel = supabase
      .channel('platform_revenue_changes')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'platform_revenue' },
        () => {
          loadRecentRevenue();
          loadPoolStats();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(poolChannel);
      supabase.removeChannel(stakesChannel);
      supabase.removeChannel(payoutsChannel);
      supabase.removeChannel(revenueChannel);
    };
  }, [loadPoolStats, loadMyStakes, loadRecentPayouts, loadRecentRevenue, loadStakerCount]);

  // Stake investment (new sustainable model)
  const stake = useCallback(async (
    amount: number, 
    balance: number, 
    onBalanceChange?: (newBalance: number) => void
  ) => {
    if (!userId) {
      toast.error('Please login to stake');
      return false;
    }

    if (amount < 10) {
      toast.error('Minimum stake is $10');
      return false;
    }

    if (balance < amount) {
      toast.error('Insufficient balance');
      return false;
    }

    setIsStaking(true);

    try {
      const { data, error } = await supabase.rpc('stake_investment', {
        p_user_id: userId,
        p_amount: amount,
      });

      if (error) throw error;

      const result = data as unknown as StakeResult;

      if (!result.success) {
        toast.error(result.error || 'Staking failed');
        return false;
      }

      // Update local balance
      const newBalance = balance - amount;
      onBalanceChange?.(newBalance);

      toast.success(
        `Staked $${result.staked_amount?.toFixed(2)} (Fee: $${result.platform_fee?.toFixed(2)})`
      );
      
      // Reload data
      await Promise.all([
        loadMyStakes(),
        loadPoolStats(),
        loadStakerCount(),
      ]);

      return true;
    } catch (err) {
      console.error('Staking error:', err);
      toast.error('Staking failed. Please try again.');
      return false;
    } finally {
      setIsStaking(false);
    }
  }, [userId, loadMyStakes, loadPoolStats, loadStakerCount]);

  // Withdraw stake (principal + earnings)
  const withdrawStake = useCallback(async (
    investmentId: string, 
    onBalanceChange?: (newBalance: number, oldBalance: number) => void
  ) => {
    if (!userId) return false;

    try {
      const { data, error } = await supabase.rpc('withdraw_stake', {
        p_user_id: userId,
        p_investment_id: investmentId,
      });

      if (error) throw error;

      const result = data as unknown as WithdrawResult;

      if (!result.success) {
        if (result.lock_until) {
          const lockDate = new Date(result.lock_until);
          toast.error(`Stake locked until ${lockDate.toLocaleTimeString()}`);
        } else {
          toast.error(result.error || 'Withdrawal failed');
        }
        return false;
      }

      toast.success(
        `Withdrew $${result.total_withdrawn?.toFixed(2)} (Principal: $${result.principal?.toFixed(2)}, Earnings: $${result.earnings?.toFixed(2)})`
      );
      
      await loadMyStakes();
      return true;
    } catch (err) {
      console.error('Withdrawal error:', err);
      toast.error('Withdrawal failed');
      return false;
    }
  }, [userId, loadMyStakes]);

  // Claim earnings only (keep stake active)
  const claimEarnings = useCallback(async (
    investmentId: string,
    onBalanceChange?: (delta: number) => void
  ) => {
    if (!userId) return false;

    try {
      const { data, error } = await supabase.rpc('claim_staking_earnings', {
        p_user_id: userId,
        p_investment_id: investmentId,
      });

      if (error) throw error;

      const result = data as unknown as ClaimResult;

      if (!result.success) {
        toast.error(result.error || 'Claim failed');
        return false;
      }

      toast.success(`Claimed $${result.claimed?.toFixed(2)} in earnings`);
      onBalanceChange?.(result.claimed || 0);
      await loadMyStakes();
      return true;
    } catch (err) {
      console.error('Claim error:', err);
      toast.error('Claim failed');
      return false;
    }
  }, [userId, loadMyStakes]);

  // Calculate totals
  const activeStakes = myStakes.filter(s => s.status !== 'completed');
  const completedStakes = myStakes.filter(s => s.status === 'completed');
  const totalStaked = activeStakes.reduce((sum, s) => sum + s.amount, 0);
  const totalEarnings = activeStakes.reduce((sum, s) => sum + s.amount_paid, 0);
  const totalHashRate = activeStakes.reduce((sum, s) => sum + s.hash_rate, 0);

  // Calculate revenue by source for transparency
  const revenueBySource = recentRevenue.reduce((acc, rev) => {
    const source = rev.source;
    if (!acc[source]) {
      acc[source] = { total: 0, poolAllocation: 0 };
    }
    acc[source].total += rev.amount;
    acc[source].poolAllocation += rev.mining_pool_allocation;
    return acc;
  }, {} as Record<string, { total: number; poolAllocation: number }>);

  return {
    myStakes,
    activeStakes,
    completedStakes,
    poolStats,
    recentPayouts,
    recentRevenue,
    revenueBySource,
    stakerCount,
    isLoading,
    isStaking,
    totalStaked,
    totalEarnings,
    totalHashRate,
    stake,
    withdrawStake,
    claimEarnings,
    refresh: () => Promise.all([
      loadMyStakes(),
      loadPoolStats(),
      loadRecentPayouts(),
      loadRecentRevenue(),
      loadStakerCount(),
    ]),
  };
};

// Keep legacy hook name for backward compatibility
export const useInvestmentQueue = useStakingPool;
