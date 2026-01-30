import { Lock, AlertTriangle, CreditCard, Wallet, CheckCircle2, Sparkles } from "lucide-react";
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
  { days: 7, label: "Quick", hint: "LOWEST INTEREST" },
  { days: 30, label: "Standard", hint: "MOST POPULAR", isPopular: true },
  { days: 90, label: "Flexible", hint: "MORE TIME" },
];

const getScoreInfo = (score: number) => {
  if (score >= 750) return { label: "EXCELLENT", color: "text-emerald-400" };
  if (score >= 670) return { label: "GOOD", color: "text-green-400" };
  if (score >= 580) return { label: "FAIR", color: "text-amber-400" };
  return { label: "POOR", color: "text-red-400" };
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
  
  // Calculate required collateral for the loan amount
  const requiredCollateral = numLoanAmount / LTV_RATIO;
  const hasEnoughBalance = userBalance >= requiredCollateral;
  
  // Calculate interest for each duration
  const calculateInterest = (amount: number, days: number) => {
    const dailyRate = loanAPR / 365 / 100;
    return amount * dailyRate * days;
  };
  
  // Calculate due date
  const calculateDueDate = (days: number) => {
    const date = new Date();
    date.setDate(date.getDate() + days);
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  const interest = calculateInterest(numLoanAmount, selectedDuration);
  const totalRepayment = numLoanAmount + interest;
  const { label: scoreLabel, color: scoreColor } = getScoreInfo(creditScore);

  // Handle loan amount change and auto-set collateral
  const handleLoanAmountChange = (value: string) => {
    const val = parseFloat(value) || 0;
    if (val <= creditLimit) {
      setLoanAmount(value);
      // Auto-calculate and set collateral
      const neededCollateral = val / LTV_RATIO;
      if (neededCollateral <= userBalance) {
        setCollateralAmount(neededCollateral);
      }
    }
  };

  const handleBorrow = () => {
    // Ensure collateral is set before borrowing
    if (numLoanAmount > 0 && hasEnoughBalance) {
      setCollateralAmount(requiredCollateral);
      onBorrow();
    }
  };

  return (
    <div className="space-y-5 animate-in fade-in slide-in-from-bottom-4 duration-500">
      
      {/* ========== COMPACT HEADER ========== */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-violet-500/20 via-purple-600/10 to-violet-900/20 border border-violet-500/30 p-5">
        {/* Glow */}
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(139,92,246,0.2),transparent_70%)]" />
        
        <div className="relative flex items-center gap-4">
          {/* Icon */}
          <div className="relative">
            <div className="absolute inset-0 rounded-full bg-violet-500/30 blur-lg scale-150" />
            <div className="relative w-14 h-14 rounded-full bg-gradient-to-br from-violet-400/40 to-purple-600/40 border-2 border-violet-500/50 flex items-center justify-center">
              <CreditCard className="w-6 h-6 text-violet-400" />
            </div>
          </div>
          
          {/* Info */}
          <div className="flex-1">
            <p className="text-2xl font-bold tabular-nums">${formatNumber(creditLimit)}</p>
            <p className="text-xs text-muted-foreground">Credit Limit</p>
          </div>
          
          {/* Score Badge */}
          <div className="text-right">
            <div className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-card/50 border border-border/50 ${scoreColor}`}>
              <Sparkles className="w-3 h-3" />
              <span className="font-bold tabular-nums text-sm">{creditScore}</span>
            </div>
            <p className={`text-[10px] mt-0.5 font-semibold ${scoreColor}`}>{scoreLabel}</p>
          </div>
        </div>
      </div>

      {/* ========== MAIN LOAN FORM ========== */}
      <div className="p-5 rounded-2xl bg-card border border-border space-y-5">
        
        {/* Amount Section */}
        <div>
          <label className="text-sm font-semibold text-foreground flex items-center gap-2 mb-3">
            <Wallet className="w-4 h-4 text-violet-400" />
            How much do you need?
          </label>
          
          <div className="relative">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xl font-bold text-muted-foreground">$</span>
            <Input
              type="number"
              value={loanAmount}
              onChange={(e) => handleLoanAmountChange(e.target.value)}
              placeholder="0.00"
              className="pl-10 pr-16 h-14 text-2xl font-bold bg-background border-border focus:border-violet-500 rounded-xl tabular-nums"
            />
            <button 
              onClick={() => handleLoanAmountChange(creditLimit.toString())}
              className="absolute right-3 top-1/2 -translate-y-1/2 px-3 py-1.5 text-xs font-bold text-violet-400 bg-violet-500/15 hover:bg-violet-500/25 rounded-lg transition-colors"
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
              className="w-full h-2 rounded-full appearance-none cursor-pointer"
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
          </div>
        </div>

        {/* Divider */}
        <div className="h-px bg-border" />

        {/* Duration Cards */}
        <div>
          <label className="text-sm font-semibold text-foreground mb-3 block">
            Choose repayment period
          </label>
          
          <div className="grid grid-cols-3 gap-2">
            {durations.map((d) => {
              const dInterest = calculateInterest(numLoanAmount, d.days);
              const dTotal = numLoanAmount + dInterest;
              const dDate = calculateDueDate(d.days);
              const isSelected = selectedDuration === d.days;
              
              return (
                <button
                  key={d.days}
                  onClick={() => setSelectedDuration(d.days)}
                  className={cn(
                    "relative p-3 rounded-2xl border-2 transition-all text-center",
                    isSelected 
                      ? "bg-violet-500/15 border-violet-500 shadow-lg shadow-violet-500/20" 
                      : "bg-card border-border hover:border-violet-500/40"
                  )}
                >
                  {/* Popular Badge */}
                  {d.isPopular && (
                    <span className="absolute -top-2 left-1/2 -translate-x-1/2 px-2 py-0.5 bg-violet-500 text-white text-[8px] font-bold rounded-full whitespace-nowrap">
                      POPULAR
                    </span>
                  )}
                  
                  {/* Days */}
                  <p className="text-xl font-bold">{d.days}</p>
                  <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-2">DAYS</p>
                  
                  {/* APR */}
                  <p className="text-xs text-violet-400 font-semibold">{loanAPR}% APR</p>
                  
                  <div className="h-px bg-border my-2" />
                  
                  {/* Interest */}
                  <div className="mb-1">
                    <p className="text-[10px] text-muted-foreground">Interest</p>
                    <p className={cn(
                      "text-sm font-bold tabular-nums",
                      numLoanAmount > 0 ? "text-amber-400" : "text-muted-foreground"
                    )}>
                      {numLoanAmount > 0 ? `+$${formatNumber(dInterest)}` : '-'}
                    </p>
                  </div>
                  
                  <div className="h-px bg-border my-2" />
                  
                  {/* Total */}
                  <div>
                    <p className={cn(
                      "text-sm font-bold tabular-nums",
                      numLoanAmount > 0 ? "text-foreground" : "text-muted-foreground"
                    )}>
                      {numLoanAmount > 0 ? `$${formatNumber(dTotal)}` : '-'}
                    </p>
                    <p className="text-[9px] text-muted-foreground">
                      {numLoanAmount > 0 ? `by ${dDate}` : 'due date'}
                    </p>
                  </div>
                  
                  {/* Hint Label */}
                  <p className={cn(
                    "text-[8px] mt-2 font-bold uppercase tracking-wider",
                    isSelected ? "text-violet-400" : "text-muted-foreground/60"
                  )}>
                    {d.hint}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Collateral Info */}
        {numLoanAmount > 0 && (
          <>
            <div className="h-px bg-border" />
            
            <div className="p-3 rounded-xl bg-violet-500/5 border border-violet-500/20">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Lock className="w-4 h-4 text-violet-400" />
                  <span className="text-sm text-muted-foreground">Required Collateral</span>
                </div>
                <span className="font-bold tabular-nums">${formatNumber(requiredCollateral)}</span>
              </div>
              <div className="flex items-center justify-between mt-1">
                <span className="text-xs text-muted-foreground">Your balance</span>
                <div className="flex items-center gap-1.5">
                  <span className="text-xs tabular-nums">${formatNumber(userBalance)}</span>
                  {hasEnoughBalance ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5 text-red-400" />
                  )}
                </div>
              </div>
            </div>
          </>
        )}

        {/* Warning */}
        {numLoanAmount > 0 && (
          <div className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <p className="text-xs text-muted-foreground leading-relaxed">
              Late repayment forfeits your <span className="font-semibold text-amber-400 tabular-nums">${formatNumber(requiredCollateral)}</span> collateral
            </p>
          </div>
        )}

        {/* CTA Button */}
        <Button 
          onClick={handleBorrow}
          disabled={isLoading || numLoanAmount <= 0 || !hasEnoughBalance}
          className="w-full h-14 bg-gradient-to-r from-violet-500 to-purple-600 hover:from-violet-600 hover:to-purple-700 text-white font-bold rounded-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed flex flex-col items-center justify-center gap-0"
        >
          {numLoanAmount > 0 ? (
            <>
              <span className="text-base font-bold">
                {isLoading ? "Processing..." : `Get $${formatNumber(numLoanAmount)} Now`}
              </span>
              <span className="text-xs opacity-80">
                Repay ${formatNumber(totalRepayment)} by {calculateDueDate(selectedDuration)}
              </span>
            </>
          ) : (
            <span>Enter Amount to Borrow</span>
          )}
        </Button>
      </div>

      {/* ========== ACTIVE LOANS ========== */}
      {userLoans.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-violet-400" />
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
                <div key={loan.id} className="p-4 rounded-xl bg-card border border-border">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-baseline gap-2">
                      <span className="text-lg font-bold tabular-nums">${formatNumber(loan.amount)}</span>
                      <span className={cn(
                        "text-xs px-1.5 py-0.5 rounded font-medium",
                        isUrgent ? 'bg-red-500/20 text-red-400' : 'bg-violet-500/20 text-violet-400'
                      )}>
                        {daysLeft}d left
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-sm font-bold text-amber-400 tabular-nums">${formatNumber(remaining)}</span>
                      <p className="text-xs text-muted-foreground">due</p>
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-2 text-xs text-muted-foreground mb-3">
                    <Lock className="w-3 h-3" />
                    <span className="tabular-nums">Collateral: ${formatNumber(loan.collateral_amount || 0)}</span>
                  </div>
                  
                  <div className="mb-3">
                    <Progress value={progress} className={cn("h-1.5", isUrgent ? 'bg-red-500/20' : 'bg-violet-500/20')} />
                    <div className="flex justify-between mt-1">
                      <span className="text-[10px] text-muted-foreground tabular-nums">{Math.round(progress)}% elapsed</span>
                      {isUrgent && (
                        <span className="text-[10px] text-red-400 flex items-center gap-1">
                          <AlertTriangle className="w-2.5 h-2.5" />
                          Urgent
                        </span>
                      )}
                    </div>
                  </div>
                  
                  <Button
                    onClick={() => onRepayFull(loan.id)}
                    className={cn(
                      "w-full text-xs",
                      isUrgent
                        ? 'bg-gradient-to-r from-red-500 to-amber-500 hover:from-red-600 hover:to-amber-600'
                        : 'bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-600 hover:to-emerald-700'
                    )}
                  >
                    <CheckCircle2 className="w-3 h-3 mr-1.5" />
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
