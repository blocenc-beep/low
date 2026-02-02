import { useState } from "react";
import { Lock, AlertTriangle, CreditCard, CheckCircle2, Shield, Zap, ChevronDown, ChevronUp, Wallet, TrendingUp, Clock, Banknote } from "lucide-react";
import { formatNumber } from "@/lib/formatNumber";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface ActiveLoan {
  id: string;
  amount: number;
  collateral_amount: number;
  duration_days: number;
  interest_rate: number;
  total_repayment: number;
  repayment_date: string;
  created_at: string;
  amount_repaid?: number;
}

interface CreditCenterProps {
  userBalance: number;
  creditScore: number;
  userLoans: ActiveLoan[];
  loanAmount: string;
  setLoanAmount: (value: string) => void;
  collateralAmount: number;
  setCollateralAmount: (value: number) => void;
  selectedDuration: number;
  setSelectedDuration: (days: number) => void;
  onBorrow: () => void;
  onRepayFull: (loanId: string) => void;
  isLoading: boolean;
  loanAPR: number;
}

const durations = [
  { days: 7, label: "7 Days", desc: "Quick", aprMultiplier: 1.2 },
  { days: 30, label: "30 Days", desc: "Standard", aprMultiplier: 1.0 },
  { days: 90, label: "90 Days", desc: "Extended", aprMultiplier: 0.85 },
];

const getScoreInfo = (score: number) => {
  if (score >= 750) return { label: "Excellent", color: "text-emerald-400", stroke: "#10b981", bg: "from-emerald-500/20" };
  if (score >= 670) return { label: "Good", color: "text-green-400", stroke: "#22c55e", bg: "from-green-500/20" };
  if (score >= 580) return { label: "Fair", color: "text-amber-400", stroke: "#f59e0b", bg: "from-amber-500/20" };
  return { label: "Poor", color: "text-red-400", stroke: "#ef4444", bg: "from-red-500/20" };
};

