import { Lock, Clock, AlertTriangle, CreditCard, Calendar, CheckCircle2, Wallet, TrendingUp } from "lucide-react";
import { formatNumber } from "@/lib/formatNumber";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";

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
  { days: 7, label: "7 Days" },
  { days: 30, label: "30 Days" },
  { days: 90, label: "90 Days" },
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
  const maxLoan = collateralAmount * LTV_RATIO;
  const numLoanAmount = parseFloat(loanAmount) || 0;
  const dailyRate = loanAPR / 365 / 100;
  const interest = numLoanAmount * dailyRate * selectedDuration;
  const totalRepayment = numLoanAmount + interest;
  
  const repaymentDate = new Date();
  repaymentDate.setDate(repaymentDate.getDate() + selectedDuration);

  const totalActiveLoans = userLoans.reduce((sum, l) => sum + (l.total_repayment - (l.amount_repaid || 0)), 0);
  const creditLimit = userBalance * LTV_RATIO;
  const { label: scoreLabel, color: scoreColor } = getScoreInfo(creditScore);

  return (
    <div className="space-y-5 animate-in fade-in slide-in-from-bottom-4 duration-500">
      
      {/* ========== CREDIT HUB HEADER (like SavingsVault) ========== */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-indigo-500/20 via-indigo-600/10 to-indigo-900/20 border border-indigo-500/30 p-6">
        {/* Glow Effect */}
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(99,102,241,0.15),transparent_70%)]" />
        
        <div className="relative flex flex-col items-center text-center">
          {/* Credit Icon with Ring */}
          <div className="relative mb-4">
            <div className="absolute inset-0 rounded-full bg-indigo-500/20 blur-xl scale-150" />
            <div className="relative w-20 h-20 rounded-full bg-gradient-to-br from-indigo-400/30 to-indigo-600/30 border-2 border-indigo-500/50 flex items-center justify-center">
              <div className="w-14 h-14 rounded-full bg-gradient-to-br from-indigo-500/40 to-indigo-700/40 border border-indigo-400/50 flex items-center justify-center">
                <CreditCard className="w-7 h-7 text-indigo-400" />
              </div>
            </div>
            {/* Tier Badge */}
            <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 px-2 py-0.5 bg-indigo-500/20 border border-indigo-500/40 rounded-full">
              <div className="flex items-center gap-1">
                <TrendingUp className="w-2.5 h-2.5 text-indigo-400" />
                <span className="text-[9px] font-bold text-indigo-400 uppercase tracking-wider">Platinum</span>
              </div>
            </div>
          </div>
          
          {/* Credit Limit Display */}
          <p className="text-3xl font-bold tabular-nums text-foreground mb-1">
            ${formatNumber(creditLimit)}
          </p>
          <p className="text-sm text-muted-foreground mb-3">Credit Limit</p>
          
          {/* Stats Row */}
          <div className="flex items-center gap-4 text-sm">
            <div className={`flex items-center gap-1.5 ${scoreColor}`}>
              <span className="font-bold tabular-nums">{creditScore}</span>
              <span className="text-xs font-semibold">{scoreLabel}</span>
            </div>
            <div className="h-4 w-px bg-indigo-500/30" />
            <div className="flex items-center gap-1.5 text-indigo-400">
              <span className="font-semibold tabular-nums">{loanAPR}% APR</span>
            </div>
          </div>
          
          {/* Active usage indicator */}
          {totalActiveLoans > 0 && (
            <div className="mt-4 w-full max-w-[200px]">
              <div className="flex justify-between text-xs text-muted-foreground mb-1">
                <span>Used</span>
                <span className="tabular-nums">${formatNumber(totalActiveLoans)}</span>
              </div>
              <Progress value={(totalActiveLoans / creditLimit) * 100} className="h-1.5 bg-indigo-500/20" />
            </div>
          )}
        </div>
      </div>

      {/* ========== LOCK COLLATERAL CARD ========== */}
      <div className="p-5 rounded-2xl bg-card border border-border">
        <h3 className="text-sm font-bold uppercase tracking-wider text-indigo-400 mb-4 flex items-center gap-2">
          <Lock className="w-4 h-4" />
          Lock Collateral
        </h3>
        
        {/* Amount Input */}
        <div className="space-y-3">
          <div className="relative">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xl font-bold text-muted-foreground">$</span>
            <Input
              type="number"
              value={collateralAmount || ""}
              onChange={(e) => {
                const val = parseFloat(e.target.value) || 0;
                if (val <= userBalance) setCollateralAmount(val);
              }}
              placeholder="0.00"
              className="pl-10 pr-16 h-14 text-2xl font-bold bg-background border-border focus:border-indigo-500 rounded-xl"
            />
            <button 
              onClick={() => setCollateralAmount(userBalance)}
              className="absolute right-3 top-1/2 -translate-y-1/2 px-3 py-1.5 text-xs font-bold text-indigo-400 bg-indigo-500/15 hover:bg-indigo-500/25 rounded-lg transition-colors"
            >
              MAX
            </button>
          </div>
          <p className="text-xs text-muted-foreground text-right">
            Available: <span className="font-semibold tabular-nums">${formatNumber(userBalance)}</span>
          </p>
        </div>

        {/* Slider */}
        <div className="mt-4">
          <input
            type="range"
            min="0"
            max={userBalance}
            value={collateralAmount}
            onChange={(e) => setCollateralAmount(parseFloat(e.target.value) || 0)}
            className="w-full h-2 rounded-full appearance-none cursor-pointer bg-muted/30"
            style={{
              background: `linear-gradient(to right, 
                rgb(99, 102, 241) 0%, 
                rgb(99, 102, 241) ${userBalance > 0 ? (collateralAmount / userBalance) * 100 : 0}%, 
                hsl(var(--muted)/0.3) ${userBalance > 0 ? (collateralAmount / userBalance) * 100 : 0}%, 
                hsl(var(--muted)/0.3) 100%)`
            }}
          />
        </div>

        {/* Borrowing Power Display */}
        <div className="mt-4 p-3 rounded-xl bg-indigo-500/5 border border-indigo-500/20">
          <div className="flex justify-between items-center">
            <span className="text-sm text-muted-foreground">Borrowing Power</span>
            <div className="text-right">
              <span className="font-bold text-lg tabular-nums">${formatNumber(maxLoan)}</span>
              <span className="text-xs text-muted-foreground ml-1">(75% LTV)</span>
            </div>
          </div>
        </div>
      </div>

      {/* ========== GET FUNDS CARD ========== */}
      {collateralAmount > 0 && (
        <div className="p-5 rounded-2xl bg-card border border-border">
          <h3 className="text-sm font-bold uppercase tracking-wider text-indigo-400 mb-4 flex items-center gap-2">
            <Wallet className="w-4 h-4" />
            Get Funds
          </h3>

          {/* Amount Input */}
          <div className="space-y-3">
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xl font-bold text-muted-foreground">$</span>
              <Input
                type="number"
                value={loanAmount}
                onChange={(e) => {
                  const val = parseFloat(e.target.value) || 0;
                  if (val <= maxLoan) setLoanAmount(e.target.value);
                }}
                placeholder="0.00"
                className="pl-10 pr-16 h-14 text-2xl font-bold bg-background border-border focus:border-indigo-500 rounded-xl"
              />
              <button 
                onClick={() => setLoanAmount(maxLoan.toString())}
                className="absolute right-3 top-1/2 -translate-y-1/2 px-3 py-1.5 text-xs font-bold text-indigo-400 bg-indigo-500/15 hover:bg-indigo-500/25 rounded-lg transition-colors"
              >
                MAX
              </button>
            </div>
            <p className="text-xs text-muted-foreground text-right">
              Max: <span className="font-semibold tabular-nums">${formatNumber(maxLoan)}</span>
            </p>
          </div>

          {/* Duration Selection */}
          <div className="mt-5 space-y-2">
            <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" />
              Repayment Period
            </label>
            <div className="grid grid-cols-3 gap-2">
              {durations.map((d) => (
                <button
                  key={d.days}
                  onClick={() => setSelectedDuration(d.days)}
                  className={`relative p-3 rounded-xl border-2 transition-all ${
                    selectedDuration === d.days
                      ? "bg-indigo-500/15 border-indigo-500/50"
                      : "bg-card border-border hover:border-indigo-500/30"
                  }`}
                >
                  {selectedDuration === d.days && (
                    <div className="absolute top-2 right-2 w-2 h-2 rounded-full bg-indigo-400" />
                  )}
                  <p className="font-bold text-sm">{d.label}</p>
                </button>
              ))}
            </div>
          </div>

          {/* Loan Summary */}
          {numLoanAmount > 0 && (
            <div className="mt-5 p-4 rounded-xl bg-indigo-500/5 border border-indigo-500/20 space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">You borrow</span>
                <span className="font-semibold tabular-nums">${formatNumber(numLoanAmount)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Interest ({loanAPR}% APR)</span>
                <span className="font-semibold text-amber-400 tabular-nums">+${formatNumber(interest)}</span>
              </div>
              <div className="h-px bg-indigo-500/20" />
              <div className="flex justify-between">
                <span className="text-sm font-medium">Total</span>
                <div className="text-right">
                  <span className="font-bold tabular-nums">${formatNumber(totalRepayment)}</span>
                  <p className="text-xs text-muted-foreground">
                    by {repaymentDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Warning */}
          <div className="flex items-start gap-2.5 mt-4 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <p className="text-xs text-muted-foreground leading-relaxed">
              Late repayment forfeits your <span className="font-semibold text-amber-400 tabular-nums">${formatNumber(collateralAmount)}</span> collateral
            </p>
          </div>

          {/* Borrow Button */}
          <Button 
            onClick={onBorrow}
            disabled={isLoading || numLoanAmount <= 0 || numLoanAmount > maxLoan}
            className="w-full h-12 mt-5 bg-gradient-to-r from-indigo-500 to-indigo-600 hover:from-indigo-600 hover:to-indigo-700 text-white font-bold rounded-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Wallet className="w-4 h-4 mr-2" />
            {isLoading ? "Processing..." : "Get Funds"}
          </Button>
        </div>
      )}

      {/* No Collateral State */}
      {collateralAmount === 0 && (
        <div className="p-6 rounded-2xl bg-muted/5 border border-dashed border-border text-center">
          <div className="w-14 h-14 rounded-full bg-indigo-500/10 mx-auto mb-3 flex items-center justify-center">
            <Lock className="w-6 h-6 text-indigo-400" />
          </div>
          <p className="text-sm font-medium">Lock collateral to start borrowing</p>
          <p className="text-xs text-muted-foreground mt-1">Borrow up to 75% of your locked amount</p>
        </div>
      )}

      {/* ========== ACTIVE LOANS ========== */}
      {userLoans.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-indigo-400" />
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
              
              // Progress calculation
              const totalDays = (dueDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24);
              const daysElapsed = (now.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24);
              const progress = Math.min(100, (daysElapsed / totalDays) * 100);

              return (
                <div key={loan.id} className="p-4 rounded-xl bg-card border border-border">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-baseline gap-2">
                      <span className="text-lg font-bold tabular-nums">${formatNumber(loan.amount)}</span>
                      <span className={`text-xs px-1.5 py-0.5 rounded ${isUrgent ? 'bg-red-500/20 text-red-400' : 'bg-muted/50 text-muted-foreground'}`}>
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
                    <Progress value={progress} className={`h-1.5 ${isUrgent ? 'bg-red-500/20' : 'bg-muted'}`} />
                    <div className="flex justify-between mt-1">
                      <span className="text-[10px] text-muted-foreground">{Math.round(progress)}% elapsed</span>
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
                    className={`w-full text-xs ${
                      isUrgent
                        ? 'bg-gradient-to-r from-red-500 to-amber-500 hover:from-red-600 hover:to-amber-600'
                        : 'bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-600 hover:to-emerald-700'
                    }`}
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
