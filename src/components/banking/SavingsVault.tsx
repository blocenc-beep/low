import { useState } from "react";
import { Shield, TrendingUp, Lock, Unlock, Sparkles, Plus, History, ArrowDownToLine, ChevronDown, ChevronUp } from "lucide-react";
import { formatNumber } from "@/lib/formatNumber";
import { Input } from "@/components/ui/input";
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
  { days: 7, label: "7D", bonus: 0 },
  { days: 30, label: "30D", bonus: 0.5 },
  { days: 90, label: "90D", bonus: 1 },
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
  const [isDepositOpen, setIsDepositOpen] = useState(true);
  const totalSaved = userSavings.reduce((sum, s) => sum + s.amount, 0);
  const numAmount = parseFloat(savingsAmount) || 0;
  const duration = durations.find(d => d.days === selectedDuration) || durations[1];
  const totalAPY = currentAPY + duration.bonus;
  
  const expectedEarnings = numAmount > 0 
    ? (numAmount * totalAPY / 100) * (duration.days / 365)
    : 0;

  return (
    <div className="space-y-4">
      
      {/* Quick Actions */}
      <div className="flex justify-center gap-6 py-2">
        <button 
          onClick={() => setIsDepositOpen(!isDepositOpen)}
          className="flex flex-col items-center gap-2 group"
        >
          <div className="w-14 h-14 rounded-full bg-gradient-to-br from-emerald-500/20 to-emerald-600/10 border border-emerald-500/30 flex items-center justify-center group-hover:scale-105 group-active:scale-95 transition-transform">
            <Plus className="w-6 h-6 text-emerald-400" />
          </div>
          <span className="text-xs font-medium text-white/60">Deposit</span>
        </button>
        
        <button className="flex flex-col items-center gap-2 group opacity-50">
          <div className="w-14 h-14 rounded-full bg-white/5 border border-white/10 flex items-center justify-center">
            <ArrowDownToLine className="w-6 h-6 text-white/40" />
          </div>
          <span className="text-xs font-medium text-white/40">Withdraw</span>
        </button>
        
        <button className="flex flex-col items-center gap-2 group opacity-50">
          <div className="w-14 h-14 rounded-full bg-white/5 border border-white/10 flex items-center justify-center">
            <History className="w-6 h-6 text-white/40" />
          </div>
          <span className="text-xs font-medium text-white/40">History</span>
        </button>
      </div>

      {/* APY Badge */}
      <div className="flex justify-center">
        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full phantom-card">
          <Sparkles className="w-4 h-4 text-emerald-400" />
          <span className="text-sm font-semibold text-white">{currentAPY}% APY</span>
          <span className="text-xs text-white/40">Base Rate</span>
        </div>
      </div>

      {/* Deposit Card - Collapsible */}
      <div className={cn(
        "phantom-card rounded-3xl overflow-hidden transition-all duration-300",
        isDepositOpen ? "opacity-100" : "opacity-60"
      )}>
        <button 
          onClick={() => setIsDepositOpen(!isDepositOpen)}
          className="w-full p-4 flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 flex items-center justify-center">
              <Lock className="w-5 h-5 text-emerald-400" />
            </div>
            <div className="text-left">
              <p className="text-sm font-semibold text-white">Add to Vault</p>
              <p className="text-xs text-white/40">Lock funds to earn interest</p>
            </div>
          </div>
          {isDepositOpen ? (
            <ChevronUp className="w-5 h-5 text-white/40" />
          ) : (
            <ChevronDown className="w-5 h-5 text-white/40" />
          )}
        </button>

        {isDepositOpen && (
          <div className="px-4 pb-5 space-y-4 animate-in fade-in slide-in-from-top-2 duration-300">
            {/* Amount Input */}
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-2xl font-bold text-white/30">$</span>
              <Input
                type="number"
                value={savingsAmount}
                onChange={(e) => {
                  const val = parseFloat(e.target.value) || 0;
                  if (val <= userBalance) setSavingsAmount(e.target.value);
                }}
                placeholder="0"
                className="pl-10 pr-20 h-16 text-3xl font-bold bg-white/5 border-white/10 text-white placeholder:text-white/20 rounded-2xl tabular-nums text-center focus:border-emerald-500/50 focus:ring-emerald-500/20"
              />
              <button 
                onClick={() => setSavingsAmount(userBalance.toString())}
                className="absolute right-3 top-1/2 -translate-y-1/2 px-3 py-1.5 text-xs font-bold text-emerald-400 bg-emerald-500/20 hover:bg-emerald-500/30 rounded-lg transition-colors"
              >
                MAX
              </button>
            </div>
            
            <p className="text-xs text-white/40 text-center">
              Available: <span className="text-white/60 font-medium tabular-nums">${formatNumber(userBalance)}</span>
            </p>

            {/* Duration Pills */}
            <div className="flex gap-2">
              {durations.map((d) => {
                const isSelected = selectedDuration === d.days;
                const apy = currentAPY + d.bonus;
                return (
                  <button
                    key={d.days}
                    onClick={() => setSelectedDuration(d.days)}
                    className={cn(
                      "flex-1 py-4 rounded-2xl transition-all text-center relative overflow-hidden",
                      isSelected
                        ? "bg-gradient-to-br from-emerald-500/20 to-emerald-600/10 border border-emerald-500/40"
                        : "bg-white/5 border border-white/10 hover:border-white/20"
                    )}
                  >
                    <p className={cn(
                      "text-lg font-bold",
                      isSelected ? "text-white" : "text-white/60"
                    )}>{d.label}</p>
                    <p className={cn(
                      "text-xs mt-0.5",
                      isSelected ? "text-emerald-400" : "text-white/40"
                    )}>{apy}%</p>
                  </button>
                );
              })}
            </div>

            {/* Earnings Preview */}
            {numAmount > 0 && (
              <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-white/60">Expected Earnings</span>
                  <div className="text-right">
                    <p className="text-lg font-bold text-emerald-400 tabular-nums">+${expectedEarnings.toFixed(2)}</p>
                    <p className="text-[10px] text-white/40">after {duration.days} days</p>
                  </div>
                </div>
              </div>
            )}

            {/* Lock Button */}
            <button
              onClick={onDeposit}
              disabled={isLoading || numAmount <= 0 || numAmount > userBalance}
              className="w-full h-14 bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-600 hover:to-emerald-700 text-white font-bold rounded-2xl shadow-lg shadow-emerald-500/25 transition-all disabled:opacity-50 disabled:shadow-none active:scale-[0.98] flex items-center justify-center gap-2"
            >
              {isLoading ? (
                <>
                  <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Processing...
                </>
              ) : (
                <>
                  <Lock className="w-5 h-5" />
                  Lock Funds
                </>
              )}
            </button>
            
            <p className="text-[10px] text-white/30 text-center">
              Early withdrawal incurs 2% penalty
            </p>
          </div>
        )}
      </div>

      {/* Active Deposits */}
      {userSavings.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <span className="text-sm font-semibold text-white">Active Deposits</span>
            <span className="text-xs text-emerald-400 font-medium px-2.5 py-1 bg-emerald-500/10 rounded-full">
              {userSavings.length} active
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
                  "phantom-card p-4 rounded-2xl transition-all",
                  isComplete && "ring-1 ring-emerald-500/50"
                )}
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <div className="relative">
                      {/* Circular Progress Ring */}
                      <svg className="w-12 h-12 -rotate-90">
                        <circle
                          cx="24"
                          cy="24"
                          r="20"
                          fill="none"
                          stroke="rgba(255,255,255,0.1)"
                          strokeWidth="4"
                        />
                        <circle
                          cx="24"
                          cy="24"
                          r="20"
                          fill="none"
                          stroke={isComplete ? "#10b981" : "#8b5cf6"}
                          strokeWidth="4"
                          strokeLinecap="round"
                          strokeDasharray={`${progress * 1.256} 125.6`}
                          className="transition-all duration-500"
                        />
                      </svg>
                      <div className="absolute inset-0 flex items-center justify-center">
                        {isComplete ? (
                          <Unlock className="w-5 h-5 text-emerald-400" />
                        ) : (
                          <Lock className="w-4 h-4 text-white/40" />
                        )}
                      </div>
                    </div>
                    <div>
                      <p className="text-lg font-bold text-white tabular-nums">${formatNumber(saving.amount)}</p>
                      <p className="text-xs text-white/40">
                        +${formatNumber(saving.expected_profit)} · {saving.interest_rate}%
                      </p>
                    </div>
                  </div>
                  <div className={cn(
                    "px-3 py-1.5 rounded-xl text-xs font-bold",
                    isComplete 
                      ? "bg-emerald-500/20 text-emerald-400" 
                      : "bg-white/5 text-white/60"
                  )}>
                    {isComplete ? "Ready" : `${daysLeft}d`}
                  </div>
                </div>

                <button
                  onClick={() => onWithdrawEarly(saving.id)}
                  className={cn(
                    "w-full py-3 rounded-xl text-sm font-semibold transition-all",
                    isComplete
                      ? "bg-gradient-to-r from-emerald-500 to-emerald-600 text-white hover:from-emerald-600 hover:to-emerald-700 shadow-lg shadow-emerald-500/20"
                      : "bg-white/5 text-white/40 hover:bg-white/10"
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
