import { TrendingUp, DollarSign, Users, Zap, PieChart, Activity, Clock, Target } from 'lucide-react';
import { Progress } from '@/components/ui/progress';
import type { InvestmentPool } from './types';
import { formatHashRate } from './types';

interface StatsTabProps {
  poolStats: InvestmentPool | null;
  queueCount: number;
  totalInvested: number;
  totalEarned: number;
}

export const StatsTab = ({ poolStats, queueCount, totalInvested, totalEarned }: StatsTabProps) => {
  const poolHealth = poolStats
    ? Math.min(100, (poolStats.pool_balance / Math.max(1, poolStats.total_invested - poolStats.total_paid_out)) * 100)
    : 0;

  const payoutRatio = poolStats && poolStats.total_invested > 0
    ? (poolStats.total_paid_out / poolStats.total_invested) * 100
    : 0;

  return (
    <div className="space-y-6 pb-24">
      {/* Your Stats */}
      <div>
        <h3 className="text-sm font-medium text-muted-foreground mb-3 flex items-center gap-2">
          <Target className="w-4 h-4" />
          Your Statistics
        </h3>

        <div className="grid grid-cols-2 gap-3">
          <div className="bg-card border border-border rounded-xl p-4">
            <div className="text-sm text-muted-foreground mb-1">Your Invested</div>
            <div className="text-2xl font-bold text-foreground">${totalInvested.toFixed(2)}</div>
          </div>
          <div className="bg-card border border-border rounded-xl p-4">
            <div className="text-sm text-muted-foreground mb-1">Your Earned</div>
            <div className="text-2xl font-bold text-emerald-400">${totalEarned.toFixed(2)}</div>
          </div>
        </div>
      </div>

      {/* Global Stats */}
      <div>
        <h3 className="text-sm font-medium text-muted-foreground mb-3 flex items-center gap-2">
          <PieChart className="w-4 h-4" />
          Global Pool Statistics
        </h3>

        <div className="bg-card border border-border rounded-xl p-5 space-y-4">
          {/* Total Invested */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-500/10 flex items-center justify-center">
                <TrendingUp className="w-5 h-5 text-blue-400" />
              </div>
              <div>
                <div className="text-sm text-muted-foreground">Total Invested</div>
                <div className="font-bold text-foreground">
                  ${(poolStats?.total_invested || 0).toLocaleString()}
                </div>
              </div>
            </div>
          </div>

          {/* Total Paid Out */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 flex items-center justify-center">
                <DollarSign className="w-5 h-5 text-emerald-400" />
              </div>
              <div>
                <div className="text-sm text-muted-foreground">Total Paid Out</div>
                <div className="font-bold text-emerald-400">
                  ${(poolStats?.total_paid_out || 0).toLocaleString()}
                </div>
              </div>
            </div>
          </div>

          {/* Active Queue */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/10 flex items-center justify-center">
                <Users className="w-5 h-5 text-amber-400" />
              </div>
              <div>
                <div className="text-sm text-muted-foreground">Active in Queue</div>
                <div className="font-bold text-foreground">{queueCount} investors</div>
              </div>
            </div>
          </div>

          {/* Global Hash Rate */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-purple-500/10 flex items-center justify-center">
                <Zap className="w-5 h-5 text-purple-400" />
              </div>
              <div>
                <div className="text-sm text-muted-foreground">Global Hash Rate</div>
                <div className="font-bold text-foreground">
                  {formatHashRate(poolStats?.global_hash_rate || 0)}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Pool Health */}
      <div>
        <h3 className="text-sm font-medium text-muted-foreground mb-3 flex items-center gap-2">
          <Activity className="w-4 h-4" />
          Pool Health
        </h3>

        <div className="bg-card border border-border rounded-xl p-5 space-y-4">
          {/* Pool Balance */}
          <div>
            <div className="flex justify-between text-sm mb-2">
              <span className="text-muted-foreground">Pool Balance</span>
              <span className="font-medium text-foreground">
                ${(poolStats?.pool_balance || 0).toLocaleString()}
              </span>
            </div>
            <Progress value={poolHealth} className="h-2" />
          </div>

          {/* Payout Ratio */}
          <div>
            <div className="flex justify-between text-sm mb-2">
              <span className="text-muted-foreground">Payout Ratio</span>
              <span className="font-medium text-foreground">{payoutRatio.toFixed(1)}%</span>
            </div>
            <Progress value={payoutRatio} className="h-2" />
            <div className="text-xs text-muted-foreground mt-1">
              ${(poolStats?.total_paid_out || 0).toLocaleString()} of ${(poolStats?.total_invested || 0).toLocaleString()} invested
            </div>
          </div>

          {/* Last Payout */}
          <div className="flex items-center justify-between pt-2 border-t border-border">
            <div className="flex items-center gap-2 text-muted-foreground">
              <Clock className="w-4 h-4" />
              <span className="text-sm">Last Payout</span>
            </div>
            <span className="text-sm font-medium text-foreground">
              {poolStats?.last_payout_at
                ? new Date(poolStats.last_payout_at).toLocaleString()
                : 'No payouts yet'}
            </span>
          </div>
        </div>
      </div>

      {/* Info */}
      <div className="text-center text-xs text-muted-foreground py-4">
        Pool data updates in real-time
      </div>
    </div>
  );
};
