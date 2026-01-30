import { Lock, AlertTriangle, CreditCard, Wallet, CheckCircle2, ArrowRight, Shield, Clock, Zap } from "lucide-react";
import { formatNumber } from "@/lib/formatNumber";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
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
  if (score >= 750) return { label: "Excellent", color: "text-emerald-400", bg: "bg-emerald-500/20" };
  if (score >= 670) return { label: "Good", color: "text-green-400", bg: "bg-green-500/20" };
  if (score >= 580) return { label: "Fair", color: "text-amber-400", bg: "bg-amber-500/20" };
  return { label: "Poor", color: "text-red-400", bg: "bg-red-500/20" };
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

  const quickAmounts = [100, 250, 500, 1000].filter(a => a <= creditLimit);

  return (
    <div className="space-y-5 animate-in fade-in duration-300">
      
      {/* Stats Row - Minimal */}
      <div className="flex gap-3">
        <div className="flex-1 p-4 rounded-2xl bg-violet-500/10 border border-violet-500/20">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Credit Limit</p>
          <p className="text-xl font-bold tabular-nums">${formatNumber(creditLimit)}</p>
        </div>
        <div className={cn("flex-1 p-4 rounded-2xl border", scoreInfo.bg, "border-transparent")}>
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Score</p>
          <div className="flex items-baseline gap-2">
            <p className="text-xl font-bold tabular-nums">{creditScore}</p>
            <span className={cn("text-xs font-semibold", scoreInfo.color)}>{scoreInfo.label}</span>
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-card border border-border/60 flex flex-col items-center justify-center">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground">APR</p>
          <p className="text-xl font-bold text-violet-400">{loanAPR}%</p>
        </div>
      </div>

      {/* Borrow Card - Clean & Simple */}
      <div className="rounded-2xl bg-card border border-border/60 overflow-hidden">
        {/* Amount Section */}
        <div className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-muted-foreground">Borrow Amount</span>
            <span className="text-xs text-muted-foreground">
              Max: <span className="font-semibold text-foreground tabular-nums">${formatNumber(creditLimit)}</span>
            </span>
          </div>
          
          {/* Big Input */}
          <div className="relative">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-2xl font-bold text-muted-foreground/40">$</span>
            <Input
              type="number"
              value={loanAmount}
              onChange={(e) => handleLoanAmountChange(e.target.value)}
              placeholder="0"
              className="pl-10 pr-4 h-16 text-3xl font-bold bg-muted/20 border-0 focus:ring-2 focus:ring-violet-500/30 rounded-xl tabular-nums text-center"
            />
          </div>
          
          {/* Quick Amount Pills */}
          <div className="flex gap-2 justify-center flex-wrap">
            {quickAmounts.slice(0, 4).map((amount) => (
              <button
                key={amount}
                onClick={() => handleLoanAmountChange(amount.toString())}
                className={cn(
                  "px-4 py-2 rounded-full text-sm font-semibold transition-all",
                  parseFloat(loanAmount) === amount
                    ? "bg-violet-500 text-white shadow-md"
                    : "bg-muted/50 text-muted-foreground hover:bg-muted"
                )}
              >
                ${amount}
              </button>
            ))}
            <button
              onClick={() => handleLoanAmountChange(creditLimit.toString())}
              className="px-4 py-2 rounded-full text-sm font-semibold bg-muted/50 text-violet-500 hover:bg-violet-500/10 transition-all"
            >
              Max
            </button>
          </div>
        </div>

        {/* Divider */}
        <div className="h-px bg-border/50" />

        {/* Duration Section */}
        <div className="p-5 space-y-4">
          <span className="text-sm font-medium text-muted-foreground">Repay In</span>
          
          <div className="grid grid-cols-3 gap-2">
            {durations.map((d) => (
              <button
                key={d.days}
                onClick={() => setSelectedDuration(d.days)}
                className={cn(
                  "py-4 rounded-xl transition-all text-center",
                  selectedDuration === d.days
                    ? "bg-violet-500 text-white shadow-lg shadow-violet-500/25"
                    : "bg-muted/30 text-foreground hover:bg-muted/50"
                )}
              >
                <p className="text-lg font-bold">{d.label}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Summary & CTA */}
        {numLoanAmount > 0 && (
          <>
            <div className="h-px bg-border/50" />
            <div className="p-5 bg-violet-500/5">
              {/* Collateral Check */}
              <div className="flex items-center justify-between mb-3 p-3 rounded-xl bg-background/50">
                <div className="flex items-center gap-2">
                  <Lock className="w-4 h-4 text-muted-foreground" />
                  <span className="text-sm text-muted-foreground">Collateral</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold tabular-nums">${formatNumber(requiredCollateral)}</span>
                  {hasEnoughBalance ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-red-500" />
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between mb-4">
                <div>
                  <p className="text-xs text-muted-foreground">Total to repay in {selectedDuration} days</p>
                  <p className="text-2xl font-bold text-violet-500 tabular-nums">${formatNumber(totalRepayment)}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-muted-foreground">Interest</p>
                  <p className="text-lg font-bold text-amber-400 tabular-nums">+${formatNumber(interest)}</p>
                </div>
              </div>

              {!hasEnoughBalance && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center gap-2 mb-4">
                  <AlertTriangle className="w-4 h-4 text-red-500 shrink-0" />
                  <p className="text-xs text-red-400">Insufficient balance for collateral</p>
                </div>
              )}
              
              <Button
                onClick={handleBorrow}
                disabled={isLoading || numLoanAmount <= 0 || !hasEnoughBalance}
                className="w-full h-12 bg-violet-500 hover:bg-violet-600 text-white font-bold rounded-xl shadow-lg shadow-violet-500/20 transition-all disabled:opacity-50"
              >
                {isLoading ? (
                  <span className="flex items-center gap-2">
                    <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    Processing...
                  </span>
                ) : (
                  <span className="flex items-center gap-2">
                    <Zap className="w-4 h-4" />
                    Get ${formatNumber(numLoanAmount)}
                  </span>
                )}
              </Button>
              
              <p className="text-[10px] text-muted-foreground text-center mt-3">
                Late repayment = collateral forfeiture
              </p>
            </div>
          </>
        )}
      </div>

      {/* Active Loans - Minimal Cards */}
      {userLoans.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold">Active Loans</span>
            <span className="text-xs text-muted-foreground px-2 py-1 bg-muted/50 rounded-full">
              {userLoans.length}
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
                  "p-4 rounded-xl border transition-all",
                  isUrgent 
                    ? "bg-red-500/10 border-red-500/30" 
                    : "bg-card border-border/60"
                )}
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <div className={cn(
                      "w-10 h-10 rounded-xl flex items-center justify-center",
                      isUrgent ? "bg-red-500/20" : "bg-violet-500/20"
                    )}>
                      <CreditCard className={cn("w-5 h-5", isUrgent ? "text-red-400" : "text-violet-400")} />
                    </div>
                    <div>
                      <p className="font-bold tabular-nums">${formatNumber(loan.amount)}</p>
                      <p className="text-xs text-muted-foreground">
                        ${formatNumber(loan.collateral_amount || 0)} locked
                      </p>
                    </div>
                  </div>
                  <div className={cn(
                    "px-2.5 py-1 rounded-full text-xs font-semibold",
                    isUrgent ? "bg-red-500/20 text-red-400" : "bg-muted/50 text-muted-foreground"
                  )}>
                    {daysLeft}d left
                  </div>
                </div>
                
                {/* Progress Bar */}
                <div className="h-1.5 bg-muted/30 rounded-full overflow-hidden mb-3">
                  <div 
                    className={cn(
                      "h-full rounded-full transition-all duration-500",
                      isUrgent ? "bg-red-500" : "bg-violet-500"
                    )}
                    style={{ width: `${progress}%` }}
                  />
                </div>

                {/* Repay Button */}
                <button
                  onClick={() => onRepayFull(loan.id)}
                  className={cn(
                    "w-full py-2.5 rounded-lg text-sm font-semibold transition-all",
                    isUrgent
                      ? "bg-red-500 text-white hover:bg-red-600"
                      : "bg-emerald-500 text-white hover:bg-emerald-600"
                  )}
                >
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
