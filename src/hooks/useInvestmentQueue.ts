import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import type { Investment, InvestmentPool, InvestmentPayout } from '@/components/trading/mining/types';
import { getMultiplierForAmount, getHashRateForAmount } from '@/components/trading/mining/types';

const POOL_ID = '00000000-0000-0000-0000-000000000001';

export const useInvestmentQueue = (userId: string | null) => {
  const [myInvestments, setMyInvestments] = useState<Investment[]>([]);
  const [poolStats, setPoolStats] = useState<InvestmentPool | null>(null);
  const [recentPayouts, setRecentPayouts] = useState<InvestmentPayout[]>([]);
  const [queueCount, setQueueCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isInvesting, setIsInvesting] = useState(false);

  // Load user's investments
  const loadMyInvestments = useCallback(async () => {
    if (!userId) return;

    const { data, error } = await supabase
      .from('investment_queue')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (!error && data) {
      setMyInvestments(data as Investment[]);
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

  // Load queue count
  const loadQueueCount = useCallback(async () => {
    const { count, error } = await supabase
      .from('investment_queue')
      .select('*', { count: 'exact', head: true })
      .in('status', ['pending', 'partial']);

    if (!error && count !== null) {
      setQueueCount(count);
    }
  }, []);

  // Initial load
  useEffect(() => {
    const loadAll = async () => {
      setIsLoading(true);
      await Promise.all([
        loadMyInvestments(),
        loadPoolStats(),
        loadRecentPayouts(),
        loadQueueCount(),
      ]);
      setIsLoading(false);
    };

    loadAll();
  }, [loadMyInvestments, loadPoolStats, loadRecentPayouts, loadQueueCount]);

  // Real-time subscriptions
  useEffect(() => {
    const poolChannel = supabase
      .channel('investment_pool_changes')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'investment_pool' },
        () => {
          loadPoolStats();
        }
      )
      .subscribe();

    const queueChannel = supabase
      .channel('investment_queue_changes')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'investment_queue' },
        () => {
          loadMyInvestments();
          loadQueueCount();
        }
      )
      .subscribe();

    const payoutsChannel = supabase
      .channel('investment_payouts_changes')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'investment_payouts' },
        () => {
          loadRecentPayouts();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(poolChannel);
      supabase.removeChannel(queueChannel);
      supabase.removeChannel(payoutsChannel);
    };
  }, [loadPoolStats, loadMyInvestments, loadRecentPayouts, loadQueueCount]);

  // Make investment
  const invest = useCallback(async (amount: number, balance: number, onBalanceChange?: (newBalance: number) => void) => {
    if (!userId) {
      toast.error('Please login to invest');
      return false;
    }

    if (amount < 1) {
      toast.error('Minimum investment is $1');
      return false;
    }

    if (balance < amount) {
      toast.error('Insufficient balance');
      return false;
    }

    setIsInvesting(true);

    try {
      const multiplier = getMultiplierForAmount(amount);
      const targetPayout = amount * multiplier;
      const hashRate = getHashRateForAmount(amount);

      const { data, error } = await supabase.rpc('process_investment', {
        p_user_id: userId,
        p_amount: amount,
        p_target_payout: targetPayout,
        p_hash_rate: hashRate,
      });

      if (error) throw error;

      const result = data as { success: boolean; error?: string; queue_position?: number };

      if (!result.success) {
        toast.error(result.error || 'Investment failed');
        return false;
      }

      // Update local balance
      const newBalance = balance - amount;
      onBalanceChange?.(newBalance);

      toast.success(`Investment successful! Queue position: #${result.queue_position}`);
      
      // Reload data
      await Promise.all([
        loadMyInvestments(),
        loadPoolStats(),
        loadQueueCount(),
      ]);

      return true;
    } catch (err) {
      console.error('Investment error:', err);
      toast.error('Investment failed. Please try again.');
      return false;
    } finally {
      setIsInvesting(false);
    }
  }, [userId, loadMyInvestments, loadPoolStats, loadQueueCount]);

  // Withdraw earnings
  const withdraw = useCallback(async (investmentId: string, onBalanceChange?: (delta: number) => void) => {
    if (!userId) return false;

    try {
      const { data, error } = await supabase.rpc('withdraw_investment_earnings', {
        p_user_id: userId,
        p_investment_id: investmentId,
      });

      if (error) throw error;

      const result = data as { success: boolean; error?: string; withdrawn?: number };

      if (!result.success) {
        toast.error(result.error || 'Withdrawal failed');
        return false;
      }

      toast.success(`Withdrawn $${result.withdrawn?.toFixed(2)}`);
      await loadMyInvestments();
      return true;
    } catch (err) {
      console.error('Withdrawal error:', err);
      toast.error('Withdrawal failed');
      return false;
    }
  }, [userId, loadMyInvestments]);

  // Calculate totals
  const totalInvested = myInvestments.reduce((sum, inv) => sum + inv.amount, 0);
  const totalEarned = myInvestments.reduce((sum, inv) => sum + inv.amount_paid, 0);
  const activeInvestments = myInvestments.filter(inv => inv.status !== 'completed');
  const completedInvestments = myInvestments.filter(inv => inv.status === 'completed');

  return {
    myInvestments,
    activeInvestments,
    completedInvestments,
    poolStats,
    recentPayouts,
    queueCount,
    isLoading,
    isInvesting,
    totalInvested,
    totalEarned,
    invest,
    withdraw,
    refresh: () => Promise.all([
      loadMyInvestments(),
      loadPoolStats(),
      loadRecentPayouts(),
      loadQueueCount(),
    ]),
  };
};
