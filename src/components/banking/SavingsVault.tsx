import { Shield, TrendingUp, Lock, Unlock, Sparkles, Calculator } from "lucide-react";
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
  { days: 7, label: "7 Days", bonus: 0 },
  { days: 30, label: "30 Days", bonus: 0.5 },
  { days: 90, label: "90 Days", bonus: 1 },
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
  
  // Calculate expected earnings based on amount, duration and APY
  const expectedEarnings = numAmount > 0 
    ? (numAmount * totalAPY / 100) * (duration.days / 365)
    : 0;

  return (
    <div className="space-y-4 animate-in fade-in duration-300">
      
      {/* Hero Card - Vault Status */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-500/20 via-emerald-500/10 to-emerald-600/5 border border-emerald-500/30 p-5">
        <div className="absolute inset-0 bg-gradient-to-t from-emerald-500/5 to-transparent" />
        
        <div className="relative flex items-center gap-4">
          {/* Shield Icon */}
          <div className="relative flex-shrink-0">
            <div className="w-16 h-16 rounded-full bg-emerald-500/20 border-2 border-emerald-500/40 flex items-center justify-center">
              <Shield className="w-8 h-8 text-emerald-400" />
            </div>
            <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 px-2 py-0.5 bg-emerald-500/30 border border-emerald-500/50 rounded-full">
              <div className="flex items-center gap-0.5">
                <Lock className="w-2 h-2 text-emerald-300" />
                <span className="text-[8px] font-bold text-emerald-300 uppercase">Secured</span>
              </div>
            </div>
          </div>
          
          {/* Stats */}
          <div className="flex-1 min-w-0">
            <p className="text-2xl font-bold text-foreground tabular-nums">${formatNumber(totalSaved)}</p>
            <p className="text-xs text-muted-foreground">Total Locked</p>
            <div className="flex items-center gap-3 mt-2">
              <div className="flex items-center gap-1 text-emerald-400">
                <TrendingUp className="w-3 h-3" />
                <span className="text-xs font-semibold tabular-nums">+${formatNumber(totalEarned)}</span>
              </div>
              <div className="flex items-center gap-1 text-emerald-400">
                <Sparkles className="w-3 h-3" />
                <span className="text-xs font-semibold">{currentAPY}% APY</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Add to Vault Card */}
      <div className="rounded-2xl bg-card border border-border overflow-hidden">
        {/* Amount Input Section */}
        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-emerald-400" />
              <span className="text-sm font-semibold">Add to Vault</span>
            </div>
            <span className="text-xs text-muted-foreground">
              Balance: <span className="font-semibold text-foreground tabular-nums">${formatNumber(userBalance)}</span>
            </span>
          </div>
          
          <div className="relative">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-lg font-bold text-muted-foreground">$</span>
            <Input
              type="number"
              value={savingsAmount}
              onChange={(e) => {
                const val = parseFloat(e.target.value) || 0;
                if (val <= userBalance) setSavingsAmount(e.target.value);
              }}
              placeholder="0.00"
              className="pl-8 pr-16 h-12 text-lg font-bold bg-muted/30 border-border focus:border-emerald-500/50 focus:ring-emerald-500/20 rounded-xl tabular-nums"
            />
            <button 
              onClick={() => setSavingsAmount(userBalance.toString())}
              className="absolute right-2 top-1/2 -translate-y-1/2 px-3 py-1.5 text-xs font-bold text-white bg-emerald-500 hover:bg-emerald-600 rounded-lg transition-colors"
            >
              MAX
            </button>
          </div>
        </div>

        {/* Divider */}
        <div className="h-px bg-border mx-4" />

        {/* Lock Period Section */}
        <div className="p-4 space-y-3">
          <span className="text-xs text-muted-foreground">Lock Period</span>
          
          <div className="grid grid-cols-3 gap-2">
            {durations.map((d) => {
              const isSelected = selectedDuration === d.days;
              const apy = currentAPY + d.bonus;
              return (
                <button
                  key={d.days}
                  onClick={() => setSelectedDuration(d.days)}
                  className={cn(
                    "relative py-3 px-2 rounded-xl transition-all text-center border",
                    isSelected
                      ? "bg-emerald-500/15 border-emerald-500/50"
                      : "bg-muted/20 border-border hover:border-emerald-500/30"
                  )}
                >
                  {d.days === 30 && (
                    <span className="absolute -top-1 -right-1 w-2 h-2 bg-emerald-400 rounded-full" />
                  )}
                  <p className={cn(
                    "text-sm font-bold",
                    isSelected ? "text-foreground" : "text-muted-foreground"
                  )}>{d.label}</p>
                  <p className={cn(
                    "text-xs mt-0.5",
                    isSelected ? "text-emerald-400" : "text-muted-foreground"
                  )}>{apy}% APY</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Expected Earnings Preview */}
        {numAmount > 0 && (
          <>
            <div className="h-px bg-border mx-4" />
            <div className="p-4 bg-emerald-500/5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Calculator className="w-4 h-4 text-emerald-400" />
                  <span className="text-xs text-muted-foreground">Expected Earnings</span>
                </div>
                <div className="text-right">
                  <p className="text-sm font-bold text-emerald-400 tabular-nums">+${expectedEarnings.toFixed(2)}</p>
                  <p className="text-[10px] text-muted-foreground">after {duration.days} days</p>
                </div>
              </div>
            </div>
          </>
        )}

        {/* Lock Funds Button */}
        <div className="p-4 pt-0">
          <Button
            onClick={onDeposit}
            disabled={isLoading || numAmount <= 0 || numAmount > userBalance}
            className="w-full h-12 bg-emerald-500 hover:bg-emerald-600 text-white font-semibold rounded-xl shadow-lg shadow-emerald-500/20 transition-all disabled:opacity-50 disabled:shadow-none"
          >
            {isLoading ? (
              <span className="flex items-center gap-2">
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                Processing...
              </span>
            ) : (
              <span className="flex items-center gap-2">
                <Lock className="w-4 h-4" />
                Lock Funds
              </span>
            )}
          </Button>
          
          <p className="text-[10px] text-muted-foreground text-center mt-3">
            Early withdrawal incurs 2% penalty
          </p>
        </div>
      </div>

      {/* Active Deposits */}
      {userSavings.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold">Active Deposits</span>
            <span className="text-xs text-muted-foreground px-2 py-1 bg-muted/50 rounded-full">
              {userSavings.length}
            </span>
          </div>
          
          {userSavings.map((saving) => {
            const endDate = new Date(saving.end_date);
            const startDate = new Date(saving.start_date);
            const now = new Date();
            const totalDays = (endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24);
            const daysElapsed = (now.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24);
            const progress = Math.min(100, (daysElapsed / totalDays) * 100);
            const daysLeft = Math.max(0, Math.ceil((endDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)));
            const isComplete = daysLeft === 0;

            return (
              <div 
                key={saving.id} 
                className={cn(
                  "p-4 rounded-xl border transition-all",
                  isComplete 
                    ? "bg-emerald-500/10 border-emerald-500/30" 
                    : "bg-card border-border"
                )}
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <div className={cn(
                      "w-10 h-10 rounded-xl flex items-center justify-center",
                      isComplete ? "bg-emerald-500/20" : "bg-muted/50"
                    )}>
                      {isComplete ? (
                        <Unlock className="w-5 h-5 text-emerald-400" />
                      ) : (
                        <Lock className="w-5 h-5 text-muted-foreground" />
                      )}
                    </div>
                    <div>
                      <p className="font-bold tabular-nums">${formatNumber(saving.amount)}</p>
                      <p className="text-xs text-muted-foreground">
                        +${formatNumber(saving.expected_profit)} ({saving.interest_rate}%)
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className={cn(
                      "text-sm font-semibold",
                      isComplete ? "text-emerald-400" : "text-foreground"
                    )}>
                      {isComplete ? "Ready" : `${daysLeft}d left`}
                    </p>
                  </div>
                </div>
                
                {/* Progress Bar */}
                <div className="h-1.5 bg-muted/30 rounded-full overflow-hidden">
                  <div 
                    className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                    style={{ width: `${progress}%` }}
                  />
                </div>

                {/* Withdraw Button */}
                <button
                  onClick={() => onWithdrawEarly(saving.id)}
                  className={cn(
                    "w-full mt-3 py-2.5 rounded-lg text-sm font-semibold transition-all",
                    isComplete
                      ? "bg-emerald-500 text-white hover:bg-emerald-600"
                      : "bg-muted/30 text-muted-foreground hover:bg-muted/50"
                  )}
                >
                  {isComplete ? "Claim Funds" : "Withdraw Early (-2%)"}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
