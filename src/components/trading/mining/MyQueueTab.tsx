import { useState, useEffect } from 'react';
import { Target, TrendingUp, Clock, ArrowDownToLine, CheckCircle2, Loader2, Cpu, Zap, Activity } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { Investment } from './types';
import { formatHashRate } from './types';
import { MiningProgressRing, MiningParticles, AnimatedHashRate, MiningConsole } from './MiningVisuals';

interface MyQueueTabProps {
  activeInvestments: Investment[];
  completedInvestments: Investment[];
  totalInvested: number;
  totalEarned: number;
  queueCount: number;
  onWithdraw: (investmentId: string) => Promise<boolean>;
}

export const MyQueueTab = ({
  activeInvestments,
  completedInvestments,
  totalInvested,
  totalEarned,
  queueCount,
  onWithdraw,
}: MyQueueTabProps) => {
  const [consoleLogs, setConsoleLogs] = useState<string[]>([]);
  const [isWithdrawing, setIsWithdrawing] = useState<string | null>(null);

  // Generate fake mining logs
  useEffect(() => {
    if (activeInvestments.length === 0) return;

    const messages = [
      'Connecting to mining pool...',
      'SUCCESS: Connected to pool',
      'Hashrate: Stable',
      'BLOCK: New block found #' + Math.floor(Math.random() * 1000000),
      'Share accepted (diff: 2048)',
      'GPU 0: 65°C, 100% usage',
      'GPU 1: 63°C, 100% usage',
      'Network: Mining reward received',
      'BLOCK: Searching for new block...',
      'Share submitted successfully',
    ];

    const interval = setInterval(() => {
      setConsoleLogs(prev => {
        const newLogs = [...prev, messages[Math.floor(Math.random() * messages.length)]];
        return newLogs.slice(-50); // Keep last 50 logs
      });
    }, 2000);

    return () => clearInterval(interval);
  }, [activeInvestments.length]);

  const formatTimeAgo = (dateStr: string) => {
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffDays > 0) return `${diffDays}d ago`;
    if (diffHours > 0) return `${diffHours}h ago`;
    if (diffMins > 0) return `${diffMins}m ago`;
    return 'Just now';
  };

  const handleWithdraw = async (investmentId: string) => {
    setIsWithdrawing(investmentId);
    await onWithdraw(investmentId);
    setIsWithdrawing(null);
  };

  // Calculate total hash rate from active investments
  const totalHashRate = activeInvestments.reduce((sum, inv) => sum + inv.hash_rate, 0);

  return (
    <div className="space-y-6 pb-24">
      {/* Mining Status Header */}
      {activeInvestments.length > 0 && (
        <div className="relative bg-gradient-to-br from-emerald-500/10 via-primary/5 to-transparent border border-emerald-500/20 rounded-2xl p-5 overflow-hidden">
          <MiningParticles isActive={true} intensity={0.5} />
          
          <div className="relative z-10">
            <div className="flex items-center gap-2 mb-4">
              <div className="w-3 h-3 rounded-full bg-emerald-400 animate-pulse shadow-lg shadow-emerald-400/50" />
              <span className="font-semibold text-emerald-400">Mining Active</span>
              <Activity className="w-4 h-4 text-emerald-400 ml-auto animate-pulse" />
            </div>

            <div className="grid grid-cols-2 gap-4 mb-4">
              <div className="text-center">
                <div className="text-xs text-muted-foreground mb-1">Total Hash Rate</div>
                <AnimatedHashRate value={totalHashRate} className="text-2xl font-bold text-emerald-400" />
              </div>
              <div className="text-center">
                <div className="text-xs text-muted-foreground mb-1">Active Miners</div>
                <div className="text-2xl font-bold text-foreground">{activeInvestments.length}</div>
              </div>
            </div>

            {/* Mini Console */}
            <MiningConsole logs={consoleLogs} />
          </div>
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-card border border-border rounded-xl p-4">
          <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
            <TrendingUp className="w-4 h-4" />
            Total Invested
          </div>
          <div className="text-2xl font-bold text-foreground">${totalInvested.toFixed(2)}</div>
        </div>
        <div className="bg-gradient-to-br from-emerald-500/10 to-transparent border border-emerald-500/20 rounded-xl p-4">
          <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
            <Zap className="w-4 h-4 text-emerald-400" />
            Total Mined
          </div>
          <div className="text-2xl font-bold text-emerald-400">${totalEarned.toFixed(2)}</div>
        </div>
      </div>

      {/* Active Investments */}
      <div>
        <h3 className="text-sm font-medium text-muted-foreground mb-3 flex items-center gap-2">
          <Cpu className="w-4 h-4 text-primary" />
          Active Mining Rigs ({activeInvestments.length})
        </h3>

        {activeInvestments.length === 0 ? (
          <div className="text-center py-12 bg-muted/20 rounded-2xl border border-dashed border-muted">
            <Cpu className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
            <div className="text-muted-foreground mb-2">No active mining rigs</div>
            <div className="text-sm text-muted-foreground">Start investing to deploy your mining rigs!</div>
          </div>
        ) : (
          <div className="space-y-4">
            {activeInvestments.map((inv) => {
              const progress = (inv.amount_paid / inv.target_payout) * 100;
              const remaining = inv.target_payout - inv.amount_paid;

              return (
                <div
                  key={inv.id}
                  className="relative bg-gradient-to-br from-zinc-900 via-zinc-900 to-zinc-800 border border-zinc-700 rounded-2xl p-5 overflow-hidden"
                >
                  {/* Active LED */}
                  <div className={cn(
                    "absolute top-4 right-4 w-2.5 h-2.5 rounded-full",
                    inv.status === 'partial' 
                      ? "bg-amber-400 animate-pulse shadow-lg shadow-amber-400/50" 
                      : "bg-blue-400 animate-pulse shadow-lg shadow-blue-400/50"
                  )} />

                  <div className="flex gap-4">
                    {/* Progress Ring */}
                    <MiningProgressRing 
                      progress={progress} 
                      size={100}
                      isActive={true}
                    />

                    {/* Details */}
                    <div className="flex-1">
                      <div className="text-lg font-bold text-foreground mb-1">
                        ${inv.amount.toFixed(0)} Mining Rig
                      </div>
                      
                      <div className="flex items-center gap-2 text-sm text-muted-foreground mb-3">
                        <Zap className="w-4 h-4 text-amber-400" />
                        <AnimatedHashRate value={inv.hash_rate} className="text-amber-400" />
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <span className="text-muted-foreground">Mined:</span>
                          <span className="text-emerald-400 font-bold ml-1">${inv.amount_paid.toFixed(2)}</span>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Target:</span>
                          <span className="text-foreground font-bold ml-1">${inv.target_payout.toFixed(2)}</span>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Queue:</span>
                          <span className="text-foreground font-bold ml-1">#{inv.queue_position || '-'}</span>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Remaining:</span>
                          <span className="text-foreground font-bold ml-1">${remaining.toFixed(2)}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Withdraw button */}
                  {inv.amount_paid > 0 && (
                    <Button
                      onClick={() => handleWithdraw(inv.id)}
                      disabled={isWithdrawing === inv.id}
                      className="w-full mt-4 bg-emerald-600 hover:bg-emerald-500"
                    >
                      {isWithdrawing === inv.id ? (
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      ) : (
                        <ArrowDownToLine className="w-4 h-4 mr-2" />
                      )}
                      Withdraw ${inv.amount_paid.toFixed(2)}
                    </Button>
                  )}

                  {/* Time info */}
                  <div className="text-xs text-muted-foreground text-center mt-3">
                    Started {formatTimeAgo(inv.created_at)}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Completed Investments */}
      {completedInvestments.length > 0 && (
        <div>
          <h3 className="text-sm font-medium text-muted-foreground mb-3 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            Completed Mining ({completedInvestments.length})
          </h3>

          <div className="space-y-2">
            {completedInvestments.slice(0, 5).map((inv) => (
              <div
                key={inv.id}
                className="flex items-center justify-between bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-3"
              >
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                  <div>
                    <span className="font-medium text-foreground">${inv.amount.toFixed(2)}</span>
                    <span className="text-muted-foreground mx-2">→</span>
                    <span className="text-emerald-400 font-bold">${inv.target_payout.toFixed(2)}</span>
                  </div>
                </div>
                <div className="text-xs text-muted-foreground">
                  {inv.completed_at && formatTimeAgo(inv.completed_at)}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
