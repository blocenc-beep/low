import { Shield, Lock, TrendingUp, Clock, AlertCircle, Info, Sparkles } from "lucide-react";
import { formatNumber } from "@/lib/formatNumber";
import { GrowthCalculator } from "./GrowthCalculator";
import { Button } from "@/components/ui/button";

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
    <div className="space-y-5 animate-in fade-in slide-in-from-left-4 duration-300">
      {/* Main Balance Card - BIG & CLEAR */}
      <div className="p-6 rounded-2xl bg-gradient-to-br from-emerald-500/10 via-blue-500/5 to-transparent border border-emerald-500/30">
        <div className="flex items-center gap-2 mb-1">
          <Shield className="w-4 h-4 text-emerald-400" />
          <span className="text-sm text-muted-foreground">💎 আপনার সেভিংস</span>
          <span className="ml-auto px-2 py-0.5 bg-emerald-500/20 text-emerald-400 text-[10px] font-bold rounded-full">
            🔒 সুরক্ষিত
          </span>
        </div>
        
        <p className="text-4xl font-bold tracking-tight mb-2">${formatNumber(totalSaved)}</p>
        
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-emerald-400" />
            <span className="text-sm text-emerald-400 font-semibold">+${formatNumber(totalEarned)} অর্জিত</span>
          </div>
          <span className="text-xs bg-emerald-500/20 text-emerald-400 px-2 py-1 rounded-full font-medium">
            {currentAPY}% profit/year
          </span>
        </div>
      </div>

      {/* Deposit Section - SINGLE FOCUS */}
      <div className="p-5 rounded-2xl bg-card/50 border border-border backdrop-blur-sm">
        <div className="flex items-center gap-2 mb-2">
          <div className="p-2 rounded-lg bg-emerald-500/20">
            <Sparkles className="w-5 h-5 text-emerald-400" />
          </div>
          <div>
            <h3 className="font-bold text-foreground">💰 টাকা জমা করুন</h3>
            <p className="text-xs text-muted-foreground">টাকা রাখুন, নিরাপদে বাড়ান</p>
          </div>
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

      {/* Active Deposits - SIMPLE LIST */}
      {userSavings.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-emerald-400" />
            <h3 className="font-bold text-foreground">📊 আপনার জমা ({userSavings.length}টি)</h3>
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

              return (
                <div key={saving.id} className="p-4 rounded-xl bg-card border border-border hover:border-emerald-500/30 transition-colors">
                  {/* Main Info Row */}
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <p className="font-bold text-lg">${formatNumber(saving.amount)}</p>
                      <p className="text-xs text-muted-foreground">{saving.duration_days} দিন</p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold text-emerald-400">+${formatNumber(saving.expected_profit)} profit</p>
                      <p className="text-xs text-muted-foreground">{daysLeft} দিন বাকি</p>
                    </div>
                  </div>
                  
                  {/* Progress Bar with Percentage */}
                  <div className="mb-3">
                    <div className="h-2.5 rounded-full bg-muted/50 overflow-hidden relative">
                      <div 
                        className="h-full bg-gradient-to-r from-emerald-500 to-blue-500 transition-all duration-500"
                        style={{ width: `${progress}%` }}
                      />
                      <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[9px] font-bold text-white mix-blend-difference">
                        {Math.round(progress)}%
                      </span>
                    </div>
                  </div>
                  
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onWithdrawEarly(saving.id)}
                    className="w-full text-xs border-amber-500/30 text-amber-400 hover:bg-amber-500/10 hover:text-amber-400"
                  >
                    <AlertCircle className="w-3 h-3 mr-1" />
                    আগে তুলে নিন (-2% জরিমানা)
                  </Button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Help Text - Bottom */}
      <div className="flex items-start gap-2 p-3 rounded-xl bg-muted/30 border border-border">
        <Info className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
        <p className="text-xs text-muted-foreground leading-relaxed">
          <span className="font-semibold text-foreground">ℹ️ সাহায্য:</span> আপনার টাকা ১০০% সুরক্ষিত। 
          সময়ের আগে তুলে নিলে ২% কেটে নেওয়া হবে।
        </p>
      </div>
    </div>
  );
};