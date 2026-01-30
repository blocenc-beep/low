import { useState, useEffect, useCallback } from "react";
import { ArrowLeft, Landmark, PiggyBank, TrendingUp, AlertCircle, Loader2, Percent, Clock, DollarSign, Activity, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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

interface SavingsDeposit {
  id: string;
  amount: number;
  duration_days: number;
  interest_rate: number;
  expected_profit: number;
  start_date: string;
  end_date: string;
  status: string;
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
  { days: 7, label: "7 Days" },
  { days: 14, label: "14 Days" },
  { days: 30, label: "30 Days" },
];

const SAVINGS_DURATION_OPTIONS = [
  { days: 7, label: "7 Days", bonus: 0 },
  { days: 30, label: "30 Days", bonus: 0.01 },
  { days: 90, label: "90 Days", bonus: 0.02 },
];

export const BankPage = ({ userId, balance, onBack, onBalanceUpdate }: BankPageProps) => {
  const [activeTab, setActiveTab] = useState("overview");
  const [loanAmount, setLoanAmount] = useState("");
  const [savingsAmount, setSavingsAmount] = useState("");
  const [selectedLoanDuration, setSelectedLoanDuration] = useState(7);
  const [selectedSavingsDuration, setSelectedSavingsDuration] = useState(30);
  const [isBorrowing, setIsBorrowing] = useState(false);
  const [isDepositing, setIsDepositing] = useState(false);
  const [isRepaying, setIsRepaying] = useState(false);
  const [isWithdrawing, setIsWithdrawing] = useState(false);
  const [loans, setLoans] = useState<Loan[]>([]);
  const [deposits, setDeposits] = useState<SavingsDeposit[]>([]);
  const [pool, setPool] = useState<SavingsPool | null>(null);
  const [userTotalDeposits, setUserTotalDeposits] = useState(0);

  // Load all data
  const loadData = useCallback(async () => {
    // Load pool info
    const { data: poolData } = await supabase
      .from("savings_pool")
      .select("*")
      .limit(1)
      .maybeSingle();

    if (poolData) {
      setPool(poolData as SavingsPool);
    }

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

    // Load user's active deposits
    const { data: depositsData } = await supabase
      .from("savings_deposits")
      .select("*")
      .eq("user_id", userId)
      .eq("status", "active")
      .order("created_at", { ascending: false });

    if (depositsData) {
      setDeposits(depositsData as SavingsDeposit[]);
      const total = depositsData.reduce((sum, d) => sum + (d.amount || 0), 0);
      setUserTotalDeposits(total);
    }
  }, [userId]);

  useEffect(() => {
    loadData();

    // Realtime subscriptions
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

  // Calculate pool metrics - Central Bank Balance
  const totalPoolDeposits = pool?.total_deposits || 0;  // bankBalance from Savings
  const totalPoolLoans = pool?.total_loans || 0;
  const bankBalance = totalPoolDeposits - totalPoolLoans;  // Available for loans
  const loanCapacity = totalPoolDeposits;  // 100% of deposits can be loaned out
  const utilizationRate = totalPoolDeposits > 0 ? (totalPoolLoans / totalPoolDeposits) * 100 : 0;
  const isPoolEmpty = bankBalance <= 0;

  // User eligibility - must have savings to borrow
  const maxBorrowAmount = Math.min(userTotalDeposits * 0.5, bankBalance);  // Can't borrow more than pool has
  const currentLoansTotal = loans.reduce((sum, l) => sum + l.amount, 0);
  const remainingBorrowLimit = Math.max(0, maxBorrowAmount - currentLoansTotal);
  const isEligible = userTotalDeposits > 0;

  // Interest rates from pool (5% savings, 10% loan)
  const savingsRate = pool?.saving_interest_rate || 0.05;  // 5% User Interest
  const loanRate = pool?.loan_interest_rate || 0.10;  // 10% Loan Interest
  const platformSpread = loanRate - savingsRate;  // 5% Profit

  // Calculate loan details
  const calculateLoanDetails = (amount: number, days: number) => {
    const dailyRate = loanRate / 365;
    const dailyInterest = amount * dailyRate;
    const totalInterest = dailyInterest * days;
    const totalRepayment = amount + totalInterest;
    return { dailyInterest, totalRepayment };
  };

  // Calculate savings profit
  const calculateSavingsProfit = (amount: number, days: number) => {
    const durationBonus = SAVINGS_DURATION_OPTIONS.find(d => d.days === days)?.bonus || 0;
    const effectiveRate = savingsRate + durationBonus;
    const periodRate = (effectiveRate * days) / 365;
    return amount * periodRate;
  };

  const loanDetails = loanAmount
    ? calculateLoanDetails(parseFloat(loanAmount) || 0, selectedLoanDuration)
    : { dailyInterest: 0, totalRepayment: 0 };

  const expectedSavingsProfit = savingsAmount
    ? calculateSavingsProfit(parseFloat(savingsAmount) || 0, selectedSavingsDuration)
    : 0;

  const effectiveSavingsAPY = (savingsRate + (SAVINGS_DURATION_OPTIONS.find(d => d.days === selectedSavingsDuration)?.bonus || 0)) * 100;

  // Handle deposit
  const handleDeposit = async () => {
    if (!userId || !savingsAmount || parseFloat(savingsAmount) <= 0) {
      toast.error("Please enter a valid amount");
      return;
    }

    const depositAmount = parseFloat(savingsAmount);
    if (depositAmount > balance) {
      toast.error("Insufficient balance");
      return;
    }

    setIsDepositing(true);
    try {
      const endDate = new Date();
      endDate.setDate(endDate.getDate() + selectedSavingsDuration);

      const effectiveRate = savingsRate + (SAVINGS_DURATION_OPTIONS.find(d => d.days === selectedSavingsDuration)?.bonus || 0);
      const profit = calculateSavingsProfit(depositAmount, selectedSavingsDuration);

      // Deduct from user balance
      await supabase.from("profiles").update({ balance: balance - depositAmount }).eq("id", userId);

      // Create deposit record
      await supabase.from("savings_deposits").insert({
        user_id: userId,
        amount: depositAmount,
        duration_days: selectedSavingsDuration,
        interest_rate: effectiveRate,
        expected_profit: profit,
        end_date: endDate.toISOString(),
      });

      // Update pool
      if (pool) {
        await supabase.from("savings_pool").update({
          total_deposits: totalPoolDeposits + depositAmount,
          updated_at: new Date().toISOString()
        }).eq("id", pool.id as any);
      }

      toast.success(`Deposited $${formatNumber(depositAmount)}!`);
      setSavingsAmount("");
      onBalanceUpdate?.();
      loadData();
    } catch (error: any) {
      toast.error(error.message || "Failed to deposit");
    } finally {
      setIsDepositing(false);
    }
  };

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

      // Add to user balance
      await supabase.from("profiles").update({ balance: balance + amount }).eq("id", userId);

      // Create loan
      await supabase.from("loans").insert({
        user_id: userId,
        amount: amount,
        interest_rate: loanRate,
        daily_interest: dailyInterest,
        duration_days: selectedLoanDuration,
        repayment_date: repaymentDate.toISOString(),
        total_repayment: totalRepayment,
      });

      // Update pool
      if (pool) {
        await supabase.from("savings_pool").update({
          total_loans: totalPoolLoans + amount,
          updated_at: new Date().toISOString()
        }).eq("id", pool.id as any);
      }

      toast.success(`Borrowed $${formatNumber(amount)}!`);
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

  // Handle withdraw savings
  const handleWithdraw = async (deposit: SavingsDeposit) => {
    const now = new Date();
    const endDate = new Date(deposit.end_date);
    const isEarly = now < endDate;
    const penalty = isEarly ? deposit.expected_profit * 0.5 : 0;
    const payout = isEarly ? deposit.amount - penalty : deposit.amount + deposit.expected_profit;

    setIsWithdrawing(true);
    try {
      await supabase.from("profiles").update({ balance: balance + payout }).eq("id", userId);
      await supabase.from("savings_deposits").update({ status: isEarly ? "withdrawn" : "completed" }).eq("id", deposit.id);

      if (pool) {
        await supabase.from("savings_pool").update({
          total_deposits: Math.max(0, totalPoolDeposits - deposit.amount),
          updated_at: new Date().toISOString()
        }).eq("id", pool.id as any);
      }

      if (isEarly) {
        toast.warning(`Withdrawn with $${formatNumber(penalty)} penalty`);
      } else {
        toast.success(`Withdrawn $${formatNumber(payout)} (includes $${formatNumber(deposit.expected_profit)} profit)!`);
      }
      onBalanceUpdate?.();
      loadData();
    } catch (error: any) {
      toast.error(error.message || "Failed to withdraw");
    } finally {
      setIsWithdrawing(false);
    }
  };

  // Helper functions
  const getDaysRemaining = (endDate: string) => {
    const end = new Date(endDate).getTime();
    return Math.max(0, Math.ceil((end - Date.now()) / (1000 * 60 * 60 * 24)));
  };

  const getDepositProgress = (deposit: SavingsDeposit) => {
    const start = new Date(deposit.start_date).getTime();
    const end = new Date(deposit.end_date).getTime();
    return Math.min(100, Math.max(0, ((Date.now() - start) / (end - start)) * 100));
  };

  const getCurrentOwed = (loan: Loan) => {
    const startDate = new Date(loan.created_at).getTime();
    const daysElapsed = Math.ceil((Date.now() - startDate) / (1000 * 60 * 60 * 24));
    return loan.amount + (loan.daily_interest * daysElapsed);
  };

  const totalOwed = loans.reduce((sum, l) => sum + getCurrentOwed(l), 0);
  const totalSavingsValue = deposits.reduce((sum, d) => sum + d.amount, 0);
  const totalExpectedProfit = deposits.reduce((sum, d) => sum + d.expected_profit, 0);

  return (
    <div className="flex flex-col h-full bg-background">
      {/* Header */}
      <div className="flex items-center gap-3 p-4 border-b border-border/50">
        <Button variant="ghost" size="icon" onClick={onBack}>
          <ArrowLeft className="w-5 h-5" />
        </Button>
        <div className="flex-1">
          <h1 className="text-lg font-bold">Bank</h1>
          <p className="text-xs text-muted-foreground">Savings & Loans</p>
        </div>
        <div className="text-right">
          <div className="text-xs text-muted-foreground">Balance</div>
          <div className="text-sm font-bold text-primary">${formatNumber(balance)}</div>
        </div>
      </div>

      {/* Pool Overview Cards */}
      <div className="p-4 space-y-3">
        {/* Main Stats */}
        <div className="grid grid-cols-2 gap-3">
          <Card className="bg-gradient-to-br from-emerald-500/10 to-green-600/5 border-emerald-500/20">
            <CardContent className="p-3">
              <div className="flex items-center gap-2 mb-1">
                <PiggyBank className="w-4 h-4 text-emerald-400" />
                <span className="text-xs text-muted-foreground">Pool Deposits</span>
              </div>
              <div className="text-xl font-bold text-emerald-400">${formatNumber(totalPoolDeposits)}</div>
            </CardContent>
          </Card>
          <Card className="bg-gradient-to-br from-blue-500/10 to-indigo-600/5 border-blue-500/20">
            <CardContent className="p-3">
              <div className="flex items-center gap-2 mb-1">
                <Landmark className="w-4 h-4 text-blue-400" />
                <span className="text-xs text-muted-foreground">Available Loans</span>
              </div>
              <div className={`text-xl font-bold ${isPoolEmpty ? "text-red-400" : "text-blue-400"}`}>
                ${formatNumber(Math.max(0, bankBalance))}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Utilization Bar */}
        <Card className="bg-card/50 border-border/50">
          <CardContent className="p-3">
            <div className="flex justify-between items-center mb-2">
              <span className="text-xs text-muted-foreground">Pool Utilization</span>
              <span className={`text-xs font-medium ${utilizationRate > 80 ? "text-amber-400" : "text-emerald-400"}`}>
                {utilizationRate.toFixed(1)}%
              </span>
            </div>
            <Progress value={utilizationRate} className="h-2" />
            <div className="flex justify-between mt-1 text-[10px] text-muted-foreground">
              <span>Loaned: ${formatNumber(totalPoolLoans)}</span>
              <span>Capacity: ${formatNumber(loanCapacity)}</span>
            </div>
          </CardContent>
        </Card>

        {/* Interest Rate Cards */}
        <div className="grid grid-cols-3 gap-2">
          <div className="bg-emerald-500/10 rounded-lg p-2 border border-emerald-500/20 text-center">
            <div className="text-[10px] text-muted-foreground">Savings APY</div>
            <div className="text-lg font-bold text-emerald-400">{(savingsRate * 100).toFixed(0)}%</div>
          </div>
          <div className="bg-blue-500/10 rounded-lg p-2 border border-blue-500/20 text-center">
            <div className="text-[10px] text-muted-foreground">Loan APR</div>
            <div className="text-lg font-bold text-blue-400">{(loanRate * 100).toFixed(0)}%</div>
          </div>
          <div className="bg-purple-500/10 rounded-lg p-2 border border-purple-500/20 text-center">
            <div className="text-[10px] text-muted-foreground">Spread</div>
            <div className="text-lg font-bold text-purple-400">{(platformSpread * 100).toFixed(0)}%</div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col">
        <TabsList className="mx-4 grid grid-cols-3 h-10">
          <TabsTrigger value="overview" className="text-xs">Overview</TabsTrigger>
          <TabsTrigger value="savings" className="text-xs">Savings</TabsTrigger>
          <TabsTrigger value="loan" className="text-xs" disabled={isPoolEmpty && !loans.length}>
            Loan {isPoolEmpty && !loans.length && "🔒"}
          </TabsTrigger>
        </TabsList>

        <ScrollArea className="flex-1 px-4 pb-4">
          {/* Overview Tab */}
          <TabsContent value="overview" className="mt-4 space-y-4">
            {/* Your Position Summary */}
            <Card className="bg-card/50 border-border/50">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Your Position</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">Total Savings</span>
                  <span className="text-sm font-bold text-emerald-400">${formatNumber(totalSavingsValue)}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">Expected Profit</span>
                  <span className="text-sm font-bold text-emerald-400">+${formatNumber(totalExpectedProfit)}</span>
                </div>
                <div className="border-t border-border/30 pt-2" />
                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">Total Loans</span>
                  <span className="text-sm font-bold text-blue-400">${formatNumber(currentLoansTotal)}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">Total Owed</span>
                  <span className="text-sm font-bold text-red-400">${formatNumber(totalOwed)}</span>
                </div>
                <div className="border-t border-border/30 pt-2" />
                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">Borrow Limit</span>
                  <span className="text-sm font-bold">${formatNumber(remainingBorrowLimit)}</span>
                </div>
              </CardContent>
            </Card>

            {/* Quick Actions */}
            <div className="grid grid-cols-2 gap-3">
              <Button
                onClick={() => setActiveTab("savings")}
                className="h-auto py-4 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30"
                variant="ghost"
              >
                <div className="text-center">
                  <PiggyBank className="w-6 h-6 mx-auto mb-1 text-emerald-400" />
                  <div className="text-sm font-medium">Deposit</div>
                  <div className="text-xs text-emerald-400">Earn {(savingsRate * 100).toFixed(0)}% APY</div>
                </div>
              </Button>
              <Button
                onClick={() => setActiveTab("loan")}
                className={`h-auto py-4 ${isPoolEmpty ? "opacity-50" : "bg-blue-500/10 hover:bg-blue-500/20"} border border-blue-500/30`}
                variant="ghost"
                disabled={isPoolEmpty && !loans.length}
              >
                <div className="text-center">
                  <Landmark className="w-6 h-6 mx-auto mb-1 text-blue-400" />
                  <div className="text-sm font-medium">Borrow</div>
                  <div className="text-xs text-blue-400">{isPoolEmpty ? "Pool Empty" : `${(loanRate * 100).toFixed(0)}% APR`}</div>
                </div>
              </Button>
            </div>
          </TabsContent>

          {/* Savings Tab */}
          <TabsContent value="savings" className="mt-4 space-y-4">
            {/* Deposit Form */}
            <Card className="bg-gradient-to-br from-emerald-500/10 to-green-600/5 border-emerald-500/20">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-2">
                  <PiggyBank className="w-4 h-4 text-emerald-400" />
                  New Deposit
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {/* Duration */}
                <div className="grid grid-cols-3 gap-2">
                  {SAVINGS_DURATION_OPTIONS.map((option) => (
                    <Button
                      key={option.days}
                      variant={selectedSavingsDuration === option.days ? "default" : "outline"}
                      size="sm"
                      onClick={() => setSelectedSavingsDuration(option.days)}
                      className={`text-xs ${selectedSavingsDuration === option.days ? "bg-emerald-500 hover:bg-emerald-600" : ""}`}
                    >
                      {option.label}
                      {option.bonus > 0 && <span className="ml-1 text-[10px] text-emerald-300">+{option.bonus * 100}%</span>}
                    </Button>
                  ))}
                </div>

                {/* Amount */}
                <div className="space-y-1">
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>Amount</span>
                    <span>Balance: ${formatNumber(balance)}</span>
                  </div>
                  <Input
                    type="number"
                    placeholder="Enter amount..."
                    value={savingsAmount}
                    onChange={(e) => setSavingsAmount(e.target.value)}
                    className="bg-background/50"
                  />
                </div>

                {/* Details */}
                <div className="bg-background/50 rounded-lg p-3 space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-muted-foreground">APY Rate</span>
                    <span className="text-emerald-400 font-medium">{effectiveSavingsAPY.toFixed(1)}%</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Expected Profit</span>
                    <span className="text-emerald-400 font-bold">+${formatNumber(expectedSavingsProfit)}</span>
                  </div>
                </div>

                <Button
                  onClick={handleDeposit}
                  disabled={!userId || isDepositing || !savingsAmount || parseFloat(savingsAmount) <= 0}
                  className="w-full bg-emerald-500 hover:bg-emerald-600"
                >
                  {isDepositing ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <TrendingUp className="w-4 h-4 mr-2" />}
                  Deposit & Earn
                </Button>
              </CardContent>
            </Card>

            {/* Active Deposits */}
            {deposits.length > 0 && (
              <Card className="bg-card/50 border-border/50">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm flex items-center justify-between">
                    <span className="flex items-center gap-2">
                      <Clock className="w-4 h-4 text-emerald-400" />
                      Your Savings ({deposits.length})
                    </span>
                    <span className="text-xs text-emerald-400">+${formatNumber(totalExpectedProfit)} expected</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {deposits.map((deposit) => {
                    const progress = getDepositProgress(deposit);
                    const daysLeft = getDaysRemaining(deposit.end_date);
                    const isMatured = daysLeft === 0;

                    return (
                      <div
                        key={deposit.id}
                        className={`p-3 rounded-lg border ${isMatured ? "bg-emerald-500/10 border-emerald-500/30" : "bg-background/50 border-border/50"}`}
                      >
                        <div className="flex justify-between items-center mb-2">
                          <div>
                            <span className="text-sm font-medium">${formatNumber(deposit.amount)}</span>
                            <span className="text-xs text-muted-foreground ml-2">{deposit.duration_days}d</span>
                          </div>
                          <span className="text-xs text-emerald-400">+${formatNumber(deposit.expected_profit)}</span>
                        </div>
                        <Progress value={progress} className="h-1.5 mb-2" />
                        <div className="flex justify-between items-center">
                          <span className="text-xs text-muted-foreground">
                            {isMatured ? "Matured!" : `${daysLeft} days left`}
                          </span>
                          <Button
                            size="sm"
                            variant={isMatured ? "default" : "outline"}
                            onClick={() => handleWithdraw(deposit)}
                            disabled={isWithdrawing}
                            className={`text-xs h-7 ${isMatured ? "bg-emerald-500 hover:bg-emerald-600" : ""}`}
                          >
                            {isWithdrawing ? <Loader2 className="w-3 h-3 animate-spin" /> : "Withdraw"}
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </CardContent>
              </Card>
            )}
          </TabsContent>

          {/* Loan Tab */}
          <TabsContent value="loan" className="mt-4 space-y-4">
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

            {/* Pool Empty Notice */}
            {isPoolEmpty && (
              <Card className="bg-red-500/10 border-red-500/30">
                <CardContent className="p-3">
                  <div className="flex items-center gap-2 text-red-400 text-sm">
                    <AlertCircle className="w-4 h-4" />
                    <span>Loan pool is empty. No loans available.</span>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Borrow Form */}
            <Card className={`bg-gradient-to-br from-blue-500/10 to-indigo-600/5 border-blue-500/20 ${isPoolEmpty ? "opacity-50" : ""}`}>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-2">
                  <Landmark className="w-4 h-4 text-blue-400" />
                  Borrow Funds
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {/* Duration */}
                <div className="grid grid-cols-3 gap-2">
                  {LOAN_DURATION_OPTIONS.map((option) => (
                    <Button
                      key={option.days}
                      variant={selectedLoanDuration === option.days ? "default" : "outline"}
                      size="sm"
                      onClick={() => setSelectedLoanDuration(option.days)}
                      className={`text-xs ${selectedLoanDuration === option.days ? "bg-blue-500 hover:bg-blue-600" : ""}`}
                      disabled={!isEligible || isPoolEmpty}
                    >
                      {option.label}
                    </Button>
                  ))}
                </div>

                {/* Amount */}
                <div className="space-y-1">
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>Amount</span>
                    <span>Limit: ${formatNumber(remainingBorrowLimit)}</span>
                  </div>
                  <Input
                    type="number"
                    placeholder="Enter amount..."
                    value={loanAmount}
                    onChange={(e) => setLoanAmount(e.target.value)}
                    className="bg-background/50"
                    disabled={!isEligible || isPoolEmpty}
                  />
                </div>

                {/* Details */}
                <div className="bg-background/50 rounded-lg p-3 space-y-2">
                  <div className="flex justify-between text-xs">
                    <span className="text-muted-foreground">APR Rate</span>
                    <span className="text-blue-400 font-medium">{(loanRate * 100).toFixed(0)}%</span>
                  </div>
                  <div className="flex justify-between text-sm border-t border-border/30 pt-2">
                    <span className="text-muted-foreground flex items-center gap-1">
                      <Percent className="w-3 h-3" /> Daily Interest
                    </span>
                    <span className="text-blue-400 font-bold">${formatNumber(loanDetails.dailyInterest)}/day</span>
                  </div>
                  <div className="flex justify-between text-sm border-t border-border/30 pt-2">
                    <span className="text-muted-foreground flex items-center gap-1">
                      <Clock className="w-3 h-3" /> Repayment Date
                    </span>
                    <span className="text-blue-400 font-bold">
                      {new Date(Date.now() + selectedLoanDuration * 24 * 60 * 60 * 1000).toLocaleDateString()}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm border-t border-border/30 pt-2">
                    <span className="text-muted-foreground">Total Repayment</span>
                    <span className="text-blue-400 font-bold">${formatNumber(loanDetails.totalRepayment)}</span>
                  </div>
                </div>

                <Button
                  onClick={handleBorrow}
                  disabled={!userId || isBorrowing || !loanAmount || parseFloat(loanAmount) <= 0 || !isEligible || isPoolEmpty}
                  className="w-full bg-blue-500 hover:bg-blue-600"
                >
                  {isBorrowing ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Landmark className="w-4 h-4 mr-2" />}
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
                    <span className="text-xs text-red-400">${formatNumber(totalOwed)} owed</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {loans.map((loan) => {
                    const daysLeft = getDaysRemaining(loan.repayment_date);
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
                            <span className="text-xs text-muted-foreground ml-2">{loan.duration_days}d</span>
                          </div>
                          <span className="text-xs text-red-400">${formatNumber(currentOwed)} due</span>
                        </div>
                        <div className="grid grid-cols-2 gap-2 mb-2 text-xs">
                          <div className="bg-background/30 rounded p-1.5">
                            <span className="text-muted-foreground">Daily:</span>
                            <span className="text-blue-400 ml-1">${formatNumber(loan.daily_interest)}</span>
                          </div>
                          <div className="bg-background/30 rounded p-1.5">
                            <span className="text-muted-foreground">Due:</span>
                            <span className={`ml-1 ${isOverdue ? "text-red-400" : ""}`}>
                              {new Date(loan.repayment_date).toLocaleDateString()}
                            </span>
                          </div>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className={`text-xs ${isOverdue ? "text-red-400" : "text-muted-foreground"}`}>
                            {isOverdue ? "Overdue!" : `${daysLeft} days left`}
                          </span>
                          <Button
                            size="sm"
                            variant={isOverdue ? "destructive" : "outline"}
                            onClick={() => handleRepay(loan)}
                            disabled={isRepaying || currentOwed > balance}
                            className="text-xs h-7"
                          >
                            {isRepaying ? <Loader2 className="w-3 h-3 animate-spin" /> : `Repay $${formatNumber(currentOwed)}`}
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </CardContent>
              </Card>
            )}
          </TabsContent>
        </ScrollArea>
      </Tabs>
    </div>
  );
};
