import { useState, useEffect, useCallback } from "react";
import { 
  ArrowLeft, Landmark, TrendingUp, AlertCircle, Loader2, Percent, 
  Clock, DollarSign, Wallet, Shield, Zap, ChevronDown, ChevronUp,
  CreditCard, BadgeCheck, Info, ArrowUpRight, ArrowDownRight
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { formatNumber } from "@/lib/formatNumber";

interface Loan {
  id: string;
  amount: number;
  interest_rate: number;
  daily_interest: number;
  duration_days: number;
  repayment_date: string;
  total_repayment: number;
  status: string;
  created_at: string;
}

interface SavingsPool {
  id: string;
  total_deposits: number;
  total_loans: number;
  saving_interest_rate: number;
  loan_interest_rate: number;
  min_pool_threshold: number;
}

interface BankPageProps {
  userId: string | null;
  balance: number;
  onBack: () => void;
  onBalanceUpdate?: () => void;
}

const LOAN_DURATION_OPTIONS = [
  { days: 7, label: "7D", multiplier: 1 },
  { days: 14, label: "14D", multiplier: 1.05 },
  { days: 30, label: "30D", multiplier: 1.1 },
];

export const BankPage = ({ userId, balance, onBack, onBalanceUpdate }: BankPageProps) => {
  const [loanAmount, setLoanAmount] = useState("");
  const [selectedLoanDuration, setSelectedLoanDuration] = useState(7);
  const [isBorrowing, setIsBorrowing] = useState(false);
  const [isRepaying, setIsRepaying] = useState(false);
  const [loans, setLoans] = useState<Loan[]>([]);
  const [pool, setPool] = useState<SavingsPool | null>(null);
  const [userTotalDeposits, setUserTotalDeposits] = useState(0);
  const [showActiveLoans, setShowActiveLoans] = useState(true);

  // Load all data
  const loadData = useCallback(async () => {
    const { data: poolData } = await supabase
      .from("savings_pool")
      .select("*")
      .limit(1)
      .maybeSingle();

    if (poolData) {
      setPool(poolData as SavingsPool);
    }

    if (!userId) return;

    const { data: loansData } = await supabase
      .from("loans")
      .select("*")
      .eq("user_id", userId)
      .eq("status", "active")
      .order("created_at", { ascending: false });

    if (loansData) {
      setLoans(loansData as Loan[]);
    }

    const { data: depositsData } = await supabase
      .from("savings_deposits")
      .select("amount")
      .eq("user_id", userId)
      .eq("status", "active");

    if (depositsData) {
      const total = depositsData.reduce((sum, d) => sum + (d.amount || 0), 0);
      setUserTotalDeposits(total);
    }
  }, [userId]);

  useEffect(() => {
    loadData();

    const channel = supabase
      .channel(`bank-page-${userId || 'anonymous'}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "savings_pool" }, loadData)
      .on("postgres_changes", { event: "*", schema: "public", table: "loans", filter: userId ? `user_id=eq.${userId}` : undefined }, loadData)
      .on("postgres_changes", { event: "*", schema: "public", table: "savings_deposits", filter: userId ? `user_id=eq.${userId}` : undefined }, loadData)
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, loadData]);

  // Pool metrics with 80% reserve logic
  const totalPoolDeposits = pool?.total_deposits || 0;
  const totalPoolLoans = pool?.total_loans || 0;
  const bankBalance = totalPoolDeposits - totalPoolLoans;
  const loanCapacity = totalPoolDeposits * 0.80; // Only 80% of deposits available for loans
  const availableForLoans = Math.max(0, loanCapacity - totalPoolLoans);
  const reserveAmount = totalPoolDeposits * 0.20; // 20% reserve
  const utilizationRate = loanCapacity > 0 ? (totalPoolLoans / loanCapacity) * 100 : 0;
  const isPoolEmpty = availableForLoans <= 0;

  // User eligibility - based on pool liquidity
  const maxBorrowAmount = Math.min(userTotalDeposits * 0.5, availableForLoans);
  const currentLoansTotal = loans.reduce((sum, l) => sum + l.amount, 0);
  const remainingBorrowLimit = Math.max(0, maxBorrowAmount - currentLoansTotal);
  const isEligible = userTotalDeposits > 0;

  // Interest rates
  const loanRate = pool?.loan_interest_rate || 0.12;
  const savingsRate = pool?.saving_interest_rate || 0.05;
  const platformSpread = loanRate - savingsRate; // 7% profit margin

  // Calculate loan details
  const calculateLoanDetails = (amount: number, days: number) => {
    const dailyRate = loanRate / 365;
    const dailyInterest = amount * dailyRate;
    const totalInterest = dailyInterest * days;
    const totalRepayment = amount + totalInterest;
    return { dailyInterest, totalRepayment, totalInterest };
  };

  const loanDetails = loanAmount
    ? calculateLoanDetails(parseFloat(loanAmount) || 0, selectedLoanDuration)
    : { dailyInterest: 0, totalRepayment: 0, totalInterest: 0 };

  // Handle borrow
  const handleBorrow = async () => {
    if (!userId || !loanAmount || parseFloat(loanAmount) <= 0) {
      toast.error("Please enter a valid amount");
      return;
    }

    const amount = parseFloat(loanAmount);

    if (!isEligible) {
      toast.error("You must have active savings to borrow");
      return;
    }

    if (amount > remainingBorrowLimit) {
      toast.error(`Max borrow limit: $${formatNumber(remainingBorrowLimit)}`);
      return;
    }

    if (isPoolEmpty) {
      toast.error("Loan pool is empty");
      return;
    }

    setIsBorrowing(true);
    try {
      const repaymentDate = new Date();
      repaymentDate.setDate(repaymentDate.getDate() + selectedLoanDuration);

      const { dailyInterest, totalRepayment } = calculateLoanDetails(amount, selectedLoanDuration);

      await supabase.from("profiles").update({ balance: balance + amount }).eq("id", userId);

      await supabase.from("loans").insert({
        user_id: userId,
        amount: amount,
        interest_rate: loanRate,
        daily_interest: dailyInterest,
        duration_days: selectedLoanDuration,
        repayment_date: repaymentDate.toISOString(),
        total_repayment: totalRepayment,
      });

      if (pool) {
        await supabase.from("savings_pool").update({
          total_loans: totalPoolLoans + amount,
          updated_at: new Date().toISOString()
        }).eq("id", pool.id as any);
      }

      toast.success(`Successfully borrowed $${formatNumber(amount)}!`);
      setLoanAmount("");
      onBalanceUpdate?.();
      loadData();
    } catch (error: any) {
      toast.error(error.message || "Failed to borrow");
    } finally {
      setIsBorrowing(false);
    }
  };

  // Handle repay
  const handleRepay = async (loan: Loan) => {
    const startDate = new Date(loan.created_at).getTime();
    const daysElapsed = Math.ceil((Date.now() - startDate) / (1000 * 60 * 60 * 24));
    const repaymentAmount = loan.amount + (loan.daily_interest * daysElapsed);

    if (repaymentAmount > balance) {
      toast.error(`Need $${formatNumber(repaymentAmount)} to repay`);
      return;
    }

    setIsRepaying(true);
    try {
      await supabase.from("profiles").update({ balance: balance - repaymentAmount }).eq("id", userId);
      await supabase.from("loans").update({ status: "repaid" }).eq("id", loan.id);

      if (pool) {
        await supabase.from("savings_pool").update({
          total_loans: Math.max(0, totalPoolLoans - loan.amount),
          updated_at: new Date().toISOString()
        }).eq("id", pool.id as any);
      }

      toast.success(`Repaid $${formatNumber(repaymentAmount)}!`);
      onBalanceUpdate?.();
      loadData();
    } catch (error: any) {
      toast.error(error.message || "Failed to repay");
    } finally {
      setIsRepaying(false);
    }
  };

  // Helpers
  const getDaysRemaining = (endDate: string) => {
    const end = new Date(endDate).getTime();
    return Math.max(0, Math.ceil((end - Date.now()) / (1000 * 60 * 60 * 24)));
  };

  const getCurrentOwed = (loan: Loan) => {
    const startDate = new Date(loan.created_at).getTime();
    const daysElapsed = Math.ceil((Date.now() - startDate) / (1000 * 60 * 60 * 24));
    return loan.amount + (loan.daily_interest * daysElapsed);
  };

  const totalOwed = loans.reduce((sum, l) => sum + getCurrentOwed(l), 0);

  // Quick amount buttons
  const quickAmounts = [25, 50, 100, 250];

  return (
    <div className="flex flex-col h-full bg-gradient-to-b from-background via-background to-blue-950/20">
      {/* Premium Header */}
      <div className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-r from-blue-600/20 via-indigo-600/10 to-purple-600/20" />
        <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500/10 rounded-full blur-3xl" />
        <div className="absolute bottom-0 left-0 w-24 h-24 bg-indigo-500/10 rounded-full blur-2xl" />
        
        <div className="relative flex items-center gap-3 p-4 pb-5">
          <Button 
            variant="ghost" 
            size="icon" 
            onClick={onBack}
            className="rounded-full bg-white/5 backdrop-blur-sm hover:bg-white/10"
          >
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <div className="flex-1">
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-lg bg-gradient-to-br from-blue-500 to-indigo-600">
                <Landmark className="w-4 h-4 text-white" />
              </div>
              <h1 className="text-xl font-bold tracking-tight">Bank</h1>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">Instant loans backed by your savings</p>
          </div>
          <div className="text-right bg-white/5 backdrop-blur-sm rounded-xl px-3 py-2">
            <div className="text-[10px] text-muted-foreground uppercase tracking-wider">Balance</div>
            <div className="text-base font-bold tabular-nums">${formatNumber(balance)}</div>
          </div>
        </div>
      </div>

      <ScrollArea className="flex-1">
        <div className="p-4 space-y-4 pb-8">
          
          {/* Pool Status Card */}
          <Card className="border-0 bg-gradient-to-br from-slate-800/50 to-slate-900/50 backdrop-blur-xl shadow-2xl shadow-black/20 overflow-hidden">
            <CardContent className="p-0">
              {/* Pool Header */}
              <div className="p-4 border-b border-white/5">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Liquidity Pool</span>
                    <span className="px-1.5 py-0.5 rounded text-[9px] bg-emerald-500/20 text-emerald-400 font-medium">
                      Funded by Savings
                    </span>
                  </div>
                  <div className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                    utilizationRate > 80 ? "bg-red-500/20 text-red-400" : 
                    utilizationRate > 60 ? "bg-amber-500/20 text-amber-400" : "bg-emerald-500/20 text-emerald-400"
                  }`}>
                    {utilizationRate.toFixed(0)}% Utilized
                  </div>
                </div>
                
                {/* Progress Bar with Reserve Indicator */}
                <div className="relative h-3 bg-slate-700/50 rounded-full overflow-hidden">
                  {/* Reserve zone (last 20%) */}
                  <div className="absolute right-0 top-0 bottom-0 w-[20%] bg-amber-500/20 border-l border-dashed border-amber-500/50" />
                  <div 
                    className={`absolute inset-y-0 left-0 rounded-full transition-all duration-500 ${
                      utilizationRate > 80 ? "bg-gradient-to-r from-red-500 via-red-400 to-amber-500" :
                      utilizationRate > 60 ? "bg-gradient-to-r from-blue-500 via-indigo-500 to-amber-500" :
                      "bg-gradient-to-r from-blue-500 via-indigo-500 to-purple-500"
                    }`}
                    style={{ width: `${Math.min(utilizationRate, 100)}%` }}
                  />
                  <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent" />
                </div>
                
                <div className="flex justify-between mt-2 text-[11px]">
                  <span className="text-muted-foreground">
                    <span className="text-blue-400 font-semibold">${formatNumber(totalPoolLoans)}</span> borrowed
                  </span>
                  <span className="text-muted-foreground">
                    <span className="text-emerald-400 font-semibold">${formatNumber(availableForLoans)}</span> available
                  </span>
                </div>

                {/* Reserve Info */}
                <div className="flex items-center justify-between mt-2 pt-2 border-t border-white/5">
                  <div className="flex items-center gap-1.5">
                    <Shield className="w-3 h-3 text-amber-400" />
                    <span className="text-[10px] text-muted-foreground">20% Reserve: <span className="text-amber-400 font-medium">${formatNumber(reserveAmount)}</span></span>
                  </div>
                  <div className="text-[10px] text-muted-foreground">
                    Lendable: <span className="text-blue-400 font-medium">${formatNumber(loanCapacity)}</span>
                  </div>
                </div>
              </div>
              
              {/* Stats Grid */}
              <div className="grid grid-cols-4 divide-x divide-white/5">
                <div className="p-3 text-center">
                  <div className="text-[9px] text-muted-foreground uppercase tracking-wider mb-1">Pool</div>
                  <div className="text-sm font-bold text-white tabular-nums">${formatNumber(totalPoolDeposits)}</div>
                </div>
                <div className="p-3 text-center">
                  <div className="text-[9px] text-muted-foreground uppercase tracking-wider mb-1">Loan APR</div>
                  <div className="text-sm font-bold text-blue-400 tabular-nums">{(loanRate * 100).toFixed(0)}%</div>
                </div>
                <div className="p-3 text-center">
                  <div className="text-[9px] text-muted-foreground uppercase tracking-wider mb-1">Save APY</div>
                  <div className="text-sm font-bold text-emerald-400 tabular-nums">{(savingsRate * 100).toFixed(0)}%</div>
                </div>
                <div className="p-3 text-center">
                  <div className="text-[9px] text-muted-foreground uppercase tracking-wider mb-1">Your Limit</div>
                  <div className="text-sm font-bold text-purple-400 tabular-nums">${formatNumber(remainingBorrowLimit)}</div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Eligibility Notice */}
          {!isEligible && (
            <Card className="border-amber-500/30 bg-gradient-to-r from-amber-500/10 to-orange-500/5">
              <CardContent className="p-3 flex items-center gap-3">
                <div className="p-2 rounded-full bg-amber-500/20">
                  <Info className="w-4 h-4 text-amber-400" />
                </div>
                <div className="flex-1">
                  <div className="text-sm font-medium text-amber-400">Deposit Required</div>
                  <div className="text-xs text-muted-foreground">Add savings first to unlock borrowing</div>
                </div>
                <Button size="sm" variant="outline" className="border-amber-500/30 text-amber-400 hover:bg-amber-500/10">
                  Save Now
                </Button>
              </CardContent>
            </Card>
          )}

          {/* Pool Empty Notice */}
          {isPoolEmpty && isEligible && (
            <Card className="border-red-500/30 bg-gradient-to-r from-red-500/10 to-rose-500/5">
              <CardContent className="p-3 flex items-center gap-3">
                <div className="p-2 rounded-full bg-red-500/20">
                  <AlertCircle className="w-4 h-4 text-red-400" />
                </div>
                <div className="flex-1">
                  <div className="text-sm font-medium text-red-400">Pool Empty</div>
                  <div className="text-xs text-muted-foreground">No funds available for lending</div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Borrow Form */}
          <Card className={`border-0 bg-gradient-to-br from-blue-900/30 via-indigo-900/20 to-purple-900/30 backdrop-blur-xl shadow-xl overflow-hidden ${(!isEligible || isPoolEmpty) ? "opacity-50 pointer-events-none" : ""}`}>
            <CardContent className="p-4 space-y-4">
              {/* Header */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-xl bg-gradient-to-br from-blue-500/20 to-indigo-500/20">
                    <Zap className="w-5 h-5 text-blue-400" />
                  </div>
                  <div>
                    <div className="font-semibold">Instant Loan</div>
                    <div className="text-[10px] text-muted-foreground">Borrow against your savings</div>
                  </div>
                </div>
                <div className="flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-500/10">
                  <BadgeCheck className="w-3 h-3 text-emerald-400" />
                  <span className="text-[10px] text-emerald-400 font-medium">Instant</span>
                </div>
              </div>

              {/* Duration Selection */}
              <div>
                <div className="text-xs text-muted-foreground mb-2">Loan Duration</div>
                <div className="grid grid-cols-3 gap-2">
                  {LOAN_DURATION_OPTIONS.map((option) => (
                    <button
                      key={option.days}
                      onClick={() => setSelectedLoanDuration(option.days)}
                      className={`relative p-3 rounded-xl text-center transition-all duration-200 ${
                        selectedLoanDuration === option.days
                          ? "bg-gradient-to-br from-blue-500/30 to-indigo-500/30 border border-blue-500/50 shadow-lg shadow-blue-500/20"
                          : "bg-white/5 border border-white/10 hover:bg-white/10"
                      }`}
                    >
                      <div className={`text-lg font-bold ${selectedLoanDuration === option.days ? "text-blue-400" : ""}`}>
                        {option.label}
                      </div>
                      {option.multiplier > 1 && (
                        <div className="text-[9px] text-muted-foreground">+{((option.multiplier - 1) * 100).toFixed(0)}% APR</div>
                      )}
                      {selectedLoanDuration === option.days && (
                        <div className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-blue-500 flex items-center justify-center">
                          <BadgeCheck className="w-2 h-2 text-white" />
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              </div>

              {/* Amount Input */}
              <div>
                <div className="flex justify-between text-xs mb-2">
                  <span className="text-muted-foreground">Borrow Amount</span>
                  <span className="text-muted-foreground">Max: <span className="text-blue-400 font-medium">${formatNumber(remainingBorrowLimit)}</span></span>
                </div>
                <div className="relative">
                  <div className="absolute left-4 top-1/2 -translate-y-1/2 text-2xl font-bold text-muted-foreground">$</div>
                  <Input
                    type="number"
                    placeholder="0.00"
                    value={loanAmount}
                    onChange={(e) => setLoanAmount(e.target.value)}
                    className="pl-10 pr-4 h-14 text-2xl font-bold bg-white/5 border-white/10 rounded-xl focus:border-blue-500/50 focus:ring-blue-500/20 tabular-nums"
                  />
                </div>
                
                {/* Quick Amount Buttons */}
                <div className="flex gap-2 mt-2">
                  {quickAmounts.map((amt) => (
                    <button
                      key={amt}
                      onClick={() => setLoanAmount(Math.min(amt, remainingBorrowLimit).toString())}
                      className="flex-1 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-medium transition-colors"
                    >
                      ${amt}
                    </button>
                  ))}
                  <button
                    onClick={() => setLoanAmount(remainingBorrowLimit.toString())}
                    className="flex-1 py-1.5 rounded-lg bg-blue-500/20 hover:bg-blue-500/30 text-xs font-medium text-blue-400 transition-colors"
                  >
                    MAX
                  </button>
                </div>
              </div>

              {/* Loan Summary */}
              {parseFloat(loanAmount) > 0 && (
                <div className="bg-white/5 rounded-xl p-3 space-y-2.5 border border-white/5">
                  <div className="flex justify-between items-center">
                    <span className="text-xs text-muted-foreground flex items-center gap-1.5">
                      <Percent className="w-3 h-3" /> Daily Interest
                    </span>
                    <span className="text-sm font-semibold text-blue-400 tabular-nums">
                      ${formatNumber(loanDetails.dailyInterest)}/day
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-xs text-muted-foreground flex items-center gap-1.5">
                      <Clock className="w-3 h-3" /> Repay By
                    </span>
                    <span className="text-sm font-semibold tabular-nums">
                      {new Date(Date.now() + selectedLoanDuration * 24 * 60 * 60 * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                    </span>
                  </div>
                  <div className="flex justify-between items-center pt-2 border-t border-white/10">
                    <span className="text-xs text-muted-foreground flex items-center gap-1.5">
                      <DollarSign className="w-3 h-3" /> Total Repayment
                    </span>
                    <span className="text-base font-bold text-white tabular-nums">
                      ${formatNumber(loanDetails.totalRepayment)}
                    </span>
                  </div>
                </div>
              )}

              {/* Borrow Button */}
              <Button
                onClick={handleBorrow}
                disabled={!userId || isBorrowing || !loanAmount || parseFloat(loanAmount) <= 0 || !isEligible || isPoolEmpty}
                className="w-full h-12 bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 hover:from-blue-500 hover:via-indigo-500 hover:to-purple-500 border-0 rounded-xl font-semibold text-base shadow-lg shadow-blue-500/25 transition-all duration-200"
              >
                {isBorrowing ? (
                  <Loader2 className="w-5 h-5 animate-spin mr-2" />
                ) : (
                  <Zap className="w-5 h-5 mr-2" />
                )}
                {isBorrowing ? "Processing..." : `Borrow $${formatNumber(parseFloat(loanAmount) || 0)}`}
              </Button>

              {/* Security Note */}
              <div className="flex items-center justify-center gap-2 text-[10px] text-muted-foreground">
                <Shield className="w-3 h-3" />
                <span>Secured by your savings • Instant approval</span>
              </div>
            </CardContent>
          </Card>

          {/* Active Loans Section */}
          {loans.length > 0 && (
            <Card className="border-0 bg-gradient-to-br from-slate-800/40 to-slate-900/40 backdrop-blur-xl overflow-hidden">
              <button
                onClick={() => setShowActiveLoans(!showActiveLoans)}
                className="w-full p-4 flex items-center justify-between hover:bg-white/5 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-xl bg-red-500/20">
                    <CreditCard className="w-4 h-4 text-red-400" />
                  </div>
                  <div className="text-left">
                    <div className="font-semibold flex items-center gap-2">
                      Active Loans
                      <span className="px-1.5 py-0.5 rounded-full bg-red-500/20 text-[10px] text-red-400 font-bold">
                        {loans.length}
                      </span>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Total owed: <span className="text-red-400 font-semibold">${formatNumber(totalOwed)}</span>
                    </div>
                  </div>
                </div>
                {showActiveLoans ? (
                  <ChevronUp className="w-5 h-5 text-muted-foreground" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-muted-foreground" />
                )}
              </button>

              {showActiveLoans && (
                <div className="px-4 pb-4 space-y-3">
                  {loans.map((loan) => {
                    const daysLeft = getDaysRemaining(loan.repayment_date);
                    const currentOwed = getCurrentOwed(loan);
                    const isOverdue = daysLeft === 0;
                    const progress = ((loan.duration_days - daysLeft) / loan.duration_days) * 100;

                    return (
                      <div
                        key={loan.id}
                        className={`p-3 rounded-xl border transition-all ${
                          isOverdue 
                            ? "bg-red-500/10 border-red-500/30" 
                            : "bg-white/5 border-white/10"
                        }`}
                      >
                        <div className="flex justify-between items-start mb-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold tabular-nums">${formatNumber(loan.amount)}</span>
                              <span className="px-1.5 py-0.5 rounded text-[10px] bg-blue-500/20 text-blue-400">
                                {loan.duration_days}D
                              </span>
                            </div>
                            <div className="text-[10px] text-muted-foreground mt-0.5">
                              ${formatNumber(loan.daily_interest)}/day interest
                            </div>
                          </div>
                          <div className="text-right">
                            <div className={`font-bold tabular-nums ${isOverdue ? "text-red-400" : "text-amber-400"}`}>
                              ${formatNumber(currentOwed)}
                            </div>
                            <div className={`text-[10px] ${isOverdue ? "text-red-400" : "text-muted-foreground"}`}>
                              {isOverdue ? "⚠️ Overdue" : `${daysLeft}d left`}
                            </div>
                          </div>
                        </div>

                        <Progress value={progress} className="h-1.5 mb-3" />

                        <Button
                          size="sm"
                          onClick={() => handleRepay(loan)}
                          disabled={isRepaying || currentOwed > balance}
                          className={`w-full h-9 rounded-lg font-medium ${
                            isOverdue
                              ? "bg-red-500 hover:bg-red-600"
                              : "bg-gradient-to-r from-emerald-500 to-green-500 hover:from-emerald-600 hover:to-green-600"
                          }`}
                        >
                          {isRepaying ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <>
                              <ArrowUpRight className="w-4 h-4 mr-1" />
                              Repay ${formatNumber(currentOwed)}
                            </>
                          )}
                        </Button>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          )}

          {/* Features Grid */}
          <div className="grid grid-cols-3 gap-2">
            <div className="bg-white/5 rounded-xl p-3 text-center">
              <Zap className="w-5 h-5 mx-auto text-yellow-400 mb-1" />
              <div className="text-[10px] font-medium">Instant</div>
              <div className="text-[9px] text-muted-foreground">Approval</div>
            </div>
            <div className="bg-white/5 rounded-xl p-3 text-center">
              <Shield className="w-5 h-5 mx-auto text-blue-400 mb-1" />
              <div className="text-[10px] font-medium">Secured</div>
              <div className="text-[9px] text-muted-foreground">By Savings</div>
            </div>
            <div className="bg-white/5 rounded-xl p-3 text-center">
              <Percent className="w-5 h-5 mx-auto text-emerald-400 mb-1" />
              <div className="text-[10px] font-medium">{(loanRate * 100).toFixed(0)}%</div>
              <div className="text-[9px] text-muted-foreground">APR Only</div>
            </div>
          </div>
        </div>
      </ScrollArea>
    </div>
  );
};
