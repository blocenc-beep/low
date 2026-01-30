import { Shield, TrendingUp } from "lucide-react";
import { formatNumber } from "@/lib/formatNumber";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";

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
  { days: 7, label: "7d", bonus: 0 },
  { days: 30, label: "30d", bonus: 0.5 },
  { days: 90, label: "90d", bonus: 1 },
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
    <div className="space-y-5 animate-in fade-in slide-in-from-bottom-4 duration-500">
      
      {/* ========== SIMPLIFIED HEADER ========== */}
      <div className="relative overflow-hidden rounded-2xl bg-card/80 backdrop-blur-sm border border-border/60 p-6">
        {/* Subtle top glow */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(16,185,129,0.08),transparent_70%)]" />
        
        <div className="relative text-center">
          {/* Simple Icon */}
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 mb-4">
            <Shield className="w-6 h-6 text-emerald-500" />
          </div>
          
          {/* Amount */}
          <p className="text-3xl font-bold tabular-nums mb-1">${formatNumber(totalSaved)}</p>
          <p className="text-sm text-muted-foreground">Total Savings</p>
          
          {/* Stats Row */}
          <div className="flex items-center justify-center gap-6 mt-4 pt-4 border-t border-border/50">
            <div className="text-center">
              <p className="text-lg font-bold text-emerald-500 tabular-nums flex items-center justify-center gap-1">
                <TrendingUp className="w-4 h-4" />
                +${formatNumber(totalEarned)}
              </p>
              <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Earned</p>
            </div>
            <div className="h-8 w-px bg-border/50" />
            <div className="text-center">
              <p className="text-lg font-bold text-emerald-500 tabular-nums">{totalAPY}%</p>
              <p className="text-[10px] text-muted-foreground uppercase tracking-wide">APY</p>
            </div>
          </div>
        </div>
      </div>

      {/* ========== DEPOSIT FORM ========== */}
      <div className="p-5 rounded-2xl bg-card/80 backdrop-blur-sm border border-border/60">
        <h3 className="text-sm font-semibold text-foreground mb-4">Deposit</h3>
        
        {/* Amount Input */}
        <div className="relative">
          <span className="absolute left-4 top-1/2 -translate-y-1/2 text-lg text-muted-foreground">$</span>
          <Input
            type="number"
            value={savingsAmount}
            onChange={(e) => {
              const val = parseFloat(e.target.value) || 0;
              if (val <= userBalance) setSavingsAmount(e.target.value);
            }}
            placeholder="0.00"
            className="pl-9 pr-16 h-12 text-xl font-bold bg-background/50 border-border focus:border-emerald-500 rounded-xl tabular-nums"
          />
          <button 
            onClick={() => setSavingsAmount(userBalance.toString())}
            className="absolute right-3 top-1/2 -translate-y-1/2 px-2.5 py-1 text-xs font-semibold text-emerald-600 hover:text-emerald-500 transition-colors"
          >
            MAX
          </button>
        </div>
        <p className="text-xs text-muted-foreground mt-2 text-right tabular-nums">
          Available: ${formatNumber(userBalance)}
        </p>

        {/* Duration Pills */}
        <div className="mt-5">
          <label className="text-xs font-medium text-muted-foreground block mb-2">Lock Period</label>
          <div className="flex gap-2">
            {durations.map((d) => (
              <button
                key={d.days}
                onClick={() => setSelectedDuration(d.days)}
                className={`flex-1 py-3 rounded-xl font-semibold text-sm transition-all ${
                  selectedDuration === d.days
                    ? "bg-emerald-500 text-white shadow-lg shadow-emerald-500/25"
                    : "bg-muted/50 text-muted-foreground hover:bg-muted"
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>

        {/* Summary */}
        {numAmount > 0 && (
          <div className="mt-5 p-4 rounded-xl bg-muted/30 border border-border/50 space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Deposit</span>
              <span className="font-medium tabular-nums">${formatNumber(numAmount)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Interest ({totalAPY}%)</span>
              <span className="font-medium text-emerald-500 tabular-nums">+${formatNumber(expectedProfit)}</span>
            </div>
            <div className="h-px bg-border/50 my-2" />
            <div className="flex justify-between">
              <span className="font-medium">Total Return</span>
              <span className="font-bold tabular-nums">${formatNumber(totalReturn)}</span>
            </div>
          </div>
        )}

        {/* CTA Button */}
        <Button
          onClick={onDeposit}
          disabled={isLoading || numAmount <= 0 || numAmount > userBalance}
          className="w-full h-12 mt-5 bg-emerald-500 hover:bg-emerald-600 text-white font-semibold rounded-xl transition-all"
        >
          {isLoading ? "Processing..." : "Lock Funds"}
        </Button>
      </div>

      {/* ========== ACTIVE DEPOSITS ========== */}
      {userSavings.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-muted-foreground">
            Active Deposits ({userSavings.length})
          </h3>
          
          <div className="space-y-2">
            {userSavings.map((saving) => {
              const endDate = new Date(saving.end_date);
              const startDate = new Date(saving.start_date);
              const now = new Date();
              const totalDays = (endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24);
              const daysElapsed = (now.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24);
              const progress = Math.min(100, (daysElapsed / totalDays) * 100);
              const daysLeft = Math.max(0, Math.ceil((endDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)));

              return (
                <div key={saving.id} className="p-4 rounded-xl bg-card/80 backdrop-blur-sm border border-border/60">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-lg font-bold tabular-nums">${formatNumber(saving.amount)}</span>
                    <span className="text-sm font-semibold text-emerald-500 tabular-nums">+${formatNumber(saving.expected_profit)}</span>
                  </div>
                  
                  <Progress value={progress} className="h-1.5 bg-muted/30" />
                  
                  <div className="flex justify-between mt-2 text-xs text-muted-foreground">
                    <span>{Math.round(progress)}% complete</span>
                    <span className="tabular-nums">{daysLeft}d left</span>
                  </div>
                  
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onWithdrawEarly(saving.id)}
                    className="w-full mt-3 text-amber-500 hover:bg-amber-500/10 hover:text-amber-400"
                  >
                    Unlock Early (-2%)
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
