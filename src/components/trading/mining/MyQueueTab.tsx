import { Target, TrendingUp, Clock, ArrowDownToLine, CheckCircle2, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';
import type { Investment } from './types';
import { formatHashRate } from './types';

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

  return (
    <div className="space-y-6 pb-24">
      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-card border border-border rounded-xl p-4">
          <div className="text-sm text-muted-foreground mb-1">Total Invested</div>
          <div className="text-2xl font-bold text-foreground">${totalInvested.toFixed(2)}</div>
        </div>
        <div className="bg-card border border-border rounded-xl p-4">
          <div className="text-sm text-muted-foreground mb-1">Total Earned</div>
          <div className="text-2xl font-bold text-emerald-400">${totalEarned.toFixed(2)}</div>
        </div>
      </div>

      {/* Active Investments */}
      <div>
        <h3 className="text-sm font-medium text-muted-foreground mb-3 flex items-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" />
          Active Investments ({activeInvestments.length})
        </h3>

        {activeInvestments.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            No active investments. Start investing to join the queue!
          </div>
        ) : (
          <div className="space-y-3">
            {activeInvestments.map((inv) => {
              const progress = (inv.amount_paid / inv.target_payout) * 100;
              const remaining = inv.target_payout - inv.amount_paid;

              return (
                <div
                  key={inv.id}
                  className="bg-card border border-border rounded-xl p-4"
                >
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <div className={cn(
                        "w-2 h-2 rounded-full",
                        inv.status === 'partial' ? "bg-amber-400" : "bg-blue-400"
                      )} />
                      <span className="font-medium text-foreground">
                        ${inv.amount.toFixed(2)} Investment
                      </span>
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {formatTimeAgo(inv.created_at)}
                    </span>
                  </div>

                  {/* Progress */}
                  <div className="mb-3">
                    <div className="flex justify-between text-sm mb-1">
                      <span className="text-muted-foreground">Progress</span>
                      <span className="text-foreground">{progress.toFixed(1)}%</span>
                    </div>
                    <Progress value={progress} className="h-2" />
                    <div className="flex justify-between text-xs mt-1">
                      <span className="text-emerald-400">${inv.amount_paid.toFixed(2)} received</span>
                      <span className="text-muted-foreground">${remaining.toFixed(2)} remaining</span>
                    </div>
                  </div>

                  {/* Details */}
                  <div className="grid grid-cols-3 gap-2 mb-3 text-sm">
                    <div className="text-center">
                      <div className="text-muted-foreground text-xs">Target</div>
                      <div className="font-medium text-foreground">${inv.target_payout.toFixed(2)}</div>
                    </div>
                    <div className="text-center">
                      <div className="text-muted-foreground text-xs">Queue</div>
                      <div className="font-medium text-foreground">
                        #{inv.queue_position || '-'} of {queueCount}
                      </div>
                    </div>
                    <div className="text-center">
                      <div className="text-muted-foreground text-xs">Hash Rate</div>
                      <div className="font-medium text-foreground">{formatHashRate(inv.hash_rate)}</div>
                    </div>
                  </div>

                  {/* Withdraw button */}
                  {inv.amount_paid > 0 && (
                    <Button
                      onClick={() => onWithdraw(inv.id)}
                      variant="outline"
                      className="w-full"
                    >
                      <ArrowDownToLine className="w-4 h-4 mr-2" />
                      Withdraw ${inv.amount_paid.toFixed(2)}
                    </Button>
                  )}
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
            Completed ({completedInvestments.length})
          </h3>

          <div className="space-y-2">
            {completedInvestments.slice(0, 5).map((inv) => (
              <div
                key={inv.id}
                className="flex items-center justify-between bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-3"
              >
                <div>
                  <span className="font-medium text-foreground">${inv.amount.toFixed(2)}</span>
                  <span className="text-muted-foreground mx-2">→</span>
                  <span className="text-emerald-400 font-medium">${inv.target_payout.toFixed(2)}</span>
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
