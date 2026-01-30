import { Shield, TrendingUp, Sparkles, Clock, ArrowRight, Lock, Unlock } from "lucide-react";
import { formatNumber } from "@/lib/formatNumber";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface SavingsDeposit {
  id: string;
  amount: number;
  duration_days: number;
  interest_rate: number;
  expected_profit: number;
  end_date: string;
  start_date: string;
}

interface SavingsVaultProps {
  userBalance: number;
  userSavings: SavingsDeposit[];
  totalEarned: number;
  currentAPY: number;
  savingsAmount: string;
  setSavingsAmount: (value: string) => void;
  selectedDuration: number;
  setSelectedDuration: (days: number) => void;
  onDeposit: () => void;
  onWithdrawEarly: (id: string) => void;
  isLoading: boolean;
}

const durations = [
  { days: 7, label: "7 Days", bonus: 0, description: "Flexible" },
  { days: 30, label: "30 Days", bonus: 0.5, description: "Standard" },
  { days: 90, label: "90 Days", bonus: 1, description: "Best Rate" },
];

export const SavingsVault = ({
  userBalance,
  userSavings,
  totalEarned,
  currentAPY,
  savingsAmount,
  setSavingsAmount,
  selectedDuration,
  setSelectedDuration,
  onDeposit,
  onWithdrawEarly,
  isLoading,
}: SavingsVaultProps) => {
  const totalSaved = userSavings.reduce((sum, s) => sum + s.amount, 0);
  const numAmount = parseFloat(savingsAmount) || 0;
  const duration = durations.find(d => d.days === selectedDuration) || durations[1];
  const totalAPY = currentAPY + duration.bonus;
  const dailyRate = totalAPY / 365 / 100;
  const expectedProfit = numAmount * dailyRate * selectedDuration;
  const totalReturn = numAmount + expectedProfit;

  return (
    <div className="space-y-6">
      
      {/* ========== HERO STATS CARD ========== */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-500/20 via-emerald-500/10 to-transparent border border-emerald-500/20">
        {/* Decorative elements */}
        <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/10 rounded-full blur-3xl" />
        <div className="absolute bottom-0 left-0 w-24 h-24 bg-emerald-400/5 rounded-full blur-2xl" />
        
        <div className="relative p-6">
          {/* Header */}
          <div className="flex items-center gap-3 mb-6">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center">
              <Shield className="w-6 h-6 text-emerald-400" />
            </div>
            <div>
              <h2 className="text-lg font-bold">Savings Vault</h2>
              <p className="text-xs text-muted-foreground">Secured deposits with guaranteed returns</p>
            </div>
          </div>
          
          {/* Main Stats */}
          <div className="grid grid-cols-2 gap-4">
            <div className="p-4 rounded-2xl bg-background/40 backdrop-blur-sm border border-border/50">
              <p className="text-xs text-muted-foreground mb-1">Total Saved</p>
              <p className="text-2xl font-bold tabular-nums">${formatNumber(totalSaved)}</p>
            </div>
            <div className="p-4 rounded-2xl bg-background/40 backdrop-blur-sm border border-border/50">
              <p className="text-xs text-muted-foreground mb-1">Total Earned</p>
              <p className="text-2xl font-bold text-emerald-400 tabular-nums flex items-center gap-1">
                <TrendingUp className="w-4 h-4" />
                ${formatNumber(totalEarned)}
              </p>
            </div>
          </div>
          
          {/* APY Badge */}
          <div className="mt-4 flex items-center justify-center">
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-emerald-500/15 border border-emerald-500/30">
              <Sparkles className="w-4 h-4 text-emerald-400" />
              <span className="text-sm font-semibold text-emerald-400">Up to {currentAPY + 1}% APY</span>
            </div>
          </div>
        </div>
      </div>

      {/* ========== DEPOSIT FORM ========== */}
      <div className="rounded-3xl bg-card border border-border/60 overflow-hidden">
        <div className="p-5 border-b border-border/50">
          <h3 className="font-semibold flex items-center gap-2">
            <Lock className="w-4 h-4 text-emerald-500" />
            New Deposit
          </h3>
        </div>
        
        <div className="p-5 space-y-5">
          {/* Amount Input */}
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-2 block">Amount</label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xl font-bold text-muted-foreground/60">$</span>
              <Input
                type="number"
                value={savingsAmount}
                onChange={(e) => {
                  const val = parseFloat(e.target.value) || 0;
                  if (val <= userBalance) setSavingsAmount(e.target.value);
                }}
                placeholder="0.00"
                className="pl-10 pr-20 h-14 text-2xl font-bold bg-muted/30 border-0 focus:ring-2 focus:ring-emerald-500/50 rounded-xl tabular-nums"
              />
              <button 
                onClick={() => setSavingsAmount(userBalance.toString())}
                className="absolute right-3 top-1/2 -translate-y-1/2 px-3 py-1.5 text-xs font-bold text-emerald-500 bg-emerald-500/10 hover:bg-emerald-500/20 rounded-lg transition-colors"
              >
                MAX
              </button>
            </div>
            <p className="text-xs text-muted-foreground mt-2 text-right">
              Balance: <span className="font-semibold tabular-nums">${formatNumber(userBalance)}</span>
            </p>
          </div>

          {/* Duration Selection */}
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-3 block">Lock Period</label>
            <div className="grid grid-cols-3 gap-2">
              {durations.map((d) => (
                <button
                  key={d.days}
                  onClick={() => setSelectedDuration(d.days)}
                  className={cn(
                    "relative p-4 rounded-xl border-2 transition-all text-center",
                    selectedDuration === d.days
                      ? "bg-emerald-500/10 border-emerald-500 shadow-lg shadow-emerald-500/10"
                      : "bg-muted/20 border-transparent hover:border-emerald-500/30"
                  )}
                >
                  {d.days === 90 && (
                    <span className="absolute -top-2 left-1/2 -translate-x-1/2 px-2 py-0.5 text-[9px] font-bold bg-emerald-500 text-white rounded-full">
                      BEST
                    </span>
                  )}
                  <p className="text-lg font-bold">{d.label.split(" ")[0]}</p>
                  <p className="text-[10px] text-muted-foreground">{d.label.split(" ")[1]}</p>
                  <p className="text-sm font-semibold text-emerald-500 mt-1">{currentAPY + d.bonus}%</p>
                </button>
              ))}
            </div>
          </div>

          {/* Summary */}
          {numAmount > 0 && (
            <div className="p-4 rounded-xl bg-gradient-to-br from-emerald-500/10 to-transparent border border-emerald-500/20">
              <div className="space-y-2.5">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Deposit Amount</span>
                  <span className="font-semibold tabular-nums">${formatNumber(numAmount)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Interest ({totalAPY}% APY)</span>
                  <span className="font-semibold text-emerald-400 tabular-nums">+${formatNumber(expectedProfit)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Lock Period</span>
                  <span className="font-semibold">{selectedDuration} days</span>
                </div>
                <div className="h-px bg-border/50" />
                <div className="flex justify-between items-center">
                  <span className="font-semibold">You'll Receive</span>
                  <span className="text-xl font-bold text-emerald-400 tabular-nums">${formatNumber(totalReturn)}</span>
                </div>
              </div>
            </div>
          )}

          {/* CTA Button */}
          <Button
            onClick={onDeposit}
            disabled={isLoading || numAmount <= 0 || numAmount > userBalance}
            className="w-full h-14 bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-600 hover:to-emerald-700 text-white font-bold text-base rounded-xl shadow-lg shadow-emerald-500/25 transition-all disabled:opacity-50 disabled:shadow-none"
          >
            {isLoading ? (
              <span className="flex items-center gap-2">
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                Processing...
              </span>
            ) : (
              <span className="flex items-center gap-2">
                Lock Funds
                <ArrowRight className="w-4 h-4" />
              </span>
            )}
          </Button>
          
          <p className="text-[11px] text-muted-foreground text-center">
            Early withdrawal incurs a 2% penalty fee
          </p>
        </div>
      </div>

      {/* ========== ACTIVE DEPOSITS ========== */}
      {userSavings.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold flex items-center gap-2">
              <Clock className="w-4 h-4 text-muted-foreground" />
              Active Deposits
            </h3>
            <span className="text-xs text-muted-foreground bg-muted/50 px-2 py-1 rounded-full">
              {userSavings.length} {userSavings.length === 1 ? 'deposit' : 'deposits'}
            </span>
          </div>
          
          <div className="space-y-3">
            {userSavings.map((saving) => {
              const endDate = new Date(saving.end_date);
              const startDate = new Date(saving.start_date);
              const now = new Date();
              const totalDays = (endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24);
              const daysElapsed = (now.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24);
              const progress = Math.min(100, (daysElapsed / totalDays) * 100);
              const daysLeft = Math.max(0, Math.ceil((endDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)));
              const isNearMaturity = daysLeft <= 3;

              return (
                <div 
                  key={saving.id} 
                  className={cn(
                    "p-4 rounded-2xl border transition-all",
                    isNearMaturity 
                      ? "bg-emerald-500/5 border-emerald-500/30" 
                      : "bg-card border-border/60"
                  )}
                >
                  <div className="flex items-start justify-between mb-4">
                    <div>
                      <p className="text-xl font-bold tabular-nums">${formatNumber(saving.amount)}</p>
                      <p className="text-xs text-muted-foreground">{saving.duration_days} day lock</p>
                    </div>
                    <div className="text-right">
                      <p className="text-lg font-bold text-emerald-400 tabular-nums">+${formatNumber(saving.expected_profit)}</p>
                      <p className="text-xs text-muted-foreground">{saving.interest_rate}% APY</p>
                    </div>
                  </div>
                  
                  {/* Progress Bar */}
                  <div className="mb-3">
                    <div className="h-2 bg-muted/50 rounded-full overflow-hidden">
                      <div 
                        className="h-full bg-gradient-to-r from-emerald-500 to-emerald-400 rounded-full transition-all duration-500"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                    <div className="flex justify-between mt-1.5 text-xs">
                      <span className="text-muted-foreground tabular-nums">{Math.round(progress)}% complete</span>
                      <span className={cn(
                        "font-medium tabular-nums",
                        isNearMaturity ? "text-emerald-400" : "text-muted-foreground"
                      )}>
                        {isNearMaturity ? `${daysLeft}d until maturity` : `${daysLeft}d remaining`}
                      </span>
                    </div>
                  </div>
                  
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onWithdrawEarly(saving.id)}
                    className="w-full text-amber-500 hover:bg-amber-500/10 hover:text-amber-400 border border-amber-500/20"
                  >
                    <Unlock className="w-3.5 h-3.5 mr-2" />
                    Withdraw Early (-2% penalty)
                  </Button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
