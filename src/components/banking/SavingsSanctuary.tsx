import { Shield, Lock, TrendingUp, Clock, AlertCircle } from "lucide-react";
import { formatNumber } from "@/lib/formatNumber";
import { GrowthCalculator } from "./GrowthCalculator";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";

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
    <div className="space-y-6 animate-in fade-in slide-in-from-left-4 duration-300">
      {/* Security Badge */}
      <div className="p-4 rounded-2xl bg-gradient-to-r from-blue-500/10 via-emerald-500/10 to-blue-500/5 border border-blue-500/20 backdrop-blur-sm">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-xl bg-gradient-to-br from-blue-500/30 to-emerald-500/20 border border-blue-400/30">
            <Shield className="w-6 h-6 text-blue-400" />
          </div>
          <div>
            <h3 className="font-bold text-foreground flex items-center gap-2">
              Your Funds Are Protected
              <span className="px-2 py-0.5 bg-emerald-500/20 text-emerald-400 text-[10px] font-bold rounded-full">SECURED</span>
            </h3>
            <p className="text-sm text-muted-foreground">100% Principal Guaranteed • Dynamic APY</p>
          </div>
        </div>
      </div>

      {/* Balance Overview */}
      <div className="p-5 rounded-2xl bg-gradient-to-br from-emerald-500/5 via-blue-500/5 to-transparent border border-emerald-500/20">
        <div className="flex items-center justify-between mb-4">
          <span className="text-sm text-muted-foreground">Your Savings Balance</span>
          <span className="text-xs text-emerald-400 font-medium">{currentAPY}% APY</span>
        </div>
        <div className="flex items-end justify-between">
          <div>
            <p className="text-4xl font-bold tracking-tight">${formatNumber(totalSaved)}</p>
            <div className="flex items-center gap-2 mt-1">
              <TrendingUp className="w-4 h-4 text-emerald-400" />
              <span className="text-sm text-emerald-400 font-semibold">+${formatNumber(totalEarned)} earned</span>
            </div>
          </div>
          <div className="text-right">
            <p className="text-xs text-muted-foreground">Active Deposits</p>
            <p className="text-2xl font-bold">{userSavings.length}</p>
          </div>
        </div>
      </div>

      {/* Growth Calculator */}
      <div className="p-5 rounded-2xl bg-card/50 border border-border backdrop-blur-sm">
        <div className="flex items-center gap-2 mb-5">
          <div className="p-2 rounded-lg bg-emerald-500/20">
            <TrendingUp className="w-5 h-5 text-emerald-400" />
          </div>
          <h3 className="font-bold text-lg text-foreground">Growth Calculator</h3>
        </div>
        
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
          <h3 className="font-bold text-foreground flex items-center gap-2">
            <Lock className="w-4 h-4 text-emerald-400" />
            Active Deposits ({userSavings.length})
          </h3>
          
          <div className="space-y-3">
            {userSavings.map((saving) => {
              const endDate = new Date(saving.end_date);
              const startDate = new Date(saving.start_date);
              const now = new Date();
              const totalDays = (endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24);
              const daysElapsed = (now.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24);
              const progress = Math.min(100, (daysElapsed / totalDays) * 100);
              const daysLeft = Math.max(0, Math.ceil((endDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)));

              return (
                <div key={saving.id} className="p-4 rounded-xl bg-card border border-border hover:border-emerald-500/30 transition-colors">
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <p className="font-bold text-lg">${formatNumber(saving.amount)}</p>
                      <p className="text-xs text-muted-foreground">{saving.duration_days} days @ {saving.interest_rate}% APY</p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold text-emerald-400">+${formatNumber(saving.expected_profit)}</p>
                      <p className="text-xs text-muted-foreground flex items-center gap-1 justify-end">
                        <Clock className="w-3 h-3" />
                        {daysLeft} days left
                      </p>
                    </div>
                  </div>
                  
                  {/* Progress Bar */}
                  <div className="h-2 rounded-full bg-muted/50 overflow-hidden mb-3">
                    <div 
                      className="h-full bg-gradient-to-r from-emerald-500 to-blue-500 transition-all duration-500"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                  
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onWithdrawEarly(saving.id)}
                    className="w-full text-xs border-amber-500/30 text-amber-400 hover:bg-amber-500/10 hover:text-amber-400"
                  >
                    <AlertCircle className="w-3 h-3 mr-1" />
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
