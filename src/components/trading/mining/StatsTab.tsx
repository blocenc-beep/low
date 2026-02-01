import { TrendingUp, DollarSign, Users, Zap, PieChart, Activity, Clock, Target, Server, Cpu, BarChart3 } from 'lucide-react';
import { Progress } from '@/components/ui/progress';
import type { InvestmentPool } from './types';
import { formatHashRate } from './types';
import { MiningParticles, AnimatedHashRate } from './MiningVisuals';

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

  const roi = totalInvested > 0 ? ((totalEarned / totalInvested) * 100) : 0;

  return (
    <div className="space-y-6 pb-24">
      {/* Your Mining Stats */}
      <div>
        <h3 className="text-sm font-medium text-muted-foreground mb-3 flex items-center gap-2">
          <Target className="w-4 h-4 text-primary" />
          Your Mining Statistics
        </h3>

        <div className="relative bg-gradient-to-br from-primary/10 via-primary/5 to-transparent border border-primary/20 rounded-2xl p-5 overflow-hidden">
          <MiningParticles isActive={totalInvested > 0} intensity={0.3} />
          
          <div className="relative z-10 grid grid-cols-3 gap-4">
            <div className="text-center">
              <div className="text-xs text-muted-foreground mb-1">Invested</div>
              <div className="text-2xl font-bold text-foreground">${totalInvested.toFixed(0)}</div>
            </div>
            <div className="text-center">
              <div className="text-xs text-muted-foreground mb-1">Mined</div>
              <div className="text-2xl font-bold text-emerald-400">${totalEarned.toFixed(2)}</div>
            </div>
            <div className="text-center">
              <div className="text-xs text-muted-foreground mb-1">ROI</div>
              <div className={`text-2xl font-bold ${roi > 0 ? 'text-emerald-400' : 'text-foreground'}`}>
                {roi.toFixed(1)}%
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Global Mining Pool */}
      <div>
        <h3 className="text-sm font-medium text-muted-foreground mb-3 flex items-center gap-2">
          <Server className="w-4 h-4 text-amber-400" />
          Global Mining Pool
        </h3>

        <div className="relative bg-gradient-to-br from-zinc-900 via-zinc-900 to-zinc-800 border border-zinc-700 rounded-2xl p-5 overflow-hidden">
          <MiningParticles isActive={true} intensity={0.4} />
          
          <div className="relative z-10 space-y-4">
            {/* Hash Rate - Featured */}
            <div className="flex items-center justify-between p-4 bg-black/30 rounded-xl">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-amber-500/20 flex items-center justify-center">
                  <Zap className="w-6 h-6 text-amber-400" />
                </div>
                <div>
                  <div className="text-sm text-zinc-400">Global Hash Rate</div>
                  <AnimatedHashRate 
                    value={poolStats?.global_hash_rate || 0} 
                    className="text-xl font-bold text-amber-400"
                  />
                </div>
              </div>
              <Cpu className="w-8 h-8 text-zinc-600" />
            </div>

            {/* Stats Grid */}
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-black/30 rounded-xl p-4">
                <div className="flex items-center gap-2 text-zinc-400 mb-2">
                  <TrendingUp className="w-4 h-4 text-blue-400" />
                  <span className="text-xs">Total Invested</span>
                </div>
                <div className="text-xl font-bold text-foreground">
                  ${(poolStats?.total_invested || 0).toLocaleString()}
                </div>
              </div>

              <div className="bg-black/30 rounded-xl p-4">
                <div className="flex items-center gap-2 text-zinc-400 mb-2">
                  <DollarSign className="w-4 h-4 text-emerald-400" />
                  <span className="text-xs">Total Mined</span>
                </div>
                <div className="text-xl font-bold text-emerald-400">
                  ${(poolStats?.total_paid_out || 0).toLocaleString()}
                </div>
              </div>

              <div className="bg-black/30 rounded-xl p-4">
                <div className="flex items-center gap-2 text-zinc-400 mb-2">
                  <Users className="w-4 h-4 text-purple-400" />
                  <span className="text-xs">Active Miners</span>
                </div>
                <div className="text-xl font-bold text-foreground">{queueCount}</div>
              </div>

              <div className="bg-black/30 rounded-xl p-4">
                <div className="flex items-center gap-2 text-zinc-400 mb-2">
                  <BarChart3 className="w-4 h-4 text-pink-400" />
                  <span className="text-xs">Pool Balance</span>
                </div>
                <div className="text-xl font-bold text-foreground">
                  ${(poolStats?.pool_balance || 0).toLocaleString()}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Pool Health */}
      <div>
        <h3 className="text-sm font-medium text-muted-foreground mb-3 flex items-center gap-2">
          <Activity className="w-4 h-4 text-emerald-400" />
          Pool Health & Performance
        </h3>

        <div className="bg-card border border-border rounded-xl p-5 space-y-5">
          {/* Pool Liquidity */}
          <div>
            <div className="flex justify-between text-sm mb-2">
              <span className="text-muted-foreground flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-emerald-400" />
                Pool Liquidity
              </span>
              <span className="font-medium text-foreground">
                ${(poolStats?.pool_balance || 0).toLocaleString()}
              </span>
            </div>
            <div className="h-3 bg-muted rounded-full overflow-hidden">
              <div 
                className="h-full bg-gradient-to-r from-emerald-600 to-emerald-400 rounded-full transition-all duration-500"
                style={{ width: `${Math.min(100, poolHealth)}%` }}
              />
            </div>
            <div className="text-xs text-muted-foreground mt-1">
              {poolHealth.toFixed(1)}% liquidity ratio
            </div>
          </div>

          {/* Payout Progress */}
          <div>
            <div className="flex justify-between text-sm mb-2">
              <span className="text-muted-foreground flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-primary" />
                Payout Ratio
              </span>
              <span className="font-medium text-foreground">{payoutRatio.toFixed(1)}%</span>
            </div>
            <div className="h-3 bg-muted rounded-full overflow-hidden">
              <div 
                className="h-full bg-gradient-to-r from-primary to-primary/70 rounded-full transition-all duration-500"
                style={{ width: `${Math.min(100, payoutRatio)}%` }}
              />
            </div>
            <div className="text-xs text-muted-foreground mt-1">
              ${(poolStats?.total_paid_out || 0).toLocaleString()} of ${(poolStats?.total_invested || 0).toLocaleString()} invested
            </div>
          </div>

          {/* Mining Efficiency */}
          <div className="pt-3 border-t border-border">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-muted-foreground">
                <Clock className="w-4 h-4" />
                <span className="text-sm">Last Payout</span>
              </div>
              <span className="text-sm font-medium text-foreground">
                {poolStats?.last_payout_at
                  ? new Date(poolStats.last_payout_at).toLocaleString()
                  : 'Awaiting first payout'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Mining Info */}
      <div className="bg-muted/30 rounded-xl p-4 text-center space-y-2">
        <div className="text-xs text-muted-foreground">
          Mining pool updates in real-time
        </div>
        <div className="flex items-center justify-center gap-2 text-xs">
          <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          <span className="text-emerald-400">Pool Active</span>
        </div>
      </div>
    </div>
  );
};
