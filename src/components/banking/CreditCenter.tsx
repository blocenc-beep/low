import { Lock, Clock, AlertTriangle, CreditCard, Calendar, CheckCircle2, Wallet, ArrowRight, Sparkles } from "lucide-react";
import { formatNumber } from "@/lib/formatNumber";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useEffect, useState } from "react";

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

// Circular Credit Score Gauge Component
const CreditScoreGauge = ({ score }: { score: number }) => {
  const [animatedScore, setAnimatedScore] = useState(300);
  
  useEffect(() => {
    const timer = setTimeout(() => setAnimatedScore(score), 100);
    return () => clearTimeout(timer);
  }, [score]);

  const getScoreInfo = (s: number) => {
    if (s >= 750) return { label: "EXCELLENT", color: "#10b981", gradient: "url(#excellentGrad)" };
    if (s >= 670) return { label: "GOOD", color: "#22c55e", gradient: "url(#goodGrad)" };
    if (s >= 580) return { label: "FAIR", color: "#f59e0b", gradient: "url(#fairGrad)" };
    return { label: "POOR", color: "#ef4444", gradient: "url(#poorGrad)" };
  };

  const { label, color } = getScoreInfo(animatedScore);
  
  // Arc calculation (180 degree semi-circle)
  const progress = ((animatedScore - 300) / 550) * 100;
  const angle = (progress / 100) * 180;
  const radians = (angle - 90) * (Math.PI / 180);
  const indicatorX = 100 + 70 * Math.cos(radians);
  const indicatorY = 85 + 70 * Math.sin(radians);

  return (
    <div className="relative flex flex-col items-center">
      <svg viewBox="0 0 200 110" className="w-48 h-24">
        <defs>
          <linearGradient id="gaugeGradient" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#ef4444" />
            <stop offset="35%" stopColor="#f59e0b" />
            <stop offset="65%" stopColor="#22c55e" />
            <stop offset="100%" stopColor="#10b981" />
          </linearGradient>
        </defs>
        
        {/* Background arc */}
        <path 
          d="M 20,85 A 80,80 0 0,1 180,85" 
          fill="none" 
          stroke="hsl(var(--muted)/0.2)" 
          strokeWidth="10"
          strokeLinecap="round"
        />
        
        {/* Colored progress arc */}
        <path 
          d="M 20,85 A 80,80 0 0,1 180,85" 
          fill="none" 
          stroke="url(#gaugeGradient)" 
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={`${progress * 2.51} 251`}
          className="transition-all duration-1000 ease-out"
        />
        
        {/* Indicator dot */}
        <circle 
          cx={indicatorX} 
          cy={indicatorY} 
          r="6" 
          fill={color}
          className="transition-all duration-1000 ease-out drop-shadow-lg"
          style={{ filter: `drop-shadow(0 0 4px ${color})` }}
        />
      </svg>
      
      {/* Score Display */}
      <div className="absolute top-8 flex flex-col items-center">
        <span className="text-3xl font-bold tabular-nums" style={{ color }}>{animatedScore}</span>
        <span className="text-[10px] font-bold tracking-widest mt-0.5" style={{ color }}>{label}</span>
      </div>
    </div>
  );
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
  const usagePercent = creditLimit > 0 ? Math.min(100, (totalActiveLoans / creditLimit) * 100) : 0;

  // Collateral slider values
  const sliderPercent = userBalance > 0 ? (collateralAmount / userBalance) * 100 : 0;

  return (
    <div className="space-y-5 animate-in fade-in slide-in-from-bottom-4 duration-500">
      
      {/* ========== HOLOGRAPHIC CREDIT CARD HEADER ========== */}
      <div className="relative">
        {/* Outer glow effect */}
        <div className="absolute -inset-2 bg-gradient-to-r from-indigo-500/20 via-purple-500/20 to-violet-500/20 rounded-3xl blur-xl opacity-60" />
        
        {/* Main Card Container */}
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-indigo-600 via-purple-600 to-indigo-700 p-5 shadow-2xl">
          
          {/* Holographic Shimmer Overlay */}
          <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/15 to-transparent animate-shimmer" />
          
          {/* Holographic Rainbow Effect */}
          <div className="absolute inset-0 opacity-30 bg-gradient-to-tr from-cyan-400/20 via-transparent to-pink-400/20" />
          
          {/* Card Pattern (subtle dots) */}
          <div className="absolute inset-0 opacity-5" 
               style={{ backgroundImage: 'radial-gradient(circle at 2px 2px, white 1px, transparent 0)', backgroundSize: '20px 20px' }} />
          
          {/* Top Row: Badge & Chip */}
          <div className="relative flex items-start justify-between mb-6">
            {/* Platinum Badge */}
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/10 backdrop-blur-sm border border-white/20">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span className="text-xs font-bold text-white/90 tracking-wide">PLATINUM</span>
            </div>
            
            {/* Credit Card Chip */}
            <div className="w-12 h-9 rounded-md bg-gradient-to-br from-amber-300 via-amber-400 to-amber-500 border border-amber-200/50 shadow-lg overflow-hidden">
              <div className="h-full grid grid-cols-3 gap-[2px] p-1.5">
                {[...Array(6)].map((_, i) => (
                  <div key={i} className="bg-amber-600/40 rounded-sm" />
                ))}
              </div>
            </div>
          </div>
          
          {/* Credit Limit Display */}
          <div className="relative mb-6">
            <p className="text-xs uppercase tracking-widest text-white/60 mb-1">Credit Limit</p>
            <p className="text-4xl font-bold text-white tabular-nums drop-shadow-lg">
              ${formatNumber(creditLimit)}
            </p>
          </div>
          
          {/* Usage Progress Bar */}
          <div className="relative mb-6">
            <div className="h-2.5 bg-white/10 rounded-full overflow-hidden backdrop-blur-sm">
              <div 
                className="h-full bg-gradient-to-r from-cyan-300 via-purple-300 to-pink-300 rounded-full transition-all duration-700"
                style={{ width: `${usagePercent}%` }}
              />
            </div>
            <div className="flex justify-between mt-2 text-xs">
              <span className="text-white/70 tabular-nums">${formatNumber(totalActiveLoans)} used</span>
              <span className="text-white/50 tabular-nums">{usagePercent.toFixed(0)}%</span>
            </div>
          </div>
          
          {/* Credit Score Gauge - Centered */}
          <div className="relative flex justify-center pt-2">
            <div className="absolute inset-x-0 top-0 h-20 bg-gradient-to-t from-transparent to-white/5 rounded-t-full" />
            <CreditScoreGauge score={creditScore} />
          </div>
          
          {/* Card Footer - Brand */}
          <div className="relative flex items-center justify-between mt-4 pt-4 border-t border-white/10">
            <div className="flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-white/50" />
              <span className="text-xs font-bold text-white/50 tracking-widest">NEXUS</span>
            </div>
            <div className="flex gap-1">
              <div className="w-6 h-6 rounded-full bg-red-500/80" />
              <div className="w-6 h-6 rounded-full bg-amber-400/80 -ml-2" />
            </div>
          </div>
        </div>
      </div>

      {/* ========== COLLATERAL FLOW SECTION ========== */}
      <div className="p-5 rounded-2xl bg-card/80 backdrop-blur-sm border border-border shadow-lg">
        <h3 className="text-sm font-bold uppercase tracking-wider text-indigo-400 mb-4 flex items-center gap-2">
          <Lock className="w-4 h-4" />
          Secure Collateral
        </h3>
        
        <div className="space-y-4">
          {/* Available Balance */}
          <div className="flex justify-between items-center text-sm">
            <span className="text-muted-foreground">Available Balance</span>
            <span className="font-bold tabular-nums text-lg">${formatNumber(userBalance)}</span>
          </div>
          
          {/* Premium Slider */}
          <div className="relative py-2">
            <input
              type="range"
              min="0"
              max={userBalance}
              value={collateralAmount}
              onChange={(e) => setCollateralAmount(parseFloat(e.target.value) || 0)}
              className="w-full h-3 rounded-full appearance-none cursor-pointer"
              style={{
                background: `linear-gradient(to right, 
                  rgb(99, 102, 241) 0%, 
                  rgb(139, 92, 246) ${sliderPercent}%, 
                  hsl(var(--muted)/0.2) ${sliderPercent}%, 
                  hsl(var(--muted)/0.2) 100%)`
              }}
            />
          </div>
          
          {/* Lock → Borrow Flow Cards */}
          <div className="grid grid-cols-[1fr_auto_1fr] gap-3 items-center">
            {/* Lock Card */}
            <div className="relative p-4 rounded-xl bg-gradient-to-br from-indigo-500/10 to-purple-500/10 border border-indigo-500/30 backdrop-blur-sm text-center">
              <div className="absolute -top-2 left-3 px-2 py-0.5 bg-indigo-500/20 rounded-full">
                <span className="text-[10px] font-bold text-indigo-400 uppercase">Lock</span>
              </div>
              <Lock className="w-5 h-5 text-indigo-400 mx-auto mb-1" />
              <p className="text-xl font-bold tabular-nums">${formatNumber(collateralAmount)}</p>
            </div>
            
            {/* Arrow */}
            <div className="flex items-center justify-center">
              <div className="p-2 rounded-full bg-muted/30">
                <ArrowRight className="w-4 h-4 text-muted-foreground animate-pulse" />
              </div>
            </div>
            
            {/* Borrow Card */}
            <div className="relative p-4 rounded-xl bg-gradient-to-br from-emerald-500/10 to-green-500/10 border border-emerald-500/30 backdrop-blur-sm text-center">
              <div className="absolute -top-2 left-3 px-2 py-0.5 bg-emerald-500/20 rounded-full">
                <span className="text-[10px] font-bold text-emerald-400 uppercase">Borrow</span>
              </div>
              <Wallet className="w-5 h-5 text-emerald-400 mx-auto mb-1" />
              <p className="text-xl font-bold tabular-nums">${formatNumber(maxLoan)}</p>
            </div>
          </div>
        </div>
      </div>

      {/* ========== BORROW FORM ========== */}
      {collateralAmount > 0 && (
        <div className="p-5 rounded-2xl bg-card/80 backdrop-blur-sm border border-border shadow-lg">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold uppercase tracking-wider text-indigo-400 flex items-center gap-2">
              <Wallet className="w-4 h-4" />
              Get Funds
            </h3>
            <span className="text-xs text-muted-foreground px-2 py-1 rounded-full bg-muted/30">
              Max ${formatNumber(maxLoan)}
            </span>
          </div>

          {/* Amount Input */}
          <div className="relative">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-2xl font-bold text-muted-foreground">$</span>
            <Input
              type="number"
              value={loanAmount}
              onChange={(e) => {
                const val = parseFloat(e.target.value) || 0;
                if (val <= maxLoan) setLoanAmount(e.target.value);
              }}
              placeholder="0.00"
              className="pl-12 pr-20 h-16 text-3xl font-bold bg-background/50 border-2 border-border focus:border-indigo-500 rounded-xl"
            />
            <button 
              onClick={() => setLoanAmount(maxLoan.toString())}
              className="absolute right-4 top-1/2 -translate-y-1/2 px-4 py-2 text-xs font-bold text-indigo-400 bg-indigo-500/15 hover:bg-indigo-500/25 rounded-lg transition-colors border border-indigo-500/30"
            >
              MAX
            </button>
          </div>

          {/* Duration Pills */}
          <div className="mt-5 space-y-2">
            <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" />
              Repayment Period
            </label>
            <div className="flex gap-2">
              {durations.map((d) => (
                <button
                  key={d.days}
                  onClick={() => setSelectedDuration(d.days)}
                  className={`flex-1 py-3 px-4 rounded-xl font-bold text-sm transition-all ${
                    selectedDuration === d.days
                      ? "bg-gradient-to-r from-indigo-500 to-purple-600 text-white shadow-lg shadow-indigo-500/30"
                      : "bg-muted/30 text-muted-foreground hover:bg-muted/50 border border-border"
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>

          {/* Loan Summary Card */}
          {numLoanAmount > 0 && (
            <div className="mt-5 p-4 rounded-xl bg-gradient-to-br from-indigo-500/5 to-purple-500/5 border border-indigo-500/20">
              <div className="space-y-2.5">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Loan Amount</span>
                  <span className="font-semibold tabular-nums">${formatNumber(numLoanAmount)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Interest ({loanAPR}% APR)</span>
                  <span className="font-semibold text-amber-400 tabular-nums">+${formatNumber(interest)}</span>
                </div>
                <div className="h-px bg-border" />
                <div className="flex justify-between items-end">
                  <span className="text-sm font-medium">Total Repayment</span>
                  <div className="text-right">
                    <span className="text-lg font-bold tabular-nums">${formatNumber(totalRepayment)}</span>
                    <p className="text-xs text-muted-foreground">
                      by {repaymentDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Warning */}
          <div className="flex items-start gap-2.5 mt-4 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <p className="text-xs text-muted-foreground leading-relaxed">
              Late repayment will forfeit your <span className="font-semibold text-amber-400 tabular-nums">${formatNumber(collateralAmount)}</span> collateral
            </p>
          </div>

          {/* Borrow Button */}
          <Button 
            onClick={onBorrow}
            disabled={isLoading || numLoanAmount <= 0 || numLoanAmount > maxLoan}
            className="w-full h-14 mt-4 bg-gradient-to-r from-indigo-500 via-purple-500 to-indigo-600 hover:from-indigo-600 hover:via-purple-600 hover:to-indigo-700 text-white font-bold text-base rounded-xl transition-all disabled:opacity-50 shadow-xl shadow-indigo-500/25"
          >
            <CreditCard className="w-5 h-5 mr-2" />
            {isLoading ? "Processing..." : "Get Funds"}
          </Button>
        </div>
      )}

      {/* No Collateral State */}
      {collateralAmount === 0 && (
        <div className="p-8 rounded-2xl bg-gradient-to-br from-muted/10 to-muted/5 border border-dashed border-border text-center">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-indigo-500/20 to-purple-500/20 mx-auto mb-4 flex items-center justify-center">
            <Lock className="w-7 h-7 text-indigo-400" />
          </div>
          <p className="text-sm font-medium">Set collateral to unlock borrowing</p>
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
          
          <div className="space-y-3">
            {userLoans.map((loan) => {
              const dueDate = new Date(loan.repayment_date);
              const now = new Date();
              const msLeft = dueDate.getTime() - now.getTime();
              const daysLeft = Math.max(0, Math.ceil(msLeft / (1000 * 60 * 60 * 24)));
              const hoursLeft = Math.max(0, Math.floor((msLeft % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60)));
              const isUrgent = daysLeft < 3;
              const remaining = loan.total_repayment - (loan.amount_repaid || 0);
              
              // Progress for circular timer
              const totalDays = loan.duration_days || 7;
              const elapsed = totalDays - daysLeft;
              const timerProgress = Math.min(100, (elapsed / totalDays) * 100);

              return (
                <div 
                  key={loan.id} 
                  className={`relative p-4 rounded-2xl border backdrop-blur-sm overflow-hidden ${
                    isUrgent 
                      ? 'bg-gradient-to-br from-red-500/10 to-red-900/5 border-red-500/30' 
                      : 'bg-card/80 border-border'
                  }`}
                >
                  {/* Urgency indicator stripe */}
                  {isUrgent && (
                    <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-red-500 to-amber-500" />
                  )}
                  
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-2">
                        <span className="text-2xl font-bold tabular-nums">${formatNumber(loan.amount)}</span>
                        <div className="px-2 py-0.5 rounded-full bg-muted/30 text-xs text-muted-foreground">
                          <Lock className="w-3 h-3 inline mr-1" />
                          <span className="tabular-nums">${formatNumber(loan.collateral_amount || 0)}</span>
                        </div>
                      </div>
                      
                      <div className="flex items-center justify-between mb-3">
                        <span className="text-sm text-muted-foreground">Total Due</span>
                        <span className="font-bold text-amber-400 tabular-nums">${formatNumber(remaining)}</span>
                      </div>
                      
                      <div className={`flex items-center gap-2 text-xs ${isUrgent ? 'text-red-400' : 'text-muted-foreground'}`}>
                        <Clock className="w-3.5 h-3.5" />
                        <span className="font-medium tabular-nums">{daysLeft}d {hoursLeft}h remaining</span>
                        {isUrgent && <AlertTriangle className="w-3.5 h-3.5 animate-pulse" />}
                      </div>
                    </div>
                    
                    {/* Circular Timer */}
                    <div className="relative w-14 h-14 flex-shrink-0">
                      <svg className="w-full h-full -rotate-90" viewBox="0 0 36 36">
                        <circle
                          cx="18" cy="18" r="16"
                          fill="none"
                          stroke="hsl(var(--muted)/0.2)"
                          strokeWidth="3"
                        />
                        <circle
                          cx="18" cy="18" r="16"
                          fill="none"
                          stroke={isUrgent ? "#ef4444" : "#6366f1"}
                          strokeWidth="3"
                          strokeLinecap="round"
                          strokeDasharray={`${timerProgress} 100`}
                          className="transition-all duration-500"
                        />
                      </svg>
                      <div className="absolute inset-0 flex items-center justify-center">
                        <span className={`text-xs font-bold ${isUrgent ? 'text-red-400' : 'text-indigo-400'}`}>
                          {daysLeft}d
                        </span>
                      </div>
                    </div>
                  </div>
                  
                  <Button
                    onClick={() => onRepayFull(loan.id)}
                    className={`w-full h-11 mt-4 font-semibold text-sm rounded-xl ${
                      isUrgent
                        ? 'bg-gradient-to-r from-red-500 to-amber-500 hover:from-red-600 hover:to-amber-600'
                        : 'bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-600 hover:to-emerald-700'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4 mr-2" />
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
