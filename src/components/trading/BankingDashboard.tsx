import { useState, useEffect, useMemo, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ArrowLeft, Shield, CreditCard, Wallet } from "lucide-react";
import { formatNumber } from "@/lib/formatNumber";
import { toast } from "@/hooks/use-toast";
import { SavingsVault } from "@/components/banking/SavingsVault";
import { CreditCenter } from "@/components/banking/CreditCenter";
import { cn } from "@/lib/utils";
import { useIsMobile } from "@/hooks/use-mobile";

interface BankingDashboardProps {
  onBack: () => void;
  userId?: string;
  section?: "savings" | "credit";
}

export const BankingDashboard = ({ onBack, userId, section = "savings" }: BankingDashboardProps) => {
  const [userBalance, setUserBalance] = useState(0);
  const [savingsAmount, setSavingsAmount] = useState("");
  const [loanAmount, setLoanAmount] = useState("");
  const [collateralAmount, setCollateralAmount] = useState(0);
  const [selectedDuration, setSelectedDuration] = useState(30);
  // Type-safe interfaces for savings and loans
  interface SavingsDeposit {
    id: string;
    amount: number;
    duration_days: number;
    interest_rate: number;
    expected_profit: number;
    end_date: string;
    start_date: string;
    status: string;
  }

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
    status: string;
  }

  interface PoolStats {
    id: string;
    total_deposits: number;
    total_loans: number;
    saving_interest_rate: number;
    loan_interest_rate: number;
    min_pool_threshold: number;
    updated_at: string;
  }

  const [userSavings, setUserSavings] = useState<SavingsDeposit[]>([]);
  const [userLoans, setUserLoans] = useState<ActiveLoan[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [poolStats, setPoolStats] = useState<PoolStats | null>(null);

  const LTV_RATIO = 0.75;
  const BASE_SAVINGS_APY = 5;
  const BASE_LOAN_APR = 12;

  const savingsDurations = [
    { days: 7, bonus: 0 },
    { days: 30, bonus: 0.5 },
    { days: 90, bonus: 1 },
  ];

  const loanDurations = [
    { days: 7, aprMultiplier: 1.2 },
    { days: 30, aprMultiplier: 1.0 },
    { days: 90, aprMultiplier: 0.85 },
  ];

  // Get effective loan APR based on duration
  const getEffectiveLoanAPR = (days: number) => {
    const duration = loanDurations.find(d => d.days === days);
    return BASE_LOAN_APR * (duration?.aprMultiplier || 1);
  };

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

  const creditScore = useMemo(() => {
    let score = 550;
    const totalSavings = userSavings.reduce((sum, s) => sum + s.amount, 0);
    score += Math.min(75, totalSavings / 100);
    const hasNoActiveLoans = userLoans.length === 0;
    if (hasNoActiveLoans || userLoans.every(l => l.status !== 'defaulted')) {
      score += 100;
    }
    score += Math.min(60, userBalance / 200);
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

  const totalSaved = useMemo(() => {
    return userSavings.reduce((sum, s) => sum + s.amount, 0);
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
    // Use maybeSingle to avoid error if no pool exists
    let { data: pool } = await supabase
      .from("savings_pool")
      .select("*")
      .maybeSingle();
    
    // Auto-create pool if not exists
    if (!pool) {
      const { data: newPool } = await supabase
        .from("savings_pool")
        .insert({
          total_deposits: 0,
          total_loans: 0,
          saving_interest_rate: 5,
          loan_interest_rate: 12,
          min_pool_threshold: 1000
        })
        .select()
        .single();
      pool = newPool;
    }
    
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
    if (!poolStats?.id) {
      toast({ title: "Pool not ready", description: "Please try again", variant: "destructive" });
      await loadData();
      return;
    }

    setIsLoading(true);
    try {
      const duration = savingsDurations.find(d => d.days === selectedDuration)!;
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

      toast({ title: "Deposit successful", description: `$${formatNumber(amount)} locked for ${selectedDuration} days` });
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
      const endDate = new Date(saving.end_date);
      const now = new Date();
      const isMatured = now >= endDate;
      
      let returnAmount: number;
      let penalty = 0;
      
      if (isMatured) {
        // Matured: return full amount + expected profit
        returnAmount = saving.amount + saving.expected_profit;
        
        await supabase
          .from("savings_deposits")
          .update({ 
            status: "completed",
            withdrawn_early: false,
            withdrawal_penalty: 0
          })
          .eq("id", savingsId);
        
        toast({ 
          title: "🎉 Savings Claimed!", 
          description: `$${formatNumber(returnAmount)} credited (+$${formatNumber(saving.expected_profit)} profit)` 
        });
      } else {
        // Early withdrawal: 2% penalty
        penalty = saving.amount * 0.02;
        returnAmount = saving.amount - penalty;
        
        await supabase
          .from("savings_deposits")
          .update({ 
            status: "withdrawn",
            withdrawn_early: true,
            withdrawal_penalty: penalty
          })
          .eq("id", savingsId);
        
        toast({ 
          title: "Withdrawal complete", 
          description: `$${formatNumber(returnAmount)} returned (-$${formatNumber(penalty)} penalty)` 
        });
      }

      await supabase
        .from("profiles")
        .update({ balance: userBalance + returnAmount })
        .eq("id", userId);

      await supabase
        .from("savings_pool")
        .update({ total_deposits: Math.max(0, (poolStats?.total_deposits || 0) - saving.amount) })
        .eq("id", poolStats?.id);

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
    if (!poolStats?.id) {
      toast({ title: "Pool not ready", description: "Please try again", variant: "destructive" });
      await loadData();
      return;
    }

    setIsLoading(true);
    try {
      const effectiveAPR = getEffectiveLoanAPR(selectedDuration);
      const dailyRate = effectiveAPR / 365 / 100;
      const interest = amount * dailyRate * selectedDuration;
      const totalRepayment = amount + interest;
      const repaymentDate = new Date();
      repaymentDate.setDate(repaymentDate.getDate() + selectedDuration);

      const newBalance = userBalance - collateralAmount + amount;
      await supabase
        .from("profiles")
        .update({ balance: newBalance })
        .eq("id", userId);

      const { data: loan } = await supabase
        .from("loans")
        .insert({
          user_id: userId,
          amount,
          collateral_amount: collateralAmount,
          collateral_status: 'locked',
          duration_days: selectedDuration,
          interest_rate: effectiveAPR,
          daily_interest: interest / selectedDuration,
          total_repayment: totalRepayment,
          repayment_date: repaymentDate.toISOString(),
        })
        .select()
        .single();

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

      await supabase
        .from("savings_pool")
        .update({ total_loans: (poolStats?.total_loans || 0) + amount })
        .eq("id", poolStats?.id);

      toast({ 
        title: "Loan approved", 
        description: `$${formatNumber(amount)} added to wallet. $${formatNumber(collateralAmount)} collateral locked.` 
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
      const newBalance = userBalance - remaining + (loan.collateral_amount || 0);
      await supabase
        .from("profiles")
        .update({ balance: newBalance })
        .eq("id", userId);

      await supabase
        .from("loans")
        .update({ 
          status: "repaid",
          collateral_status: 'released'
        })
        .eq("id", loanId);

      await supabase
        .from("collateral_locks")
        .update({ status: 'released' })
        .eq("loan_id", loanId);

      await supabase
        .from("savings_pool")
        .update({ total_loans: Math.max(0, (poolStats?.total_loans || 0) - loan.amount) })
        .eq("id", poolStats?.id);

      toast({ 
        title: "Loan repaid", 
        description: `$${formatNumber(loan.collateral_amount || 0)} collateral released.` 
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

      toast({ title: "Payment complete", description: `$${formatNumber(amount)} applied to loan.` });
      loadData();
    } catch (error) {
      toast({ title: "Error", description: "Failed to process payment", variant: "destructive" });
    }
    setIsLoading(false);
  };

  const [activeTab, setActiveTab] = useState<"savings" | "credit">(section);
  const isMobile = useIsMobile();
  
  // Scroll hide/show header on mobile
  const [headerVisible, setHeaderVisible] = useState(true);
  const lastScrollY = useRef(0);
  
  useEffect(() => {
    if (!isMobile) return;
    
    const handleScroll = () => {
      const currentScrollY = window.scrollY;
      const scrollingDown = currentScrollY > lastScrollY.current;
      const scrollThreshold = 50;
      
      if (currentScrollY < scrollThreshold) {
        // Always show header at top
        setHeaderVisible(true);
      } else if (scrollingDown && currentScrollY > scrollThreshold) {
        // Hide when scrolling down
        setHeaderVisible(false);
      } else if (!scrollingDown) {
        // Show when scrolling up
        setHeaderVisible(true);
      }
      
      lastScrollY.current = currentScrollY;
    };
    
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [isMobile]);

  return (
    <div className="h-full flex flex-col phantom-bg overflow-hidden">
      {/* Phantom-style Header - Hide on scroll down (mobile only) */}
      <div className={cn(
        "shrink-0 transition-all duration-300 ease-out",
        isMobile && !headerVisible && "-translate-y-full opacity-0 pointer-events-none"
      )}>
        {/* Gradient overlay */}
        <div className="absolute inset-0 bg-gradient-to-b from-[hsl(260,60%,10%)] via-[hsl(260,50%,8%)] to-transparent pointer-events-none" />
        
        <div className="relative px-4 pt-4 pb-4 md:pb-6">
          {/* Top Row - Back & Balance */}
          <div className="flex items-center justify-between mb-4 md:mb-6">
            <button 
              onClick={onBack} 
              className="w-10 h-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center hover:bg-white/10 transition-all active:scale-95"
            >
              <ArrowLeft className="w-5 h-5 text-white/80" />
            </button>
            
            <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-white/5 border border-white/10">
              <Wallet className="w-4 h-4 text-white/60" />
              <span className="text-sm font-semibold text-white tabular-nums">${formatNumber(userBalance)}</span>
            </div>
          </div>

          {/* Hero Balance Display - Compact on desktop */}
          <div className="text-center mb-4 md:mb-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/5 border border-white/10 mb-2">
              <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-xs font-medium text-white/60">
                {activeTab === "savings" ? "Vault Balance" : "Credit Available"}
              </span>
            </div>
            <h1 className="text-4xl md:text-5xl font-bold text-white tabular-nums tracking-tight phantom-glow-text">
              ${formatNumber(activeTab === "savings" ? totalSaved : userBalance * LTV_RATIO)}
            </h1>
            {activeTab === "savings" && totalEarned > 0 && (
              <p className="text-emerald-400 text-sm font-medium mt-1.5 tabular-nums">
                +${formatNumber(totalEarned)} earned
              </p>
            )}
          </div>

        </div>
      </div>

      {/* Scrollable Content */}
      <div className="flex-1 overflow-y-auto px-4 pb-20">
        <div 
          key={activeTab}
          className="animate-in fade-in slide-in-from-bottom-4 duration-500 max-w-lg mx-auto"
        >
          {activeTab === "savings" ? (
            <SavingsVault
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
          ) : (
            <CreditCenter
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
              isLoading={isLoading}
              loanAPR={BASE_LOAN_APR}
            />
          )}
        </div>
      </div>
    </div>
  );
};
