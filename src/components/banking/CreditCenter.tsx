import { useState } from "react";
import { Lock, AlertTriangle, CreditCard, CheckCircle2, Shield, Zap, ChevronDown, ChevronUp } from "lucide-react";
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
  onRepayPartial: (loanId: string, amount: number) => void;
  isLoading: boolean;
  loanAPR: number;
}

const durations = [
  { days: 7, label: "7D" },
  { days: 30, label: "30D" },
  { days: 90, label: "90D" },
];

const getScoreInfo = (score: number) => {
  if (score >= 750) return { label: "Excellent", color: "text-emerald-400", stroke: "#10b981" };
  if (score >= 670) return { label: "Good", color: "text-green-400", stroke: "#22c55e" };
  if (score >= 580) return { label: "Fair", color: "text-amber-400", stroke: "#f59e0b" };
  return { label: "Poor", color: "text-red-400", stroke: "#ef4444" };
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
  const [isBorrowOpen, setIsBorrowOpen] = useState(true);
  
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

  return (
    <div className="space-y-4">
      
      {/* Credit Score Gauge */}
      <div className="flex justify-center py-4">
        <div className="relative">
          <svg className="w-40 h-40" viewBox="0 0 160 160">
            {/* Background arc */}
            <path
              d="M 20 120 A 60 60 0 1 1 140 120"
              fill="none"
              stroke="rgba(255,255,255,0.1)"
              strokeWidth="12"
              strokeLinecap="round"
            />
            {/* Score arc */}
            <path
              d="M 20 120 A 60 60 0 1 1 140 120"
              fill="none"
              stroke={scoreInfo.stroke}
              strokeWidth="12"
              strokeLinecap="round"
              strokeDasharray={`${scorePercent * 2.36} 236`}
              className="transition-all duration-1000"
              style={{
                filter: `drop-shadow(0 0 8px ${scoreInfo.stroke}50)`
              }}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center pt-4">
            <span className="text-4xl font-bold text-white tabular-nums">{creditScore}</span>
            <span className={cn("text-sm font-semibold", scoreInfo.color)}>{scoreInfo.label}</span>
          </div>
        </div>
      </div>

      {/* Stats Row */}
      <div className="flex justify-center gap-4">
        <div className="px-4 py-2 rounded-full phantom-card text-center">
          <p className="text-xs text-white/40">Limit</p>
          <p className="text-sm font-bold text-white tabular-nums">${formatNumber(creditLimit)}</p>
        </div>
        <div className="px-4 py-2 rounded-full phantom-card text-center">
          <p className="text-xs text-white/40">APR</p>
          <p className="text-sm font-bold text-violet-400">{loanAPR}%</p>
        </div>
        <div className="px-4 py-2 rounded-full phantom-card text-center">
          <p className="text-xs text-white/40">LTV</p>
          <p className="text-sm font-bold text-white">75%</p>
        </div>
      </div>

      {/* Borrow Card */}
      <div className={cn(
        "phantom-card rounded-3xl overflow-hidden transition-all duration-300",
        isBorrowOpen ? "opacity-100" : "opacity-60"
      )}>
        <button 
          onClick={() => setIsBorrowOpen(!isBorrowOpen)}
          className="w-full p-4 flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-violet-500/20 flex items-center justify-center">
              <Zap className="w-5 h-5 text-violet-400" />
            </div>
            <div className="text-left">
              <p className="text-sm font-semibold text-white">Get Instant Credit</p>
              <p className="text-xs text-white/40">Borrow against your balance</p>
            </div>
          </div>
          {isBorrowOpen ? (
            <ChevronUp className="w-5 h-5 text-white/40" />
          ) : (
            <ChevronDown className="w-5 h-5 text-white/40" />
          )}
        </button>

        {isBorrowOpen && (
          <div className="px-4 pb-5 space-y-4 animate-in fade-in slide-in-from-top-2 duration-300">
            {/* Amount Input */}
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
            
            <p className="text-xs text-white/40 text-center">
              Max: <span className="text-white/60 font-medium tabular-nums">${formatNumber(creditLimit)}</span>
            </p>

            {/* Duration Pills */}
            <div className="flex gap-2">
              {durations.map((d) => {
                const isSelected = selectedDuration === d.days;
                return (
                  <button
                    key={d.days}
                    onClick={() => setSelectedDuration(d.days)}
                    className={cn(
                      "flex-1 py-4 rounded-2xl transition-all text-center",
                      isSelected
                        ? "bg-gradient-to-br from-violet-500/20 to-violet-600/10 border border-violet-500/40"
                        : "bg-white/5 border border-white/10 hover:border-white/20"
                    )}
                  >
                    <p className={cn(
                      "text-lg font-bold",
                      isSelected ? "text-white" : "text-white/60"
                    )}>{d.label}</p>
                  </button>
                );
              })}
            </div>

            {/* Collateral & Summary */}
            {numLoanAmount > 0 && (
              <div className="space-y-3">
                {/* Collateral Info */}
                <div className={cn(
                  "p-4 rounded-2xl flex items-center justify-between",
                  hasEnoughBalance ? "bg-white/5" : "bg-red-500/10 border border-red-500/20"
                )}>
                  <div className="flex items-center gap-3">
                    <Lock className={cn("w-5 h-5", hasEnoughBalance ? "text-white/40" : "text-red-400")} />
                    <div>
                      <p className="text-xs text-white/40">Collateral Required</p>
                      <p className="text-sm font-bold text-white tabular-nums">${formatNumber(requiredCollateral)}</p>
                    </div>
                  </div>
                  {hasEnoughBalance ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                  ) : (
                    <AlertTriangle className="w-5 h-5 text-red-400" />
                  )}
                </div>

                {/* Repayment Summary */}
                <div className="p-4 rounded-2xl bg-violet-500/10 border border-violet-500/20">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm text-white/60">Total Repayment</span>
                    <span className="text-xl font-bold text-violet-400 tabular-nums">${formatNumber(totalRepayment)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-white/40">Interest ({selectedDuration}d)</span>
                    <span className="text-sm font-medium text-amber-400 tabular-nums">+${formatNumber(interest)}</span>
                  </div>
                </div>

                {!hasEnoughBalance && (
                  <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                    <p className="text-xs text-red-400">Insufficient balance for collateral</p>
                  </div>
                )}
              </div>
            )}

            {/* Borrow Button */}
            <button
              onClick={handleBorrow}
              disabled={isLoading || numLoanAmount <= 0 || !hasEnoughBalance}
              className="w-full h-14 bg-gradient-to-r from-violet-500 to-violet-600 hover:from-violet-600 hover:to-violet-700 text-white font-bold rounded-2xl shadow-lg shadow-violet-500/25 transition-all disabled:opacity-50 disabled:shadow-none active:scale-[0.98] flex items-center justify-center gap-2"
            >
              {isLoading ? (
                <>
                  <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Processing...
                </>
              ) : (
                <>
                  <Zap className="w-5 h-5" />
                  Get ${numLoanAmount > 0 ? formatNumber(numLoanAmount) : "0"} Instantly
                </>
              )}
            </button>
            
            <p className="text-[10px] text-white/30 text-center flex items-center justify-center gap-1">
              <Shield className="w-3 h-3" />
              Collateral auto-forfeits on missed deadline
            </p>
          </div>
        )}
      </div>

      {/* Active Loans */}
      {userLoans.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <span className="text-sm font-semibold text-white">Active Loans</span>
            <span className="text-xs text-violet-400 font-medium px-2.5 py-1 bg-violet-500/10 rounded-full">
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
                  isUrgent && "ring-1 ring-red-500/50"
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
                          stroke={isUrgent ? "#ef4444" : "#8b5cf6"}
                          strokeWidth="4"
                          strokeLinecap="round"
                          strokeDasharray={`${progress * 1.256} 125.6`}
                          className="transition-all duration-500"
                        />
                      </svg>
                      <div className="absolute inset-0 flex items-center justify-center">
                        <CreditCard className={cn("w-4 h-4", isUrgent ? "text-red-400" : "text-white/40")} />
                      </div>
                    </div>
                    <div>
                      <p className="text-lg font-bold text-white tabular-nums">${formatNumber(loan.amount)}</p>
                      <p className="text-xs text-white/40 flex items-center gap-1">
                        <Lock className="w-3 h-3" />
                        ${formatNumber(loan.collateral_amount || 0)} locked
                      </p>
                    </div>
                  </div>
                  <div className={cn(
                    "px-3 py-1.5 rounded-xl text-xs font-bold",
                    isUrgent 
                      ? "bg-red-500/20 text-red-400" 
                      : "bg-white/5 text-white/60"
                  )}>
                    {daysLeft}d left
                  </div>
                </div>

                <button
                  onClick={() => onRepayFull(loan.id)}
                  className={cn(
                    "w-full py-3 rounded-xl text-sm font-semibold transition-all flex items-center justify-center gap-2",
                    isUrgent
                      ? "bg-gradient-to-r from-red-500 to-red-600 text-white hover:from-red-600 hover:to-red-700 shadow-lg shadow-red-500/20"
                      : "bg-gradient-to-r from-emerald-500 to-emerald-600 text-white hover:from-emerald-600 hover:to-emerald-700 shadow-lg shadow-emerald-500/20"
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
    </div>
  );
};
