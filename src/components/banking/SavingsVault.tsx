import { Lock, Shield, TrendingUp, AlertCircle, Sparkles } from "lucide-react";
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
  const dailyRate = totalAPY / 365 / 100;
  const expectedProfit = numAmount * dailyRate * selectedDuration;
  const totalReturn = numAmount + expectedProfit;
  
  const endDate = new Date();
  endDate.setDate(endDate.getDate() + selectedDuration);

  return (
    <div className="space-y-5 animate-in fade-in slide-in-from-bottom-4 duration-500">
      {/* Vault Header - Circular Vault Design */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-500/20 via-emerald-600/10 to-emerald-900/20 border border-emerald-500/30 p-6">
        {/* Glow Effect */}
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(16,185,129,0.15),transparent_70%)]" />
        
        <div className="relative flex flex-col items-center text-center">
          {/* Vault Icon with Ring */}
          <div className="relative mb-4">
            <div className="absolute inset-0 rounded-full bg-emerald-500/20 blur-xl scale-150" />
            <div className="relative w-20 h-20 rounded-full bg-gradient-to-br from-emerald-400/30 to-emerald-600/30 border-2 border-emerald-500/50 flex items-center justify-center">
              <div className="w-14 h-14 rounded-full bg-gradient-to-br from-emerald-500/40 to-emerald-700/40 border border-emerald-400/50 flex items-center justify-center">
                <Shield className="w-7 h-7 text-emerald-400" />
              </div>
            </div>
            {/* Secured Badge */}
            <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 px-2 py-0.5 bg-emerald-500/20 border border-emerald-500/40 rounded-full">
              <div className="flex items-center gap-1">
                <Lock className="w-2.5 h-2.5 text-emerald-400" />
                <span className="text-[9px] font-bold text-emerald-400 uppercase tracking-wider">Secured</span>
              </div>
            </div>
          </div>
          
          {/* Amount Display */}
          <p className="text-3xl font-bold tabular-nums text-foreground mb-1">
            ${formatNumber(totalSaved)}
          </p>
          <p className="text-sm text-muted-foreground mb-3">Locked in Vault</p>
          
          {/* Stats Row */}
          <div className="flex items-center gap-4 text-sm">
            <div className="flex items-center gap-1.5 text-emerald-400">
              <TrendingUp className="w-3.5 h-3.5" />
              <span className="font-semibold tabular-nums">+${formatNumber(totalEarned)}</span>
            </div>
            <div className="h-4 w-px bg-emerald-500/30" />
            <div className="flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
              <span className="font-semibold text-emerald-400 tabular-nums">{totalAPY}% APY</span>
            </div>
          </div>
        </div>
      </div>

      {/* Add to Vault Form */}
      <div className="p-5 rounded-2xl bg-card border border-border">
        <h3 className="text-sm font-bold uppercase tracking-wider text-emerald-400 mb-4 flex items-center gap-2">
          <Lock className="w-4 h-4" />
          Add to Vault
        </h3>
        
        {/* Amount Input */}
        <div className="space-y-3">
          <div className="relative">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xl font-bold text-muted-foreground">$</span>
            <Input
              type="number"
              value={savingsAmount}
              onChange={(e) => {
                const val = parseFloat(e.target.value) || 0;
                if (val <= userBalance) setSavingsAmount(e.target.value);
              }}
              placeholder="0.00"
              className="pl-10 pr-16 h-14 text-2xl font-bold bg-background border-border focus:border-emerald-500 rounded-xl"
            />
            <button 
              onClick={() => setSavingsAmount(userBalance.toString())}
              className="absolute right-3 top-1/2 -translate-y-1/2 px-3 py-1.5 text-xs font-bold text-emerald-400 bg-emerald-500/15 hover:bg-emerald-500/25 rounded-lg transition-colors"
            >
              MAX
            </button>
          </div>
          <p className="text-xs text-muted-foreground text-right">
            Available: <span className="font-semibold tabular-nums">${formatNumber(userBalance)}</span>
          </p>
        </div>

        {/* Duration Selection - Radio Style */}
        <div className="mt-5 space-y-2">
          <label className="text-xs font-medium text-muted-foreground">Lock Period</label>
          <div className="grid grid-cols-3 gap-2">
            {durations.map((d) => (
              <button
                key={d.days}
                onClick={() => setSelectedDuration(d.days)}
                className={`relative p-3 rounded-xl border-2 transition-all ${
                  selectedDuration === d.days
                    ? "bg-emerald-500/15 border-emerald-500/50"
                    : "bg-card border-border hover:border-emerald-500/30"
                }`}
              >
                {selectedDuration === d.days && (
                  <div className="absolute top-2 right-2 w-2 h-2 rounded-full bg-emerald-400" />
                )}
                <p className="font-bold text-sm">{d.label}</p>
                <p className="text-xs text-emerald-400 font-semibold">{currentAPY + d.bonus}%</p>
              </button>
            ))}
          </div>
        </div>

        {/* Projection Summary */}
        {numAmount > 0 && (
          <div className="mt-5 p-4 rounded-xl bg-emerald-500/5 border border-emerald-500/20 space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">You deposit</span>
              <span className="font-semibold tabular-nums">${formatNumber(numAmount)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">You earn</span>
              <span className="font-semibold text-emerald-400 tabular-nums">+${formatNumber(expectedProfit)}</span>
            </div>
            <div className="h-px bg-emerald-500/20" />
            <div className="flex justify-between">
              <span className="text-sm font-medium">Total</span>
              <div className="text-right">
                <span className="font-bold tabular-nums">${formatNumber(totalReturn)}</span>
                <p className="text-xs text-muted-foreground">
                  on {endDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Lock Button */}
        <Button
          onClick={onDeposit}
          disabled={isLoading || numAmount <= 0 || numAmount > userBalance}
          className="w-full h-12 mt-5 bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-600 hover:to-emerald-700 text-white font-bold rounded-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Lock className="w-4 h-4 mr-2" />
          {isLoading ? "Processing..." : "Lock Funds"}
        </Button>
      </div>

      {/* Active Deposits */}
      {userSavings.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
            <Shield className="w-4 h-4 text-emerald-400" />
            My Deposits ({userSavings.length})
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
                <div key={saving.id} className="p-4 rounded-xl bg-card border border-border">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-baseline gap-2">
                      <span className="text-lg font-bold tabular-nums">${formatNumber(saving.amount)}</span>
                      <span className="text-xs text-muted-foreground px-1.5 py-0.5 bg-muted/50 rounded">{saving.duration_days}d</span>
                    </div>
                    <div className="text-right">
                      <span className="text-sm font-bold text-emerald-400 tabular-nums">+${formatNumber(saving.expected_profit)}</span>
                      <p className="text-xs text-muted-foreground tabular-nums">{daysLeft}d left</p>
                    </div>
                  </div>
                  
                  <div className="mb-3">
                    <Progress value={progress} className="h-1.5 bg-muted" />
                    <div className="flex justify-between mt-1">
                      <span className="text-[10px] text-muted-foreground">{Math.round(progress)}% complete</span>
                    </div>
                  </div>
                  
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onWithdrawEarly(saving.id)}
                    className="w-full text-xs border-amber-500/30 text-amber-500 hover:bg-amber-500/10 hover:text-amber-400"
                  >
                    <AlertCircle className="w-3 h-3 mr-1.5" />
                    Unlock Early (-2% penalty)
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
