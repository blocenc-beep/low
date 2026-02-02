import { useState } from "react";
import { Shield, TrendingUp, Lock, Unlock, Sparkles, Plus, History, ArrowDownToLine, ChevronDown, ChevronUp, Wallet, PiggyBank, CheckCircle2 } from "lucide-react";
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
  { days: 7, label: "7 Days", bonus: 0, desc: "Flexible" },
  { days: 30, label: "30 Days", bonus: 0.5, desc: "Popular" },
  { days: 90, label: "90 Days", bonus: 1, desc: "Best Rate" },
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
  
  const expectedEarnings = numAmount > 0 
    ? (numAmount * totalAPY / 100) * (duration.days / 365)
    : 0;

  return (
    <div className="space-y-4 pb-8">
      
      {/* Hero Stats Card - More compact on desktop */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-600/40 via-teal-600/30 to-cyan-700/40 border border-emerald-400/40 p-4 shadow-lg shadow-emerald-500/10">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-emerald-400/20 via-transparent to-transparent" />
        <div className="absolute -top-16 -right-16 w-32 h-32 bg-emerald-400/20 rounded-full blur-3xl" />
        <div className="absolute -bottom-10 -left-10 w-24 h-24 bg-teal-400/15 rounded-full blur-2xl" />
        
        <div className="relative">
          <div className="flex items-center gap-2.5 mb-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/30 backdrop-blur-sm border border-emerald-400/40 flex items-center justify-center shadow-inner">
              <PiggyBank className="w-5 h-5 text-emerald-300" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Savings Vault</h2>
              <p className="text-[10px] text-emerald-200/70">Secure & Earn Interest</p>
            </div>
          </div>
          
          <div className="grid grid-cols-3 gap-2">
            <div className="bg-black/30 backdrop-blur-sm rounded-xl p-2.5 text-center border border-white/10">
              <p className="text-lg font-bold text-white tabular-nums">${formatNumber(totalSaved)}</p>
              <p className="text-[9px] text-emerald-200/60 uppercase tracking-wide">Total Saved</p>
            </div>
            <div className="bg-black/30 backdrop-blur-sm rounded-xl p-2.5 text-center border border-emerald-400/20">
              <p className="text-lg font-bold text-emerald-300 tabular-nums">{currentAPY}%</p>
              <p className="text-[9px] text-emerald-200/60 uppercase tracking-wide">APY</p>
            </div>
            <div className="bg-black/30 backdrop-blur-sm rounded-xl p-2.5 text-center border border-emerald-400/20">
              <p className="text-lg font-bold text-emerald-300 tabular-nums">+${formatNumber(totalEarned)}</p>
              <p className="text-[9px] text-emerald-200/60 uppercase tracking-wide">Earned</p>
            </div>
          </div>
        </div>
      </div>

      {/* Deposit Section - Streamlined */}
      <div className="bg-gradient-to-b from-white/[0.06] to-white/[0.02] rounded-2xl p-4 space-y-4 border border-white/10 shadow-xl shadow-black/20">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-emerald-500/25 flex items-center justify-center">
            <Lock className="w-4 h-4 text-emerald-400" />
          </div>
          <div>
            <p className="text-sm font-semibold text-white">Lock Funds</p>
            <p className="text-[10px] text-white/40">Choose amount & duration</p>
          </div>
        </div>

        {/* Amount Input - Compact */}
        <div className="space-y-1.5">
          <label className="text-[10px] text-white/50 uppercase tracking-wide px-1">Amount to Deposit</label>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xl font-bold text-white/30">$</span>
            <Input
              type="number"
              value={savingsAmount}
              onChange={(e) => {
                const val = parseFloat(e.target.value) || 0;
                if (val <= userBalance) setSavingsAmount(e.target.value);
              }}
              placeholder="0"
              className="pl-8 pr-16 h-12 text-2xl font-bold bg-white/5 border-white/10 text-white placeholder:text-white/20 rounded-xl tabular-nums text-center focus:border-emerald-500/50 focus:ring-emerald-500/20"
            />
            <button 
              onClick={() => setSavingsAmount(userBalance.toString())}
              className="absolute right-2 top-1/2 -translate-y-1/2 px-2.5 py-1 text-[10px] font-bold text-emerald-400 bg-emerald-500/20 hover:bg-emerald-500/30 rounded-md transition-colors border border-emerald-500/30"
            >
              MAX
            </button>
          </div>
          <div className="flex items-center justify-between px-1">
            <span className="text-[10px] text-white/40">Available Balance</span>
            <span className="text-[10px] text-white/60 font-medium tabular-nums flex items-center gap-1">
              <Wallet className="w-2.5 h-2.5" />
              ${formatNumber(userBalance)}
            </span>
          </div>
        </div>

        {/* Duration Selection - Compact */}
        <div className="space-y-1.5">
          <label className="text-[10px] text-white/50 uppercase tracking-wide px-1">Lock Period</label>
          <div className="grid grid-cols-3 gap-1.5">
            {durations.map((d) => {
              const isSelected = selectedDuration === d.days;
              const apy = currentAPY + d.bonus;
              return (
                <button
                  key={d.days}
                  onClick={() => setSelectedDuration(d.days)}
                  className={cn(
                    "relative py-3 px-2 rounded-xl transition-all text-center overflow-hidden",
                    isSelected
                      ? "bg-gradient-to-br from-emerald-500/30 to-teal-600/20 border-2 border-emerald-400/60 shadow-lg shadow-emerald-500/15"
                      : "bg-white/5 border border-white/10 hover:border-white/20 hover:bg-white/8"
                  )}
                >
                  {d.desc === "Best Rate" && (
                    <div className="absolute top-0.5 right-0.5 px-1 py-0.5 bg-emerald-500 rounded text-[7px] font-bold text-white">
                      BEST
                    </div>
                  )}
                  {d.desc === "Popular" && (
                    <div className="absolute top-0.5 right-0.5 px-1 py-0.5 bg-amber-500 rounded text-[7px] font-bold text-white">
                      HOT
                    </div>
                  )}
                  <p className={cn(
                    "text-sm font-bold",
                    isSelected ? "text-white" : "text-white/60"
                  )}>{d.label}</p>
                  <p className={cn(
                    "text-xs font-semibold",
                    isSelected ? "text-emerald-300" : "text-white/40"
                  )}>{apy}% APY</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Earnings Preview - Compact */}
        <div className="p-3 rounded-xl bg-gradient-to-r from-emerald-500/20 to-teal-500/15 border border-emerald-400/30">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-emerald-300" />
              <span className="text-xs text-white/70">Expected Earnings</span>
            </div>
            <div className="text-right">
              <p className="text-lg font-bold text-emerald-300 tabular-nums">
                +${numAmount > 0 ? expectedEarnings.toFixed(2) : "0.00"}
              </p>
              <p className="text-[9px] text-white/40">after {duration.days} days</p>
            </div>
          </div>
        </div>

        {/* Deposit Button - Prominent */}
        <button
          onClick={onDeposit}
          disabled={isLoading || numAmount <= 0 || numAmount > userBalance}
          className="w-full h-12 bg-gradient-to-r from-emerald-500 via-emerald-600 to-teal-600 hover:from-emerald-400 hover:via-emerald-500 hover:to-teal-500 text-white font-bold rounded-xl shadow-lg shadow-emerald-500/30 transition-all disabled:opacity-50 disabled:shadow-none active:scale-[0.98] flex items-center justify-center gap-2 text-base border border-emerald-400/30"
        >
          {isLoading ? (
            <>
              <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              Processing...
            </>
          ) : (
            <>
              <Lock className="w-4 h-4" />
              Deposit & Lock
            </>
          )}
        </button>
        
        <p className="text-[9px] text-white/30 text-center flex items-center justify-center gap-1">
          <Shield className="w-2.5 h-2.5" />
          Early withdrawal incurs 2% penalty
        </p>
      </div>

      {/* Active Deposits - Compact */}
      {userSavings.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-semibold text-white">Your Deposits</span>
            <span className="text-[10px] text-emerald-400 font-medium px-2 py-0.5 bg-emerald-500/15 rounded-full border border-emerald-500/25">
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
                  "bg-white/[0.04] p-3 rounded-xl transition-all border border-white/10",
                  isComplete && "ring-1 ring-emerald-500/50 bg-emerald-500/5"
                )}
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2.5">
                    <div className="relative">
                      {/* Circular Progress Ring - Smaller */}
                      <svg className="w-10 h-10 -rotate-90">
                        <circle
                          cx="20"
                          cy="20"
                          r="16"
                          fill="none"
                          stroke="rgba(255,255,255,0.1)"
                          strokeWidth="3"
                        />
                        <circle
                          cx="20"
                          cy="20"
                          r="16"
                          fill="none"
                          stroke={isComplete ? "#10b981" : "#14b8a6"}
                          strokeWidth="3"
                          strokeLinecap="round"
                          strokeDasharray={`${progress * 1.005} 100.5`}
                          className="transition-all duration-500"
                          style={{
                            filter: isComplete ? 'drop-shadow(0 0 4px #10b981)' : undefined
                          }}
                        />
                      </svg>
                      <div className="absolute inset-0 flex items-center justify-center">
                        {isComplete ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                        ) : (
                          <Lock className="w-3.5 h-3.5 text-white/40" />
                        )}
                      </div>
                    </div>
                    <div>
                      <p className="text-base font-bold text-white tabular-nums">${formatNumber(saving.amount)}</p>
                      <p className="text-[10px] text-emerald-400">
                        +${formatNumber(saving.expected_profit)} · {saving.interest_rate}% APY
                      </p>
                    </div>
                  </div>
                  <div className={cn(
                    "px-2 py-1 rounded-lg text-xs font-bold",
                    isComplete 
                      ? "bg-emerald-500/20 text-emerald-400" 
                      : "bg-white/5 text-white/60"
                  )}>
                    {isComplete ? "Ready!" : `${daysLeft}d`}
                  </div>
                </div>

                <button
                  onClick={() => onWithdrawEarly(saving.id)}
                  className={cn(
                    "w-full py-2.5 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1.5",
                    isComplete
                      ? "bg-gradient-to-r from-emerald-500 to-teal-600 text-white hover:from-emerald-600 hover:to-teal-700 shadow-md shadow-emerald-500/25"
                      : "bg-white/5 text-white/50 hover:bg-white/10 hover:text-white/70"
                  )}
                >
                  {isComplete ? (
                    <>
                      <Unlock className="w-3.5 h-3.5" />
                      Claim ${formatNumber(saving.amount + saving.expected_profit)}
                    </>
                  ) : (
                    "Withdraw Early (-2% penalty)"
                  )}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Empty State - Compact */}
      {userSavings.length === 0 && (
        <div className="text-center py-6 bg-white/[0.03] rounded-xl border border-white/10">
          <PiggyBank className="w-10 h-10 text-white/20 mx-auto mb-2" />
          <p className="text-xs text-white/40">No active deposits yet</p>
          <p className="text-[10px] text-white/30 mt-0.5">Start saving to earn interest!</p>
        </div>
      )}
    </div>
  );
};