export const CreditCenter = ({
  userBalance,
  creditScore,
  userLoans,
  loanAmount,
  setLoanAmount,
  collateralAmount,
  setCollateralAmount,
  selectedDuration,
  setSelectedDuration,
  onBorrow,
  onRepayFull,
  isLoading,
  loanAPR,
}: CreditCenterProps) => {
  const LTV_RATIO = 0.75;
  const creditLimit = userBalance * LTV_RATIO;
  const numLoanAmount = parseFloat(loanAmount) || 0;
  
  const requiredCollateral = numLoanAmount / LTV_RATIO;
  const hasEnoughBalance = userBalance >= requiredCollateral;
  
  const calculateInterest = (amount: number, days: number) => {
    const dailyRate = loanAPR / 365 / 100;
    return amount * dailyRate * days;
  };

  const interest = calculateInterest(numLoanAmount, selectedDuration);
  const totalRepayment = numLoanAmount + interest;
  const scoreInfo = getScoreInfo(creditScore);
  
  // Score percentage for gauge (300-850 range)
  const scorePercent = ((creditScore - 300) / 550) * 100;

  const handleLoanAmountChange = (value: string) => {
    const val = parseFloat(value) || 0;
    if (val <= creditLimit) {
      setLoanAmount(value);
      const neededCollateral = val / LTV_RATIO;
      if (neededCollateral <= userBalance) {
        setCollateralAmount(neededCollateral);
      }
    }
  };

  const handleBorrow = () => {
    if (numLoanAmount > 0 && hasEnoughBalance) {
      setCollateralAmount(requiredCollateral);
      onBorrow();
    }
  };

  const totalDebt = userLoans.reduce((sum, loan) => sum + (loan.total_repayment - (loan.amount_repaid || 0)), 0);

  return (
    <div className="space-y-5 pb-6">
      
      {/* Hero Stats Card with Credit Score */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-violet-600/30 via-purple-600/20 to-violet-700/30 border border-violet-500/30 p-5">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-violet-400/10 via-transparent to-transparent" />
        <div className="absolute -top-20 -right-20 w-40 h-40 bg-violet-500/10 rounded-full blur-3xl" />
        
        <div className="relative">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-violet-500/20 backdrop-blur-sm border border-violet-400/30 flex items-center justify-center">
                <CreditCard className="w-6 h-6 text-violet-400" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-white">Credit Center</h2>
                <p className="text-xs text-violet-300/70">Instant Loans</p>
              </div>
            </div>
            
            {/* Mini Credit Score Gauge */}
            <div className="relative">
              <svg className="w-16 h-16" viewBox="0 0 64 64">
                <path
                  d="M 8 48 A 24 24 0 1 1 56 48"
                  fill="none"
                  stroke="rgba(255,255,255,0.1)"
                  strokeWidth="6"
                  strokeLinecap="round"
                />
                <path
                  d="M 8 48 A 24 24 0 1 1 56 48"
                  fill="none"
                  stroke={scoreInfo.stroke}
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeDasharray={`${scorePercent * 0.94} 94`}
                  style={{ filter: `drop-shadow(0 0 6px ${scoreInfo.stroke}50)` }}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center pt-1">
                <span className="text-lg font-bold text-white tabular-nums">{creditScore}</span>
                <span className={cn("text-[8px] font-semibold", scoreInfo.color)}>{scoreInfo.label}</span>
              </div>
            </div>
          </div>
          
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-black/20 backdrop-blur-sm rounded-2xl p-3 text-center border border-white/5">
              <p className="text-2xl font-bold text-white tabular-nums">${formatNumber(creditLimit)}</p>
              <p className="text-[10px] text-violet-300/60 uppercase tracking-wide">Credit Limit</p>
            </div>
            <div className="bg-black/20 backdrop-blur-sm rounded-2xl p-3 text-center border border-white/5">
              <p className="text-2xl font-bold text-violet-400 tabular-nums">{loanAPR}%</p>
              <p className="text-[10px] text-violet-300/60 uppercase tracking-wide">APR</p>
            </div>
            <div className="bg-black/20 backdrop-blur-sm rounded-2xl p-3 text-center border border-white/5">
              <p className="text-2xl font-bold text-amber-400 tabular-nums">${formatNumber(totalDebt)}</p>
              <p className="text-[10px] text-violet-300/60 uppercase tracking-wide">Total Debt</p>
            </div>
          </div>
        </div>
      </div>

      {/* Borrow Section */}
      <div className="phantom-card rounded-3xl p-5 space-y-5">
        <div className="flex items-center gap-3 mb-1">
          <div className="w-10 h-10 rounded-xl bg-violet-500/20 flex items-center justify-center">
            <Zap className="w-5 h-5 text-violet-400" />
          </div>
          <div>
            <p className="text-sm font-semibold text-white">Get Instant Credit</p>
            <p className="text-xs text-white/40">Borrow against your balance (75% LTV)</p>
          </div>
        </div>

        {/* Amount Input */}
        <div className="space-y-2">
          <label className="text-xs text-white/50 uppercase tracking-wide px-1">Loan Amount</label>
          <div className="relative">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-2xl font-bold text-white/30">$</span>
            <Input
              type="number"
              value={loanAmount}
              onChange={(e) => handleLoanAmountChange(e.target.value)}
              placeholder="0"
              className="pl-10 pr-20 h-16 text-3xl font-bold bg-white/5 border-white/10 text-white placeholder:text-white/20 rounded-2xl tabular-nums text-center focus:border-violet-500/50 focus:ring-violet-500/20"
            />
            <button 
              onClick={() => handleLoanAmountChange(creditLimit.toString())}
              className="absolute right-3 top-1/2 -translate-y-1/2 px-3 py-1.5 text-xs font-bold text-violet-400 bg-violet-500/20 hover:bg-violet-500/30 rounded-lg transition-colors"
            >
              MAX
            </button>
          </div>
          <div className="flex items-center justify-between px-1">
            <span className="text-xs text-white/40">Max borrowable</span>
            <span className="text-xs text-white/60 font-medium tabular-nums">${formatNumber(creditLimit)}</span>
          </div>
        </div>

        {/* Duration Selection */}
        <div className="space-y-2">
          <label className="text-xs text-white/50 uppercase tracking-wide px-1">Repayment Period</label>
          <div className="grid grid-cols-3 gap-2">
            {durations.map((d) => {
              const isSelected = selectedDuration === d.days;
              const effectiveAPR = (loanAPR * d.aprMultiplier).toFixed(1);
              return (
                <button
                  key={d.days}
                  onClick={() => setSelectedDuration(d.days)}
                  className={cn(
                    "relative py-3 px-2 rounded-2xl transition-all text-center overflow-hidden",
                    isSelected
                      ? "bg-gradient-to-br from-violet-500/25 to-violet-600/15 border-2 border-violet-500/50 shadow-lg shadow-violet-500/10"
                      : "bg-white/5 border border-white/10 hover:border-white/20 hover:bg-white/8"
                  )}
                >
                  <p className={cn(
                    "text-base font-bold",
                    isSelected ? "text-white" : "text-white/60"
                  )}>{d.label}</p>
                  <p className={cn(
                    "text-[10px] mb-1",
                    isSelected ? "text-violet-300" : "text-white/40"
                  )}>{d.desc}</p>
                  <div className={cn(
                    "text-xs font-semibold px-2 py-0.5 rounded-full inline-block",
                    isSelected 
                      ? "bg-violet-500/30 text-violet-300" 
                      : "bg-white/5 text-white/50"
                  )}>
                    {effectiveAPR}% APR
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Collateral & Summary - Always visible */}
        <div className="space-y-3">
          {/* Collateral Info */}
          <div className={cn(
            "p-4 rounded-2xl flex items-center justify-between",
            numLoanAmount > 0 && !hasEnoughBalance 
              ? "bg-red-500/10 border border-red-500/20" 
              : "bg-white/5 border border-white/10"
          )}>
            <div className="flex items-center gap-3">
              <Lock className={cn("w-5 h-5", numLoanAmount > 0 && !hasEnoughBalance ? "text-red-400" : "text-white/40")} />
              <div>
                <p className="text-xs text-white/40">Collateral Required</p>
                <p className="text-sm font-bold text-white tabular-nums">
                  ${numLoanAmount > 0 ? formatNumber(requiredCollateral) : "0.00"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div className="text-right">
                <p className="text-[10px] text-white/40">Your Balance</p>
                <p className="text-xs font-medium text-white/70 tabular-nums">${formatNumber(userBalance)}</p>
              </div>
              {numLoanAmount > 0 && (
                hasEnoughBalance ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                ) : (
                  <AlertTriangle className="w-5 h-5 text-red-400" />
                )
              )}
            </div>
          </div>

          {/* Repayment Summary */}
          <div className="p-4 rounded-2xl bg-gradient-to-r from-violet-500/15 to-purple-500/10 border border-violet-500/20">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <Banknote className="w-5 h-5 text-violet-400" />
                <span className="text-sm text-white/70">Total Repayment</span>
              </div>
              <span className="text-xl font-bold text-violet-400 tabular-nums">
                ${numLoanAmount > 0 ? formatNumber(totalRepayment) : "0.00"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-white/40 flex items-center gap-1">
                <Clock className="w-3 h-3" />
                Interest ({selectedDuration} days)
              </span>
              <span className="text-sm font-medium text-amber-400 tabular-nums">
                +${numLoanAmount > 0 ? formatNumber(interest) : "0.00"}
              </span>
            </div>
          </div>

          {numLoanAmount > 0 && !hasEnoughBalance && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
              <p className="text-xs text-red-400">Insufficient balance for collateral. Need ${formatNumber(requiredCollateral - userBalance)} more.</p>
            </div>
          )}
        </div>

        {/* Borrow Button */}
        <button
          onClick={handleBorrow}
          disabled={isLoading || numLoanAmount <= 0 || !hasEnoughBalance}
          className="w-full h-14 bg-gradient-to-r from-violet-500 to-purple-600 hover:from-violet-600 hover:to-purple-700 text-white font-bold rounded-2xl shadow-lg shadow-violet-500/25 transition-all disabled:opacity-50 disabled:shadow-none active:scale-[0.98] flex items-center justify-center gap-2 text-lg"
        >
          {isLoading ? (
            <>
              <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              Processing...
            </>
          ) : (
            <>
              <Zap className="w-5 h-5" />
              Get ${numLoanAmount > 0 ? formatNumber(numLoanAmount) : "0"} Now
            </>
          )}
        </button>
        
        <p className="text-[10px] text-white/30 text-center flex items-center justify-center gap-1">
          <Shield className="w-3 h-3" />
          Collateral auto-forfeits on missed deadline
        </p>
      </div>

      {/* Active Loans */}
      {userLoans.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <span className="text-sm font-semibold text-white">Active Loans</span>
            <span className="text-xs text-violet-400 font-medium px-2.5 py-1 bg-violet-500/10 rounded-full border border-violet-500/20">
              {userLoans.length} active
            </span>
          </div>
          
          {userLoans.map((loan) => {
            const dueDate = new Date(loan.repayment_date);
            const startDate = new Date(loan.created_at);
            const now = new Date();
            const msLeft = dueDate.getTime() - now.getTime();
            const daysLeft = Math.max(0, Math.ceil(msLeft / (1000 * 60 * 60 * 24)));
            const isUrgent = daysLeft < 3;
            const remaining = loan.total_repayment - (loan.amount_repaid || 0);
            
            const totalDays = (dueDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24);
            const daysElapsed = (now.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24);
            const progress = Math.min(100, (daysElapsed / totalDays) * 100);

            return (
              <div 
                key={loan.id} 
                className={cn(
                  "phantom-card p-4 rounded-2xl transition-all",
                  isUrgent && "ring-2 ring-red-500/50 bg-red-500/5"
                )}
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <div className="relative">
                      {/* Circular Progress Ring */}
                      <svg className="w-14 h-14 -rotate-90">
                        <circle
                          cx="28"
                          cy="28"
                          r="24"
                          fill="none"
                          stroke="rgba(255,255,255,0.1)"
                          strokeWidth="4"
                        />
                        <circle
                          cx="28"
                          cy="28"
                          r="24"
                          fill="none"
                          stroke={isUrgent ? "#ef4444" : "#8b5cf6"}
                          strokeWidth="4"
                          strokeLinecap="round"
                          strokeDasharray={`${progress * 1.508} 150.8`}
                          className="transition-all duration-500"
                          style={{
                            filter: isUrgent ? 'drop-shadow(0 0 6px #ef4444)' : undefined
                          }}
                        />
                      </svg>
                      <div className="absolute inset-0 flex items-center justify-center">
                        <CreditCard className={cn("w-5 h-5", isUrgent ? "text-red-400" : "text-white/40")} />
                      </div>
                    </div>
                    <div>
                      <p className="text-xl font-bold text-white tabular-nums">${formatNumber(loan.amount)}</p>
                      <p className="text-xs text-white/40 flex items-center gap-1">
                        <Lock className="w-3 h-3" />
                        ${formatNumber(loan.collateral_amount || 0)} locked
                      </p>
                    </div>
                  </div>
                  <div className={cn(
                    "px-3 py-2 rounded-xl text-sm font-bold",
                    isUrgent 
                      ? "bg-red-500/20 text-red-400 animate-pulse" 
                      : "bg-white/5 text-white/60"
                  )}>
                    {daysLeft}d left
                  </div>
                </div>

                <button
                  onClick={() => onRepayFull(loan.id)}
                  className={cn(
                    "w-full py-3.5 rounded-xl text-sm font-semibold transition-all flex items-center justify-center gap-2",
                    isUrgent
                      ? "bg-gradient-to-r from-red-500 to-red-600 text-white hover:from-red-600 hover:to-red-700 shadow-lg shadow-red-500/25"
                      : "bg-gradient-to-r from-emerald-500 to-teal-600 text-white hover:from-emerald-600 hover:to-teal-700 shadow-lg shadow-emerald-500/25"
                  )}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Repay ${formatNumber(remaining)}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Empty State */}
      {userLoans.length === 0 && (
        <div className="text-center py-8 phantom-card rounded-2xl">
          <CreditCard className="w-12 h-12 text-white/20 mx-auto mb-3" />
          <p className="text-sm text-white/40">No active loans</p>
          <p className="text-xs text-white/30 mt-1">Borrow instantly against your balance!</p>
        </div>
      )}
    </div>
  );
};