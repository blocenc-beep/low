import { Building2, Lock, Clock, AlertTriangle, CreditCard, Calendar, Banknote, Info, CheckCircle2 } from "lucide-react";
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
  { days: 7, label: "৭ দিন" },
  { days: 30, label: "৩০ দিন" },
  { days: 90, label: "৯০ দিন" },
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

  const totalActiveLoans = userLoans.reduce((sum, l) => sum + l.amount, 0);
  const totalCollateralLocked = userLoans.reduce((sum, l) => sum + (l.collateral_amount || 0), 0);

  return (
    <div className="space-y-5 animate-in fade-in slide-in-from-right-4 duration-300">
      {/* Credit Score - Compact */}
      <div className="p-4 rounded-2xl bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-900/50 border border-indigo-500/20">
        <div className="flex items-center gap-2 mb-3">
          <CreditCard className="w-4 h-4 text-indigo-400" />
          <span className="text-sm font-semibold text-foreground">🏦 আপনার ক্রেডিট স্কোর</span>
        </div>
        <CreditScoreMeter score={creditScore} />
      </div>

      {/* STEP 1: Collateral */}
      <div className="p-5 rounded-2xl bg-gradient-to-br from-slate-900/80 to-slate-800/50 border border-indigo-500/20">
        <div className="flex items-center gap-2 mb-4">
          <div className="w-7 h-7 rounded-full bg-indigo-500/30 flex items-center justify-center text-xs font-bold text-indigo-300">১</div>
          <div>
            <h3 className="font-bold text-foreground">🔐 জামানত দিন</h3>
            <p className="text-xs text-muted-foreground">ধার নিতে আগে কিছু রাখতে হবে</p>
          </div>
        </div>
        
        <CollateralSlider
          maxBalance={userBalance}
          collateralAmount={collateralAmount}
          setCollateralAmount={setCollateralAmount}
          ltvRatio={LTV_RATIO}
        />
      </div>

      {/* STEP 2: Borrow Form - Only show if collateral set */}
      {collateralAmount > 0 && (
        <div className="p-5 rounded-2xl bg-gradient-to-br from-slate-900/80 to-indigo-900/30 border border-indigo-500/20">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-7 h-7 rounded-full bg-indigo-500/30 flex items-center justify-center text-xs font-bold text-indigo-300">২</div>
            <div>
              <h3 className="font-bold text-foreground">💵 কত ধার নেবেন?</h3>
              <p className="text-xs text-muted-foreground">সর্বোচ্চ ${formatNumber(maxLoan)} নিতে পারবেন</p>
            </div>
          </div>

          {/* Amount Input */}
          <div className="space-y-2 mb-4">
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
                className="pl-10 pr-24 h-14 text-2xl font-bold bg-background/40 border-indigo-500/30 focus:border-indigo-500 rounded-xl"
              />
              <button 
                onClick={() => setLoanAmount(maxLoan.toString())}
                className="absolute right-3 top-1/2 -translate-y-1/2 px-3 py-1 text-xs font-bold text-indigo-400 bg-indigo-500/20 hover:bg-indigo-500/30 rounded-lg transition-colors"
              >
                MAX
              </button>
            </div>
          </div>

          {/* Duration Selection with Bangla */}
          <div className="space-y-2 mb-4">
            <label className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <Calendar className="w-4 h-4" />
              কবে ফেরত দেবেন?
            </label>
            <div className="grid grid-cols-3 gap-3">
              {durations.map((d) => (
                <button
                  key={d.days}
                  onClick={() => setSelectedDuration(d.days)}
                  className={`p-3 rounded-xl border-2 transition-all ${
                    selectedDuration === d.days
                      ? "bg-indigo-500/20 border-indigo-500"
                      : "bg-card/30 border-border hover:border-indigo-500/50"
                  }`}
                >
                  <p className="font-bold">{d.label}</p>
                </button>
              ))}
            </div>
          </div>

          {/* Loan Summary - Bangla Labels */}
          <div className="p-4 rounded-xl bg-slate-800/50 border border-slate-700/50 space-y-3 mb-4">
            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">ধার</span>
              <span className="font-semibold">${formatNumber(numLoanAmount)}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">সুদ ({loanAPR}%/year)</span>
              <span className="font-semibold text-amber-400">+${formatNumber(interest)}</span>
            </div>
            <div className="h-px bg-border/50" />
            <div className="flex justify-between items-center">
              <span className="font-medium">মোট ফেরত দিতে হবে</span>
              <span className="text-xl font-bold">${formatNumber(totalRepayment)}</span>
            </div>
            <div className="flex justify-between items-center text-sm">
              <span className="text-muted-foreground">শেষ তারিখ</span>
              <span className="font-medium">{repaymentDate.toLocaleDateString('bn-BD', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
            </div>
          </div>

          {/* Warning - Clearer */}
          <div className="flex items-start gap-2 p-3 rounded-lg bg-red-500/10 border border-red-500/30 mb-4">
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <p className="text-xs text-muted-foreground">
              <span className="text-red-400 font-semibold">⚠️ সতর্কতা:</span> সময়মতো না দিলে আপনার ${formatNumber(collateralAmount)} জামানত কেটে নেওয়া হবে!
            </p>
          </div>

          {/* Borrow Button */}
          <Button 
            onClick={onBorrow}
            disabled={isLoading || numLoanAmount <= 0 || numLoanAmount > maxLoan}
            className="w-full h-14 bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white font-bold text-lg rounded-xl shadow-lg shadow-indigo-500/30 transition-all hover:shadow-indigo-500/40 hover:scale-[1.02] disabled:opacity-50 disabled:hover:scale-100"
          >
            {isLoading ? "প্রক্রিয়াকরণ..." : "🔵 ধার নিন"}
          </Button>
        </div>
      )}

      {/* No Collateral Message */}
      {collateralAmount === 0 && (
        <div className="p-5 rounded-2xl bg-slate-800/30 border border-dashed border-slate-600 text-center">
          <Lock className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
          <h4 className="font-semibold text-foreground mb-1">জামানত দিন ধার নিতে</h4>
          <p className="text-sm text-muted-foreground">উপরের স্লাইডার ব্যবহার করে জামানত সেট করুন</p>
        </div>
      )}

      {/* Active Loans - Simplified */}
      {userLoans.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-indigo-400" />
            <h3 className="font-bold text-foreground">📋 চলমান ঋণ ({userLoans.length}টি)</h3>
          </div>
          
          <div className="space-y-3">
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
                  {/* Loan Info */}
                  <div className="space-y-2 mb-4">
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground text-sm">ধার নিয়েছেন</span>
                      <span className="font-bold text-lg">${formatNumber(loan.amount)}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground text-sm flex items-center gap-1">
                        <Lock className="w-3 h-3" /> জামানত লক 🔒
                      </span>
                      <span className="font-medium">${formatNumber(loan.collateral_amount || 0)}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground text-sm">ফেরত দিতে হবে</span>
                      <span className="font-bold text-amber-400">${formatNumber(remaining)}</span>
                    </div>
                  </div>
                  
                  {/* Time Left */}
                  <div className={`flex items-center gap-2 mb-4 text-sm ${isUrgent ? 'text-red-400' : 'text-muted-foreground'}`}>
                    <Clock className="w-4 h-4" />
                    <span className="font-medium">⏱️ বাকি সময়: {daysLeft} দিন {hoursLeft} ঘণ্টা</span>
                    {isUrgent && <AlertTriangle className="w-4 h-4 text-red-400" />}
                  </div>
                  
                  {/* Single Full Repay Button - NO partial */}
                  <Button
                    onClick={() => onRepayFull(loan.id)}
                    className="w-full h-12 bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-600 hover:to-emerald-700 font-bold"
                  >
                    <CheckCircle2 className="w-4 h-4 mr-2" />
                    💚 সব ফেরত দিন ${formatNumber(remaining)}
                  </Button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Stats Summary */}
      {(totalActiveLoans > 0 || totalCollateralLocked > 0) && (
        <div className="p-4 rounded-xl bg-slate-800/30 border border-slate-700/50">
          <div className="grid grid-cols-2 gap-4 text-center">
            <div>
              <p className="text-xs text-muted-foreground mb-1">মোট ধার</p>
              <p className="text-lg font-bold text-indigo-400">${formatNumber(totalActiveLoans)}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground mb-1">জামানত লক</p>
              <p className="text-lg font-bold text-amber-400">${formatNumber(totalCollateralLocked)}</p>
            </div>
          </div>
        </div>
      )}

      {/* Help Text */}
      <div className="flex items-start gap-2 p-3 rounded-xl bg-muted/30 border border-border">
        <Info className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
        <p className="text-xs text-muted-foreground leading-relaxed">
          <span className="font-semibold text-foreground">ℹ️ কীভাবে কাজ করে:</span> জামানত রাখুন → 
          জামানতের ৭৫% পর্যন্ত ধার নিন → সময়মতো ফেরত দিন → জামানত ফেরত পান
        </p>
      </div>
    </div>
  );
};