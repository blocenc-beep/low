import { Lock, AlertTriangle, CreditCard, Wallet, CheckCircle2 } from "lucide-react";
import { formatNumber } from "@/lib/formatNumber";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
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
  { days: 7, label: "7d" },
  { days: 30, label: "30d" },
  { days: 90, label: "90d" },
];

const getScoreInfo = (score: number) => {
  if (score >= 750) return { label: "Excellent", color: "text-emerald-500" };
  if (score >= 670) return { label: "Good", color: "text-green-500" };
  if (score >= 580) return { label: "Fair", color: "text-amber-500" };
  return { label: "Poor", color: "text-red-500" };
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
  const { label: scoreLabel, color: scoreColor } = getScoreInfo(creditScore);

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
    <div className="space-y-5 animate-in fade-in slide-in-from-bottom-4 duration-500">
      
      {/* ========== SIMPLIFIED HEADER ========== */}
      <div className="relative overflow-hidden rounded-2xl bg-card/80 backdrop-blur-sm border border-border/60 p-6">
        {/* Subtle top glow */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(139,92,246,0.08),transparent_70%)]" />
        
        <div className="relative text-center">
          {/* Simple Icon */}
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-violet-500/10 border border-violet-500/20 mb-4">
            <CreditCard className="w-6 h-6 text-violet-500" />
          </div>
          
          {/* Amount */}
          <p className="text-3xl font-bold tabular-nums mb-1">${formatNumber(creditLimit)}</p>
          <p className="text-sm text-muted-foreground">Credit Limit</p>
          
          {/* Stats Row */}
          <div className="flex items-center justify-center gap-6 mt-4 pt-4 border-t border-border/50">
            <div className="text-center">
              <p className="text-lg font-bold tabular-nums">{creditScore}</p>
              <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Score</p>
            </div>
            <div className="h-8 w-px bg-border/50" />
            <div className="text-center">
              <p className={`text-lg font-bold ${scoreColor}`}>{scoreLabel}</p>
              <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Rating</p>
            </div>
          </div>
        </div>
      </div>

      {/* ========== BORROW FORM ========== */}
      <div className="p-5 rounded-2xl bg-card/80 backdrop-blur-sm border border-border/60">
        <h3 className="text-sm font-semibold text-foreground mb-4 flex items-center gap-2">
          <Wallet className="w-4 h-4 text-violet-500" />
          Borrow
        </h3>
        
        {/* Amount Input */}
        <div className="relative">
          <span className="absolute left-4 top-1/2 -translate-y-1/2 text-lg text-muted-foreground">$</span>
          <Input
            type="number"
            value={loanAmount}
            onChange={(e) => handleLoanAmountChange(e.target.value)}
            placeholder="0.00"
            className="pl-9 pr-16 h-12 text-xl font-bold bg-background/50 border-border focus:border-violet-500 rounded-xl tabular-nums"
          />
          <button 
            onClick={() => handleLoanAmountChange(creditLimit.toString())}
            className="absolute right-3 top-1/2 -translate-y-1/2 px-2.5 py-1 text-xs font-semibold text-violet-600 hover:text-violet-500 transition-colors"
          >
            MAX
          </button>
        </div>
        
        {/* Slider */}
        <input
          type="range"
          min="0"
          max={creditLimit}
          step="10"
          value={numLoanAmount}
          onChange={(e) => handleLoanAmountChange(e.target.value)}
          className="w-full mt-3 h-1.5 rounded-full appearance-none cursor-pointer accent-violet-500"
          style={{
            background: `linear-gradient(to right, 
              rgb(139, 92, 246) 0%, 
              rgb(139, 92, 246) ${creditLimit > 0 ? (numLoanAmount / creditLimit) * 100 : 0}%, 
              hsl(var(--muted)/0.3) ${creditLimit > 0 ? (numLoanAmount / creditLimit) * 100 : 0}%, 
              hsl(var(--muted)/0.3) 100%)`
          }}
        />
        <div className="flex justify-between mt-1 text-[10px] text-muted-foreground tabular-nums">
          <span>$0</span>
          <span>${formatNumber(creditLimit)}</span>
        </div>

        {/* Duration Pills */}
        <div className="mt-5">
          <label className="text-xs font-medium text-muted-foreground block mb-2">Repayment Period</label>
          <div className="flex gap-2">
            {durations.map((d) => (
              <button
                key={d.days}
                onClick={() => setSelectedDuration(d.days)}
                className={`flex-1 py-3 rounded-xl font-semibold text-sm transition-all ${
                  selectedDuration === d.days
                    ? "bg-violet-500 text-white shadow-lg shadow-violet-500/25"
                    : "bg-muted/50 text-muted-foreground hover:bg-muted"
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>

        {/* Loan Summary */}
        {numLoanAmount > 0 && (
          <div className="mt-5 p-4 rounded-xl bg-muted/30 border border-border/50 space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Borrow</span>
              <span className="font-medium tabular-nums">${formatNumber(numLoanAmount)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Interest ({loanAPR}%)</span>
              <span className="font-medium text-amber-500 tabular-nums">+${formatNumber(interest)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Collateral</span>
              <div className="flex items-center gap-1.5">
                <span className="font-medium tabular-nums">${formatNumber(requiredCollateral)}</span>
                {hasEnoughBalance ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5 text-red-500" />
                )}
              </div>
            </div>
            <div className="h-px bg-border/50 my-2" />
            <div className="flex justify-between">
              <span className="font-medium">Total Due</span>
              <span className="font-bold tabular-nums">${formatNumber(totalRepayment)}</span>
            </div>
          </div>
        )}

        {/* Warning */}
        {numLoanAmount > 0 && (
          <p className="text-xs text-muted-foreground mt-3 text-center">
            Late repayment forfeits your collateral
          </p>
        )}

        {/* CTA Button */}
        <Button 
          onClick={handleBorrow}
          disabled={isLoading || numLoanAmount <= 0 || !hasEnoughBalance}
          className="w-full h-12 mt-5 bg-violet-500 hover:bg-violet-600 text-white font-semibold rounded-xl transition-all"
        >
          {isLoading ? "Processing..." : numLoanAmount > 0 ? `Get $${formatNumber(numLoanAmount)}` : "Enter Amount"}
        </Button>
      </div>

      {/* ========== ACTIVE LOANS ========== */}
      {userLoans.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-muted-foreground">
            Active Loans ({userLoans.length})
          </h3>
          
          <div className="space-y-2">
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
                    "p-4 rounded-xl bg-card/80 backdrop-blur-sm border",
                    isUrgent ? "border-red-500/40" : "border-border/60"
                  )}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-lg font-bold tabular-nums">${formatNumber(loan.amount)}</span>
                    <span className={cn(
                      "text-xs px-2 py-0.5 rounded-full font-medium",
                      isUrgent ? "bg-red-500/20 text-red-400" : "bg-violet-500/20 text-violet-400"
                    )}>
                      {daysLeft}d left
                    </span>
                  </div>
                  
                  <div className="flex items-center justify-between text-sm text-muted-foreground mb-3">
                    <span className="flex items-center gap-1.5">
                      <Lock className="w-3 h-3" />
                      <span className="tabular-nums">${formatNumber(loan.collateral_amount || 0)}</span>
                    </span>
                    <span className="tabular-nums">Due: ${formatNumber(remaining)}</span>
                  </div>
                  
                  <Progress value={progress} className="h-1.5 bg-muted/30" />
                  
                  <Button
                    onClick={() => onRepayFull(loan.id)}
                    className={cn(
                      "w-full mt-3 h-10",
                      isUrgent 
                        ? "bg-red-500 hover:bg-red-600" 
                        : "bg-emerald-500 hover:bg-emerald-600"
                    )}
                  >
                    Repay ${formatNumber(remaining)}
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
