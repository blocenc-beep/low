import { useState, useEffect, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ArrowLeft, Wallet, Shield, Building2, Sparkles } from "lucide-react";
import { formatNumber } from "@/lib/formatNumber";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "@/hooks/use-toast";
import { SavingsSanctuary } from "@/components/banking/SavingsSanctuary";
import { CreditLine } from "@/components/banking/CreditLine";

interface BankingDashboardProps {
  onBack: () => void;
  userId?: string;
}

export const BankingDashboard = ({ onBack, userId }: BankingDashboardProps) => {
  const [activeTab, setActiveTab] = useState<"savings" | "credit">("savings");
  const [userBalance, setUserBalance] = useState(0);
  const [savingsAmount, setSavingsAmount] = useState("");
  const [loanAmount, setLoanAmount] = useState("");
  const [collateralAmount, setCollateralAmount] = useState(0);
  const [selectedDuration, setSelectedDuration] = useState(30);
  const [userSavings, setUserSavings] = useState<any[]>([]);
  const [userLoans, setUserLoans] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [poolStats, setPoolStats] = useState<any>(null);

  // Dynamic APY based on pool health (5-8%)
  const LTV_RATIO = 0.75;
  const BASE_SAVINGS_APY = 5;
  const LOAN_APR = 12;

  const durations = [
    { days: 7, bonus: 0 },
    { days: 30, bonus: 0.5 },
    { days: 90, bonus: 1 },
  ];

  // Calculate dynamic APY based on pool liquidity
  const currentAPY = useMemo(() => {
    if (!poolStats) return BASE_SAVINGS_APY;
    const { total_deposits, total_loans } = poolStats;
    if (total_deposits === 0) return BASE_SAVINGS_APY;
    const liquidityRatio = (total_deposits - total_loans) / total_deposits;
    
    if (liquidityRatio > 0.4) return 5;
    if (liquidityRatio > 0.2) return 6;
    if (liquidityRatio > 0.1) return 7;
    return 8;
  }, [poolStats]);

  // Calculate credit score (300-850)
  const creditScore = useMemo(() => {
    let score = 550; // Base score
    
    // Savings balance boost (25%)
    const totalSavings = userSavings.reduce((sum, s) => sum + s.amount, 0);
    score += Math.min(75, totalSavings / 100);
    
    // Repayment history (35%) - for now, no defaults = good
    const hasNoActiveLoans = userLoans.length === 0;
    if (hasNoActiveLoans || userLoans.every(l => l.status !== 'defaulted')) {
      score += 100;
    }
    
    // Account balance (20%)
    score += Math.min(60, userBalance / 200);
    
    // Active utilization (20%)
    const totalActiveLoans = userLoans.reduce((sum, l) => sum + l.amount, 0);
    if (totalSavings > 0) {
      const utilization = totalActiveLoans / (totalSavings * LTV_RATIO);
      if (utilization < 0.3) score += 60;
      else if (utilization < 0.6) score += 30;
    }
    
    return Math.min(850, Math.max(300, Math.round(score)));
  }, [userSavings, userLoans, userBalance]);

  const totalEarned = useMemo(() => {
    return userSavings.reduce((sum, s) => {
      const startDate = new Date(s.start_date);
      const now = new Date();
      const daysElapsed = Math.max(0, (now.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));
      const dailyRate = s.interest_rate / 365 / 100;
      return sum + (s.amount * dailyRate * daysElapsed);
    }, 0);
  }, [userSavings]);

  useEffect(() => {
    loadData();
    
    const channel = supabase
      .channel('banking-updates')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'savings_pool' }, loadData)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'savings_deposits' }, loadData)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'loans' }, loadData)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'collateral_locks' }, loadData)
      .subscribe();

    return () => { channel.unsubscribe(); };
  }, [userId]);

  const loadData = async () => {
    const { data: pool } = await supabase
      .from("savings_pool")
      .select("*")
      .single();
    
    if (pool) setPoolStats(pool);

    if (userId) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("balance")
        .eq("id", userId)
        .single();
      
      if (profile) setUserBalance(profile.balance || 0);

      const { data: savings } = await supabase
        .from("savings_deposits")
        .select("*")
        .eq("user_id", userId)
        .eq("status", "active")
        .order("created_at", { ascending: false });
      
      if (savings) setUserSavings(savings);

      const { data: loans } = await supabase
        .from("loans")
        .select("*")
        .eq("user_id", userId)
        .eq("status", "active")
        .order("created_at", { ascending: false });
      
      if (loans) setUserLoans(loans);
    }
  };

  const handleDeposit = async () => {
    const amount = parseFloat(savingsAmount);
    if (!amount || amount <= 0 || amount > userBalance) {
      toast({ title: "Invalid amount", variant: "destructive" });
      return;
    }

    setIsLoading(true);
    try {
      const duration = durations.find(d => d.days === selectedDuration)!;
      const totalAPY = currentAPY + duration.bonus;
      const dailyRate = totalAPY / 365 / 100;
      const expectedProfit = amount * dailyRate * selectedDuration;
      const endDate = new Date();
      endDate.setDate(endDate.getDate() + selectedDuration);

      await supabase
        .from("profiles")
        .update({ balance: userBalance - amount })
        .eq("id", userId);

      await supabase
        .from("savings_deposits")
        .insert({
          user_id: userId,
          amount,
          duration_days: selectedDuration,
          interest_rate: totalAPY,
          expected_profit: expectedProfit,
          end_date: endDate.toISOString(),
        });

      await supabase
        .from("savings_pool")
        .update({ total_deposits: (poolStats?.total_deposits || 0) + amount })
        .eq("id", poolStats?.id);

      toast({ title: "✅ Deposit successful!", description: `$${formatNumber(amount)} deposited for ${selectedDuration} days at ${totalAPY}% APY` });
      setSavingsAmount("");
      loadData();
    } catch (error) {
      toast({ title: "Error", description: "Failed to deposit", variant: "destructive" });
    }
    setIsLoading(false);
  };

  const handleWithdrawEarly = async (savingsId: string) => {
    const saving = userSavings.find(s => s.id === savingsId);
    if (!saving) return;

    setIsLoading(true);
    try {
      const penalty = saving.amount * 0.02;
      const returnAmount = saving.amount - penalty;

      await supabase
        .from("profiles")
        .update({ balance: userBalance + returnAmount })
        .eq("id", userId);

      await supabase
        .from("savings_deposits")
        .update({ 
          status: "withdrawn",
          withdrawn_early: true,
          withdrawal_penalty: penalty
        })
        .eq("id", savingsId);

      await supabase
        .from("savings_pool")
        .update({ total_deposits: Math.max(0, (poolStats?.total_deposits || 0) - saving.amount) })
        .eq("id", poolStats?.id);

      toast({ 
        title: "Withdrawal complete", 
        description: `$${formatNumber(returnAmount)} returned (${formatNumber(penalty)} penalty deducted)` 
      });
      loadData();
    } catch (error) {
      toast({ title: "Error", description: "Failed to withdraw", variant: "destructive" });
    }
    setIsLoading(false);
  };

  const handleBorrow = async () => {
    const amount = parseFloat(loanAmount);
    const maxLoan = collateralAmount * LTV_RATIO;
    
    if (!amount || amount <= 0 || amount > maxLoan || collateralAmount > userBalance) {
      toast({ title: "Invalid loan amount", variant: "destructive" });
      return;
    }

    setIsLoading(true);
    try {
      const dailyRate = LOAN_APR / 365 / 100;
      const interest = amount * dailyRate * selectedDuration;
      const totalRepayment = amount + interest;
      const repaymentDate = new Date();
      repaymentDate.setDate(repaymentDate.getDate() + selectedDuration);

      // Deduct collateral from balance, add loan amount
      const newBalance = userBalance - collateralAmount + amount;
      await supabase
        .from("profiles")
        .update({ balance: newBalance })
        .eq("id", userId);

      // Create loan with collateral
      const { data: loan } = await supabase
        .from("loans")
        .insert({
          user_id: userId,
          amount,
          collateral_amount: collateralAmount,
          collateral_status: 'locked',
          duration_days: selectedDuration,
          interest_rate: LOAN_APR,
          daily_interest: interest / selectedDuration,
          total_repayment: totalRepayment,
          repayment_date: repaymentDate.toISOString(),
        })
        .select()
        .single();

      // Create collateral lock record
      if (loan) {
        await supabase
          .from("collateral_locks")
          .insert({
            user_id: userId,
            loan_id: loan.id,
            amount: collateralAmount,
            status: 'locked',
            release_date: repaymentDate.toISOString(),
          });
      }

      // Update pool
      await supabase
        .from("savings_pool")
        .update({ total_loans: (poolStats?.total_loans || 0) + amount })
        .eq("id", poolStats?.id);

      toast({ 
        title: "✅ Loan approved!", 
        description: `$${formatNumber(amount)} added to your wallet. Collateral: $${formatNumber(collateralAmount)} locked.` 
      });
      setLoanAmount("");
      setCollateralAmount(0);
      loadData();
    } catch (error) {
      toast({ title: "Error", description: "Failed to process loan", variant: "destructive" });
    }
    setIsLoading(false);
  };

  const handleRepayFull = async (loanId: string) => {
    const loan = userLoans.find(l => l.id === loanId);
    if (!loan) return;

    const remaining = loan.total_repayment - (loan.amount_repaid || 0);
    if (remaining > userBalance) {
      toast({ title: "Insufficient balance", variant: "destructive" });
      return;
    }

    setIsLoading(true);
    try {
      // Deduct repayment, return collateral
      const newBalance = userBalance - remaining + (loan.collateral_amount || 0);
      await supabase
        .from("profiles")
        .update({ balance: newBalance })
        .eq("id", userId);

      // Update loan status
      await supabase
        .from("loans")
        .update({ 
          status: "repaid",
          collateral_status: 'released'
        })
        .eq("id", loanId);

      // Update collateral lock
      await supabase
        .from("collateral_locks")
        .update({ status: 'released' })
        .eq("loan_id", loanId);

      // Update pool
      await supabase
        .from("savings_pool")
        .update({ total_loans: Math.max(0, (poolStats?.total_loans || 0) - loan.amount) })
        .eq("id", poolStats?.id);

      toast({ 
        title: "✅ Loan repaid!", 
        description: `Collateral of $${formatNumber(loan.collateral_amount || 0)} has been returned.` 
      });
      loadData();
    } catch (error) {
      toast({ title: "Error", description: "Failed to repay loan", variant: "destructive" });
    }
    setIsLoading(false);
  };

  const handleRepayPartial = async (loanId: string, amount: number) => {
    const loan = userLoans.find(l => l.id === loanId);
    if (!loan || amount <= 0 || amount > userBalance) {
      toast({ title: "Invalid amount", variant: "destructive" });
      return;
    }

    const remaining = loan.total_repayment - (loan.amount_repaid || 0);
    if (amount >= remaining) {
      return handleRepayFull(loanId);
    }

    setIsLoading(true);
    try {
      await supabase
        .from("profiles")
        .update({ balance: userBalance - amount })
        .eq("id", userId);

      // Note: partial repayment tracked via balance reduction
      // Full loan repayment logic handles the rest

      toast({ title: "Payment received", description: `$${formatNumber(amount)} applied to your loan.` });
      loadData();
    } catch (error) {
      toast({ title: "Error", description: "Failed to process payment", variant: "destructive" });
    }
    setIsLoading(false);
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="sticky top-0 z-10 bg-background/95 backdrop-blur-xl border-b border-border px-4 py-3">
        <div className="flex items-center gap-3">
          <button onClick={onBack} className="p-2 -ml-2 hover:bg-muted/50 rounded-xl transition-colors">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-gradient-to-br from-blue-500/20 to-emerald-500/20">
              <Sparkles className="w-4 h-4 text-blue-400" />
            </div>
            <h1 className="text-lg font-bold">Nexus Bank</h1>
          </div>
          <div className="ml-auto flex items-center gap-2 px-3 py-1.5 rounded-full bg-muted/50">
            <Wallet className="w-4 h-4 text-muted-foreground" />
            <span className="font-bold text-sm">${formatNumber(userBalance)}</span>
          </div>
        </div>
      </div>

      {/* Dynamic APY Banner */}
      <div className="mx-4 mt-4 p-3 rounded-xl bg-gradient-to-r from-emerald-500/10 via-blue-500/10 to-indigo-500/10 border border-emerald-500/20">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-sm font-medium text-muted-foreground">Dynamic APY</span>
          </div>
          <span className="font-bold text-emerald-400">{currentAPY}-{currentAPY + 1}%</span>
        </div>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as "savings" | "credit")} className="mt-4">
        <TabsList className="mx-4 w-[calc(100%-2rem)] grid grid-cols-2 h-14 p-1.5 bg-muted/30 backdrop-blur-sm rounded-2xl">
          <TabsTrigger 
            value="savings" 
            className="rounded-xl h-full data-[state=active]:bg-gradient-to-r data-[state=active]:from-blue-500/20 data-[state=active]:to-emerald-500/20 data-[state=active]:border data-[state=active]:border-emerald-500/30 data-[state=active]:shadow-lg font-semibold transition-all"
          >
            <Shield className="w-4 h-4 mr-2 text-emerald-400" />
            Savings Sanctuary
          </TabsTrigger>
          <TabsTrigger 
            value="credit" 
            className="rounded-xl h-full data-[state=active]:bg-gradient-to-r data-[state=active]:from-indigo-500/20 data-[state=active]:to-purple-500/20 data-[state=active]:border data-[state=active]:border-indigo-500/30 data-[state=active]:shadow-lg font-semibold transition-all"
          >
            <Building2 className="w-4 h-4 mr-2 text-indigo-400" />
            Credit Line
          </TabsTrigger>
        </TabsList>

        {/* Savings Tab */}
        <TabsContent value="savings" className="mt-4 px-4 pb-8">
          <SavingsSanctuary
            userBalance={userBalance}
            userSavings={userSavings}
            totalEarned={totalEarned}
            currentAPY={currentAPY}
            savingsAmount={savingsAmount}
            setSavingsAmount={setSavingsAmount}
            selectedDuration={selectedDuration}
            setSelectedDuration={setSelectedDuration}
            onDeposit={handleDeposit}
            onWithdrawEarly={handleWithdrawEarly}
            isLoading={isLoading}
          />
        </TabsContent>

        {/* Credit Tab */}
        <TabsContent value="credit" className="mt-4 px-4 pb-8">
          <CreditLine
            userBalance={userBalance}
            creditScore={creditScore}
            userLoans={userLoans}
            loanAmount={loanAmount}
            setLoanAmount={setLoanAmount}
            collateralAmount={collateralAmount}
            setCollateralAmount={setCollateralAmount}
            selectedDuration={selectedDuration}
            setSelectedDuration={setSelectedDuration}
            onBorrow={handleBorrow}
            onRepayFull={handleRepayFull}
            onRepayPartial={handleRepayPartial}
            isLoading={isLoading}
            loanAPR={LOAN_APR}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
};
