import { Lock, Clock, AlertTriangle, CreditCard, Calendar, CheckCircle2, Wallet, Sparkles } from "lucide-react";
import { formatNumber } from "@/lib/formatNumber";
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

const getCreditLabel = (score: number) => {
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

  const creditInfo = getCreditLabel(creditScore);
  const totalActiveLoans = userLoans.reduce((sum, l) => sum + (l.total_repayment - (l.amount_repaid || 0)), 0);
  const creditLimit = userBalance * LTV_RATIO;
  const usagePercent = creditLimit > 0 ? Math.min(100, (totalActiveLoans / creditLimit) * 100) : 0;

  // Collateral slider values
  const sliderPercent = userBalance > 0 ? (collateralAmount / userBalance) * 100 : 0;

  return (
    <div className="space-y-5 animate-in fade-in slide-in-from-bottom-4 duration-500">
      {/* Credit Card Header */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-indigo-500/20 via-purple-600/15 to-indigo-900/25 border border-indigo-500/30 p-5">
        {/* Card Chip */}
        <div className="absolute top-4 right-4 w-10 h-7 rounded bg-gradient-to-br from-amber-400/80 to-amber-600/80 border border-amber-300/50">
          <div className="absolute inset-1 grid grid-cols-3 gap-0.5 opacity-50">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="bg-amber-800/50 rounded-sm" />
            ))}
          </div>
        </div>
        
        {/* Card Content */}
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-indigo-400" />
            <span className="text-sm font-bold uppercase tracking-wider text-indigo-300">Nexus Credit</span>
          </div>
          
          {/* Credit Limit */}
          <div>
            <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Credit Limit</p>
            <p className="text-2xl font-bold tabular-nums">${formatNumber(creditLimit)}</p>
          </div>
          
          {/* Credit Score Bar */}
          <div className="flex items-center gap-3">
            <span className={`text-sm font-bold ${creditInfo.color}`}>{creditScore}</span>
            <span className={`text-xs font-semibold ${creditInfo.color}`}>{creditInfo.label}</span>
            <div className="flex-1 h-1.5 bg-muted/30 rounded-full overflow-hidden">
              <div 
                className="h-full bg-gradient-to-r from-red-500 via-amber-500 to-emerald-500 rounded-full transition-all"
                style={{ width: `${Math.min(100, ((creditScore - 300) / 550) * 100)}%` }}
              />
            </div>
          </div>
          
          {/* Usage Bar */}
          <div className="space-y-1.5">
            <div className="h-2 bg-muted/20 rounded-full overflow-hidden">
              <div 
                className="h-full bg-gradient-to-r from-indigo-400 to-purple-500 rounded-full transition-all"
                style={{ width: `${usagePercent}%` }}
              />
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground">
                ${formatNumber(totalActiveLoans)} used
              </span>
              <span className="text-muted-foreground tabular-nums">
                ${formatNumber(creditLimit)} limit
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Collateral Section */}
      <div className="p-5 rounded-2xl bg-card border border-border">
        <h3 className="text-sm font-bold uppercase tracking-wider text-indigo-400 mb-4 flex items-center gap-2">
          <Lock className="w-4 h-4" />
          Secure Collateral
        </h3>
        
        <div className="space-y-4">
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Available Balance</span>
            <span className="font-semibold tabular-nums">${formatNumber(userBalance)}</span>
          </div>
          
          {/* Slider */}
          <div className="space-y-2">
            <input
              type="range"
              min="0"
              max={userBalance}
              value={collateralAmount}
              onChange={(e) => setCollateralAmount(parseFloat(e.target.value) || 0)}
              className="w-full h-2 bg-muted/30 rounded-full appearance-none cursor-pointer accent-indigo-500"
              style={{
                background: `linear-gradient(to right, rgb(99, 102, 241) 0%, rgb(99, 102, 241) ${sliderPercent}%, hsl(var(--muted)/0.3) ${sliderPercent}%, hsl(var(--muted)/0.3) 100%)`
              }}
            />
            <div className="flex justify-between items-center">
              <span className="text-sm font-semibold">Lock: <span className="text-indigo-400 tabular-nums">${formatNumber(collateralAmount)}</span></span>
              <span className="text-sm text-muted-foreground">→ Borrow up to: <span className="font-semibold text-foreground tabular-nums">${formatNumber(maxLoan)}</span></span>
            </div>
          </div>
        </div>
      </div>

      {/* Borrow Form - Only show when collateral is set */}
      {collateralAmount > 0 && (
        <div className="p-5 rounded-2xl bg-card border border-border">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold uppercase tracking-wider text-indigo-400 flex items-center gap-2">
              <Wallet className="w-4 h-4" />
              Borrow Funds
            </h3>
            <span className="text-xs text-muted-foreground">Max ${formatNumber(maxLoan)}</span>
          </div>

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
          </div>

          {/* Duration Selection */}
          <div className="mt-4 space-y-2">
            <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" />
              Repay in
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
            <div className="mt-4 p-4 rounded-xl bg-indigo-500/5 border border-indigo-500/20 space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Loan Amount</span>
                <span className="font-semibold tabular-nums">${formatNumber(numLoanAmount)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Interest ({loanAPR}% APR)</span>
                <span className="font-semibold text-amber-400 tabular-nums">+${formatNumber(interest)}</span>
              </div>
              <div className="h-px bg-indigo-500/20" />
              <div className="flex justify-between">
                <span className="text-sm font-medium">Total Due</span>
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
              Late repayment will result in forfeiting your <span className="font-semibold text-amber-400 tabular-nums">${formatNumber(collateralAmount)}</span> collateral
            </p>
          </div>

          {/* Borrow Button */}
          <Button 
            onClick={onBorrow}
            disabled={isLoading || numLoanAmount <= 0 || numLoanAmount > maxLoan}
            className="w-full h-12 mt-4 bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white font-bold rounded-xl transition-all disabled:opacity-50"
          >
            <CreditCard className="w-4 h-4 mr-2" />
            {isLoading ? "Processing..." : "Get Funds"}
          </Button>
        </div>
      )}

      {/* No Collateral State */}
      {collateralAmount === 0 && (
        <div className="p-8 rounded-2xl bg-muted/10 border border-dashed border-border text-center">
          <div className="w-14 h-14 rounded-full bg-muted/30 mx-auto mb-3 flex items-center justify-center">
            <Lock className="w-6 h-6 text-muted-foreground" />
          </div>
          <p className="text-sm font-medium text-muted-foreground">Set collateral to unlock borrowing</p>
          <p className="text-xs text-muted-foreground mt-1">You can borrow up to 75% of your collateral</p>
        </div>
      )}

      {/* Active Loans */}
      {userLoans.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-indigo-400" />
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
                    <span className="text-muted-foreground">Total Due</span>
                    <span className="font-bold text-amber-400 tabular-nums">${formatNumber(remaining)}</span>
                  </div>
                  
                  <div className={`flex items-center gap-2 mb-3 text-xs ${isUrgent ? 'text-red-400' : 'text-muted-foreground'}`}>
                    <Clock className="w-3.5 h-3.5" />
                    <span className="font-medium tabular-nums">{daysLeft}d {hoursLeft}h remaining</span>
                    {isUrgent && <AlertTriangle className="w-3.5 h-3.5" />}
                  </div>
                  
                  <Button
                    onClick={() => onRepayFull(loan.id)}
                    className="w-full h-10 bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-600 hover:to-emerald-700 font-semibold text-sm"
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
