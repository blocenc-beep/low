import { useState, useEffect, useMemo } from "react";
import { Shield, TrendingUp, Lock, Unlock, Sparkles, Wallet, PiggyBank, CheckCircle2, Percent, Activity } from "lucide-react";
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

interface PoolStats {
  id: string;
  total_deposits: number;
  total_loans: number;
  saving_interest_rate: number;
  loan_interest_rate: number;
  min_pool_threshold: number;
  updated_at: string;
  total_interest_earned?: number;
  saver_share_percent?: number;
  admin_share_percent?: number;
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
  poolStats?: PoolStats | null;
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
  poolStats,
}: SavingsVaultProps) => {
  const totalSaved = userSavings.reduce((sum, s) => sum + s.amount, 0);
  const numAmount = parseFloat(savingsAmount) || 0;
  const duration = durations.find(d => d.days === selectedDuration) || durations[1];
  const totalAPY = currentAPY + duration.bonus;
  
  const expectedEarnings = numAmount > 0 
    ? (numAmount * totalAPY / 100) * (duration.days / 365)
    : 0;

  // Real-time earnings counter
  const [realtimeEarned, setRealtimeEarned] = useState(totalEarned);
  
  useEffect(() => {
    // Calculate earnings per second based on user's savings
    const dailyRate = currentAPY / 365 / 100;
    const earningsPerSecond = totalSaved * dailyRate / 86400;
    
    if (totalSaved > 0 && earningsPerSecond > 0) {
      const interval = setInterval(() => {
        setRealtimeEarned(prev => prev + earningsPerSecond);
      }, 1000);
      
      return () => clearInterval(interval);
    }
  }, [totalSaved, currentAPY]);

  // Reset realtime counter when totalEarned changes
  useEffect(() => {
    setRealtimeEarned(totalEarned);
  }, [totalEarned]);

  // Calculate user's share of pool
  const userPoolShare = useMemo(() => {
    if (!poolStats || poolStats.total_deposits === 0) return 0;
    return (totalSaved / poolStats.total_deposits) * 100;
  }, [totalSaved, poolStats]);

  // Calculate projected annual profit
  const projectedAnnualProfit = useMemo(() => {
    if (!poolStats || totalSaved === 0) return 0;
    const totalInterest = poolStats.total_interest_earned || 0;
    const saverShare = (poolStats.saver_share_percent || 55) / 100;
    
    // Estimate based on current pool activity
    const userShareOfInterest = (userPoolShare / 100) * totalInterest * saverShare;
    // Annualize (assume pool stats reflect ~1 month of activity)
    return userShareOfInterest * 12;
  }, [poolStats, totalSaved, userPoolShare]);

  // Dynamic APY based on pool utilization
  const dynamicAPY = useMemo(() => {
    if (!poolStats) return currentAPY;
    const utilization = poolStats.total_loans / Math.max(poolStats.total_deposits, 1);
    // Higher utilization = higher APY (up to 10%)
    return Math.min(10, currentAPY + (utilization * 3));
  }, [poolStats, currentAPY]);

  return (
    <div className="space-y-5 pb-6">
      
      {/* Hero Stats Card */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-600/30 via-teal-600/20 to-emerald-700/30 border border-emerald-500/30 p-5">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-emerald-400/10 via-transparent to-transparent" />
        <div className="absolute -top-20 -right-20 w-40 h-40 bg-emerald-500/10 rounded-full blur-3xl" />
        
        <div className="relative">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 backdrop-blur-sm border border-emerald-400/30 flex items-center justify-center">
              <PiggyBank className="w-6 h-6 text-emerald-400" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">Savings Vault</h2>
              <p className="text-xs text-emerald-300/70">Earn from Borrower Interest</p>
            </div>
          </div>
          
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-black/20 backdrop-blur-sm rounded-2xl p-3 text-center border border-white/5">
              <p className="text-2xl font-bold text-white tabular-nums">${formatNumber(totalSaved)}</p>
              <p className="text-[10px] text-emerald-300/60 uppercase tracking-wide">Total Saved</p>
            </div>
            <div className="bg-black/20 backdrop-blur-sm rounded-2xl p-3 text-center border border-white/5">
              <p className="text-2xl font-bold text-emerald-400 tabular-nums">{dynamicAPY.toFixed(1)}%</p>
              <p className="text-[10px] text-emerald-300/60 uppercase tracking-wide">Dynamic APY</p>
            </div>
            <div className="bg-black/20 backdrop-blur-sm rounded-2xl p-3 text-center border border-white/5">
              <p className="text-2xl font-bold text-emerald-400 tabular-nums animate-pulse">+${realtimeEarned.toFixed(4)}</p>
              <p className="text-[10px] text-emerald-300/60 uppercase tracking-wide">Earned</p>
            </div>
          </div>
        </div>
      </div>

      {/* Pool Stats & Earnings Card */}
      {poolStats && (
        <div className="phantom-card rounded-3xl p-5 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-500/20 flex items-center justify-center">
              <Activity className="w-5 h-5 text-teal-400" />
            </div>
            <div>
              <p className="text-sm font-semibold text-white">Pool Performance</p>
              <p className="text-xs text-white/40">Your earnings from borrower interest</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
              <div className="flex items-center gap-2 mb-1">
                <Percent className="w-4 h-4 text-teal-400" />
                <span className="text-xs text-white/50">Your Share</span>
              </div>
              <p className="text-xl font-bold text-white tabular-nums">{userPoolShare.toFixed(2)}%</p>
            </div>
            <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
              <div className="flex items-center gap-2 mb-1">
                <TrendingUp className="w-4 h-4 text-emerald-400" />
                <span className="text-xs text-white/50">Annual Projection</span>
              </div>
              <p className="text-xl font-bold text-emerald-400 tabular-nums">${formatNumber(projectedAnnualProfit)}</p>
            </div>
          </div>

          {/* Pool Breakdown */}
          <div className="p-4 rounded-2xl bg-gradient-to-r from-teal-500/10 to-emerald-500/10 border border-teal-500/20">
            <p className="text-xs text-white/50 uppercase tracking-wide mb-3">Pool Stats</p>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm text-white/60">Total Deposits</span>
                <span className="text-sm font-semibold text-white tabular-nums">${formatNumber(poolStats.total_deposits)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-white/60">Active Loans</span>
                <span className="text-sm font-semibold text-amber-400 tabular-nums">${formatNumber(poolStats.total_loans)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-white/60">Interest Collected</span>
                <span className="text-sm font-semibold text-emerald-400 tabular-nums">${formatNumber(poolStats.total_interest_earned || 0)}</span>
              </div>
              <div className="h-px bg-white/10 my-2" />
              <div className="flex items-center justify-between">
                <span className="text-sm text-white/60">Utilization Rate</span>
                <span className="text-sm font-semibold text-white tabular-nums">
                  {poolStats.total_deposits > 0 ? ((poolStats.total_loans / poolStats.total_deposits) * 100).toFixed(1) : 0}%
                </span>
              </div>
            </div>
          </div>

          {/* Interest Distribution Info */}
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
            <p className="text-xs text-emerald-400 font-medium mb-2">💰 How You Earn</p>
            <div className="flex items-center gap-4 text-xs text-white/50">
              <div className="flex items-center gap-1">
                <div className="w-2 h-2 rounded-full bg-emerald-400" />
                <span>Savers: {poolStats.saver_share_percent || 55}%</span>
              </div>
              <div className="flex items-center gap-1">
                <div className="w-2 h-2 rounded-full bg-violet-400" />
                <span>Platform: {poolStats.admin_share_percent || 28}%</span>
              </div>
              <div className="flex items-center gap-1">
                <div className="w-2 h-2 rounded-full bg-teal-400" />
                <span>Reserve: {100 - (poolStats.saver_share_percent || 55) - (poolStats.admin_share_percent || 28)}%</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Deposit Section */}
      <div className="phantom-card rounded-3xl p-5 space-y-5">
        <div className="flex items-center gap-3 mb-1">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/20 flex items-center justify-center">
            <Lock className="w-5 h-5 text-emerald-400" />
          </div>
          <div>
            <p className="text-sm font-semibold text-white">Lock Funds</p>
            <p className="text-xs text-white/40">Choose amount & duration</p>
          </div>
        </div>

        {/* Amount Input */}
        <div className="space-y-2">
          <label className="text-xs text-white/50 uppercase tracking-wide px-1">Amount to Deposit</label>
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
          <div className="flex items-center justify-between px-1">
            <span className="text-xs text-white/40">Available Balance</span>
            <span className="text-xs text-white/60 font-medium tabular-nums flex items-center gap-1">
              <Wallet className="w-3 h-3" />
              ${formatNumber(userBalance)}
            </span>
          </div>
        </div>

        {/* Duration Selection */}
        <div className="space-y-2">
          <label className="text-xs text-white/50 uppercase tracking-wide px-1">Lock Period</label>
          <div className="grid grid-cols-3 gap-2">
            {durations.map((d) => {
              const isSelected = selectedDuration === d.days;
              const apy = dynamicAPY + d.bonus;
              return (
                <button
                  key={d.days}
                  onClick={() => setSelectedDuration(d.days)}
                  className={cn(
                    "relative py-4 px-2 rounded-2xl transition-all text-center overflow-hidden",
                    isSelected
                      ? "bg-gradient-to-br from-emerald-500/25 to-emerald-600/15 border-2 border-emerald-500/50 shadow-lg shadow-emerald-500/10"
                      : "bg-white/5 border border-white/10 hover:border-white/20 hover:bg-white/8"
                  )}
                >
                  {d.desc === "Best Rate" && (
                    <div className="absolute top-1 right-1 px-1.5 py-0.5 bg-emerald-500 rounded text-[8px] font-bold text-white">
                      BEST
                    </div>
                  )}
                  {d.desc === "Popular" && (
                    <div className="absolute top-1 right-1 px-1.5 py-0.5 bg-amber-500 rounded text-[8px] font-bold text-white">
                      HOT
                    </div>
                  )}
                  <p className={cn(
                    "text-lg font-bold mb-0.5",
                    isSelected ? "text-white" : "text-white/60"
                  )}>{d.label}</p>
                  <p className={cn(
                    "text-sm font-semibold",
                    isSelected ? "text-emerald-400" : "text-white/40"
                  )}>{apy.toFixed(1)}% APY</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Earnings Preview */}
        <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-500/15 to-teal-500/10 border border-emerald-500/20">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-emerald-400" />
              <span className="text-sm text-white/70">Expected Earnings</span>
            </div>
            <div className="text-right">
              <p className="text-xl font-bold text-emerald-400 tabular-nums">
                +${numAmount > 0 ? expectedEarnings.toFixed(2) : "0.00"}
              </p>
              <p className="text-[10px] text-white/40">after {duration.days} days</p>
            </div>
          </div>
        </div>

        {/* Deposit Button */}
        <button
          onClick={onDeposit}
          disabled={isLoading || numAmount <= 0 || numAmount > userBalance}
          className="w-full h-14 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white font-bold rounded-2xl shadow-lg shadow-emerald-500/25 transition-all disabled:opacity-50 disabled:shadow-none active:scale-[0.98] flex items-center justify-center gap-2 text-lg"
        >
          {isLoading ? (
            <>
              <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              Processing...
            </>
          ) : (
            <>
              <Lock className="w-5 h-5" />
              Deposit & Lock
            </>
          )}
        </button>
        
        <p className="text-[10px] text-white/30 text-center flex items-center justify-center gap-1">
          <Shield className="w-3 h-3" />
          Early withdrawal incurs 2% penalty
        </p>
      </div>

      {/* Active Deposits */}
      {userSavings.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <span className="text-sm font-semibold text-white">Your Deposits</span>
            <span className="text-xs text-emerald-400 font-medium px-2.5 py-1 bg-emerald-500/10 rounded-full border border-emerald-500/20">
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
            
            // Calculate current earnings
            const dailyRate = saving.interest_rate / 365 / 100;
            const currentEarnings = saving.amount * dailyRate * daysElapsed;

            return (
              <div 
                key={saving.id} 
                className={cn(
                  "phantom-card p-4 rounded-2xl transition-all",
                  isComplete && "ring-2 ring-emerald-500/50 bg-emerald-500/5"
                )}
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <div className="relative">
                      <svg className="w-14 h-14 -rotate-90">
                        <circle cx="28" cy="28" r="24" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="4" />
                        <circle
                          cx="28"
                          cy="28"
                          r="24"
                          fill="none"
                          stroke={isComplete ? "#10b981" : "#14b8a6"}
                          strokeWidth="4"
                          strokeLinecap="round"
                          strokeDasharray={`${progress * 1.508} 150.8`}
                          className="transition-all duration-500"
                          style={{ filter: isComplete ? 'drop-shadow(0 0 6px #10b981)' : undefined }}
                        />
                      </svg>
                      <div className="absolute inset-0 flex items-center justify-center">
                        {isComplete ? (
                          <CheckCircle2 className="w-6 h-6 text-emerald-400" />
                        ) : (
                          <Lock className="w-5 h-5 text-white/40" />
                        )}
                      </div>
                    </div>
                    <div>
                      <p className="text-xl font-bold text-white tabular-nums">${formatNumber(saving.amount)}</p>
                      <p className="text-xs text-emerald-400">
                        +${formatNumber(currentEarnings)} earned · {saving.interest_rate}% APY
                      </p>
                    </div>
                  </div>
                  <div className={cn(
                    "px-3 py-2 rounded-xl text-sm font-bold",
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
                    "w-full py-3.5 rounded-xl text-sm font-semibold transition-all flex items-center justify-center gap-2",
                    isComplete
                      ? "bg-gradient-to-r from-emerald-500 to-teal-600 text-white hover:from-emerald-600 hover:to-teal-700 shadow-lg shadow-emerald-500/25"
                      : "bg-white/5 text-white/50 hover:bg-white/10 hover:text-white/70"
                  )}
                >
                  {isComplete ? (
                    <>
                      <Unlock className="w-4 h-4" />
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

      {/* Empty State */}
      {userSavings.length === 0 && (
        <div className="text-center py-8 phantom-card rounded-2xl">
          <PiggyBank className="w-12 h-12 text-white/20 mx-auto mb-3" />
          <p className="text-sm text-white/40">No active deposits yet</p>
          <p className="text-xs text-white/30 mt-1">Start saving to earn from borrower interest!</p>
        </div>
      )}
    </div>
  );
};
