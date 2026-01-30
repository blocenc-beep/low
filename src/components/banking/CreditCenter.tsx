import { Lock, AlertTriangle, CreditCard, CheckCircle2, Shield, Clock, Zap, TrendingUp, ArrowRight } from "lucide-react";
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
  { days: 7, label: "7 Days", fee: "0.23%" },
  { days: 30, label: "30 Days", fee: "0.99%" },
  { days: 90, label: "90 Days", fee: "2.96%" },
];

const getScoreInfo = (score: number) => {
  if (score >= 750) return { label: "Excellent", color: "text-emerald-400", ring: "ring-emerald-500/30", gradient: "from-emerald-500/20 to-emerald-600/10" };
  if (score >= 670) return { label: "Good", color: "text-green-400", ring: "ring-green-500/30", gradient: "from-green-500/20 to-green-600/10" };
  if (score >= 580) return { label: "Fair", color: "text-amber-400", ring: "ring-amber-500/30", gradient: "from-amber-500/20 to-amber-600/10" };
  return { label: "Poor", color: "text-red-400", ring: "ring-red-500/30", gradient: "from-red-500/20 to-red-600/10" };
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

  const quickAmounts = [50, 100, 250, 500].filter(a => a <= creditLimit);

  return (
    <div className="space-y-5">
      
      {/* Hero Stats - Glass Cards */}
      <div className="grid grid-cols-3 gap-2.5">
        {/* Credit Limit */}
        <div className="p-4 rounded-2xl bg-gradient-to-br from-violet-500/15 to-violet-600/5 border border-violet-500/20 backdrop-blur-sm">
          <div className="flex items-center gap-1.5 mb-2">
            <TrendingUp className="w-3.5 h-3.5 text-violet-400" />
            <span className="text-[10px] uppercase tracking-wider text-violet-300/70">Limit</span>
          </div>
          <p className="text-lg font-bold tabular-nums">${formatNumber(creditLimit)}</p>
        </div>
        
        {/* Credit Score */}
        <div className={cn(
          "p-4 rounded-2xl bg-gradient-to-br border backdrop-blur-sm",
          scoreInfo.gradient,
          scoreInfo.ring.replace("ring-", "border-")
        )}>
          <div className="flex items-center gap-1.5 mb-2">
            <Shield className={cn("w-3.5 h-3.5", scoreInfo.color)} />
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Score</span>
          </div>
          <div className="flex items-baseline gap-1.5">
            <p className="text-lg font-bold tabular-nums">{creditScore}</p>
            <span className={cn("text-[10px] font-semibold", scoreInfo.color)}>{scoreInfo.label}</span>
          </div>
        </div>
        
        {/* APR */}
        <div className="p-4 rounded-2xl bg-gradient-to-br from-card to-card/50 border border-border/40 backdrop-blur-sm">
          <div className="flex items-center gap-1.5 mb-2">
            <Clock className="w-3.5 h-3.5 text-muted-foreground" />
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground">APR</span>
          </div>
          <p className="text-lg font-bold text-violet-400 tabular-nums">{loanAPR}%</p>
        </div>
      </div>

      {/* Main Borrow Card */}
      <div className="rounded-3xl bg-gradient-to-b from-card to-card/80 border border-border/40 shadow-xl shadow-black/5 overflow-hidden">
        
        {/* Amount Input Section */}
        <div className="p-6">
          <div className="flex items-center justify-between mb-4">
            <span className="text-sm font-medium text-muted-foreground">Borrow Amount</span>
            <button 
              onClick={() => handleLoanAmountChange(creditLimit.toString())}
              className="text-xs text-violet-400 hover:text-violet-300 font-medium transition-colors"
            >
              Max ${formatNumber(creditLimit)}
            </button>
          </div>
          
          {/* Big Amount Input */}
          <div className="relative mb-5">
            <span className="absolute left-5 top-1/2 -translate-y-1/2 text-3xl font-bold text-muted-foreground/30">$</span>
            <Input
              type="number"
              value={loanAmount}
              onChange={(e) => handleLoanAmountChange(e.target.value)}
              placeholder="0"
              className="pl-14 pr-5 h-20 text-4xl font-bold bg-muted/10 border-2 border-transparent focus:border-violet-500/50 focus:ring-0 rounded-2xl tabular-nums text-center transition-colors"
            />
          </div>
          
          {/* Quick Amount Chips */}
          <div className="flex gap-2 justify-center">
            {quickAmounts.map((amount) => (
              <button
                key={amount}
                onClick={() => handleLoanAmountChange(amount.toString())}
                className={cn(
                  "px-4 py-2.5 rounded-xl text-sm font-semibold transition-all duration-200",
                  parseFloat(loanAmount) === amount
                    ? "bg-violet-500 text-white shadow-lg shadow-violet-500/30 scale-105"
                    : "bg-muted/30 text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                )}
              >
                ${amount}
              </button>
            ))}
          </div>
        </div>

        {/* Duration Selection */}
        <div className="px-6 pb-6">
          <p className="text-sm font-medium text-muted-foreground mb-3">Repayment Period</p>
          <div className="grid grid-cols-3 gap-2">
            {durations.map((d) => (
              <button
                key={d.days}
                onClick={() => setSelectedDuration(d.days)}
                className={cn(
                  "py-4 px-3 rounded-2xl transition-all duration-200 text-center relative overflow-hidden",
                  selectedDuration === d.days
                    ? "bg-gradient-to-br from-violet-500 to-violet-600 text-white shadow-lg shadow-violet-500/30"
                    : "bg-muted/20 text-foreground hover:bg-muted/40 border border-border/40"
                )}
              >
                <p className="text-base font-bold">{d.label}</p>
                <p className={cn(
                  "text-[10px] mt-0.5",
                  selectedDuration === d.days ? "text-violet-200" : "text-muted-foreground"
                )}>
                  Fee: {d.fee}
                </p>
              </button>
            ))}
          </div>
        </div>

        {/* Summary Section */}
        {numLoanAmount > 0 && (
          <div className="border-t border-border/30 bg-gradient-to-b from-violet-500/5 to-violet-500/10 p-6">
            {/* Collateral Info */}
            <div className="flex items-center justify-between p-4 rounded-2xl bg-background/50 border border-border/30 mb-4">
              <div className="flex items-center gap-3">
                <div className={cn(
                  "w-10 h-10 rounded-xl flex items-center justify-center",
                  hasEnoughBalance ? "bg-emerald-500/20" : "bg-red-500/20"
                )}>
                  <Lock className={cn("w-5 h-5", hasEnoughBalance ? "text-emerald-400" : "text-red-400")} />
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Required Collateral</p>
                  <p className="font-bold tabular-nums">${formatNumber(requiredCollateral)}</p>
                </div>
              </div>
              {hasEnoughBalance ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-500" />
              ) : (
                <AlertTriangle className="w-5 h-5 text-red-500" />
              )}
            </div>

            {/* Total & Interest */}
            <div className="flex items-end justify-between mb-5">
              <div>
                <p className="text-xs text-muted-foreground mb-1">Total Repayment</p>
                <p className="text-3xl font-bold text-violet-400 tabular-nums">${formatNumber(totalRepayment)}</p>
              </div>
              <div className="text-right">
                <p className="text-xs text-muted-foreground mb-1">Interest</p>
                <p className="text-lg font-bold text-amber-400 tabular-nums">+${formatNumber(interest)}</p>
              </div>
            </div>

            {/* Error Message */}
            {!hasEnoughBalance && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center gap-2 mb-4">
                <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                <p className="text-xs text-red-400">Balance too low for collateral requirement</p>
              </div>
            )}
            
            {/* CTA Button */}
            <Button
              onClick={handleBorrow}
              disabled={isLoading || numLoanAmount <= 0 || !hasEnoughBalance}
              className="w-full h-14 bg-gradient-to-r from-violet-500 to-violet-600 hover:from-violet-600 hover:to-violet-700 text-white font-bold rounded-2xl shadow-lg shadow-violet-500/25 transition-all disabled:opacity-50 disabled:shadow-none text-base"
            >
              {isLoading ? (
                <span className="flex items-center gap-2">
                  <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Processing...
                </span>
              ) : (
                <span className="flex items-center gap-2">
                  <Zap className="w-5 h-5" />
                  Get ${formatNumber(numLoanAmount)} Instantly
                  <ArrowRight className="w-4 h-4 ml-1" />
                </span>
              )}
            </Button>
            
            <p className="text-[10px] text-center text-muted-foreground mt-3 flex items-center justify-center gap-1">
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
            <span className="text-sm font-semibold">Active Loans</span>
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
                  "p-5 rounded-2xl border transition-all",
                  isUrgent 
                    ? "bg-gradient-to-br from-red-500/10 to-red-600/5 border-red-500/30" 
                    : "bg-card border-border/40"
                )}
              >
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div className={cn(
                      "w-12 h-12 rounded-2xl flex items-center justify-center",
                      isUrgent ? "bg-red-500/20" : "bg-violet-500/15"
                    )}>
                      <CreditCard className={cn("w-6 h-6", isUrgent ? "text-red-400" : "text-violet-400")} />
                    </div>
                    <div>
                      <p className="text-lg font-bold tabular-nums">${formatNumber(loan.amount)}</p>
                      <p className="text-xs text-muted-foreground flex items-center gap-1">
                        <Lock className="w-3 h-3" />
                        ${formatNumber(loan.collateral_amount || 0)} locked
                      </p>
                    </div>
                  </div>
                  <div className={cn(
                    "px-3 py-1.5 rounded-xl text-xs font-bold",
                    isUrgent ? "bg-red-500/20 text-red-400" : "bg-muted/50 text-muted-foreground"
                  )}>
                    {daysLeft}d left
                  </div>
                </div>
                
                {/* Progress Bar */}
                <div className="h-2 bg-muted/20 rounded-full overflow-hidden mb-4">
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

                {/* Repay Button */}
                <button
                  onClick={() => onRepayFull(loan.id)}
                  className={cn(
                    "w-full py-3.5 rounded-xl text-sm font-bold transition-all flex items-center justify-center gap-2",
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