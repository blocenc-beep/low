import { Lock, AlertTriangle, CreditCard, Wallet, CheckCircle2, ArrowRight, Shield, Zap, Clock } from "lucide-react";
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
  { days: 7, label: "7 Days", description: "Short term" },
  { days: 30, label: "30 Days", description: "Standard" },
  { days: 90, label: "90 Days", description: "Extended" },
];

const getScoreInfo = (score: number) => {
  if (score >= 750) return { label: "Excellent", color: "text-emerald-400", bg: "bg-emerald-500/10", border: "border-emerald-500/30" };
  if (score >= 670) return { label: "Good", color: "text-green-400", bg: "bg-green-500/10", border: "border-green-500/30" };
  if (score >= 580) return { label: "Fair", color: "text-amber-400", bg: "bg-amber-500/10", border: "border-amber-500/30" };
  return { label: "Poor", color: "text-red-400", bg: "bg-red-500/10", border: "border-red-500/30" };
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

  return (
    <div className="space-y-6">
      
      {/* ========== HERO CREDIT CARD ========== */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-violet-500/20 via-violet-500/10 to-transparent border border-violet-500/20">
        {/* Decorative elements */}
        <div className="absolute top-0 right-0 w-32 h-32 bg-violet-500/10 rounded-full blur-3xl" />
        <div className="absolute bottom-0 left-0 w-24 h-24 bg-violet-400/5 rounded-full blur-2xl" />
        
        <div className="relative p-6">
          {/* Header */}
          <div className="flex items-center gap-3 mb-6">
            <div className="w-12 h-12 rounded-2xl bg-violet-500/20 border border-violet-500/30 flex items-center justify-center">
              <CreditCard className="w-6 h-6 text-violet-400" />
            </div>
            <div>
              <h2 className="text-lg font-bold">Credit Line</h2>
              <p className="text-xs text-muted-foreground">Borrow against your balance</p>
            </div>
          </div>
          
          {/* Main Stats */}
          <div className="grid grid-cols-2 gap-4">
            <div className="p-4 rounded-2xl bg-background/40 backdrop-blur-sm border border-border/50">
              <p className="text-xs text-muted-foreground mb-1">Credit Limit</p>
              <p className="text-2xl font-bold tabular-nums">${formatNumber(creditLimit)}</p>
            </div>
            <div className={cn("p-4 rounded-2xl backdrop-blur-sm border", scoreInfo.bg, scoreInfo.border)}>
              <p className="text-xs text-muted-foreground mb-1">Credit Score</p>
              <div className="flex items-baseline gap-2">
                <p className="text-2xl font-bold tabular-nums">{creditScore}</p>
                <span className={cn("text-sm font-semibold", scoreInfo.color)}>{scoreInfo.label}</span>
              </div>
            </div>
          </div>
          
          {/* Features */}
          <div className="mt-4 flex items-center justify-center gap-4">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Zap className="w-3.5 h-3.5 text-violet-400" />
              <span>Instant approval</span>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Shield className="w-3.5 h-3.5 text-violet-400" />
              <span>75% LTV</span>
            </div>
          </div>
        </div>
      </div>

      {/* ========== BORROW FORM ========== */}
      <div className="rounded-3xl bg-card border border-border/60 overflow-hidden">
        <div className="p-5 border-b border-border/50">
          <h3 className="font-semibold flex items-center gap-2">
            <Wallet className="w-4 h-4 text-violet-500" />
            New Loan
          </h3>
        </div>
        
        <div className="p-5 space-y-5">
          {/* Amount Input */}
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-2 block">Borrow Amount</label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xl font-bold text-muted-foreground/60">$</span>
              <Input
                type="number"
                value={loanAmount}
                onChange={(e) => handleLoanAmountChange(e.target.value)}
                placeholder="0.00"
                className="pl-10 pr-20 h-14 text-2xl font-bold bg-muted/30 border-0 focus:ring-2 focus:ring-violet-500/50 rounded-xl tabular-nums"
              />
              <button 
                onClick={() => handleLoanAmountChange(creditLimit.toString())}
                className="absolute right-3 top-1/2 -translate-y-1/2 px-3 py-1.5 text-xs font-bold text-violet-500 bg-violet-500/10 hover:bg-violet-500/20 rounded-lg transition-colors"
              >
                MAX
              </button>
            </div>
            
            {/* Slider */}
            <div className="mt-3">
              <input
                type="range"
                min="0"
                max={creditLimit}
                step="10"
                value={numLoanAmount}
                onChange={(e) => handleLoanAmountChange(e.target.value)}
                className="w-full h-2 rounded-full appearance-none cursor-pointer accent-violet-500 bg-muted/50"
                style={{
                  background: `linear-gradient(to right, 
                    rgb(139, 92, 246) 0%, 
                    rgb(139, 92, 246) ${creditLimit > 0 ? (numLoanAmount / creditLimit) * 100 : 0}%, 
                    hsl(var(--muted)/0.3) ${creditLimit > 0 ? (numLoanAmount / creditLimit) * 100 : 0}%, 
                    hsl(var(--muted)/0.3) 100%)`
                }}
              />
              <div className="flex justify-between mt-1 text-xs text-muted-foreground tabular-nums">
                <span>$0</span>
                <span>${formatNumber(creditLimit)}</span>
              </div>
            </div>
          </div>

          {/* Duration Selection */}
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-3 block">Repayment Period</label>
            <div className="grid grid-cols-3 gap-2">
              {durations.map((d) => (
                <button
                  key={d.days}
                  onClick={() => setSelectedDuration(d.days)}
                  className={cn(
                    "p-4 rounded-xl border-2 transition-all text-center",
                    selectedDuration === d.days
                      ? "bg-violet-500/10 border-violet-500 shadow-lg shadow-violet-500/10"
                      : "bg-muted/20 border-transparent hover:border-violet-500/30"
                  )}
                >
                  <p className="text-lg font-bold">{d.days}</p>
                  <p className="text-[10px] text-muted-foreground">Days</p>
                </button>
              ))}
            </div>
          </div>

          {/* Loan Summary */}
          {numLoanAmount > 0 && (
            <div className="p-4 rounded-xl bg-gradient-to-br from-violet-500/10 to-transparent border border-violet-500/20">
              <div className="space-y-2.5">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Borrow Amount</span>
                  <span className="font-semibold tabular-nums">${formatNumber(numLoanAmount)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Interest ({loanAPR}% APR)</span>
                  <span className="font-semibold text-amber-500 tabular-nums">+${formatNumber(interest)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Collateral Required</span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold tabular-nums">${formatNumber(requiredCollateral)}</span>
                    {hasEnoughBalance ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-red-500" />
                    )}
                  </div>
                </div>
                <div className="h-px bg-border/50" />
                <div className="flex justify-between items-center">
                  <span className="font-semibold">Total Repayment</span>
                  <span className="text-xl font-bold text-violet-400 tabular-nums">${formatNumber(totalRepayment)}</span>
                </div>
              </div>
            </div>
          )}

          {/* Warning */}
          {numLoanAmount > 0 && !hasEnoughBalance && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-red-500 shrink-0" />
              <p className="text-xs text-red-400">Insufficient balance for collateral</p>
            </div>
          )}

          {/* CTA Button */}
          <Button 
            onClick={handleBorrow}
            disabled={isLoading || numLoanAmount <= 0 || !hasEnoughBalance}
            className="w-full h-14 bg-gradient-to-r from-violet-500 to-violet-600 hover:from-violet-600 hover:to-violet-700 text-white font-bold text-base rounded-xl shadow-lg shadow-violet-500/25 transition-all disabled:opacity-50 disabled:shadow-none"
          >
            {isLoading ? (
              <span className="flex items-center gap-2">
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                Processing...
              </span>
            ) : numLoanAmount > 0 ? (
              <span className="flex items-center gap-2">
                Get ${formatNumber(numLoanAmount)}
                <ArrowRight className="w-4 h-4" />
              </span>
            ) : (
              "Enter Amount"
            )}
          </Button>
          
          <p className="text-[11px] text-muted-foreground text-center">
            Late repayment results in collateral forfeiture
          </p>
        </div>
      </div>

      {/* ========== ACTIVE LOANS ========== */}
      {userLoans.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold flex items-center gap-2">
              <Clock className="w-4 h-4 text-muted-foreground" />
              Active Loans
            </h3>
            <span className="text-xs text-muted-foreground bg-muted/50 px-2 py-1 rounded-full">
              {userLoans.length} {userLoans.length === 1 ? 'loan' : 'loans'}
            </span>
          </div>
          
          <div className="space-y-3">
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
                    "p-4 rounded-2xl border transition-all",
                    isUrgent 
                      ? "bg-red-500/5 border-red-500/30" 
                      : "bg-card border-border/60"
                  )}
                >
                  <div className="flex items-start justify-between mb-4">
                    <div>
                      <p className="text-xl font-bold tabular-nums">${formatNumber(loan.amount)}</p>
                      <p className="text-xs text-muted-foreground flex items-center gap-1">
                        <Lock className="w-3 h-3" />
                        ${formatNumber(loan.collateral_amount || 0)} collateral
                      </p>
                    </div>
                    <div className={cn(
                      "px-3 py-1 rounded-full text-xs font-semibold",
                      isUrgent ? "bg-red-500/20 text-red-400" : "bg-violet-500/20 text-violet-400"
                    )}>
                      {daysLeft}d left
                    </div>
                  </div>
                  
                  {/* Progress Bar */}
                  <div className="mb-4">
                    <div className="h-2 bg-muted/50 rounded-full overflow-hidden">
                      <div 
                        className={cn(
                          "h-full rounded-full transition-all duration-500",
                          isUrgent 
                            ? "bg-gradient-to-r from-red-500 to-red-400" 
                            : "bg-gradient-to-r from-violet-500 to-violet-400"
                        )}
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                    <div className="flex justify-between mt-1.5 text-xs text-muted-foreground">
                      <span className="tabular-nums">{Math.round(progress)}% elapsed</span>
                      <span className="font-medium tabular-nums">Due: ${formatNumber(remaining)}</span>
                    </div>
                  </div>
                  
                  <Button
                    onClick={() => onRepayFull(loan.id)}
                    className={cn(
                      "w-full h-12 font-semibold rounded-xl shadow-lg transition-all",
                      isUrgent 
                        ? "bg-gradient-to-r from-red-500 to-red-600 hover:from-red-600 hover:to-red-700 shadow-red-500/25" 
                        : "bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-600 hover:to-emerald-700 shadow-emerald-500/25"
                    )}
                  >
                    <span className="flex items-center gap-2">
                      Repay ${formatNumber(remaining)}
                      <ArrowRight className="w-4 h-4" />
                    </span>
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
