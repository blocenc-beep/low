import { useState, useEffect, useCallback } from "react";
import { Landmark, Clock, AlertCircle, Loader2, Check, Percent } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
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

interface BankLoanSectionProps {
  userId: string | null;
  balance: number;
  onBalanceUpdate?: () => void;
}

const LOAN_DURATION_OPTIONS = [
  { days: 7, label: "7 Days" },
  { days: 14, label: "14 Days" },
  { days: 30, label: "30 Days" },
];

export const BankLoanSection = ({ userId, balance, onBalanceUpdate }: BankLoanSectionProps) => {
  const [amount, setAmount] = useState("");
  const [selectedDuration, setSelectedDuration] = useState(7);
  const [isBorrowing, setIsBorrowing] = useState(false);
  const [isRepaying, setIsRepaying] = useState(false);
  const [loans, setLoans] = useState<Loan[]>([]);
  const [pool, setPool] = useState<SavingsPool | null>(null);
  const [userTotalDeposits, setUserTotalDeposits] = useState(0);

  // Load user loans and pool info
  const loadData = useCallback(async () => {
    if (!userId) return;

    // Load user's active loans
    const { data: loansData } = await supabase
      .from("loans")
      .select("*")
      .eq("user_id", userId)
      .eq("status", "active")
      .order("created_at", { ascending: false });

    if (loansData) {
      setLoans(loansData as Loan[]);
    }

    // Load pool info
    const { data: poolData } = await supabase
      .from("savings_pool")
      .select("*")
      .limit(1)
      .maybeSingle();

    if (poolData) {
      setPool(poolData as SavingsPool);
    }

    // Load user's total deposits (for eligibility)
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

    // Realtime subscription
    if (!userId) return;

    const channel = supabase
      .channel(`loans-${userId}`)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "loans",
        filter: `user_id=eq.${userId}`,
      }, loadData)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "savings_pool",
      }, loadData)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "savings_deposits",
        filter: `user_id=eq.${userId}`,
      }, loadData)
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, loadData]);

  // Check eligibility - must have deposits to borrow
  const maxBorrowAmount = userTotalDeposits * 0.5; // Can borrow up to 50% of deposits
  const availableLiquidity = pool ? pool.total_deposits - pool.total_loans : 0;
  const isEligible = userTotalDeposits > 0;
  const currentLoansTotal = loans.reduce((sum, l) => sum + l.amount, 0);
  const remainingBorrowLimit = Math.max(0, maxBorrowAmount - currentLoansTotal);

  // Calculate loan details
  const calculateLoanDetails = (loanAmount: number, days: number) => {
    if (!pool) return { dailyInterest: 0, totalRepayment: 0 };
    const annualRate = pool.loan_interest_rate;
    const dailyRate = annualRate / 365;
    const dailyInterest = loanAmount * dailyRate;
    const totalInterest = dailyInterest * days;
    const totalRepayment = loanAmount + totalInterest;
    return { dailyInterest, totalRepayment };
  };

  const loanDetails = amount 
    ? calculateLoanDetails(parseFloat(amount) || 0, selectedDuration)
    : { dailyInterest: 0, totalRepayment: 0 };

  // Handle borrow
  const handleBorrow = async () => {
    if (!userId || !amount || parseFloat(amount) <= 0) {
      toast.error("Please enter a valid amount");
      return;
    }

    const loanAmount = parseFloat(amount);
    
    if (!isEligible) {
      toast.error("You must have active savings to borrow");
      return;
    }

    if (loanAmount > remainingBorrowLimit) {
      toast.error(`Max borrow limit: $${formatNumber(remainingBorrowLimit)}`);
      return;
    }

    if (loanAmount > availableLiquidity) {
      toast.error("Insufficient pool liquidity");
      return;
    }

    setIsBorrowing(true);
    try {
      const repaymentDate = new Date();
      repaymentDate.setDate(repaymentDate.getDate() + selectedDuration);
      
      const { dailyInterest, totalRepayment } = calculateLoanDetails(loanAmount, selectedDuration);

      // Add to user balance
      const { error: balanceError } = await supabase
        .from("profiles")
        .update({ balance: balance + loanAmount })
        .eq("id", userId);

      if (balanceError) throw balanceError;

      // Create loan record
      const { error: loanError } = await supabase
        .from("loans")
        .insert({
          user_id: userId,
          amount: loanAmount,
          interest_rate: pool?.loan_interest_rate || 0.12,
          daily_interest: dailyInterest,
          duration_days: selectedDuration,
          repayment_date: repaymentDate.toISOString(),
          total_repayment: totalRepayment,
        });

      if (loanError) throw loanError;

      // Update pool totals
      if (pool) {
        await supabase
          .from("savings_pool")
          .update({ 
            total_loans: (pool.total_loans || 0) + loanAmount,
            updated_at: new Date().toISOString()
          })
          .eq("id", pool.id as any);
      }

      toast.success(`Borrowed $${formatNumber(loanAmount)}!`);
      setAmount("");
      onBalanceUpdate?.();
      loadData();
    } catch (error: any) {
      toast.error(error.message || "Failed to borrow");
    } finally {
      setIsBorrowing(false);
    }
  };

  // Handle repayment
  const handleRepay = async (loan: Loan) => {
    if (!userId) return;

    // Calculate current repayment amount (with accrued interest)
    const startDate = new Date(loan.created_at).getTime();
    const now = Date.now();
    const daysElapsed = Math.ceil((now - startDate) / (1000 * 60 * 60 * 24));
    const accruedInterest = loan.daily_interest * daysElapsed;
    const repaymentAmount = loan.amount + accruedInterest;

    if (repaymentAmount > balance) {
      toast.error(`Need $${formatNumber(repaymentAmount)} to repay (you have $${formatNumber(balance)})`);
      return;
    }

    setIsRepaying(true);
    try {
      // Deduct from user balance
      const { error: balanceError } = await supabase
        .from("profiles")
        .update({ balance: balance - repaymentAmount })
        .eq("id", userId);

      if (balanceError) throw balanceError;

      // Update loan status
      const { error: loanError } = await supabase
        .from("loans")
        .update({ status: "repaid" })
        .eq("id", loan.id);

      if (loanError) throw loanError;

      // Update pool totals
      if (pool) {
        await supabase
          .from("savings_pool")
          .update({ 
            total_loans: Math.max(0, (pool.total_loans || 0) - loan.amount),
            updated_at: new Date().toISOString()
          })
          .eq("id", pool.id as any);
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

  // Calculate days until repayment
  const getDaysUntilDue = (loan: Loan) => {
    const due = new Date(loan.repayment_date).getTime();
    const now = Date.now();
    const days = Math.ceil((due - now) / (1000 * 60 * 60 * 24));
    return Math.max(0, days);
  };

  // Calculate current owed amount
  const getCurrentOwed = (loan: Loan) => {
    const startDate = new Date(loan.created_at).getTime();
    const now = Date.now();
    const daysElapsed = Math.ceil((now - startDate) / (1000 * 60 * 60 * 24));
    return loan.amount + (loan.daily_interest * daysElapsed);
  };

  const totalOwed = loans.reduce((sum, l) => sum + getCurrentOwed(l), 0);

  return (
    <div className="space-y-4">
      {/* Interest Rates Overview */}
      <div className="grid grid-cols-3 gap-2">
        <div className="bg-emerald-500/10 rounded-lg p-3 border border-emerald-500/20">
          <div className="text-xs text-muted-foreground">Savings APY</div>
          <div className="text-lg font-bold text-emerald-400">{((pool?.saving_interest_rate || 0.05) * 100).toFixed(0)}%</div>
        </div>
        <div className="bg-blue-500/10 rounded-lg p-3 border border-blue-500/20">
          <div className="text-xs text-muted-foreground">Loan APR</div>
          <div className="text-lg font-bold text-blue-400">{((pool?.loan_interest_rate || 0.12) * 100).toFixed(0)}%</div>
        </div>
        <div className="bg-purple-500/10 rounded-lg p-3 border border-purple-500/20">
          <div className="text-xs text-muted-foreground">Platform Margin</div>
          <div className="text-lg font-bold text-purple-400">
            {(((pool?.loan_interest_rate || 0.12) - (pool?.saving_interest_rate || 0.05)) * 100).toFixed(0)}%
          </div>
        </div>
      </div>

      {/* Eligibility Notice */}
      {!isEligible && (
        <Card className="bg-amber-500/10 border-amber-500/30">
          <CardContent className="p-3">
            <div className="flex items-center gap-2 text-amber-400 text-sm">
              <AlertCircle className="w-4 h-4" />
              <span>Deposit savings first to become eligible for loans</span>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Borrow Form Card */}
      <Card className="bg-gradient-to-br from-blue-500/10 to-indigo-600/5 border-blue-500/20">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <Landmark className="w-4 h-4 text-blue-400" />
            Borrow Funds
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {/* Duration Selection */}
          <div className="grid grid-cols-3 gap-2">
            {LOAN_DURATION_OPTIONS.map((option) => (
              <Button
                key={option.days}
                variant={selectedDuration === option.days ? "default" : "outline"}
                size="sm"
                onClick={() => setSelectedDuration(option.days)}
                className={`text-xs ${selectedDuration === option.days ? "bg-blue-500 hover:bg-blue-600" : ""}`}
                disabled={!isEligible}
              >
                {option.label}
              </Button>
            ))}
          </div>

          {/* Amount Input */}
          <div className="space-y-1">
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>Amount</span>
              <span>Limit: ${formatNumber(remainingBorrowLimit)}</span>
            </div>
            <Input
              type="number"
              placeholder="Enter amount..."
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="bg-background/50"
              disabled={!isEligible}
            />
          </div>

          {/* Loan Details Display */}
          <div className="bg-background/50 rounded-lg p-3 space-y-2">
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground">Interest Rate (APR)</span>
              <span className="text-blue-400 font-medium">{((pool?.loan_interest_rate || 0.12) * 100).toFixed(0)}%</span>
            </div>
            <div className="flex justify-between text-sm border-t border-border/30 pt-2">
              <span className="text-muted-foreground flex items-center gap-1">
                <Percent className="w-3 h-3" />
                Daily Interest
              </span>
              <span className="text-blue-400 font-bold">${formatNumber(loanDetails.dailyInterest)}/day</span>
            </div>
            <div className="flex justify-between text-sm border-t border-border/30 pt-2">
              <span className="text-muted-foreground flex items-center gap-1">
                <Clock className="w-3 h-3" />
                Repayment Date
              </span>
              <span className="text-blue-400 font-bold">
                {new Date(Date.now() + selectedDuration * 24 * 60 * 60 * 1000).toLocaleDateString()}
              </span>
            </div>
            <div className="flex justify-between text-sm border-t border-border/30 pt-2">
              <span className="text-muted-foreground">Total Repayment</span>
              <span className="text-blue-400 font-bold">${formatNumber(loanDetails.totalRepayment)}</span>
            </div>
          </div>

          {/* Borrow Button */}
          <Button
            onClick={handleBorrow}
            disabled={!userId || isBorrowing || !amount || parseFloat(amount) <= 0 || !isEligible}
            className="w-full bg-blue-500 hover:bg-blue-600"
          >
            {isBorrowing ? (
              <Loader2 className="w-4 h-4 animate-spin mr-2" />
            ) : (
              <Landmark className="w-4 h-4 mr-2" />
            )}
            Borrow Now
          </Button>
        </CardContent>
      </Card>

      {/* Active Loans */}
      {loans.length > 0 && (
        <Card className="bg-card/50 border-border/50">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center justify-between">
              <span className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-blue-400" />
                Active Loans ({loans.length})
              </span>
              <span className="text-xs text-red-400">
                ${formatNumber(totalOwed)} owed
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {loans.map((loan) => {
              const daysLeft = getDaysUntilDue(loan);
              const currentOwed = getCurrentOwed(loan);
              const isOverdue = daysLeft === 0;

              return (
                <div 
                  key={loan.id} 
                  className={`p-3 rounded-lg border ${isOverdue ? "bg-red-500/10 border-red-500/30" : "bg-background/50 border-border/50"}`}
                >
                  <div className="flex justify-between items-center mb-2">
                    <div>
                      <span className="text-sm font-medium">${formatNumber(loan.amount)}</span>
                      <span className="text-xs text-muted-foreground ml-2">{loan.duration_days}d loan</span>
                    </div>
                    <div className="text-right">
                      <span className="text-xs text-red-400">${formatNumber(currentOwed)} due</span>
                      {isOverdue && (
                        <span className="ml-2 text-xs bg-red-500/20 text-red-400 px-1.5 py-0.5 rounded">
                          <AlertCircle className="w-3 h-3 inline" /> Overdue
                        </span>
                      )}
                    </div>
                  </div>
                  
                  {/* Daily Interest & Repayment Date */}
                  <div className="grid grid-cols-2 gap-2 mb-2 text-xs">
                    <div className="bg-background/30 rounded p-1.5">
                      <span className="text-muted-foreground">Daily Interest:</span>
                      <span className="text-blue-400 ml-1 font-medium">${formatNumber(loan.daily_interest)}</span>
                    </div>
                    <div className="bg-background/30 rounded p-1.5">
                      <span className="text-muted-foreground">Due:</span>
                      <span className={`ml-1 font-medium ${isOverdue ? "text-red-400" : "text-muted-foreground"}`}>
                        {new Date(loan.repayment_date).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                  
                  <div className="flex justify-between items-center text-xs mb-2">
                    <span className={isOverdue ? "text-red-400" : "text-muted-foreground"}>
                      {isOverdue ? "Overdue!" : `${daysLeft} days left`}
                    </span>
                  </div>
                  
                  <Button
                    size="sm"
                    variant={isOverdue ? "destructive" : "outline"}
                    onClick={() => handleRepay(loan)}
                    disabled={isRepaying || currentOwed > balance}
                    className="w-full text-xs h-7"
                  >
                    {isRepaying ? <Loader2 className="w-3 h-3 animate-spin" /> : `Repay $${formatNumber(currentOwed)}`}
                  </Button>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* Pool Stats */}
      <div className="grid grid-cols-2 gap-2">
        <div className="bg-card/50 rounded-lg p-3 border border-border/50">
          <div className="text-xs text-muted-foreground">Available Liquidity</div>
          <div className="text-lg font-bold text-blue-400">${formatNumber(availableLiquidity)}</div>
        </div>
        <div className="bg-card/50 rounded-lg p-3 border border-border/50">
          <div className="text-xs text-muted-foreground">Your Borrow Limit</div>
          <div className="text-lg font-bold">${formatNumber(maxBorrowAmount)}</div>
        </div>
      </div>
    </div>
  );
};
