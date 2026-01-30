import { Lock, Clock, AlertTriangle, CreditCard, Calendar, CheckCircle2 } from "lucide-react";
import { formatNumber } from "@/lib/formatNumber";
import { CreditScoreMeter } from "./CreditScoreMeter";
import { CollateralSlider } from "./CollateralSlider";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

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

interface CreditLineProps {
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

export const CreditLine = ({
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
}: CreditLineProps) => {
  const LTV_RATIO = 0.75;
  const maxLoan = collateralAmount * LTV_RATIO;
  const numLoanAmount = parseFloat(loanAmount) || 0;
  const dailyRate = loanAPR / 365 / 100;
  const interest = numLoanAmount * dailyRate * selectedDuration;
  const totalRepayment = numLoanAmount + interest;
  
  const repaymentDate = new Date();
  repaymentDate.setDate(repaymentDate.getDate() + selectedDuration);

  return (
    <div className="space-y-4 animate-in fade-in slide-in-from-right-4 duration-300">
      {/* Credit Score - Compact Inline */}
      <div className="p-4 rounded-xl bg-gradient-to-br from-slate-800/50 to-indigo-900/30 border border-indigo-500/20">
        <div className="flex items-center gap-2 mb-3">
          <CreditCard className="w-4 h-4 text-indigo-400" />
          <span className="text-sm font-semibold">Credit Score</span>
        </div>
        <CreditScoreMeter score={creditScore} />
      </div>

      {/* Collateral Section */}
      <div className="p-5 rounded-xl bg-card border border-border">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground mb-4">Collateral</h3>
        
        <CollateralSlider
          maxBalance={userBalance}
          collateralAmount={collateralAmount}
          setCollateralAmount={setCollateralAmount}
          ltvRatio={LTV_RATIO}
        />
      </div>

      {/* Borrow Form */}
      {collateralAmount > 0 && (
        <div className="p-5 rounded-xl bg-card border border-border">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Borrow</h3>
            <span className="text-xs text-muted-foreground">Max ${formatNumber(maxLoan)}</span>
          </div>

          {/* Amount Input */}
          <div className="space-y-2 mb-4">
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-lg font-bold text-muted-foreground">$</span>
              <Input
                type="number"
                value={loanAmount}
                onChange={(e) => {
                  const val = parseFloat(e.target.value) || 0;
                  if (val <= maxLoan) setLoanAmount(e.target.value);
                }}
                placeholder="0.00"
                className="pl-8 pr-16 h-12 text-xl font-bold bg-background border-border focus:border-indigo-500 rounded-lg"
              />
              <button 
                onClick={() => setLoanAmount(maxLoan.toString())}
                className="absolute right-2 top-1/2 -translate-y-1/2 px-2.5 py-1 text-[10px] font-bold text-indigo-400 bg-indigo-500/15 hover:bg-indigo-500/25 rounded transition-colors"
              >
                MAX
              </button>
            </div>
          </div>

          {/* Duration Selection */}
          <div className="space-y-2 mb-4">
            <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" />
              Term
            </label>
            <div className="grid grid-cols-3 gap-2">
              {durations.map((d) => (
                <button
                  key={d.days}
                  onClick={() => setSelectedDuration(d.days)}
                  className={`p-3 rounded-lg border transition-all ${
                    selectedDuration === d.days
                      ? "bg-indigo-500/15 border-indigo-500/40"
                      : "bg-card border-border hover:border-indigo-500/30"
                  }`}
                >
                  <p className="font-bold text-sm">{d.label}</p>
                </button>
              ))}
            </div>
          </div>

          {/* Loan Summary */}
          <div className="p-3 rounded-lg bg-muted/30 border border-border space-y-2 mb-4">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Loan Amount</span>
              <span className="font-medium tabular-nums">${formatNumber(numLoanAmount)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Interest ({loanAPR}% APR)</span>
              <span className="font-medium text-amber-400 tabular-nums">+${formatNumber(interest)}</span>
            </div>
            <div className="h-px bg-border" />
            <div className="flex justify-between">
              <span className="text-sm font-medium">Total Due</span>
              <span className="text-lg font-bold tabular-nums">${formatNumber(totalRepayment)}</span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground">Due Date</span>
              <span className="font-medium">{repaymentDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
            </div>
          </div>

          {/* Warning */}
          <div className="flex items-center gap-2 p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/20 mb-4">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <p className="text-xs text-muted-foreground">
              Late repayment forfeits ${formatNumber(collateralAmount)} collateral
            </p>
          </div>

          {/* Borrow Button */}
          <Button 
            onClick={onBorrow}
            disabled={isLoading || numLoanAmount <= 0 || numLoanAmount > maxLoan}
            className="w-full h-12 bg-indigo-500 hover:bg-indigo-600 text-white font-semibold rounded-lg transition-all disabled:opacity-50"
          >
            {isLoading ? "Processing..." : "Borrow"}
          </Button>
        </div>
      )}

      {/* No Collateral State */}
      {collateralAmount === 0 && (
        <div className="p-6 rounded-xl bg-muted/20 border border-dashed border-border text-center">
          <Lock className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
          <p className="text-sm font-medium text-muted-foreground">Set collateral to borrow</p>
        </div>
      )}

      {/* Active Loans */}
      {userLoans.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Active Loans ({userLoans.length})
          </h3>
          
          <div className="space-y-2">
            {userLoans.map((loan) => {
              const dueDate = new Date(loan.repayment_date);
              const now = new Date();
              const msLeft = dueDate.getTime() - now.getTime();
              const daysLeft = Math.max(0, Math.ceil(msLeft / (1000 * 60 * 60 * 24)));
              const hoursLeft = Math.max(0, Math.floor((msLeft % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60)));
              const isUrgent = daysLeft < 3;
              const remaining = loan.total_repayment - (loan.amount_repaid || 0);

              return (
                <div key={loan.id} className={`p-4 rounded-xl border ${isUrgent ? 'bg-red-500/5 border-red-500/30' : 'bg-card border-border'}`}>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-lg font-bold tabular-nums">${formatNumber(loan.amount)}</span>
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Lock className="w-3 h-3" />
                      <span className="tabular-nums">${formatNumber(loan.collateral_amount || 0)}</span>
                    </div>
                  </div>
                  
                  <div className="flex items-center justify-between mb-3 text-sm">
                    <span className="text-muted-foreground">Due</span>
                    <span className="font-semibold text-amber-400 tabular-nums">${formatNumber(remaining)}</span>
                  </div>
                  
                  <div className={`flex items-center gap-2 mb-3 text-xs ${isUrgent ? 'text-red-400' : 'text-muted-foreground'}`}>
                    <Clock className="w-3.5 h-3.5" />
                    <span className="font-medium tabular-nums">{daysLeft}d {hoursLeft}h remaining</span>
                    {isUrgent && <AlertTriangle className="w-3.5 h-3.5" />}
                  </div>
                  
                  <Button
                    onClick={() => onRepayFull(loan.id)}
                    className="w-full h-10 bg-emerald-500 hover:bg-emerald-600 font-semibold text-sm"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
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