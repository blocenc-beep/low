import { Shield, TrendingUp, AlertCircle } from "lucide-react";
import { formatNumber } from "@/lib/formatNumber";
import { GrowthCalculator } from "./GrowthCalculator";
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

interface SavingsSanctuaryProps {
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

export const SavingsSanctuary = ({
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
}: SavingsSanctuaryProps) => {
  const totalSaved = userSavings.reduce((sum, s) => sum + s.amount, 0);

  return (
    <div className="space-y-4 animate-in fade-in slide-in-from-left-4 duration-300">
      {/* Total Savings Card */}
      <div className="p-5 rounded-xl bg-gradient-to-br from-emerald-500/10 to-emerald-500/5 border border-emerald-500/20">
        <div className="flex items-center justify-between mb-1">
          <span className="text-sm text-muted-foreground font-medium">Total Savings</span>
          <div className="flex items-center gap-1.5 px-2 py-0.5 bg-emerald-500/15 rounded-full">
            <Shield className="w-3 h-3 text-emerald-400" />
            <span className="text-[10px] font-semibold text-emerald-400">SECURED</span>
          </div>
        </div>
        
        <p className="text-3xl font-bold tabular-nums mb-2">${formatNumber(totalSaved)}</p>
        
        <div className="flex items-center gap-3 text-sm">
          <div className="flex items-center gap-1.5 text-emerald-400">
            <TrendingUp className="w-3.5 h-3.5" />
            <span className="font-medium">+${formatNumber(totalEarned)}</span>
          </div>
          <span className="text-muted-foreground">·</span>
          <span className="text-muted-foreground">{currentAPY}% APY</span>
        </div>
      </div>

      {/* Deposit Section */}
      <div className="p-5 rounded-xl bg-card border border-border">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground mb-4">Deposit</h3>
        
        <GrowthCalculator
          amount={savingsAmount}
          setAmount={setSavingsAmount}
          selectedDuration={selectedDuration}
          setSelectedDuration={setSelectedDuration}
          maxAmount={userBalance}
          onDeposit={onDeposit}
          isLoading={isLoading}
          currentAPY={currentAPY}
        />
      </div>

      {/* Active Deposits */}
      {userSavings.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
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
                <div key={saving.id} className="p-4 rounded-xl bg-card border border-border">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-baseline gap-2">
                      <span className="text-lg font-bold tabular-nums">${formatNumber(saving.amount)}</span>
                      <span className="text-xs text-muted-foreground">{saving.duration_days}d</span>
                    </div>
                    <div className="text-right">
                      <span className="text-sm font-semibold text-emerald-400">+${formatNumber(saving.expected_profit)}</span>
                      <p className="text-xs text-muted-foreground">{daysLeft}d left</p>
                    </div>
                  </div>
                  
                  <div className="mb-3">
                    <Progress value={progress} className="h-1.5" />
                    <div className="flex justify-end mt-1">
                      <span className="text-[10px] text-muted-foreground tabular-nums">{Math.round(progress)}%</span>
                    </div>
                  </div>
                  
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onWithdrawEarly(saving.id)}
                    className="w-full text-xs border-amber-500/30 text-amber-500 hover:bg-amber-500/10 hover:text-amber-400"
                  >
                    <AlertCircle className="w-3 h-3 mr-1.5" />
                    Withdraw Early -2%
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