import { Shield, TrendingUp, Sparkles, Clock, ArrowRight, Lock, Unlock, Coins } from "lucide-react";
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
  { days: 7, label: "7D", bonus: 0, tag: null },
  { days: 30, label: "30D", bonus: 0.5, tag: null },
  { days: 90, label: "90D", bonus: 1, tag: "Best" },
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

  const quickAmounts = [50, 100, 500, 1000];

  return (
    <div className="space-y-5 animate-in fade-in duration-300">
      
      {/* Stats Row - Minimal */}
      <div className="flex gap-3">
        <div className="flex-1 p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Saved</p>
          <p className="text-xl font-bold tabular-nums">${formatNumber(totalSaved)}</p>
        </div>
        <div className="flex-1 p-4 rounded-2xl bg-card border border-border/60">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Earned</p>
          <p className="text-xl font-bold text-emerald-400 tabular-nums">+${formatNumber(totalEarned)}</p>
        </div>
        <div className="p-4 rounded-2xl bg-card border border-border/60 flex flex-col items-center justify-center">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground">APY</p>
          <p className="text-xl font-bold text-emerald-400">{currentAPY}%</p>
        </div>
      </div>

      {/* Deposit Card - Clean & Simple */}
      <div className="rounded-2xl bg-card border border-border/60 overflow-hidden">
        {/* Amount Section */}
        <div className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-muted-foreground">Amount</span>
            <span className="text-xs text-muted-foreground">
              Available: <span className="font-semibold text-foreground tabular-nums">${formatNumber(userBalance)}</span>
            </span>
          </div>
          
          {/* Big Input */}
          <div className="relative">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-2xl font-bold text-muted-foreground/40">$</span>
            <Input
              type="number"
              value={savingsAmount}
              onChange={(e) => {
                const val = parseFloat(e.target.value) || 0;
                if (val <= userBalance) setSavingsAmount(e.target.value);
              }}
              placeholder="0"
              className="pl-10 pr-4 h-16 text-3xl font-bold bg-muted/20 border-0 focus:ring-2 focus:ring-emerald-500/30 rounded-xl tabular-nums text-center"
            />
          </div>
          
          {/* Quick Amount Pills */}
          <div className="flex gap-2 justify-center">
            {quickAmounts.filter(a => a <= userBalance).slice(0, 4).map((amount) => (
              <button
                key={amount}
                onClick={() => setSavingsAmount(amount.toString())}
                className={cn(
                  "px-4 py-2 rounded-full text-sm font-semibold transition-all",
                  parseFloat(savingsAmount) === amount
                    ? "bg-emerald-500 text-white shadow-md"
                    : "bg-muted/50 text-muted-foreground hover:bg-muted"
                )}
              >
                ${amount}
              </button>
            ))}
            <button
              onClick={() => setSavingsAmount(userBalance.toString())}
              className="px-4 py-2 rounded-full text-sm font-semibold bg-muted/50 text-emerald-500 hover:bg-emerald-500/10 transition-all"
            >
              Max
            </button>
          </div>
        </div>

        {/* Divider */}
        <div className="h-px bg-border/50" />

        {/* Duration Section */}
        <div className="p-5 space-y-4">
          <span className="text-sm font-medium text-muted-foreground">Lock Period</span>
          
          <div className="grid grid-cols-3 gap-2">
            {durations.map((d) => (
              <button
                key={d.days}
                onClick={() => setSelectedDuration(d.days)}
                className={cn(
                  "relative py-4 rounded-xl transition-all text-center",
                  selectedDuration === d.days
                    ? "bg-emerald-500 text-white shadow-lg shadow-emerald-500/25"
                    : "bg-muted/30 text-foreground hover:bg-muted/50"
                )}
              >
                {d.tag && (
                  <span className="absolute -top-2 left-1/2 -translate-x-1/2 px-2 py-0.5 text-[8px] font-bold bg-amber-500 text-white rounded-full uppercase">
                    {d.tag}
                  </span>
                )}
                <p className="text-lg font-bold">{d.label}</p>
                <p className={cn(
                  "text-xs font-medium mt-0.5",
                  selectedDuration === d.days ? "text-white/80" : "text-muted-foreground"
                )}>
                  {currentAPY + d.bonus}% APY
                </p>
              </button>
            ))}
          </div>
        </div>

        {/* Summary & CTA */}
        {numAmount > 0 && (
          <>
            <div className="h-px bg-border/50" />
            <div className="p-5 bg-emerald-500/5">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <p className="text-xs text-muted-foreground">You'll receive after {selectedDuration} days</p>
                  <p className="text-2xl font-bold text-emerald-500 tabular-nums">${formatNumber(totalReturn)}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-muted-foreground">Profit</p>
                  <p className="text-lg font-bold text-emerald-400 tabular-nums">+${formatNumber(expectedProfit)}</p>
                </div>
              </div>
              
              <Button
                onClick={onDeposit}
                disabled={isLoading || numAmount <= 0 || numAmount > userBalance}
                className="w-full h-12 bg-emerald-500 hover:bg-emerald-600 text-white font-bold rounded-xl shadow-lg shadow-emerald-500/20 transition-all disabled:opacity-50"
              >
                {isLoading ? (
                  <span className="flex items-center gap-2">
                    <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    Processing...
                  </span>
                ) : (
                  <span className="flex items-center gap-2">
                    <Lock className="w-4 h-4" />
                    Deposit Now
                  </span>
                )}
              </Button>
              
              <p className="text-[10px] text-muted-foreground text-center mt-3">
                2% penalty for early withdrawal
              </p>
            </div>
          </>
        )}
      </div>

      {/* Active Deposits - Minimal Cards */}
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
                    : "bg-card border-border/60"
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
