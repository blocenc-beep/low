import { useState, useEffect, useCallback } from "react";
import { ArrowLeft, DollarSign, Zap, Users, TrendingUp, ArrowDownToLine, Loader2, ChevronRight, Wallet, Activity } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";
import { useInvestmentQueue } from "@/hooks/useInvestmentQueue";
import { getMultiplierForAmount, getHashRateForAmount, formatHashRate } from "./mining/types";

interface MiningPageProps {
  onBack: () => void;
  userId: string | null;
  balance: number;
  onBalanceChange?: (newBalance: number) => void;
}

export const MiningPage = ({ onBack, userId, balance, onBalanceChange }: MiningPageProps) => {
  const [amount, setAmount] = useState(100);
  const [isWithdrawing, setIsWithdrawing] = useState<string | null>(null);

  const {
    activeInvestments,
    completedInvestments,
    poolStats,
    queueCount,
    isLoading,
    isInvesting,
    totalInvested,
    totalEarned,
    invest,
    withdraw,
  } = useInvestmentQueue(userId);

  const multiplier = getMultiplierForAmount(amount);
  const targetReturn = amount * multiplier;
  const profit = targetReturn - amount;

  const handleInvest = async () => {
    const success = await invest(amount, balance, onBalanceChange);
    if (success) {
      setAmount(100);
    }
  };

  const handleWithdraw = async (investmentId: string) => {
    setIsWithdrawing(investmentId);
    await withdraw(investmentId, (delta) => {
      onBalanceChange?.(balance + delta);
    });
    setIsWithdrawing(null);
  };

  const formatTimeAgo = (dateStr: string) => {
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours > 0) return `${diffHours}h ago`;
    if (diffMins > 0) return `${diffMins}m ago`;
    return "Just now";
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-primary animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background pb-24">
      {/* Header */}
      <div className="sticky top-0 z-50 bg-background/95 backdrop-blur-sm border-b border-border">
        <div className="flex items-center justify-between px-4 py-3">
          <button onClick={onBack} className="flex items-center gap-2 text-muted-foreground hover:text-foreground">
            <ArrowLeft className="w-5 h-5" />
            <span className="font-semibold text-foreground">Mining</span>
          </button>
          <div className="flex items-center gap-2 bg-card px-3 py-1.5 rounded-full border border-border">
            <DollarSign className="w-4 h-4 text-primary" />
            <span className="font-bold">{balance.toFixed(2)}</span>
          </div>
        </div>
      </div>

      <div className="px-4 py-4 space-y-4">
        {/* Pool Stats - Compact */}
        <div className="grid grid-cols-3 gap-2">
          <div className="bg-card border border-border rounded-xl p-3 text-center">
            <DollarSign className="w-4 h-4 text-primary mx-auto mb-1" />
            <div className="text-lg font-bold">${(poolStats?.pool_balance || 0).toLocaleString()}</div>
            <div className="text-[10px] text-muted-foreground">Pool Balance</div>
          </div>
          <div className="bg-card border border-border rounded-xl p-3 text-center">
            <Users className="w-4 h-4 text-amber-400 mx-auto mb-1" />
            <div className="text-lg font-bold">{queueCount}</div>
            <div className="text-[10px] text-muted-foreground">In Queue</div>
          </div>
          <div className="bg-card border border-border rounded-xl p-3 text-center">
            <TrendingUp className="w-4 h-4 text-emerald-400 mx-auto mb-1" />
            <div className="text-lg font-bold">${(poolStats?.total_paid_out || 0).toLocaleString()}</div>
            <div className="text-[10px] text-muted-foreground">Total Paid</div>
          </div>
        </div>

        {/* Investment Card */}
        <div className="bg-card border border-border rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold">Invest Amount</h2>
            <span className="text-xs text-muted-foreground">$1 - $10,000</span>
          </div>

          {/* Amount Display */}
          <div className="text-center mb-4">
            <div className="text-4xl font-bold text-foreground">${amount.toLocaleString()}</div>
          </div>

          {/* Slider */}
          <Slider
            value={[amount]}
            onValueChange={(v) => setAmount(v[0])}
            min={1}
            max={10000}
            step={1}
            className="mb-4"
          />

          {/* Quick Amounts */}
          <div className="flex gap-2 mb-5">
            {[10, 50, 100, 500, 1000].map((amt) => (
              <button
                key={amt}
                onClick={() => setAmount(amt)}
                className={cn(
                  "flex-1 py-2 text-xs font-medium rounded-lg transition-colors",
                  amount === amt
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground hover:bg-muted/80"
                )}
              >
                ${amt}
              </button>
            ))}
          </div>

          {/* Return Preview */}
          <div className="bg-muted/50 rounded-xl p-4 mb-5">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm text-muted-foreground">You invest</span>
              <span className="font-semibold">${amount.toLocaleString()}</span>
            </div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm text-muted-foreground">You get</span>
              <span className="font-bold text-primary">${targetReturn.toFixed(0)}</span>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-border">
              <span className="text-sm text-muted-foreground">Profit</span>
              <span className="font-bold text-emerald-400">+${profit.toFixed(0)} ({((multiplier - 1) * 100).toFixed(0)}%)</span>
            </div>
          </div>

          {/* Invest Button */}
          <Button
            onClick={handleInvest}
            disabled={isInvesting || balance < amount || !userId}
            className="w-full h-12 bg-primary hover:bg-primary/90 text-primary-foreground font-bold text-base"
          >
            {isInvesting ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : !userId ? (
              "Login to Invest"
            ) : balance < amount ? (
              "Insufficient Balance"
            ) : (
              <>
                <Zap className="w-5 h-5 mr-2" />
                Start Mining
              </>
            )}
          </Button>
        </div>

        {/* My Investments */}
        {userId && (activeInvestments.length > 0 || completedInvestments.length > 0) && (
          <div className="bg-card border border-border rounded-2xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-semibold flex items-center gap-2">
                <Wallet className="w-4 h-4 text-primary" />
                My Mining
              </h2>
              <div className="text-xs text-muted-foreground">
                Invested: <span className="text-foreground font-medium">${totalInvested.toFixed(0)}</span>
              </div>
            </div>

            {/* Active */}
            {activeInvestments.length > 0 && (
              <div className="space-y-3 mb-4">
                {activeInvestments.map((inv) => {
                  const progress = (inv.amount_paid / inv.target_payout) * 100;
                  return (
                    <div key={inv.id} className="bg-muted/50 rounded-xl p-4">
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <div className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                          <span className="font-medium">${inv.amount.toFixed(0)} Mining</span>
                        </div>
                        <span className="text-xs text-muted-foreground">#{inv.queue_position || "-"}</span>
                      </div>

                      {/* Progress Bar */}
                      <div className="h-2 bg-muted rounded-full overflow-hidden mb-2">
                        <div 
                          className="h-full bg-gradient-to-r from-primary to-emerald-400 rounded-full transition-all"
                          style={{ width: `${progress}%` }}
                        />
                      </div>

                      <div className="flex items-center justify-between text-sm">
                        <span className="text-muted-foreground">
                          ${inv.amount_paid.toFixed(2)} / ${inv.target_payout.toFixed(2)}
                        </span>
                        <span className="text-emerald-400 font-medium">{progress.toFixed(1)}%</span>
                      </div>

                      {inv.amount_paid > 0 && (
                        <Button
                          onClick={() => handleWithdraw(inv.id)}
                          disabled={isWithdrawing === inv.id}
                          className="w-full mt-3 bg-emerald-600 hover:bg-emerald-500 h-10"
                        >
                          {isWithdrawing === inv.id ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <>
                              <ArrowDownToLine className="w-4 h-4 mr-2" />
                              Withdraw ${inv.amount_paid.toFixed(2)}
                            </>
                          )}
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Completed */}
            {completedInvestments.length > 0 && (
              <div>
                <div className="text-xs text-muted-foreground mb-2 flex items-center gap-1">
                  <Activity className="w-3 h-3" />
                  Completed ({completedInvestments.length})
                </div>
                <div className="space-y-2">
                  {completedInvestments.slice(0, 3).map((inv) => (
                    <div key={inv.id} className="flex items-center justify-between py-2 border-b border-border last:border-0">
                      <div className="flex items-center gap-2">
                        <div className="w-2 h-2 rounded-full bg-emerald-400" />
                        <span className="text-sm">${inv.amount.toFixed(0)}</span>
                        <ChevronRight className="w-3 h-3 text-muted-foreground" />
                        <span className="text-sm text-emerald-400 font-medium">${inv.target_payout.toFixed(0)}</span>
                      </div>
                      <span className="text-xs text-muted-foreground">
                        {inv.completed_at && formatTimeAgo(inv.completed_at)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Summary */}
            {totalEarned > 0 && (
              <div className="mt-4 pt-4 border-t border-border flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Total Earned</span>
                <span className="font-bold text-emerald-400">${totalEarned.toFixed(2)}</span>
              </div>
            )}
          </div>
        )}

        {/* How It Works */}
        <div className="bg-card border border-border rounded-2xl p-5">
          <h3 className="font-semibold mb-3">How It Works</h3>
          <div className="space-y-3 text-sm">
            <div className="flex gap-3">
              <div className="w-6 h-6 rounded-full bg-primary/20 text-primary flex items-center justify-center text-xs font-bold shrink-0">1</div>
              <div className="text-muted-foreground">Invest any amount from $1 to $10,000</div>
            </div>
            <div className="flex gap-3">
              <div className="w-6 h-6 rounded-full bg-primary/20 text-primary flex items-center justify-center text-xs font-bold shrink-0">2</div>
              <div className="text-muted-foreground">Join the queue and wait for payouts</div>
            </div>
            <div className="flex gap-3">
              <div className="w-6 h-6 rounded-full bg-primary/20 text-primary flex items-center justify-center text-xs font-bold shrink-0">3</div>
              <div className="text-muted-foreground">Get 150-170% return when complete</div>
            </div>
          </div>
        </div>

        {/* ROI Tiers */}
        <div className="bg-muted/30 rounded-xl p-4">
          <div className="text-xs font-medium text-muted-foreground mb-2">Return Rates</div>
          <div className="flex items-center gap-4 text-sm">
            <div className="flex items-center gap-1">
              <span className="text-muted-foreground">$1-299:</span>
              <span className="font-medium text-emerald-400">150%</span>
            </div>
            <div className="flex items-center gap-1">
              <span className="text-muted-foreground">$300-999:</span>
              <span className="font-medium text-emerald-400">160%</span>
            </div>
            <div className="flex items-center gap-1">
              <span className="text-muted-foreground">$1000+:</span>
              <span className="font-medium text-emerald-400">170%</span>
            </div>
          </div>
        </div>
      </div>

      {/* Login Prompt */}
      {!userId && (
        <div className="fixed bottom-0 left-0 right-0 p-4 bg-background/95 backdrop-blur-sm border-t border-border">
          <Button onClick={onBack} className="w-full h-12 bg-primary text-primary-foreground font-bold">
            Login to Start Mining
          </Button>
        </div>
      )}
    </div>
  );
};
